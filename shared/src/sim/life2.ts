// Versions 3 et 4 : âges et anniversaires, bébés, école, souhaits et peurs, récompenses de vie,
// banque, sorties en ville, voisins simulés, saisons et météo, jardinage, événements.
import type { GameState, Sim, Household, Wish, Weather, PlacedObject } from '../types';
import { stageForAge, FIRST_NAMES, SKIN_TONES } from '../data/appearance';
import { CAREERS_BY_ID, CAREERS, PET_NAMES, SKILLS } from '../data/world';
import { CATALOG, CATALOG_BY_ID } from '../data/catalog';
import { absMinute, addMoodlet, bubble, clamp, emit, log, pick, uid, getRel, weekday } from './util';
import { makeSim, randomDraft } from './create';
import { exitPoint, objTiles } from './grid';

// ——————————————————————————————— Réglages, saisons, météo

export const SEASONS = [
  { id: 'printemps', label: 'Printemps', icon: '🌸' },
  { id: 'ete', label: 'Été', icon: '☀️' },
  { id: 'automne', label: 'Automne', icon: '🍂' },
  { id: 'hiver', label: 'Hiver', icon: '❄️' },
];
export const SEASON_DAYS = 7;
export const WEATHER_LABELS: Record<Weather, { label: string; icon: string }> = {
  soleil: { label: 'Ensoleillé', icon: '☀️' },
  nuageux: { label: 'Nuageux', icon: '⛅' },
  pluie: { label: 'Pluie', icon: '🌧️' },
  orage: { label: 'Orage', icon: '⛈️' },
  neige: { label: 'Neige', icon: '🌨️' },
  canicule: { label: 'Canicule', icon: '🥵' },
};

export function settings(state: GameState) {
  return (state.settings ??= { aging: true, yearDays: 5, roofs: false });
}

export function env(state: GameState) {
  if (!state.env) state.env = { season: Math.floor(state.time.day / SEASON_DAYS) % 4, weather: 'soleil', temp: 18 };
  return state.env;
}

function rollWeather(season: number, r = Math.random()): { w: Weather; t: number } {
  const tables: [Weather, number][][] = [
    [['soleil', 0.45], ['nuageux', 0.3], ['pluie', 0.2], ['orage', 0.05]],
    [['soleil', 0.6], ['canicule', 0.15], ['nuageux', 0.15], ['orage', 0.1]],
    [['nuageux', 0.35], ['pluie', 0.35], ['soleil', 0.2], ['orage', 0.1]],
    [['neige', 0.4], ['nuageux', 0.3], ['soleil', 0.2], ['pluie', 0.1]],
  ];
  let acc = 0;
  for (const [w, p] of tables[season]) {
    acc += p;
    if (r <= acc) return { w, t: [16, 27, 13, 1][season] + (w === 'canicule' ? 9 : w === 'neige' ? -3 : 0) + Math.round(Math.random() * 4 - 2) };
  }
  return { w: 'soleil', t: 18 };
}

export function isOutdoorTile(state: GameState, x: number, y: number, l: number) {
  if (l !== 0) return false;
  const f = state.floors.find((fl) => fl.level === 0);
  return !f?.tiles[Math.floor(y) * state.lot.w + Math.floor(x)];
}

// ——————————————————————————————— Souhaits, peurs, récompenses

export const FEARS = [
  { id: 'licencie', label: 'Être licencié(e)', icon: '📉' },
  { id: 'bagarre', label: 'Se battre', icon: '🥊' },
  { id: 'rejet', label: 'Être rejeté(e)', icon: '💔' },
  { id: 'faim', label: 'Mourir de faim', icon: '🍽️' },
  { id: 'pluie', label: 'Être trempé(e)', icon: '🌧️' },
  { id: 'pauvre', label: 'Être à découvert', icon: '💸' },
];

export const LIFE_REWARDS = [
  { id: 'bonne-humeur', label: 'Élixir de bonne humeur', icon: '🧪', cost: 600, desc: '+25 d’humeur pendant 2 jours.' },
  { id: 'talent', label: 'Talent naturel', icon: '⭐', cost: 1000, desc: '+1 niveau dans la compétence du loisir favori.' },
  { id: 'promo-express', label: 'Coup de pouce au travail', icon: '📈', cost: 1200, desc: '+40 de performance au travail.' },
  { id: 'endurant', label: 'Endurant', icon: '🔋', cost: 2500, desc: 'L’énergie baisse 20 % moins vite (permanent).' },
  { id: 'estomac', label: 'Estomac d’acier', icon: '🍖', cost: 2500, desc: 'La faim baisse 20 % moins vite (permanent).' },
  { id: 'propre', label: 'Toujours frais', icon: '🧴', cost: 2500, desc: 'L’hygiène baisse 20 % moins vite (permanent).' },
  { id: 'charmant', label: 'Aura de charme', icon: '✨', cost: 3000, desc: 'Les relations progressent 30 % plus vite (permanent).' },
];

export function perkDecay(sim: Sim, need: string) {
  const p = sim.perks ?? [];
  if (need === 'energie' && p.includes('endurant')) return 0.8;
  if (need === 'faim' && p.includes('estomac')) return 0.8;
  if (need === 'hygiene' && p.includes('propre')) return 0.8;
  return 1;
}

