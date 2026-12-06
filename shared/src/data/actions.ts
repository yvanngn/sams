import type { NeedKey, SkillKey, AgeStage } from '../types';

export type Anim =
  | 'idle' | 'sit' | 'sleep' | 'eat' | 'drink' | 'shower' | 'dance' | 'talk' | 'paint'
  | 'music' | 'type' | 'juggle' | 'fight' | 'hug' | 'kiss' | 'build' | 'read' | 'cook'
  | 'sculpt' | 'write' | 'pet' | 'exercise' | 'toilet' | 'play' | 'laugh' | 'cry' | 'drive';

export type Spot = 'adjacent' | 'on' | 'self' | 'sim' | 'pet';

export interface ActionDef {
  id: string;
  label: string;
  icon: string;
  /** durée en minutes de jeu */
  duration: number;
  spot: Spot;
  anim: Anim;
  /** variation des besoins par minute */
  effects?: Partial<Record<NeedKey, number>>;
  skill?: SkillKey;
  /** points de compétence gagnés par heure (avant bonus) */
  skillRate?: number;
  /** coût immédiat (§) */
  cost?: number;
  /** consomme une portion du garde-manger si dispo, sinon coûte `cost` */
  usesPantry?: 'nourriture' | 'boisson';
  /** s'arrête quand ce besoin est plein */
  untilFull?: NeedKey;
  minStage?: AgeStage[];
  /** interactions sociales : variation par interaction */
  social?: {
    amitie: number;
    amour?: number;
    /** conditions */
    minAmitie?: number;
    minAmour?: number;
    romantic?: boolean;
    hostile?: boolean;
  };
  /** revenu : § par heure × niveau de compétence (vente d'œuvres, piges…) */
  incomePerHourPerLevel?: number;
  /** catégorie pour le libre arbitre */
  satisfies?: NeedKey;
  hint?: string;
}

const A = (d: ActionDef) => d;

