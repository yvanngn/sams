// Géométrie isométrique commune au rendu Pixi (jeu) et Canvas2D (vignettes du catalogue).
import { CATALOG_BY_ID, type Box, type ObjDef } from '@sams/shared';
import { shade } from '../ui/avatar';

export const TW = 64; // largeur d'une case
export const TH = 32; // hauteur d'une case
export const UNIT = 32; // 1 unité de hauteur en pixels
export const WALL_H_LOW = 1.05; // murs « coupés »
export const WALL_H_HIGH = 2.9;
export const LEVEL_H = 3 * UNIT;

/** teinte saisonnière du feuillage (définie par le rendu) */
export const season = { leaf: '#4f9d4a', light: '#8fd18a', snow: false };

export const iso = (x: number, y: number, z = 0) => ({ x: (x - y) * (TW / 2), y: (x + y) * (TH / 2) - z * UNIT });

export type Shape =
  | { k: 'poly'; pts: number[]; fill: string; alpha?: number; stroke?: string; sw?: number }
  | { k: 'circle'; x: number; y: number; r: number; fill: string; alpha?: number; stroke?: string }
  | { k: 'ellipse'; x: number; y: number; rx: number; ry: number; fill: string; alpha?: number; stroke?: string };

function P(...pts: { x: number; y: number }[]) {
  return pts.flatMap((p) => [p.x, p.y]);
}

export function boxShapes(b: { x: number; y: number; z: number; w: number; d: number; h: number }, color: string, alpha = 1, outline = true): Shape[] {
  const { x, y, z, w, d, h } = b;
  const top = P(iso(x, y, z + h), iso(x + w, y, z + h), iso(x + w, y + d, z + h), iso(x, y + d, z + h));
  const left = P(iso(x, y + d, z), iso(x + w, y + d, z), iso(x + w, y + d, z + h), iso(x, y + d, z + h));
  const right = P(iso(x + w, y, z), iso(x + w, y + d, z), iso(x + w, y + d, z + h), iso(x + w, y, z + h));
  const st = outline ? shade(color, -0.45) : undefined;
  return [
    { k: 'poly', pts: left, fill: shade(color, -0.06), alpha, stroke: st, sw: 1 },
    { k: 'poly', pts: right, fill: shade(color, -0.24), alpha, stroke: st, sw: 1 },
    { k: 'poly', pts: top, fill: shade(color, 0.1), alpha, stroke: st, sw: 1 },
  ];
}

export function rotateBox(b: Box, def: ObjDef, rot: number): Box {
  const W = def.w;
  const D = def.d;
  switch (rot % 4) {
    case 1:
      return { ...b, x: D - b.y - b.d, y: b.x, w: b.d, d: b.w };
    case 2:
      return { ...b, x: W - b.x - b.w, y: D - b.y - b.d };
    case 3:
      return { ...b, x: b.y, y: W - b.x - b.w, w: b.d, d: b.w };
    default:
      return b;
  }
}

function resolveColor(c: string, objColor: string) {
  if (c === '$') return objColor;
  if (c === '$d') return shade(objColor, -0.3);
  return c;
}

