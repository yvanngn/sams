// Version 5 : défis hebdomadaires, arbre généalogique
import type { GameState, Sim } from '../types';
import { CATALOG_BY_ID } from '../data/catalog';

// ——— Défis hebdomadaires (les mêmes pour tous les joueurs, renouvelés chaque lundi)
export interface ChallengeDef { id: string; icon: string; label: string; goal: number; metric: (s: GameState) => number }

const hh = (s: GameState) => s.households.find((h) => h.id === s.activeHousehold) ?? s.households[0];
const mine = (s: GameState) => s.sims.filter((x) => x.householdId === hh(s)?.id && !x.visitor);

export const CHALLENGES: ChallengeDef[] = [
  { id: 'gagner', icon: '💰', label: 'Gagner 3 000 § cette semaine', goal: 3000, metric: (s) => hh(s)?.earnedTotal ?? 0 },
  { id: 'competences', icon: '📚', label: 'Gagner 6 points de compétence', goal: 6, metric: (s) => mine(s).reduce((a, x) => a + Object.values(x.skills).reduce((b, v) => b + v, 0), 0) },
  { id: 'amis', icon: '🤝', label: 'Se faire 2 nouveaux amis', goal: 2, metric: (s) => Object.values(s.relationships).filter((r) => r.amitie >= 40).length },
  { id: 'meubler', icon: '🛋️', label: 'Ajouter 10 objets à la maison', goal: 10, metric: (s) => s.objects.filter((o) => o.householdId === hh(s)?.id).length },
  { id: 'promotion', icon: '📈', label: 'Obtenir une promotion', goal: 1, metric: (s) => mine(s).reduce((a, x) => a + (x.job?.level ?? 0), 0) },
  { id: 'jours', icon: '📅', label: 'Vivre 5 jours à Balouville', goal: 5, metric: (s) => s.time.day },
  { id: 'deco', icon: '🖼️', label: 'Ajouter 4 décorations', goal: 4, metric: (s) => s.objects.filter((o) => o.householdId === hh(s)?.id && CATALOG_BY_ID[o.type]?.cat === 'deco').length },
  { id: 'bonheur', icon: '😊', label: 'Gagner 300 points de bonheur', goal: 300, metric: (s) => mine(s).reduce((a, x) => a + (x.happiness ?? 0), 0) },
  { id: 'pieces', icon: '🧱', label: 'Construire 20 murs', goal: 20, metric: (s) => s.floors.reduce((a, f) => a + Object.keys(f.walls).length, 0) },
];

export const CHALLENGE_REWARD = 500;

/** numéro de semaine (lundi 00h UTC) */
export const weekNumber = (now = Date.now()) => Math.floor((now / 86400000 + 3) / 7);

export function weekChallenges(week = weekNumber()): ChallengeDef[] {
  const out: ChallengeDef[] = [];
  let r = week * 9301 + 49297;
  const pool = [...CHALLENGES];
  while (out.length < 3 && pool.length) {
    r = (r * 9301 + 49297) % 233280;
    out.push(pool.splice(r % pool.length, 1)[0]);
  }
  return out;
}

export interface ChallengeStatus { def: ChallengeDef; progress: number; done: boolean; claimed: boolean }

/** prépare les défis de la semaine en mémorisant le point de départ de chaque mesure */
export function syncChallenges(state: GameState, week = weekNumber()) {
  const c = state.challenges;
  if (c && c.week === week) return c;
  const list = weekChallenges(week);
  state.challenges = { week, base: Object.fromEntries(list.map((d) => [d.id, d.metric(state)])), claimed: [] };
  return state.challenges;
}

export function challengeStatus(state: GameState, week = weekNumber()): ChallengeStatus[] {
  const c = syncChallenges(state, week);
  return weekChallenges(week).map((def) => {
    const progress = Math.max(0, def.metric(state) - (c.base[def.id] ?? 0));
    return { def, progress: Math.min(def.goal, progress), done: progress >= def.goal, claimed: c.claimed.includes(def.id) };
  });
}

export function claimChallenge(state: GameState, id: string): string | null {
  const st = challengeStatus(state).find((x) => x.def.id === id);
  if (!st) return 'Défi inconnu';
  if (!st.done) return 'Défi pas encore réussi';
  if (st.claimed) return 'Récompense déjà reçue';
  state.challenges!.claimed.push(id);
  const h = hh(state);
  if (h) h.money += CHALLENGE_REWARD;
  return null;
}

// ——— Arbre généalogique
export interface TreeNode { sim: Sim; partner?: Sim; children: TreeNode[] }

export function familyTree(state: GameState, householdId: string): TreeNode[] {
  const fam = state.sims.filter((s) => s.householdId === householdId && !s.visitor);
  const byId = new Map(fam.map((s) => [s.id, s]));
  const partnerOf = (s: Sim) => fam.find((o) => o.id !== s.id && ['en couple', 'amoureux'].includes(state.relationships[[s.id, o.id].sort().join('|')]?.statut ?? ''));
  const used = new Set<string>();
  const build = (s: Sim): TreeNode => {
    used.add(s.id);
    const p = partnerOf(s);
    if (p) used.add(p.id);
    const kids = fam.filter((k) => !used.has(k.id) && (k.parents ?? []).some((id) => id === s.id || id === p?.id));
    return { sim: s, partner: p, children: kids.map(build) };
  };
  const roots = fam.filter((s) => !(s.parents ?? []).some((id) => byId.has(id))).sort((a, b) => b.age - a.age);
  const out: TreeNode[] = [];
  for (const r of roots) if (!used.has(r.id)) out.push(build(r));
  return out;
}
