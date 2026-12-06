// Moteur de simulation du « mode vie » : besoins, actions, déplacements, libre arbitre,
// travail, école, journées, relations, animaux. Fonctions pures sur GameState (mutation en place).
import type { GameState, Sim, ActionRun, Pt, PlacedObject, NeedKey, Household, Pet } from '../types';
import { ACTIONS, type ActionDef } from '../data/actions';
import { CATALOG_BY_ID, tierForEarned, TIERS } from '../data/catalog';
import { CAREERS_BY_ID, CAREERS, PRODUCTS_BY_ID, APARTMENT_RENT, PET_NAMES } from '../data/world';
import { occupancy, findPath, useSpots, objTiles, exitPoint, key, type Occupancy, walkable, inLot } from './grid';
import { absMinute, clamp, log, emit, uid, getRel, relStatus, simMood, addMoodlet, bubble, weekday, pick, fullName } from './util';
import { householdLevel } from './create';
import { TRAIT_PREFS, TRAITS_BY_ID } from '../data/traits';
import {
  updateBaby, babyCare, bornBaby, refreshWishes, lifeEvent, newDayV34, hourV34, schoolDay, returnFromOuting, objActionOk,
  gardenAction, perkDecay, weatherDecay, rewardFor, workTick, workDayResult,
} from './life2';

import { startAction, doAction } from './actions';
export * from './actions';
import { autonomy } from './autonomy';
export * from './autonomy';
import { updatePet } from './pets';
export * from './pets';
import { inviteNeighbor } from './household';
export * from './household';
export type Target =
  | { kind: 'obj'; id: string }
  | { kind: 'sim'; id: string }
  | { kind: 'pet'; id: string }
  | { kind: 'self' }
  | { kind: 'tile'; x: number; y: number; l: number };

export interface ActionOption { def: ActionDef; enabled: boolean; reason?: string }

export const WALK_SPEED = 2.6; // cases / minute de jeu
export const NEED_DECAY: Record<NeedKey, number> = { faim: 0.085, soif: 0.12, energie: 0.062, hygiene: 0.055, distraction: 0.075, social: 0.045 };

export const isAdultish = (s: { stage: string }) => s.stage === 'adulte' || s.stage === 'senior';
export const simById = (state: GameState, id?: string) => state.sims.find((s) => s.id === id);
export const householdOf = (state: GameState, sim: Sim): Household | undefined => state.households.find((h) => h.id === sim.householdId);

export function sleeping(s: Sim) {
  const q = s.queue[0];
  return (q?.started && ACTIONS[q.def]?.anim === 'sleep') || s.react?.anim === 'sleep';
}

export function objUsable(state: GameState, sim: Sim, o: PlacedObject) {
  if (!o.householdId) return true;
  if (o.householdId === sim.householdId) return true;
  if (sim.visitor) return true;
  return false;
}

export function capacity(o: PlacedObject) {
  const d = CATALOG_BY_ID[o.type];
  if (!d) return 1;
  if (d.cat === 'camping' && o.type === 'tente') return 2;
  if (d.w * d.d >= 4 && d.cat !== 'jardin') return 2;
  if (o.type === 'canape' || o.type === 'lit-double') return 2;
  if (o.type === 'table-cuisine' || o.type === 'piscine' || o.type === 'feu-camp' || o.type === 'cheminee' || o.type === 'barbecue') return 4;
  return 1;
}

export function usersOf(state: GameState, objId: string, except?: string) {
  return state.sims.filter((s) => s.id !== except && !s.away && s.queue[0]?.objId === objId && s.queue[0].started).length;
}

// ——————————————————————————————————— Disponibilité des actions

