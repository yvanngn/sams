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

export type Target =
  | { kind: 'obj'; id: string }
  | { kind: 'sim'; id: string }
  | { kind: 'pet'; id: string }
  | { kind: 'self' }
  | { kind: 'tile'; x: number; y: number; l: number };

export interface ActionOption { def: ActionDef; enabled: boolean; reason?: string }

const WALK_SPEED = 2.6; // cases / minute de jeu
const NEED_DECAY: Record<NeedKey, number> = { faim: 0.085, soif: 0.12, energie: 0.062, hygiene: 0.055, distraction: 0.075, social: 0.045 };

export const isAdultish = (s: { stage: string }) => s.stage === 'adulte' || s.stage === 'senior';
export const simById = (state: GameState, id?: string) => state.sims.find((s) => s.id === id);
export const householdOf = (state: GameState, sim: Sim): Household | undefined => state.households.find((h) => h.id === sim.householdId);

function sleeping(s: Sim) {
  const q = s.queue[0];
  return (q?.started && ACTIONS[q.def]?.anim === 'sleep') || s.react?.anim === 'sleep';
}

function objUsable(state: GameState, sim: Sim, o: PlacedObject) {
  if (!o.householdId) return true;
  if (o.householdId === sim.householdId) return true;
  if (sim.visitor) return true;
  return false;
}

function capacity(o: PlacedObject) {
  const d = CATALOG_BY_ID[o.type];
  if (!d) return 1;
  if (d.cat === 'camping' && o.type === 'tente') return 2;
  if (d.w * d.d >= 4 && d.cat !== 'jardin') return 2;
  if (o.type === 'canape' || o.type === 'lit-double') return 2;
  if (o.type === 'table-cuisine' || o.type === 'piscine' || o.type === 'feu-camp' || o.type === 'cheminee' || o.type === 'barbecue') return 4;
  return 1;
}

