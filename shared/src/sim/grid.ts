import type { GameState, PlacedObject, Pt, Floor, WallKind } from '../types';
import { CATALOG_BY_ID } from '../data/catalog';

export const MIN_LEVEL = -1;
export const MAX_LEVEL = 2;
export const LEVEL_LABELS: Record<number, string> = { [-1]: 'Sous-sol', 0: 'Rez-de-chaussée', 1: '1er étage', 2: 'Grenier' };

export const PASSABLE_WALLS: WallKind[] = ['porte', 'arche', 'garage'];

export function getFloor(state: GameState, level: number): Floor {
  let f = state.floors.find((fl) => fl.level === level);
  if (!f) {
    f = { level, tiles: new Array(state.lot.w * state.lot.h).fill(null), walls: {} };
    state.floors.push(f);
    state.floors.sort((a, b) => a.level - b.level);
  }
  return f;
}

export function findFloor(state: GameState, level: number): Floor | undefined {
  return state.floors.find((fl) => fl.level === level);
}

export const inLot = (s: GameState, x: number, y: number) => x >= 0 && y >= 0 && x < s.lot.w && y < s.lot.h;

export function tileAt(state: GameState, x: number, y: number, l: number): string | null {
  const f = findFloor(state, l);
  if (!f || !inLot(state, x, y)) return null;
  return f.tiles[y * state.lot.w + x];
}

/** la case a-t-elle un sol praticable à ce niveau ? */
export function hasGround(state: GameState, x: number, y: number, l: number): boolean {
  if (!inLot(state, x, y)) return false;
  if (l === 0) return true;
  return tileAt(state, x, y, l) !== null;
}

export function objSize(o: { type: string; rot: number }) {
  const def = CATALOG_BY_ID[o.type];
  const w = def?.w ?? 1;
  const d = def?.d ?? 1;
  return o.rot % 2 === 1 ? { w: d, d: w } : { w, d };
}

export function objTiles(o: PlacedObject): Pt[] {
  const { w, d } = objSize(o);
  const out: Pt[] = [];
  for (let dx = 0; dx < w; dx++) for (let dy = 0; dy < d; dy++) out.push({ x: o.x + dx, y: o.y + dy, l: o.l });
  return out;
}

export interface Occupancy {
  /** clé "x,y,l" → id d'objet bloquant */
  block: Map<string, string>;
  /** escaliers : clé "x,y,l" */
  stairs: Set<string>;
}

export const key = (x: number, y: number, l: number) => `${x},${y},${l}`;

export function buildOccupancy(state: GameState): Occupancy {
  const block = new Map<string, string>();
  const stairs = new Set<string>();
  for (const o of state.objects) {
    const def = CATALOG_BY_ID[o.type];
    if (o.type === 'escalier') {
      stairs.add(key(o.x, o.y, o.l));
      continue;
    }
    if (def?.walkable) continue;
    for (const t of objTiles(o)) block.set(key(t.x, t.y, t.l), o.id);
  }
  return { block, stairs };
}

export function wallBetween(state: GameState, a: Pt, b: Pt): { kind: WallKind } | undefined {
  const f = findFloor(state, a.l);
  if (!f) return undefined;
  if (a.x === b.x) {
    const y = Math.max(a.y, b.y);
    return f.walls[`${a.x},${y},n`];
  }
  const x = Math.max(a.x, b.x);
  return f.walls[`${x},${a.y},w`];
}

export function canCross(state: GameState, a: Pt, b: Pt): boolean {
  const w = wallBetween(state, a, b);
  return !w || PASSABLE_WALLS.includes(w.kind);
}

export function walkable(state: GameState, occ: Occupancy, p: Pt, allow?: Set<string>): boolean {
  const k = key(p.x, p.y, p.l);
  if (allow?.has(k)) return true;
  if (!hasGround(state, p.x, p.y, p.l)) {
    // le haut d'un escalier est praticable même sans sol
    if (!occ.stairs.has(key(p.x, p.y, p.l - 1))) return false;
  }
  return !occ.block.has(k);
}

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export function neighbors(state: GameState, occ: Occupancy, p: Pt, allow?: Set<string>): Pt[] {
  const out: Pt[] = [];
  for (const [dx, dy] of DIRS) {
    const n = { x: p.x + dx, y: p.y + dy, l: p.l };
    if (!inLot(state, n.x, n.y)) continue;
    if (!walkable(state, occ, n, allow)) continue;
    if (!canCross(state, p, n)) continue;
    out.push(n);
  }
  if (occ.stairs.has(key(p.x, p.y, p.l))) {
    const up = { x: p.x, y: p.y, l: p.l + 1 };
    if (up.l <= MAX_LEVEL && !occ.block.has(key(up.x, up.y, up.l))) out.push(up);
  }
  if (occ.stairs.has(key(p.x, p.y, p.l - 1))) out.push({ x: p.x, y: p.y, l: p.l - 1 });
  return out;
}