export function availableActions(state: GameState, simId: string, target: Target): ActionOption[] {
  const sim = simById(state, simId);
  if (!sim) return [];
  if (sim.stage === 'bebe') return [];
  const h = householdOf(state, sim);
  const out: ActionOption[] = [];
  const add = (id: string, enabled = true, reason?: string) => {
    const def = ACTIONS[id];
    if (def) out.push({ def, enabled, reason });
  };
  if (target.kind === 'obj') {
    const o = state.objects.find((ob) => ob.id === target.id);
    const def = o && CATALOG_BY_ID[o.type];
    if (!o || !def) return [];
    if (!objUsable(state, sim, o)) return [{ def: ACTIONS['admirer'], enabled: false, reason: 'Appartient à une autre famille' }];
    for (const a of def.actions) {
      const ad = ACTIONS[a];
      if (!ad) continue;
      const why = objActionOk(state, o, a);
      if (why) {
        if (o.type === 'potager') add(a, false, why);
        continue;
      }
      if (a === 'devoirs' && !sim.school) {
        add(a, false, 'Seuls les écoliers ont des devoirs');
        continue;
      }
      if (ad.cost && ad.usesPantry && h && !hasPantry(h, ad.usesPantry) && h.money < ad.cost) {
        add(a, false, 'Plus de provisions ni d’argent');
        continue;
      }
      if (ad.cost && !ad.usesPantry && h && h.money < ad.cost) {
        add(a, false, 'Pas assez d’argent');
        continue;
      }
      if ((a === 'programmer' || a === 'ecrire-pc') && sim.stage === 'enfant') {
        add(a, false, 'Trop jeune');
        continue;
      }
      if (a === 'chercher-emploi' && sim.stage === 'enfant') {
        add(a, false, 'Les enfants vont à l’école');
        continue;
      }
      if (a === 'conduire' && !isAdultish(sim)) {
        add(a, false, 'Il faut être adulte');
        continue;
      }
      add(a);
    }
    return out;
  }
  if (target.kind === 'self') {
    for (const a of ['danser', 'jongler', 'telephoner', 'recompenses']) add(a);
    return out;
  }
  if (target.kind === 'pet') {
    for (const a of ['caresser', 'nourrir-animal', 'jouer-animal']) add(a);
    return out;
  }
  if (target.kind === 'sim') {
    const other = simById(state, target.id);
    if (!other || other.id === sim.id) return [];
    if (other.away) return [];
    if (other.stage === 'bebe') {
      for (const id of ['nourrir-bebe', 'changer-bebe', 'bercer']) add(id, sim.stage !== 'enfant' || id === 'bercer', 'Trop jeune');
      return out;
    }
    const r = getRel(state, sim.id, other.id);
    const romanticOk = isAdultish(sim) && isAdultish(other);
    const ids = ['discuter', 'plaisanter', 'complimenter', 'jouer-avec', 'danser-avec', 'calin', 'consoler', 'flirter', 'embrasser', 'demander-couple', 'emmenager', 'insulter', 'se-battre'];
    if (other.visitor) ids.push('dire-au-revoir');
    if (other.school && isAdultish(sim)) ids.unshift('aider-devoirs');
    if (r.together && romanticOk && other.householdId === sim.householdId && !h?.expecting) ids.push('avoir-bebe');
    for (const id of ids) {
      const def = ACTIONS[id];
      const so = def.social!;
      if (so.romantic && !romanticOk) continue;
      if (id === 'emmenager' && !other.visitor) continue;
      if (id === 'demander-couple' && r.together) continue;
      if (so.minAmitie !== undefined && r.amitie < so.minAmitie) {
        add(id, false, `Amitié insuffisante (${Math.round(r.amitie)}/${so.minAmitie})`);
        continue;
      }
      if (so.minAmour !== undefined && r.amour < so.minAmour) {
        add(id, false, `Amour insuffisant (${Math.round(r.amour)}/${so.minAmour})`);
        continue;
      }
      if (id === 'emmenager' && h && h.zone === undefined && state.sims.filter((s) => s.householdId === h.id).length >= 8) {
        add(id, false, 'Foyer complet (8 max)');
        continue;
      }
      add(id);
    }
    return out;
  }
  return out;
}

export function hasPantry(h: Household, kind: 'nourriture' | 'boisson') {
  return Object.entries(h.pantry).some(([p, n]) => n > 0 && PRODUCTS_BY_ID[p]?.kind === kind);
}

// ——————————————————————————————————— File d'actions

export function queueAction(state: GameState, simId: string, defId: string, target: Target, opts?: { front?: boolean; auto?: boolean }): ActionRun | null {
  const sim = simById(state, simId);
  if (!sim || sim.away) return null;
  if (!opts?.auto) {
    // une commande du joueur remplace les envies automatiques
    if (sim.queue[0]?.auto) endAction(state, sim, false);
    sim.queue = sim.queue.filter((q) => !q.auto);
    if (sim.queue.length >= 6) return null;
  }
  const run: ActionRun = { uid: uid(state, 'a'), def: defId, progress: 0, started: false, auto: opts?.auto };
  if (target.kind === 'obj') run.objId = target.id;
  if (target.kind === 'sim') run.simId = target.id;
  if (target.kind === 'pet') run.petId = target.id;
  if (target.kind === 'tile') run.tile = { x: target.x, y: target.y, l: target.l };
  if (opts?.front) {
    if (sim.queue[0]?.started) endAction(state, sim, false);
    sim.queue.unshift(run);
    sim.path = [];
  } else sim.queue.push(run);
  return run;
}

export function goTo(state: GameState, simId: string, x: number, y: number, l: number) {
  const sim = simById(state, simId);
  if (!sim) return null;
  // aller ici : annule tout
  if (sim.queue[0]?.started) endAction(state, sim, false);
  sim.queue = [];
  sim.path = [];
  return queueAction(state, simId, '__aller', { kind: 'tile', x, y, l });
}

