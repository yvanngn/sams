import type { GameState } from '../types';
import { sanitizeState } from './sanitize';

/** copie sérialisable de l'état (sans les événements d'interface) */
export function serialize(state: GameState): GameState {
  const { pending: _p, ...rest } = state;
  return JSON.parse(JSON.stringify(rest));
}

/** contrôle minimal d'une sauvegarde reçue (côté serveur comme client) */
export function validateState(x: unknown): x is GameState {
  if (!x || typeof x !== 'object') return false;
  const s = x as GameState;
  return (
    s.v === 1 &&
    typeof s.lotId === 'string' &&
    !!s.lot && typeof s.lot.w === 'number' && typeof s.lot.h === 'number' &&
    !!s.time && typeof s.time.day === 'number' && typeof s.time.minute === 'number' &&
    Array.isArray(s.floors) && Array.isArray(s.objects) && Array.isArray(s.sims) && Array.isArray(s.households) &&
    s.households.length > 0
  );
}

/** mise à niveau des anciennes sauvegardes */
export function migrate(s: GameState): GameState {
  s.relationships ??= {};
  s.mail ??= [];
  s.neighbors ??= [];
  s.log ??= [];
  s.stats ??= { playMinutes: 0 };
  for (const h of s.households) {
    h.pets ??= [];
    h.pantry ??= {};
    h.jobOffers ??= [];
    h.unlocks ??= [];
  }
  for (const sim of s.sims) {
    sim.moodlets ??= [];
    sim.queue ??= [];
    sim.path ??= [];
  }
  delete s.pending;
  return sanitizeState(s);
}

export function summarize(s: GameState) {
  const h = s.households.find((x) => x.id === s.activeHousehold) ?? s.households[0];
  return {
    familyName: s.households.map((x) => x.name).join(' / '),
    money: Math.round(h?.money ?? 0),
    day: s.time.day,
    members: s.sims.filter((x) => !x.visitor).length,
  };
}
