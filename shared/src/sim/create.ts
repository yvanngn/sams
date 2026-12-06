import type { GameState, Sim, Household, Appearance, Tastes, Gender, Neighbor, PlacedObject, Floor } from '../types';
import { SKIN_TONES, HAIR_COLORS, EYE_COLORS, CLOTH_COLORS, HAIR_STYLES, TOPS, BOTTOMS, ACCESSORIES, TASTE_OPTIONS, FIRST_NAMES, LAST_NAMES, stageForAge } from '../data/appearance';
import { LOTS_BY_ID, STARTING_FUNDS, APARTMENT_FUNDS, type LotDef } from '../data/world';
import { CATALOG_BY_ID, FLOORS_BY_ID, WALL_PRICES } from '../data/catalog';
import { SKILLS } from '../data/world';
import { TRAITS, TRAITS_BY_ID } from '../data/traits';
import { refreshWishes } from './life2';
import { pick, uid, log } from './util';
import { getFloor, buildOccupancy, key, objTiles, inLot, useSpots, markDirty, isStair } from './grid';

export interface SimDraft {
  firstName: string;
  lastName: string;
  gender: Gender;
  age: number;
  appearance: Appearance;
  tastes: Tastes;
  traits?: string[];
}

export interface FamilyDraft {
  name: string;
  members: SimDraft[];
}

export function randomAppearance(gender: Gender, r = Math.random): Appearance {
  const fem = gender === 'femme';
  const hairPool = fem ? ['long', 'carre', 'queue', 'chignon', 'couettes', 'boucles', 'afro', 'meche', 'tresses', 'ondule', 'bob', 'haut', 'macarons', 'frange', 'pixie'] : ['court', 'rase', 'meche', 'afro', 'crete', 'boucles', 'chauve', 'court', 'dreads', 'mulet', 'banane', 'pixie'];
  return {
    skin: pick(SKIN_TONES, r()),
    hairStyle: pick(hairPool, r()),
    hairColor: pick(HAIR_COLORS.slice(0, 8), r()),
    eyeColor: pick(EYE_COLORS, r()),
    height: Math.round((0.9 + r() * 0.2) * 100) / 100,
    weight: Math.round((0.85 + r() * 0.35) * 100) / 100,
    top: pick(fem ? ['tshirt', 'robe', 'pull', 'chemise', 'debardeur', 'blouse', 'mariniere', 'salopette', 'kimono'] : ['tshirt', 'chemise', 'pull', 'sweat', 'veste', 'polo', 'hawaienne', 'carreaux', 'doudoune'], r()),
    topColor: pick(CLOTH_COLORS, r()),
    bottom: pick(fem ? ['jean', 'jupe', 'short', 'pantalon', 'legging', 'jupe-longue', 'slim'] : ['jean', 'pantalon', 'short', 'jogging', 'cargo', 'pantacourt', 'slim'], r()),
    bottomColor: pick(['#264653', '#2b2d42', '#8d99ae', '#a0522d', '#3a86ff', '#111111', '#f4f1de'], r()),
    shoesColor: pick(['#2b2d42', '#ffffff', '#a0522d', '#e63946', '#111111'], r()),
    accessory: r() < 0.6 ? 'aucun' : pick(ACCESSORIES.map((a) => a.id).filter((a) => fem ? a !== 'barbe' && a !== 'moustache' : a !== 'noeud'), r()),
  };
}

export function randomTastes(r = Math.random): Tastes {
  return {
    food: pick(TASTE_OPTIONS.food, r()),
    color: pick(TASTE_OPTIONS.color, r()),
    music: pick(TASTE_OPTIONS.music, r()),
    hobby: pick(TASTE_OPTIONS.hobby, r()),
  };
}

export function randomTraits(r = Math.random, n = 2): string[] {
  const out: string[] = [];
  for (let i = 0; i < 20 && out.length < n; i++) {
    const t = TRAITS[Math.floor(r() * TRAITS.length)];
    if (out.includes(t.id) || out.some((o) => t.not?.includes(o) || TRAITS_BY_ID[o]?.not?.includes(t.id))) continue;
    out.push(t.id);
  }
  return out;
}