export function cancelAction(state: GameState, simId: string, actionUid: string) {
  const sim = simById(state, simId);
  if (!sim) return;
  const i = sim.queue.findIndex((q) => q.uid === actionUid);
  if (i < 0) return;
  if (sim.queue[i].def.startsWith('__') && sim.queue[i].def !== '__aller') return; // travail : on ne peut pas annuler
  if (i === 0) {
    endAction(state, sim, false);
    sim.path = [];
  } else sim.queue.splice(i, 1);
}

export function endAction(state: GameState, sim: Sim, _completed: boolean) {
  const q = sim.queue.shift();
  if (q?.simId) {
    const other = simById(state, q.simId);
    if (other?.react?.withId === sim.id) other.react = undefined;
  }
  sim.path = [];
}

export function actionLabel(q: ActionRun): string {
  if (q.def === '__aller') return 'Se déplacer';
  if (q.def === '__travail') return 'Partir au travail';
  if (q.def === '__ecole') return 'Partir à l’école';
  if (q.def === '__partir') return 'Rentrer chez soi';
  if (q.def === '__courses') return 'Aller au magasin';
  return ACTIONS[q.def]?.label ?? q.def;
}
export function actionIcon(q: ActionRun): string {
  if (q.def === '__aller') return '👣';
  if (q.def === '__travail') return '💼';
  if (q.def === '__ecole') return '🎒';
  if (q.def === '__partir') return '👋';
  return ACTIONS[q.def]?.icon ?? '❔';
}

// ——————————————————————————————————— Boucle principale

/** avance la simulation de `minutes` minutes de jeu */
export function tick(state: GameState, minutes: number) {
  let left = Math.min(minutes, 240);
  // la carte d'occupation ne change pas pendant un tick : on la calcule une seule fois
  let occ = occupancy(state);
  let objs = state.objects.length;
  while (left > 0) {
    const m = Math.min(1, left);
    if (state.objects.length !== objs) {
      occ = occupancy(state);
      objs = state.objects.length;
    }
    step(state, m, occ);
    left -= m;
  }
}

export function step(state: GameState, m: number, occ: Occupancy) {
  const before = state.time.minute;
  state.time.minute += m;
  state.stats.playMinutes += m;
  // franchissements de minutes entières : événements horaires
  const fromMin = Math.floor(before);
  const toMin = Math.floor(state.time.minute);
  for (let mm = fromMin + 1; mm <= toMin; mm++) onMinute(state, mm % 1440, occ);
  if (state.time.minute >= 1440) {
    state.time.minute -= 1440;
    state.time.day += 1;
    onNewDay(state);
  }
  for (const sim of [...state.sims]) {
    if (sim.away) {
      if (absMinute(state) >= sim.away.until) returnHome(state, sim);
      else workTick(state, sim);
      continue;
    }
    updateSim(state, sim, m, occ);
  }
  for (const h of state.households) for (const p of h.pets) updatePet(state, h, p, m, occ);
}

export function onMinute(state: GameState, minute: number, occ: Occupancy) {
  const wd = weekday(state.time.day);
  if (minute % 60 === 0) hourV34(state, minute / 60, (id) => inviteNeighbor(state, id));
  if (minute === 7 * 60) for (const s of state.sims) if (!s.visitor) refreshWishes(state, s);
  if (minute === 10 * 60)
    for (const h of state.households) {
      if (h.expecting && h.expecting.due <= state.time.day) {
        const parents = state.sims.filter((x) => h.expecting!.parents.includes(x.id));
        bornBaby(state, h, parents);
        sendMail(state, h.id, 'Maternité de Balouville', 'Félicitations !', 'Un beau bébé a rejoint votre famille. Pensez au berceau, au biberon et aux câlins.');
        h.expecting = undefined;
      }
    }
  for (const sim of state.sims) {
    if (sim.away || sim.visitor || sim.stage === 'bebe') continue;
    if (state.town) continue; // en ville : pas de départ au travail ni à l'école
    // travail
    if (sim.job) {
      const c = CAREERS_BY_ID[sim.job.careerId];
      if (c && c.days.includes(wd) && sim.job.lastPaidDay !== state.time.day) {
        const leave = c.start * 60 - 45;
        if (minute === ((leave % 1440) + 1440) % 1440 && !sim.queue.some((q) => q.def === '__travail')) {
          queueAction(state, sim.id, '__travail', { kind: 'tile', ...exitPoint(state) }, { front: true });
          bubble(state, sim, '💼', 20);
          log(state, `${sim.firstName} part au travail (${c.levels[sim.job.level].title}).`, 'travail');
        }
        if (minute === c.start * 60 % 1440 && !sim.away) leaveFor(state, sim, 'travail');
      }
    }
    // école (lundi → vendredi)
    if ((sim.stage === 'enfant' || sim.stage === 'ado') && wd < 5) {
      if (minute === 7 * 60 + 30 && !sim.queue.some((q) => q.def === '__ecole')) {
        queueAction(state, sim.id, '__ecole', { kind: 'tile', ...exitPoint(state) }, { front: true });
        bubble(state, sim, '🎒', 20);
      }
      if (minute === 8 * 60 && !sim.away && sim.queue[0]?.def === '__ecole') leaveFor(state, sim, 'ecole');
    }
  }
  // un voisin passe parfois dire bonjour en fin d'après-midi
  if (minute === 17 * 60 && state.neighbors.length && !state.sims.some((s) => s.visitor) && Math.random() < (state.time.day < 2 ? 0.8 : 0.3)) {
    const n = pick(state.neighbors.filter((x) => x.stage !== 'enfant'));
    if (n) inviteNeighbor(state, n.id);
  }
  // libre arbitre des visiteurs : départ
  for (const v of state.sims.filter((s) => s.visitor)) {
    if (absMinute(state) >= v.visitor!.leaveAt && !v.queue.some((q) => q.def === '__partir')) {
      queueAction(state, v.id, '__partir', { kind: 'tile', ...exitPoint(state) }, { front: true });
    }
  }
  void occ;
}

