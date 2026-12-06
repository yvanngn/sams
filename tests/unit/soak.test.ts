import { it, expect } from 'vitest';
import { newGame, randomDraft, tick, takeJob, moodOf, CAREERS } from '@sams/shared';

it('soak : 14 jours, maison et immeuble', () => {
  // tirages reproductibles : le test ne dépend plus du hasard
  let seed = 42;
  const orig = Math.random;
  Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  try {
  for (const lot of ['lilas-7', 'immeuble-parc']) {
    const fams = lot.startsWith('immeuble') ? [0, 1, 2].map((i) => ({ name: 'F' + i, members: [randomDraft('F' + i, Math.random, { age: 30 }), randomDraft('F' + i, Math.random, { age: 9 })] })) : [{ name: 'S', members: [0, 1, 2, 3].map((i) => randomDraft('S', Math.random, { age: i === 3 ? 10 : 30 + i })) }];
    const g = newGame(lot, fams);
    g.sims.filter((s) => s.stage === 'adulte').forEach((s, i) => takeJob(g, s.id, CAREERS[i % CAREERS.length].id));
    const stats: Record<string, number> = {};
    for (let i = 0; i < 14 * 24 * 6; i++) {
      tick(g, 10);
      for (const s of g.sims) {
        const q = s.queue[0]?.def ?? (s.away ? 'away' : s.react ? 'react' : 'idle');
        stats[q] = (stats[q] ?? 0) + 1;
      }
    }
    const res = g.sims.map((s) => ({ n: s.firstName, st: s.stage, mood: Math.round(moodOf(g, s)), needs: Object.values(s.needs).map(Math.round).join('/'), job: s.job?.level, k: s.kindness, nan: Object.values(s.needs).some((v) => Number.isNaN(v)) }));
    void stats;
    expect(res.every((r) => !r.nan)).toBe(true);
    // la famille ne meurt pas de faim en autonomie
    expect(res.filter((r) => r.mood > 20).length).toBeGreaterThanOrEqual(Math.ceil(res.length / 2));
  }
  } finally {
    Math.random = orig;
  }
});
