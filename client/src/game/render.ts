// Rendu isométrique avec PixiJS v8.
import { Application, Container, Graphics, Sprite, Texture, Text } from 'pixi.js';
// compatible avec une politique de sécurité sans « eval »
import 'pixi.js/unsafe-eval';
import {
  CATALOG_BY_ID, FLOORS_BY_ID, objSize, findFloor, ACTIONS, absMinute, moodOf,
  type GameState, type Sim, type Pet, type Floor,
  isStair,
} from '@sams/shared';
import { iso, TW, TH, UNIT, LEVEL_H, WALL_H_LOW, WALL_H_HIGH, objectShapes, boxShapes, season, type Shape } from './shapes';
import { avatarSVG, petSVG, shade, type Pose } from '../ui/avatar';

export interface Ghost {
  tiles?: { x: number; y: number; ok: boolean }[];
  object?: { type: string; x: number; y: number; rot: number; color?: string; ok: boolean };
  line?: { x0: number; y0: number; x1: number; y1: number; ok: boolean; erase?: boolean };
  edge?: { x: number; y: number; side: 'n' | 'w'; ok: boolean };
  rect?: { x0: number; y0: number; x1: number; y1: number; ok: boolean; erase?: boolean };
}

function hexAlpha(c: string): { color: string; alpha: number } {
  if (c.length === 9) return { color: c.slice(0, 7), alpha: parseInt(c.slice(7), 16) / 255 };
  return { color: c, alpha: 1 };
}

export function paint(g: Graphics, shapes: Shape[], dx = 0, dy = 0) {
  for (const s of shapes) {
    const { color, alpha } = hexAlpha(s.fill);
    const a = (s.alpha ?? 1) * alpha;
    if (s.k === 'poly') {
      const pts = dx || dy ? s.pts.map((v, i) => v + (i % 2 ? dy : dx)) : s.pts;
      g.poly(pts).fill({ color, alpha: a });
      if (s.stroke) g.stroke({ color: hexAlpha(s.stroke).color, width: s.sw ?? 1, alpha: 0.45 * a });
    } else if (s.k === 'circle') {
      g.circle(s.x + dx, s.y + dy, s.r).fill({ color, alpha: a });
      if (s.stroke) g.stroke({ color: hexAlpha(s.stroke).color, width: 1, alpha: 0.5 });
    } else {
      g.ellipse(s.x + dx, s.y + dy, s.rx, s.ry).fill({ color, alpha: a });
    }
  }
}

/** motifs de mur (brique, pierre, bois, faïence) sur la face visible */
function wallPattern(g: Graphics, side: 'n' | 'w', x: number, y: number, h: number, style: string, col: string) {
  const line = shade(col, -0.35);
  const face = (u: number, z: number) => (side === 'n' ? iso(x + u, y + 0.045, z) : iso(x + 0.045, y + u, z));
  const rows = Math.max(2, Math.round(h * (style === 'brique' ? 6 : style === 'carrelage' ? 4 : 3)));
  if (style === 'bois') {
    for (let r = 1; r < rows; r++) {
      const z = (r / rows) * h;
      const a = face(0, z), b = face(1, z);
      g.moveTo(a.x, a.y).lineTo(b.x, b.y);
    }
    g.stroke({ color: line, width: 1, alpha: 0.6 });
    return;
  }
  for (let r = 1; r < rows; r++) {
    const z = (r / rows) * h;
    const a = face(0, z), b = face(1, z);
    g.moveTo(a.x, a.y).lineTo(b.x, b.y);
  }
  const cols = style === 'carrelage' ? 4 : style === 'pierre' ? 2 : 3;
  for (let r = 0; r < rows; r++) {
    const z0 = (r / rows) * h, z1 = ((r + 1) / rows) * h;
    for (let c = 1; c <= cols; c++) {
      const u = (c - (style === 'carrelage' ? 0 : r % 2 ? 0.5 : 0)) / (cols + (style === 'carrelage' ? 0 : 0.5));
      if (u <= 0 || u >= 1) continue;
      const a = face(u, z0), b = face(u, z1);
      g.moveTo(a.x, a.y).lineTo(b.x, b.y);
    }
  }
  g.stroke({ color: line, width: 1, alpha: style === 'carrelage' ? 0.35 : 0.55 });
}

/** maison décorative du voisinage */
function houseShapes(x: number, y: number, w: number, d: number, wall: string, roof: string): Shape[] {
  const out: Shape[] = [];
  const H = 2.2;
  out.push({ k: 'poly', pts: [iso(x, y).x, iso(x, y).y, iso(x + w, y).x, iso(x + w, y).y, iso(x + w, y + d).x, iso(x + w, y + d).y, iso(x, y + d).x, iso(x, y + d).y], fill: '#000000', alpha: 0.12 });
  out.push(...boxShapes({ x, y, z: 0, w, d, h: H }, wall));
  // toit à deux pans (faîtage selon x)
  const ridge = H + 1.4;
  const a = iso(x, y, H), b = iso(x + w, y, H), c = iso(x + w, y + d, H), dd = iso(x, y + d, H);
  const r1 = iso(x, y + d / 2, ridge), r2 = iso(x + w, y + d / 2, ridge);
  out.push({ k: 'poly', pts: [a.x, a.y, b.x, b.y, r2.x, r2.y, r1.x, r1.y], fill: shade(roof, 0.1), stroke: shade(roof, -0.4) });
  out.push({ k: 'poly', pts: [b.x, b.y, c.x, c.y, r2.x, r2.y], fill: shade(roof, -0.25), stroke: shade(roof, -0.4) });
  out.push({ k: 'poly', pts: [dd.x, dd.y, c.x, c.y, r2.x, r2.y, r1.x, r1.y], fill: roof, stroke: shade(roof, -0.4) });
  // fenêtres et porte sur la façade (+y)
  for (let i = 0; i < Math.floor(w); i++) {
    const fx = x + 0.3 + i;
    const p1 = iso(fx, y + d + 0.01, 1.2), p2 = iso(fx + 0.45, y + d + 0.01, 1.2), p3 = iso(fx + 0.45, y + d + 0.01, 1.8), p4 = iso(fx, y + d + 0.01, 1.8);
    out.push({ k: 'poly', pts: [p1.x, p1.y, p2.x, p2.y, p3.x, p3.y, p4.x, p4.y], fill: '#bfe3ff', stroke: '#ffffff' });
  }
  const dx = x + w / 2 - 0.25;
  const q1 = iso(dx, y + d + 0.01, 0), q2 = iso(dx + 0.5, y + d + 0.01, 0), q3 = iso(dx + 0.5, y + d + 0.01, 0.95), q4 = iso(dx, y + d + 0.01, 0.95);
  out.push({ k: 'poly', pts: [q1.x, q1.y, q2.x, q2.y, q3.x, q3.y, q4.x, q4.y], fill: '#8b5a2b' });
  return out;
}