export function buyLifeReward(state: GameState, simId: string, rewardId: string): string | null {
  const sim = state.sims.find((s) => s.id === simId);
  const r = LIFE_REWARDS.find((x) => x.id === rewardId);
  if (!sim || !r) return 'Introuvable';
  if ((sim.happiness ?? 0) < r.cost) return 'Pas assez de points de bonheur';
  if (['endurant', 'estomac', 'propre', 'charmant'].includes(r.id) && sim.perks?.includes(r.id)) return 'Déjà obtenu';
  if (r.id === 'promo-express' && !sim.job) return 'Il faut un emploi';
  sim.happiness = (sim.happiness ?? 0) - r.cost;
  switch (r.id) {
    case 'bonne-humeur':
      addMoodlet(state, sim, 'elixir', 'Élixir de bonne humeur', 25, 2880);
      break;
    case 'talent': {
      const map: Record<string, keyof Sim['skills']> = { Peinture: 'peinture', Musique: 'musique', Écriture: 'ecriture', 'Jeux vidéo': 'informatique', Sport: 'sport', Bricolage: 'bricolage', Cuisine: 'cuisine', Jonglage: 'jonglage', Sculpture: 'sculpture' };
      const k = map[sim.tastes.hobby] ?? 'charisme';
      sim.skills[k] = Math.min(10, Math.floor(sim.skills[k]) + 1);
      break;
    }
    case 'promo-express':
      sim.job!.performance = Math.min(100, sim.job!.performance + 40);
      break;
    default:
      (sim.perks ??= []).push(r.id);
  }
  log(state, `🏆 ${sim.firstName} obtient « ${r.label} » !`, 'social');
  emit(state, { type: 'sound', id: 'levelup' });
  return null;
}

/** génère des souhaits adaptés au sim */
export function refreshWishes(state: GameState, sim: Sim) {
  if (sim.visitor || sim.stage === 'bebe') return;
  const w = (sim.wishes ??= []);
  const h = state.households.find((x) => x.id === sim.householdId);
  const pool: Omit<Wish, 'id'>[] = [];
  const hobbyAct: Record<string, [string, string, string]> = {
    Peinture: ['peindre', 'Peindre une toile', '🎨'], Musique: ['guitare', 'Jouer de la guitare', '🎸'], Écriture: ['ecrire', 'Écrire', '📓'],
    'Jeux vidéo': ['jouer-pc', 'Jouer sur le PC', '🎮'], Sport: ['sport', 'Faire du sport', '🏋️'], Bricolage: ['bricoler', 'Bricoler', '🔧'],
    Cuisine: ['cuisiner', 'Cuisiner un bon repas', '🍳'], Jonglage: ['jongler', 'Jongler', '🤹'], Sculpture: ['sculpter', 'Sculpter', '🗿'],
  };
  const ha = hobbyAct[sim.tastes.hobby];
  if (ha) pool.push({ kind: 'action', target: ha[0], label: ha[1], icon: ha[2], points: 150 });
  pool.push({ kind: 'action', target: 'danser', label: 'Danser', icon: '💃', points: 80 });
  pool.push({ kind: 'eatfav', label: `Manger : ${sim.tastes.food}`, icon: '😋', points: 120 });
  pool.push({ kind: 'friend', label: 'Se faire un nouvel ami', icon: '🤝', points: 250 });
  pool.push({ kind: 'guest', label: 'Recevoir un invité', icon: '🚪', points: 150 });
  pool.push({ kind: 'outing', label: 'Sortir en ville', icon: '🏙️', points: 180 });
  const best = SKILLS.map((s) => s.id).sort((a, b) => sim.skills[b] - sim.skills[a])[0];
  if (sim.skills[best] < 10) pool.push({ kind: 'skill', target: best, amount: Math.floor(sim.skills[best]) + 1, label: `Niveau ${Math.floor(sim.skills[best]) + 1} en ${SKILLS.find((s) => s.id === best)?.label}`, icon: '⭐', points: 300 });
  if (sim.stage === 'adulte' || sim.stage === 'senior') {
    if (sim.job) pool.push({ kind: 'promo', label: 'Être promu(e)', icon: '📈', points: 500 });
    else if (sim.stage === 'adulte') pool.push({ kind: 'job', label: 'Trouver un emploi', icon: '💼', points: 250 });
    if (h) pool.push({ kind: 'money', amount: Math.ceil((h.money + 1500) / 500) * 500, label: `Avoir ${Math.ceil((h.money + 1500) / 500) * 500} §`, icon: '💰', points: 300 });
    const cats = ['salon', 'chambre', 'cuisine', 'deco', 'jardin'];
    const c = pick(cats);
    pool.push({ kind: 'buy', target: c, label: `Acheter un objet (${c})`, icon: '🛋️', points: 120 });
    const partner = Object.entries(state.relationships).find(([k, r]) => k.includes(sim.id) && r.together);
    if (partner) pool.push({ kind: 'action', target: 'embrasser', label: 'Embrasser son amour', icon: '💋', points: 150 });
  }
  if (sim.school) pool.push({ kind: 'action', target: 'devoirs', label: 'Faire ses devoirs', icon: '📝', points: 150 });
  if (state.objects.some((o) => o.type === 'potager' && o.householdId === sim.householdId)) pool.push({ kind: 'action', target: 'recolter', label: 'Récolter le potager', icon: '🧺', points: 200 });
  if (sim.traits?.includes('ambitieux') && sim.job) pool.push({ kind: 'promo', label: 'Être promu(e)', icon: '📈', points: 700 });
  for (let i = 0; i < 6 && w.length < 3; i++) {
    const c = pick(pool);
    if (!c || w.some((x) => x.kind === c.kind && x.target === c.target)) continue;
    w.push({ ...c, id: uid(state, 'w') });
  }
}

/** événement de vie : réalise souhaits et peurs */
export function lifeEvent(state: GameState, sim: Sim, ev: { kind: string; target?: string; amount?: number }) {
  if (sim.visitor) return;
  const w = sim.wishes ?? [];
  const h = state.households.find((x) => x.id === sim.householdId);
  for (const wish of [...w]) {
    let ok = false;
    if (wish.kind === ev.kind) {
      if (wish.kind === 'skill') ok = ev.target === wish.target && (ev.amount ?? 0) >= (wish.amount ?? 0);
      else if (wish.target) ok = wish.target === ev.target;
      else ok = true;
    }
    if (wish.kind === 'money' && h && h.money >= (wish.amount ?? Infinity)) ok = true;
    if (!ok) continue;
    sim.wishes = (sim.wishes ?? []).filter((x) => x.id !== wish.id);
    sim.happiness = (sim.happiness ?? 0) + wish.points;
    addMoodlet(state, sim, 'souhait-' + wish.kind, 'Souhait réalisé !', 10, 360);
    bubble(state, sim, '🌟', 30);
    log(state, `🌟 ${sim.firstName} réalise un souhait : ${wish.label} (+${wish.points} pts)`, 'social');
    emit(state, { type: 'sound', id: 'levelup' });
  }
  if (sim.fears?.includes(ev.kind)) {
    addMoodlet(state, sim, 'peur-' + ev.kind, 'Sa grande peur s’est réalisée…', -18, 720);
    bubble(state, sim, '😱', 30);
  }
}