export function randomDraft(lastName?: string, r = Math.random, opts?: { gender?: Gender; age?: number }): SimDraft {
  const gender: Gender = opts?.gender ?? (r() < 0.47 ? 'femme' : r() < 0.94 ? 'homme' : 'autre');
  const age = opts?.age ?? Math.floor(20 + r() * 40);
  return {
    firstName: pick(FIRST_NAMES[gender], r()),
    lastName: lastName ?? pick(LAST_NAMES, r()),
    gender,
    age,
    appearance: randomAppearance(gender, r),
    tastes: randomTastes(r),
    traits: randomTraits(r),
  };
}

export function makeSim(state: GameState, d: SimDraft, householdId: string, pos = { x: 1, y: 1, l: 0 }): Sim {
  const skills = Object.fromEntries(SKILLS.map((s) => [s.id, 0])) as Sim['skills'];
  // petit bonus de départ dans le loisir préféré
  const hobbyMap: Record<string, keyof Sim['skills']> = { Peinture: 'peinture', Musique: 'musique', Écriture: 'ecriture', 'Jeux vidéo': 'informatique', Sport: 'sport', Bricolage: 'bricolage', Cuisine: 'cuisine', Jonglage: 'jonglage', Sculpture: 'sculpture' };
  const hk = hobbyMap[d.tastes.hobby];
  if (hk) skills[hk] = 1;
  return {
    id: uid(state, 's'),
    householdId,
    firstName: d.firstName.trim() || 'Sam',
    lastName: d.lastName.trim() || 'Balou',
    gender: d.gender,
    age: d.age,
    stage: stageForAge(d.age),
    appearance: { ...d.appearance },
    tastes: { ...d.tastes },
    needs: { faim: 80, soif: 80, energie: 85, hygiene: 85, distraction: 70, social: 70 },
    skills,
    traits: (d.traits ?? []).slice(0, 3),
    kindness: 10 + (d.traits ?? []).reduce((a, t) => a + (TRAITS_BY_ID[t]?.kindness ?? 0), 0),
    pos: { ...pos, x: pos.x + 0.5, y: pos.y + 0.5 },
    dir: 1,
    path: [],
    queue: [],
    moodlets: [],
    careToday: 0,
    careSamples: 0,
    school: stageForAge(d.age) === 'enfant' || stageForAge(d.age) === 'ado' ? { grade: 50, homework: false } : undefined,
    fears: [pick(['licencie', 'bagarre', 'rejet', 'faim', 'pluie', 'pauvre'])],
    happiness: 0,
    ageDays: 0,
  };
}

export function emptyState(lot: LotDef): GameState {
  return {
    v: 1,
    lotId: lot.id,
    lot: { w: lot.w, h: lot.h, kind: lot.kind, name: lot.name },
    time: { day: 0, minute: 8 * 60 },
    speed: 1,
    floors: [],
    objects: [],
    sims: [],
    households: [],
    activeHousehold: '',
    relationships: {},
    mail: [],
    neighbors: [],
    log: [],
    seq: 0,
    stats: { playMinutes: 0 },
  };
}

export function canPlaceAt(state: GameState, type: string, x: number, y: number, l: number, rot: PlacedObject['rot'] = 0, ignoreId?: string): boolean {
  const def = CATALOG_BY_ID[type];
  if (!def) return false;
  const fake = { id: '_', type, x, y, l, rot } as PlacedObject;
  const occ = buildOccupancy({ ...state, objects: state.objects.filter((o) => o.id !== ignoreId) });
  const sims = state.sims;
  for (const t of objTiles(fake)) {
    if (!inLot(state, t.x, t.y)) return false;
    if (l !== 0 && getFloorTile(state, t.x, t.y, l) === null) return false;
    const k = key(t.x, t.y, t.l);
    if (occ.block.has(k) || occ.stairs.has(k)) return false;
    // les objets non traversables ne peuvent pas se superposer à un tapis/lustre? (autorisé)
    for (const o of state.objects) {
      if (o.id === ignoreId) continue;
      const od = CATALOG_BY_ID[o.type];
      if (!od?.walkable && !isStair(o.type)) continue;
      if (def.walkable && od?.walkable) {
        if (objTiles(o).some((ot) => ot.x === t.x && ot.y === t.y && ot.l === t.l) && o.type === type) return false;
      }
      if (isStair(type) && objTiles(o).some((ot) => ot.x === t.x && ot.y === t.y && ot.l === t.l)) return false;
    }
    if (!def.walkable && sims.some((s) => !s.away && Math.floor(s.pos.x) === t.x && Math.floor(s.pos.y) === t.y && s.pos.l === t.l)) return false;
  }
  return true;
}