/** formes d'un objet, relatives à son coin (0,0) au sol */
export function objectShapes(type: string, rot: number, color?: string, t = 0): Shape[] {
  const def = CATALOG_BY_ID[type];
  if (!def) return [];
  const col = color ?? def.color ?? '#999999';
  const out: Shape[] = [];
  const fx = def.fx ?? [];
  const sw = rot % 2 === 1 ? def.d : def.w;
  const sd = rot % 2 === 1 ? def.w : def.d;

  // ombre portée
  out.push({ k: 'poly', pts: P(iso(0.05, 0.05), iso(sw - 0.05, 0.05), iso(sw - 0.05, sd - 0.05), iso(0.05, sd - 0.05)), fill: '#000000', alpha: 0.12 });

  if (fx.includes('tent')) {
    const apex = iso(sw / 2, sd / 2, 1.5);
    const a = iso(0.1, 0.1);
    const b2 = iso(sw - 0.1, 0.1);
    const c = iso(sw - 0.1, sd - 0.1);
    const d = iso(0.1, sd - 0.1);
    const st = shade(col, -0.45);
    out.push({ k: 'poly', pts: P(a, b2, apex), fill: shade(col, 0.15), stroke: st, sw: 1 });
    out.push({ k: 'poly', pts: P(a, d, apex), fill: shade(col, 0.05), stroke: st, sw: 1 });
    out.push({ k: 'poly', pts: P(d, c, apex), fill: col, stroke: st, sw: 1 });
    out.push({ k: 'poly', pts: P(b2, c, apex), fill: shade(col, -0.25), stroke: st, sw: 1 });
    // porte
    const m1 = iso(sw * 0.35, sd - 0.1);
    const m2 = iso(sw * 0.65, sd - 0.1);
    const mt = iso(sw * 0.5, sd - 0.35, 1.05);
    out.push({ k: 'poly', pts: P(m1, m2, mt), fill: shade(col, -0.5) });
    return out;
  }

  const boxes = def.look.map((b) => rotateBox(b, def, rot)).sort((p, q) => p.x + p.w / 2 + p.y + p.d / 2 + p.z * 0.3 - (q.x + q.w / 2 + q.y + q.d / 2 + q.z * 0.3));
  const glass = fx.includes('glass');
  for (const b of boxes) {
    const c = resolveColor(b.c, col);
    const isGlass = glass && (c === '#bde0fe' || c === '#cfe8ff' || c === '#48cae4');
    out.push(...boxShapes(b, c, isGlass ? 0.55 : 1));
  }
  const topBox = boxes.reduce((a, b) => (b.z + b.h > a.z + a.h ? b : a), boxes[0]);
  const main = boxes.reduce((a, b) => (b.w * b.d * b.h > a.w * a.d * a.h ? b : a), boxes[0]);
  const T = topBox.z + topBox.h;

  // détails
  if (fx.includes('pillow')) {
    const pil = rot % 2 === 1 ? { x: sw - 0.45, y: 0.15, w: 0.3, d: sd - 0.3 } : { x: 0.15, y: 0.15, w: sw - 0.3, d: 0.3 };
    const blanket = boxes.find((b) => b.z > 0.3 && b.h < 0.3);
    const z = blanket ? blanket.z + blanket.h : 0.6;
    out.push(...boxShapes({ ...pil, z, h: 0.1 }, '#ffffff'));
  }
  if (fx.includes('leaves')) {
    const tree = type === 'arbre';
    const cx = sw / 2;
    const cy = sd / 2;
    const base = tree ? 1.1 : T;
    const R = tree ? 22 : 11;
    const leafs = tree
      ? [[0, 0, 1.5, 1], [-0.25, 0.1, 1.15, 0.85], [0.25, -0.1, 1.2, 0.9], [0.05, 0.25, 1.05, 0.8], [0, 0, 1.95, 0.7]]
      : [[0, 0, 0.35, 1], [-0.12, 0.08, 0.2, 0.8], [0.12, -0.06, 0.25, 0.8]];
    for (const [dx, dy, dz, s] of leafs) {
      const p = iso(cx + dx, cy + dy, base + dz);
      out.push({ k: 'circle', x: p.x, y: p.y, r: R * s, fill: shade(tree ? season.leaf : '#4f9d4a', (dz - 1) * 0.15), stroke: shade(tree ? season.leaf : '#4f9d4a', -0.35) });
    }
    const hi = iso(cx - 0.1, cy - 0.1, base + (tree ? 2.1 : 0.5));
    out.push({ k: 'circle', x: hi.x, y: hi.y, r: R * 0.35, fill: tree && season.snow ? '#ffffff' : tree ? season.light : '#8fd18a', alpha: tree && season.snow ? 0.95 : 0.7 });
  }
  if (fx.includes('flame')) {
    const p = iso(sw / 2, sd / 2, T);
    const f = 1 + Math.sin(t * 9) * 0.12;
    out.push({ k: 'poly', pts: [p.x - 9, p.y, p.x, p.y - 24 * f, p.x + 9, p.y], fill: '#ff7b00' });
    out.push({ k: 'poly', pts: [p.x - 5, p.y, p.x + 1, p.y - 15 * (2 - f), p.x + 5, p.y], fill: '#ffd166' });
  }
  if (fx.includes('screen')) {
    // écran sur la face avant (+y) de la boîte la plus haute
    const b = topBox;
    const inset = 0.12;
    const y2 = b.y + b.d + 0.01;
    out.push({ k: 'poly', pts: P(iso(b.x + inset, y2, b.z + inset), iso(b.x + b.w - inset, y2, b.z + inset), iso(b.x + b.w - inset, y2, b.z + b.h - inset), iso(b.x + inset, y2, b.z + b.h - inset)), fill: '#3a7bd5', alpha: 0.9 });
    out.push({ k: 'poly', pts: P(iso(b.x + inset, y2, b.z + b.h * 0.6), iso(b.x + b.w * 0.6, y2, b.z + b.h - inset), iso(b.x + inset, y2, b.z + b.h - inset)), fill: '#9cc9ff', alpha: 0.5 });
  }
  if (fx.includes('books')) {
    const b = main;
    const y2 = b.y + b.d + 0.01;
    const cols = ['#e63946', '#2a9d8f', '#f4a261', '#264653', '#e9c46a', '#6a4c93'];
    const rows = Math.max(1, Math.floor(b.h / 0.55));
    for (let r = 0; r < rows; r++) {
      const z0 = b.z + 0.12 + r * (b.h / rows);
      for (let i = 0; i < 6; i++) {
        const x0 = b.x + 0.08 + i * ((b.w - 0.16) / 6);
        const x1 = x0 + (b.w - 0.16) / 6 - 0.02;
        out.push({ k: 'poly', pts: P(iso(x0, y2, z0), iso(x1, y2, z0), iso(x1, y2, z0 + b.h / rows - 0.2), iso(x0, y2, z0 + b.h / rows - 0.2)), fill: cols[(i + r) % 6] });
      }
    }
  }
  if (fx.includes('fridge')) {
    const b = main;
    const y2 = b.y + b.d + 0.01;
    out.push({ k: 'poly', pts: P(iso(b.x, y2, b.z + b.h * 0.62), iso(b.x + b.w, y2, b.z + b.h * 0.62), iso(b.x + b.w, y2, b.z + b.h * 0.64), iso(b.x, y2, b.z + b.h * 0.64)), fill: '#00000055' });
    out.push({ k: 'poly', pts: P(iso(b.x + b.w * 0.8, y2, b.z + b.h * 0.7), iso(b.x + b.w * 0.85, y2, b.z + b.h * 0.7), iso(b.x + b.w * 0.85, y2, b.z + b.h * 0.9), iso(b.x + b.w * 0.8, y2, b.z + b.h * 0.9)), fill: '#555555' });
  }
  if (fx.includes('canvas')) {
    const b = boxes.find((x) => x.c === '#fdfdfd' || x.c === '$') ?? topBox;
    const y2 = b.y + b.d + 0.02;
    const blobs = ['#e63946', '#2a9d8f', '#ffd166', '#3a86ff'];
    blobs.forEach((c, i) => {
      const p = iso(b.x + 0.15 + (i % 2) * (b.w * 0.45), y2, b.z + 0.2 + Math.floor(i / 2) * b.h * 0.4);
      out.push({ k: 'ellipse', x: p.x + 4, y: p.y - 4, rx: 5, ry: 4, fill: c, alpha: 0.85 });
    });
  }
  if (fx.includes('flowers')) {
    const cols = ['#ef476f', '#ffd166', '#f78c6b', '#c77dff', '#ffffff'];
    for (let i = 0; i < 7; i++) {
      const p = iso(0.2 + ((i * 37) % 60) / 100, 0.2 + ((i * 53) % 60) / 100, T + 0.12);
      out.push({ k: 'circle', x: p.x, y: p.y, r: 3.2, fill: cols[i % cols.length], stroke: '#00000044' });
      out.push({ k: 'circle', x: p.x + 3, y: p.y + 4, r: 2.5, fill: '#5aa454' });
    }
  }
  if (fx.includes('wheels')) {
    const pts = rot % 2 === 1 ? [[0.3, 0.2], [0.3, sd - 0.2], [sw - 0.3, 0.2], [sw - 0.3, sd - 0.2]] : [[0.2, 0.4], [sw - 0.2, 0.4], [0.2, sd - 0.4], [sw - 0.2, sd - 0.4]];
    for (const [x, y] of pts) {
      const p = iso(x, y, 0.2);
      out.push({ k: 'ellipse', x: p.x, y: p.y, rx: 7, ry: 6, fill: '#1b1b1b' });
    }
  }
  if (fx.includes('chess')) {
    const b = topBox;
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        if ((i + j) % 2) continue;
        const x0 = b.x + 0.05 + (i * (b.w - 0.1)) / 4;
        const y0 = b.y + 0.05 + (j * (b.d - 0.1)) / 4;
        const s = (b.w - 0.1) / 4;
        out.push({ k: 'poly', pts: P(iso(x0, y0, T + 0.01), iso(x0 + s, y0, T + 0.01), iso(x0 + s, y0 + s, T + 0.01), iso(x0, y0 + s, T + 0.01)), fill: '#3d2b1f' });
      }
  }
  if (fx.includes('statue')) {
    const p = iso(sw / 2, sd / 2, T + 0.25);
    out.push({ k: 'circle', x: p.x, y: p.y, r: 7, fill: '#f0f0f0', stroke: '#999' });
  }
  if (fx.includes('mail')) {
    const p = iso(0.72, 0.4, 1.25);
    out.push({ k: 'poly', pts: [p.x, p.y, p.x, p.y - 14, p.x + 9, p.y - 11, p.x, p.y - 8], fill: '#ffd166', stroke: '#2a2230' });
  }
  if (fx.includes('keys')) {
    const b = boxes[1] ?? main;
    const y2 = b.y + b.d + 0.01;
    out.push({ k: 'poly', pts: P(iso(b.x + 0.05, y2, b.z + b.h), iso(b.x + b.w - 0.05, y2, b.z + b.h), iso(b.x + b.w - 0.05, y2 - 0.2, b.z + b.h), iso(b.x + 0.05, y2 - 0.2, b.z + b.h)), fill: '#ffffff' });
  }
  if (fx.includes('strings')) {
    const p = iso(0.52, 0.5, 0.3);
    out.push({ k: 'circle', x: p.x, y: p.y, r: 3, fill: '#2a2230' });
  }
  if (fx.includes('water') && (type === 'douche-solaire' || type === 'douche')) {
    const p = iso(0.5, 0.5, 1.9);
    out.push({ k: 'circle', x: p.x, y: p.y, r: 4, fill: '#9cc9ff', alpha: 0.6 });
  }
  return out;
}

