import { describe, it, expect } from 'vitest';
import {
  newGame, randomDraft, tick, queueAction, getRel, takeLoan, goOut, adoptChild, buyLifeReward, refreshWishes, lifeEvent,
  placeObject, takeJob, settings, env, PLACES, CATALOG_BY_ID, type GameState,
} from '@sams/shared';

const game = (n = 2, lot = 'colline-1'): GameState => newGame(lot, [{ name: 'V', members: Array.from({ length: n }, (_, i) => randomDraft('V', Math.random, { age: 30 + i })) }]);
const days = (g: GameState, d: number) => { for (let i = 0; i < d * 24 * 6; i++) tick(g, 10); };

describe('version 3', () => {
  it('anniversaires et passage à l’âge adulte avec bourse', () => {
    const g = newGame('lilas-7', [{ name: 'A', members: [randomDraft('A', Math.random, { age: 35 }), randomDraft('A', Math.random, { age: 17 })] }]);
    settings(g).yearDays = 1;
    const ado = g.sims[1];
    ado.school!.grade = 90;
    const m0 = g.households[0].money;
    days(g, 1.1);
    expect(ado.age).toBe(18);
    expect(ado.stage).toBe('adulte');
    expect(ado.school).toBeUndefined();
    expect(g.households[0].money).toBeGreaterThan(m0 - 400);
  });

  it('un couple attend un bébé qui naît 3 jours plus tard', () => {
    const g = game(2);
    const [a, b] = g.sims;
    const r = getRel(g, a.id, b.id);
    r.amour = 95; r.amitie = 90; r.together = true;
    const orig = Math.random;
    Math.random = () => 0.01;
    queueAction(g, a.id, 'avoir-bebe', { kind: 'sim', id: b.id });
    for (let i = 0; i < 60; i++) tick(g, 1);
    Math.random = orig;
    expect(g.households[0].expecting).toBeTruthy();
    days(g, 4);
    const baby = g.sims.find((s) => s.stage === 'bebe');
    expect(baby).toBeTruthy();
    expect(baby!.lastName).toBe(a.lastName);
  });

  it('les adultes s’occupent du bébé', () => {
    const g = game(2);
    expect(adoptChild(g, g.households[0].id, 1)).toBeNull();
    const baby = g.sims.find((s) => s.stage === 'bebe')!;
    baby.needs.faim = 10;
    for (let i = 0; i < 240; i++) tick(g, 1);
    expect(baby.needs.faim).toBeGreaterThan(40);
  });

  it('souhaits : réalisation et points de bonheur, achat de récompense', () => {
    const g = game(1);
    const s = g.sims[0];
    s.wishes = [];
    refreshWishes(g, s);
    expect(s.wishes!.length).toBeGreaterThan(0);
    s.wishes = [{ id: 'w1', kind: 'action', target: 'danser', label: 'Danser', icon: '💃', points: 800 }];
    lifeEvent(g, s, { kind: 'action', target: 'danser' });
    expect(s.happiness).toBe(800);
    expect(buyLifeReward(g, s.id, 'bonne-humeur')).toBeNull();
    expect(s.happiness).toBe(200);
  });

  it('banque : prêt et remboursement quotidien', () => {
    const g = game(1);
    const h = g.households[0];
    const m0 = h.money;
    expect(takeLoan(g, h.id, 1000)).toBeNull();
    expect(h.money).toBe(m0 + 1000);
    expect(takeLoan(g, h.id, 500)).not.toBeNull();
    days(g, 1);
    expect(h.loan!.remaining).toBeLessThan(1100);
  });

  it('récompense de carrière débloquée au niveau 3', () => {
    const g = game(1);
    const s = g.sims[0];
    takeJob(g, s.id, 'info');
    s.job!.level = 1;
    s.job!.performance = 99;
    s.skills.informatique = 9;
    s.needs = { faim: 100, soif: 100, energie: 100, hygiene: 100, distraction: 100, social: 100 };
    while (g.time.minute < 18 * 60) tick(g, 5);
    expect(s.job!.level).toBe(2);
    expect(g.households[0].unlocks).toContain('serveur-maison');
    expect(placeObject(g, g.households[0].id, 'serveur-maison', 12, 12, 0, 0).ok).toBe(true);
  });
});

