import './style.css';
import { session, api } from './api';
import { landingScreen } from './screens/landing';
import { loginScreen } from './screens/login';
import { savesScreen } from './screens/saves';
import { cityScreen } from './screens/city';
import { casScreen } from './screens/cas';
import { galleryScreen, challengesScreen } from './screens/social';
import { loadLocal } from './offline';
import { clear, h } from './ui/dom';
import type { GameState } from '@sams/shared';
import { installUiSounds, sound } from './audio';

installUiSounds();
sound.setMusic('menu');

export const root = document.getElementById('app')!;

let cleanup: (() => void) | null = null;

export function show(render: (el: HTMLElement) => void | (() => void)) {
  cleanup?.();
  cleanup = null;
  clear(root);
  const r = render(root);
  if (typeof r === 'function') cleanup = r;
}

export const nav = {
  landing: () => show(landingScreen),
  login: () => show(loginScreen),
  saves: () => show(savesScreen),
  city: () => show(cityScreen),
  cas: (lotId: string) => show((el) => casScreen(el, lotId)),
  gallery: () => show(galleryScreen),
  challenges: () => show(challengesScreen),
  visit: async (id: number) => {
    show((el) => { el.append(h('div', { class: 'loading' }, h('div', { class: 'spinner' }), 'On frappe à la porte…')); });
    try {
      const r = await api.visit(id);
      const { startGame } = await import('./game/game');
      show((el) => startGame(el, r.id, r.state, 0, { pseudo: r.pseudo, likes: r.likes, liked: !!r.liked, owner: r.pseudo === session.pseudo ? 'moi' : r.pseudo }));
    } catch (e) {
      alert((e as Error).message);
      nav.gallery();
    }
  },
  game: async (saveId: number, state?: GameState, revision?: number) => {
    show((el) => {
      el.append(h('div', { class: 'loading' }, h('div', { class: 'spinner' }), 'Chargement de Balouville…'));
    });
    const { startGame } = await import('./game/game');
    let st = state;
    let rev = revision;
    if (!st) {
      try {
        const r = await api.loadSave(saveId);
        st = r.state;
        rev = r.revision;
      } catch (e) {
        // hors ligne : copie locale de la partie
        const local = loadLocal(saveId);
        if (!local) {
          alert((e as Error).message);
          return nav.saves();
        }
        st = local.state;
        rev = local.rev;
      }
    }
    show((el) => startGame(el, saveId, st!, rev ?? 1));
  },
};

// navigation « retour » du navigateur : on revient à la liste des parties
window.addEventListener('popstate', () => {
  if (session.token) nav.saves();
  else nav.landing();
});

nav.landing();

// Version 5.5 : application installable et hors ligne
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => null));
}