export function leaveFor(state: GameState, sim: Sim, reason: 'travail' | 'ecole' | 'courses' | 'balade', minutesAway?: number) {
  const now = absMinute(state);
  let until = now + (minutesAway ?? 60);
  if (reason === 'travail' && sim.job) {
    const c = CAREERS_BY_ID[sim.job.careerId];
    until = state.time.day * 1440 + (c.start + c.hours) * 60;
    if (until <= now) until = now + c.hours * 60;
  }
  if (reason === 'ecole') until = state.time.day * 1440 + 15 * 60;
  // les actions en cours sont abandonnées
  sim.queue = [];
  sim.path = [];
  sim.react = undefined;
  const ex = exitPoint(state);
  sim.pos = { x: ex.x + 0.5, y: ex.y + 0.5, l: 0 };
  sim.away = { reason, until };
}

export function returnHome(state: GameState, sim: Sim) {
  const reason = sim.away!.reason;
  const place = sim.away!.place;
  const ex = exitPoint(state);
  sim.away = undefined;
  sim.pos = { x: ex.x + 0.5, y: ex.y + 0.5, l: 0 };
  sim.path = [];
  const h = householdOf(state, sim);
  const n = sim.needs;
  const car = carQuality(state, sim);
  if (reason === 'travail' && sim.job && h) {
    const c = CAREERS_BY_ID[sim.job.careerId];
    const lvl = c.levels[sim.job.level];
    const factor = car >= 2 ? 0.6 : car >= 1 ? 0.8 : 1;
    n.faim -= c.hours * 5.5 * factor;
    n.soif -= c.hours * 6 * factor;
    n.energie -= c.hours * 5.5 * factor;
    n.hygiene -= c.hours * 4 * factor;
    n.distraction -= c.hours * 4.5 * factor;
    n.social = Math.min(100, n.social + 15);
    clampNeeds(sim);
    const day = workDayResult(state, sim);
    if (day.mood) addMoodlet(state, sim, 'journee', day.mood > 0 ? 'Bonne journée de travail' : 'Journée difficile', clamp(day.mood, -15, 15), 360);
    const mood = simMood(state, sim);
    const pay = Math.round(lvl.salary * (0.85 + 0.3 * (mood / 100)) * day.bonus + day.money);
    earn(state, h, pay);
    sim.job.daysWorked += 1;
    sim.job.lastPaidDay = state.time.day;
    const skill = sim.skills[c.skill];
    const next = c.levels[sim.job.level + 1];
    let delta = (mood - 45) / 3 + (skill >= lvl.skill + 1 ? 6 : 2);
    if (sim.kindness < -50) delta -= 3;
    if (sim.traits?.includes('ambitieux')) delta += 3;
    delta += day.perf;
    sim.job.performance = clamp(sim.job.performance + delta, 0, 100);
    log(state, `${sim.firstName} rentre du travail : +${pay} §`, 'argent');
    if (car >= 2) addMoodlet(state, sim, 'bolide', 'Trajet en bolide !', 12, 240);
    if (next && sim.job.performance >= 85 && skill >= next.skill) {
      sim.job.level += 1;
      sim.job.performance = 45;
      addMoodlet(state, sim, 'promo', 'Promotion !', 20, 24 * 60);
      emit(state, { type: 'sound', id: 'fanfare' });
      lifeEvent(state, sim, { kind: 'promo' });
      const rw = rewardFor(c.id);
      if (rw && sim.job.level === 2 && !h.unlocks.includes(rw.id)) {
        h.unlocks.push(rw.id);
        sendMail(state, h.id, c.name, `Récompense : ${rw.name}`, `Pour vous remercier, la direction vous offre : ${rw.name}. Vous le trouverez gratuitement en mode Achat.`);
      }
      sendMail(state, h.id, c.name, `Promotion de ${sim.firstName} !`, `Félicitations ${fullName(sim)} ! Vous devenez ${next.title}. Votre nouveau salaire : ${next.salary} § par jour.`);
      log(state, `🎉 ${sim.firstName} est promu(e) ${next.title} !`, 'travail');
    } else if (next && sim.job.performance >= 85 && skill < next.skill) {
      bubble(state, sim, '📈', 40);
      if (sim.job.daysWorked % 3 === 0) log(state, `${sim.firstName} doit améliorer sa compétence ${c.skill} (niveau ${next.skill}) pour être promu(e).`, 'travail');
    }
    if (sim.job.performance <= 0) {
      sendMail(state, h.id, c.name, 'Licenciement', `${fullName(sim)}, votre manque de motivation nous oblige à mettre fin à votre contrat. Prenez soin de vous et retentez votre chance !`);
      log(state, `${sim.firstName} a été licencié(e)…`, 'alerte');
      lifeEvent(state, sim, { kind: 'licencie' });
      addMoodlet(state, sim, 'vire', 'Licencié(e)', -20, 24 * 60);
      sim.job = undefined;
    }
  } else if (reason === 'ecole') {
    n.faim -= 25;
    n.energie -= 20;
    n.distraction -= 20;
    n.social = Math.min(100, n.social + 25);
    clampNeeds(sim);
    log(state, `${sim.firstName} rentre de l'école.`, 'info', false);
    schoolDay(state, sim, (hid, from, subject, body) => sendMail(state, hid, from, subject, body));
  } else if (reason === 'balade') {
    n.distraction = Math.min(100, n.distraction + 55);
    addMoodlet(state, sim, 'balade', car >= 2 ? 'Balade en bolide' : 'Balade en voiture', car >= 2 ? 18 : 8, 300);
  } else if (reason === 'sortie') {
    returnFromOuting(state, sim, place);
  } else if (reason === 'courses') {
    n.social = Math.min(100, n.social + 8);
    log(state, `${sim.firstName} rentre des courses.`, 'info', false);
  }
}