function getFloorTile(state: GameState, x: number, y: number, l: number) {
  const f = state.floors.find((fl) => fl.level === l);
  return f ? f.tiles[y * state.lot.w + x] : null;
}

export function addObject(state: GameState, type: string, x: number, y: number, l: number, rot: PlacedObject['rot'] = 0, householdId?: string, color?: string): PlacedObject {
  const def = CATALOG_BY_ID[type];
  const o: PlacedObject = { id: uid(state, 'o'), type, x, y, l, rot, householdId, color: color ?? def?.color };
  state.objects.push(o);
  markDirty(state);
  return o;
}

/** cherche une place libre en spirale autour de (cx,cy) */
export function placeNear(state: GameState, type: string, cx: number, cy: number, l: number, householdId?: string, zone?: Household['zone']): PlacedObject | null {
  for (let r = 0; r < Math.max(state.lot.w, state.lot.h); r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = cx + dx;
        const y = cy + dy;
        if (zone && (x < zone.x0 || y < zone.y0 || x + (CATALOG_BY_ID[type]?.w ?? 1) - 1 > zone.x1 || y + (CATALOG_BY_ID[type]?.d ?? 1) - 1 > zone.y1)) continue;
        if (!zone && y >= state.lot.h - 1) continue; // garder la sortie libre
        if (canPlaceAt(state, type, x, y, l, 0)) {
          const o = addObject(state, type, x, y, l, 0, householdId);
          // garder chaque objet accessible : sinon on essaie ailleurs
          if (allReachable(state, l)) return o;
          state.objects.pop();
        }
      }
    }
  }
  return null;
}

function allReachable(state: GameState, l: number) {
  const occ = buildOccupancy(state);
  for (const o of state.objects) {
    if (o.l !== l || isStair(o.type) || CATALOG_BY_ID[o.type]?.walkable) continue;
    if (!CATALOG_BY_ID[o.type]?.actions.length) continue;
    if (useSpots(state, occ, o).length < 1) return false;
  }
  return true;
}

export function addRectWalls(floor: Floor, x0: number, y0: number, x1: number, y1: number, color: string) {
  for (let x = x0; x < x1; x++) {
    floor.walls[`${x},${y0},n`] = { kind: 'mur', color };
    floor.walls[`${x},${y1},n`] = { kind: 'mur', color };
  }
  for (let y = y0; y < y1; y++) {
    floor.walls[`${x0},${y},w`] = { kind: 'mur', color };
    floor.walls[`${x1},${y},w`] = { kind: 'mur', color };
  }
}

export function makeHousehold(state: GameState, name: string, money: number): Household {
  const h: Household = { id: uid(state, 'h'), name, money, earnedTotal: 0, simIds: [], pantry: { saucisses: 3, pates: 4, eau: 6 }, pets: [], jobOffers: [], unlocks: [] };
  state.households.push(h);
  return h;
}

function generateNeighbors(state: GameState, r = Math.random) {
  const streets = ['rue des Lilas', 'quai du Port', 'avenue Balou', 'allée des Jardins', 'chemin de la Colline'];
  for (let i = 0; i < 10; i++) {
    const age = i < 2 ? 14 + Math.floor(r() * 4) : i > 8 ? 66 + Math.floor(r() * 15) : 19 + Math.floor(r() * 40);
    const d = randomDraft(undefined, r, { age });
    const n: Neighbor = {
      id: uid(state, 'n'),
      firstName: d.firstName,
      lastName: d.lastName,
      gender: d.gender,
      age,
      stage: stageForAge(age),
      appearance: d.appearance,
      tastes: d.tastes,
      kindness: Math.floor(r() * 140 - 50),
      address: `${1 + Math.floor(r() * 30)}, ${pick(streets, r())}`,
    };
    state.neighbors.push(n);
  }
}

const CAMP_KIT = ['tente', 'glaciere', 'douche-solaire', 'toilettes-seches', 'feu-camp', 'jerrican', 'chaise-pliante'];

function moveInMembers(state: GameState, h: Household, members: SimDraft[], cx: number, cy: number, l: number) {
  members.forEach((m, i) => {
    const s = makeSim(state, m, h.id, { x: Math.max(0, Math.min(state.lot.w - 1, cx + (i % 3) - 1)), y: Math.max(0, Math.min(state.lot.h - 2, cy + 2 + Math.floor(i / 3))), l });
    state.sims.push(s);
    h.simIds.push(s.id);
  });
}

