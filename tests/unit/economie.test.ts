import { it, expect } from 'vitest';
import { newGame, randomDraft, tick, takeJob, CAREERS, settings, CATALOG, wealth, resolveWorkEvent } from '@sams/shared';

/** Simulation de 30 jours d'un couple qui travaille, en mode Libre et en mode Activité */
export function simulate(mode: 'libre' | 'activite', days = 30, seed = 1) {
  let r = seed;
  const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  const orig = Math.random;
  Math.random = rnd;
  try {
    const g = newGame('lilas-7', [{ name: 'Eco', members: [randomDraft('Eco', rnd, { age: 30 }), randomDraft('Eco', rnd, { age: 32 })] }]);
    settings(g).mode = mode;
    g.sims.forEach((s, i) => takeJob(g, s.id, CAREERS[(i * 5) % CAREERS.length].id));
    const curve: number[] = [];
    for (let d = 0; d < days; d++) {
      for (let i = 0; i < 24 * 6; i++) {
        tick(g, 10);
        for (const s of g.sims) if (s.work?.event) resolveWorkEvent(g, s.id, 0);
      }
      curve.push(Math.round(g.households[0].money));
    }
    return { curve, wealth: wealth(g), levels: g.sims.map((s) => s.job?.level ?? 0) };
  } finally {
    Math.random = orig;
  }
}

/** prix d'un étage meublé : pour chaque pièce, l'objet le moins cher (bof) ou le plus cher (beau) */
export function floorCost(kind: 'bof' | 'beau') {
  const want: [string, number][] = [['lit', 2], ['canape', 1], ['tv', 1], ['frigo', 1], ['cuisiniere', 1], ['plan', 3], ['douche', 1], ['wc', 1], ['lavabo', 2], ['table', 1], ['chaise', 4], ['lampe', 4], ['deco', 6], ['etagere', 2]];
  let total = 0;
  for (const [k, n] of want) {
    const items = CATALOG.filter((o) => !o.reward && !o.vehicle && o.id.includes(k)).map((o) => o.price).sort((a, b) => a - b);
    if (!items.length) continue;
    total += n * (kind === 'bof' ? items[0] : items[items.length - 1]);
  }
  return total + 100 * (kind === 'bof' ? 40 : 120); // murs, sols, portes
}

it('économie sur 30 jours : progression lente, mode Activité un peu plus généreux', () => {
  const libre = simulate('libre');
  const act = simulate('activite');
  const perDay = (c: number[]) => (c[c.length - 1] - c[9]) / (c.length - 10);
  const bof = floorCost('bof');
  const beau = floorCost('beau');
  const res = { libreJ30: libre.curve.at(-1), actJ30: act.curve.at(-1), libreParJour: Math.round(perDay(libre.curve)), actParJour: Math.round(perDay(act.curve)), bof, beau, joursBof: Math.round(bof / perDay(libre.curve)), joursBeau: Math.round(beau / perDay(libre.curve)) };
  console.log('ÉCONOMIE', JSON.stringify(res));
  expect(act.curve.at(-1)!).toBeGreaterThan(libre.curve.at(-1)!);
  // un étage « bof » demande au moins une semaine de jeu, un bel étage plusieurs mois de jeu
  expect(res.joursBof).toBeGreaterThanOrEqual(7);
  expect(res.joursBeau).toBeGreaterThanOrEqual(60);
}, 60000);
