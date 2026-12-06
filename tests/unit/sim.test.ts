import { describe, it, expect } from 'vitest';
import {
  newGame, randomDraft, tick, queueAction, takeJob, placeObject, buildRoom, wallLine, setWall, buildOccupancy, findPath,
  availableActions, getRel, inviteNeighbor, buyGroceries, adoptPet, serialize, validateState, migrate, sellObject,
  floorAllowed, setFloorTile, CAREERS_BY_ID, exitPoint, LOTS, moodOf, apartmentFree, moveInApartment, goTo,
  type GameState,
} from '@sams/shared';

function seeded(seed = 42) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function game(lot = 'lilas-7', n = 2): GameState {
  const r = seeded();
  return newGame(lot, [{ name: 'Testeur', members: Array.from({ length: n }, () => randomDraft('Testeur', r, { age: 30 })) }], r);
}

describe('création de partie', () => {
  it('crée un foyer avec le kit de camping et la boîte aux lettres', () => {
    const g = game();
    expect(g.households).toHaveLength(1);
    expect(g.sims).toHaveLength(2);
    const types = g.objects.map((o) => o.type);
    for (const t of ['tente', 'glaciere', 'douche-solaire', 'toilettes-seches', 'feu-camp', 'jerrican', 'boite-lettres']) expect(types).toContain(t);
    expect(g.households[0].money).toBe(7000 - 1800);
    expect(validateState(serialize(g))).toBe(true);
  });

  it('immeuble : plusieurs familles dans des appartements distincts', () => {
    const r = seeded(3);
    const g = newGame('immeuble-gare', [
      { name: 'Alpha', members: [randomDraft('Alpha', r)] },
      { name: 'Beta', members: [randomDraft('Beta', r), randomDraft('Beta', r)] },
    ], r);
    expect(g.households).toHaveLength(2);
    expect(g.households[0].zone?.label).not.toBe(g.households[1].zone?.label);
    expect(apartmentFree(g)).toHaveLength(2);
    const h3 = moveInApartment(g, { name: 'Gamma', members: [randomDraft('Gamma', r)] });
    expect(h3?.zone).toBeTruthy();
    // un habitant du 1er étage peut descendre au rez-de-chaussée par l'escalier
    const upstairs = g.sims.find((s) => s.pos.l === 1);
    if (upstairs) {
      const occ = buildOccupancy(g);
      const path = findPath(g, occ, { x: Math.floor(upstairs.pos.x), y: Math.floor(upstairs.pos.y), l: 1 }, [exitPoint(g)]);
      expect(path).not.toBeNull();
    }
    tick(g, 600);
    expect(g.sims.every((s) => s.needs.faim > 0)).toBe(true);
  });
});

