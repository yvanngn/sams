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

export const isStair = (type: string) => type === 'escalier' || type === 'escalier-droit';

/** case de l'escalier qui mène au niveau supérieur (escalier droit : la case haute selon l'orientation) */
export function stairTile(o: { type: string; x: number; y: number; l: number; rot: number }): Pt {
  if (o.type !== 'escalier-droit') return { x: o.x, y: o.y, l: o.l };
  switch (o.rot % 4) {
    case 0: return { x: o.x, y: o.y + 1, l: o.l };
    case 3: return { x: o.x + 1, y: o.y, l: o.l };
    default: return { x: o.x, y: o.y, l: o.l };
  }
}

export interface Occupancy {
  /** clé "x,y,l" → id d'objet bloquant */
  block: Map<string, string>;
  /** escaliers : clé "x,y,l" */
  stairs: Set<string>;
}

export const key = (x: number, y: number, l: number) => `${x},${y},${l}`;

const occCache = new WeakMap<GameState, { sig: number; occ: Occupancy }>();

/** carte d'occupation, mise en cache tant que les objets ne bougent pas */
export function occupancy(state: GameState): Occupancy {
  let sig = state.objects.length;
  for (const o of state.objects) sig = (sig * 31 + o.x * 7 + o.y * 13 + o.l * 17 + o.rot * 3 + o.type.length) | 0;
  const c = occCache.get(state);
  if (c && c.sig === sig) return c.occ;
  const occ = buildOccupancy(state);
  occCache.set(state, { sig, occ });
  return occ;
}