/** A* (tas binaire) : renvoie la liste des cases (sans la case de départ) ou null */
export function findPath(state: GameState, occ: Occupancy, from: Pt, goals: Pt[], allow?: Set<string>): Pt[] | null {
  if (!goals.length) return null;
  const start = { x: Math.floor(from.x), y: Math.floor(from.y), l: from.l };
  const goalSet = new Set(goals.map((g) => key(g.x, g.y, g.l)));
  const sk = key(start.x, start.y, start.l);
  if (goalSet.has(sk)) return [];
  const gl = goals.length > 12 ? goals.slice(0, 12) : goals;
  const h = (p: Pt) => {
    let best = Infinity;
    for (const g of gl) {
      const d = Math.abs(g.x - p.x) + Math.abs(g.y - p.y) + Math.abs(g.l - p.l) * 4;
      if (d < best) best = d;
    }
    return best;
  };
  // tas binaire minimal
  const heap: { p: Pt; f: number; g: number }[] = [];
  const push = (n: { p: Pt; f: number; g: number }) => {
    heap.push(n);
    let i = heap.length - 1;
    while (i > 0) {
      const pi = (i - 1) >> 1;
      if (heap[pi].f <= heap[i].f) break;
      [heap[pi], heap[i]] = [heap[i], heap[pi]];
      i = pi;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l].f < heap[m].f) m = l;
        if (r < heap.length && heap[r].f < heap[m].f) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  push({ p: start, f: h(start), g: 0 });
  const came = new Map<string, string>();
  const nodes = new Map<string, Pt>([[sk, start]]);
  const gScore = new Map<string, number>([[sk, 0]]);
  let guard = 0;
  while (heap.length && guard++ < 12000) {
    const cur = pop();
    const ck = key(cur.p.x, cur.p.y, cur.p.l);
    if (goalSet.has(ck)) {
      const path: Pt[] = [];
      let k: string | undefined = ck;
      while (k && k !== sk) {
        path.push(nodes.get(k)!);
        k = came.get(k);
      }
      return path.reverse();
    }
    if (cur.g > (gScore.get(ck) ?? Infinity)) continue;
    for (const n of neighbors(state, occ, cur.p, allow)) {
      const nk = key(n.x, n.y, n.l);
      const g = cur.g + (n.l !== cur.p.l ? 3 : 1);
      if (g < (gScore.get(nk) ?? Infinity)) {
        gScore.set(nk, g);
        came.set(nk, ck);
        nodes.set(nk, n);
        push({ p: n, g, f: g + h(n) });
      }
    }
  }
  return null;
}

/** cases depuis lesquelles on peut utiliser un objet */
export function useSpots(state: GameState, occ: Occupancy, o: PlacedObject): Pt[] {
  const tiles = objTiles(o);
  const own = new Set(tiles.map((t) => key(t.x, t.y, t.l)));
  const out: Pt[] = [];
  const seen = new Set<string>();
  for (const t of tiles) {
    for (const [dx, dy] of DIRS) {
      const n = { x: t.x + dx, y: t.y + dy, l: t.l };
      const k = key(n.x, n.y, n.l);
      if (own.has(k) || seen.has(k)) continue;
      seen.add(k);
      if (!inLot(state, n.x, n.y) || !walkable(state, occ, n)) continue;
      if (!canCross(state, t, n)) continue;
      out.push(n);
    }
  }
  return out;
}

/** point de sortie du terrain (bord avant, près de la boîte aux lettres) */
export function exitPoint(state: GameState): Pt {
  const mb = state.objects.find((o) => o.type === 'boite-lettres');
  const x = mb ? Math.min(state.lot.w - 1, mb.x + 1) : Math.floor(state.lot.w / 2);
  return { x, y: state.lot.h - 1, l: 0 };
}

export function isIndoor(state: GameState, x: number, y: number, l: number) {
  if (l !== 0) return true;
  return tileAt(state, x, y, 0) !== null;
}