// ——————————————————————————————— Bébés et école

export function babyCare(state: GameState, actor: Sim, baby: Sim, actionId: string) {
  if (actionId === 'nourrir-bebe') baby.needs.faim = 100;
  if (actionId === 'changer-bebe') baby.needs.hygiene = 100;
  if (actionId === 'bercer') {
    baby.needs.social = 100;
    baby.needs.distraction = Math.min(100, baby.needs.distraction + 40);
    if (state.time.minute >= 20 * 60 || state.time.minute < 7 * 60) baby.react = { anim: 'sleep', until: absMinute(state) + 240 };
  }
  addMoodlet(state, actor, 'parent', 'S’occupe de son bébé', 6, 240);
}

export function updateBaby(state: GameState, baby: Sim, m: number) {
  const now = absMinute(state);
  baby.path = [];
  baby.queue = [];
  if (baby.needs.energie < 35 && !baby.react) baby.react = { anim: 'sleep', until: now + 150 };
  if (baby.react?.anim === 'sleep') baby.needs.energie = Math.min(100, baby.needs.energie + 0.35 * m);
  const low = Math.min(baby.needs.faim, baby.needs.hygiene, baby.needs.social);
  if (low < 30 && Math.random() < m / 40) {
    bubble(state, baby, baby.needs.faim < 30 ? '🍼' : baby.needs.hygiene < 30 ? '🧷' : '😭', 20);
    emit(state, { type: 'sound', id: 'sad', simId: baby.id });
  }
}

function childName(gender: 'femme' | 'homme' | 'autre') {
  return pick(FIRST_NAMES[gender]);
}

/** naissance d'un bébé dans un foyer */
export function bornBaby(state: GameState, h: Household, parents: Sim[]): Sim | null {
  if (state.sims.filter((s) => s.householdId === h.id).length >= 8) return null;
  const gender = Math.random() < 0.5 ? 'femme' : 'homme';
  const d = randomDraft(parents[0]?.lastName ?? h.name, Math.random, { gender, age: 0 });
  const p = parents.length ? parents : [];
  if (p.length) {
    d.appearance.skin = pick(p).appearance.skin;
    d.appearance.hairColor = pick(p).appearance.hairColor;
    d.appearance.eyeColor = pick(p).appearance.eyeColor;
  } else d.appearance.skin = pick(SKIN_TONES);
  d.firstName = childName(gender);
  d.appearance.hairStyle = 'court';
  d.appearance.top = 'tshirt';
  d.appearance.accessory = 'aucun';
  const crib = state.objects.find((o) => o.type === 'berceau' && o.householdId === h.id && !state.sims.some((s) => s.stage === 'bebe' && Math.floor(s.pos.x) === o.x && Math.floor(s.pos.y) === o.y));
  const near = p[0]?.pos ?? exitPoint(state);
  const pos = crib ? { x: crib.x, y: crib.y, l: crib.l } : { x: Math.floor(near.x), y: Math.floor(near.y), l: near.l };
  const baby = makeSim(state, d, h.id, pos);
  if (p.length) baby.parents = p.map((x) => x.id);
  baby.needs = { faim: 80, soif: 100, energie: 80, hygiene: 90, distraction: 80, social: 70 };
  state.sims.push(baby);
  h.simIds.push(baby.id);
  for (const par of p) {
    const r = getRel(state, par.id, baby.id);
    r.amitie = 60;
    r.statut = 'amis';
    addMoodlet(state, par, 'naissance', 'Un bébé est né !', 25, 2880);
  }
  log(state, `👶 Bienvenue à ${baby.firstName} ${baby.lastName} !`, 'social');
  emit(state, { type: 'sound', id: 'fanfare' });
  return baby;
}

export function adoptChild(state: GameState, hid: string, age: number): string | null {
  const h = state.households.find((x) => x.id === hid);
  if (!h) return 'Foyer inconnu';
  const cost = 1000;
  if (h.money < cost) return 'Pas assez d’argent (1 000 §)';
  if (state.sims.filter((s) => s.householdId === h.id).length >= 8) return 'Le foyer est complet (8 personnes)';
  h.money -= cost;
  const parents = state.sims.filter((s) => s.householdId === h.id && (s.stage === 'adulte' || s.stage === 'senior'));
  const baby = bornBaby(state, h, []);
  if (!baby) return 'Impossible';
  baby.age = age;
  baby.stage = stageForAge(age);
  baby.parents = parents.map((x) => x.id);
  baby.adopted = true;
  if (baby.stage !== 'bebe') baby.school = { grade: 50, homework: false };
  for (const p of parents) {
    const r = getRel(state, p.id, baby.id);
    r.amitie = 40;
    r.statut = 'amis';
  }
  log(state, `🏠 ${baby.firstName} rejoint la famille ${h.name} par adoption !`, 'social');
  return null;
}

// ——————————————————————————————— Banque

export function loanLimit(h: Household) {
  return Math.round(2000 + h.earnedTotal * 0.5);
}

export function takeLoan(state: GameState, hid: string, amount: number): string | null {
  const h = state.households.find((x) => x.id === hid);
  if (!h) return 'Foyer inconnu';
  if (h.loan && h.loan.remaining > 0) return 'Un prêt est déjà en cours';
  if (amount < 500 || amount > loanLimit(h)) return `Montant entre 500 et ${loanLimit(h)} §`;
  const total = Math.round(amount * 1.1);
  h.loan = { remaining: total, daily: Math.ceil(total / 30) };
  h.money += amount;
  log(state, `🏦 Prêt accordé : +${amount} § (remboursement ${h.loan.daily} §/jour)`, 'argent');
  return null;
}