export function carQuality(state: GameState, sim: Sim) {
  const cars = state.objects.filter((o) => o.householdId === sim.householdId && CATALOG_BY_ID[o.type]?.fx?.includes('car'));
  return cars.reduce((a, o) => Math.max(a, CATALOG_BY_ID[o.type].quality ?? 1), 0);
}

export function earn(state: GameState, h: Household, amount: number, silent = false) {
  if (!silent) emit(state, { type: 'sound', id: 'coin' });
  const beforeTier = tierForEarned(h.earnedTotal);
  h.money += amount;
  h.earnedTotal += amount;
  const after = tierForEarned(h.earnedTotal);
  if (after > beforeTier) {
    const t = TIERS[after];
    sendMail(state, h.id, 'Catalogue BalouDéco', `Nouveau catalogue « ${t.label} » !`, `Grâce à votre réussite, de nouveaux objets et revêtements sont désormais disponibles en mode Achat. Faites-vous plaisir !`);
    log(state, `🛍️ Catalogue « ${t.label} » débloqué !`, 'argent');
  }
}

export function sendMail(state: GameState, householdId: string, from: string, subject: string, body: string, offerCareer?: string) {
  emit(state, { type: 'sound', id: 'mail' });
  state.mail.push({ id: uid(state, 'm'), day: state.time.day, from, subject, body, read: false, householdId, offerCareer });
  if (state.mail.length > 80) state.mail.splice(0, state.mail.length - 80);
}