/** Crée une nouvelle partie sur un terrain de Balouville. */
export function newGame(lotId: string, families: FamilyDraft[], r = Math.random): GameState {
  const lot = LOTS_BY_ID[lotId];
  if (!lot) throw new Error('Terrain inconnu');
  if (!families.length || families.some((f) => !f.members.length)) throw new Error('Il faut au moins un membre par famille');
  const state = emptyState(lot);
  getFloor(state, 0);
  // boîte aux lettres au bord de la rue
  addObject(state, 'boite-lettres', 1, lot.h - 2, 0, 0);

  if (lot.kind === 'maison') {
    const fam = families[0];
    const h = makeHousehold(state, fam.name, STARTING_FUNDS - lot.price);
    const cx = Math.floor(lot.w / 2) - 1;
    const cy = Math.floor(lot.h / 2) - 2;
    for (const t of CAMP_KIT) placeNear(state, t, cx, cy, 0, h.id);
    // un sac de couchage en plus par membre au-delà de 2
    for (let i = 2; i < fam.members.length; i++) placeNear(state, 'sac-couchage', cx, cy, 0, h.id);
    moveInMembers(state, h, fam.members, cx, cy, 0);
    state.activeHousehold = h.id;
  } else {
    buildApartmentBuilding(state, lot);
    families.forEach((fam, i) => moveInApartment(state, fam, i));
    state.activeHousehold = state.households[0].id;
  }
  generateNeighbors(state, r);
  state.selectedSim = state.sims.find((s) => s.householdId === state.activeHousehold)?.id;
  for (const s of state.sims) refreshWishes(state, s);
  log(state, `Bienvenue à Balouville, ${lot.name} !`, 'info', false);
  welcomeMail(state);
  return state;
}

function welcomeMail(state: GameState) {
  for (const h of state.households) {
    state.mail.push({
      id: uid(state, 'm'),
      day: 0,
      from: 'Mairie de Balouville',
      subject: 'Bienvenue dans notre belle ville !',
      body: `Chère famille ${h.name},\n\nToute la ville vous souhaite la bienvenue ! Pour bien démarrer :\n• Consultez les petites annonces (boîte aux lettres ou ordinateur) pour trouver un emploi.\n• Votre matériel de camping vous permettra de tenir les premiers jours.\n• Passez en mode Construction pour bâtir la maison de vos rêves, et en mode Achat pour la meubler.\n\nBonne installation !\nLe Maire`,
      read: false,
      householdId: h.id,
    });
  }
}

// ——— Immeubles
export interface ApartmentSlot { x0: number; y0: number; x1: number; y1: number; l: number; label: string; door: { x: number; y: number } }

export function apartmentSlots(lot: LotDef): ApartmentSlot[] {
  const n = lot.apartments ?? 4;
  const perLevel = Math.ceil(n / 2);
  const bx0 = 1;
  const bx1 = lot.w - 1; // exclusif
  const by0 = 1;
  const corridorY = lot.h - 5; // rangée de couloir (dans le bâtiment)
  const innerW = bx1 - bx0 - 1; // la 1re colonne sert à l'escalier côté couloir
  const aw = Math.floor(innerW / perLevel);
  const slots: ApartmentSlot[] = [];
  for (let l = 0; l < 2; l++) {
    for (let i = 0; i < perLevel && slots.length < n; i++) {
      const x0 = bx0 + 1 + i * aw;
      const x1 = i === perLevel - 1 ? bx1 - 1 : x0 + aw - 1;
      slots.push({ x0, y0: by0, x1, y1: corridorY - 1, l, label: `Appartement ${l === 0 ? 'A' : 'B'}${i + 1}`, door: { x: x0 + Math.floor((x1 - x0) / 2), y: corridorY } });
    }
  }
  return slots;
}

