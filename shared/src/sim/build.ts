import type { GameState, WallKind, PlacedObject, Household } from '../types';
import { CATALOG_BY_ID, FLOORS_BY_ID, WALL_PRICES, tierForEarned } from '../data/catalog';
import { getFloor, findFloor, inLot, objTiles, MIN_LEVEL, MAX_LEVEL, markDirty, isStair, stairTile } from './grid';
import { canPlaceAt, addObject, householdLevel } from './create';
import { log, uid } from './util';
import { lifeEvent } from './life2';

export interface BuildResult { ok: boolean; error?: string; cost?: number }

const EXCAVATION = 120;
/** structure porteuse des étages (par case) */
const UPPER_STRUCTURE = 40;

function hh(state: GameState, id: string): Household {
  const h = state.households.find((x) => x.id === id);
  if (!h) throw new Error('Foyer inconnu');
  return h;
}

function inZone(state: GameState, h: Household, x: number, y: number, l: number) {
  if (!h.zone) return inLot(state, x, y);
  if (l !== householdLevel(state, h)) return false;
  return x >= h.zone.x0 && x <= h.zone.x1 && y >= h.zone.y0 && y <= h.zone.y1;
}

function pay(state: GameState, h: Household, cost: number): BuildResult {
  if (cost > h.money) return { ok: false, error: `Pas assez d'argent (${cost} § nécessaires)` };
  h.money -= cost;
  return { ok: true, cost };
}

export function setWall(state: GameState, hid: string, x: number, y: number, side: 'n' | 'w', kind: WallKind | null, color: string, l: number): BuildResult {
  markDirty(state);
  const h = hh(state, hid);
  if (l < MIN_LEVEL || l > MAX_LEVEL) return { ok: false, error: 'Niveau impossible' };
  // l'arête doit toucher la zone autorisée
  const a = side === 'n' ? [x, y - 1] : [x - 1, y];
  if (!inZone(state, h, x, y, l) && !inZone(state, h, a[0], a[1], l)) return { ok: false, error: 'Hors de votre terrain' };
  if (side === 'n' && (x < 0 || x >= state.lot.w || y < 0 || y > state.lot.h)) return { ok: false, error: 'Hors terrain' };
  if (side === 'w' && (y < 0 || y >= state.lot.h || x < 0 || x > state.lot.w)) return { ok: false, error: 'Hors terrain' };
  const f = getFloor(state, l);
  const k = `${x},${y},${side}`;
  const existing = f.walls[k];
  if (!kind) {
    if (!existing) return { ok: true, cost: 0 };
    delete f.walls[k];
    h.money += Math.floor(WALL_PRICES[existing.kind] * 0.5);
    return { ok: true, cost: -Math.floor(WALL_PRICES[existing.kind] * 0.5) };
  }
  if (existing && existing.kind === kind && existing.color === color) return { ok: true, cost: 0 };
  // portes et fenêtres se posent sur un mur existant ou neuf
  let cost: number = WALL_PRICES[kind];
  if (existing) cost = Math.max(0, cost - Math.floor(WALL_PRICES[existing.kind] * 0.5));
  if (existing && existing.kind === kind) cost = 2; // simple peinture
  const p = pay(state, h, cost);
  if (!p.ok) return p;
  f.walls[k] = { kind, color };
  return p;
}

/** trace une ligne de murs entre deux coins de la grille */
export function wallLine(state: GameState, hid: string, x0: number, y0: number, x1: number, y1: number, kind: WallKind | null, color: string, l: number): BuildResult {
  let total = 0;
  if (y0 === y1) {
    for (let x = Math.min(x0, x1); x < Math.max(x0, x1); x++) {
      const r = setWall(state, hid, x, y0, 'n', kind, color, l);
      if (!r.ok) return { ...r, cost: total };
      total += r.cost ?? 0;
    }
  } else if (x0 === x1) {
    for (let y = Math.min(y0, y1); y < Math.max(y0, y1); y++) {
      const r = setWall(state, hid, x0, y, 'w', kind, color, l);
      if (!r.ok) return { ...r, cost: total };
      total += r.cost ?? 0;
    }
  } else return { ok: false, error: 'Les murs se tracent en ligne droite' };
  return { ok: true, cost: total };
}

export function floorAllowed(state: GameState, x: number, y: number, l: number) {
  if (l <= 0) return true;
  const below = findFloor(state, l - 1);
  if (!below) return false;
  if (below.tiles[y * state.lot.w + x] !== null) return true;
  // soutenu par un mur adjacent en dessous
  const w = below.walls;
  return !!(w[`${x},${y},n`] || w[`${x},${y + 1},n`] || w[`${x},${y},w`] || w[`${x + 1},${y},w`]);
}