export function onNewDay(state: GameState) {
  if (state.town) return; // la maison gère la journée (factures, âges…)
  const day = state.time.day;
  for (const h of state.households) {
    // petites annonces du jour
    const pool = [...CAREERS].sort(() => Math.random() - 0.5);
    h.jobOffers = pool.slice(0, 4).map((c) => c.id);
    // factures hebdomadaires
    if (day % 7 === 0) {
      const value = state.objects.filter((o) => o.householdId === h.id).reduce((a, o) => a + (CATALOG_BY_ID[o.type]?.price ?? 0), 0);
      const surface = state.floors.reduce((a, f) => a + f.tiles.filter(Boolean).length, 0);
      // eau, électricité, taxe foncière (surface) et assurance (valeur des biens, plafonnée)
      const bill = Math.round(40 + surface * 3 + Math.min(4000, value * 0.004));
      h.money -= bill;
      sendMail(state, h.id, 'Trésor public', 'Factures de la semaine', `Eau, électricité et taxes : ${bill} § ont été prélevés.${h.money < 0 ? '\nAttention : votre compte est à découvert !' : ''}`);
      log(state, `Factures payées : −${bill} §`, 'argent');
    }
    if (h.zone) {
      h.money -= APARTMENT_RENT;
    }
    // animaux
    for (const p of h.pets) if (p.needs.faim < 15) log(state, `${p.name} a très faim !`, 'alerte');
  }
  // personnalité : gentillesse selon les soins reçus
  for (const sim of state.sims) {
    if (sim.visitor) continue;
    if (sim.careSamples > 0) {
      const avg = sim.careToday / sim.careSamples;
      const before = sim.kindness;
      // évolution lente, avec inertie près des extrêmes
      let d = avg >= 65 ? 2 : avg >= 50 ? 0.5 : avg < 35 ? -3 : -1;
      if ((d > 0 && sim.kindness > 60) || (d < 0 && sim.kindness < -60)) d /= 2;
      // un caractère revient doucement vers l'équilibre quand tout va « moyennement »
      if (avg >= 45 && avg < 60 && Math.abs(sim.kindness) > 30) d -= Math.sign(sim.kindness) * 0.5;
      sim.kindness = clamp(sim.kindness + d, -100, 100);
      if (before > -40 && sim.kindness <= -40) log(state, `${sim.firstName} devient irritable… occupez-vous mieux de lui/elle !`, 'alerte');
      if (before < 40 && sim.kindness >= 40) log(state, `${sim.firstName} est d'une gentillesse rayonnante.`, 'social');
    }
    sim.careToday = 0;
    sim.careSamples = 0;
  }
  // un voisin écrit parfois
  if (Math.random() < 0.35 && state.neighbors.length) {
    const n = pick(state.neighbors);
    const h = state.households.find((x) => x.id === state.activeHousehold) ?? state.households[0];
    if (h) sendMail(state, h.id, `${n.firstName} ${n.lastName}`, 'Petit mot du voisinage', `Bonjour ! Je suis ${n.firstName}, j'habite au ${n.address}. Passez me voir quand vous voulez, ou invitez-moi par téléphone !`);
  }
  newDayV34(state, (hid, from, subject, body) => sendMail(state, hid, from, subject, body));
  log(state, `Nouveau jour : ${['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'][weekday(day)]} (jour ${day + 1})`, 'info', false);
}

export function clampNeeds(sim: Sim) {
  for (const k of Object.keys(sim.needs) as NeedKey[]) sim.needs[k] = clamp(sim.needs[k], 0, 100);
}

export function decorBonus(state: GameState, sim: Sim) {
  let d = 0;
  for (const o of state.objects) {
    if (o.l !== sim.pos.l) continue;
    if (o.householdId && o.householdId !== sim.householdId) continue;
    const dec = CATALOG_BY_ID[o.type]?.decor;
    if (!dec) continue;
    const dist = Math.abs(o.x + 0.5 - sim.pos.x) + Math.abs(o.y + 0.5 - sim.pos.y);
    if (dist < 8) d += dec;
  }
  return Math.min(12, d * 0.8);
}

export function moodOf(state: GameState, sim: Sim) {
  const tm = (sim.traits ?? []).reduce((a, t) => a + (TRAITS_BY_ID[t]?.mood ?? 0), 0);
  return simMood(state, sim, decorBonus(state, sim) + tm);
}