const POSE_FOR_ANIM: Record<string, Pose | Pose[]> = {
  idle: 'stand', sit: 'sit', sleep: 'sleep', eat: ['work', 'sit'], drink: 'work', shower: ['armsUp', 'stand'], dance: ['armsUp', 'walkA', 'armsUp', 'walkB'],
  talk: ['talk', 'stand'], paint: ['work', 'stand'], music: ['work', 'talk'], type: ['work', 'work', 'stand'], juggle: ['armsUp', 'work'], fight: ['armsUp', 'work', 'walkA'],
  hug: 'wave', kiss: 'wave', build: ['work', 'stand'], read: 'work', cook: ['work', 'stand'], sculpt: ['work', 'armsUp'], write: 'work', pet: 'work',
  exercise: ['armsUp', 'stand'], toilet: 'sit', play: ['armsUp', 'work'], laugh: ['armsUp', 'talk'], cry: 'sad', drive: 'sit',
};

interface SimView { c: Container; sprite: Sprite; shadow: Graphics; marker: Graphics; bubble: Container; bubbleText: Text; key: string; fx: Graphics }
interface PetView { c: Container; sprite: Sprite; key: string }

export class World {
  app = new Application();
  cam = new Container();
  ground = new Graphics();
  groundLayer = new Container();
  private groundCached = false;
  clouds = new Graphics();
  private moodCache = new Map<string, { v: number; t: number }>();
  private apCache = new Map<string, { k: string; t: number }>();
  entities = new Container();
  overlay = new Graphics();
  lights = new Container();
  night = new Graphics();
  private objViews = new Map<string, Graphics>();
  private wallG = new Map<string, Graphics>();
  private floorG = new Map<number, Graphics>();
  private sims = new Map<string, SimView>();
  private pets = new Map<string, PetView>();
  private textures = new Map<string, Texture>();
  private loading = new Set<string>();
  structureDirty = true;
  viewLevel = 0;
  highWalls = false;
  roofs = false;
  weather = new Graphics();
  roofG = new Graphics();
  private drops: { x: number; y: number; v: number }[] = [];
  private seasonKey = '';
  private grass: [string, string] = ['#7fc571', '#97cd8a'];
  selectedSim?: string;
  time = 0;
  private animObjs: string[] = [];
  private lastNightAlpha = -1;

  async init(el: HTMLElement) {
    await this.app.init({ resizeTo: el, antialias: true, background: '#79b86f', resolution: Math.min(matchMedia('(pointer: coarse)').matches ? 1.75 : 2, window.devicePixelRatio || 1), autoDensity: true, powerPreference: 'high-performance' });
    el.appendChild(this.app.canvas);
    this.entities.sortableChildren = true;
    this.lights.blendMode = 'add';
    this.groundLayer.addChild(this.ground);
    this.roofG.zIndex = 1e9;
    this.entities.addChild(this.roofG);
    this.cam.addChild(this.groundLayer, this.entities, this.clouds, this.lights, this.overlay);
    // mobile : on limite la fréquence d'affichage pour économiser la batterie
    if (matchMedia('(pointer: coarse)').matches) this.app.ticker.maxFPS = 50;
    this.app.stage.addChild(this.cam, this.weather, this.night);
  }

  destroy() {
    this.app.destroy(true, { children: true, texture: false });
    for (const t of this.textures.values()) t.destroy(true);
  }

  // ——— caméra
  screenToWorld(sx: number, sy: number) {
    return { x: (sx - this.cam.x) / this.cam.scale.x, y: (sy - this.cam.y) / this.cam.scale.y };
  }
  /** case (fractionnaire) sous un point écran au niveau donné */
  screenToTile(sx: number, sy: number, level = this.viewLevel) {
    const w = this.screenToWorld(sx, sy);
    const X = w.x;
    const Y = w.y + level * LEVEL_H;
    const a = X / (TW / 2);
    const b = Y / (TH / 2);
    return { fx: (a + b) / 2, fy: (b - a) / 2 };
  }
  tileToScreen(x: number, y: number, level = this.viewLevel, z = 0) {
    const p = iso(x, y, z);
    return { x: p.x * this.cam.scale.x + this.cam.x, y: (p.y - level * LEVEL_H) * this.cam.scale.y + this.cam.y };
  }
  zoomAt(sx: number, sy: number, factor: number) {
    const s = Math.max(0.35, Math.min(2.6, this.cam.scale.x * factor));
    const w = this.screenToWorld(sx, sy);
    this.cam.scale.set(s);
    this.cam.x = sx - w.x * s;
    this.cam.y = sy - w.y * s;
  }
  centerOn(x: number, y: number, level = 0, scale?: number) {
    if (scale) this.cam.scale.set(scale);
    const p = iso(x, y);
    const W = this.app.screen.width;
    const H = this.app.screen.height;
    this.cam.x = W / 2 - p.x * this.cam.scale.x;
    this.cam.y = H / 2 - (p.y - level * LEVEL_H) * this.cam.scale.y;
  }
  fitLot(state: GameState) {
    const W = this.app.screen.width;
    const H = this.app.screen.height;
    const lotW = (state.lot.w + state.lot.h) * (TW / 2);
    const lotH = (state.lot.w + state.lot.h) * (TH / 2) + 120;
    const s = Math.max(0.4, Math.min(1.4, Math.min((W - 40) / lotW, (H - 160) / lotH)));
    this.centerOn(state.lot.w / 2, state.lot.h / 2, 0, s);
  }

