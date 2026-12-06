// Version 6 : lieux publics où l'on va vraiment (parc, café, salle de sport)
import type { GameState, Sim, Household } from '../types';
import type { LotDef } from '../data/world';
import { emptyState, addObject, addRectWalls } from './create';
import { getFloor, exitPoint, markDirty } from './grid';
import { absMinute, log, pick } from './util';
import { PLACES, canGoOut } from './life2';

export const TOWN_PLACES = ['parc', 'cafe', 'gym'] as const;
export type TownPlace = (typeof TOWN_PLACES)[number];
export const isTownPlace = (id: string): id is TownPlace => (TOWN_PLACES as readonly string[]).includes(id);
/** durée maximale d'une sortie visible (heures de jeu) */
export const TOWN_MAX_HOURS = 6;

function lotFor(place: TownPlace): LotDef {
  const p = PLACES.find((x) => x.id === place)!;
  return { id: `public-${place}`, name: p.label, quartier: 'Centre-ville', kind: 'maison', w: 16, h: 13, price: 0, mx: 0, my: 0, desc: p.desc };
}

function layout(s: GameState, place: TownPlace) {
  const f = getFloor(s, 0);
  const W = s.lot.w;
  const tile = (x0: number, y0: number, x1: number, y1: number, id: string) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) f.tiles[y * W + x] = id;
  };
  const room = (x0: number, y0: number, x1: number, y1: number, floor: string, color: string, doorX: number) => {
    tile(x0, y0, x1 - 1, y1 - 1, floor);
    addRectWalls(f, x0, y0, x1, y1, color);
    f.walls[`${doorX},${y1},n`] = { kind: 'porte', color };
    for (const x of [x0 + 2, x1 - 3]) if (x !== doorX) f.walls[`${x},${y1},n`] = { kind: 'fenetre', color };
  };
  const o = (t: string, x: number, y: number, rot: 0 | 1 | 2 | 3 = 0, color?: string) => addObject(s, t, x, y, 0, rot, undefined, color);
  if (place === 'parc') {
    tile(2, 9, 13, 10, 'paves');
    tile(7, 2, 8, 8, 'paves');
    o('fontaine', 7, 4);
    for (const [x, y] of [[0, 0], [3, 1], [12, 0], [15, 2], [0, 6], [14, 7], [1, 11], [15, 11], [10, 1]]) o('arbre', x, y);
    o('banc', 4, 8, 0); o('banc', 10, 8, 0); o('banc', 5, 3, 1); o('banc', 10, 5, 3);
    o('balancoire', 2, 4); o('toboggan', 12, 4);
    o('stand-glaces', 13, 9);
    o('fontaine-eau', 6, 9);
    o('table-parasol', 3, 6); o('barbecue', 1, 8);
    o('massif-fleurs', 9, 2); o('massif-fleurs', 6, 2); o('lampadaire-jardin', 9, 9); o('lampadaire-jardin', 5, 9);
    o('wc', 15, 5);
  } else if (place === 'cafe') {
    tile(0, 10, 15, 10, 'terrasse');
    room(1, 1, 15, 9, 'tomettes', '#e9d8b4', 8);
    o('comptoir-cafe', 3, 1);
    o('comptoir-cafe', 5, 1);
    o('tabouret', 3, 2); o('tabouret', 4, 2); o('tabouret', 5, 2); o('tabouret', 6, 2);
    for (const [x, y] of [[9, 3], [12, 3], [9, 6], [12, 6], [3, 6]]) {
      o('table-ronde', x, y);
      o('chaise', x - 1, y, 1); o('chaise', x + 1, y, 3);
    }
    o('piano', 12, 1); o('plante-grande', 1, 1); o('plante-grande', 14, 8);
    o('wc', 14, 1); o('lavabo', 8, 1);
    o('table-parasol', 3, 11); o('table-parasol', 11, 11);
    o('flechettes', 1, 4, 1);
  } else {
    room(1, 1, 15, 10, 'beton', '#cfd8dc', 8);
    for (let i = 0; i < 3; i++) o('tapis-course', 2 + i * 2, 2);
    o('banc-muscu', 9, 2); o('banc-muscu', 11, 2);
    o('punching-ball', 13, 3);
    o('tapis-yoga', 2, 6); o('tapis-yoga', 3, 6); o('tapis-yoga', 4, 6);
    o('douche', 13, 8); o('douche', 14, 8); o('lavabo', 12, 8); o('wc', 14, 6);
    o('fontaine-eau', 9, 8); o('banc', 6, 8);
    o('sauna', 9, 5);
  }
  // borne de sortie (comme la boîte aux lettres : repère de l'entrée)
  o('boite-lettres', 1, s.lot.h - 2);
}

