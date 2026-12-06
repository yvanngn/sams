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

import { isAdultish, householdOf, sleeping, objUsable, capacity, usersOf, hasPantry, queueAction } from './life';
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

export function nearbySim(state: GameState, sim: Sim) {
  const c = state.sims.filter((s) => s.id !== sim.id && !s.away && s.pos.l === sim.pos.l && !sleeping(s));
  c.sort((a, b) => Math.hypot(a.pos.x - sim.pos.x, a.pos.y - sim.pos.y) - Math.hypot(b.pos.x - sim.pos.x, b.pos.y - sim.pos.y));
  return c[0];
}

export function trySocial(state: GameState, sim: Sim, _occ: Occupancy) {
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
      // déjà réservé par un autre sim en chemin
      if (state.sims.some((x) => x.id !== sim.id && !x.away && x.queue[0]?.objId === o.id && !x.queue[0].started)) score -= 30;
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

export function tryNeedAction(state: GameState, sim: Sim, action: string, occ: Occupancy) {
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

export function wander(state: GameState, sim: Sim, occ: Occupancy) {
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