  // ——— construction de la scène
  private drawGround(state: GameState) {
    const g = this.ground;
    if (this.groundCached) {
      this.groundLayer.cacheAsTexture(false);
      this.groundCached = false;
    }
    g.clear();
    const { w, h } = state.lot;
    const pad = 9;
    const basement = this.viewLevel < 0;
    const hash = (x: number, y: number) => {
      const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
      return n - Math.floor(n);
    };
    const diamond = (x: number, y: number, c: string, a = 1) => {
      const p = iso(x, y);
      g.poly([p.x, p.y, p.x + TW / 2, p.y + TH / 2, p.x, p.y + TH, p.x - TW / 2, p.y + TH / 2]).fill({ color: c, alpha: a });
    };
    for (let x = -pad; x < w + pad; x++) {
      for (let y = -pad; y < h + pad + 6; y++) {
        const inside = x >= 0 && y >= 0 && x < w && y < h;
        const walk = y === h;
        const road = y >= h + 1 && y <= h + 2;
        const walk2 = y === h + 3;
        const r = hash(x, y);
        let c: string;
        if (basement) c = inside ? shade('#6f5543', (r - 0.5) * 0.12) : '#3e3128';
        else if (road) c = shade('#545b67', (r - 0.5) * 0.06);
        else if (walk || walk2) c = (x % 2 ? '#cfc9bf' : '#d8d2c8');
        else if (inside) c = shade(this.grass[0], (r - 0.5) * 0.09 + ((x + y) % 2 ? 0 : 0.025));
        else c = shade(this.grass[1], (r - 0.5) * 0.08 + ((x + y) % 2 ? 0 : 0.02));
        diamond(x, y, c);
        if (basement) continue;
        // touffes d'herbe et fleurs
        if (!road && !walk && !walk2 && r > 0.72) {
          const q = iso(x + 0.3 + r * 0.4, y + 0.6 - r * 0.3);
          if (r > 0.94) {
            const fc = ['#ffffff', '#ffd166', '#ef476f', '#c77dff'][Math.floor(r * 1000) % 4];
            g.circle(q.x, q.y - 2, 2.2).fill(fc);
            g.circle(q.x + 5, q.y + 1, 1.8).fill(fc);
          } else {
            g.moveTo(q.x - 3, q.y).lineTo(q.x - 1, q.y - 5).lineTo(q.x + 1, q.y).lineTo(q.x + 3, q.y - 4).lineTo(q.x + 4, q.y).stroke({ color: '#4f9d4a', width: 1.2, alpha: 0.7 });
          }
        }
        // bordure de trottoir
        if (walk || walk2) {
          const a = iso(x, walk ? y + 1 : y);
          const b = iso(x + 1, walk ? y + 1 : y);
          g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: '#a39d93', width: 2 });
        }
        // marquage au sol
        if (y === h + 2 && x % 2 === 0) {
          const q = iso(x + 0.15, y);
          const r2 = iso(x + 0.75, y);
          g.moveTo(q.x, q.y).lineTo(r2.x, r2.y).stroke({ color: '#f2efe6', width: 2.2, alpha: 0.9 });
        }
      }
    }
    // contour du terrain (pointillés)
    const corners = [iso(0, 0), iso(w, 0), iso(w, h), iso(0, h), iso(0, 0)];
    for (let i = 0; i < 4; i++) {
      const a = corners[i];
      const b = corners[i + 1];
      const n = 24;
      for (let k = 0; k < n; k += 2) {
        g.moveTo(a.x + ((b.x - a.x) * k) / n, a.y + ((b.y - a.y) * k) / n).lineTo(a.x + ((b.x - a.x) * (k + 1)) / n, a.y + ((b.y - a.y) * (k + 1)) / n);
      }
      g.stroke({ color: basement ? '#c9a27e' : '#ffffff', width: 2, alpha: 0.6 });
    }
    if (!basement) {
      // maisons voisines et arbres autour du terrain
      const houses: [number, number, number, number, string, string][] = [
        [-8, 1, 4, 4, '#f4e3c3', '#c0603a'], [-8, Math.max(7, h - 6), 4, 5, '#d9e8f5', '#5a6b8c'],
        [w + 3, 0, 4, 4, '#fde2e4', '#8d5a97'], [w + 3, Math.max(6, h - 5), 5, 4, '#e8f0d8', '#b5651d'],
        [1, -8, 5, 4, '#fff1d0', '#2a9d8f'], [w - 6, -8, 4, 4, '#e4e9f2', '#c0392b'],
      ];
      const trees = [[-3, 2], [-2, 7], [w + 1, 2], [w + 2, 9], [-4, h - 2], [w + 1, h - 3], [4, -2], [w - 3, -3], [Math.floor(w / 2), -3], [-2, -2], [w + 1, -1]];
      const items: { z: number; draw: () => void }[] = [];
      for (const [x, y, hw, hd, wc, rc] of houses) items.push({ z: x + y + hw / 2 + hd / 2, draw: () => paint(g, houseShapes(x, y, hw, hd, wc, rc)) });
      for (const [x, y] of trees) items.push({ z: x + y + 1, draw: () => paint(g, objectShapes('arbre', 0), iso(x, y).x, iso(x, y).y) });
      items.sort((a, b) => a.z - b.z).forEach((i) => i.draw());
    }
    this.groundLayer.cacheAsTexture({ resolution: Math.min(2, window.devicePixelRatio || 1), antialias: true });
    this.groundCached = true;
  }

  private drawFloor(state: GameState, f: Floor) {
    let g = this.floorG.get(f.level);
    if (!g) {
      g = new Graphics();
      this.floorG.set(f.level, g);
      this.entities.addChild(g);
    }
    g.clear();
    g.zIndex = f.level * 100000 - 50000;
    const visible = this.viewLevel < 0 ? f.level === this.viewLevel : f.level >= 0 && (f.level <= this.viewLevel || this.roofs);
    g.visible = visible;
    if (!visible) return;
    const off = -f.level * LEVEL_H;
    const { w } = state.lot;
    for (let i = 0; i < f.tiles.length; i++) {
      const id = f.tiles[i];
      if (!id) continue;
      const x = i % w;
      const y = Math.floor(i / w);
      const def = FLOORS_BY_ID[id];
      const base = def?.color ?? '#cccccc';
      const p = iso(x, y);
      const py = p.y + off;
      let c = base;
      if (def?.pattern === 'checker') c = (x + y) % 2 ? '#2b2d42' : '#f1f1f1';
      else if (def?.pattern === 'carpet') c = shade(base, ((x * 7 + y * 13) % 5) * 0.012);
      else if (def?.pattern === 'stone') c = shade(base, ((x * 3 + y * 5) % 3) * 0.04 - 0.04);
      else c = (x + y) % 2 ? base : shade(base, -0.04);
      g.poly([p.x, py, p.x + TW / 2, py + TH / 2, p.x, py + TH, p.x - TW / 2, py + TH / 2]).fill(c);
      if (def?.pattern === 'planks') {
        for (let k = 1; k < 4; k++) {
          const a = iso(x + k / 4, y);
          const b = iso(x + k / 4, y + 1);
          g.moveTo(a.x, a.y + off).lineTo(b.x, b.y + off).stroke({ color: shade(base, -0.25), width: 1, alpha: 0.5 });
        }
      } else if (def?.pattern === 'tiles') {
        const a = iso(x + 0.5, y), b = iso(x + 0.5, y + 1), cc = iso(x, y + 0.5), d = iso(x + 1, y + 0.5);
        g.moveTo(a.x, a.y + off).lineTo(b.x, b.y + off).moveTo(cc.x, cc.y + off).lineTo(d.x, d.y + off).stroke({ color: shade(base, -0.2), width: 1, alpha: 0.5 });
      }
      g.poly([p.x, py, p.x + TW / 2, py + TH / 2, p.x, py + TH, p.x - TW / 2, py + TH / 2]).stroke({ color: '#000000', width: 1, alpha: 0.06 });
      // épaisseur de dalle pour les étages
      if (f.level > 0) {
        const below = state.lot.h;
        const southFree = y + 1 >= below || !f.tiles[(y + 1) * w + x];
        const eastFree = x + 1 >= w || !f.tiles[y * w + x + 1];
        const t = 8;
        if (southFree) g.poly([p.x - TW / 2, py + TH / 2, p.x, py + TH, p.x, py + TH + t, p.x - TW / 2, py + TH / 2 + t]).fill(shade(base, -0.35));
        if (eastFree) g.poly([p.x, py + TH, p.x + TW / 2, py + TH / 2, p.x + TW / 2, py + TH / 2 + t, p.x, py + TH + t]).fill(shade(base, -0.45));
      }
    }
  }

  private drawWalls(state: GameState) {
    for (const g of this.wallG.values()) g.destroy();
    this.wallG.clear();
    const H = this.highWalls || this.roofs ? WALL_H_HIGH : WALL_H_LOW;
    for (const f of state.floors) {
      const visible = this.viewLevel < 0 ? f.level === this.viewLevel : f.level >= 0 && (f.level <= this.viewLevel || this.roofs);
      if (!visible) continue;
      const off = -f.level * LEVEL_H;
      // les murs des niveaux inférieurs sont toujours pleins (sinon trous visibles)
      const wallH = f.level < this.viewLevel ? 3 : H;
      for (const [k, w] of Object.entries(f.walls)) {
        const [xs, ys, side] = k.split(',');
        const x = Number(xs);
        const y = Number(ys);
        const g = new Graphics();
        const t = 0.09;
        const box = side === 'n' ? { x, y: y - t / 2, w: 1, d: t, z: 0 } : { x: x - t / 2, y, w: t, d: 1, z: 0 };
        const col = w.color;
        if (w.kind === 'mur') {
          paint(g, boxShapes({ ...box, h: wallH }, col));
          if (w.style && w.style !== 'lisse') wallPattern(g, side as 'n' | 'w', x, y, wallH, w.style, col);
        } else if (w.kind === 'muret') paint(g, boxShapes({ ...box, h: Math.min(0.5, wallH) }, col));
        else if (w.kind === 'baie') {
          paint(g, boxShapes({ ...box, h: 0.15 }, col));
          paint(g, boxShapes({ ...box, z: 0.15, h: Math.max(0.3, wallH - 0.3) }, '#bfe3ff', 0.5));
          if (wallH > 1.2) paint(g, boxShapes({ ...box, z: wallH - 0.15, h: 0.15 }, col));
        }
        else if (w.kind === 'fenetre') {
          paint(g, boxShapes({ ...box, h: Math.min(wallH, 0.9) }, col));
          if (wallH > 1.2) {
            paint(g, boxShapes({ ...box, z: 0.9, h: 1.3 }, '#bfe3ff', 0.55));
            paint(g, boxShapes({ ...box, z: 2.2, h: wallH - 2.2 }, col));
          } else paint(g, boxShapes({ ...box, z: 0.9, h: 0.15 }, '#bfe3ff', 0.8));
        } else if (w.kind === 'porte' || w.kind === 'arche' || w.kind === 'garage') {
          const post = side === 'n' ? { ...box, w: 0.1 } : { ...box, d: 0.1 };
          const post2 = side === 'n' ? { ...box, x: x + 0.9, w: 0.1 } : { ...box, y: y + 0.9, d: 0.1 };
          paint(g, boxShapes({ ...post, h: wallH }, col));
          paint(g, boxShapes({ ...post2, h: wallH }, col));
          if (wallH > 2.3) paint(g, boxShapes({ ...box, z: 2.3, h: wallH - 2.3 }, col));
          if (w.kind === 'porte') {
            const doorH = Math.min(wallH, 2.3);
            const leaf = side === 'n' ? { x: x + 0.1, y: y - 0.02, w: 0.8, d: 0.04, z: 0 } : { x: x - 0.02, y: y + 0.1, w: 0.04, d: 0.8, z: 0 };
            paint(g, boxShapes({ ...leaf, h: doorH * (this.highWalls ? 1 : 0.6) }, '#9c6b3f', this.highWalls ? 1 : 0.85));
          }
          if (w.kind === 'garage') {
            const leaf = side === 'n' ? { x: x + 0.1, y: y - 0.02, w: 0.8, d: 0.04, z: 0 } : { x: x - 0.02, y: y + 0.1, w: 0.04, d: 0.8, z: 0 };
            paint(g, boxShapes({ ...leaf, z: this.highWalls ? 1.6 : 0.7, h: 0.35 }, '#c9ced6'));
          }
        }
        g.y = off;
        g.zIndex = f.level * 100000 + Math.round((side === 'n' ? x + 0.5 + y : x + y + 0.5) * 100);
        this.entities.addChild(g);
        this.wallG.set(`${f.level}:${k}`, g);
      }
    }
  }

    /** toits automatiques au-dessus des pièces les plus hautes */
  private drawRoofs(state: GameState) {
    const g = this.roofG;
    g.clear();
    if (!this.roofs || this.viewLevel < 0) return;
    const { w, h } = state.lot;
    for (const f of state.floors) {
      if (f.level < 0) continue;
      const above = state.floors.find((x) => x.level === f.level + 1);
      const top = (i: number) => !!f.tiles[i] && !above?.tiles[i] && (f.level > 0 || Object.keys(f.walls).length > 0);
      const seen = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) {
        if (seen[i] || !top(i)) continue;
        // composante connexe → découpée en rectangles (maisons en L, en T…) : un toit à deux pans par rectangle
        const comp = new Set<number>();
        const stack = [i];
        seen[i] = 1;
        while (stack.length) {
          const j = stack.pop()!;
          comp.add(j);
          const x = j % w;
          const y = Math.floor(j / w);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const k = ny * w + nx;
            if (!seen[k] && top(k)) { seen[k] = 1; stack.push(k); }
          }
        }
        const rects = roofRects(comp, w);
        // du fond vers l'avant pour que les pans se recouvrent correctement
        rects.sort((p, q) => p.x0 + p.y0 + p.x1 + p.y1 - (q.x0 + q.y0 + q.x1 + q.y1));
        for (const r of rects) this.gable(g, r.x0, r.y0, r.x1, r.y1, f.level * 3 + 3);
      }
    }
  }

  private gable(g: Graphics, x0: number, y0: number, x1: number, y1: number, base: number) {
    const ov = 0.2;
    const ax = x0 - ov, bx = x1 + 1 + ov, ay = y0 - ov, by = y1 + 1 + ov;
    const along = bx - ax >= by - ay;
    const peak = base + Math.min(bx - ax, by - ay) * 0.45;
    const col = '#b5523b';
    const P = (x: number, y: number, z: number) => { const p = iso(x, y, z); return [p.x, p.y]; };
    if (along) {
      const my = (ay + by) / 2;
      g.poly([...P(ax, ay, base), ...P(bx, ay, base), ...P(bx - (by - ay) / 2, my, peak), ...P(ax + (by - ay) / 2, my, peak)]).fill(shade(col, 0.12)).stroke({ color: shade(col, -0.4), width: 1 });
      g.poly([...P(bx, ay, base), ...P(bx, by, base), ...P(bx - (by - ay) / 2, my, peak)]).fill(shade(col, -0.22)).stroke({ color: shade(col, -0.4), width: 1 });
      g.poly([...P(ax, by, base), ...P(bx, by, base), ...P(bx - (by - ay) / 2, my, peak), ...P(ax + (by - ay) / 2, my, peak)]).fill(col).stroke({ color: shade(col, -0.4), width: 1 });
    } else {
      const mx = (ax + bx) / 2;
      g.poly([...P(ax, ay, base), ...P(ax, by, base), ...P(mx, by - (bx - ax) / 2, peak), ...P(mx, ay + (bx - ax) / 2, peak)]).fill(shade(col, 0.05)).stroke({ color: shade(col, -0.4), width: 1 });
      g.poly([...P(ax, by, base), ...P(bx, by, base), ...P(mx, by - (bx - ax) / 2, peak)]).fill(col).stroke({ color: shade(col, -0.4), width: 1 });
      g.poly([...P(bx, ay, base), ...P(bx, by, base), ...P(mx, by - (bx - ax) / 2, peak), ...P(mx, ay + (bx - ax) / 2, peak)]).fill(shade(col, -0.22)).stroke({ color: shade(col, -0.4), width: 1 });
    }
  }

  private drawObjects(state: GameState) {
    for (const g of this.objViews.values()) g.destroy();
    this.objViews.clear();
    this.animObjs = [];
    for (const o of state.objects) {
      const visible = this.viewLevel < 0 ? o.l === this.viewLevel : o.l >= 0 && (o.l <= this.viewLevel || this.roofs);
      if (!visible) continue;
      const g = new Graphics();
      const p = iso(o.x, o.y);
      g.x = p.x;
      g.y = p.y - o.l * LEVEL_H;
      paint(g, objectShapes(o.type, o.rot, o.color, this.time));
      const { w, d } = objSize(o);
      g.zIndex = o.l * 100000 + Math.round((o.x + w / 2 + o.y + d / 2) * 100) - (CATALOG_BY_ID[o.type]?.walkable ? 5000 : 0);
      if (isStair(o.type)) g.zIndex = o.l * 100000 + Math.round((o.x + o.y + 1) * 100);
      this.entities.addChild(g);
      this.objViews.set(o.id, g);
      const fx = CATALOG_BY_ID[o.type]?.fx ?? [];
      if (fx.includes('flame')) this.animObjs.push(o.id);
    }
  }

  private applySeason(state: GameState) {
    const s = state.env?.season ?? 0;
    const snow = state.env?.weather === 'neige' || (s === 3 && state.env?.weather !== 'soleil');
    const key = `${s}${snow}`;
    if (key === this.seasonKey) return;
    this.seasonKey = key;
    const grass: [string, string][] = [['#7fc571', '#97cd8a'], ['#8cc35c', '#a6cf74'], ['#a9b55a', '#bdbe6e'], ['#c9d6c2', '#d9e2d4']];
    this.grass = snow ? ['#eef3f6', '#f5f8fa'] : grass[s];
    const leaves = ['#4f9d4a', '#3f8f3a', '#d97b29', '#7a6a55'];
    season.leaf = leaves[s];
    season.light = ['#8fd18a', '#7cc173', '#f2b155', '#a39380'][s];
    season.snow = snow;
    this.structureDirty = true;
  }

  rebuild(state: GameState) {
    this.drawGround(state);
    for (const f of state.floors) this.drawFloor(state, f);
    for (const [lvl, g] of this.floorG) if (!findFloor(state, lvl)) g.clear();
    this.drawWalls(state);
    this.drawObjects(state);
    this.drawRoofs(state);
    this.structureDirty = false;
  }

  // ——— personnages
  private simTexture(sim: Sim, pose: Pose, mood: number, back = false): Texture | null {
    const mb = mood < 35 ? 0 : mood < 60 ? 1 : 2;
    const a = sim.appearance;
    // empreinte de l'apparence, recalculée au plus une fois par seconde
    let ap = this.apCache.get(sim.id);
    if (!ap || this.time - ap.t > 1) {
      ap = { k: `${sim.id}|${Object.values(a).join(',')}|${sim.stage}`, t: this.time };
      this.apCache.set(sim.id, ap);
    }
    const key = `${ap.k}|${pose}|${mb}|${back ? 'b' : 'f'}`;
    const t = this.textures.get(key);
    if (t) return t;
    if (!this.loading.has(key)) {
      this.loading.add(key);
      const svg = avatarSVG(a, { pose, stage: sim.stage, mood: [20, 50, 85][mb], back });
      const img = new Image();
      img.onload = () => {
        const tex = Texture.from(img);
        this.textures.set(key, tex);
        this.loading.delete(key);
      };
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.replace('<svg ', '<svg width="200" height="340" '))}`;
    }
    // texture de repli : même sim, pose debout
    for (const [k, v] of this.textures) if (k.startsWith(`${sim.id}|`)) return v;
    return null;
  }

  private ensureSimView(sim: Sim): SimView {
    let v = this.sims.get(sim.id);
    if (v) return v;
    const c = new Container();
    const shadow = new Graphics();
    const sprite = new Sprite();
    sprite.anchor.set(0.5, 0.97);
    const marker = new Graphics();
    const fx = new Graphics();
    const bubble = new Container();
    const bg = new Graphics().roundRect(-20, -20, 40, 36, 12).fill('#ffffff').stroke({ color: '#2a2230', width: 2 });
    bg.poly([-6, 15, 6, 15, 0, 24]).fill('#ffffff');
    const bubbleText = new Text({ text: '', style: { fontSize: 22, align: 'center' } });
    bubbleText.anchor.set(0.5, 0.5);
    bubbleText.y = -2;
    bubble.addChild(bg, bubbleText);
    bubble.visible = false;
    c.addChild(shadow, sprite, fx, marker, bubble);
    this.entities.addChild(c);
    v = { c, sprite, shadow, marker, bubble, bubbleText, key: '', fx };
    this.sims.set(sim.id, v);
    return v;
  }

  private poseFor(sim: Sim): { pose: Pose; anim: string; on: boolean } {
    const t = this.time;
    if (sim.react) {
      const p = POSE_FOR_ANIM[sim.react.anim] ?? 'stand';
      return { pose: Array.isArray(p) ? p[Math.floor(t * 3) % p.length] : p, anim: sim.react.anim, on: sim.react.anim === 'sleep' };
    }
    if (sim.stage === 'bebe') return { pose: Math.floor(t * 0.7) % 4 === 0 ? 'armsUp' : 'sit', anim: 'sit', on: false };
    const q = sim.queue[0];
    if (sim.path.length && q && !q.started) return { pose: Math.floor(t * 6) % 2 ? 'walkA' : 'walkB', anim: 'walk', on: false };
    if (q?.started) {
      const def = ACTIONS[q.def];
      if (def && q.seatId) return { pose: def.anim === 'type' || def.anim === 'write' ? (Math.floor(t * 3) % 2 ? 'sit' : 'sit') : 'sit', anim: 'sit', on: true };
      if (def) {
        const p = POSE_FOR_ANIM[def.anim] ?? 'stand';
        return { pose: Array.isArray(p) ? p[Math.floor(t * 3) % p.length] : p, anim: def.anim, on: def.spot === 'on' };
      }
    }
    return { pose: 'stand', anim: 'idle', on: false };
  }

  updateActors(state: GameState, extras: Sim[] = []) {
    const seen = new Set<string>();
    const now = absMinute(state);
    for (const sim of extras.length ? [...state.sims, ...extras] : state.sims) {
      if (sim.away) continue;
      const visible = this.viewLevel < 0 ? sim.pos.l === this.viewLevel : sim.pos.l >= 0 && sim.pos.l <= this.viewLevel;
      seen.add(sim.id);
      const v = this.ensureSimView(sim);
      v.c.visible = visible;
      if (!visible) continue;
      let mc = this.moodCache.get(sim.id);
      if (!mc || this.time - mc.t > 0.5) {
        mc = { v: moodOf(state, sim), t: this.time };
        this.moodCache.set(sim.id, mc);
      }
      const mood = mc.v;
      const { pose, anim, on } = this.poseFor(sim);
      const back = !!sim.back && anim !== 'sleep';
      const tex = this.simTexture(sim, pose, mood, back);
      if (tex) v.sprite.texture = tex;
      const p = iso(sim.pos.x, sim.pos.y);
      const sc = sim.stage === 'bebe' ? 0.13 : 0.2;
      v.c.x = p.x;
      v.c.y = p.y - sim.pos.l * LEVEL_H;
      v.sprite.rotation = 0;
      v.sprite.x = 0;
      v.sprite.y = 0;
      v.sprite.scale.set(sim.dir * sc, sc);
      if (anim === 'sleep') {
        v.sprite.rotation = -1.35 * sim.dir;
        v.sprite.y = -6;
        v.sprite.x = 4 * sim.dir;
        if (sim.back) v.sprite.rotation = -1.35 * sim.dir * -1;
      } else if (anim === 'walk') v.sprite.y = -Math.abs(Math.sin(this.time * 12)) * 2;
      else if (anim === 'dance' || anim === 'exercise') v.sprite.y = -Math.abs(Math.sin(this.time * 8)) * 5;
      else if (anim === 'fight') v.sprite.x = Math.sin(this.time * 30) * 2;
      if (on && (anim === 'sleep' || anim === 'sit')) v.sprite.y -= 10;
      v.c.zIndex = sim.pos.l * 100000 + Math.round((sim.pos.x + sim.pos.y) * 100) + (on ? 80 : 10);
      // effets
      v.fx.clear();
      if (anim === 'juggle') {
        for (let i = 0; i < 3; i++) {
          const a = this.time * 6 + (i * Math.PI * 2) / 3;
          v.fx.circle(Math.cos(a) * 12, -78 + Math.sin(a) * 10, 3.5).fill(['#ef476f', '#ffd166', '#06d6a0'][i]);
        }
      } else if (anim === 'shower') {
        for (let i = 0; i < 5; i++) v.fx.circle(-10 + i * 5, -70 + ((this.time * 60 + i * 13) % 50), 1.8).fill({ color: '#9cc9ff', alpha: 0.9 });
      } else if (anim === 'sleep') {
        const z = (this.time * 0.8) % 1;
        v.fx.alpha = 1 - z;
        const tz = v.fx;
        tz.moveTo(10, -40 - z * 20).lineTo(18, -40 - z * 20).lineTo(10, -32 - z * 20).lineTo(18, -32 - z * 20).stroke({ color: '#ffffff', width: 2 });
      } else if (anim === 'music') {
        const z = (this.time * 0.7) % 1;
        v.fx.circle(14 + z * 6, -70 - z * 18, 3).fill({ color: '#2a2230', alpha: 1 - z });
        v.fx.moveTo(17 + z * 6, -70 - z * 18).lineTo(17 + z * 6, -80 - z * 18).stroke({ color: '#2a2230', width: 1.5, alpha: 1 - z });
      } else if (anim === 'kiss' || anim === 'hug') {
        const z = (this.time * 0.8) % 1;
        v.fx.circle(-4, -84 - z * 16, 4).circle(4, -84 - z * 16, 4).fill({ color: '#ef476f', alpha: 1 - z });
        v.fx.poly([-8, -83 - z * 16, 8, -83 - z * 16, 0, -74 - z * 16]).fill({ color: '#ef476f', alpha: 1 - z });
      }
      // ombre (+ anneau si sélectionné)
      const isSel = sim.id === this.selectedSim;
      if (v.key !== (isSel ? 'sel' : 'no')) {
        v.key = isSel ? 'sel' : 'no';
        v.shadow.clear().ellipse(0, 0, 16, 7).fill({ color: '#000000', alpha: 0.22 });
        if (isSel) v.shadow.ellipse(0, 0, 21, 10).stroke({ color: '#ffffff', width: 2.5, alpha: 0.9 });
      }
      v.shadow.visible = anim !== 'sleep' || !on;
      // losange de sélection (couleur = humeur)
      v.marker.clear();
      if (sim.id === this.selectedSim) {
        const c = mood > 60 ? '#3ddc84' : mood > 35 ? '#ffd166' : '#ff5a5f';
        const y = -86 - Math.sin(this.time * 3) * 3 - (sim.stage === 'enfant' ? -18 : sim.stage === 'ado' ? -8 : 0);
        v.marker.poly([0, y - 12, 7, y, 0, y + 12, -7, y]).fill(c).stroke({ color: shade(c, -0.4), width: 1.5 });
        v.marker.poly([0, y - 12, 7, y, 0, y]).fill({ color: '#ffffff', alpha: 0.35 });
      }
      // bulle
      const b = sim.bubble && sim.bubble.until > now ? sim.bubble.icon : '';
      v.bubble.visible = !!b;
      if (b) {
        if (v.bubbleText.text !== b) v.bubbleText.text = b;
        v.bubble.y = -100 + Math.sin(this.time * 2) * 2 + (sim.stage === 'enfant' ? 22 : 0);
        v.bubble.x = 18;
        v.bubble.scale.set(0.9);
      }
      if (sim.visitor) v.sprite.alpha = 0.97;
    }
    for (const [id, v] of this.sims) {
      if (!seen.has(id)) {
        v.c.destroy({ children: true });
        this.sims.delete(id);
      }
    }
    // animaux
    const seenP = new Set<string>();
    for (const h of state.households)
      for (const p of h.pets) {
        seenP.add(p.id);
        const v = this.ensurePetView(p);
        const visible = this.viewLevel < 0 ? p.pos.l === this.viewLevel : p.pos.l >= 0 && p.pos.l <= this.viewLevel;
        v.c.visible = visible;
        const q = iso(p.pos.x, p.pos.y);
        v.c.x = q.x;
        v.c.y = q.y - p.pos.l * LEVEL_H - (p.path.length ? Math.abs(Math.sin(this.time * 14)) * 2 : 0);
        v.sprite.scale.set(-p.dir * 0.42, 0.42);
        v.c.zIndex = p.pos.l * 100000 + Math.round((p.pos.x + p.pos.y) * 100) + 5;
      }
    for (const [id, v] of this.pets) if (!seenP.has(id)) { v.c.destroy({ children: true }); this.pets.delete(id); }
  }

  private ensurePetView(p: Pet): PetView {
    let v = this.pets.get(p.id);
    if (v) return v;
    const c = new Container();
    const sprite = new Sprite();
    sprite.anchor.set(0.5, 0.95);
    c.addChild(new Graphics().ellipse(0, 0, 12, 5).fill({ color: '#000000', alpha: 0.2 }), sprite);
    this.entities.addChild(c);
    v = { c, sprite, key: p.species + p.color };
    const img = new Image();
    const vv = v;
    img.onload = () => (vv.sprite.texture = Texture.from(img));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(petSVG(p.species, p.color).replace('<svg ', '<svg width="160" height="120" '))}`;
    this.pets.set(p.id, v);
    return v;
  }

  /** lumière du jour / nuit */
  updateLighting(state: GameState) {
    const m = state.time.minute;
    let a = 0;
    if (m >= 18 * 60 && m < 21.5 * 60) a = ((m - 18 * 60) / (3.5 * 60)) * 0.5;
    else if (m >= 21.5 * 60 || m < 5 * 60) a = 0.5;
    else if (m >= 5 * 60 && m < 7.5 * 60) a = 0.5 * (1 - (m - 5 * 60) / (2.5 * 60));
    if (this.viewLevel < 0) a = Math.max(a, 0.25);
    const W = this.app.screen.width;
    const H = this.app.screen.height;
    if (Math.abs(a - this.lastNightAlpha) > 0.003 || this.night.width !== W) {
      this.night.clear();
      const dusk = m >= 17.5 * 60 && m < 20 * 60;
      this.night.rect(0, 0, W, H).fill({ color: dusk ? '#3a2a5e' : '#0b1a3a', alpha: a });
      this.lastNightAlpha = a;
      // lampes et écrans
      this.lights.removeChildren().forEach((c) => c.destroy());
      if (a > 0.08) {
        const glow = new Graphics();
        for (const o of state.objects) {
          const fx = CATALOG_BY_ID[o.type]?.fx ?? [];
          if (!fx.includes('lamp') && !fx.includes('flame') && !fx.includes('screen')) continue;
          const visible = this.viewLevel < 0 ? o.l === this.viewLevel : o.l >= 0 && o.l <= this.viewLevel;
          if (!visible) continue;
          const { w, d } = objSize(o);
          const p = iso(o.x + w / 2, o.y + d / 2, 1.2);
          const r = fx.includes('screen') ? 40 : 90;
          const col = fx.includes('screen') ? '#7fb2ff' : '#ffcf7a';
          for (let i = 3; i >= 1; i--) glow.circle(p.x, p.y - o.l * LEVEL_H, (r * i) / 3).fill({ color: col, alpha: a * 0.22 });
        }
        // fenêtres éclairées
        for (const f of state.floors) {
          if (f.level > this.viewLevel) continue;
          for (const [k, w] of Object.entries(f.walls)) {
            if (w.kind !== 'fenetre') continue;
            const [xs, ys, side] = k.split(',');
            const p = side === 'n' ? iso(Number(xs) + 0.5, Number(ys), 1.2) : iso(Number(xs), Number(ys) + 0.5, 1.2);
            glow.circle(p.x, p.y - f.level * LEVEL_H, 26).fill({ color: '#ffd98a', alpha: a * 0.35 });
          }
        }
        this.lights.addChild(glow);
      }
    }
  }

  drawOverlay(state: GameState, ghost: Ghost | null, hover: { x: number; y: number } | null) {
    const g = this.overlay;
    g.clear();
    const off = -this.viewLevel * LEVEL_H;
    const tile = (x: number, y: number, color: string, alpha = 0.35) => {
      const p = iso(x, y);
      g.poly([p.x, p.y + off, p.x + TW / 2, p.y + TH / 2 + off, p.x, p.y + TH + off, p.x - TW / 2, p.y + TH / 2 + off]).fill({ color, alpha }).stroke({ color, width: 2, alpha: 0.9 });
    };
    if (hover) tile(hover.x, hover.y, '#ffffff', 0.18);
    if (!ghost) return;
    if (ghost.tiles) for (const t of ghost.tiles) tile(t.x, t.y, t.ok ? '#3ddc84' : '#ff5a5f');
    if (ghost.rect) {
      const { x0, y0, x1, y1 } = ghost.rect;
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) tile(x, y, ghost.rect.erase ? '#ff5a5f' : ghost.rect.ok ? '#3ddc84' : '#ff5a5f', 0.3);
    }
    if (ghost.object) {
      const o = ghost.object;
      const tmp = { type: o.type, rot: o.rot };
      const { w, d } = objSize(tmp);
      for (let x = 0; x < w; x++) for (let y = 0; y < d; y++) tile(o.x + x, o.y + y, o.ok ? '#3ddc84' : '#ff5a5f', 0.3);
      const p = iso(o.x, o.y);
      const gg = new Graphics();
      paint(gg, objectShapes(o.type, o.rot, o.color, this.time));
      gg.alpha = 0.75;
      gg.x = p.x;
      gg.y = p.y + off;
      // dessin direct dans l'overlay
      const shapes = objectShapes(o.type, o.rot, o.color, this.time);
      paint(g, shapes.map((s) => ({ ...s, alpha: (s.alpha ?? 1) * 0.7 })), p.x, p.y + off);
      gg.destroy();
    }
    if (ghost.line) {
      const { x0, y0, x1, y1, ok, erase } = ghost.line;
      const a = iso(x0, y0);
      const b = iso(x1, y1);
      const col = erase ? '#ff5a5f' : ok ? '#3ddc84' : '#ff5a5f';
      g.moveTo(a.x, a.y + off).lineTo(b.x, b.y + off).stroke({ color: col, width: 6, alpha: 0.9 });
      g.circle(a.x, a.y + off, 6).circle(b.x, b.y + off, 6).fill(col);
    }
    if (ghost.edge) {
      const { x, y, side, ok } = ghost.edge;
      const a = iso(x, y);
      const b = side === 'n' ? iso(x + 1, y) : iso(x, y + 1);
      g.moveTo(a.x, a.y + off).lineTo(b.x, b.y + off).stroke({ color: ok ? '#3ddc84' : '#ff5a5f', width: 8, alpha: 0.9 });
    }
  }

  /** objet dessiné sous un point écran (boîte englobante, le plus en avant) */
  objectAtBounds(sx: number, sy: number): string | undefined {
    let best: string | undefined;
    let bestZ = -Infinity;
    for (const [id, g] of this.objViews) {
      if (!g.visible) continue;
      const b = g.getBounds();
      // on ignore la moitié basse (zone au sol, gérée par la case)
      if (sx >= b.minX + 4 && sx <= b.maxX - 4 && sy >= b.minY && sy <= b.maxY - (b.maxY - b.minY) * 0.25 && g.zIndex > bestZ) {
        best = id;
        bestZ = g.zIndex;
      }
    }
    return best;
  }

  frame(state: GameState, dtReal: number, extras: Sim[] = []) {
    this.time += dtReal;
    this.applySeason(state);
    if (this.structureDirty) this.rebuild(state);
    // flammes animées
    for (const id of this.animObjs) {
      const g = this.objViews.get(id);
      const o = state.objects.find((x) => x.id === id);
      if (!g || !o) continue;
      g.clear();
      paint(g, objectShapes(o.type, o.rot, o.color, this.time));
    }
    this.updateActors(state, extras);
    this.updateLighting(state);
    this.drawClouds(state);
    this.drawWeather(state);
  }

  /** pluie, orage, neige (particules à l’écran) */
  private drawWeather(state: GameState) {
    const g = this.weather;
    g.clear();
    const w = state.env?.weather;
    if (this.viewLevel < 0 || !(w === 'pluie' || w === 'orage' || w === 'neige')) {
      this.drops.length = 0;
      return;
    }
    const W = this.app.screen.width;
    const H = this.app.screen.height;
    const n = w === 'orage' ? 140 : w === 'pluie' ? 90 : 70;
    while (this.drops.length < n) this.drops.push({ x: Math.random() * W, y: Math.random() * H, v: 0.6 + Math.random() * 0.6 });
    const snow = w === 'neige';
    for (const d of this.drops) {
      d.y += (snow ? 1.2 : 11) * d.v;
      d.x += snow ? Math.sin(this.time * 2 + d.v * 9) * 0.6 : -2.5 * d.v;
      if (d.y > H) { d.y = -10; d.x = Math.random() * W; }
      if (snow) g.circle(d.x, d.y, 2 * d.v).fill({ color: '#ffffff', alpha: 0.85 });
      else g.moveTo(d.x, d.y).lineTo(d.x + 3, d.y - 12).stroke({ color: '#cfe3ff', width: 1.3, alpha: 0.55 });
    }
    if (w === 'orage' && Math.random() < 0.004) g.rect(0, 0, W, H).fill({ color: '#ffffff', alpha: 0.35 });
    if (!snow) g.rect(0, 0, W, H).fill({ color: '#1b2a41', alpha: 0.12 });
  }

  /** ombres de nuages qui glissent sur le quartier (jour seulement) */
  private drawClouds(state: GameState) {
    const g = this.clouds;
    g.clear();
    const m = state.time.minute;
    if (this.viewLevel < 0 || m < 7 * 60 || m > 19 * 60) return;
    const { w, h } = state.lot;
    const span = w + h + 30;
    for (let i = 0; i < 3; i++) {
      const t = ((this.time * 0.25 + i * (span / 3)) % span) - 15;
      const p = iso(t, h / 2 + (i - 1) * 6 - t * 0.3);
      for (const [dx, dy, r] of [[0, 0, 70], [60, 10, 55], [-55, 12, 50]]) g.ellipse(p.x + dx, p.y + dy, r * 1.4, r * 0.6).fill({ color: '#0a2a1a', alpha: 0.045 });
    }
  }

  simAt(state: GameState, sx: number, sy: number, extras: Sim[] = []): Sim | undefined {
    let best: Sim | undefined;
    let bestZ = -Infinity;
    for (const s of [...state.sims, ...extras]) {
      if (s.away) continue;
      const v = this.sims.get(s.id);
      if (!v || !v.c.visible) continue;
      const p = this.tileToScreen(s.pos.x, s.pos.y, s.pos.l);
      const sc = this.cam.scale.x;
      const dx = sx - p.x;
      const dy = sy - p.y;
      if (Math.abs(dx) < 18 * sc + 6 && dy < 6 && dy > -72 * sc - 6 && v.c.zIndex > bestZ) {
        best = s;
        bestZ = v.c.zIndex;
      }
    }
    return best;
  }

  petAt(state: GameState, sx: number, sy: number): Pet | undefined {
    for (const h of state.households)
      for (const p of h.pets) {
        const q = this.tileToScreen(p.pos.x, p.pos.y, p.pos.l);
        const sc = this.cam.scale.x;
        if (Math.abs(sx - q.x) < 18 * sc + 4 && sy - q.y < 4 && sy - q.y > -30 * sc - 4) return p;
      }
    return undefined;
  }
}