/** crée le terrain public avec les sims qui sortent et quelques habitants */
export function buildTown(home: GameState, place: TownPlace, simIds: string[]): GameState {
  const lot = lotFor(place);
  const s = emptyState(lot);
  layout(s, place);
  const hh = home.households.find((h) => h.id === home.activeHousehold)!;
  const h: Household = JSON.parse(JSON.stringify({ ...hh, pets: [], zone: undefined }));
  Object.assign(s, {
    time: { ...home.time },
    env: home.env ? JSON.parse(JSON.stringify(home.env)) : undefined,
    settings: home.settings,
    relationships: JSON.parse(JSON.stringify(home.relationships)),
    neighbors: home.neighbors,
    seq: home.seq + 50000,
    households: [h],
    activeHousehold: h.id,
    town: { place, money: h.money, earned: h.earnedTotal },
  });
  const ex = exitPoint(s);
  simIds.forEach((id, i) => {
    const src = home.sims.find((x) => x.id === id);
    if (!src) return;
    const c: Sim = JSON.parse(JSON.stringify(src));
    Object.assign(c, { pos: { x: ex.x + 0.5 + (i % 3), y: ex.y + 0.5, l: 0 }, path: [], queue: [], away: undefined, react: undefined, avoid: undefined });
    s.sims.push(c);
  });
  // habitants de Balouville présents sur place
  const now = absMinute(s);
  const pool = home.neighbors.filter((n) => !home.sims.some((x) => x.id === n.id) && n.stage !== 'bebe');
  const count = Math.min(pool.length, place === 'cafe' ? 4 : 3);
  for (let i = 0; i < count; i++) {
    const n = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
    const spots = s.objects.filter((o) => o.type !== 'boite-lettres');
    const near = pick(spots);
    s.sims.push({
      id: n.id, householdId: 'visiteurs', firstName: n.firstName, lastName: n.lastName, gender: n.gender, age: n.age, stage: n.stage,
      appearance: n.appearance, tastes: n.tastes,
      needs: { faim: 60 + Math.random() * 30, soif: 50 + Math.random() * 40, energie: 80, hygiene: 80, distraction: 30 + Math.random() * 30, social: 30 + Math.random() * 30 },
      skills: { cuisine: 2, bricolage: 2, peinture: 1, musique: 1, ecriture: 1, informatique: 1, charisme: 3, sport: 3, sculpture: 0, jonglage: 0, jardinage: 1 },
      kindness: n.kindness, pos: { x: Math.min(s.lot.w - 1, near.x + 1) + 0.5, y: Math.min(s.lot.h - 2, near.y + 1) + 0.5, l: 0 }, dir: -1, path: [], queue: [], moodlets: [],
      careToday: 0, careSamples: 0, visitor: { neighborId: n.id, leaveAt: now + TOWN_MAX_HOURS * 60 },
    });
  }
  s.selectedSim = simIds.find((id) => s.sims.some((x) => x.id === id));
  markDirty(s);
  log(s, `📍 Arrivée : ${lot.name}`, 'info', false);
  return s;
}

/** la famille part : les sims du foyer sont « en sortie » sur la maison */
export function startTownOuting(home: GameState, place: TownPlace, simIds: string[]): string | null {
  const p = PLACES.find((x) => x.id === place)!;
  const h = home.households.find((x) => x.id === home.activeHousehold);
  if (!h) return 'Foyer inconnu';
  const goers = simIds.map((id) => home.sims.find((x) => x.id === id)).filter((x): x is Sim => !!x);
  if (!goers.length) return 'Personne ne sort';
  for (const g of goers) {
    const why = canGoOut(home, g, place);
    if (why && !(why === 'Pas assez d’argent' && h.money >= p.cost)) return `${g.firstName} : ${why}`;
    if (g.away) return `${g.firstName} n’est pas à la maison`;
  }
  const cost = p.cost * goers.length;
  if (h.money < cost) return 'Pas assez d’argent';
  h.money -= cost;
  const until = absMinute(home) + TOWN_MAX_HOURS * 60;
  const ex = exitPoint(home);
  for (const g of goers) {
    g.queue = [];
    g.path = [];
    g.pos = { x: ex.x + 0.5, y: ex.y + 0.5, l: 0 };
    g.away = { reason: 'sortie', until, place, live: true };
  }
  log(home, `${p.icon} ${goers.map((g) => g.firstName).join(', ')} ${goers.length > 1 ? 'partent' : 'part'} : ${p.label}`, 'info');
  return null;
}

/** retour à la maison : on rapporte tout ce qui a changé pendant la sortie */
export function endTownOuting(home: GameState, town: GameState) {
  const th = town.households[0];
  const hh = home.households.find((h) => h.id === th.id);
  // seules les dépenses et gains de la sortie comptent (la maison a continué de vivre : salaires, factures)
  if (hh) {
    hh.money += th.money - (town.town?.money ?? th.money);
    hh.earnedTotal += th.earnedTotal - (town.town?.earned ?? th.earnedTotal);
  }
  home.relationships = town.relationships;
  const ex = exitPoint(home);
  for (const ts of town.sims) {
    if (ts.visitor) continue;
    const hs = home.sims.find((x) => x.id === ts.id);
    if (!hs) continue;
    const keep = { pos: { x: ex.x + 0.5, y: ex.y + 0.5, l: 0 }, path: [], queue: [], away: undefined, react: undefined, avoid: undefined, householdId: hs.householdId };
    Object.assign(hs, JSON.parse(JSON.stringify(ts)), keep);
  }
  // le journal et le courrier de la sortie
  for (const e of town.log.slice(1)) home.log.push(e);
  if (home.log.length > 200) home.log.splice(0, home.log.length - 200);
  home.seq = Math.max(home.seq, town.seq) + 1;
  markDirty(home);
  log(home, '🏠 De retour à la maison !', 'info', false);
}

/** une sortie visible dont la maison ne sait plus rien (jeu fermé pendant la sortie) : retour immédiat */
export function recoverTownOuting(home: GameState) {
  for (const s of home.sims) if (s.away?.live) s.away.until = Math.min(s.away.until, absMinute(home));
}