export function updateSim(state: GameState, sim: Sim, m: number, occ: Occupancy) {
  const now = absMinute(state);
  // besoins
  const kid = sim.stage === 'enfant';
  const asleep = sleeping(sim);
  for (const k of Object.keys(NEED_DECAY) as NeedKey[]) {
    let d = NEED_DECAY[k];
    if (asleep) d *= k === 'energie' ? 0 : 0.35;
    if (kid && k === 'distraction') d *= 1.3;
    if (sim.visitor) d *= 0.4;
    for (const t of sim.traits ?? []) d *= TRAITS_BY_ID[t]?.decay?.[k] ?? 1;
    d *= perkDecay(sim, k) * weatherDecay(state, k);
    if (sim.stage === 'bebe' && (k === 'energie' || k === 'soif')) d *= k === 'soif' ? 0 : 0.8;
    sim.needs[k] -= d * m;
  }
  // humeur (échantillon pour la personnalité)
  if (Math.floor(state.time.minute) % 30 === 0 && m >= 1 - 1e-9) {
    sim.careToday += moodOf(state, sim);
    sim.careSamples += 1;
  } else if (Math.random() < m / 30) {
    sim.careToday += moodOf(state, sim);
    sim.careSamples += 1;
  }
  // alertes critiques
  if (sim.needs.faim <= 0 && sim.stage !== 'bebe') {
    if (!sim.moodlets.some((x) => x.id === 'affame' && x.until > now)) lifeEvent(state, sim, { kind: 'faim' });
    addMoodlet(state, sim, 'affame', 'Affamé(e)', -25, 60);
  }
  if (sim.needs.soif <= 0) addMoodlet(state, sim, 'assoiffe', 'Assoiffé(e)', -20, 60);
  if (sim.needs.hygiene <= 5) addMoodlet(state, sim, 'sale', 'Se sent sale', -12, 60);
  if (sim.needs.energie <= 0 && !asleep && sim.stage !== 'bebe') {
    sim.queue = [];
    sim.path = [];
    sim.react = { anim: 'sleep', until: now + 240 };
    addMoodlet(state, sim, 'effondre', 'S’est effondré(e) de fatigue', -15, 480);
    log(state, `${sim.firstName} s'effondre de fatigue !`, 'alerte');
  }
  if (sim.stage === 'bebe') {
    updateBaby(state, sim, m);
    if (sim.react && now >= sim.react.until) sim.react = undefined;
    if (sim.bubble && now >= sim.bubble.until) sim.bubble = undefined;
    clampNeeds(sim);
    return;
  }
  // réaction (cible d'une interaction ou évanoui)
  if (sim.react) {
    if (now >= sim.react.until) sim.react = undefined;
    else {
      if (sim.react.anim === 'sleep' && !sim.react.withId) sim.needs.energie += 0.2 * m;
      clampNeeds(sim);
      return;
    }
  }
  if (sim.bubble && now >= sim.bubble.until) sim.bubble = undefined;

  const q = sim.queue[0];
  if (!q) {
    clampNeeds(sim);
    autonomy(state, sim, occ);
    return;
  }
  processAction(state, sim, q, m, occ);
  clampNeeds(sim);
}

// ——————————————————————————————————— Exécution d'une action

export function targetGoals(state: GameState, sim: Sim, q: ActionRun, occ: Occupancy): { goals: Pt[]; allow?: Set<string>; standOn?: Pt } | null {
  const def = ACTIONS[q.def];
  if (q.tile) return { goals: [q.tile] };
  if (q.objId) {
    const o = state.objects.find((ob) => ob.id === q.objId);
    if (!o) return null;
    if (def?.spot === 'on') {
      const tiles = objTiles(o);
      const allow = new Set(tiles.map((t) => key(t.x, t.y, t.l)));
      return { goals: tiles, allow };
    }
    const spots = useSpots(state, occ, o);
    if (def && SIT_ANIMS.has(def.anim)) {
      const seats = freeSeatsNear(state, sim, o);
      if (seats.length) return { goals: seats.map((x) => ({ x: x.x, y: x.y, l: x.l })), allow: new Set(seats.map((x) => key(x.x, x.y, x.l))) };
    }
    return { goals: spots };
  }
  if (q.simId) {
    const other = simById(state, q.simId);
    if (!other || other.away) return null;
    const c = { x: Math.floor(other.pos.x), y: Math.floor(other.pos.y), l: other.pos.l };
    const goals = [
      { x: c.x + 1, y: c.y, l: c.l },
      { x: c.x - 1, y: c.y, l: c.l },
      { x: c.x, y: c.y + 1, l: c.l },
      { x: c.x, y: c.y - 1, l: c.l },
    ].filter((p) => inLot(state, p.x, p.y) && walkable(state, occ, p));
    return { goals };
  }
  if (q.petId) {
    const pet = state.households.flatMap((h) => h.pets).find((p) => p.id === q.petId);
    if (!pet) return null;
    const c = { x: Math.floor(pet.pos.x), y: Math.floor(pet.pos.y), l: pet.pos.l };
    return { goals: [c, { x: c.x + 1, y: c.y, l: c.l }, { x: c.x, y: c.y + 1, l: c.l }, { x: c.x - 1, y: c.y, l: c.l }, { x: c.x, y: c.y - 1, l: c.l }].filter((p) => inLot(state, p.x, p.y) && walkable(state, occ, p)) };
  }
  return { goals: [] }; // action sur soi
}

export const SIT_ANIMS = new Set(['eat', 'type', 'write', 'read']);

