// Génération procédurale des personnages en SVG (création de sim, portraits et sprites du jeu).
import { sanitizeAppearance, safeColor, type Appearance, type AgeStage, type Gender } from '@sams/shared';

export type Pose = 'stand' | 'walkA' | 'walkB' | 'sit' | 'sleep' | 'armsUp' | 'work' | 'talk' | 'wave' | 'sad';

export interface AvatarOpts {
  pose?: Pose;
  stage?: AgeStage;
  gender?: Gender;
  mood?: number;
  /** vu de dos */
  back?: boolean;
  /** bouche ouverte (parole) */
  open?: boolean;
}

function shade(hex: string, amt: number) {
  const n = parseInt(hex.replace('#', ''), 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  if (amt < 0) {
    r = Math.round(r * (1 + amt));
    g = Math.round(g * (1 + amt));
    b = Math.round(b * (1 + amt));
  } else {
    r = Math.round(r + (255 - r) * amt);
    g = Math.round(g + (255 - g) * amt);
    b = Math.round(b + (255 - b) * amt);
  }
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}
export { shade };

const OUT = '#2a2230';

function hairBack(style: string, c: string, cx: number, cy: number) {
  const d = shade(c, -0.25);
  switch (style) {
    case 'long':
      return `<path d="M${cx - 27} ${cy - 4} Q${cx - 30} ${cy + 40} ${cx - 20} ${cy + 46} L${cx + 20} ${cy + 46} Q${cx + 30} ${cy + 40} ${cx + 27} ${cy - 4} Z" fill="${d}" stroke="${OUT}" stroke-width="1.6"/>`;
    case 'carre':
      return `<path d="M${cx - 27} ${cy - 2} Q${cx - 29} ${cy + 22} ${cx - 22} ${cy + 24} L${cx + 22} ${cy + 24} Q${cx + 29} ${cy + 22} ${cx + 27} ${cy - 2} Z" fill="${d}" stroke="${OUT}" stroke-width="1.6"/>`;
    case 'queue':
      return `<path d="M${cx + 18} ${cy - 16} Q${cx + 44} ${cy - 6} ${cx + 30} ${cy + 30} Q${cx + 26} ${cy + 10} ${cx + 14} ${cy - 6} Z" fill="${d}" stroke="${OUT}" stroke-width="1.6"/>`;
    case 'couettes':
      return `<ellipse cx="${cx - 30}" cy="${cy + 6}" rx="8" ry="14" fill="${d}" stroke="${OUT}" stroke-width="1.6"/><ellipse cx="${cx + 30}" cy="${cy + 6}" rx="8" ry="14" fill="${d}" stroke="${OUT}" stroke-width="1.6"/>`;
    case 'afro':
      return `<circle cx="${cx}" cy="${cy - 6}" r="33" fill="${c}" stroke="${OUT}" stroke-width="1.6"/>`;
    case 'tresses':
      return `<g fill="${d}" stroke="${OUT}" stroke-width="1.3">${[0, 1, 2, 3, 4].map((i) => `<ellipse cx="${cx - 24}" cy="${cy + 10 + i * 8}" rx="5" ry="5"/><ellipse cx="${cx + 24}" cy="${cy + 10 + i * 8}" rx="5" ry="5"/>`).join('')}</g>`;
    case 'dreads':
      return `<g fill="${d}" stroke="${OUT}" stroke-width="1.2">${[-26, -20, -14, 14, 20, 26].map((dx) => `<rect x="${cx + dx - 3}" y="${cy - 6}" width="6" height="${34 + (Math.abs(dx) % 7)}" rx="3"/>`).join('')}</g>`;
    case 'frange':
    case 'bob':
      return `<path d="M${cx - 27} ${cy - 2} Q${cx - 30} ${cy + 18} ${cx - 24} ${cy + 20} L${cx + 24} ${cy + 20} Q${cx + 30} ${cy + 18} ${cx + 27} ${cy - 2} Z" fill="${d}" stroke="${OUT}" stroke-width="1.6"/>`;
    case 'mulet':
      return `<path d="M${cx - 20} ${cy + 8} Q${cx - 24} ${cy + 32} ${cx - 14} ${cy + 34} L${cx + 14} ${cy + 34} Q${cx + 24} ${cy + 32} ${cx + 20} ${cy + 8} Z" fill="${d}" stroke="${OUT}" stroke-width="1.6"/>`;
    case 'ondule':
      return `<path d="M${cx - 27} ${cy - 4} Q${cx - 34} ${cy + 10} ${cx - 26} ${cy + 20} Q${cx - 34} ${cy + 32} ${cx - 22} ${cy + 48} L${cx + 22} ${cy + 48} Q${cx + 34} ${cy + 32} ${cx + 26} ${cy + 20} Q${cx + 34} ${cy + 10} ${cx + 27} ${cy - 4} Z" fill="${d}" stroke="${OUT}" stroke-width="1.6"/>`;
    case 'boucles':
      return `<g fill="${d}" stroke="${OUT}" stroke-width="1.4">${[-26, -18, 18, 26].map((dx, i) => `<circle cx="${cx + dx}" cy="${cy + 8 + (i % 2) * 6}" r="8"/>`).join('')}</g>`;
    default:
      return '';
  }
}

function hairFront(style: string, c: string, cx: number, cy: number) {
  const hl = shade(c, 0.25);
  const top = `M${cx - 25} ${cy - 2} Q${cx - 26} ${cy - 30} ${cx} ${cy - 30} Q${cx + 26} ${cy - 30} ${cx + 25} ${cy - 2}`;
  switch (style) {
    case 'chauve':
      return `<path d="M${cx - 10} ${cy - 22} Q${cx} ${cy - 26} ${cx + 8} ${cy - 22}" stroke="#ffffff" stroke-opacity=".5" stroke-width="3" fill="none"/>`;
    case 'rase':
      return `<path d="${top} Q${cx + 20} ${cy - 18} ${cx} ${cy - 20} Q${cx - 20} ${cy - 18} ${cx - 25} ${cy - 2} Z" fill="${c}" fill-opacity=".85" stroke="${OUT}" stroke-width="1.4"/>`;
    case 'court':
      return `<path d="${top} Q${cx + 22} ${cy - 14} ${cx + 8} ${cy - 16} Q${cx - 6} ${cy - 10} ${cx - 25} ${cy - 2} Z" fill="${c}" stroke="${OUT}" stroke-width="1.6"/><path d="M${cx - 6} ${cy - 24} Q${cx + 6} ${cy - 27} ${cx + 14} ${cy - 22}" stroke="${hl}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    case 'meche':
      return `<path d="${top} Q${cx + 24} ${cy - 8} ${cx + 12} ${cy - 12} Q${cx - 8} ${cy - 2} ${cx - 22} ${cy + 6} Q${cx - 27} ${cy} ${cx - 25} ${cy - 2} Z" fill="${c}" stroke="${OUT}" stroke-width="1.6"/><path d="M${cx - 4} ${cy - 24} Q${cx + 8} ${cy - 27} ${cx + 16} ${cy - 20}" stroke="${hl}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    case 'crete':
      return `<path d="M${cx - 6} ${cy - 22} L${cx - 4} ${cy - 44} L${cx + 2} ${cy - 30} L${cx + 6} ${cy - 46} L${cx + 9} ${cy - 22} Z" fill="${c}" stroke="${OUT}" stroke-width="1.6"/><path d="${top} Q${cx + 20} ${cy - 20} ${cx} ${cy - 22} Q${cx - 20} ${cy - 20} ${cx - 25} ${cy - 2} Z" fill="${shade(c, -0.3)}" fill-opacity=".5"/>`;
    case 'afro':
      return `<path d="M${cx - 24} ${cy - 6} Q${cx} ${cy - 22} ${cx + 24} ${cy - 6} Q${cx + 26} ${cy - 30} ${cx} ${cy - 34} Q${cx - 26} ${cy - 30} ${cx - 24} ${cy - 6} Z" fill="${c}"/><g fill="${hl}" opacity=".5"><circle cx="${cx - 12}" cy="${cy - 28}" r="3"/><circle cx="${cx + 10}" cy="${cy - 30}" r="3"/><circle cx="${cx + 22}" cy="${cy - 16}" r="2.5"/></g>`;
    case 'chignon':
      return `<circle cx="${cx}" cy="${cy - 32}" r="10" fill="${c}" stroke="${OUT}" stroke-width="1.6"/><path d="${top} Q${cx + 18} ${cy - 18} ${cx} ${cy - 20} Q${cx - 18} ${cy - 18} ${cx - 25} ${cy - 2} Z" fill="${c}" stroke="${OUT}" stroke-width="1.6"/>`;
    case 'boucles':
      return `<g fill="${c}" stroke="${OUT}" stroke-width="1.4">${[-20, -10, 0, 10, 20].map((dx, i) => `<circle cx="${cx + dx}" cy="${cy - 22 + Math.abs(dx) * 0.35 - (i % 2) * 3}" r="9"/>`).join('')}<circle cx="${cx - 24}" cy="${cy - 6}" r="7"/><circle cx="${cx + 24}" cy="${cy - 6}" r="7"/></g>`;
    case 'frange':
      return `<path d="${top} L${cx + 24} ${cy - 8} L${cx - 24} ${cy - 8} Z" fill="${c}" stroke="${OUT}" stroke-width="1.6"/><path d="M${cx - 6} ${cy - 25} Q${cx + 6} ${cy - 28} ${cx + 14} ${cy - 22}" stroke="${hl}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    case 'banane':
      return `<path d="${top} Q${cx + 20} ${cy - 18} ${cx} ${cy - 20} Q${cx - 20} ${cy - 18} ${cx - 25} ${cy - 2} Z" fill="${c}" stroke="${OUT}" stroke-width="1.6"/><path d="M${cx - 18} ${cy - 22} Q${cx - 10} ${cy - 46} ${cx + 16} ${cy - 38} Q${cx + 22} ${cy - 30} ${cx + 12} ${cy - 24} Z" fill="${c}" stroke="${OUT}" stroke-width="1.6"/><path d="M${cx - 8} ${cy - 36} Q${cx + 4} ${cy - 42} ${cx + 12} ${cy - 34}" stroke="${hl}" stroke-width="3" fill="none"/>`;
    case 'pixie':
      return `<path d="${top} Q${cx + 26} ${cy - 6} ${cx + 14} ${cy - 8} Q${cx} ${cy - 18} ${cx - 16} ${cy - 10} Q${cx - 26} ${cy - 4} ${cx - 25} ${cy - 2} Z" fill="${c}" stroke="${OUT}" stroke-width="1.6"/>`;
    case 'haut':
      return `<circle cx="${cx}" cy="${cy - 36}" r="9" fill="${c}" stroke="${OUT}" stroke-width="1.6"/><path d="${top} Q${cx + 18} ${cy - 20} ${cx} ${cy - 22} Q${cx - 18} ${cy - 20} ${cx - 25} ${cy - 2} Z" fill="${c}" stroke="${OUT}" stroke-width="1.6"/>`;
    case 'macarons':
      return `<circle cx="${cx - 18}" cy="${cy - 28}" r="9" fill="${c}" stroke="${OUT}" stroke-width="1.6"/><circle cx="${cx + 18}" cy="${cy - 28}" r="9" fill="${c}" stroke="${OUT}" stroke-width="1.6"/><path d="${top} Q${cx + 18} ${cy - 18} ${cx} ${cy - 20} Q${cx - 18} ${cy - 18} ${cx - 25} ${cy - 2} Z" fill="${c}" stroke="${OUT}" stroke-width="1.6"/>`;
    case 'dreads':
      return `<path d="${top} Q${cx + 18} ${cy - 18} ${cx} ${cy - 20} Q${cx - 18} ${cy - 18} ${cx - 25} ${cy - 2} Z" fill="${c}" stroke="${OUT}" stroke-width="1.6"/>${[-14, -5, 5, 14].map((dx) => `<rect x="${cx + dx - 3}" y="${cy - 26}" width="6" height="16" rx="3" fill="${c}" stroke="${OUT}" stroke-width="1.2"/>`).join('')}`;
    case 'mulet':
      return `<path d="${top} Q${cx + 22} ${cy - 14} ${cx + 8} ${cy - 16} Q${cx - 6} ${cy - 10} ${cx - 25} ${cy - 2} Z" fill="${c}" stroke="${OUT}" stroke-width="1.6"/>`;
    default:
      // long, carre, queue, couettes : frange
      return `<path d="${top} Q${cx + 18} ${cy - 12} ${cx + 4} ${cy - 18} Q${cx - 4} ${cy - 8} ${cx - 25} ${cy - 2} Z" fill="${c}" stroke="${OUT}" stroke-width="1.6"/><path d="M${cx - 8} ${cy - 25} Q${cx + 4} ${cy - 28} ${cx + 14} ${cy - 22}" stroke="${hl}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  }
}

function accessoryFront(acc: string, cx: number, cy: number, hair: string) {
  switch (acc) {
    case 'lunettes':
      return `<g fill="rgba(200,230,255,.35)" stroke="${OUT}" stroke-width="2"><circle cx="${cx - 9}" cy="${cy + 4}" r="7"/><circle cx="${cx + 9}" cy="${cy + 4}" r="7"/><path d="M${cx - 2} ${cy + 4} L${cx + 2} ${cy + 4}" fill="none"/></g>`;
    case 'casquette':
      return `<path d="M${cx - 25} ${cy - 10} Q${cx - 24} ${cy - 34} ${cx} ${cy - 34} Q${cx + 24} ${cy - 34} ${cx + 25} ${cy - 10} Z" fill="#e63946" stroke="${OUT}" stroke-width="1.6"/><path d="M${cx - 4} ${cy - 12} Q${cx + 20} ${cy - 16} ${cx + 36} ${cy - 8} L${cx + 26} ${cy - 4} Q${cx + 10} ${cy - 8} ${cx - 4} ${cy - 8} Z" fill="#b52a35" stroke="${OUT}" stroke-width="1.4"/>`;
    case 'bonnet':
      return `<path d="M${cx - 26} ${cy - 8} Q${cx - 24} ${cy - 38} ${cx} ${cy - 38} Q${cx + 24} ${cy - 38} ${cx + 26} ${cy - 8} Z" fill="#3a86ff" stroke="${OUT}" stroke-width="1.6"/><rect x="${cx - 27}" y="${cy - 12}" width="54" height="8" rx="4" fill="#2a66cc" stroke="${OUT}" stroke-width="1.4"/><circle cx="${cx}" cy="${cy - 40}" r="6" fill="#fff" stroke="${OUT}" stroke-width="1.4"/>`;
    case 'noeud':
      return `<g transform="translate(${cx + 16} ${cy - 24})"><path d="M0 0 L-10 -7 L-10 7 Z M0 0 L10 -7 L10 7 Z" fill="#ef476f" stroke="${OUT}" stroke-width="1.4"/><circle r="3" fill="#c22f55"/></g>`;
    case 'barbe':
      return `<path d="M${cx - 20} ${cy + 6} Q${cx - 20} ${cy + 28} ${cx} ${cy + 30} Q${cx + 20} ${cy + 28} ${cx + 20} ${cy + 6} Q${cx + 12} ${cy + 18} ${cx} ${cy + 18} Q${cx - 12} ${cy + 18} ${cx - 20} ${cy + 6} Z" fill="${hair}" stroke="${OUT}" stroke-width="1.4"/>`;
    case 'moustache':
      return `<path d="M${cx - 10} ${cy + 15} Q${cx - 4} ${cy + 10} ${cx} ${cy + 13} Q${cx + 4} ${cy + 10} ${cx + 10} ${cy + 15} Q${cx} ${cy + 17} ${cx - 10} ${cy + 15} Z" fill="${hair}" stroke="${OUT}" stroke-width="1.2"/>`;
    case 'chapeau':
      return `<ellipse cx="${cx}" cy="${cy - 14}" rx="38" ry="8" fill="#a0522d" stroke="${OUT}" stroke-width="1.6"/><path d="M${cx - 20} ${cy - 14} Q${cx - 20} ${cy - 40} ${cx} ${cy - 40} Q${cx + 20} ${cy - 40} ${cx + 20} ${cy - 14} Z" fill="#a0522d" stroke="${OUT}" stroke-width="1.6"/><rect x="${cx - 20}" y="${cy - 20}" width="40" height="5" fill="#2b2d42"/>`;
    case 'couronne':
      return `<path d="M${cx - 18} ${cy - 22} L${cx - 18} ${cy - 40} L${cx - 9} ${cy - 30} L${cx} ${cy - 44} L${cx + 9} ${cy - 30} L${cx + 18} ${cy - 40} L${cx + 18} ${cy - 22} Z" fill="#ffd166" stroke="${OUT}" stroke-width="1.6"/><circle cx="${cx}" cy="${cy - 28}" r="3" fill="#e63946"/>`;
    case 'echarpe':
      return `<path d="M${cx - 18} ${cy + 22} Q${cx} ${cy + 32} ${cx + 18} ${cy + 22} L${cx + 18} ${cy + 30} Q${cx} ${cy + 40} ${cx - 18} ${cy + 30} Z" fill="#e63946" stroke="${OUT}" stroke-width="1.4"/><rect x="${cx + 6}" y="${cy + 30}" width="8" height="20" rx="2" fill="#e63946" stroke="${OUT}" stroke-width="1.4"/>`;
    case 'collier':
      return `<path d="M${cx - 12} ${cy + 26} Q${cx} ${cy + 36} ${cx + 12} ${cy + 26}" stroke="#ffd166" stroke-width="2.2" fill="none"/><circle cx="${cx}" cy="${cy + 34}" r="3" fill="#7fc8f8" stroke="${OUT}" stroke-width="1"/>`;
    case 'bandana':
      return `<path d="M${cx - 26} ${cy - 10} Q${cx} ${cy - 22} ${cx + 26} ${cy - 10} L${cx + 25} ${cy - 4} Q${cx} ${cy - 15} ${cx - 25} ${cy - 4} Z" fill="#e63946" stroke="${OUT}" stroke-width="1.4"/><circle cx="${cx - 8}" cy="${cy - 12}" r="1.5" fill="#fff"/><circle cx="${cx + 8}" cy="${cy - 12}" r="1.5" fill="#fff"/>`;
    case 'casque':
      return `<path d="M${cx - 27} ${cy + 4} Q${cx - 30} ${cy - 34} ${cx} ${cy - 34} Q${cx + 30} ${cy - 34} ${cx + 27} ${cy + 4}" stroke="#2b2d42" stroke-width="4" fill="none"/><rect x="${cx - 32}" y="${cy - 2}" width="9" height="14" rx="4" fill="#ef476f" stroke="${OUT}" stroke-width="1.4"/><rect x="${cx + 23}" y="${cy - 2}" width="9" height="14" rx="4" fill="#ef476f" stroke="${OUT}" stroke-width="1.4"/>`;
    case 'rousseur':
      return `<g fill="#b5651d" opacity=".55">${[[-16, 9], [-12, 12], [-19, 13], [16, 9], [12, 12], [19, 13], [-3, 8], [3, 8]].map(([dx, dy]) => `<circle cx="${cx + dx}" cy="${cy + dy}" r="1.2"/>`).join('')}</g>`;
    case 'monocle':
      return `<circle cx="${cx + 9}" cy="${cy + 4}" r="7" fill="rgba(200,230,255,.3)" stroke="#d4af37" stroke-width="2"/><path d="M${cx + 15} ${cy + 8} Q${cx + 22} ${cy + 20} ${cx + 16} ${cy + 30}" stroke="#d4af37" stroke-width="1.2" fill="none"/>`;
    case 'boucles':
      return `<circle cx="${cx - 24}" cy="${cy + 12}" r="3" fill="#ffd166" stroke="${OUT}" stroke-width="1"/><circle cx="${cx + 24}" cy="${cy + 12}" r="3" fill="#ffd166" stroke="${OUT}" stroke-width="1"/>`;
    default:
      return '';
  }
}

/** SVG complet d'un sim (viewBox 0 0 100 170) */
export function avatarSVG(raw: Appearance, o: AvatarOpts = {}): string {
  // défense en profondeur : rien d'inattendu n'entre dans le SVG
  const a = sanitizeAppearance(raw);
  const pose = o.pose ?? 'stand';
  const stage = o.stage ?? 'adulte';
  const mood = o.mood ?? 70;
  const skin = a.skin;
  const skinD = shade(skin, -0.18);
  const top = a.topColor;
  const topD = shade(top, -0.22);
  const bot = a.bottomColor;
  const botD = shade(bot, -0.22);
  const W = a.weight;
  const H = a.height;
  // proportions selon l'âge
  const kid = stage === 'enfant' || stage === 'bebe';
  const headR = stage === 'bebe' ? 30 : kid ? 27 : stage === 'ado' ? 25 : 24;
  const torsoH = (stage === 'bebe' ? 22 : kid ? 26 : stage === 'ado' ? 32 : 36) * H;
  const legH = (stage === 'bebe' ? 16 : kid ? 26 : stage === 'ado' ? 36 : 40) * H;
  const torsoW = (kid ? 26 : 30) * W;
  const cx = 50;
  const ground = 164;
  const sitDrop = pose === 'sit' ? legH * 0.55 : 0;
  const hipY = ground - 6 - legH + sitDrop;
  const shoulderY = hipY - torsoH;
  const headCy = shoulderY - headR + 4 + (stage === 'senior' ? 2 : 0);
  const legW = 9 * Math.sqrt(W) * (a.bottom === 'legging' || a.bottom === 'slim' ? 0.85 : a.bottom === 'cargo' ? 1.1 : 1);
  const robe = a.top === 'robe';
  const showLegsSkin = a.bottom === 'short' || a.bottom === 'jupe' || robe;
  const legScale = a.bottom === 'legging' || a.bottom === 'slim' ? 0.82 : a.bottom === 'cargo' ? 1.12 : 1;

  // jambes
  let legAngleL = 0;
  let legAngleR = 0;
  if (pose === 'walkA') {
    legAngleL = 16;
    legAngleR = -16;
  } else if (pose === 'walkB') {
    legAngleL = -16;
    legAngleR = 16;
  }
  const legPath = (side: number, angle: number) => {
    const x = cx + side * (torsoW / 2 - legW / 2 - 1);
    if (pose === 'sit') {
      // cuisse vers l'avant (vue 3/4) + tibia vers le bas
      const kneeX = x + 14;
      const kneeY = hipY + 6;
      return `<g><path d="M${x - legW / 2} ${hipY - 2} L${kneeX + legW / 2} ${kneeY - legW / 2} L${kneeX + legW / 2} ${kneeY + legW / 2} L${x - legW / 2} ${hipY + legW} Z" fill="${showLegsSkin && a.bottom !== 'jean' ? skin : bot}" stroke="${OUT}" stroke-width="1.6"/>
        <rect x="${kneeX - legW / 2 + 2}" y="${kneeY}" width="${legW}" height="${legH * 0.5}" rx="4" fill="${a.bottom === 'short' || a.bottom === 'jupe' || robe ? skin : botD}" stroke="${OUT}" stroke-width="1.6"/>
        <ellipse cx="${kneeX + 4}" cy="${kneeY + legH * 0.5 + 2}" rx="${legW * 0.8}" ry="4.5" fill="${a.shoesColor}" stroke="${OUT}" stroke-width="1.6"/></g>`;
    }
    const upperCol = a.bottom === 'short' ? bot : showLegsSkin ? skin : side < 0 ? bot : botD;
    const lowerCol = showLegsSkin ? skin : side < 0 ? bot : botD;
    const short = a.bottom === 'short' ? legH * 0.4 : 0;
    const pc = a.bottom === 'pantacourt' ? `<rect x="${x - legW / 2}" y="${hipY + legH * 0.68}" width="${legW}" height="${legH * 0.28}" rx="3" fill="${skin}" stroke="${OUT}" stroke-width="1.4"/>` : '';
    const cargo = a.bottom === 'cargo' ? `<rect x="${x - legW / 2 + 1}" y="${hipY + legH * 0.38}" width="${legW - 2}" height="${legH * 0.18}" rx="2" fill="${botD}" stroke="${OUT}" stroke-width="1"/>` : '';
    return `<g transform="rotate(${angle} ${x} ${hipY})">
      <rect x="${x - legW / 2}" y="${hipY - 2}" width="${legW}" height="${legH}" rx="${legW / 2.2}" fill="${lowerCol}" stroke="${OUT}" stroke-width="1.6"/>
      ${pc}${cargo}
      ${short ? `<rect x="${x - legW / 2 - 1}" y="${hipY - 2}" width="${legW + 2}" height="${short}" rx="3" fill="${upperCol}" stroke="${OUT}" stroke-width="1.6"/>` : ''}
      <path d="M${x - legW / 2 - 2} ${hipY + legH - 3} Q${x - legW / 2 - 2} ${hipY + legH + 5} ${x + legW / 2 + 5} ${hipY + legH + 4} Q${x + legW / 2 + 4} ${hipY + legH - 4} ${x + legW / 2} ${hipY + legH - 4} Z" fill="${a.shoesColor}" stroke="${OUT}" stroke-width="1.6"/>
    </g>`;
  };

  // bras
  const armW = 7.5 * Math.sqrt(W);
  const armL = torsoH * 0.95 + 2;
  let aL = 8;
  let aR = -8;
  switch (pose) {
    case 'walkA': aL = -20; aR = 20; break;
    case 'walkB': aL = 20; aR = -20; break;
    case 'armsUp': aL = 150; aR = -150; break;
    case 'work': aL = 10; aR = -70; break;
    case 'talk': aL = 8; aR = -45; break;
    case 'wave': aL = 8; aR = -160; break;
    case 'sit': aL = -30; aR = 30; break;
    case 'sad': aL = 4; aR = -4; break;
  }
  const longSleeve = ['chemise', 'pull', 'veste', 'sweat', 'costume', 'mariniere', 'kimono', 'doudoune', 'carreaux'].includes(a.top);
  const sleeveless = a.top === 'debardeur';
  const armPath = (side: number, angle: number) => {
    const sx = cx + side * (torsoW / 2 - 1);
    const sy = shoulderY + 5;
    const sleeveLen = sleeveless ? 0 : longSleeve ? armL - 4 : armL * 0.4;
    const col = side < 0 ? top : topD;
    return `<g transform="rotate(${angle} ${sx} ${sy})">
      <rect x="${sx - armW / 2}" y="${sy - 3}" width="${armW}" height="${armL}" rx="${armW / 2}" fill="${skin}" stroke="${OUT}" stroke-width="1.6"/>
      ${sleeveLen ? `<rect x="${sx - armW / 2 - 1}" y="${sy - 4}" width="${armW + 2}" height="${sleeveLen}" rx="${armW / 2}" fill="${col}" stroke="${OUT}" stroke-width="1.6"/>` : ''}
      <circle cx="${sx}" cy="${sy + armL - 1}" r="${armW / 2 + 1}" fill="${skin}" stroke="${OUT}" stroke-width="1.6"/>
    </g>`;
  };

  // torse
  const tTop = shoulderY;
  const tBot = hipY + 2;
  const robeLen = robe ? legH * 0.55 : 0;
  const torso = robe
    ? `<path d="M${cx - torsoW / 2} ${tTop + 4} Q${cx} ${tTop - 3} ${cx + torsoW / 2} ${tTop + 4} L${cx + torsoW / 2 + 9} ${tBot + robeLen} Q${cx} ${tBot + robeLen + 5} ${cx - torsoW / 2 - 9} ${tBot + robeLen} Z" fill="${top}" stroke="${OUT}" stroke-width="1.8"/><path d="M${cx + 4} ${tTop + 6} L${cx + torsoW / 2 + 8} ${tBot + robeLen}" stroke="${topD}" stroke-width="6" opacity=".6"/>`
    : `<path d="M${cx - torsoW / 2} ${tTop + 4} Q${cx} ${tTop - 3} ${cx + torsoW / 2} ${tTop + 4} L${cx + torsoW / 2 + 1} ${tBot} Q${cx} ${tBot + 3} ${cx - torsoW / 2 - 1} ${tBot} Z" fill="${top}" stroke="${OUT}" stroke-width="1.8"/>
       <path d="M${cx + torsoW / 2 - 7} ${tTop + 4} L${cx + torsoW / 2 + 1} ${tBot}" stroke="${topD}" stroke-width="7" opacity=".55"/>
       ${a.bottom === 'jupe-longue' ? `<path d="M${cx - torsoW / 2 - 1} ${tBot - 4} L${cx + torsoW / 2 + 1} ${tBot - 4} L${cx + torsoW / 2 + 10} ${tBot + legH * 0.92} Q${cx} ${tBot + legH * 0.98} ${cx - torsoW / 2 - 10} ${tBot + legH * 0.92} Z" fill="${bot}" stroke="${OUT}" stroke-width="1.6"/>` : ''}
       ${a.bottom === 'jupe' ? `<path d="M${cx - torsoW / 2 - 1} ${tBot - 4} L${cx + torsoW / 2 + 1} ${tBot - 4} L${cx + torsoW / 2 + 8} ${tBot + legH * 0.38} Q${cx} ${tBot + legH * 0.42} ${cx - torsoW / 2 - 8} ${tBot + legH * 0.38} Z" fill="${bot}" stroke="${OUT}" stroke-width="1.6"/>` : `<rect x="${cx - torsoW / 2 - 1}" y="${tBot - 5}" width="${torsoW + 2}" height="7" rx="2" fill="${a.bottom === 'short' ? bot : botD}" stroke="${OUT}" stroke-width="1.4"/>`}`;
  const details: string[] = [];
  if (a.top === 'chemise' || a.top === 'costume') {
    details.push(`<path d="M${cx} ${tTop + 2} L${cx} ${tBot - 6}" stroke="${topD}" stroke-width="1.6"/>`);
    details.push(`<path d="M${cx - 7} ${tTop + 1} L${cx} ${tTop + 9} L${cx + 7} ${tTop + 1}" fill="#fff" stroke="${OUT}" stroke-width="1.3"/>`);
    if (a.top === 'costume') details.push(`<path d="M${cx} ${tTop + 9} L${cx - 2} ${tTop + 22} L${cx} ${tTop + 26} L${cx + 2} ${tTop + 22} Z" fill="#c1121f" stroke="${OUT}" stroke-width="1"/>`);
  }
  if (a.top === 'sweat') details.push(`<path d="M${cx - 12} ${tTop + 2} Q${cx} ${tTop + 14} ${cx + 12} ${tTop + 2}" fill="none" stroke="${topD}" stroke-width="3"/><rect x="${cx - 9}" y="${tBot - 18}" width="18" height="8" rx="3" fill="${topD}" opacity=".6"/>`);
  if (a.top === 'veste') details.push(`<path d="M${cx} ${tTop + 4} L${cx} ${tBot - 4}" stroke="${OUT}" stroke-width="1.4"/><circle cx="${cx + 3}" cy="${tTop + 14}" r="1.6" fill="${OUT}"/><circle cx="${cx + 3}" cy="${tTop + 24}" r="1.6" fill="${OUT}"/>`);
  if (a.top === 'tshirt' || a.top === 'debardeur') details.push(`<path d="M${cx - 7} ${tTop + 1} Q${cx} ${tTop + 8} ${cx + 7} ${tTop + 1}" fill="${skin}" stroke="${OUT}" stroke-width="1.3"/>`);
  if (a.top === 'polo') details.push(`<path d="M${cx - 8} ${tTop + 1} L${cx - 2} ${tTop + 8} L${cx - 9} ${tTop + 7} Z M${cx + 8} ${tTop + 1} L${cx + 2} ${tTop + 8} L${cx + 9} ${tTop + 7} Z" fill="${topD}" stroke="${OUT}" stroke-width="1"/><circle cx="${cx}" cy="${tTop + 12}" r="1.4" fill="${OUT}"/><circle cx="${cx}" cy="${tTop + 17}" r="1.4" fill="${OUT}"/>`);
  if (a.top === 'mariniere') for (let i = 0; i < 5; i++) details.push(`<rect x="${cx - torsoW / 2 + 1}" y="${tTop + 6 + i * 6}" width="${torsoW - 2}" height="2.6" fill="#1d3557" opacity=".85"/>`);
  if (a.top === 'hawaienne') details.push(`<g fill="#fff" opacity=".85">${[[-8, 10], [6, 14], [-4, 22], [9, 26], [-10, 28]].map(([dx, dy]) => `<circle cx="${cx + dx}" cy="${tTop + dy}" r="2.6"/>`).join('')}</g><path d="M${cx - 7} ${tTop + 1} L${cx} ${tTop + 10} L${cx + 7} ${tTop + 1}" fill="${topD}" stroke="${OUT}" stroke-width="1.2"/>`);
  if (a.top === 'salopette') details.push(`<rect x="${cx - torsoW / 2 + 4}" y="${tTop + 12}" width="${torsoW - 8}" height="${tBot - tTop - 12}" rx="2" fill="${bot}" stroke="${OUT}" stroke-width="1.4"/><path d="M${cx - torsoW / 2 + 5} ${tTop + 13} L${cx - torsoW / 2 + 7} ${tTop + 2} M${cx + torsoW / 2 - 5} ${tTop + 13} L${cx + torsoW / 2 - 7} ${tTop + 2}" stroke="${bot}" stroke-width="3.5"/><circle cx="${cx - torsoW / 2 + 7}" cy="${tTop + 14}" r="1.6" fill="#ffd166"/><circle cx="${cx + torsoW / 2 - 7}" cy="${tTop + 14}" r="1.6" fill="#ffd166"/>`);
  if (a.top === 'kimono') details.push(`<path d="M${cx - 9} ${tTop + 1} L${cx + 6} ${tTop + 22}" stroke="${topD}" stroke-width="3"/><rect x="${cx - torsoW / 2}" y="${tTop + 20}" width="${torsoW}" height="6" fill="#c1121f" stroke="${OUT}" stroke-width="1"/>`);
  if (a.top === 'doudoune') details.push(`${[8, 16, 24].map((dy) => `<path d="M${cx - torsoW / 2 + 1} ${tTop + dy} Q${cx} ${tTop + dy + 3} ${cx + torsoW / 2 - 1} ${tTop + dy}" stroke="${topD}" stroke-width="2" fill="none"/>`).join('')}<rect x="${cx - 9}" y="${tTop - 2}" width="18" height="6" rx="3" fill="${topD}" stroke="${OUT}" stroke-width="1"/>`);
  if (a.top === 'blouse') details.push(`<path d="M${cx - 11} ${tTop + 1} Q${cx - 6} ${tTop + 7} ${cx} ${tTop + 3} Q${cx + 6} ${tTop + 7} ${cx + 11} ${tTop + 1}" fill="#fff" stroke="${OUT}" stroke-width="1.2"/>`);
  if (a.top === 'carreaux') details.push(`<g stroke="${topD}" stroke-width="2" opacity=".8">${[6, 13, 20, 27].map((dy) => `<path d="M${cx - torsoW / 2 + 1} ${tTop + dy} L${cx + torsoW / 2 - 1} ${tTop + dy}"/>`).join('')}${[-8, 0, 8].map((dx) => `<path d="M${cx + dx} ${tTop + 3} L${cx + dx} ${tBot - 4}"/>`).join('')}</g>`);
  if (a.top === 'pull') details.push(`<path d="M${cx - torsoW / 2 + 2} ${tTop + 14} L${cx + torsoW / 2 - 2} ${tTop + 14} M${cx - torsoW / 2 + 2} ${tTop + 20} L${cx + torsoW / 2 - 2} ${tTop + 20}" stroke="${topD}" stroke-width="2" opacity=".7"/>`);

  // tête
  const hcx = cx;
  const hcy = headCy;
  const eyesClosed = pose === 'sleep';
  const eyeY = hcy + 4;
  const eyes = eyesClosed
    ? `<path d="M${hcx - 13} ${eyeY} Q${hcx - 9} ${eyeY + 3} ${hcx - 5} ${eyeY}" stroke="${OUT}" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M${hcx + 5} ${eyeY} Q${hcx + 9} ${eyeY + 3} ${hcx + 13} ${eyeY}" stroke="${OUT}" stroke-width="2" fill="none" stroke-linecap="round"/>`
    : `<g><ellipse cx="${hcx - 9}" cy="${eyeY}" rx="5" ry="6" fill="#fff" stroke="${OUT}" stroke-width="1.2"/><ellipse cx="${hcx + 9}" cy="${eyeY}" rx="5" ry="6" fill="#fff" stroke="${OUT}" stroke-width="1.2"/>
       <circle cx="${hcx - 8}" cy="${eyeY + 1}" r="3.4" fill="${a.eyeColor}"/><circle cx="${hcx + 10}" cy="${eyeY + 1}" r="3.4" fill="${a.eyeColor}"/>
       <circle cx="${hcx - 8}" cy="${eyeY + 1}" r="1.6" fill="#111"/><circle cx="${hcx + 10}" cy="${eyeY + 1}" r="1.6" fill="#111"/>
       <circle cx="${hcx - 7}" cy="${eyeY - 1}" r="1.1" fill="#fff"/><circle cx="${hcx + 11}" cy="${eyeY - 1}" r="1.1" fill="#fff"/></g>`;
  const browCol = a.hairStyle === 'chauve' ? skinD : shade(a.hairColor, -0.2);
  const sadBrow = mood < 30 || pose === 'sad';
  const brows = `<path d="M${hcx - 14} ${eyeY - 9 + (sadBrow ? 2 : 0)} Q${hcx - 9} ${eyeY - 12} ${hcx - 4} ${eyeY - 9 - (sadBrow ? 2 : 0)}" stroke="${browCol}" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M${hcx + 4} ${eyeY - 9 - (sadBrow ? 2 : 0)} Q${hcx + 9} ${eyeY - 12} ${hcx + 14} ${eyeY - 9 + (sadBrow ? 2 : 0)}" stroke="${browCol}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  const my = hcy + 15;
  let mouth: string;
  if (o.open || pose === 'talk') mouth = `<ellipse cx="${hcx}" cy="${my}" rx="4.5" ry="3.6" fill="#7a2e2e" stroke="${OUT}" stroke-width="1.2"/>`;
  else if (eyesClosed) mouth = `<path d="M${hcx - 3} ${my} Q${hcx} ${my + 1.5} ${hcx + 3} ${my}" stroke="${OUT}" stroke-width="1.6" fill="none"/>`;
  else if (mood >= 60) mouth = `<path d="M${hcx - 7} ${my - 2} Q${hcx} ${my + 6} ${hcx + 7} ${my - 2}" stroke="${OUT}" stroke-width="2" fill="#fff" stroke-linejoin="round"/>`;
  else if (mood >= 35) mouth = `<path d="M${hcx - 5} ${my} Q${hcx} ${my + 2} ${hcx + 5} ${my}" stroke="${OUT}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  else mouth = `<path d="M${hcx - 6} ${my + 3} Q${hcx} ${my - 3} ${hcx + 6} ${my + 3}" stroke="${OUT}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  const wrinkles = stage === 'senior' ? `<path d="M${hcx - 18} ${eyeY + 2} l-3 2 M${hcx + 18} ${eyeY + 2} l3 2 M${hcx - 6} ${hcy - 14} q6 -2 12 0" stroke="${skinD}" stroke-width="1.4" fill="none"/>` : '';
  const head = `
    <ellipse cx="${hcx - headR + 1}" cy="${hcy + 5}" rx="4.5" ry="6" fill="${skin}" stroke="${OUT}" stroke-width="1.6"/>
    <ellipse cx="${hcx + headR - 1}" cy="${hcy + 5}" rx="4.5" ry="6" fill="${skin}" stroke="${OUT}" stroke-width="1.6"/>
    <ellipse cx="${hcx}" cy="${hcy}" rx="${headR}" ry="${headR * 1.02}" fill="${skin}" stroke="${OUT}" stroke-width="1.8"/>
    <ellipse cx="${hcx + headR * 0.45}" cy="${hcy + 6}" rx="${headR * 0.45}" ry="${headR * 0.8}" fill="${skinD}" opacity=".18"/>
    <ellipse cx="${hcx - 15}" cy="${hcy + 12}" rx="4.5" ry="2.6" fill="#ff7b7b" opacity=".35"/><ellipse cx="${hcx + 15}" cy="${hcy + 12}" rx="4.5" ry="2.6" fill="#ff7b7b" opacity=".35"/>
    ${wrinkles}${eyes}${brows}
    <path d="M${hcx - 1} ${eyeY + 6} Q${hcx + 2} ${eyeY + 9} ${hcx - 1} ${eyeY + 10}" stroke="${skinD}" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    ${mouth}`;

  const neck = `<rect x="${cx - 5}" y="${shoulderY - 6}" width="10" height="10" fill="${skinD}" stroke="${OUT}" stroke-width="1.4"/>`;
  const hairC = a.hairColor;
  const backArm = armPath(1, aR);
  const frontArm = armPath(-1, aL);
  const legs = legPath(1, legAngleR) + legPath(-1, legAngleL);
  if (o.back) {
    // vue de dos : pas de visage, chevelure par-dessus
    const bald = a.hairStyle === 'chauve' || a.hairStyle === 'rase';
    const cap = bald ? (a.hairStyle === 'rase' ? `<ellipse cx="${hcx}" cy="${hcy - 2}" rx="${headR - 1}" ry="${headR * 0.92}" fill="${hairC}" fill-opacity=".55"/>` : '')
      : `<path d="M${hcx - headR - 1} ${hcy + 6} Q${hcx - headR - 3} ${hcy - headR - 6} ${hcx} ${hcy - headR - 5} Q${hcx + headR + 3} ${hcy - headR - 6} ${hcx + headR + 1} ${hcy + 6} Q${hcx} ${hcy + 14} ${hcx - headR - 1} ${hcy + 6} Z" fill="${hairC}" stroke="${OUT}" stroke-width="1.6"/>`;
    const backHead = `<ellipse cx="${hcx - headR + 1}" cy="${hcy + 5}" rx="4.5" ry="6" fill="${skin}" stroke="${OUT}" stroke-width="1.6"/><ellipse cx="${hcx + headR - 1}" cy="${hcy + 5}" rx="4.5" ry="6" fill="${skin}" stroke="${OUT}" stroke-width="1.6"/><ellipse cx="${hcx}" cy="${hcy}" rx="${headR}" ry="${headR * 1.02}" fill="${skin}" stroke="${OUT}" stroke-width="1.8"/>`;
    const accBack = ['casquette', 'bonnet', 'noeud'].includes(a.accessory) ? accessoryFront(a.accessory, hcx, hcy, hairC) : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 170">
    ${frontArm}
    ${legs}
    ${torso}
    ${neck}
    ${backArm}
    ${backHead}${cap}
    ${hairBack(a.hairStyle, hairC, hcx, hcy)}
    ${accBack}
  </svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 170">
    ${hairBack(a.hairStyle, hairC, hcx, hcy)}
    ${backArm}
    ${legs}
    ${torso}${details.join('')}
    ${neck}
    ${frontArm}
    ${head}
    ${hairFront(a.hairStyle, hairC, hcx, hcy)}
    ${accessoryFront(a.accessory, hcx, hcy, hairC)}
  </svg>`;
}

/** portrait rond (tête et épaules) */
export function portraitSVG(a: Appearance, stage: AgeStage = 'adulte', mood = 70): string {
  const full = avatarSVG(a, { stage, mood });
  const headR = stage === 'bebe' ? 30 : stage === 'enfant' ? 27 : stage === 'ado' ? 25 : 24;
  // recentrer sur la tête
  const H = a.height;
  const legH = (stage === 'bebe' ? 16 : stage === 'enfant' ? 26 : stage === 'ado' ? 36 : 40) * H;
  const torsoH = (stage === 'bebe' ? 22 : stage === 'enfant' ? 26 : stage === 'ado' ? 32 : 36) * H;
  const hipY = 164 - 6 - legH;
  const headCy = hipY - torsoH - headR + 4;
  const vb = `${50 - 36} ${headCy - 40} 72 72`;
  return full.replace('viewBox="0 0 100 170"', `viewBox="${vb}"`);
}

/** animaux */
export function petSVG(species: string, rawColor: string): string {
  const color = safeColor(rawColor, '#c68642');
  const d = shade(color, -0.25);
  const O = OUT;
  if (species === 'chat')
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 60"><path d="M60 40 Q76 30 70 14" stroke="${d}" stroke-width="6" fill="none" stroke-linecap="round"/><ellipse cx="42" cy="42" rx="22" ry="12" fill="${color}" stroke="${O}" stroke-width="1.6"/><rect x="26" y="44" width="6" height="12" rx="3" fill="${d}" stroke="${O}" stroke-width="1.4"/><rect x="50" y="44" width="6" height="12" rx="3" fill="${d}" stroke="${O}" stroke-width="1.4"/><circle cx="22" cy="30" r="13" fill="${color}" stroke="${O}" stroke-width="1.6"/><path d="M12 22 L13 8 L22 18 Z M32 22 L31 8 L22 18 Z" fill="${color}" stroke="${O}" stroke-width="1.4"/><circle cx="17" cy="29" r="2.2" fill="#2a2"/><circle cx="27" cy="29" r="2.2" fill="#2a2"/><path d="M20 35 L22 37 L24 35" stroke="${O}" fill="none" stroke-width="1.2"/></svg>`;
  if (species === 'lapin')
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 60"><ellipse cx="44" cy="44" rx="18" ry="12" fill="${color}" stroke="${O}" stroke-width="1.6"/><circle cx="62" cy="40" r="5" fill="#fff" stroke="${O}" stroke-width="1.2"/><circle cx="26" cy="36" r="11" fill="${color}" stroke="${O}" stroke-width="1.6"/><ellipse cx="22" cy="16" rx="4" ry="12" fill="${color}" stroke="${O}" stroke-width="1.4"/><ellipse cx="30" cy="16" rx="4" ry="12" fill="${color}" stroke="${O}" stroke-width="1.4"/><circle cx="22" cy="35" r="2" fill="#111"/><circle cx="30" cy="35" r="2" fill="#111"/><circle cx="26" cy="40" r="1.6" fill="#ff7b9b"/></svg>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 60"><path d="M64 36 Q76 26 72 18" stroke="${d}" stroke-width="6" fill="none" stroke-linecap="round"/><ellipse cx="44" cy="38" rx="22" ry="13" fill="${color}" stroke="${O}" stroke-width="1.6"/><rect x="28" y="42" width="7" height="15" rx="3" fill="${d}" stroke="${O}" stroke-width="1.4"/><rect x="52" y="42" width="7" height="15" rx="3" fill="${d}" stroke="${O}" stroke-width="1.4"/><circle cx="22" cy="28" r="14" fill="${color}" stroke="${O}" stroke-width="1.6"/><ellipse cx="11" cy="28" rx="6" ry="11" fill="${d}" stroke="${O}" stroke-width="1.4"/><ellipse cx="14" cy="33" rx="7" ry="5" fill="${shade(color, 0.3)}" stroke="${O}" stroke-width="1.2"/><circle cx="10" cy="31" r="2.4" fill="#111"/><circle cx="20" cy="25" r="2.4" fill="#111"/><circle cx="28" cy="25" r="2.4" fill="#111"/><path d="M14 38 Q18 42 22 38" stroke="#c0392b" stroke-width="2.4" fill="none"/></svg>`;
}