describe('version 4', () => {
  it('sortie en ville : absence, retour et effets', () => {
    const g = game(1);
    const s = g.sims[0];
    g.time.minute = 14 * 60;
    s.needs.distraction = 10;
    expect(goOut(g, s.id, 'cinema')).toBeNull();
    expect(s.away?.reason).toBe('sortie');
    for (let i = 0; i < 200; i++) tick(g, 1);
    expect(s.away).toBeUndefined();
    expect(s.needs.distraction).toBeGreaterThan(50);
    g.time.minute = 3 * 60;
    expect(goOut(g, s.id, 'musee')).toMatch(/Fermé/);
    expect(PLACES.length).toBeGreaterThanOrEqual(8);
  });

  it('saisons et météo changent avec les jours, gazette envoyée', () => {
    const g = game(1);
    days(g, 8);
    expect(env(g).season).toBe(1);
    expect(g.mail.some((m) => m.from === 'La Gazette de Balouville')).toBe(true);
  });

  it('jardinage : planter, arroser, récolter', () => {
    const g = game(1);
    const h = g.households[0];
    const r = placeObject(g, h.id, 'potager', 12, 12, 0, 0);
    expect(r.ok).toBe(true);
    const s = g.sims[0];
    queueAction(g, s.id, 'planter', { kind: 'obj', id: r.obj!.id });
    for (let i = 0; i < 90; i++) tick(g, 1);
    expect(r.obj!.data?.crop).toBeTruthy();
    for (let d = 0; d < 5; d++) { r.obj!.data!.water = 100; r.obj!.data!.weeds = 0; days(g, 1); }
    expect(r.obj!.data!.growth).toBe(100);
    const money = h.money;
    queueAction(g, s.id, 'recolter', { kind: 'obj', id: r.obj!.id });
    for (let i = 0; i < 90; i++) tick(g, 1);
    expect(r.obj!.data!.crop).toBe('');
    expect(h.pantry.legumes).toBeGreaterThan(0);
    expect(h.money).toBeGreaterThan(money - 50);
  });

  it('catalogue doublé', () => {
    expect(Object.keys(CATALOG_BY_ID).length).toBeGreaterThanOrEqual(140);
  });
});

describe('mode Activité', () => {
  it('des décisions apparaissent au travail et le salaire est un peu plus élevé', async () => {
    const { WORK_EVENTS: _w, resolveWorkEvent } = await import('@sams/shared');
    const run = (mode: 'libre' | 'activite') => {
      const g = game(1);
      settings(g).mode = mode;
      const s = g.sims[0];
      takeJob(g, s.id, 'info');
      const orig = Math.random;
      Math.random = () => 0.2;
      let events = 0;
      const m0 = g.households[0].money;
      while (g.time.minute < 18 * 60) {
        tick(g, 5);
        if (s.work?.event) {
          events++;
          resolveWorkEvent(g, s.id, 0);
        }
      }
      Math.random = orig;
      return { events, gain: g.households[0].money - m0, perf: s.job!.performance };
    };
    const libre = run('libre');
    const act = run('activite');
    expect(libre.events).toBe(0);
    expect(act.events).toBeGreaterThanOrEqual(2);
    expect(act.gain).toBeGreaterThan(libre.gain);
  });
});

describe('déménagement', () => {
  it('vend la maison et garde la famille', async () => {
    const { relocate, houseValue } = await import('@sams/shared');
    const g = game(1);
    g.households[0].money = 100000;
    const v = houseValue(g, g.households[0].id).total;
    const ns = relocate(g, 'falaise');
    expect(ns.lotId).toBe('falaise');
    expect(ns.sims.length).toBe(g.sims.length);
    expect(ns.households[0].money).toBe(Math.round(100000 + v - 60000) === ns.households[0].money ? ns.households[0].money : -1);
    expect(() => relocate({ ...g, households: [{ ...g.households[0], money: 0 }] }, 'domaine')).toThrow();
  });
});