export function freeSeatsNear(state: GameState, sim: Sim, o: PlacedObject) {
  const tiles = objTiles(o);
  return state.objects.filter((c) => {
    if (c.l !== o.l || !isSeat(c.type) || c.id === o.id) return false;
    if (state.sims.some((x) => x.id !== sim.id && !x.away && (x.queue[0]?.seatId === c.id || x.queue[0]?.objId === c.id) && x.queue[0]?.started)) return false;
    const near = objTiles(c).some((ct) => tiles.some((t) => Math.abs(t.x - ct.x) + Math.abs(t.y - ct.y) === 1));
    return near && objUsable(state, sim, c);
  }).flatMap((c) => objTiles(c).slice(0, 1));
}

export function moveAlong(sim: Sim, m: number): boolean {
  let budget = WALK_SPEED * m;
  while (budget > 0 && sim.path.length) {
    const n = sim.path[0];
    if (n.l !== sim.pos.l) {
      sim.pos = { x: n.x + 0.5, y: n.y + 0.5, l: n.l };
      sim.path.shift();
      budget -= 0.8;
      continue;
    }
    const tx = n.x + 0.5;
    const ty = n.y + 0.5;
    const dx = tx - sim.pos.x;
    const dy = ty - sim.pos.y;
    const dist = Math.hypot(dx, dy);
    orient(sim, dx, dy);
    if (dist <= budget) {
      sim.pos.x = tx;
      sim.pos.y = ty;
      budget -= dist;
      sim.path.shift();
    } else {
      sim.pos.x += (dx / dist) * budget;
      sim.pos.y += (dy / dist) * budget;
      budget = 0;
    }
  }
  return sim.path.length === 0;
}

export function fail(state: GameState, sim: Sim, msg: string) {
  bubble(state, sim, '❓', 30);
  const q = sim.queue[0];
  if (q?.objId) (sim.avoid ??= {})[q.objId] = absMinute(state) + 180;
  if (!sim.queue[0]?.auto) log(state, `${sim.firstName} : ${msg}`, 'alerte');
  endAction(state, sim, false);
}

export function processAction(state: GameState, sim: Sim, q: ActionRun, m: number, occ: Occupancy) {
  const def = ACTIONS[q.def];
  if (!q.started) {
    // calcul du chemin
    if (!sim.path.length && !q.arrived) {
      const tg = targetGoals(state, sim, q, occ);
      if (!tg) return fail(state, sim, 'cible introuvable');
      if (tg.goals.length) {
        const here = { x: Math.floor(sim.pos.x), y: Math.floor(sim.pos.y), l: sim.pos.l };
        const p = findPath(state, occ, here, tg.goals, tg.allow);
        if (!p) return fail(state, sim, `impossible d'y accéder`);
        sim.path = p;
        if (!p.length) q.arrived = true;
      } else q.arrived = true;
    }
    if (sim.path.length) {
      const done = moveAlong(sim, m);
      if (!done) return;
      q.arrived = true;
    }
    // arrivée : vérifier que la cible n'a pas bougé (sim / animal)
    if (q.simId) {
      const other = simById(state, q.simId);
      if (!other || other.away) return fail(state, sim, 'la personne est partie');
      const d = Math.abs(other.pos.x - sim.pos.x) + Math.abs(other.pos.y - sim.pos.y);
      if (d > 1.7 || other.pos.l !== sim.pos.l) {
        q.arrived = false;
        q.waited = (q.waited ?? 0) + 1;
        if (q.waited > 12) return fail(state, sim, 'impossible de rattraper ' + other.firstName);
        return;
      }
    }
    return startAction(state, sim, q, def, m);
  }
  if (!def) return endAction(state, sim, true);
  doAction(state, sim, q, def, m);
}

export function face(sim: Sim, x: number, y: number) {
  orient(sim, x - sim.pos.x, y - sim.pos.y);
}

/** orientation à l'écran (iso) : gauche/droite + face/dos, en 8 directions */
export function orient(o: { dir: 1 | -1; back?: boolean }, dx: number, dy: number) {
  const sx = dx - dy;
  const sy = dx + dy;
  if (Math.abs(sx) > 0.01) o.dir = sx > 0 ? 1 : -1;
  if (Math.abs(sy) > 0.01) o.back = sy < 0;
}

/** sens du regard d'un siège ou d'un lit selon sa rotation */
export function seatFacing(rot: number): { dx: number; dy: number } {
  return [{ dx: 0, dy: 1 }, { dx: -1, dy: 0 }, { dx: 0, dy: -1 }, { dx: 1, dy: 0 }][rot % 4];
}

export const SEATS = new Set(['chaise', 'chaise-pliante', 'fauteuil', 'canape', 'tabouret', 'chaise-bureau', 'banc', 'pouf', 'canape-angle', 'chaise-design', 'fauteuil-oeuf', 'transat']);
export const isSeat = (type: string) => SEATS.has(type);