describe('simulation de vie', () => {
  it('les sims survivent 3 jours en autonomie avec le kit de camping', () => {
    const g = game();
    for (let i = 0; i < 3 * 24 * 6; i++) tick(g, 10);
    expect(g.time.day).toBe(3);
    for (const s of g.sims) {
      expect(s.needs.faim).toBeGreaterThan(5);
      expect(s.needs.soif).toBeGreaterThan(5);
      expect(s.needs.energie).toBeGreaterThan(0);
    }
  });

  it('une action ordonnée est exécutée et remplit le besoin', () => {
    const g = game();
    const sim = g.sims[0];
    sim.needs.soif = 20;
    const jerrican = g.objects.find((o) => o.type === 'jerrican')!;
    queueAction(g, sim.id, 'boire-eau', { kind: 'obj', id: jerrican.id });
    for (let i = 0; i < 30; i++) tick(g, 1);
    expect(sim.needs.soif).toBeGreaterThan(60);
  });

  it('aller ici : le sim se déplace', () => {
    const g = game();
    const sim = g.sims[0];
    goTo(g, sim.id, 0, 0, 0);
    for (let i = 0; i < 60 && sim.queue.length; i++) tick(g, 0.5);
    expect(sim.queue.length).toBe(0);
    expect(Math.floor(sim.pos.x)).toBe(0);
    expect(Math.floor(sim.pos.y)).toBe(0);
  });

  it('travail : départ, retour, salaire', () => {
    const g = game();
    const sim = g.sims[0];
    const day = g.time.day; // lundi
    expect(takeJob(g, sim.id, 'info')).toBeNull();
    const before = g.households[0].money;
    // jusqu'à 18h
    while (g.time.day === day && g.time.minute < 18 * 60) tick(g, 5);
    expect(sim.away).toBeUndefined();
    expect(sim.job?.daysWorked).toBe(1);
    expect(g.households[0].money).toBeGreaterThan(before);
  });

  it('promotion quand compétence et performance suffisent', () => {
    const g = game();
    const sim = g.sims[0];
    takeJob(g, sim.id, 'info');
    sim.skills.informatique = 5;
    sim.job!.performance = 95;
    sim.needs = { faim: 100, soif: 100, energie: 100, hygiene: 100, distraction: 100, social: 100 };
    while (g.time.minute < 18 * 60) tick(g, 5);
    expect(sim.job!.level).toBe(1);
  });

  it('relations sociales et emménagement d’un voisin', () => {
    const g = game();
    const a = g.sims[0];
    const n = g.neighbors.find((x) => x.stage === 'adulte')!;
    g.time.minute = 10 * 60;
    expect(inviteNeighbor(g, n.id)).toBeNull();
    const v = g.sims.find((s) => s.id === n.id)!;
    expect(v.visitor).toBeTruthy();
    const r = getRel(g, a.id, v.id);
    r.amitie = 80;
    r.amour = 80;
    const opts = availableActions(g, a.id, { kind: 'sim', id: v.id });
    expect(opts.find((o) => o.def.id === 'emmenager')?.enabled).toBe(true);
    const orig = Math.random;
    Math.random = () => 0.01;
    queueAction(g, a.id, 'emmenager', { kind: 'sim', id: v.id });
    for (let i = 0; i < 40; i++) tick(g, 1);
    Math.random = orig;
    expect(v.visitor).toBeUndefined();
    expect(g.households[0].simIds).toContain(v.id);
  });

  it('la personnalité évolue lentement (pas d’extrême en quelques jours)', () => {
    const g = game();
    const s = g.sims[0];
    s.kindness = 0;
    for (let d = 0; d < 10; d++) {
      s.careToday = 20 * 48;
      s.careSamples = 48;
      g.time.minute = 1439;
      tick(g, 2);
    }
    expect(s.kindness).toBeLessThan(0);
    expect(s.kindness).toBeGreaterThan(-40);
  });

  it('la personnalité se dégrade si on délaisse un sim', () => {
    const g = game();
    const s = g.sims[0];
    const k0 = s.kindness;
    s.careToday = 20 * 48;
    s.careSamples = 48;
    g.time.minute = 1439;
    tick(g, 2);
    expect(s.kindness).toBeLessThan(k0);
  });
});

