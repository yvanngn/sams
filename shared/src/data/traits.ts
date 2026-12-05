// Traits de caractère (version 3) : 3 maximum par sim, choisis à la création.
import type { NeedKey, SkillKey } from '../types';

export interface TraitDef {
  id: string;
  label: string;
  icon: string;
  desc: string;
  /** multiplicateurs de baisse des besoins */
  decay?: Partial<Record<NeedKey, number>>;
  /** multiplicateurs d'apprentissage */
  learn?: Partial<Record<SkillKey | 'jardinage', number>>;
  /** bonus d'humeur permanent */
  mood?: number;
  /** gentillesse de départ */
  kindness?: number;
  /** multiplicateur des gains d'amour */
  love?: number;
  /** multiplicateur des gains d'amitié */
  friend?: number;
  /** incompatibilités */
  not?: string[];
}

export const TRAITS: TraitDef[] = [
  { id: 'sportif', label: 'Sportif', icon: '🏃', desc: 'Adore bouger. Apprend vite le sport.', learn: { sport: 1.5 }, decay: { energie: 0.9 } , not: ['paresseux'] },
  { id: 'gourmand', label: 'Gourmand', icon: '🍰', desc: 'A souvent faim, cuisine avec passion.', decay: { faim: 1.25 }, learn: { cuisine: 1.4 } },
  { id: 'artiste', label: 'Artiste', icon: '🎨', desc: 'Peinture et sculpture lui viennent naturellement.', learn: { peinture: 1.4, sculpture: 1.4 } },
  { id: 'geek', label: 'Geek', icon: '🕹️', desc: 'Vit pour les écrans.', learn: { informatique: 1.5 }, decay: { social: 0.85 } },
  { id: 'sociable', label: 'Sociable', icon: '🥳', desc: 'Besoin de monde, se fait des amis facilement.', decay: { social: 1.35 }, friend: 1.4, not: ['timide', 'solitaire'] },
  { id: 'timide', label: 'Timide', icon: '🙈', desc: 'Les relations avancent plus lentement.', friend: 0.7, decay: { social: 0.8 }, not: ['sociable'] },
  { id: 'solitaire', label: 'Solitaire', icon: '🌙', desc: 'Se suffit à lui-même.', decay: { social: 0.5 }, friend: 0.85, not: ['sociable'] },
  { id: 'maniaque', label: 'Maniaque', icon: '🧽', desc: 'Ne supporte pas d’être sale.', decay: { hygiene: 1.3 } },
  { id: 'paresseux', label: 'Paresseux', icon: '🛋️', desc: 'Préfère le canapé à l’effort.', decay: { energie: 1.15, distraction: 1.1 }, learn: { sport: 0.7 }, not: ['sportif'] },
  { id: 'romantique', label: 'Romantique', icon: '💘', desc: 'Tombe amoureux facilement.', love: 1.6 },
  { id: 'joyeux', label: 'Joyeux', icon: '😄', desc: 'Toujours de bonne humeur.', mood: 6, kindness: 25, not: ['grincheux'] },
  { id: 'grincheux', label: 'Grincheux', icon: '😤', desc: 'Râle souvent… mais on l’aime bien.', mood: -4, kindness: -30, not: ['joyeux'] },
  { id: 'musicien', label: 'Mélomane', icon: '🎼', desc: 'La musique coule dans ses veines.', learn: { musique: 1.5 } },
  { id: 'bricoleur', label: 'Bricoleur', icon: '🪛', desc: 'Répare tout, fabrique de tout.', learn: { bricolage: 1.5 } },
  { id: 'intello', label: 'Intello', icon: '📚', desc: 'Lecture, écriture, échecs.', learn: { ecriture: 1.4, informatique: 1.15 } },
  { id: 'fetard', label: 'Fêtard', icon: '🪩', desc: 'Toujours partant pour danser.', decay: { distraction: 1.25 } },
  { id: 'jardinier', label: 'Main verte', icon: '🌱', desc: 'Les plantes poussent mieux avec lui.', learn: { jardinage: 1.6 } },
  { id: 'charmeur', label: 'Charmeur', icon: '😏', desc: 'Sait parler aux gens.', learn: { charisme: 1.5 }, love: 1.2 },
  { id: 'ambitieux', label: 'Ambitieux', icon: '📈', desc: 'Veut grimper les échelons.', mood: 0 },
  { id: 'clown', label: 'Farceur', icon: '🤡', desc: 'Adore faire rire et jongler.', learn: { jonglage: 1.5 }, friend: 1.1 },
];
export const TRAITS_BY_ID: Record<string, TraitDef> = Object.fromEntries(TRAITS.map((t) => [t.id, t]));

/** préférences d'actions (libre arbitre) */
export const TRAIT_PREFS: Record<string, Record<string, number>> = {
  sportif: { sport: 18, danser: 6, nager: 10 },
  gourmand: { cuisiner: 12, manger: 6, griller: 10 },
  artiste: { peindre: 18, sculpter: 15, admirer: 6 },
  geek: { 'jouer-pc': 18, programmer: 12 },
  sociable: { discuter: 10, plaisanter: 10, telephoner: 8 },
  maniaque: { doucher: 10, bain: 8 },
  paresseux: { 'regarder-tv': 15, sieste: 12, asseoir: 10 },
  romantique: { flirter: 10, embrasser: 10 },
  musicien: { guitare: 18, piano: 18, 'ecouter-musique': 10 },
  bricoleur: { bricoler: 18, reparer: 10 },
  intello: { lire: 15, echecs: 12, 'ecrire-pc': 10, devoirs: 10 },
  fetard: { danser: 15, 'ecouter-musique': 12 },
  jardinier: { arroser: 15, recolter: 15, planter: 12, desherber: 10 },
  clown: { jongler: 15, plaisanter: 12 },
};

export const MAX_TRAITS = 3;