export function buildOccupancy(state: GameState): Occupancy {
  const block = new Map<string, string>();
  const stairs = new Set<string>();
  for (const o of state.objects) {
    const def = CATALOG_BY_ID[o.type];
    if (isStair(o.type)) {
      for (const t of objTiles(o)) stairs.add(key(t.x, t.y, t.l));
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

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

// ——— grille de navigation numérique (rapide), recalculée seulement quand la maison change
interface Nav {
  W: number;
  H: number;
  walk: Uint8Array; // case praticable
  wallN: Uint8Array; // arête nord bloquante
  wallW: Uint8Array; // arête ouest bloquante
  stair: Uint8Array; // escalier vers le niveau supérieur
}
const NLEV = MAX_LEVEL - MIN_LEVEL + 1;
const navCache = new WeakMap<GameState, { ver: number; sig: number; nav: Nav }>();
const structVer = new WeakMap<GameState, number>();

/** à appeler après toute modification de murs, sols ou objets */
export function markDirty(state: GameState) {
  structVer.set(state, (structVer.get(state) ?? 0) + 1);
}

function objSig(state: GameState) {
  let sig = state.objects.length;
  for (const o of state.objects) sig = (sig * 31 + o.x * 7 + o.y * 13 + o.l * 17 + o.rot * 3 + o.type.length) | 0;
  return sig;
}

export function nav(state: GameState): Nav {
  const ver = structVer.get(state) ?? 0;
  const sig = objSig(state);
  const c = navCache.get(state);
  if (c && c.ver === ver && c.sig === sig) return c.nav;
  const W = state.lot.w;
  const H = state.lot.h;
  const n = W * H * NLEV;
  const nv: Nav = { W, H, walk: new Uint8Array(n), wallN: new Uint8Array(n), wallW: new Uint8Array(n), stair: new Uint8Array(n) };
  for (let l = MIN_LEVEL; l <= MAX_LEVEL; l++) {
    const f = findFloor(state, l);
    const base = (l - MIN_LEVEL) * W * H;
    for (let i = 0; i < W * H; i++) nv.walk[base + i] = l === 0 || (f && f.tiles[i] !== null) ? 1 : 0;
    if (f)
      for (const [k, w] of Object.entries(f.walls)) {
        if (PASSABLE_WALLS.includes(w.kind)) continue;
        const [xs, ys, side] = k.split(',');
        const x = Number(xs);
        const y = Number(ys);
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        (side === 'n' ? nv.wallN : nv.wallW)[base + y * W + x] = 1;
      }
  }
  for (const o of state.objects) {
    if (isStair(o.type)) {
      const st = stairTile(o);
      const i = (o.l - MIN_LEVEL) * W * H + st.y * W + st.x;
      nv.stair[i] = 1;
      if (o.l + 1 <= MAX_LEVEL) nv.walk[i + W * H] = 1; // palier du haut
      continue;
    }
    if (CATALOG_BY_ID[o.type]?.walkable) continue;
    for (const t of objTiles(o)) if (t.x >= 0 && t.y >= 0 && t.x < W && t.y < H && t.l >= MIN_LEVEL && t.l <= MAX_LEVEL) nv.walk[(t.l - MIN_LEVEL) * W * H + t.y * W + t.x] = 0;
  }
  navCache.set(state, { ver, sig, nav: nv });
  return nv;
}

const idxOf = (nv: Nav, x: number, y: number, l: number) => (l - MIN_LEVEL) * nv.W * nv.H + y * nv.W + x;

function crossN(nv: Nav, x: number, y: number, l: number, dx: number, dy: number) {
  // passage de (x,y) vers (x+dx,y+dy) orthogonal
  if (dx === 1) return !nv.wallW[idxOf(nv, x + 1, y, l)];
  if (dx === -1) return !nv.wallW[idxOf(nv, x, y, l)];
  if (dy === 1) return !nv.wallN[idxOf(nv, x, y + 1, l)];
  return !nv.wallN[idxOf(nv, x, y, l)];
}

export function canCross(state: GameState, a: Pt, b: Pt): boolean {
  const nv = nav(state);
  if (a.l !== b.l) return true;
  if (b.x < 0 || b.y < 0 || b.x >= nv.W || b.y >= nv.H || a.x < 0 || a.y < 0 || a.x >= nv.W || a.y >= nv.H) {
    const w = wallBetween(state, a, b);
    return !w || PASSABLE_WALLS.includes(w.kind);
  }
  return crossN(nv, a.x, a.y, a.l, b.x - a.x, b.y - a.y);
}

export function walkable(state: GameState, _occ: Occupancy, p: Pt, allow?: Set<string>): boolean {
  if (allow?.has(key(p.x, p.y, p.l))) return true;
  if (!inLot(state, p.x, p.y) || p.l < MIN_LEVEL || p.l > MAX_LEVEL) return false;
  const nv = nav(state);
  return nv.walk[idxOf(nv, p.x, p.y, p.l)] === 1;
}

const DIRS8 = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, 1.414],
  [1, -1, 1.414],
  [-1, 1, 1.414],
  [-1, -1, 1.414],
];

export function neighbors(state: GameState, _occ: Occupancy, p: Pt, allow?: Set<string>): Pt[] {
  const nv = nav(state);
  const allowI = allow ? new Set([...allow].map((k) => { const [x, y, l] = k.split(',').map(Number); return idxOf(nv, x, y, l); })) : undefined;
  const out: Pt[] = [];
  for (const i of neighborIdx(nv, idxOf(nv, p.x, p.y, p.l), allowI)) {
    const [x, y, l] = fromIdx(nv, i);
    out.push({ x, y, l });
  }
  return out;
}

function fromIdx(nv: Nav, i: number): [number, number, number] {
  const per = nv.W * nv.H;
  const l = Math.floor(i / per);
  const r = i - l * per;
  return [r % nv.W, Math.floor(r / nv.W), l + MIN_LEVEL];
}

function neighborIdx(nv: Nav, i: number, allow?: Set<number>): number[] {
  const [x, y, l] = fromIdx(nv, i);
  const W = nv.W;
  const H = nv.H;
  const ok = (xx: number, yy: number) => {
    if (xx < 0 || yy < 0 || xx >= W || yy >= H) return false;
    const j = idxOf(nv, xx, yy, l);
    return nv.walk[j] === 1 || (allow?.has(j) ?? false);
  };
  const out: number[] = [];
  for (const [dx, dy] of DIRS8) {
    const nx = x + dx;
    const ny = y + dy;
    if (!ok(nx, ny)) continue;
    if (dx !== 0 && dy !== 0) {
      // diagonale : les deux cases orthogonales libres et aucun mur traversé
      if (!ok(x + dx, y) || !ok(x, y + dy)) continue;
      if (!crossN(nv, x, y, l, dx, 0) || !crossN(nv, x + dx, y, l, 0, dy) || !crossN(nv, x, y, l, 0, dy) || !crossN(nv, x, y + dy, l, dx, 0)) continue;
    } else if (!crossN(nv, x, y, l, dx, dy)) continue;
    out.push(idxOf(nv, nx, ny, l));
  }
  if (nv.stair[i] && l + 1 <= MAX_LEVEL) out.push(i + W * H);
  if (l - 1 >= MIN_LEVEL && nv.stair[i - W * H]) out.push(i - W * H);
  return out;
}

// tampons réutilisés par l'A*
let gBuf = new Float64Array(0);
let cameBuf = new Int32Array(0);
let stampBuf = new Uint32Array(0);
let stamp = 0;

/** A* numérique (tas binaire, 8 directions) : liste des cases (sans la case de départ) ou null */
export function findPath(state: GameState, _occ: Occupancy, from: Pt, goals: Pt[], allow?: Set<string>): Pt[] | null {
  if (!goals.length) return null;
  const nv = nav(state);
  const N = nv.walk.length;
  if (gBuf.length < N) {
    gBuf = new Float64Array(N);
    cameBuf = new Int32Array(N);
    stampBuf = new Uint32Array(N);
  }
  stamp++;
  if (stamp > 4e9) {
    stampBuf.fill(0);
    stamp = 1;
  }
  const sx = Math.floor(from.x);
  const sy = Math.floor(from.y);
  if (sx < 0 || sy < 0 || sx >= nv.W || sy >= nv.H) return null;
  const start = idxOf(nv, sx, sy, from.l);
  const goalI = new Set<number>();
  const gl: [number, number, number][] = [];
  for (const g of goals) {
    if (g.x < 0 || g.y < 0 || g.x >= nv.W || g.y >= nv.H || g.l < MIN_LEVEL || g.l > MAX_LEVEL) continue;
    goalI.add(idxOf(nv, g.x, g.y, g.l));
    if (gl.length < 12) gl.push([g.x, g.y, g.l]);
  }
  if (!goalI.size) return null;
  if (goalI.has(start)) return [];
  const allowI = allow ? new Set([...allow].map((k) => { const [x, y, l] = k.split(',').map(Number); return idxOf(nv, x, y, l); })) : undefined;
  const h = (i: number) => {
    const [x, y, l] = fromIdx(nv, i);
    let best = Infinity;
    for (const [gx, gy, gz] of gl) {
      const ax = Math.abs(gx - x);
      const ay = Math.abs(gy - y);
      const d = Math.max(ax, ay) + 0.414 * Math.min(ax, ay) + Math.abs(gz - l) * 4;
      if (d < best) best = d;
    }
    return best;
  };
  const heapI: number[] = [];
  const heapF: number[] = [];
  const push = (i: number, f: number) => {
    heapI.push(i);
    heapF.push(f);
    let k = heapI.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (heapF[p] <= heapF[k]) break;
      [heapI[p], heapI[k]] = [heapI[k], heapI[p]];
      [heapF[p], heapF[k]] = [heapF[k], heapF[p]];
      k = p;
    }
  };
  const pop = () => {
    const top = heapI[0];
    const li = heapI.pop()!;
    const lf = heapF.pop()!;
    if (heapI.length) {
      heapI[0] = li;
      heapF[0] = lf;
      let k = 0;
      for (;;) {
        const a = 2 * k + 1;
        const b = a + 1;
        let m = k;
        if (a < heapI.length && heapF[a] < heapF[m]) m = a;
        if (b < heapI.length && heapF[b] < heapF[m]) m = b;
        if (m === k) break;
        [heapI[m], heapI[k]] = [heapI[k], heapI[m]];
        [heapF[m], heapF[k]] = [heapF[k], heapF[m]];
        k = m;
      }
    }
    return top;
  };
  const getG = (i: number) => (stampBuf[i] === stamp ? gBuf[i] : Infinity);
  stampBuf[start] = stamp;
  gBuf[start] = 0;
  cameBuf[start] = -1;
  push(start, h(start));
  let guard = 0;
  while (heapI.length && guard++ < 20000) {
    const cur = pop();
    if (goalI.has(cur)) {
      const path: Pt[] = [];
      let k = cur;
      while (k !== start && k >= 0) {
        const [x, y, l] = fromIdx(nv, k);
        path.push({ x, y, l });
        k = cameBuf[k];
      }
      return path.reverse();
    }
    const gc = getG(cur);
    const [cx, cy, cl] = fromIdx(nv, cur);
    for (const nb of neighborIdx(nv, cur, allowI)) {
      const [nx, ny, nl] = fromIdx(nv, nb);
      const step = nl !== cl ? 3 : nx !== cx && ny !== cy ? 1.414 : 1;
      const g = gc + step;
      if (g < getG(nb)) {
        stampBuf[nb] = stamp;
        gBuf[nb] = g;
        cameBuf[nb] = cur;
        push(nb, g + h(nb));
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
