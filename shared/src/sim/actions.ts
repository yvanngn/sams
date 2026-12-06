// Module extrait de life.ts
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

import { NEED_DECAY, simById, householdOf, capacity, usersOf, endAction, leaveFor, earn, moodOf, fail, face, orient, seatFacing, isSeat } from './life';
import { tryNeed } from './autonomy';
export function startAction(state: GameState, sim: Sim, q: ActionRun, def: ActionDef | undefined, _m: number) {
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
      // libre arbitre : ne pas attendre devant une douche occupée, aller au lavabo
      if (q.auto && def.satisfies && q.waited > 3) {
        sim.avoid = { ...(sim.avoid ?? {}), [obj.id]: now + 40 };
        const need = def.satisfies;
        endAction(state, sim, false);
        tryNeed(state, sim, need, occupancy(state));
        return;
      }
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

export const ANIM_SOUND: Record<string, string> = {
  eat: 'eat', drink: 'drink', shower: 'shower', sleep: 'sleep', talk: 'babble', laugh: 'laugh', fight: 'fight', music: 'music',
  paint: 'paint', type: 'type', build: 'tools', sculpt: 'tools', cook: 'tools', dance: 'dance', juggle: 'juggle', hug: 'love', kiss: 'love',
  pet: 'pet', play: 'laugh', toilet: 'door', exercise: 'dance',
};

export function takePantry(h: Household, kind: 'nourriture' | 'boisson', fav: string): string | null {
  const avail = Object.entries(h.pantry).filter(([p, n]) => n > 0 && PRODUCTS_BY_ID[p]?.kind === kind);
  if (!avail.length) return null;
  avail.sort((a, b) => (PRODUCTS_BY_ID[b[0]].tasteMatch === fav ? 1 : 0) - (PRODUCTS_BY_ID[a[0]].tasteMatch === fav ? 1 : 0));
  const [p] = avail[0];
  h.pantry[p] -= 1;
  if (h.pantry[p] <= 0) delete h.pantry[p];
  return p;
}

export function socialOutcome(state: GameState, sim: Sim, other: Sim, def: ActionDef): boolean {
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

export function moveInVisitor(state: GameState, host: Sim, v: Sim) {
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

export function doAction(state: GameState, sim: Sim, q: ActionRun, def: ActionDef, m: number) {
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

export function finishAction(state: GameState, sim: Sim, q: ActionRun, def: ActionDef, obj?: PlacedObject) {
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
