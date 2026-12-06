// Nettoyage d'une partie reçue (serveur) ou chargée (client) : rien de ce qui finit dans du SVG,
// du CSS ou du HTML ne doit pouvoir contenir de code. Couleurs = #rrggbb, styles = identifiants connus,
// textes = longueur bornée et sans chevrons.
import type { GameState, Appearance, Tastes } from '../types';
import { HAIR_STYLES, TOPS, BOTTOMS, ACCESSORIES, TASTE_OPTIONS } from '../data/appearance';
import { CATALOG_BY_ID, FLOORS_BY_ID } from '../data/catalog';
import { TRAITS_BY_ID } from '../data/traits';

const HEX = /^#[0-9a-fA-F]{6}$/;
const HAIR = new Set(HAIR_STYLES.map((x) => x.id));
const TOP = new Set(TOPS.map((x) => x.id));
const BOTTOM = new Set(BOTTOMS.map((x) => x.id));
const ACC = new Set(ACCESSORIES.map((x) => x.id));
const WALLS = new Set(['mur', 'porte', 'fenetre', 'garage', 'arche', 'baie', 'muret']);
const WSTYLES = new Set(['lisse', 'brique', 'pierre', 'bois', 'carrelage']);

export const isHexColor = (c: unknown): c is string => typeof c === 'string' && HEX.test(c);
export const safeColor = (c: unknown, fallback = '#888888') => (isHexColor(c) ? c : fallback);
const num = (v: unknown, min: number, max: number, def: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def);

/** texte affichable : sans balises, longueur bornée */
export function safeText(t: unknown, max = 40, fallback = ''): string {
  if (typeof t !== 'string') return fallback;
  return t.replace(/[<>`\\]/g, '').replace(/[\u0000-\u001f]/g, ' ').slice(0, max).trim() || fallback;
}

export function sanitizeAppearance(a: Partial<Appearance> | undefined): Appearance {
  const x = a ?? {};
  return {
    skin: safeColor(x.skin, '#e8b48a'),
    hairStyle: HAIR.has(String(x.hairStyle)) ? String(x.hairStyle) : 'court',
    hairColor: safeColor(x.hairColor, '#4a2f1d'),
    eyeColor: safeColor(x.eyeColor, '#3b2a1a'),
    height: num(x.height, 0.85, 1.15, 1),
    weight: num(x.weight, 0.8, 1.35, 1),
    top: TOP.has(String(x.top)) ? String(x.top) : 'tshirt',
    topColor: safeColor(x.topColor, '#3a86ff'),
    bottom: BOTTOM.has(String(x.bottom)) ? String(x.bottom) : 'jean',
    bottomColor: safeColor(x.bottomColor, '#264653'),
    shoesColor: safeColor(x.shoesColor, '#2b2d42'),
    accessory: ACC.has(String(x.accessory)) ? String(x.accessory) : 'aucun',
  };
}

function sanitizeTastes(t: Partial<Tastes> | undefined): Tastes {
  const pickOk = (v: unknown, list: readonly string[]) => (list.includes(String(v)) ? String(v) : list[0]);
  return {
    food: pickOk(t?.food, TASTE_OPTIONS.food),
    color: pickOk(t?.color, TASTE_OPTIONS.color),
    music: pickOk(t?.music, TASTE_OPTIONS.music),
    hobby: pickOk(t?.hobby, TASTE_OPTIONS.hobby),
  };
}

/** nettoie la partie en place et la renvoie */
export function sanitizeState(s: GameState): GameState {
  s.lot.name = safeText(s.lot.name, 60, 'Terrain');
  for (const sim of s.sims ?? []) {
    sim.appearance = sanitizeAppearance(sim.appearance);
    sim.tastes = sanitizeTastes(sim.tastes);
    sim.firstName = safeText(sim.firstName, 18, 'Sam');
    sim.lastName = safeText(sim.lastName, 18, 'Balou');
    sim.traits = (sim.traits ?? []).filter((t) => TRAITS_BY_ID[t]).slice(0, 3);
    if (sim.bubble && typeof sim.bubble.icon === 'string') sim.bubble.icon = sim.bubble.icon.slice(0, 8).replace(/[<>]/g, '');
    for (const m of sim.moodlets ?? []) m.label = safeText(m.label, 60);
    for (const w of sim.wishes ?? []) {
      w.label = safeText(w.label, 60);
      w.icon = safeText(w.icon, 8, '⭐');
    }
  }
  for (const n of s.neighbors ?? []) {
    n.appearance = sanitizeAppearance(n.appearance);
    n.tastes = sanitizeTastes(n.tastes);
    n.firstName = safeText(n.firstName, 18, 'Voisin');
    n.lastName = safeText(n.lastName, 18, 'Balou');
    n.address = safeText(n.address, 60);
  }
  for (const h of s.households ?? []) {
    h.name = safeText(h.name, 24, 'Famille');
    for (const p of h.pets ?? []) {
      p.name = safeText(p.name, 14, 'Compagnon');
      p.color = safeColor(p.color, '#c68642');
      if (!['chien', 'chat', 'lapin'].includes(p.species)) p.species = 'chien';
    }
    if (h.zone) h.zone.label = safeText(h.zone.label, 30, 'Appartement');
  }
  s.objects = (s.objects ?? []).filter((o) => CATALOG_BY_ID[o.type]);
  for (const o of s.objects) {
    if (o.color !== undefined) o.color = safeColor(o.color, CATALOG_BY_ID[o.type]?.color ?? '#888888');
    if (o.data) for (const [k, v] of Object.entries(o.data)) if (typeof v === 'string') o.data[k] = safeText(v, 30);
  }
  for (const f of s.floors ?? []) {
    f.tiles = (f.tiles ?? []).map((t) => (t && FLOORS_BY_ID[t] ? t : null));
    for (const [k, w] of Object.entries(f.walls ?? {})) {
      if (!/^-?\d+,-?\d+,[nw]$/.test(k) || !WALLS.has(w.kind)) {
        delete f.walls[k];
        continue;
      }
      w.color = safeColor(w.color, '#f2e8cf');
      if (w.style !== undefined && !WSTYLES.has(w.style)) w.style = 'lisse';
    }
  }
  for (const m of s.mail ?? []) {
    m.from = safeText(m.from, 60);
    m.subject = safeText(m.subject, 120);
    m.body = typeof m.body === 'string' ? m.body.replace(/[<>]/g, '').slice(0, 2000) : '';
  }
  for (const l of s.log ?? []) l.text = safeText(l.text, 200);
  return s;
}
