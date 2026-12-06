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

import { simById, householdOf, sendMail } from './life';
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