export { UNIT };

/** découpe une forme (cases) en grands rectangles : ligne par ligne, on étend vers le bas tant que c'est plein */
export function roofRects(comp: Set<number>, w: number) {
  const left = new Set(comp);
  const out: { x0: number; y0: number; x1: number; y1: number }[] = [];
  const sorted = [...comp].sort((a, b) => a - b);
  for (const start of sorted) {
    if (!left.has(start)) continue;
    const x0 = start % w;
    const y0 = Math.floor(start / w);
    let x1 = x0;
    while (x1 + 1 < w && left.has(y0 * w + x1 + 1)) x1++;
    let y1 = y0;
    const rowFull = (y: number) => { for (let x = x0; x <= x1; x++) if (!left.has(y * w + x)) return false; return true; };
    while (rowFull(y1 + 1)) y1++;
    // option verticale : si la colonne est plus haute que la ligne n'est large, préférer un rectangle vertical
    let vy1 = y0;
    while (left.has((vy1 + 1) * w + x0)) vy1++;
    let vx1 = x0;
    const colFull = (x: number) => { if (x >= w) return false; for (let y = y0; y <= vy1; y++) if (!left.has(y * w + x)) return false; return true; };
    while (colFull(vx1 + 1)) vx1++;
    const r = (vy1 - y0 + 1) * (vx1 - x0 + 1) > (y1 - y0 + 1) * (x1 - x0 + 1) ? { x0, y0, x1: vx1, y1: vy1 } : { x0, y0, x1, y1 };
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) left.delete(y * w + x);
    out.push(r);
  }
  return out;
}
