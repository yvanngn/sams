import type { GameState, LogEntry, GameEvent, Sim, Relationship } from '../types';

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const pick = <T>(arr: readonly T[], r = Math.random()) => arr[Math.floor(r * arr.length) % arr.length];
export const absMinute = (s: GameState) => s.time.day * 1440 + s.time.minute;
export const weekday = (day: number) => ((day % 7) + 7) % 7;

export function uid(state: GameState, prefix: string) {
  state.seq = (state.seq ?? 0) + 1;
  return `${prefix}${state.seq.toString(36)}`;
}

export function log(state: GameState, text: string, kind: LogEntry['kind'] = 'info', toast = true) {
  state.log.push({ day: state.time.day, minute: Math.floor(state.time.minute), text, kind });
  if (state.log.length > 120) state.log.splice(0, state.log.length - 120);
  if (toast) emit(state, { type: 'toast', text, kind });
}

export function emit(state: GameState, ev: GameEvent) {
  (state.pending ??= []).push(ev);
}

export function fmtTime(minute: number) {
  const m = Math.floor(minute) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}h${String(m % 60).padStart(2, '0')}`;
}

export function fmtMoney(n: number) {
  return `${Math.round(n).toLocaleString('fr-FR')} §`;
}

export const fullName = (s: { firstName: string; lastName: string }) => `${s.firstName} ${s.lastName}`;

export function relKey(a: string, b: string) {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function getRel(state: GameState, a: string, b: string): Relationship {
  const k = relKey(a, b);
  return (state.relationships[k] ??= { amitie: 0, amour: 0, statut: 'inconnus' });
}

export function relStatus(r: Relationship): Relationship['statut'] {
  if (r.together) return 'en couple';
  if (r.amitie <= -40) return 'ennemis';
  if (r.amour >= 45) return 'amoureux';
  if (r.amitie >= 75) return 'meilleurs amis';
  if (r.amitie >= 35) return 'amis';
  if (r.amitie > -40 && (r.amitie !== 0 || r.amour !== 0)) return 'connaissances';
  return 'inconnus';
}

export function simMood(state: GameState, sim: Sim, decor = 0) {
  const n = sim.needs;
  const vals = [n.faim, n.soif, n.energie, n.hygiene, n.distraction, n.social];
  // les besoins critiques pèsent plus lourd
  let total = 0;
  let weight = 0;
  for (const v of vals) {
    const w = v < 25 ? 2.2 : 1;
    total += v * w;
    weight += w;
  }
  const now = absMinute(state);
  const moodlets = sim.moodlets.filter((m) => m.until > now).reduce((a, m) => a + m.value, 0);
  return clamp(total / weight + moodlets + decor, 0, 100);
}

export function addMoodlet(state: GameState, sim: Sim, id: string, label: string, value: number, minutes: number) {
  const now = absMinute(state);
  sim.moodlets = sim.moodlets.filter((m) => m.until > now && m.id !== id);
  sim.moodlets.push({ id, label, value, until: now + minutes });
}

export function bubble(state: GameState, sim: Sim, icon: string, minutes = 25) {
  sim.bubble = { icon, until: absMinute(state) + minutes };
}