export function repayLoan(state: GameState, hid: string): string | null {
  const h = state.households.find((x) => x.id === hid);
  if (!h?.loan) return 'Aucun prêt';
  if (h.money < h.loan.remaining) return 'Pas assez d’argent pour tout rembourser';
  h.money -= h.loan.remaining;
  h.loan = undefined;
  log(state, '🏦 Prêt entièrement remboursé !', 'argent');
  return null;
}

// ——————————————————————————————— Sorties en ville (lieux publics)

export interface Place { id: string; label: string; icon: string; cost: number; hours: number; open: [number, number]; desc: string; outdoor: boolean; minStage?: string[] }
export const PLACES: Place[] = [
  { id: 'parc', label: 'Parc de Balouville', icon: '🌳', cost: 0, hours: 2, open: [7, 22], outdoor: true, desc: 'Promenade, pique-nique, rencontres.' },
  { id: 'cafe', label: 'Café du Port', icon: '☕', cost: 15, hours: 2, open: [7, 23], outdoor: false, desc: 'Un bon repas et des discussions.' },
  { id: 'gym', label: 'Salle de sport', icon: '🏋️', cost: 20, hours: 2, open: [6, 23], outdoor: false, desc: 'Le sport progresse vite.' },
  { id: 'cinema', label: 'Cinéma Le Balou', icon: '🎬', cost: 25, hours: 3, open: [13, 24], outdoor: false, desc: 'Le film du moment.' },
  { id: 'musee', label: 'Musée des Arts', icon: '🖼️', cost: 12, hours: 2, open: [9, 19], outdoor: false, desc: 'Inspiration pour les artistes.' },
  { id: 'bibliotheque', label: 'Médiathèque', icon: '📚', cost: 0, hours: 2, open: [9, 19], outdoor: false, desc: 'Lecture et écriture au calme.' },
  { id: 'plage', label: 'Plage du Port', icon: '🏖️', cost: 0, hours: 3, open: [8, 21], outdoor: true, desc: 'Baignade et soleil (en été surtout !).' },
  { id: 'club', label: 'Club La Nuit Balou', icon: '🪩', cost: 30, hours: 3, open: [20, 28], outdoor: false, desc: 'Danser jusqu’au bout de la nuit.', minStage: ['adulte', 'senior'] },
];

export function canGoOut(state: GameState, sim: Sim, placeId: string): string | null {
  const p = PLACES.find((x) => x.id === placeId);
  if (!p) return 'Lieu inconnu';
  if (sim.stage === 'bebe') return 'Trop petit';
  if (p.minStage && !p.minStage.includes(sim.stage)) return 'Réservé aux adultes';
  const hr = state.time.minute / 60;
  const open = (hr >= p.open[0] && hr < p.open[1]) || (p.open[1] > 24 && hr < p.open[1] - 24);
  if (!open) return `Fermé (ouvert de ${p.open[0]}h à ${p.open[1] % 24}h)`;
  const h = state.households.find((x) => x.id === sim.householdId);
  if (h && h.money < p.cost) return 'Pas assez d’argent';
  if (p.id === 'plage' && env(state).season === 3) return 'Plage fermée en hiver';
  return null;
}

export function goOut(state: GameState, simId: string, placeId: string): string | null {
  const sim = state.sims.find((s) => s.id === simId);
  if (!sim || sim.away) return 'Indisponible';
  const err = canGoOut(state, sim, placeId);
  if (err) return err;
  const p = PLACES.find((x) => x.id === placeId)!;
  const h = state.households.find((x) => x.id === sim.householdId);
  if (h) h.money -= p.cost;
  sim.queue = [];
  sim.path = [];
  const ex = exitPoint(state);
  sim.pos = { x: ex.x + 0.5, y: ex.y + 0.5, l: 0 };
  sim.away = { reason: 'sortie', until: absMinute(state) + p.hours * 60, place: placeId };
  log(state, `${p.icon} ${sim.firstName} part : ${p.label}`, 'info');
  return null;
}

/** retour de sortie : effets du lieu, rencontres */
export function returnFromOuting(state: GameState, sim: Sim, placeId?: string) {
  const p = PLACES.find((x) => x.id === placeId);
  if (!p) return;
  const n = sim.needs;
  const e = env(state);
  const badWeather = p.outdoor && (e.weather === 'pluie' || e.weather === 'orage' || e.weather === 'neige');
  const k = badWeather ? 0.5 : 1;
  const sk = (s: keyof Sim['skills'], v: number) => (sim.skills[s] = Math.min(10, sim.skills[s] + v));
  n.faim -= 20;
  n.energie -= 15;
  switch (p.id) {
    case 'parc': n.distraction += 40 * k; n.social += 25 * k; sk('sport', 0.3); break;
    case 'cafe': n.faim += 60; n.soif += 70; n.social += 40; break;
    case 'gym': sk('sport', 0.9); n.hygiene -= 30; n.energie -= 15; n.distraction += 15; break;
    case 'cinema': n.distraction += 70; n.social += 15; break;
    case 'musee': n.distraction += 35; sk('peinture', 0.35); sk('sculpture', 0.25); break;
    case 'bibliotheque': n.distraction += 25; sk('ecriture', 0.6); break;
    case 'plage': n.distraction += (e.season === 1 ? 70 : 35) * k; n.hygiene -= 10; sk('sport', 0.2); break;
    case 'club': n.distraction += 60; n.social += 50; n.energie -= 25; sk('charisme', 0.4); break;
  }
  for (const key of Object.keys(n) as (keyof typeof n)[]) n[key] = clamp(n[key], 0, 100);
  addMoodlet(state, sim, 'sortie', `Belle sortie : ${p.label}`, badWeather ? 2 : 8, 360);
  // rencontre d'un voisin
  if (state.neighbors.length && Math.random() < (p.id === 'cafe' || p.id === 'club' || p.id === 'parc' ? 0.7 : 0.35)) {
    const nb = pick(state.neighbors);
    const r = getRel(state, sim.id, nb.id);
    r.amitie = clamp(r.amitie + 15, -100, 100);
    if (r.statut === 'inconnus') r.statut = 'connaissances';
    log(state, `🤝 ${sim.firstName} a rencontré ${nb.firstName} ${nb.lastName} (${p.label})`, 'social');
  }
  lifeEvent(state, sim, { kind: 'outing' });
}

