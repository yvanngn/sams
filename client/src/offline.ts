// Version 5.5 : copie locale des parties pour jouer hors ligne, synchronisée au retour du réseau
import type { GameState } from '@sams/shared';
import type { SaveInfo } from './api';

interface Local { rev: number; state: GameState; synced: boolean; at: number }
const KEY = (id: number) => `sams.local.${id}`;
const MAX_LOCAL = 3;

function ls() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadLocal(id: number): Local | null {
  try {
    const raw = ls()?.getItem(KEY(id)) ?? ls()?.getItem(`sams.backup.${id}`);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<Local>;
    return v.state ? { rev: v.rev ?? 1, state: v.state, synced: v.synced ?? false, at: v.at ?? 0 } : null;
  } catch {
    return null;
  }
}

export function storeLocal(id: number, rev: number, state: GameState, synced: boolean) {
  const s = ls();
  if (!s) return;
  const write = () => s.setItem(KEY(id), JSON.stringify({ rev, state, synced, at: Date.now() }));
  try {
    write();
    s.removeItem(`sams.backup.${id}`);
  } catch {
    // stockage plein : on garde seulement cette partie
    try {
      for (const k of Object.keys(s)) if (k.startsWith('sams.local.') && k !== KEY(id)) s.removeItem(k);
      write();
    } catch {
      /* tant pis */
    }
  }
  // limite : les 3 parties jouées le plus récemment (celles non synchronisées sont gardées)
  try {
    const all = Object.keys(s).filter((k) => k.startsWith('sams.local.')).map((k) => ({ k, v: JSON.parse(s.getItem(k) ?? '{}') as Local }));
    all.sort((a, b) => b.v.at - a.v.at);
    for (const x of all.slice(MAX_LOCAL)) if (x.v.synced) s.removeItem(x.k);
  } catch {
    /* ignoré */
  }
}

export function forgetLocal(id: number) {
  ls()?.removeItem(KEY(id));
  ls()?.removeItem(`sams.backup.${id}`);
}

export function cacheSaves(list: SaveInfo[]) {
  try {
    ls()?.setItem('sams.saves', JSON.stringify(list));
  } catch {
    /* ignoré */
  }
}

export function cachedSaves(): SaveInfo[] {
  try {
    return JSON.parse(ls()?.getItem('sams.saves') ?? '[]') as SaveInfo[];
  } catch {
    return [];
  }
}

/** parties jouées hors ligne pas encore envoyées au serveur */
export function unsyncedIds(): number[] {
  const s = ls();
  if (!s) return [];
  return Object.keys(s).filter((k) => k.startsWith('sams.local.')).filter((k) => !(JSON.parse(s.getItem(k) ?? '{}') as Local).synced).map((k) => Number(k.slice(11)));
}