export function setFloorTile(state: GameState, hid: string, x: number, y: number, l: number, floorId: string | null): BuildResult {
  markDirty(state);
  const h = hh(state, hid);
  if (!inZone(state, h, x, y, l)) return { ok: false, error: 'Hors de votre terrain' };
  const f = getFloor(state, l);
  const i = y * state.lot.w + x;
  const cur = f.tiles[i];
  if (!floorId) {
    if (cur === null) return { ok: true, cost: 0 };
    if (l !== 0 && state.objects.some((o) => o.l === l && objTiles(o).some((t) => t.x === x && t.y === y))) return { ok: false, error: 'Retirez d’abord les objets posés ici' };
    if (l !== 0 && state.sims.some((s) => !s.away && s.pos.l === l && Math.floor(s.pos.x) === x && Math.floor(s.pos.y) === y)) return { ok: false, error: 'Un habitant se trouve ici' };
    f.tiles[i] = null;
    const refund = Math.floor((FLOORS_BY_ID[cur]?.price ?? 0) * 0.5);
    h.money += refund;
    return { ok: true, cost: -refund };
  }
  const def = FLOORS_BY_ID[floorId];
  if (!def) return { ok: false, error: 'Revêtement inconnu' };
  if (def.tier > tierForEarned(h.earnedTotal)) return { ok: false, error: 'Revêtement pas encore débloqué' };
  if (cur === floorId) return { ok: true, cost: 0 };
  if (!floorAllowed(state, x, y, l)) return { ok: false, error: 'Il faut un sol ou un mur en dessous' };
  const cost = def.price + (l < 0 && cur === null ? EXCAVATION : 0) + (l > 0 && cur === null ? UPPER_STRUCTURE : 0);
  const p = pay(state, h, cost);
  if (!p.ok) return p;
  f.tiles[i] = floorId;
  return p;
}

export function floorRect(state: GameState, hid: string, x0: number, y0: number, x1: number, y1: number, l: number, floorId: string | null): BuildResult {
  let total = 0;
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
      const r = setFloorTile(state, hid, x, y, l, floorId);
      if (!r.ok) {
        if (r.error?.startsWith('Pas assez')) return { ...r, cost: total };
        continue;
      }
      total += r.cost ?? 0;
    }
  return { ok: true, cost: total };
}

/** outil « pièce » : sol + murs du pourtour en un geste */
export function buildRoom(state: GameState, hid: string, x0: number, y0: number, x1: number, y1: number, l: number, floorId: string, wallColor: string): BuildResult {
  const ax = Math.min(x0, x1);
  const bx = Math.max(x0, x1);
  const ay = Math.min(y0, y1);
  const by = Math.max(y0, y1);
  const h = hh(state, hid);
  const tiles = (bx - ax + 1) * (by - ay + 1);
  const perimeter = 2 * (bx - ax + 1) + 2 * (by - ay + 1);
  const estimate = tiles * (FLOORS_BY_ID[floorId]?.price ?? 10) + perimeter * WALL_PRICES.mur;
  if (estimate > h.money) return { ok: false, error: `Pas assez d'argent (environ ${estimate} §)` };
  for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) if (!floorAllowed(state, x, y, l)) return { ok: false, error: 'Il faut un sol ou un mur en dessous' };
  let total = floorRect(state, hid, ax, ay, bx, by, l, floorId).cost ?? 0;
  for (const [a, b, c, d] of [
    [ax, ay, bx + 1, ay],
    [ax, by + 1, bx + 1, by + 1],
    [ax, ay, ax, by + 1],
    [bx + 1, ay, bx + 1, by + 1],
  ]) {
    // ne pas écraser les portes existantes
    const r = wallLineKeep(state, hid, a, b, c, d, wallColor, l);
    total += r;
  }
  return { ok: true, cost: total };
}

function wallLineKeep(state: GameState, hid: string, x0: number, y0: number, x1: number, y1: number, color: string, l: number) {
  const f = getFloor(state, l);
  let total = 0;
  if (y0 === y1) {
    for (let x = x0; x < x1; x++) if (!f.walls[`${x},${y0},n`]) total += setWall(state, hid, x, y0, 'n', 'mur', color, l).cost ?? 0;
  } else {
    for (let y = y0; y < y1; y++) if (!f.walls[`${x0},${y},w`]) total += setWall(state, hid, x0, y, 'w', 'mur', color, l).cost ?? 0;
  }
  return total;
}