/** Canvas2D : vignette d'objet pour le catalogue */
export function drawThumb(canvas: HTMLCanvasElement, type: string, color?: string) {
  const def = CATALOG_BY_ID[type];
  const ctx = canvas.getContext('2d');
  if (!ctx || !def) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = 84;
  const H = 70;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const shapes = objectShapes(type, 0, color);
  // échelle pour faire tenir l'objet
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of shapes) {
    if (s.k === 'poly') for (let i = 0; i < s.pts.length; i += 2) {
      minX = Math.min(minX, s.pts[i]); maxX = Math.max(maxX, s.pts[i]);
      minY = Math.min(minY, s.pts[i + 1]); maxY = Math.max(maxY, s.pts[i + 1]);
    } else {
      const r = s.k === 'circle' ? s.r : Math.max(s.rx, s.ry);
      minX = Math.min(minX, s.x - r); maxX = Math.max(maxX, s.x + r);
      minY = Math.min(minY, s.y - r); maxY = Math.max(maxY, s.y + r);
    }
  }
  const sc = Math.min((W - 8) / (maxX - minX), (H - 8) / (maxY - minY), 1.3);
  ctx.translate(W / 2 - ((minX + maxX) / 2) * sc, H / 2 - ((minY + maxY) / 2) * sc);
  ctx.scale(sc, sc);
  paintCanvas(ctx, shapes);
}

export function paintCanvas(ctx: CanvasRenderingContext2D, shapes: Shape[]) {
  for (const s of shapes) {
    ctx.globalAlpha = s.alpha ?? 1;
    ctx.fillStyle = s.fill;
    ctx.beginPath();
    if (s.k === 'poly') {
      ctx.moveTo(s.pts[0], s.pts[1]);
      for (let i = 2; i < s.pts.length; i += 2) ctx.lineTo(s.pts[i], s.pts[i + 1]);
      ctx.closePath();
    } else if (s.k === 'circle') ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    else ctx.ellipse(s.x, s.y, s.rx, s.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    if (s.stroke) {
      ctx.strokeStyle = s.stroke;
      ctx.lineWidth = s.k === 'poly' ? (s.sw ?? 1) : 1;
      ctx.globalAlpha = (s.alpha ?? 1) * 0.6;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}