describe('construction et achat', () => {
  it('pièce, murs, porte, étage et escalier', () => {
    const g = game('colline-1', 1);
    const h = g.households[0].id;
    g.households[0].money = 50000;
    const m0 = g.households[0].money;
    expect(buildRoom(g, h, 1, 1, 5, 4, 0, 'parquet', '#ffffff').ok).toBe(true);
    expect(g.households[0].money).toBeLessThan(m0);
    expect(setWall(g, h, 3, 5, 'n', 'porte', '#ffffff', 0).ok).toBe(true);
    expect(floorAllowed(g, 2, 2, 1)).toBe(true);
    expect(floorAllowed(g, 12, 12, 1)).toBe(false);
    expect(setFloorTile(g, h, 2, 2, 1, 'parquet').ok).toBe(true);
    const st = placeObject(g, h, 'escalier', 1, 2, 0, 0);
    expect(st.ok).toBe(true);
    // chemin de l'extérieur vers l'étage
    const occ = buildOccupancy(g);
    const p = findPath(g, occ, exitPoint(g), [{ x: 2, y: 2, l: 1 }]);
    expect(p).not.toBeNull();
    expect(wallLine(g, h, 8, 8, 8, 12, 'mur', '#fff', 0).ok).toBe(true);
    expect(wallLine(g, h, 8, 8, 10, 12, 'mur', '#fff', 0).ok).toBe(false);
  });

  it('objets : achat, intérieur obligatoire, catalogue verrouillé, revente', () => {
    const g = game('colline-1', 1);
    const h = g.households[0].id;
    expect(placeObject(g, h, 'frigo', 15, 10, 0, 0).ok).toBe(false); // dehors
    buildRoom(g, h, 1, 1, 4, 4, 0, 'carrelage', '#fff');
    const r = placeObject(g, h, 'frigo', 2, 2, 0, 0);
    expect(r.ok).toBe(true);
    expect(placeObject(g, h, 'voiture-sport', 10, 10, 0, 0).error).toMatch(/débloqué/);
    const money = g.households[0].money;
    expect(sellObject(g, h, r.obj!.id).ok).toBe(true);
    expect(g.households[0].money).toBeGreaterThan(money);
  });

  it('courses, garde-manger, animaux', () => {
    const g = game();
    const h = g.households[0];
    expect(buyGroceries(g, h.id, { pizza: 2, jus: 1 }, true)).toBeNull();
    expect(h.pantry.pizza).toBe(4);
    expect(adoptPet(g, h.id, 'chat', 'Minou', '#ff9f1c', 150)).toBeNull();
    expect(h.pets).toHaveLength(1);
    tick(g, 120);
    expect(h.pets[0].needs.faim).toBeLessThan(80);
  });

  it('sauvegarde : sérialisation et migration', () => {
    const g = game();
    tick(g, 30);
    const s = JSON.parse(JSON.stringify(serialize(g)));
    expect(validateState(s)).toBe(true);
    const m = migrate(s);
    expect(m.sims).toHaveLength(2);
    expect(moodOf(m, m.sims[0])).toBeGreaterThan(0);
  });

  it('tous les terrains se créent et les métiers sont cohérents', () => {
    for (const lot of LOTS) {
      const r = seeded(7);
      const g = newGame(lot.id, [{ name: 'X', members: [randomDraft('X', r)] }], r);
      expect(g.sims.length).toBe(1);
    }
    for (const c of Object.values(CAREERS_BY_ID)) {
      expect(c.levels).toHaveLength(5);
      for (let i = 1; i < 5; i++) expect(c.levels[i].salary).toBeGreaterThan(c.levels[i - 1].salary);
    }
  });
});

describe('performances et nouveautés', () => {
  it('7 jours de simulation avec 8 sims restent rapides', () => {
    const g = game('colline-1', 8);
    adoptPet(g, g.households[0].id, 'chien', 'Rex', '#c68642', 250);
    const t0 = performance.now();
    for (let i = 0; i < 7 * 24 * 4; i++) tick(g, 15);
    const ms = performance.now() - t0;
    expect(g.time.day).toBe(7);
    expect(ms).toBeLessThan(8000);
  });

  it('les sims nourrissent un animal affamé', () => {
    const g = game();
    const h = g.households[0];
    adoptPet(g, h.id, 'chat', 'Minou', '#ff9f1c', 150);
    h.pets[0].needs.faim = 10;
    for (let i = 0; i < 120; i++) tick(g, 1);
    expect(h.pets[0].needs.faim).toBeGreaterThan(50);
  });

  it('la garde-robe ouvre l’éditeur de tenue', () => {
    const g = game();
    const sim = g.sims[0];
    const val = g.objects.find((o) => o.type === 'jerrican')!;
    g.objects.push({ id: 'oval', type: 'valise', x: val.x, y: Math.max(0, val.y - 2), l: 0, rot: 0 });
    queueAction(g, sim.id, 'changer-tenue', { kind: 'obj', id: 'oval' });
    g.pending = [];
    for (let i = 0; i < 30; i++) tick(g, 0.5);
    expect(g.pending?.some((e) => e.type === 'open' && e.panel === 'wardrobe')).toBe(true);
  });
});