export function placeObject(state: GameState, hid: string, type: string, x: number, y: number, l: number, rot: PlacedObject['rot'], color?: string): BuildResult & { obj?: PlacedObject } {
  const h = hh(state, hid);
  const def = CATALOG_BY_ID[type];
  if (!def || def.fixed) return { ok: false, error: 'Objet indisponible' };
  if (def.tier > tierForEarned(h.earnedTotal) && !h.unlocks.includes(type)) return { ok: false, error: 'Pas encore débloqué dans le catalogue' };
  const fake = { id: '_', type, x, y, l, rot } as PlacedObject;
  for (const t of objTiles(fake)) if (!inZone(state, h, t.x, t.y, t.l)) return { ok: false, error: 'Hors de votre terrain' };
  if (def.indoor && l === 0 && objTiles(fake).some((t) => state.floors.find((f) => f.level === 0)?.tiles[t.y * state.lot.w + t.x] == null)) return { ok: false, error: 'À installer à l’intérieur (sur un sol)' };
  if (isStair(type)) {
    if (l >= MAX_LEVEL) return { ok: false, error: 'Pas de niveau au-dessus' };
  }
  if (def.vehicle && objTiles(fake).some((t) => t.l !== 0 || state.floors.find((f) => f.level === 0)?.tiles[t.y * state.lot.w + t.x] == null)) return { ok: false, error: 'Les véhicules se garent sur un sol : construisez un garage ou une allée (pavés, béton)' };
  if (!canPlaceAt(state, type, x, y, l, rot)) return { ok: false, error: 'Emplacement occupé' };
  const p = pay(state, h, def.price);
  if (!p.ok) return p;
  const obj = addObject(state, type, x, y, l, rot, hid, color ?? def.color);
  for (const s of state.sims.filter((x) => x.householdId === hid)) lifeEvent(state, s, { kind: 'buy', target: def.cat });
  if (isStair(type)) {
    // le palier du haut reçoit un sol automatiquement
    const up = getFloor(state, l + 1);
    const top = stairTile(obj);
    const i = top.y * state.lot.w + top.x;
    if (up.tiles[i] === null) up.tiles[i] = 'parquet';
  }
  return { ...p, obj };
}

export function moveObject(state: GameState, hid: string, id: string, x: number, y: number, l: number, rot: PlacedObject['rot']): BuildResult {
  markDirty(state);
  const h = hh(state, hid);
  const o = state.objects.find((ob) => ob.id === id);
  if (!o) return { ok: false, error: 'Objet introuvable' };
  const def = CATALOG_BY_ID[o.type];
  if (def?.fixed) return { ok: false, error: 'Cet objet ne se déplace pas' };
  if (o.householdId && o.householdId !== hid) return { ok: false, error: 'Cet objet appartient à une autre famille' };
  const fake = { ...o, x, y, l, rot } as PlacedObject;
  for (const t of objTiles(fake)) if (!inZone(state, h, t.x, t.y, t.l)) return { ok: false, error: 'Hors de votre terrain' };
  if (def?.indoor && l === 0 && objTiles(fake).some((t) => state.floors.find((f) => f.level === 0)?.tiles[t.y * state.lot.w + t.x] == null)) return { ok: false, error: 'À installer à l’intérieur' };
  if (!canPlaceAt(state, o.type, x, y, l, rot, o.id)) return { ok: false, error: 'Emplacement occupé' };
  Object.assign(o, { x, y, l, rot });
  return { ok: true, cost: 0 };
}

export function sellObject(state: GameState, hid: string, id: string): BuildResult {
  markDirty(state);
  const h = hh(state, hid);
  const i = state.objects.findIndex((o) => o.id === id);
  if (i < 0) return { ok: false, error: 'Objet introuvable' };
  const o = state.objects[i];
  const def = CATALOG_BY_ID[o.type];
  if (def?.fixed) return { ok: false, error: 'Impossible de vendre cet objet' };
  if (o.householdId && o.householdId !== hid) return { ok: false, error: 'Cet objet appartient à une autre famille' };
  if (state.sims.some((s) => s.queue[0]?.objId === id && s.queue[0].started)) return { ok: false, error: 'Quelqu’un l’utilise' };
  // retirer des files d'action
  for (const s of state.sims) s.queue = s.queue.filter((q) => q.objId !== id);
  state.objects.splice(i, 1);
  const refund = Math.floor((def?.price ?? 0) * (o.data?.new === false ? 0.5 : 0.7));
  h.money += refund;
  return { ok: true, cost: -refund };
}

export function recolorObject(state: GameState, id: string, color: string) {
  const o = state.objects.find((ob) => ob.id === id);
  if (o) o.color = color;
}

export function grantUnlock(state: GameState, hid: string, type: string) {
  const h = hh(state, hid);
  if (!h.unlocks.includes(type)) {
    h.unlocks.push(type);
    log(state, `Nouvel objet débloqué : ${CATALOG_BY_ID[type]?.name}`, 'info');
  }
  uid(state, 'u');
}
