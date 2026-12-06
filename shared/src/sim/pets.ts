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

import {  } from './life';
// ——————————————————————————————————— Animaux

export function updatePet(state: GameState, h: Household, p: Pet, m: number, occ: Occupancy) {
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