function buildApartmentBuilding(state: GameState, lot: LotDef) {
  const wallColor = '#e9d8c4';
  const slots = apartmentSlots(lot);
  const bx0 = 1;
  const bx1 = lot.w - 1;
  const by0 = 1;
  const corridorY = lot.h - 5;
  for (let l = 0; l < 2; l++) {
    const f = getFloor(state, l);
    for (let y = by0; y <= corridorY; y++) for (let x = bx0; x < bx1; x++) f.tiles[y * lot.w + x] = y === corridorY ? 'carrelage' : 'parquet';
    addRectWalls(f, bx0, by0, bx1, corridorY + 1, wallColor);
    for (const s of slots.filter((sl) => sl.l === l)) {
      addRectWalls(f, s.x0, s.y0, s.x1 + 1, s.y1 + 1, wallColor);
      f.walls[`${s.door.x},${corridorY},n`] = { kind: 'porte', color: wallColor };
      for (let y = s.y0; y <= s.y1; y++) for (let x = s.x0; x <= s.x1; x++) f.tiles[y * lot.w + x] = 'parquet';
      // petite salle d'eau dans le coin
      f.walls[`${s.x0 + 2},${s.y0},w`] = { kind: 'mur', color: wallColor };
      f.walls[`${s.x0 + 2},${s.y0 + 1},w`] = { kind: 'porte', color: wallColor };
      f.walls[`${s.x0},${s.y0 + 2},n`] = { kind: 'mur', color: wallColor };
      f.walls[`${s.x0 + 1},${s.y0 + 2},n`] = { kind: 'mur', color: wallColor };
      for (let y = s.y0; y < s.y0 + 2; y++) for (let x = s.x0; x < s.x0 + 2; x++) f.tiles[y * lot.w + x] = 'carrelage';
      // fenêtres sur le mur du fond
      f.walls[`${s.x0 + 3},${by0},n`] = { kind: 'fenetre', color: wallColor };
      if (s.x1 - s.x0 > 4) f.walls[`${s.x1 - 1},${by0},n`] = { kind: 'fenetre', color: wallColor };
    }
    // colonne de gauche : cage d'escalier ouverte sur le couloir
    for (let y = by0; y < corridorY; y++) f.walls[`${bx0 + 1},${y},w`] = { kind: 'mur', color: wallColor };
  }
  // entrée principale + escalier
  const f0 = getFloor(state, 0);
  f0.walls[`${Math.floor(lot.w / 2)},${corridorY + 1},n`] = { kind: 'porte', color: wallColor };
  addObject(state, 'escalier', bx0, corridorY - 1, 0, 0, undefined, '#9e9e9e');
  // allée et jardin commun
  for (let x = Math.floor(lot.w / 2) - 1; x <= Math.floor(lot.w / 2); x++) for (let y = corridorY + 1; y < lot.h; y++) f0.tiles[y * lot.w + x] = 'terrasse';
  addObject(state, 'arbre', 2, lot.h - 3, 0);
  addObject(state, 'arbre', lot.w - 3, lot.h - 3, 0);
  addObject(state, 'massif-fleurs', lot.w - 5, lot.h - 3, 0);
}

export function apartmentFree(state: GameState): ApartmentSlot[] {
  const lot = LOTS_BY_ID[state.lotId];
  if (!lot || lot.kind !== 'immeuble') return [];
  return apartmentSlots(lot).filter((s) => !state.households.some((h) => h.zone && h.zone.label === s.label));
}

/** fait emménager une famille dans le prochain appartement libre */
export function moveInApartment(state: GameState, fam: FamilyDraft, _i?: number): Household | null {
  const slot = apartmentFree(state)[0];
  if (!slot) return null;
  const h = makeHousehold(state, fam.name, APARTMENT_FUNDS);
  h.zone = { x0: slot.x0, y0: slot.y0, x1: slot.x1, y1: slot.y1, label: slot.label };
  const zone = h.zone;
  const l = slot.l;
  addObject(state, 'wc', slot.x0, slot.y0, l, 0, h.id);
  addObject(state, 'douche', slot.x0 + 1, slot.y0, l, 0, h.id);
  placeNear(state, 'lavabo', slot.x0 + 2, slot.y0, l, h.id, zone);
  const cx = slot.x0 + 3;
  const cy = slot.y0 + 1;
  for (const t of ['glaciere', 'jerrican', 'chaise-pliante']) placeNear(state, t, cx + 1, cy, l, h.id, { ...zone, y0: slot.y0 });
  fam.members.forEach(() => placeNear(state, 'sac-couchage', cx, cy + 1, l, h.id, zone));
  fam.members.forEach((m, i) => {
    const s = makeSim(state, m, h.id, { x: slot.door.x, y: Math.max(slot.y0, slot.y1 - (i % 2)), l });
    state.sims.push(s);
    h.simIds.push(s.id);
  });
  if (state.mail.length) {
    state.mail.push({ id: uid(state, 'm'), day: state.time.day, from: 'Gérance de la résidence', subject: 'Bienvenue dans votre appartement', body: `Famille ${h.name}, votre ${slot.label} est prêt. Le loyer est prélevé chaque jour automatiquement.`, read: false, householdId: h.id });
  }
  return h;
}