// ——————————————————————————————— Jardinage

export const CROPS = [
  { id: 'fraises', label: 'Fraises', icon: '🍓', season: 0, value: 40 },
  { id: 'tomates', label: 'Tomates', icon: '🍅', season: 1, value: 45 },
  { id: 'citrouilles', label: 'Citrouilles', icon: '🎃', season: 2, value: 60 },
  { id: 'salades', label: 'Salades', icon: '🥬', season: -1, value: 30 },
];

export function gardenState(o: PlacedObject) {
  const d = (o.data ??= {});
  return { crop: (d.crop as string) || '', growth: (d.growth as number) ?? 0, water: (d.water as number) ?? 0, weeds: (d.weeds as number) ?? 0 };
}

/** l'action est-elle possible sur cet objet (potager…) */
export function objActionOk(state: GameState, o: PlacedObject, action: string): string | null {
  if (o.type === 'potager') {
    const g = gardenState(o);
    const winter = env(state).season === 3;
    if (action === 'planter') return g.crop ? 'Déjà planté' : winter ? 'Rien ne pousse en hiver' : null;
    if (action === 'recolter') return !g.crop ? 'Rien à récolter' : g.growth < 100 ? `Pas encore mûr (${Math.round(g.growth)} %)` : null;
    if (action === 'arroser') return !g.crop ? 'Plantez d’abord' : g.water > 85 ? 'Déjà bien arrosé' : null;
    if (action === 'desherber') return !g.crop ? 'Plantez d’abord' : g.weeds < 15 ? 'Pas de mauvaises herbes' : null;
  }
  return null;
}

export function gardenAction(state: GameState, sim: Sim, o: PlacedObject, action: string) {
  const d = (o.data ??= {});
  const e = env(state);
  if (action === 'planter') {
    const crop = CROPS.find((c) => c.season === e.season) ?? CROPS[3];
    d.crop = crop.id;
    d.growth = 0;
    d.water = 70;
    d.weeds = 0;
    log(state, `🌱 ${sim.firstName} plante des ${crop.label.toLowerCase()}.`, 'info', false);
  }
  if (action === 'arroser') d.water = 100;
  if (action === 'desherber') d.weeds = 0;
  if (action === 'recolter') {
    const crop = CROPS.find((c) => c.id === d.crop) ?? CROPS[3];
    const h = state.households.find((x) => x.id === sim.householdId);
    const skill = sim.skills.jardinage ?? 0;
    const portions = 3 + Math.floor(skill / 2);
    const money = Math.round(crop.value * (1 + skill * 0.15));
    if (h) {
      h.pantry.legumes = (h.pantry.legumes ?? 0) + portions;
      h.money += money;
      h.earnedTotal += money;
    }
    d.crop = '';
    d.growth = 0;
    log(state, `🧺 ${sim.firstName} récolte ${crop.icon} ${crop.label.toLowerCase()} : +${portions} portions, ${money} § vendus au marché`, 'argent');
    emit(state, { type: 'sound', id: 'coin' });
    lifeEvent(state, sim, { kind: 'action', target: 'recolter' });
  }
}

function growGardens(state: GameState) {
  const e = env(state);
  for (const o of state.objects) {
    if (o.type !== 'potager') continue;
    const d = (o.data ??= {});
    if (!d.crop) continue;
    if (e.weather === 'pluie' || e.weather === 'orage') d.water = 100;
    const water = (d.water as number) ?? 0;
    const weeds = (d.weeds as number) ?? 0;
    const compost = state.objects.some((c) => c.type === 'composteur' && Math.abs(c.x - o.x) + Math.abs(c.y - o.y) <= 4);
    const gardener = state.sims.filter((s) => s.householdId === o.householdId).reduce((a, s) => Math.max(a, s.skills.jardinage ?? 0), 0);
    let g = e.season === 3 ? 0 : 28 * (1 + gardener * 0.06) * (compost ? 1.2 : 1);
    if (water < 25) g *= 0.2;
    if (weeds > 60) g *= 0.5;
    d.growth = Math.min(100, ((d.growth as number) ?? 0) + g);
    d.water = Math.max(0, water - 45);
    d.weeds = Math.min(100, weeds + 18);
  }
}

// ——————————————————————————————— Voisins simulés et gazette

function neighborNews(state: GameState): string[] {
  const news: string[] = [];
  if (!state.neighbors.length) return news;
  for (let i = 0; i < 2; i++) {
    const n = pick(state.neighbors);
    const life = (n.life ??= {});
    const r = Math.random();
    if (r < 0.2 && n.stage !== 'enfant' && n.stage !== 'bebe') {
      const c = pick(CAREERS);
      life.job = c.id;
      news.push(`${n.firstName} ${n.lastName} décroche un poste : ${c.levels[Math.floor(Math.random() * 3)].title} (${c.name}).`);
    } else if (r < 0.35) {
      const other = pick(state.neighbors.filter((x) => x.id !== n.id && !x.life?.partner && x.stage === n.stage));
      if (other && !life.partner && (n.stage === 'adulte' || n.stage === 'senior')) {
        life.partner = other.id;
        (other.life ??= {}).partner = n.id;
        news.push(`💞 ${n.firstName} et ${other.firstName} filent le parfait amour.`);
      }
    } else if (r < 0.5) {
      life.pets = (life.pets ?? 0) + 1;
      news.push(`🐾 ${n.firstName} a adopté ${pick(['un chien', 'un chat', 'un lapin'])} nommé ${pick(PET_NAMES)}.`);
    } else if (r < 0.62) {
      life.garden = (life.garden ?? 0) + 1;
      news.push(`🥕 Le potager de ${n.firstName} (${n.address}) fait des envieux.`);
    } else if (r < 0.72 && state.neighbors.length < 14) {
      const d = randomDraft();
      const nb = { id: uid(state, 'n'), firstName: d.firstName, lastName: d.lastName, gender: d.gender, age: d.age, stage: stageForAge(d.age), appearance: d.appearance, tastes: d.tastes, kindness: Math.floor(Math.random() * 120 - 40), address: `${2 + Math.floor(Math.random() * 30)}, rue des Lilas` };
      state.neighbors.push(nb);
      news.push(`🚚 ${nb.firstName} ${nb.lastName} emménage au ${nb.address}. Souhaitons-lui la bienvenue !`);
    } else {
      news.push(`🎂 ${n.firstName} ${n.lastName} a fêté ses ${n.age} ans.`);
    }
  }
  return news;
}