function usersOf(state: GameState, objId: string, except?: string) {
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

function hasPantry(h: Household, kind: 'nourriture' | 'boisson') {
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

function endAction(state: GameState, sim: Sim, _completed: boolean) {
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

function step(state: GameState, m: number, occ: Occupancy) {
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

function onMinute(state: GameState, minute: number, occ: Occupancy) {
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

function leaveFor(state: GameState, sim: Sim, reason: 'travail' | 'ecole' | 'courses' | 'balade', minutesAway?: number) {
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

function returnHome(state: GameState, sim: Sim) {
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

function carQuality(state: GameState, sim: Sim) {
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

function onNewDay(state: GameState) {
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

function clampNeeds(sim: Sim) {
  for (const k of Object.keys(sim.needs) as NeedKey[]) sim.needs[k] = clamp(sim.needs[k], 0, 100);
}

function decorBonus(state: GameState, sim: Sim) {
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

function updateSim(state: GameState, sim: Sim, m: number, occ: Occupancy) {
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

function targetGoals(state: GameState, sim: Sim, q: ActionRun, occ: Occupancy): { goals: Pt[]; allow?: Set<string>; standOn?: Pt } | null {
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

const SIT_ANIMS = new Set(['eat', 'type', 'write', 'read']);

function freeSeatsNear(state: GameState, sim: Sim, o: PlacedObject) {
  const tiles = objTiles(o);
  return state.objects.filter((c) => {
    if (c.l !== o.l || !isSeat(c.type) || c.id === o.id) return false;
    if (state.sims.some((x) => x.id !== sim.id && !x.away && (x.queue[0]?.seatId === c.id || x.queue[0]?.objId === c.id) && x.queue[0]?.started)) return false;
    const near = objTiles(c).some((ct) => tiles.some((t) => Math.abs(t.x - ct.x) + Math.abs(t.y - ct.y) === 1));
    return near && objUsable(state, sim, c);
  }).flatMap((c) => objTiles(c).slice(0, 1));
}

function moveAlong(sim: Sim, m: number): boolean {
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

function fail(state: GameState, sim: Sim, msg: string) {
  bubble(state, sim, '❓', 30);
  const q = sim.queue[0];
  if (q?.objId) (sim.avoid ??= {})[q.objId] = absMinute(state) + 180;
  if (!sim.queue[0]?.auto) log(state, `${sim.firstName} : ${msg}`, 'alerte');
  endAction(state, sim, false);
}

function processAction(state: GameState, sim: Sim, q: ActionRun, m: number, occ: Occupancy) {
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

function face(sim: Sim, x: number, y: number) {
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

const SEATS = new Set(['chaise', 'chaise-pliante', 'fauteuil', 'canape', 'tabouret', 'chaise-bureau', 'banc', 'pouf', 'canape-angle', 'chaise-design', 'fauteuil-oeuf', 'transat']);
export const isSeat = (type: string) => SEATS.has(type);

function startAction(state: GameState, sim: Sim, q: ActionRun, def: ActionDef | undefined, _m: number) {
  const h = householdOf(state, sim);
  const now = absMinute(state);
  // actions spéciales
  switch (q.def) {
    case '__aller':
      return endAction(state, sim, true);
    case '__travail':
      return leaveFor(state, sim, 'travail');
    case '__ecole':
      return leaveFor(state, sim, 'ecole');
    case '__partir': {
      // un visiteur rentre chez lui
      state.sims = state.sims.filter((s) => s.id !== sim.id);
      log(state, `${sim.firstName} rentre chez lui/elle.`, 'social', false);
      return;
    }
  }
  if (!def) return endAction(state, sim, false);
  const obj = q.objId ? state.objects.find((o) => o.id === q.objId) : undefined;
  if (q.objId && !obj) return fail(state, sim, 'l’objet a disparu');
  if (obj) {
    // objet occupé ?
    if (usersOf(state, obj.id, sim.id) >= capacity(obj)) {
      q.waited = (q.waited ?? 0) + 1;
      bubble(state, sim, '⏳', 5);
      if (q.waited > 90) return fail(state, sim, `${CATALOG_BY_ID[obj.type]?.name} est occupé`);
      return;
    }
    const tiles = objTiles(obj);
    const cx = tiles.reduce((a, t) => a + t.x, 0) / tiles.length + 0.5;
    const cy = tiles.reduce((a, t) => a + t.y, 0) / tiles.length + 0.5;
    const seat = def.spot !== 'on' ? state.objects.find((c) => isSeat(c.type) && c.l === sim.pos.l && objTiles(c).some((t) => t.x === Math.floor(sim.pos.x) && t.y === Math.floor(sim.pos.y))) : undefined;
    if (seat) {
      q.seatId = seat.id;
      sim.pos = { x: Math.floor(sim.pos.x) + 0.5, y: Math.floor(sim.pos.y) + 0.5, l: sim.pos.l };
      face(sim, cx, cy);
    }
    if (def.spot === 'on') {
      const used = usersOf(state, obj.id, sim.id);
      const t = tiles[Math.min(tiles.length - 1, used * Math.max(1, Math.floor(tiles.length / 2)))];
      sim.pos = { x: t.x + 0.5, y: t.y + 0.5, l: obj.l };
      if (tiles.length >= 4 && used === 0) sim.pos = { x: tiles[0].x + 0.5, y: cy, l: obj.l };
      // assis ou couché dans le sens du meuble
      const f = seatFacing(obj.rot);
      orient(sim, f.dx, f.dy);
    } else if (!seat) face(sim, cx, cy);
  }
  if (q.def === 'dormir' && sim.needs.energie > 88) {
    bubble(state, sim, '🙅', 20);
    if (!q.auto) log(state, `${sim.firstName} n'a pas sommeil.`, 'info');
    return endAction(state, sim, false);
  }
  // coût / garde-manger
  if (def.usesPantry && h) {
    const prod = takePantry(h, def.usesPantry, sim.tastes.food);
    if (prod) {
      q.product = prod;
      const p = PRODUCTS_BY_ID[prod];
      if (p?.tasteMatch && p.tasteMatch === sim.tastes.food) {
        addMoodlet(state, sim, 'plat-prefere', `Mon plat préféré : ${p.name.toLowerCase()} !`, 10, 240);
        lifeEvent(state, sim, { kind: 'eatfav' });
      }
      else if (p?.bonus) addMoodlet(state, sim, 'bon-repas', 'Bon repas', 4 * p.bonus, 180);
    } else if (def.cost) {
      if (h.money < def.cost) return fail(state, sim, 'plus de provisions et pas assez d’argent');
      h.money -= def.cost;
    }
  } else if (def.cost && h) {
    if (h.money < def.cost) return fail(state, sim, 'pas assez d’argent');
    h.money -= def.cost;
  }
  // utilitaires : ouvrent une fenêtre de l'interface
  if (h) {
    const open = (panel: 'mail' | 'jobs' | 'store' | 'pets' | 'neighbors' | 'wardrobe' | 'outing' | 'bank' | 'rewards', delivery?: boolean) => emit(state, { type: 'open', panel, simId: sim.id, householdId: h.id, delivery });
    switch (q.def) {
      case 'courrier':
        open('mail');
        break;
      case 'journal':
      case 'chercher-emploi':
        open('jobs');
        break;
      case 'commander':
        open('store', true);
        break;
      case 'adopter':
        open('pets');
        break;
      case 'inviter':
        open('neighbors');
        break;
      case 'changer-tenue':
        open('wardrobe');
        break;
      case 'sortir':
        open('outing');
        break;
      case 'banque':
        open('bank');
        break;
      case 'recompenses':
        open('rewards');
        return endAction(state, sim, true);
      case 'aller-courses':
        leaveFor(state, sim, 'courses', 60);
        open('store', false);
        return;
      case 'conduire':
        log(state, `${sim.firstName} part faire un tour en voiture.`, 'info');
        emit(state, { type: 'sound', id: 'car' });
        leaveFor(state, sim, 'balade', 90);
        return;
    }
  }
  if (obj) {
    const why = objActionOk(state, obj, q.def);
    if (why) return fail(state, sim, why);
  }
  // interactions sociales
  if (def.spot === 'sim' && q.simId) {
    const other = simById(state, q.simId)!;
    if (other.stage === 'bebe') {
      face(sim, other.pos.x, other.pos.y);
      babyCare(state, sim, other, q.def);
      q.started = true;
      bubble(state, sim, def.icon, 15);
      emit(state, { type: 'sound', id: 'love', simId: sim.id });
      return;
    }
    if (q.def === 'aider-devoirs' && other.school) other.school.grade = Math.min(100, other.school.grade + 4);
    face(sim, other.pos.x, other.pos.y);
    face(other, sim.pos.x, sim.pos.y);
    if (!socialOutcome(state, sim, other, def)) return endAction(state, sim, false);
    if (other.queue[0]?.started && ACTIONS[other.queue[0].def]?.anim === 'sleep') {
      other.queue.shift();
      addMoodlet(state, other, 'reveille', 'Réveillé(e) en sursaut', -8, 120);
    }
    other.react = { anim: def.anim, until: now + def.duration, withId: sim.id };
  }
  if (def.spot === 'pet' && q.petId && h) {
    const pet = h.pets.find((p) => p.id === q.petId) ?? state.households.flatMap((x) => x.pets).find((p) => p.id === q.petId);
    if (pet) {
      face(sim, pet.pos.x, pet.pos.y);
      pet.path = [];
      pet.wanderAt = now + def.duration + 5;
      if (q.def === 'nourrir-animal') pet.needs.faim = 100;
      if (q.def === 'caresser') pet.needs.affection = Math.min(100, pet.needs.affection + 40);
      if (q.def === 'jouer-animal') pet.needs.affection = Math.min(100, pet.needs.affection + 30);
    }
  }
  q.started = true;
  bubble(state, sim, def.icon, Math.min(def.duration, 30));
  const snd = ANIM_SOUND[def.anim];
  if (snd) emit(state, { type: 'sound', id: snd, simId: sim.id });
}

const ANIM_SOUND: Record<string, string> = {
  eat: 'eat', drink: 'drink', shower: 'shower', sleep: 'sleep', talk: 'babble', laugh: 'laugh', fight: 'fight', music: 'music',
  paint: 'paint', type: 'type', build: 'tools', sculpt: 'tools', cook: 'tools', dance: 'dance', juggle: 'juggle', hug: 'love', kiss: 'love',
  pet: 'pet', play: 'laugh', toilet: 'door', exercise: 'dance',
};

function takePantry(h: Household, kind: 'nourriture' | 'boisson', fav: string): string | null {
  const avail = Object.entries(h.pantry).filter(([p, n]) => n > 0 && PRODUCTS_BY_ID[p]?.kind === kind);
  if (!avail.length) return null;
  avail.sort((a, b) => (PRODUCTS_BY_ID[b[0]].tasteMatch === fav ? 1 : 0) - (PRODUCTS_BY_ID[a[0]].tasteMatch === fav ? 1 : 0));
  const [p] = avail[0];
  h.pantry[p] -= 1;
  if (h.pantry[p] <= 0) delete h.pantry[p];
  return p;
}

function socialOutcome(state: GameState, sim: Sim, other: Sim, def: ActionDef): boolean {
  const so = def.social!;
  const r = getRel(state, sim.id, other.id);
  const charisme = sim.skills.charisme;
  if (so.hostile) {
    r.amitie = clamp(r.amitie + so.amitie, -100, 100);
    r.amour = clamp(r.amour + (so.amour ?? 0), 0, 100);
    if (r.amour < 20) r.together = false;
    sim.kindness = clamp(sim.kindness - 1, -100, 100);
    other.kindness = clamp(other.kindness - 1, -100, 100);
    addMoodlet(state, other, 'agresse', def.id === 'se-battre' ? 'S’est fait frapper !' : 'Insulté(e)', def.id === 'se-battre' ? -20 : -10, 240);
    if (def.id === 'se-battre') {
      lifeEvent(state, sim, { kind: 'bagarre' });
      lifeEvent(state, other, { kind: 'bagarre' });
      const win = sim.skills.sport + Math.random() * 4 > other.skills.sport + Math.random() * 4;
      addMoodlet(state, win ? sim : other, 'victoire', 'A gagné la bagarre', 6, 180);
      addMoodlet(state, win ? other : sim, 'defaite', 'A perdu la bagarre', -12, 240);
      log(state, `🥊 ${sim.firstName} et ${other.firstName} se battent ! ${win ? sim.firstName : other.firstName} l'emporte.`, 'social');
    }
    r.statut = relStatus(r);
    return true;
  }
  const otherMood = moodOf(state, other);
  let chance = 0.55 + r.amitie / 200 + (otherMood - 50) / 200 + other.kindness / 400 + charisme * 0.03;
  if (so.romantic) chance += r.amour / 250 - 0.1;
  if (other.kindness < -50) chance -= 0.15;
  chance = clamp(chance, 0.08, 0.97);
  const ok = Math.random() < chance;
  if (!ok) {
    r.amitie = clamp(r.amitie - 4, -100, 100);
    addMoodlet(state, sim, 'rejet', 'Rejeté(e)', -10, 180);
    lifeEvent(state, sim, { kind: 'rejet' });
    bubble(state, sim, '💔', 20);
    bubble(state, other, '😒', 20);
    log(state, `${other.firstName} n'a pas apprécié : « ${def.label} »`, 'social');
    emit(state, { type: 'sound', id: 'sad' });
    r.statut = relStatus(r);
    return false;
  }
  const before = relStatus(r);
  const fm = (sim.traits ?? []).reduce((a, t) => a * (TRAITS_BY_ID[t]?.friend ?? 1), 1) * (sim.perks?.includes('charmant') ? 1.3 : 1);
  const lm = (sim.traits ?? []).reduce((a, t) => a * (TRAITS_BY_ID[t]?.love ?? 1), 1);
  r.amitie = clamp(r.amitie + so.amitie * (1 + charisme * 0.05) * fm, -100, 100);
  r.amour = clamp(r.amour + (so.amour ?? 0) * lm, 0, 100);
  if (def.id === 'demander-couple') {
    r.together = true;
    log(state, `💞 ${sim.firstName} et ${other.firstName} sont en couple !`, 'social');
    emit(state, { type: 'sound', id: 'fanfare' });
    addMoodlet(state, sim, 'couple', 'En couple !', 15, 1440);
    addMoodlet(state, other, 'couple', 'En couple !', 15, 1440);
  }
  if (def.id === 'emmenager' && other.visitor) moveInVisitor(state, sim, other);
  if (def.id === 'avoir-bebe') {
    const h = householdOf(state, sim);
    if (h && !h.expecting) {
      h.expecting = { due: state.time.day + 3, parents: [sim.id, other.id] };
      log(state, `👶 ${sim.firstName} et ${other.firstName} attendent un heureux événement ! (dans 3 jours)`, 'social');
      emit(state, { type: 'sound', id: 'love' });
    }
  }
  if (def.id === 'embrasser') lifeEvent(state, sim, { kind: 'action', target: 'embrasser' });
  if (def.id === 'dire-au-revoir' && other.visitor) other.visitor.leaveAt = absMinute(state);
  r.statut = relStatus(r);
  if (r.statut !== before && ['amis', 'meilleurs amis', 'amoureux'].includes(r.statut)) lifeEvent(state, sim, { kind: 'friend' });
  if (r.statut !== before && ['amis', 'meilleurs amis', 'amoureux'].includes(r.statut)) log(state, `${sim.firstName} et ${other.firstName} sont désormais ${r.statut} !`, 'social');
  return true;
}

function moveInVisitor(state: GameState, host: Sim, v: Sim) {
  const h = householdOf(state, host);
  if (!h) return;
  const nid = v.visitor!.neighborId;
  v.visitor = undefined;
  v.householdId = h.id;
  h.simIds.push(v.id);
  v.queue = [];
  state.neighbors = state.neighbors.filter((n) => n.id !== nid);
  const r = getRel(state, host.id, v.id);
  r.together = true;
  r.statut = 'en couple';
  log(state, `🏡 ${v.firstName} emménage avec la famille ${h.name} !`, 'social');
  addMoodlet(state, host, 'emmenage', 'Vit avec l’être aimé', 20, 2880);
  addMoodlet(state, v, 'emmenage', 'Nouvelle vie à deux', 20, 2880);
}

function doAction(state: GameState, sim: Sim, q: ActionRun, def: ActionDef, m: number) {
  const h = householdOf(state, sim);
  const obj = q.objId ? state.objects.find((o) => o.id === q.objId) : undefined;
  if (q.objId && !obj) return endAction(state, sim, false);
  const quality = obj ? (CATALOG_BY_ID[obj.type]?.quality ?? 1) : 1;
  q.progress += m;
  if (def.effects) {
    for (const [k, v] of Object.entries(def.effects) as [NeedKey, number][]) {
      const mult = v > 0 ? quality : 1;
      sim.needs[k] += v * mult * m + (v > 0 ? NEED_DECAY[k] * m : 0) * (k === 'energie' && def.anim === 'sleep' ? 0 : 1);
    }
  }
  // l'autre participant d'une interaction profite aussi
  if (def.spot === 'sim' && q.simId) {
    const other = simById(state, q.simId);
    if (other && def.effects?.social) other.needs.social = Math.min(100, other.needs.social + def.effects.social * m);
    if (other && def.effects?.distraction) other.needs.distraction = Math.min(100, other.needs.distraction + def.effects.distraction * m * 0.7);
    if (!other || other.away) return endAction(state, sim, false);
  }
  if (def.skill && def.skillRate) {
    const cur = sim.skills[def.skill];
    const mood = moodOf(state, sim);
    const moodFactor = mood > 60 ? 1.25 : mood < 30 ? 0.5 : 1;
    const tl = (sim.traits ?? []).reduce((a, t) => a * (TRAITS_BY_ID[t]?.learn?.[def.skill!] ?? 1), 1);
    const gain = (def.skillRate / 60) * m * (1 / (1 + cur * 0.22)) * moodFactor * (quality > 1 ? 1.15 : 1) * tl;
    const next = Math.min(10, cur + gain);
    if (Math.floor(next) > Math.floor(cur)) {
      log(state, `⭐ ${sim.firstName} atteint le niveau ${Math.floor(next)} en ${def.skill} !`, 'info');
      emit(state, { type: 'sound', id: 'levelup' });
      bubble(state, sim, '⭐', 30);
      lifeEvent(state, sim, { kind: 'skill', target: def.skill, amount: Math.floor(next) });
    }
    sim.skills[def.skill] = next;
    if (sim.tastes.hobby.toLowerCase().startsWith(def.skill.slice(0, 4))) addMoodlet(state, sim, 'passion', 'S’adonne à sa passion', 8, 120);
  }
  if (def.incomePerHourPerLevel && def.skill && h) {
    const lvl = Math.floor(sim.skills[def.skill]);
    if (lvl >= 1) {
      const acc = (obj?.data?.acc as number | undefined) ?? 0;
      const add = (def.incomePerHourPerLevel * lvl * m) / 60;
      const total = acc + add;
      if (obj) (obj.data ??= {}).acc = total % 1;
      if (total >= 1) earn(state, h, Math.floor(total), true);
    }
  }
  const full = def.untilFull && sim.needs[def.untilFull] >= 99.5 && q.progress > 4;
  if (q.progress >= def.duration || full) {
    finishAction(state, sim, q, def, obj);
    endAction(state, sim, true);
  }
}

function finishAction(state: GameState, sim: Sim, q: ActionRun, def: ActionDef, obj?: PlacedObject) {
  const h = householdOf(state, sim);
  if (obj && obj.type === 'potager') gardenAction(state, sim, obj, def.id);
  if (def.id === 'devoirs' && sim.school) sim.school.homework = true;
  if (def.id === 'faire-velo') addMoodlet(state, sim, 'velo', 'Belle balade à vélo', 8, 240);
  if (def.id !== 'recolter') lifeEvent(state, sim, { kind: 'action', target: def.id });
  if (def.incomePerHourPerLevel && def.skill && h) {
    const lvl = Math.floor(sim.skills[def.skill]);
    if (lvl >= 1 && q.progress >= def.duration * 0.9) {
      const what = { peindre: 'une toile', sculpter: 'une sculpture', bricoler: 'un objet', 'ecrire-pc': 'une nouvelle', programmer: 'une appli', piano: 'un concert' }[def.id as string] ?? 'son travail';
      const bonus = Math.round(lvl * lvl * 4);
      earn(state, h, bonus);
      log(state, `${sim.firstName} vend ${what} : +${bonus} §`, 'argent');
    }
  }
  if (def.id === 'nager' || def.id === 'bain') addMoodlet(state, sim, 'detente', 'Détendu(e)', 8, 180);
  if (def.id === 'dormir') {
    const qual = obj ? CATALOG_BY_ID[obj.type]?.quality ?? 1 : 1;
    if (qual < 0.8) addMoodlet(state, sim, 'dos', 'Mal au dos', -6, 240);
    else if (qual >= 1.3) addMoodlet(state, sim, 'reposé', 'Nuit de rêve', 8, 300);
  }
  if (def.anim === 'eat' && q.product) {
    /* moodlets déjà appliqués */
  }
}

// ——————————————————————————————————— Libre arbitre

export function autonomy(state: GameState, sim: Sim, occ: Occupancy) {
  const now = absMinute(state);
  if ((sim.nextAutonomy ?? 0) > now) return;
  sim.nextAutonomy = now + 12 + Math.floor(Math.random() * 10);
  const minute = state.time.minute;
  const night = minute >= 22 * 60 || minute < 6 * 60;
  // sommeil la nuit
  if ((night && sim.needs.energie < 75) || sim.needs.energie < 25) {
    if (tryNeed(state, sim, 'energie', occ, 'dormir')) return;
  }
  const order = (Object.keys(sim.needs) as NeedKey[]).filter((k) => k !== 'energie' || sim.needs.energie < 30).sort((a, b) => sim.needs[a] - sim.needs[b]);
  for (const need of order) {
    if (sim.needs[need] > 55) break;
    if (need === 'social') {
      if (trySocial(state, sim, occ)) return;
      if (sim.needs.social < 30 && Math.random() < 0.5) {
        queueAction(state, sim.id, 'telephoner', { kind: 'self' }, { auto: true });
        return;
      }
      continue;
    }
    if (tryNeed(state, sim, need, occ)) return;
    if (need === 'distraction') {
      queueAction(state, sim.id, sim.skills.jonglage > 2 ? 'jongler' : 'danser', { kind: 'self' }, { auto: true });
      return;
    }
  }
  // s'occuper des bébés
  if (!sim.visitor && isAdultish(sim)) {
    const baby = state.sims.find((b) => b.stage === 'bebe' && b.householdId === sim.householdId && b.pos.l === sim.pos.l && !state.sims.some((o) => o.queue.some((q) => q.simId === b.id)) && Math.min(b.needs.faim, b.needs.hygiene, b.needs.social) < 35);
    if (baby) {
      const act = baby.needs.faim < 35 ? 'nourrir-bebe' : baby.needs.hygiene < 35 ? 'changer-bebe' : 'bercer';
      queueAction(state, sim.id, act, { kind: 'sim', id: baby.id }, { auto: true });
      return;
    }
  }
  // devoirs en fin d'après-midi
  if (sim.school && !sim.school.homework && state.time.minute >= 16 * 60 && state.time.minute < 21 * 60 && Math.random() < 0.5) {
    if (tryNeedAction(state, sim, 'devoirs', occ)) return;
  }
  // s'occuper des animaux affamés
  const hh = householdOf(state, sim);
  if (hh && !sim.visitor && sim.stage !== 'enfant') {
    const hungry = hh.pets.find((p) => p.needs.faim < 30 && p.pos.l === sim.pos.l && !state.sims.some((o) => o.queue.some((q) => q.petId === p.id)));
    if (hungry && hh.money >= 3) {
      queueAction(state, sim.id, 'nourrir-animal', { kind: 'pet', id: hungry.id }, { auto: true });
      return;
    }
  }
  // personnalité : les sims délaissés deviennent agressifs, les choyés sont adorables
  if (sim.kindness <= -40 && Math.random() < 0.18) {
    const victim = nearbySim(state, sim);
    if (victim) {
      queueAction(state, sim.id, Math.random() < 0.35 ? 'se-battre' : 'insulter', { kind: 'sim', id: victim.id }, { auto: true });
      return;
    }
  }
  if (sim.kindness >= 40 && Math.random() < 0.15) {
    const friend = nearbySim(state, sim);
    if (friend) {
      queueAction(state, sim.id, Math.random() < 0.5 ? 'complimenter' : 'discuter', { kind: 'sim', id: friend.id }, { auto: true });
      return;
    }
  }
  // visiteurs : discuter avec la famille
  if (sim.visitor && Math.random() < 0.5) {
    if (trySocial(state, sim, occ)) return;
  }
  // flâner ou pratiquer un loisir
  if (Math.random() < 0.25) {
    if (tryNeed(state, sim, 'distraction', occ)) return;
  }
  if (Math.random() < 0.4) wander(state, sim, occ);
}

function nearbySim(state: GameState, sim: Sim) {
  const c = state.sims.filter((s) => s.id !== sim.id && !s.away && s.pos.l === sim.pos.l && !sleeping(s));
  c.sort((a, b) => Math.hypot(a.pos.x - sim.pos.x, a.pos.y - sim.pos.y) - Math.hypot(b.pos.x - sim.pos.x, b.pos.y - sim.pos.y));
  return c[0];
}

function trySocial(state: GameState, sim: Sim, _occ: Occupancy) {
  const other = nearbySim(state, sim);
  if (!other) return false;
  const r = getRel(state, sim.id, other.id);
  let act = 'discuter';
  if (r.amitie > 30 && Math.random() < 0.4) act = 'plaisanter';
  if (r.amitie > 50 && Math.random() < 0.2) act = 'calin';
  if (r.together && Math.random() < 0.25) act = 'embrasser';
  queueAction(state, sim.id, act, { kind: 'sim', id: other.id }, { auto: true });
  return true;
}

export function tryNeed(state: GameState, sim: Sim, need: NeedKey, occ: Occupancy, onlyAction?: string): boolean {
  const h = householdOf(state, sim);
  const cands: { o: PlacedObject; a: string; score: number }[] = [];
  for (const o of state.objects) {
    if (!objUsable(state, sim, o)) continue;
    if ((sim.avoid?.[o.id] ?? 0) > absMinute(state)) continue;
    const def = CATALOG_BY_ID[o.type];
    if (!def) continue;
    for (const a of def.actions) {
      const ad = ACTIONS[a];
      if (!ad || ad.satisfies !== need) continue;
      if (onlyAction && a !== onlyAction) continue;
      if (objActionOk(state, o, a)) continue;
      if (a === 'devoirs' && !sim.school) continue;
      if (a === 'sieste' && need === 'energie' && !onlyAction) continue;
      if (ad.usesPantry && h && !hasPantry(h, ad.usesPantry) && h.money < (ad.cost ?? 0)) continue;
      if (!ad.usesPantry && ad.cost && h && h.money < ad.cost) continue;
      if (usersOf(state, o.id, sim.id) >= capacity(o)) continue;
      if (sim.visitor && (ad.anim === 'sleep' || ad.anim === 'shower')) continue;
      if (sim.stage === 'enfant' && (a === 'programmer' || a === 'ecrire-pc')) continue;
      if (ad.minStage && !ad.minStage.includes(sim.stage)) continue;
      const dist = Math.abs(o.x - sim.pos.x) + Math.abs(o.y - sim.pos.y) + Math.abs(o.l - sim.pos.l) * 6;
      let score = (def.quality ?? 1) * 20 - dist;
      if (ad.skill && sim.tastes.hobby.toLowerCase().startsWith(ad.skill.slice(0, 4))) score += 12;
      if (a === 'cuisiner' && sim.needs.faim > 25) score += 4;
      if (a === 'grignoter' && sim.needs.faim < 30) score -= 8;
      score += traitScore(sim, a) + Math.random() * 6;
      cands.push({ o, a, score });
    }
  }
  cands.sort((x, y) => y.score - x.score);
  // le meilleur objet réellement accessible
  for (const c of cands.slice(0, 6)) {
    const spots = ACTIONS[c.a].spot === 'on' ? objTiles(c.o) : useSpots(state, occ, c.o);
    if (!spots.length) continue;
    queueAction(state, sim.id, c.a, { kind: 'obj', id: c.o.id }, { auto: true });
    return true;
  }
  return false;
}

function tryNeedAction(state: GameState, sim: Sim, action: string, occ: Occupancy) {
  const o = state.objects.filter((x) => CATALOG_BY_ID[x.type]?.actions.includes(action) && objUsable(state, sim, x) && x.l === sim.pos.l && (sim.avoid?.[x.id] ?? 0) <= absMinute(state))
    .sort((a, b) => Math.abs(a.x - sim.pos.x) + Math.abs(a.y - sim.pos.y) - (Math.abs(b.x - sim.pos.x) + Math.abs(b.y - sim.pos.y)))[0];
  if (!o || !useSpots(state, occ, o).length) return false;
  queueAction(state, sim.id, action, { kind: 'obj', id: o.id }, { auto: true });
  return true;
}

/** préférences liées aux traits de caractère (version 3) */
export function traitScore(sim: Sim, action: string): number {
  const t = sim.traits ?? [];
  let s = 0;
  for (const tr of t) s += TRAIT_PREFS[tr]?.[action] ?? 0;
  return s;
}

function wander(state: GameState, sim: Sim, occ: Occupancy) {
  for (let i = 0; i < 8; i++) {
    const x = Math.floor(sim.pos.x + (Math.random() * 8 - 4));
    const y = Math.floor(sim.pos.y + (Math.random() * 8 - 4));
    const p = { x, y, l: sim.pos.l };
    if (!inLot(state, x, y) || !walkable(state, occ, p)) continue;
    const h = householdOf(state, sim);
    if (h?.zone && (x < h.zone.x0 - 1 || x > h.zone.x1 + 1 || y < h.zone.y0 || y > h.zone.y1 + 1)) continue;
    queueAction(state, sim.id, '__aller', { kind: 'tile', ...p }, { auto: true });
    return;
  }
}

// ——————————————————————————————————— Animaux

function updatePet(state: GameState, h: Household, p: Pet, m: number, occ: Occupancy) {
  p.needs.faim = clamp(p.needs.faim - 0.05 * m, 0, 100);
  p.needs.affection = clamp(p.needs.affection - 0.04 * m, 0, 100);
  const now = absMinute(state);
  if (p.path.length) {
    let budget = 1.8 * m;
    while (budget > 0 && p.path.length) {
      const n = p.path[0];
      if (n.l !== p.pos.l) {
        p.pos = { x: n.x + 0.5, y: n.y + 0.5, l: n.l };
        p.path.shift();
        continue;
      }
      const dx = n.x + 0.5 - p.pos.x;
      const dy = n.y + 0.5 - p.pos.y;
      const d = Math.hypot(dx, dy);
      if (dx - dy !== 0) p.dir = dx - dy > 0 ? 1 : -1;
      if (d <= budget) {
        p.pos.x = n.x + 0.5;
        p.pos.y = n.y + 0.5;
        p.path.shift();
        budget -= d;
      } else {
        p.pos.x += (dx / d) * budget;
        p.pos.y += (dy / d) * budget;
        budget = 0;
      }
    }
    return;
  }
  if (now < p.wanderAt) return;
  p.wanderAt = now + 20 + Math.floor(Math.random() * 40);
  // suivre un membre de la famille ou errer
  const owners = state.sims.filter((s) => s.householdId === h.id && !s.away && s.pos.l === p.pos.l);
  let target: Pt | null = null;
  if (owners.length && Math.random() < 0.5) {
    const o = pick(owners);
    target = { x: Math.floor(o.pos.x) + (Math.random() < 0.5 ? 1 : -1), y: Math.floor(o.pos.y), l: o.pos.l };
  } else {
    target = { x: Math.floor(p.pos.x + Math.random() * 8 - 4), y: Math.floor(p.pos.y + Math.random() * 8 - 4), l: p.pos.l };
  }
  if (!inLot(state, target.x, target.y) || !walkable(state, occ, target)) return;
  const path = findPath(state, occ, { x: Math.floor(p.pos.x), y: Math.floor(p.pos.y), l: p.pos.l }, [target]);
  if (path) p.path = path.slice(0, 12);
}

export function adoptPet(state: GameState, hid: string, species: Pet['species'], name: string, color: string, price: number): string | null {
  const h = state.households.find((x) => x.id === hid);
  if (!h) return 'Foyer inconnu';
  if (h.money < price) return 'Pas assez d’argent';
  if (h.pets.length >= 4) return 'Vous avez déjà 4 animaux';
  h.money -= price;
  const ex = exitPoint(state);
  const lvl = householdLevel(state, h);
  const zone = h.zone;
  const pos = zone ? { x: zone.x0 + 3.5, y: zone.y1 - 0.5, l: lvl } : { x: ex.x + 0.5, y: ex.y - 0.5, l: 0 };
  h.pets.push({ id: uid(state, 'p'), householdId: h.id, name: name || pick(PET_NAMES), species, color, pos, path: [], dir: 1, needs: { faim: 80, affection: 60 }, wanderAt: 0 });
  log(state, `🐾 Bienvenue à ${name} !`, 'social');
  return null;
}

// ——————————————————————————————————— Emploi, magasin, voisins

export function takeJob(state: GameState, simId: string, careerId: string): string | null {
  const sim = simById(state, simId);
  const c = CAREERS_BY_ID[careerId];
  if (!sim || !c) return 'Introuvable';
  if (!c.minStage.includes(sim.stage as 'ado')) return 'Âge requis non atteint';
  sim.job = { careerId, level: 0, performance: 50, daysWorked: 0, lastPaidDay: -1 };
  const h = householdOf(state, sim);
  if (h) sendMail(state, h.id, c.name, `Bienvenue chez nous, ${sim.firstName} !`, `Vous commencez comme ${c.levels[0].title}. Horaires : ${c.start}h → ${c.start + c.hours}h, ${c.days.map((d) => ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'][d]).join(', ')}. Salaire : ${c.levels[0].salary} § par jour. Le covoiturage passe 45 min avant.`);
  log(state, `💼 ${sim.firstName} est embauché(e) : ${c.levels[0].title} !`, 'travail');
  addMoodlet(state, sim, 'embauche', 'Nouveau travail !', 10, 720);
  lifeEvent(state, sim, { kind: 'job' });
  return null;
}

export function quitJob(state: GameState, simId: string) {
  const sim = simById(state, simId);
  if (sim?.job) {
    log(state, `${sim.firstName} démissionne.`, 'travail');
    sim.job = undefined;
  }
}

export function buyGroceries(state: GameState, hid: string, cart: Record<string, number>, delivery: boolean): string | null {
  const h = state.households.find((x) => x.id === hid);
  if (!h) return 'Foyer inconnu';
  let total = delivery ? 15 : 0;
  for (const [id, n] of Object.entries(cart)) total += (PRODUCTS_BY_ID[id]?.price ?? 0) * n;
  if (total > h.money) return 'Pas assez d’argent';
  h.money -= total;
  for (const [id, n] of Object.entries(cart)) {
    const p = PRODUCTS_BY_ID[id];
    if (!p || n <= 0) continue;
    h.pantry[id] = (h.pantry[id] ?? 0) + p.portions * n;
  }
  log(state, `🛒 Courses : −${total} §`, 'argent');
  return null;
}

/** consommer un produit de loisir (jeu de cartes, magazine…) */
export function useLeisure(state: GameState, simId: string, productId: string) {
  const sim = simById(state, simId);
  if (!sim) return;
  const h = householdOf(state, sim);
  if (!h || !h.pantry[productId]) return;
  h.pantry[productId] -= 1;
  if (h.pantry[productId] <= 0) delete h.pantry[productId];
  sim.needs.distraction = Math.min(100, sim.needs.distraction + 35);
  bubble(state, sim, PRODUCTS_BY_ID[productId]?.icon ?? '🎲', 30);
  sim.react = { anim: productId === 'ballon' ? 'play' : 'read', until: absMinute(state) + 30 };
}

export function inviteNeighbor(state: GameState, neighborId: string): string | null {
  const n = state.neighbors.find((x) => x.id === neighborId);
  if (!n) return 'Voisin introuvable';
  if (state.sims.some((s) => s.id === n.id)) return `${n.firstName} est déjà là`;
  if (state.sims.filter((s) => s.visitor).length >= 3) return 'Trop d’invités en même temps';
  const minute = state.time.minute;
  if (minute < 8 * 60 || minute > 22 * 60) return 'Il est trop tard (ou trop tôt) pour une visite';
  const ex = exitPoint(state);
  const s: Sim = {
    id: n.id,
    householdId: 'visiteurs',
    firstName: n.firstName,
    lastName: n.lastName,
    gender: n.gender,
    age: n.age,
    stage: n.stage,
    appearance: n.appearance,
    tastes: n.tastes,
    needs: { faim: 70, soif: 70, energie: 80, hygiene: 80, distraction: 50, social: 40 },
    skills: { cuisine: 2, bricolage: 2, peinture: 1, musique: 1, ecriture: 1, informatique: 1, charisme: 3, sport: 2, sculpture: 0, jonglage: 0, jardinage: 1 },
    kindness: n.kindness,
    pos: { x: ex.x + 0.5, y: ex.y + 0.5, l: 0 },
    dir: -1,
    path: [],
    queue: [],
    moodlets: [],
    careToday: 0,
    careSamples: 0,
    visitor: { neighborId: n.id, leaveAt: absMinute(state) + 180 },
  };
  state.sims.push(s);
  log(state, `🚪 ${n.firstName} ${n.lastName} arrive pour une visite !`, 'social');
  for (const hs of state.sims.filter((x) => x.householdId === state.activeHousehold)) lifeEvent(state, hs, { kind: 'guest' });
  emit(state, { type: 'sound', id: 'door' });
  return null;
}

export function needsSummary(sim: Sim) {
  return Object.entries(sim.needs).map(([k, v]) => ({ k, v }));
}