export const ACTIONS: Record<string, ActionDef> = Object.fromEntries(
  [
    // ——— Besoins vitaux
    A({ id: 'manger', label: 'Manger', icon: '🍽️', duration: 30, spot: 'adjacent', anim: 'eat', effects: { faim: 2.6, soif: 0.3 }, usesPantry: 'nourriture', cost: 8, untilFull: 'faim', satisfies: 'faim' }),
    A({ id: 'cuisiner', label: 'Cuisiner un bon repas', icon: '🍳', duration: 50, spot: 'adjacent', anim: 'cook', effects: { faim: 1.9, distraction: 0.4 }, skill: 'cuisine', skillRate: 1.2, usesPantry: 'nourriture', cost: 14, untilFull: 'faim', satisfies: 'faim' }),
    A({ id: 'grignoter', label: 'Grignoter', icon: '🥪', duration: 12, spot: 'adjacent', anim: 'eat', effects: { faim: 2.5 }, usesPantry: 'nourriture', cost: 4, satisfies: 'faim' }),
    A({ id: 'boire', label: 'Boire', icon: '🥤', duration: 8, spot: 'adjacent', anim: 'drink', effects: { soif: 9 }, usesPantry: 'boisson', cost: 2, untilFull: 'soif', satisfies: 'soif' }),
    A({ id: 'commander-cafe', label: 'Commander un café', icon: '☕', duration: 15, spot: 'adjacent', anim: 'drink', effects: { soif: 6, energie: 0.4, distraction: 0.3 }, cost: 5, untilFull: 'soif', satisfies: 'soif' }),
    A({ id: 'commander-repas', label: 'Commander un repas', icon: '🥐', duration: 30, spot: 'adjacent', anim: 'eat', effects: { faim: 2.8, soif: 0.5, distraction: 0.2 }, cost: 14, untilFull: 'faim', satisfies: 'faim' }),
    A({ id: 'acheter-glace', label: 'Acheter une glace', icon: '🍦', duration: 12, spot: 'adjacent', anim: 'eat', effects: { faim: 1, distraction: 2.2 }, cost: 4, satisfies: 'distraction' }),
    A({ id: 'boire-eau', label: "Boire de l'eau", icon: '💧', duration: 6, spot: 'adjacent', anim: 'drink', effects: { soif: 12 }, untilFull: 'soif', satisfies: 'soif' }),
    A({ id: 'dormir', label: 'Dormir', icon: '😴', duration: 480, spot: 'on', anim: 'sleep', effects: { energie: 0.24, faim: -0.03, soif: -0.05 }, untilFull: 'energie', satisfies: 'energie' }),
    A({ id: 'sieste', label: 'Faire la sieste', icon: '💤', duration: 60, spot: 'on', anim: 'sleep', effects: { energie: 0.22 }, satisfies: 'energie' }),
    A({ id: 'doucher', label: 'Se doucher', icon: '🚿', duration: 25, spot: 'on', anim: 'shower', effects: { hygiene: 4.5, energie: 0.05 }, untilFull: 'hygiene', satisfies: 'hygiene' }),
    A({ id: 'bain', label: 'Prendre un bain', icon: '🛁', duration: 45, spot: 'on', anim: 'shower', effects: { hygiene: 2.6, distraction: 0.6, energie: 0.1 }, untilFull: 'hygiene', satisfies: 'hygiene' }),
    A({ id: 'toilettes', label: 'Aller aux toilettes', icon: '🚽', duration: 8, spot: 'on', anim: 'toilet', effects: { hygiene: 1 }, satisfies: 'hygiene' }),
    A({ id: 'laver-mains', label: 'Se laver', icon: '🧼', duration: 10, spot: 'adjacent', anim: 'shower', effects: { hygiene: 3 }, satisfies: 'hygiene' }),
    A({ id: 'asseoir', label: "S'asseoir", icon: '🪑', duration: 30, spot: 'on', anim: 'sit', effects: { energie: 0.05 } }),

    // ——— Loisirs
    A({ id: 'regarder-tv', label: 'Regarder la télé', icon: '📺', duration: 60, spot: 'adjacent', anim: 'sit', effects: { distraction: 1.2, energie: -0.01 }, satisfies: 'distraction' }),
    A({ id: 'jouer-pc', label: 'Jouer sur le PC', icon: '🎮', duration: 60, spot: 'adjacent', anim: 'type', effects: { distraction: 1.5 }, skill: 'informatique', skillRate: 0.5, satisfies: 'distraction' }),
    A({ id: 'programmer', label: 'Programmer', icon: '💻', duration: 90, spot: 'adjacent', anim: 'type', effects: { distraction: 0.3 }, skill: 'informatique', skillRate: 1.4, incomePerHourPerLevel: 3 }),
    A({ id: 'ecrire-pc', label: 'Écrire un roman', icon: '✍️', duration: 90, spot: 'adjacent', anim: 'type', effects: { distraction: 0.5 }, skill: 'ecriture', skillRate: 1.4, incomePerHourPerLevel: 3 }),
    A({ id: 'ecrire', label: 'Écrire dans son carnet', icon: '📓', duration: 60, spot: 'adjacent', anim: 'write', effects: { distraction: 0.7 }, skill: 'ecriture', skillRate: 1.1, satisfies: 'distraction' }),
    A({ id: 'peindre', label: 'Peindre', icon: '🎨', duration: 90, spot: 'adjacent', anim: 'paint', effects: { distraction: 0.9 }, skill: 'peinture', skillRate: 1.3, incomePerHourPerLevel: 4, satisfies: 'distraction' }),
    A({ id: 'guitare', label: 'Jouer de la guitare', icon: '🎸', duration: 60, spot: 'adjacent', anim: 'music', effects: { distraction: 1.1 }, skill: 'musique', skillRate: 1.3, satisfies: 'distraction' }),
    A({ id: 'piano', label: 'Jouer du piano', icon: '🎹', duration: 60, spot: 'adjacent', anim: 'music', effects: { distraction: 1.2 }, skill: 'musique', skillRate: 1.6, incomePerHourPerLevel: 2, satisfies: 'distraction' }),
    A({ id: 'ecouter-musique', label: 'Écouter de la musique', icon: '🎧', duration: 45, spot: 'adjacent', anim: 'dance', effects: { distraction: 1.3 }, satisfies: 'distraction' }),
    A({ id: 'lire', label: 'Lire un livre', icon: '📚', duration: 60, spot: 'adjacent', anim: 'read', effects: { distraction: 0.9 }, skill: 'ecriture', skillRate: 0.5, satisfies: 'distraction' }),
    A({ id: 'bricoler', label: 'Bricoler', icon: '🔧', duration: 90, spot: 'adjacent', anim: 'build', effects: { distraction: 0.6, hygiene: -0.05 }, skill: 'bricolage', skillRate: 1.4, incomePerHourPerLevel: 3, satisfies: 'distraction' }),
    A({ id: 'sculpter', label: 'Sculpter', icon: '🗿', duration: 90, spot: 'adjacent', anim: 'sculpt', effects: { distraction: 0.8, hygiene: -0.05 }, skill: 'sculpture', skillRate: 1.3, incomePerHourPerLevel: 5, satisfies: 'distraction' }),
    A({ id: 'sport', label: 'Faire du sport', icon: '🏋️', duration: 60, spot: 'adjacent', anim: 'exercise', effects: { distraction: 0.4, hygiene: -0.4, energie: -0.15 }, skill: 'sport', skillRate: 1.5 }),
    A({ id: 'jongler', label: 'Jongler', icon: '🤹', duration: 45, spot: 'self', anim: 'juggle', effects: { distraction: 1.2 }, skill: 'jonglage', skillRate: 1.4, satisfies: 'distraction' }),
    A({ id: 'danser', label: 'Danser', icon: '💃', duration: 30, spot: 'self', anim: 'dance', effects: { distraction: 1.6, energie: -0.08, hygiene: -0.1 }, skill: 'sport', skillRate: 0.4, satisfies: 'distraction' }),
    A({ id: 'feu-camp', label: 'Se réchauffer au feu', icon: '🔥', duration: 45, spot: 'adjacent', anim: 'sit', effects: { distraction: 0.9, social: 0.2 }, satisfies: 'distraction' }),
    A({ id: 'griller', label: 'Griller des saucisses', icon: '🌭', duration: 30, spot: 'adjacent', anim: 'cook', effects: { faim: 2.3, distraction: 0.5 }, skill: 'cuisine', skillRate: 0.6, usesPantry: 'nourriture', cost: 6, untilFull: 'faim', satisfies: 'faim' }),
    A({ id: 'jouer', label: 'Jouer', icon: '🧸', duration: 45, spot: 'adjacent', anim: 'play', effects: { distraction: 1.6 }, satisfies: 'distraction' }),
    A({ id: 'nager', label: 'Nager', icon: '🏊', duration: 60, spot: 'on', anim: 'exercise', effects: { distraction: 1.4, hygiene: 0.5, energie: -0.1 }, skill: 'sport', skillRate: 1, satisfies: 'distraction' }),
    A({ id: 'admirer', label: 'Admirer', icon: '🖼️', duration: 15, spot: 'adjacent', anim: 'idle', effects: { distraction: 0.8 } }),
    A({ id: 'telephoner', label: 'Discuter au téléphone', icon: '📱', duration: 30, spot: 'self', anim: 'talk', effects: { social: 1.6 }, skill: 'charisme', skillRate: 0.6, satisfies: 'social' }),
    A({ id: 'miroir', label: 'Répéter un discours', icon: '🪞', duration: 45, spot: 'adjacent', anim: 'talk', effects: { distraction: 0.3 }, skill: 'charisme', skillRate: 1.4 }),
    A({ id: 'echecs', label: 'Jouer aux échecs', icon: '♟️', duration: 60, spot: 'adjacent', anim: 'sit', effects: { distraction: 1 }, skill: 'informatique', skillRate: 0.6, satisfies: 'distraction' }),

    // ——— Nouveaux loisirs (catalogue étendu)
    A({ id: 'jouer-console', label: 'Jouer à la console', icon: '🕹️', duration: 60, spot: 'adjacent', anim: 'type', effects: { distraction: 1.7, social: 0.2 }, skill: 'informatique', skillRate: 0.3, satisfies: 'distraction' }),
    A({ id: 'sauna', label: 'Se détendre au sauna', icon: '🧖', duration: 45, spot: 'on', anim: 'sit', effects: { hygiene: 1.5, distraction: 1, energie: 0.1 }, untilFull: 'hygiene', satisfies: 'hygiene' }),
    A({ id: 'observer', label: 'Observer les étoiles', icon: '🔭', duration: 60, spot: 'adjacent', anim: 'read', effects: { distraction: 1 }, skill: 'informatique', skillRate: 0.9, satisfies: 'distraction' }),
    A({ id: 'batterie', label: 'Jouer de la batterie', icon: '🥁', duration: 60, spot: 'adjacent', anim: 'music', effects: { distraction: 1.5, energie: -0.05 }, skill: 'musique', skillRate: 1.5, satisfies: 'distraction' }),
    A({ id: 'violon', label: 'Jouer du violon', icon: '🎻', duration: 60, spot: 'adjacent', anim: 'music', effects: { distraction: 1.1 }, skill: 'musique', skillRate: 1.6, incomePerHourPerLevel: 2, satisfies: 'distraction' }),
    A({ id: 'yoga', label: 'Faire du yoga', icon: '🧘', duration: 45, spot: 'on', anim: 'exercise', effects: { distraction: 0.8, energie: 0.05 }, skill: 'sport', skillRate: 0.9, satisfies: 'distraction' }),
    A({ id: 'boxer', label: 'Taper dans le sac', icon: '🥊', duration: 40, spot: 'adjacent', anim: 'fight', effects: { distraction: 1, hygiene: -0.3, energie: -0.15 }, skill: 'sport', skillRate: 1.4 }),
    A({ id: 'flechettes', label: 'Lancer des fléchettes', icon: '🎯', duration: 30, spot: 'adjacent', anim: 'play', effects: { distraction: 1.5 }, satisfies: 'distraction' }),
    A({ id: 'trampoline', label: 'Sauter sur le trampoline', icon: '🤸', duration: 30, spot: 'on', anim: 'dance', effects: { distraction: 2, energie: -0.1 }, skill: 'sport', skillRate: 0.5, satisfies: 'distraction' }),
    A({ id: 'poterie', label: 'Faire de la poterie', icon: '🏺', duration: 90, spot: 'adjacent', anim: 'sculpt', effects: { distraction: 0.9, hygiene: -0.08 }, skill: 'sculpture', skillRate: 1.5, incomePerHourPerLevel: 4, satisfies: 'distraction' }),
    A({ id: 'faire-velo', label: 'Faire une balade à vélo', icon: '🚲', duration: 60, spot: 'adjacent', anim: 'drive', effects: { distraction: 1.2 }, skill: 'sport', skillRate: 1 }),
    A({ id: 'bassin', label: 'Contempler le bassin', icon: '🐟', duration: 20, spot: 'adjacent', anim: 'idle', effects: { distraction: 1 } }),
    // ——— Jardinage (version 4)
    A({ id: 'planter', label: 'Planter des graines', icon: '🌱', duration: 20, spot: 'adjacent', anim: 'build', skill: 'jardinage', skillRate: 1.2, cost: 10 }),
    A({ id: 'arroser', label: 'Arroser', icon: '💦', duration: 10, spot: 'adjacent', anim: 'build', skill: 'jardinage', skillRate: 1.2, effects: { distraction: 0.6 }, satisfies: 'distraction' }),
    A({ id: 'desherber', label: 'Désherber', icon: '🌿', duration: 20, spot: 'adjacent', anim: 'build', skill: 'jardinage', skillRate: 1.4, effects: { distraction: 0.4, hygiene: -0.2 } }),
    A({ id: 'recolter', label: 'Récolter', icon: '🧺', duration: 15, spot: 'adjacent', anim: 'build', skill: 'jardinage', skillRate: 1, effects: { distraction: 0.8 } }),
    // ——— Bébés et école (version 3)
    A({ id: 'devoirs', label: 'Faire ses devoirs', icon: '📝', duration: 45, spot: 'adjacent', anim: 'write', effects: { distraction: -0.1 }, skill: 'ecriture', skillRate: 0.6 }),
    A({ id: 'aider-devoirs', label: 'Aider aux devoirs', icon: '🧑‍🏫', duration: 30, spot: 'sim', anim: 'talk', effects: { social: 1 }, social: { amitie: 4 } }),
    A({ id: 'nourrir-bebe', label: 'Donner le biberon', icon: '🍼', duration: 15, spot: 'sim', anim: 'hug', social: { amitie: 3 } }),
    A({ id: 'changer-bebe', label: 'Changer la couche', icon: '🧷', duration: 10, spot: 'sim', anim: 'hug', social: { amitie: 1 } }),
    A({ id: 'bercer', label: 'Bercer', icon: '🤱', duration: 20, spot: 'sim', anim: 'hug', effects: { social: 1 }, social: { amitie: 5 } }),
    A({ id: 'avoir-bebe', label: 'Avoir un bébé', icon: '👶', duration: 20, spot: 'sim', anim: 'kiss', effects: { social: 2 }, social: { amitie: 2, amour: 4, minAmour: 80, romantic: true } }),
    A({ id: 'feter-anniv', label: 'Souffler les bougies', icon: '🎂', duration: 15, spot: 'adjacent', anim: 'laugh', effects: { social: 1, distraction: 2 } }),
    A({ id: 'sortir', label: 'Sortir en ville', icon: '🏙️', duration: 5, spot: 'adjacent', anim: 'idle' }),
    A({ id: 'banque', label: 'Aller à la banque', icon: '🏦', duration: 5, spot: 'adjacent', anim: 'type' }),
    A({ id: 'recompenses', label: 'Récompenses de vie', icon: '🏆', duration: 5, spot: 'self', anim: 'idle' }),

    // ——— Utilitaires
    A({ id: 'courrier', label: 'Lire le courrier', icon: '📬', duration: 5, spot: 'adjacent', anim: 'read' }),
    A({ id: 'chercher-emploi', label: 'Chercher un emploi', icon: '💼', duration: 10, spot: 'adjacent', anim: 'type' }),
    A({ id: 'journal', label: 'Lire les annonces', icon: '📰', duration: 10, spot: 'adjacent', anim: 'read' }),
    A({ id: 'commander', label: 'Commander des courses', icon: '🛒', duration: 10, spot: 'adjacent', anim: 'type' }),
    A({ id: 'adopter', label: 'Adopter un animal', icon: '🐾', duration: 10, spot: 'adjacent', anim: 'type' }),
    A({ id: 'inviter', label: 'Inviter un voisin', icon: '📞', duration: 10, spot: 'adjacent', anim: 'type' }),
    A({ id: 'aller-courses', label: 'Aller au BalouMarché', icon: '🏪', duration: 5, spot: 'adjacent', anim: 'idle' }),
    A({ id: 'conduire', label: 'Faire un tour en voiture', icon: '🚗', duration: 60, spot: 'adjacent', anim: 'drive', effects: { distraction: 1.6 } }),
    A({ id: 'changer-tenue', label: 'Changer de tenue', icon: '👗', duration: 5, spot: 'adjacent', anim: 'idle' }),
    A({ id: 'reparer', label: 'Entretenir', icon: '🛠️', duration: 30, spot: 'adjacent', anim: 'build', skill: 'bricolage', skillRate: 0.8 }),

    // ——— Social
    A({ id: 'discuter', label: 'Discuter', icon: '💬', duration: 20, spot: 'sim', anim: 'talk', effects: { social: 2.2, distraction: 0.2 }, skill: 'charisme', skillRate: 0.4, social: { amitie: 6 }, satisfies: 'social' }),
    A({ id: 'plaisanter', label: 'Plaisanter', icon: '😂', duration: 15, spot: 'sim', anim: 'laugh', effects: { social: 2, distraction: 0.8 }, skill: 'charisme', skillRate: 0.5, social: { amitie: 8, minAmitie: 10 }, satisfies: 'social' }),
    A({ id: 'complimenter', label: 'Complimenter', icon: '🌟', duration: 10, spot: 'sim', anim: 'talk', effects: { social: 2 }, social: { amitie: 7, amour: 2 } }),
    A({ id: 'danser-avec', label: 'Danser ensemble', icon: '🕺', duration: 30, spot: 'sim', anim: 'dance', effects: { social: 1.6, distraction: 1.4, energie: -0.06 }, social: { amitie: 7, amour: 3, minAmitie: 20 } }),
    A({ id: 'calin', label: 'Faire un câlin', icon: '🤗', duration: 8, spot: 'sim', anim: 'hug', effects: { social: 3 }, social: { amitie: 9, amour: 3, minAmitie: 35 } }),
    A({ id: 'flirter', label: 'Flirter', icon: '😍', duration: 12, spot: 'sim', anim: 'talk', effects: { social: 2.2 }, social: { amitie: 3, amour: 9, minAmitie: 30, romantic: true } }),
    A({ id: 'embrasser', label: 'Embrasser', icon: '💋', duration: 8, spot: 'sim', anim: 'kiss', effects: { social: 3.2, distraction: 1 }, social: { amitie: 4, amour: 12, minAmour: 40, romantic: true } }),
    A({ id: 'demander-couple', label: 'Se mettre en couple', icon: '💞', duration: 10, spot: 'sim', anim: 'hug', effects: { social: 3 }, social: { amitie: 5, amour: 10, minAmour: 70, romantic: true } }),
    A({ id: 'emmenager', label: 'Proposer d\'emménager', icon: '🏡', duration: 10, spot: 'sim', anim: 'hug', effects: { social: 2 }, social: { amitie: 2, amour: 4, minAmour: 70, romantic: true } }),
    A({ id: 'insulter', label: 'Insulter', icon: '🤬', duration: 10, spot: 'sim', anim: 'talk', effects: { social: 0.6 }, social: { amitie: -12, amour: -6, hostile: true } }),
    A({ id: 'se-battre', label: 'Se battre', icon: '🥊', duration: 15, spot: 'sim', anim: 'fight', effects: { hygiene: -1, energie: -0.6, distraction: 0.3 }, skill: 'sport', skillRate: 0.5, social: { amitie: -25, amour: -15, hostile: true } }),
    A({ id: 'consoler', label: 'Réconforter', icon: '🫂', duration: 15, spot: 'sim', anim: 'hug', effects: { social: 2 }, social: { amitie: 10, minAmitie: 0 } }),
    A({ id: 'jouer-avec', label: 'Jouer ensemble', icon: '🎲', duration: 30, spot: 'sim', anim: 'play', effects: { social: 1.5, distraction: 1.5 }, social: { amitie: 7 } }),
    A({ id: 'dire-au-revoir', label: 'Dire au revoir', icon: '👋', duration: 3, spot: 'sim', anim: 'talk', social: { amitie: 1 } }),

    // ——— Animaux
    A({ id: 'caresser', label: 'Caresser', icon: '🐶', duration: 10, spot: 'pet', anim: 'pet', effects: { social: 1, distraction: 1.5 } }),
    A({ id: 'nourrir-animal', label: 'Nourrir', icon: '🦴', duration: 5, spot: 'pet', anim: 'pet', cost: 3 }),
    A({ id: 'jouer-animal', label: 'Jouer avec', icon: '🎾', duration: 20, spot: 'pet', anim: 'play', effects: { distraction: 1.8, energie: -0.05 } }),
  ].map((a) => [a.id, a]),
);