// ——————————————————————————————— Journée : âges, météo, banque, événements

export function newDayV34(state: GameState, sendMail: (hid: string, from: string, subject: string, body: string) => void) {
  const set = settings(state);
  const e = env(state);
  const day = state.time.day;
  const season = Math.floor(day / SEASON_DAYS) % 4;
  if (season !== e.season) {
    e.season = season;
    log(state, `${SEASONS[season].icon} C’est ${season === 1 ? 'l’' : 'le '}${SEASONS[season].label.toLowerCase()} à Balouville !`, 'info');
  }
  const wx = rollWeather(season);
  e.weather = wx.w;
  e.temp = wx.t;
  growGardens(state);

  // âges et anniversaires
  if (set.aging) {
    for (const sim of [...state.sims]) {
      if (sim.visitor) continue;
      sim.ageDays = (sim.ageDays ?? 0) + 1;
      if (sim.ageDays < set.yearDays) continue;
      sim.ageDays = 0;
      const before = sim.stage;
      sim.age += 1;
      sim.stage = stageForAge(sim.age);
      addMoodlet(state, sim, 'anniv', 'Joyeux anniversaire !', 12, 1440);
      bubble(state, sim, '🎂', 60);
      emit(state, { type: 'sound', id: 'fanfare' });
      log(state, `🎂 ${sim.firstName} fête ses ${sim.age} ans !`, 'social');
      if (before !== sim.stage) growUp(state, sim, before, sendMail);
    }
    if (day % set.yearDays === 0) for (const n of state.neighbors) {
      n.age += 1;
      n.stage = stageForAge(n.age);
    }
  }

  for (const h of state.households) {
    // pensions de retraite
    const pens = state.sims.filter((s) => s.householdId === h.id && s.pension).reduce((a, s) => a + (s.pension ?? 0), 0);
    if (pens) h.money += pens;
    // prêt
    if (h.loan) {
      const pay = Math.min(h.loan.daily, h.loan.remaining);
      h.money -= pay;
      h.loan.remaining -= pay;
      if (h.loan.remaining <= 0) {
        h.loan = undefined;
        sendMail(h.id, 'Banque de Balouville', 'Prêt remboursé', 'Bravo, votre prêt est entièrement remboursé !');
      }
    }
    // découvert et huissier
    if (h.money < 0) {
      h.debtDays = (h.debtDays ?? 0) + 1;
      for (const s of state.sims.filter((x) => x.householdId === h.id)) lifeEvent(state, s, { kind: 'pauvre' });
      if (h.debtDays >= 3) {
        const target = state.objects.filter((o) => o.householdId === h.id && !CATALOG_BY_ID[o.type]?.fixed && (CATALOG_BY_ID[o.type]?.price ?? 0) > 0).sort((a, b) => (CATALOG_BY_ID[b.type]?.price ?? 0) - (CATALOG_BY_ID[a.type]?.price ?? 0))[0];
        if (target) {
          const val = Math.floor((CATALOG_BY_ID[target.type]?.price ?? 0) * 0.5);
          state.objects = state.objects.filter((o) => o.id !== target.id);
          h.money += val;
          sendMail(h.id, 'Huissier de Balouville', 'Saisie', `Votre compte est à découvert depuis 3 jours. Nous avons saisi : ${CATALOG_BY_ID[target.type]?.name} (${val} §). Pensez à la banque pour un prêt.`);
          log(state, `⚖️ L’huissier saisit ${CATALOG_BY_ID[target.type]?.name}`, 'alerte');
        }
        h.debtDays = 0;
      }
    } else h.debtDays = 0;
  }

  // événements de quartier
  const dy = day % (SEASON_DAYS * 4);
  if (dy === 27) for (const h of state.households) {
    h.money += 300;
    sendMail(h.id, 'Mairie de Balouville', '🎉 Anniversaire de Balouville', 'Toute la ville fait la fête ! La mairie offre 300 § à chaque foyer.');
  }
  if (season === 3 && day % SEASON_DAYS === 4) for (const h of state.households) {
    h.money += 200;
    for (const s of state.sims.filter((x) => x.householdId === h.id)) addMoodlet(state, s, 'fetes', 'Fêtes de fin d’année', 10, 1440);
    sendMail(h.id, 'Le Père Balou', '🎄 Joyeuses fêtes !', 'Des cadeaux vous attendent : 200 § et une bonne humeur générale.');
  }
  // gazette
  const news = neighborNews(state);
  const w = WEATHER_LABELS[e.weather];
  const fete = weekday(day) === 5 && (Math.floor(day / 7) % 2 === 0);
  for (const h of state.households.slice(0, 1)) {
    sendMail(h.id, 'La Gazette de Balouville', `Gazette du jour ${day + 1} — ${w.icon} ${w.label}, ${e.temp} °C`,
      `${SEASONS[season].icon} ${SEASONS[season].label}. Météo : ${w.label}, ${e.temp} °C.${e.weather === 'canicule' ? '\nPensez à bien vous hydrater !' : ''}\n\n${news.map((n) => '• ' + n).join('\n')}${fete ? '\n\n🎪 Ce samedi à 15 h : fête de quartier ! Les voisins passeront vous voir.' : ''}`);
  }
}

