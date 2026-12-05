import { h } from '../ui/dom';
import { nav } from '../main';
import { session } from '../api';
import { objectShapes, paintCanvas, iso, TW, TH } from '../game/shapes';
import { avatarSVG } from '../ui/avatar';
import { randomAppearance } from '@sams/shared';

function heroScene(): HTMLElement {
  const wrap = h('div', { class: 'hero', style: 'position:relative' });
  const c = h('canvas', { width: 1120, height: 700, 'aria-hidden': 'true' });
  wrap.append(c);
  const ctx = c.getContext('2d')!;
  // ciel dégradé
  const g = ctx.createLinearGradient(0, 0, 0, 700);
  g.addColorStop(0, '#9fd8ff');
  g.addColorStop(0.55, '#d8f1ff');
  g.addColorStop(0.56, '#7cc47a');
  g.addColorStop(1, '#5aa458');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1120, 700);
  ctx.save();
  ctx.translate(560, 170);
  ctx.scale(1.55, 1.55);
  // terrain
  for (let x = 0; x < 9; x++)
    for (let y = 0; y < 9; y++) {
      const p = iso(x, y);
      ctx.fillStyle = (x + y) % 2 ? '#78c06f' : '#82c977';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + TW / 2, p.y + TH / 2);
      ctx.lineTo(p.x, p.y + TH);
      ctx.lineTo(p.x - TW / 2, p.y + TH / 2);
      ctx.fill();
    }
  // terrasse
  for (let x = 1; x < 5; x++)
    for (let y = 1; y < 4; y++) {
      const p = iso(x, y);
      ctx.fillStyle = (x + y) % 2 ? '#d9b98c' : '#cfae80';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + TW / 2, p.y + TH / 2);
      ctx.lineTo(p.x, p.y + TH);
      ctx.lineTo(p.x - TW / 2, p.y + TH / 2);
      ctx.fill();
    }
  const place = (type: string, x: number, y: number, color?: string) => {
    ctx.save();
    const p = iso(x, y);
    ctx.translate(p.x, p.y);
    paintCanvas(ctx, objectShapes(type, 0, color));
    ctx.restore();
  };
  place('arbre', 0, 6);
  place('arbre', 7, 0);
  place('tente', 1, 1, '#e76f51');
  place('canape', 3, 2, '#457b9d');
  place('feu-camp', 5, 4);
  place('chevalet', 6, 2);
  place('massif-fleurs', 7, 6);
  place('massif-fleurs', 6, 7);
  place('guitare', 2, 5, '#d4a373');
  place('arbre', 8, 4);
  ctx.restore();
  // personnages (SVG)
  const people = [
    { tx: 2.3, ty: 4.2, g: 'femme' as const, s: 'adulte' as const, pose: 'wave' as const },
    { tx: 4.2, ty: 2.9, g: 'homme' as const, s: 'adulte' as const, pose: 'talk' as const },
    { tx: 3.6, ty: 5.4, g: 'femme' as const, s: 'enfant' as const, pose: 'armsUp' as const },
  ];
  for (const p of people) {
    const a = randomAppearance(p.g);
    const q = iso(p.tx, p.ty);
    const left = ((560 + q.x * 1.55) / 1120) * 100;
    const top = ((170 + q.y * 1.55) / 700) * 100;
    const img = h('img', { alt: '', src: `data:image/svg+xml;utf8,${encodeURIComponent(avatarSVG(a, { stage: p.s, pose: p.pose, mood: 90 }))}`, style: `position:absolute;left:${left}%;top:${top}%;width:${p.s === 'enfant' ? 7 : 8}%;transform:translate(-50%,-97%);filter:drop-shadow(0 3px 2px rgba(0,0,0,.25))` });
    wrap.append(img);
  }
  return wrap;
}

export function landingScreen(el: HTMLElement) {
  const features = [
    ['🧑‍🤝‍🧑', 'Créez votre famille', 'Prénom, âge, coiffure, couleurs, vêtements, goûts… autant de membres que vous voulez.'],
    ['🔨', 'Construisez vos rêves', 'Murs, sols, portes, étages, sous-sol, grenier et garage, avec un petit budget.'],
    ['🛋️', 'Décorez', 'Des dizaines de meubles et un catalogue qui se débloque au fil de votre réussite.'],
    ['💼', 'Travaillez', 'Douze carrières, des promotions, et des compétences à faire grandir.'],
    ['💞', 'Vivez', 'Amitiés, amours, voisins, animaux et même une belle voiture pour finir !'],
    ['📱', 'Sur mobile', 'Pensé pour le doigt : roue d’actions, zoom à deux doigts, sauvegarde en ligne.'],
  ];
  el.append(
    h('div', { class: 'page' },
      h('div', { class: 'wrap landing' },
        h('h1', { class: 'logo' }, 'Les Sam', h('span', {}, "'s")),
        h('p', { class: 'tagline' }, 'La vie de quartier à Balouville, au creux de votre main.'),
        heroScene(),
        h('button', { class: 'btn sun big', onclick: () => (session.token ? nav.saves() : nav.login()), 'data-testid': 'play' }, '▶  Jouer'),
        h('div', { class: 'features' }, features.map(([e, t, d]) => h('div', { class: 'feature' }, h('span', { class: 'emo' }, e), h('b', {}, t), d))),
        h('p', { class: 'footer-note' }, 'Le temps s’arrête quand vous fermez le jeu : vos Sam’s vous attendent.'),
      ),
    ),
  );
}
