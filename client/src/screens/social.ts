// Version 5 : galerie, visite d'amis, défis de la semaine
import { h, toast } from '../ui/dom';
import { api, type PublicSave } from '../api';
import { nav } from '../main';
import { LOTS_BY_ID } from '@sams/shared';

export function galleryScreen(el: HTMLElement) {
  let sort: 'recent' | 'likes' = 'recent';
  const list = h('div', { class: 'gallery' });
  const friend = h('div', { class: 'gallery' });
  const card = (s: PublicSave) => {
    const lot = LOTS_BY_ID[s.lotId];
    return h('div', { class: 'card save', 'data-testid': 'gallery-item' },
      h('div', { style: 'font-size:40px' }, lot?.kind === 'immeuble' ? '🏢' : (lot?.price ?? 0) >= 50000 ? '🏰' : '🏡'),
      h('div', { class: 'info' },
        h('b', {}, `Famille ${s.familyName}`),
        h('small', { class: 'muted' }, `chez ${s.pseudo} · ${lot?.name ?? s.lotId} · jour ${s.day + 1}`),
        h('small', {}, `${s.liked ? '❤️' : '🤍'} ${s.likes} · ${s.members} habitant${s.members > 1 ? 's' : ''}`)),
      h('button', { class: 'btn small', onclick: () => nav.visit(s.id) }, 'Visiter'));
  };
  const load = async () => {
    list.innerHTML = '';
    list.append(h('p', { class: 'muted' }, 'Chargement…'));
    try {
      const rows = await api.gallery(sort);
      list.innerHTML = '';
      if (!rows.length) list.append(h('div', { class: 'card' }, h('p', {}, 'Aucune maison partagée pour l’instant. Soyez le premier : en jeu, ☰ → « Partager ma maison ».')));
      rows.forEach((r) => list.append(card(r)));
    } catch (e) {
      list.innerHTML = '';
      list.append(h('p', { class: 'err' }, (e as Error).message));
    }
  };
  const input = h('input', { type: 'text', placeholder: 'Pseudo de votre ami', 'aria-label': 'Pseudo de votre ami', maxlength: '20' }) as HTMLInputElement;
  const search = async () => {
    friend.innerHTML = '';
    if (input.value.trim().length < 3) return;
    try {
      const r = await api.player(input.value.trim());
      if (!r.saves.length) friend.append(h('p', { class: 'muted' }, `${r.pseudo} n’a pas encore partagé de maison.`));
      r.saves.forEach((x) => friend.append(card(x)));
    } catch (e) {
      friend.append(h('p', { class: 'err' }, (e as Error).message));
    }
  };
  const tabs = h('div', { class: 'chips' });
  const renderTabs = () => {
    tabs.innerHTML = '';
    tabs.append(
      h('button', { class: `chip ${sort === 'recent' ? 'on' : ''}`, onclick: () => { sort = 'recent'; renderTabs(); load(); } }, '🕒 Récentes'),
      h('button', { class: `chip ${sort === 'likes' ? 'on' : ''}`, onclick: () => { sort = 'likes'; renderTabs(); load(); } }, '❤️ Les plus aimées'));
  };
  renderTabs();
  el.append(h('div', { class: 'page' }, h('div', { class: 'wrap' },
    h('div', { class: 'topbar-page' }, h('h1', {}, '🏘️ Galerie'), h('button', { class: 'btn small ghost', onclick: () => nav.saves() }, '← Mes parties')),
    h('div', { class: 'card' }, h('h2', { style: 'margin-top:0' }, '👋 Visiter un ami'),
      h('div', { class: 'row' }, input, h('button', { class: 'btn', onclick: search }, 'Chercher')), friend),
    h('h2', {}, 'Maisons de Balouville'), tabs, h('div', { style: 'height:10px' }), list)));
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') search(); });
  load();
}

export function challengesScreen(el: HTMLElement) {
  const body = h('div', {}, h('p', { class: 'muted' }, 'Chargement…'));
  el.append(h('div', { class: 'page' }, h('div', { class: 'wrap' },
    h('div', { class: 'topbar-page' }, h('h1', {}, '🏆 Défis de la semaine'), h('button', { class: 'btn small ghost', onclick: () => nav.saves() }, '← Mes parties')),
    body)));
  api.challenges().then((w) => {
    body.innerHTML = '';
    const days = Math.max(0, Math.ceil((w.ends - Date.now()) / 86400000));
    body.append(
      h('p', {}, `Les mêmes défis pour tous les joueurs. Ils se terminent dans ${days} jour${days > 1 ? 's' : ''}. Réussissez-les dans n’importe laquelle de vos parties, puis récupérez 500 § en jeu (☰ → Défis).`),
      h('div', { class: 'card list' }, ...w.challenges.map((c) => h('div', { class: 'challenge' },
        h('div', { style: 'font-size:30px' }, c.icon), h('div', {}, h('b', {}, c.label), h('br'), h('small', { class: 'muted' }, `${c.winners} joueur${c.winners > 1 ? 's' : ''} l’${c.winners > 1 ? 'ont' : 'a'} réussi`)),
        h('div', { style: 'font-size:22px' }, c.mine ? '✅' : '⬜')))),
      h('h2', {}, '🥇 Classement'),
      h('div', { class: 'card list' }, ...(w.top.length ? w.top.map((t, i) => h('div', { class: 'kv' }, h('span', {}, `${['🥇', '🥈', '🥉'][i] ?? `${i + 1}.`} ${t.pseudo}`), h('b', {}, `${t.n} défi${t.n > 1 ? 's' : ''}`))) : [h('p', { class: 'muted' }, 'Personne encore : à vous de jouer !')])),
      h('p', { class: 'muted', style: 'font-size:13px' }, 'Les parties marquées « hors classement » (progression incohérente) ne comptent pas.'),
    );
  }).catch((e) => { body.innerHTML = ''; body.append(h('p', { class: 'err' }, (e as Error).message)); toast((e as Error).message, 'alerte'); });
}