function growUp(state: GameState, sim: Sim, before: string, sendMail: (hid: string, from: string, subject: string, body: string) => void) {
  const labels: Record<string, string> = { enfant: 'un(e) enfant', ado: 'un(e) ado', adulte: 'un(e) adulte', senior: 'un(e) senior' };
  log(state, `✨ ${sim.firstName} devient ${labels[sim.stage] ?? sim.stage} !`, 'social');
  if (sim.stage === 'enfant' || sim.stage === 'ado') sim.school ??= { grade: 50, homework: false };
  if (sim.stage === 'adulte') {
    const g = sim.school?.grade ?? 50;
    if (g >= 80) {
      const h = state.households.find((x) => x.id === sim.householdId);
      if (h) h.money += 500;
      sendMail(sim.householdId, 'Université de Balouville', `Bourse d’excellence pour ${sim.firstName}`, `Avec une moyenne de ${Math.round(g / 5)}/20, ${sim.firstName} reçoit une bourse de 500 §. Bravo !`);
    }
    sim.school = undefined;
  }
  if (sim.stage === 'senior' && sim.job) {
    const c = CAREERS_BY_ID[sim.job.careerId];
    sim.pension = Math.round(c.levels[sim.job.level].salary * 0.4);
    sendMail(sim.householdId, c.name, `Bonne retraite, ${sim.firstName} !`, `Après tant d’années, place au repos. Pension : ${sim.pension} § par jour.`);
    sim.job = undefined;
  }
  void before;
}

/** fin de journée d'école : notes */
export function schoolDay(state: GameState, sim: Sim, sendMail: (hid: string, from: string, subject: string, body: string) => void) {
  const s = (sim.school ??= { grade: 50, homework: false });
  s.grade = clamp(s.grade + (s.homework ? 5 : -4), 0, 100);
  s.homework = false;
  if (weekday(state.time.day) === 4) {
    const note = Math.round(s.grade / 5);
    sendMail(sim.householdId, 'École de Balouville', `Bulletin de ${sim.firstName} : ${note}/20`, note >= 16 ? 'Excellent travail, félicitations !' : note >= 10 ? 'Résultats corrects, continuez les devoirs.' : 'Des efforts sont nécessaires : faites les devoirs chaque soir.');
    addMoodlet(state, sim, 'bulletin', note >= 14 ? 'Bon bulletin !' : note < 10 ? 'Mauvaises notes' : 'Bulletin moyen', note >= 14 ? 8 : note < 10 ? -8 : 0, 1440);
  }
}

/** heure par heure : météo sur les sims dehors, fête de quartier */
export function hourV34(state: GameState, hour: number, invite: (id: string) => string | null) {
  const e = env(state);
  for (const sim of state.sims) {
    if (sim.away || sim.visitor) continue;
    const out = isOutdoorTile(state, sim.pos.x, sim.pos.y, sim.pos.l);
    if (!out) continue;
    if (e.weather === 'pluie' || e.weather === 'orage') {
      addMoodlet(state, sim, 'trempe', 'Trempé(e) par la pluie', -8, 120);
      sim.needs.hygiene = Math.max(0, sim.needs.hygiene - 3);
      lifeEvent(state, sim, { kind: 'pluie' });
    } else if (e.weather === 'neige' && (sim.stage === 'enfant' || sim.stage === 'ado')) addMoodlet(state, sim, 'neige', 'Joue dans la neige !', 8, 120);
    else if (e.weather === 'soleil' && hour >= 9 && hour <= 18) addMoodlet(state, sim, 'soleil', 'Profite du soleil', 4, 120);
    else if (e.weather === 'canicule') sim.needs.soif = Math.max(0, sim.needs.soif - 4);
  }
  // fête de quartier un samedi sur deux à 15 h
  if (hour === 15 && weekday(state.time.day) === 5 && Math.floor(state.time.day / 7) % 2 === 0) {
    const ns = [...state.neighbors].filter((n) => n.stage !== 'bebe').sort(() => Math.random() - 0.5).slice(0, 3);
    let n = 0;
    for (const nb of ns) if (!invite(nb.id)) n++;
    if (n) log(state, `🎪 Fête de quartier : ${n} voisin(s) passent faire la fête !`, 'social');
  }
}

export function weatherDecay(state: GameState, need: string) {
  const w = state.env?.weather;
  if (w === 'canicule' && need === 'soif') return 1.4;
  if (w === 'neige' && need === 'energie') return 1.1;
  return 1;
}

export function rewardFor(careerId: string) {
  return CATALOG.find((o) => o.reward === careerId);
}

export function objUnderSim(state: GameState, sim: Sim) {
  return state.objects.find((o) => o.l === sim.pos.l && objTiles(o).some((t) => t.x === Math.floor(sim.pos.x) && t.y === Math.floor(sim.pos.y)));
}

// ——————————————————————————————— Mode Activité : gérer la journée de travail

export interface WorkOption { label: string; icon: string; perf: number; money?: number; mood?: number; energie?: number; skill?: number; check?: 'carriere' | 'charisme' | 'bricolage' }
export interface WorkEventDef { id: string; title: string; text: string; options: WorkOption[] }

