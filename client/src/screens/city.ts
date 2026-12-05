import { h } from '../ui/dom';
import { api } from '../api';
import { nav } from '../main';
import { LOTS, STARTING_FUNDS, APARTMENT_FUNDS, APARTMENT_RENT, type LotDef } from '@sams/shared';

const MAP_SVG = `
<svg viewBox="0 0 100 82" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <pattern id="grass" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="#8fd18a"/><circle cx="1" cy="1" r=".35" fill="#7cc177"/><circle cx="3" cy="3" r=".3" fill="#9cdc96"/></pattern>
    <linearGradient id="sea" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5ec8e8"/><stop offset="1" stop-color="#2a86c4"/></linearGradient>
  </defs>
  <rect width="100" height="82" fill="url(#grass)"/>
  <path d="M100 52 Q86 56 80 64 Q74 72 62 74 L56 82 L100 82 Z" fill="url(#sea)"/>
  <path d="M100 52 Q86 56 80 64 Q74 72 62 74 L56 82" fill="none" stroke="#f3e2b3" stroke-width="1.6"/>
  <path d="M0 30 Q20 34 30 44 Q38 52 46 82" fill="none" stroke="#6cc6e6" stroke-width="2.4" stroke-linecap="round"/>
  <ellipse cx="22" cy="68" rx="20" ry="12" fill="#a8d38f" opacity=".8"/>
  <ellipse cx="22" cy="70" rx="12" ry="7" fill="#b9dd9f" opacity=".9"/>
  <g stroke="#cfd2d6" stroke-width="2.6" fill="none" stroke-linecap="round">
    <path d="M4 26 L96 26"/><path d="M50 4 L50 80"/><path d="M8 60 Q30 52 50 50 Q72 48 92 34"/><path d="M76 4 L86 44"/>
  </g>
  <g stroke="#ffffff" stroke-width=".35" fill="none" stroke-dasharray="1.4 1.4">
    <path d="M4 26 L96 26"/><path d="M50 4 L50 80"/><path d="M8 60 Q30 52 50 50 Q72 48 92 34"/>
  </g>
  <g>
    <rect x="40" y="8" width="20" height="10" rx="2" fill="#6bbf6b"/>
    <circle cx="44" cy="12" r="2" fill="#3f8f3f"/><circle cx="49" cy="14" r="2.3" fill="#4a9a4a"/><circle cx="55" cy="11" r="2" fill="#3f8f3f"/>
    <text x="50" y="21.5" font-size="2.4" text-anchor="middle" fill="#2d5b2d" font-weight="bold" font-family="Arial">Parc</text>
  </g>
  <g font-family="Arial" font-weight="bold" fill="#ffffff" stroke="#1b2a41" stroke-width=".5" paint-order="stroke" font-size="3.2" text-anchor="middle">
    <text x="22" y="9">Les Lilas</text><text x="57" y="36">Centre-ville</text><text x="86" y="14">Les Jardins</text>
    <text x="22" y="60">La Colline</text><text x="80" y="62">Le Port</text>
  </g>
  <g fill="#ffffff" opacity=".9"><path d="M74 72 l3 -1 l0 -4 l1 0 l0 4 l3 1 z"/><path d="M88 66 l3 -1 l0 -4 l1 0 l0 4 l3 1 z"/></g>
  <g><rect x="55" y="40" width="5" height="6" fill="#f4a261"/><rect x="61" y="41" width="4" height="5" fill="#e76f51"/><rect x="45" y="40" width="3" height="7" fill="#e9c46a"/></g>
</svg>`;

export function cityScreen(el: HTMLElement) {
  let taken = new Set<string>();
  let selected: LotDef | null = null;
  const map = h('div', { class: 'citymap', html: MAP_SVG });
  const detail = h('div', { class: 'card lot-detail' }, h('p', { style: 'margin:0;font-weight:700' }, '👆 Touchez un terrain sur le plan pour voir ses détails.'));

  const pins: HTMLElement[] = [];
  const renderPins = () => {
    pins.forEach((p) => p.remove());
    pins.length = 0;
    for (const lot of LOTS) {
      const isTaken = taken.has(lot.id);
      const pin = h('button', {
        class: `lotpin ${selected?.id === lot.id ? 'sel' : ''} ${isTaken ? 'taken' : ''}`,
        style: `left:${lot.mx}%;top:${(lot.my / 100) * 100}%`,
        'aria-label': lot.name,
        'data-lot': lot.id,
        onclick: () => {
          selected = lot;
          renderPins();
          renderDetail();
        },
      },
        h('span', { class: 'house' }, isTaken ? '🔒' : lot.kind === 'immeuble' ? '🏢' : '🏡'),
        h('span', { class: 'price' }, lot.kind === 'immeuble' ? `${lot.apartments} apparts` : `${lot.price.toLocaleString('fr-FR')} §`),
      );
      pins.push(pin);
      map.append(pin);
    }
  };

  const renderDetail = () => {
    detail.innerHTML = '';
    const lot = selected;
    if (!lot) return;
    const isTaken = taken.has(lot.id);
    const left = lot.kind === 'immeuble' ? APARTMENT_FUNDS : STARTING_FUNDS - lot.price;
    detail.append(
      h('h2', {}, `${lot.kind === 'immeuble' ? '🏢' : '🏡'} ${lot.name}`),
      h('p', { class: 'muted', style: 'margin:0 0 8px' }, `Quartier : ${lot.quartier}`),
      h('p', { style: 'margin:0 0 10px' }, lot.desc),
      h('div', { class: 'kv' }, h('span', {}, 'Taille'), h('b', {}, `${lot.w} × ${lot.h} cases`)),
      lot.kind === 'immeuble'
        ? h('div', {}, h('div', { class: 'kv' }, h('span', {}, 'Appartements'), h('b', {}, `${lot.apartments}`)), h('div', { class: 'kv' }, h('span', {}, 'Budget par famille'), h('b', {}, `${APARTMENT_FUNDS} § (loyer ${APARTMENT_RENT} §/jour)`)))
        : h('div', {}, h('div', { class: 'kv' }, h('span', {}, 'Prix du terrain'), h('b', {}, `${lot.price.toLocaleString('fr-FR')} §`)), h('div', { class: 'kv' }, h('span', {}, 'Budget restant pour construire'), h('b', { style: 'color:#1f7a3f' }, `${left.toLocaleString('fr-FR')} §`))),
      h('p', { class: 'muted', style: 'font-size:14px' }, '⛺ Vous démarrez avec un kit de camping pour survivre en attendant de construire.'),
      isTaken
        ? h('p', { class: 'err' }, 'Vous habitez déjà ici : reprenez cette partie depuis vos sauvegardes.')
        : h('button', { class: 'btn sun block big', onclick: () => nav.cas(lot.id), 'data-testid': 'choose-lot' }, lot.kind === 'immeuble' ? 'Emménager dans la résidence' : 'Emménager ici'),
    );
    detail.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  el.append(
    h('div', { class: 'page' },
      h('div', { class: 'wrap' },
        h('div', { class: 'topbar-page' }, h('button', { class: 'icon-btn', onclick: () => nav.saves(), 'aria-label': 'Retour' }, '←'), h('h1', {}, 'Balouville : choisissez votre terrain')),
        map,
        detail,
      ),
    ),
  );
  renderPins();
  api.saves().then((s) => {
    taken = new Set(s.map((x) => x.lotId));
    renderPins();
  }).catch(() => null);
}
