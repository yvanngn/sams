// Version 5 : arbre généalogique, défis, partage (panneaux en jeu)
import { h, sheet, toast, bar } from '../ui/dom';
import { portraitSVG } from '../ui/avatar';
import { api } from '../api';
import { familyTree, challengeStatus, claimChallenge, moodOf, CHALLENGE_REWARD, type TreeNode, type Sim } from '@sams/shared';
import type { Game } from './game';

const STAGE: Record<string, string> = { bebe: 'bébé', enfant: 'enfant', ado: 'ado', adulte: 'adulte', senior: 'senior' };

export function treePanel(game: Game) {
  const sh = sheet(game.el, '🌳 Arbre généalogique');
  const simEl = (s: Sim) => h('div', { class: 'tree-sim' },
    h('div', { class: 'face', html: portraitSVG(s.appearance, s.stage, moodOf(game.state, s)) }),
    `${s.firstName}`, h('small', { class: 'muted', style: 'font-weight:500' }, `${STAGE[s.stage] ?? s.stage}${s.adopted ? ' · adopté(e)' : ''}`));
  const node = (n: TreeNode): HTMLElement => h('div', { class: 'tree-node' },
    h('div', { class: 'tree-couple' }, simEl(n.sim), n.partner ? h('span', { style: 'font-size:22px' }, '❤️') : '', n.partner ? simEl(n.partner) : ''),
    n.children.length ? h('div', { class: 'tree-children' }, ...n.children.map(node)) : '');
  const roots = familyTree(game.state, game.household.id);
  sh.body.append(
    h('p', { class: 'muted', style: 'margin-top:0' }, 'Les couples et les enfants nés ou adoptés dans la famille. Les liens se remplissent au fil des générations.'),
    h('div', { class: 'tree' }, ...roots.map(node)));
  return sh;
}

export function challengesPanel(game: Game) {
  const sh = sheet(game.el, '🏆 Défis de la semaine');
  const render = () => {
    sh.body.innerHTML = '';
    const st = challengeStatus(game.state);
    sh.body.append(h('p', { class: 'muted', style: 'margin-top:0' }, `Les mêmes pour tous les joueurs, renouvelés chaque lundi. Récompense : ${CHALLENGE_REWARD} § par défi.${game.state.unranked ? ' ⚠️ Cette partie est hors classement.' : ''}`));
    for (const c of st) {
      sh.body.append(h('div', { class: 'item challenge' },
        h('div', { style: 'font-size:30px' }, c.def.icon),
        h('div', {}, h('b', {}, c.def.label), bar((c.progress / c.def.goal) * 100), h('small', { class: 'muted' }, `${Math.floor(c.progress)} / ${c.def.goal}`)),
        c.claimed ? h('span', { style: 'font-size:22px' }, '✅') : h('button', { class: 'btn small', disabled: !c.done, onclick: () => {
          const err = claimChallenge(game.state, c.def.id);
          if (err) return toast(err, 'alerte');
          toast(`🏆 Défi réussi : +${CHALLENGE_REWARD} §`, 'argent');
          game.dirty = true;
          game.save(true);
          game.hud.refresh();
          render();
        } }, 'Récupérer')));
    }
  };
  render();
  return sh;
}

export function sharePanel(game: Game) {
  const sh = sheet(game.el, '🌍 Partager ma maison');
  sh.body.append(h('p', { class: 'muted' }, 'Chargement…'));
  api.saves().then((list) => {
    const me = list.find((x) => x.id === game.saveId);
    let on = !!me?.shared;
    const render = () => {
      sh.body.innerHTML = '';
      sh.body.append(
        h('p', { style: 'margin-top:0' }, on ? 'Votre maison est visible dans la galerie et par vos amis qui cherchent votre pseudo. Ils peuvent la visiter (sans rien modifier) et l’aimer.' : 'Votre maison est privée. En la partageant, elle apparaît dans la galerie et vos amis peuvent la visiter grâce à votre pseudo, sans rien pouvoir modifier.'),
        h('p', { class: 'muted', style: 'font-size:13px' }, 'Le courrier et le journal ne sont jamais montrés.'),
        h('div', { class: 'kv' }, h('span', {}, 'J’aime reçus'), h('b', {}, `❤️ ${me?.likes ?? 0}`)),
        h('button', { class: `btn block ${on ? 'light' : 'sun'}`, 'data-testid': 'share-toggle', onclick: async () => {
          try {
            on = (await api.share(game.saveId, !on)).shared;
            toast(on ? '🌍 Maison partagée' : '🔒 Maison privée');
            render();
          } catch (e) {
            toast((e as Error).message, 'alerte');
          }
        } }, on ? '🔒 Ne plus partager' : '🌍 Partager dans la galerie'));
    };
    render();
  }).catch((e) => { sh.body.innerHTML = ''; sh.body.append(h('p', { class: 'err' }, (e as Error).message)); });
  return sh;
}