export const WORK_EVENTS: WorkEventDef[] = [
  { id: 'reunion', title: 'Réunion surprise', text: 'Le chef réunit l’équipe sans prévenir. Que fait {nom} ?', options: [
    { label: 'Prendre la parole', icon: '🎤', perf: 7, mood: 3, check: 'charisme' },
    { label: 'Prendre des notes', icon: '📝', perf: 2 },
    { label: 'Somnoler discrètement', icon: '😴', perf: -4, energie: 8 },
  ] },
  { id: 'collegue', title: 'Un collègue débordé', text: 'Un collègue croule sous le travail et demande de l’aide.', options: [
    { label: 'L’aider', icon: '🤝', perf: 3, mood: 5, energie: -8 },
    { label: 'Faire semblant de ne pas voir', icon: '🙈', perf: 0, mood: -2 },
  ] },
  { id: 'urgent', title: 'Dossier urgent', text: 'Un dossier doit partir ce soir. Heures supplémentaires ?', options: [
    { label: 'Faire des heures sup', icon: '⏰', perf: 4, money: 60, energie: -12 },
    { label: 'Déléguer habilement', icon: '🧠', perf: 4, check: 'charisme' },
    { label: 'Refuser poliment', icon: '🙅', perf: -3, mood: 2 },
  ] },
  { id: 'idee', title: 'Une idée géniale', text: '{nom} a une idée qui pourrait tout changer…', options: [
    { label: 'La présenter au chef', icon: '💡', perf: 9, money: 80, check: 'carriere' },
    { label: 'La garder pour plus tard', icon: '🤫', perf: 1 },
  ] },
  { id: 'client', title: 'Un client mécontent', text: 'Un client furieux exige des explications.', options: [
    { label: 'Le calmer avec le sourire', icon: '😊', perf: 6, check: 'charisme' },
    { label: 'Appeler le responsable', icon: '📞', perf: -1 },
    { label: 'S’énerver aussi', icon: '😤', perf: -6, mood: -4 },
  ] },
  { id: 'cafe', title: 'Pause café', text: 'Les collègues discutent autour de la machine à café.', options: [
    { label: 'Papoter un moment', icon: '☕', perf: -1, mood: 4, energie: 5 },
    { label: 'Retourner travailler', icon: '💪', perf: 2 },
  ] },
  { id: 'formation', title: 'Formation interne', text: 'Une formation est proposée cet après-midi.', options: [
    { label: 'S’inscrire', icon: '🎓', perf: 1, skill: 0.4 },
    { label: 'Décliner', icon: '🚶', perf: 0 },
  ] },
  { id: 'panne', title: 'Panne de matériel', text: 'L’outil principal de {nom} tombe en panne.', options: [
    { label: 'Réparer soi-même', icon: '🔧', perf: 5, check: 'bricolage' },
    { label: 'Attendre le technicien', icon: '⌛', perf: -2, energie: 4 },
  ] },
  { id: 'chef', title: 'Le chef observe', text: 'Le chef passe dans les couloirs et regarde {nom} travailler.', options: [
    { label: 'Redoubler d’efforts', icon: '🔥', perf: 5, energie: -10 },
    { label: 'Rester naturel', icon: '😌', perf: 2 },
  ] },
  { id: 'prime', title: 'Prime d’équipe', text: 'L’équipe reçoit une petite prime à se partager.', options: [
    { label: 'Proposer un repas d’équipe', icon: '🍕', perf: 3, mood: 6 },
    { label: 'Garder sa part', icon: '💶', perf: 0, money: 50 },
  ] },
];

export function gameMode(state: GameState): 'libre' | 'activite' {
  return (settings(state) as { mode?: 'libre' | 'activite' }).mode ?? 'libre';
}

/** pendant le travail (mode Activité) : une décision toutes les 2 heures environ */
export function workTick(state: GameState, sim: Sim) {
  if (gameMode(state) !== 'activite' || sim.away?.reason !== 'travail' || !sim.job) return;
  const now = absMinute(state);
  const w = (sim.work ??= { perf: 0, money: 0, mood: 0, next: now + 60 });
  if (w.event || now < w.next || sim.away.until - now < 45) return;
  const def = pick(WORK_EVENTS.filter((e) => e.id !== w.lastId));
  w.event = def.id;
  w.lastId = def.id;
  w.expires = now + 90;
  log(state, `💼 ${sim.firstName} : ${def.title} — une décision vous attend !`, 'travail');
  emit(state, { type: 'sound', id: 'phone' });
}

/** décision du joueur ; renvoie le texte du résultat */
export function resolveWorkEvent(state: GameState, simId: string, idx: number): string {
  const sim = state.sims.find((s) => s.id === simId);
  const w = sim?.work;
  if (!sim || !w?.event || !sim.job) return 'Plus rien à décider.';
  const def = WORK_EVENTS.find((e) => e.id === w.event);
  const o = def?.options[idx];
  if (!def || !o) return 'Choix invalide.';
  const c = CAREERS_BY_ID[sim.job.careerId];
  let ok = true;
  if (o.check) {
    const lvl = o.check === 'carriere' ? sim.skills[c.skill] : sim.skills[o.check];
    ok = Math.random() < 0.35 + lvl * 0.07;
  }
  const k = ok ? 1 : -0.6;
  w.perf += o.perf * k;
  w.money += ok ? o.money ?? 0 : 0;
  w.mood += (o.mood ?? 0) * (ok ? 1 : 0) + (ok ? 0 : -3);
  if (o.energie) sim.needs.energie = clamp(sim.needs.energie + o.energie, 0, 100);
  if (o.skill && ok) sim.skills[c.skill] = Math.min(10, sim.skills[c.skill] + o.skill * 0.5);
  w.event = undefined;
  w.next = absMinute(state) + 100 + Math.floor(Math.random() * 60);
  emit(state, { type: 'sound', id: ok ? 'levelup' : 'sad' });
  return ok ? `${o.icon} Réussi ! ${o.perf > 0 ? `Performance +${o.perf}` : ''}${o.money ? `, +${o.money} §` : ''}` : `${o.icon} Raté… le chef n’est pas convaincu.`;
}

/** au retour du travail : applique le bilan de la journée (mode Activité) */
export function workDayResult(state: GameState, sim: Sim): { perf: number; money: number; mood: number; bonus: number } {
  const w = sim.work;
  sim.work = undefined;
  if (gameMode(state) !== 'activite') return { perf: 0, money: 0, mood: 0, bonus: 1 };
  const missed = w?.event ? -2 : 0;
  // « un tout petit plus » : primes et performance plafonnées par jour (équilibrage V4.5)
  return { perf: clamp((w?.perf ?? 0) * 0.5 + missed, -6, 3), money: Math.min(60, w?.money ?? 0), mood: w?.mood ?? 0, bonus: 1.05 };
}
