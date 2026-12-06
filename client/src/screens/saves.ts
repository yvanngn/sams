import { h, confirmBox } from '../ui/dom';
import { api, session, type SaveInfo } from '../api';
import { cacheSaves, cachedSaves, forgetLocal, unsyncedIds } from '../offline';
import { nav, root } from '../main';
import { LOTS_BY_ID, WEEKDAYS } from '@sams/shared';

export function savesScreen(el: HTMLElement) {
  const list = h('div', { class: 'saves' }, h('div', { class: 'muted' }, 'Chargement…'));
  const load = async () => {
    try {
      let saves: SaveInfo[];
      let off = false;
      try {
        saves = await api.saves();
        cacheSaves(saves);
      } catch (e) {
        if (!session.token || !cachedSaves().length || (e as { status?: number }).status !== 0) throw e;
        saves = cachedSaves();
        off = true;
      }
      list.innerHTML = '';
      if (off) list.append(h('div', { class: 'card', style: 'background:#fff4d6' }, h('b', {}, '📴 Hors ligne'), h('p', { style: 'margin:4px 0 0' }, 'Vous pouvez continuer les parties déjà ouvertes sur ce téléphone. Elles seront synchronisées au retour du réseau.')));
      const pending = new Set(unsyncedIds());
      if (!saves.length) list.append(h('div', { class: 'card' }, h('h2', {}, 'Aucune partie pour l’instant'), h('p', {}, 'Choisissez un terrain à Balouville et créez votre première famille !')));
      for (const s of saves) list.append(card(s, pending.has(s.id)));
    } catch (e) {
      if (!session.token) return nav.login();
      list.innerHTML = '';
      list.append(h('div', { class: 'card' }, h('p', { class: 'err' }, (e as Error).message), h('button', { class: 'btn', onclick: load }, 'Réessayer')));
    }
  };
  const card = (s: SaveInfo, pending = false) => {
    const lot = LOTS_BY_ID[s.lotId];
    return h('div', { class: 'card save' },
      h('div', { style: 'font-size:40px' }, lot?.kind === 'immeuble' ? '🏢' : '🏡'),
      h('div', { class: 'info' },
        h('b', {}, `Famille ${s.familyName}`),
        h('small', { class: 'muted' }, `${lot?.name ?? s.lotId} · ${WEEKDAYS[s.day % 7]} (jour ${s.day + 1})`),
        h('div', { style: 'font-weight:800;color:#1f7a3f' }, `${s.money.toLocaleString('fr-FR')} § · ${s.members} habitant${s.members > 1 ? 's' : ''}`),
        h('small', { class: 'muted' }, [s.shared ? `🌍 partagée · ❤️ ${s.likes ?? 0}` : '', pending ? '⏳ à synchroniser' : ''].filter(Boolean).join(' · ')),
      ),
      h('div', { class: 'row', style: 'flex-direction:column;gap:6px' },
        h('button', { class: 'btn small', onclick: () => nav.game(s.id), 'data-testid': 'continue' }, 'Jouer'),
        h('button', { class: 'btn small light', 'aria-label': 'Supprimer', onclick: async () => {
          if (await confirmBox(root, `Supprimer définitivement la famille ${s.familyName} ?`, 'Supprimer')) {
            await api.deleteSave(s.id);
            forgetLocal(s.id);
            load();
          }
        } }, '🗑️'),
      ),
    );
  };
  el.append(
    h('div', { class: 'page' },
      h('div', { class: 'wrap' },
        h('div', { class: 'topbar-page' },
          h('h1', {}, `Bonjour ${session.pseudo} !`),
          h('button', { class: 'btn small ghost', onclick: async () => { await api.logout().catch(() => null); session.clear(); nav.landing(); } }, 'Déconnexion'),
        ),
        h('button', { class: 'btn sun big block', style: 'margin-bottom:10px', onclick: () => nav.city(), 'data-testid': 'new-game' }, '🗺️  Nouvelle famille à Balouville'),
        h('div', { class: 'row', style: 'margin-bottom:16px' },
          h('button', { class: 'btn light grow', onclick: () => nav.gallery(), 'data-testid': 'gallery' }, '🏘️ Galerie & amis'),
          h('button', { class: 'btn light grow', onclick: () => nav.challenges(), 'data-testid': 'challenges' }, '🏆 Défis')),
        list,
      ),
    ),
  );
  load();
}