/** niveau d'un appartement (immeuble) */
export function householdLevel(state: GameState, h: Household): number {
  if (!h.zone) return 0;
  const lot = LOTS_BY_ID[state.lotId];
  if (!lot) return 0;
  const slot = apartmentSlots(lot).find((s) => s.label === h.zone!.label);
  return slot?.l ?? 0;
}

export function occupiedKeysForTest(state: GameState) {
  return [...buildOccupancy(state).block.keys()];
}

// ——— Déménagement : vendre la maison et repartir sur un autre terrain

/** valeur de revente de la maison (terrain + construction + objets) */
export function houseValue(state: GameState, hid: string) {
  const lot = LOTS_BY_ID[state.lotId];
  let build = 0;
  for (const f of state.floors) {
    for (const t of f.tiles) if (t) build += (FLOORS_BY_ID[t]?.price ?? 0) * 0.5;
    for (const w of Object.values(f.walls)) build += (WALL_PRICES[w.kind] ?? 0) * 0.5;
  }
  const objects = state.objects.filter((o) => o.householdId === hid && !CATALOG_BY_ID[o.type]?.fixed).reduce((a, o) => a + (CATALOG_BY_ID[o.type]?.price ?? 0) * 0.6, 0);
  return { lot: lot?.kind === 'maison' ? lot.price : 0, build: Math.round(build), objects: Math.round(objects), total: Math.round((lot?.kind === 'maison' ? lot.price : 0) + build + objects) };
}

/** nouvelle partie sur un autre terrain, avec la même famille (meubles vendus) */
export function relocate(state: GameState, lotId: string): GameState {
  const lot = LOTS_BY_ID[lotId];
  if (!lot || lot.kind !== 'maison') throw new Error('On ne peut déménager que dans une maison');
  if (lotId === state.lotId) throw new Error('Vous habitez déjà ici');
  if (state.households.length !== 1) throw new Error('Le déménagement se fait depuis une maison individuelle');
  const h = state.households[0];
  const value = houseValue(state, h.id).total;
  const money = h.money + value - lot.price;
  if (money < 0) throw new Error(`Il manque ${Math.round(-money).toLocaleString('fr-FR')} § pour ce terrain`);
  const ns = emptyState(lot);
  getFloor(ns, 0);
  addObject(ns, 'boite-lettres', 1, lot.h - 2, 0, 0);
  Object.assign(ns, {
    time: { ...state.time, minute: Math.max(state.time.minute, 8 * 60) },
    relationships: state.relationships,
    neighbors: state.neighbors,
    mail: state.mail,
    log: state.log,
    seq: state.seq + 1000,
    stats: state.stats,
    settings: state.settings,
    env: state.env,
    unranked: state.unranked,
  });
  const nh = { ...h, money, pets: h.pets.map((p) => ({ ...p, path: [], pos: { x: 2.5, y: lot.h - 3.5, l: 0 } })), zone: undefined };
  ns.households = [nh];
  ns.activeHousehold = nh.id;
  const cx = Math.floor(lot.w / 2) - 1;
  const cy = Math.floor(lot.h / 2) - 2;
  for (const t of CAMP_KIT) placeNear(ns, t, cx, cy, 0, nh.id);
  ns.sims = state.sims.filter((s) => !s.visitor && s.householdId === h.id).map((s, i) => ({
    ...s,
    pos: { x: cx + (i % 3) + 0.5, y: cy + 3 + Math.floor(i / 3) + 0.5, l: 0 },
    path: [], queue: [], away: undefined, react: undefined, avoid: undefined, work: undefined,
  }));
  for (let i = 2; i < ns.sims.length; i++) placeNear(ns, 'sac-couchage', cx, cy, 0, nh.id);
  ns.selectedSim = ns.sims[0]?.id;
  ns.mail.push({ id: uid(ns, 'm'), day: ns.time.day, from: 'Agence Balou-Immo', subject: `Bienvenue au ${lot.name} !`, body: `Votre ancienne maison a été vendue ${value.toLocaleString('fr-FR')} § (terrain, construction et meubles). Après l’achat du nouveau terrain (${lot.price.toLocaleString('fr-FR')} §), il vous reste ${Math.round(money).toLocaleString('fr-FR')} §. Bon emménagement !`, read: false, householdId: nh.id });
  log(ns, `🚚 La famille ${nh.name} emménage au ${lot.name} !`, 'info', false);
  return ns;
}
