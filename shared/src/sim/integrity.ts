// Vérification de cohérence d'une sauvegarde par le serveur (anti-triche légère)
import type { GameState } from '../types';
import { CATALOG_BY_ID } from '../data/catalog';
import { STARTING_FUNDS } from '../data/world';

/** vitesse maximale du jeu : minutes de jeu par seconde réelle (vitesse ultra = 45) */
export const MAX_GAME_MIN_PER_SEC = 50;
/** gain maximal par adulte et par minute de jeu (salaire max + primes + loisirs payants, large) */
export const MAX_GAIN_PER_ADULT_MIN = 3;

export const gameMinutes = (s: GameState) => s.time.day * 1440 + s.time.minute;

/** argent + valeur des objets achetés (les récompenses gratuites ne comptent pas) */
export function wealth(s: GameState) {
  let w = s.households.reduce((a, h) => a + (h.money || 0), 0);
  for (const o of s.objects) {
    const d = CATALOG_BY_ID[o.type];
    if (d && !d.reward && !d.fixed && o.householdId) w += d.price;
  }
  return w;
}

const adults = (s: GameState) => Math.max(1, s.sims.filter((x) => !x.visitor && (x.stage === 'adulte' || x.stage === 'senior' || x.stage === 'ado')).length);

export interface IntegrityResult { ok: boolean; error?: string; unranked: boolean; reasons: string[] }

/** compare l'ancienne et la nouvelle sauvegarde. realSeconds = temps réel écoulé entre les deux. */
export function checkProgress(prev: GameState | null, next: GameState, realSeconds: number): IntegrityResult {
  const reasons: string[] = [];
  if (!prev) {
    if (wealth(next) > STARTING_FUNDS * next.households.length + 25000) reasons.push('fortune de départ trop élevée');
    if (gameMinutes(next) > 3 * 1440) reasons.push('nouvelle partie trop avancée');
    return { ok: true, unranked: reasons.length > 0, reasons };
  }
  const dt = gameMinutes(next) - gameMinutes(prev);
  if (dt < -1) return { ok: false, error: 'Le temps de jeu ne peut pas reculer', unranked: !!prev.unranked, reasons };
  if (dt > (Math.max(0, realSeconds) + 120) * MAX_GAME_MIN_PER_SEC) reasons.push(`temps trop rapide (${dt} min de jeu en ${Math.round(realSeconds)} s)`);
  const gain = wealth(next) - wealth(prev);
  const allowed = 3000 + Math.max(0, dt) * MAX_GAIN_PER_ADULT_MIN * adults(next);
  if (gain > allowed) reasons.push(`gain trop élevé (${Math.round(gain)} § pour ${allowed} § possibles)`);
  if (next.lotId !== prev.lotId) return { ok: false, error: 'Terrain incohérent', unranked: true, reasons };
  return { ok: true, unranked: !!prev.unranked || reasons.length > 0, reasons };
}
