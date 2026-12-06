import type { SkillKey, LotKind } from '../types';

// ——— Métiers
export interface CareerLevel { title: string; salary: number; skill: number }
export interface Career {
  id: string;
  name: string;
  icon: string;
  skill: SkillKey;
  /** heure de départ, durée (h) */
  start: number;
  hours: number;
  /** jours travaillés (0 = lundi … 6 = dimanche) */
  days: number[];
  levels: CareerLevel[];
  minStage: ('ado' | 'adulte' | 'senior')[];
  desc: string;
}

const WEEK = [0, 1, 2, 3, 4];
const L = (title: string, salary: number, skill: number): CareerLevel => ({ title, salary, skill });

export const CAREERS: Career[] = [
  { id: 'resto', name: 'Restauration', icon: '👨‍🍳', skill: 'cuisine', start: 10, hours: 7, days: [1, 2, 3, 4, 5], minStage: ['ado', 'adulte', 'senior'], desc: 'Des cuisines du snack aux étoiles.', levels: [L('Plongeur', 70, 0), L('Commis', 120, 2), L('Cuisinier', 190, 4), L('Chef de partie', 290, 6), L('Chef étoilé', 480, 8)] },
  { id: 'info', name: 'Informatique', icon: '💻', skill: 'informatique', start: 9, hours: 8, days: WEEK, minStage: ['adulte', 'senior'], desc: 'Coder le monde de demain.', levels: [L('Stagiaire support', 85, 0), L('Technicien', 150, 2), L('Développeur', 240, 4), L('Architecte logiciel', 380, 6), L('Directeur technique', 620, 8)] },
  { id: 'art', name: 'Arts plastiques', icon: '🎨', skill: 'peinture', start: 11, hours: 6, days: [1, 2, 3, 4, 5], minStage: ['adulte', 'senior'], desc: 'Vivre de son art (un jour).', levels: [L('Peintre de rue', 60, 0), L('Illustrateur', 120, 2), L('Artiste exposé', 210, 4), L('Peintre renommé', 360, 6), L('Maître contemporain', 590, 8)] },
  { id: 'musique', name: 'Musique', icon: '🎸', skill: 'musique', start: 18, hours: 6, days: [2, 3, 4, 5, 6], minStage: ['ado', 'adulte', 'senior'], desc: 'Du métro aux stades.', levels: [L('Musicien de métro', 55, 0), L('Musicien de bar', 110, 2), L('Musicien de studio', 200, 4), L('Rock star locale', 350, 6), L('Star internationale', 650, 8)] },
  { id: 'ecriture', name: 'Écriture', icon: '✍️', skill: 'ecriture', start: 9, hours: 7, days: WEEK, minStage: ['adulte', 'senior'], desc: 'La plume plus forte que l’épée.', levels: [L('Rédacteur web', 75, 0), L('Journaliste', 140, 2), L('Romancier', 220, 4), L('Auteur à succès', 360, 6), L('Prix Balou de littérature', 560, 8)] },
  { id: 'btp', name: 'Bâtiment', icon: '👷', skill: 'bricolage', start: 7, hours: 8, days: WEEK, minStage: ['adulte'], desc: 'Construire Balouville, brique par brique.', levels: [L('Manœuvre', 90, 0), L('Ouvrier qualifié', 150, 2), L('Artisan', 230, 4), L('Chef de chantier', 340, 6), L('Entrepreneur', 540, 8)] },
  { id: 'sport', name: 'Sport', icon: '⚽', skill: 'sport', start: 8, hours: 6, days: [0, 1, 2, 4, 5], minStage: ['ado', 'adulte'], desc: 'Transpirer pour la gloire.', levels: [L('Ramasseur de balles', 60, 0), L('Coach adjoint', 120, 2), L('Athlète pro', 230, 4), L('Champion', 400, 6), L('Légende du sport', 700, 8)] },
  { id: 'commerce', name: 'Commerce', icon: '🛍️', skill: 'charisme', start: 9, hours: 8, days: [1, 2, 3, 4, 5], minStage: ['ado', 'adulte', 'senior'], desc: 'Vendre de tout, à tout le monde.', levels: [L('Caissier', 75, 0), L('Vendeur', 125, 2), L('Chef de rayon', 200, 4), L('Directeur de magasin', 320, 6), L('PDG de BalouMarché', 600, 8)] },
  { id: 'cirque', name: 'Cirque', icon: '🎪', skill: 'jonglage', start: 14, hours: 6, days: [2, 3, 4, 5, 6], minStage: ['ado', 'adulte', 'senior'], desc: 'Le spectacle doit continuer.', levels: [L('Clown d’anniversaire', 55, 0), L('Jongleur de rue', 105, 2), L('Artiste de cirque', 190, 4), L('Chef de troupe', 310, 6), L('Star du chapiteau', 520, 8)] },
  { id: 'sculpture', name: 'Sculpture', icon: '🗿', skill: 'sculpture', start: 10, hours: 6, days: WEEK, minStage: ['adulte', 'senior'], desc: 'Donner forme à la matière.', levels: [L('Tailleur de pierre', 70, 0), L('Restaurateur d’art', 130, 2), L('Sculpteur', 220, 4), L('Sculpteur officiel', 360, 6), L('Génie du marbre', 580, 8)] },
  { id: 'livraison', name: 'Livraison', icon: '🚲', skill: 'sport', start: 11, hours: 5, days: [0, 2, 4, 5, 6], minStage: ['ado', 'adulte', 'senior'], desc: 'Petit boulot sans diplôme.', levels: [L('Livreur à vélo', 65, 0), L('Livreur en scooter', 95, 1), L('Coursier express', 140, 3), L('Chef d’équipe', 200, 5), L('Patron de la flotte', 330, 7)] },
  { id: 'baby', name: 'Garde d’enfants', icon: '🧸', skill: 'charisme', start: 16, hours: 3, days: WEEK, minStage: ['ado', 'adulte', 'senior'], desc: 'Petit job après les cours.', levels: [L('Baby-sitter', 40, 0), L('Animateur', 70, 1), L('Responsable de centre', 120, 3), L('Directeur de crèche', 200, 5), L('Pédagogue renommé', 300, 7)] },
];
export const CAREERS_BY_ID: Record<string, Career> = Object.fromEntries(CAREERS.map((c) => [c.id, c]));

export const WEEKDAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

// ——— Compétences
export const SKILLS: { id: SkillKey; label: string; icon: string }[] = [
  { id: 'cuisine', label: 'Cuisine', icon: '🍳' },
  { id: 'bricolage', label: 'Bricolage', icon: '🔧' },
  { id: 'peinture', label: 'Peinture', icon: '🎨' },
  { id: 'musique', label: 'Musique', icon: '🎵' },
  { id: 'ecriture', label: 'Écriture', icon: '✍️' },
  { id: 'informatique', label: 'Informatique', icon: '💻' },
  { id: 'charisme', label: 'Charisme', icon: '😎' },
  { id: 'sport', label: 'Sport', icon: '💪' },
  { id: 'sculpture', label: 'Sculpture', icon: '🗿' },
  { id: 'jonglage', label: 'Jonglage', icon: '🤹' },
  { id: 'jardinage', label: 'Jardinage', icon: '🌱' },
];

export const NEEDS: { id: 'faim' | 'soif' | 'energie' | 'hygiene' | 'distraction' | 'social'; label: string; icon: string }[] = [
  { id: 'faim', label: 'Faim', icon: '🍔' },
  { id: 'soif', label: 'Soif', icon: '🥤' },
  { id: 'energie', label: 'Énergie', icon: '⚡' },
  { id: 'hygiene', label: 'Hygiène', icon: '🧼' },
  { id: 'distraction', label: 'Distraction', icon: '🎈' },
  { id: 'social', label: 'Social', icon: '💬' },
];

// ——— Balouville : les terrains
export interface LotDef {
  id: string;
  name: string;
  quartier: string;
  kind: LotKind;
  w: number;
  h: number;
  price: number;
  /** position sur le plan de la ville (0..100) */
  mx: number;
  my: number;
  desc: string;
  apartments?: number;
}

export const LOTS: LotDef[] = [
  { id: 'lilas-3', name: '3, rue des Lilas', quartier: 'Les Lilas', kind: 'maison', w: 12, h: 10, price: 1200, mx: 16, my: 22, desc: 'Petit terrain calme, idéal pour débuter.' },
  { id: 'lilas-7', name: '7, rue des Lilas', quartier: 'Les Lilas', kind: 'maison', w: 14, h: 12, price: 1800, mx: 30, my: 18, desc: 'Un coin de verdure près du parc.' },
  { id: 'port-2', name: '2, quai du Port', quartier: 'Le Port', kind: 'maison', w: 12, h: 12, price: 1500, mx: 80, my: 70, desc: 'Vue sur les bateaux et odeur d’iode.' },
  { id: 'port-9', name: '9, quai du Port', quartier: 'Le Port', kind: 'maison', w: 16, h: 14, price: 2600, mx: 68, my: 82, desc: 'Grand terrain face à la mer.' },
  { id: 'colline-1', name: '1, chemin de la Colline', quartier: 'La Colline', kind: 'maison', w: 20, h: 16, price: 4200, mx: 18, my: 70, desc: 'Le quartier chic, de la place pour une villa.' },
  { id: 'colline-4', name: '4, chemin de la Colline', quartier: 'La Colline', kind: 'maison', w: 18, h: 18, price: 4000, mx: 32, my: 80, desc: 'Terrain carré avec une vue imprenable.' },
  { id: 'centre-12', name: '12, avenue Balou', quartier: 'Centre-ville', kind: 'maison', w: 10, h: 10, price: 1600, mx: 52, my: 40, desc: 'Petit mais en plein centre.' },
  { id: 'centre-20', name: '20, avenue Balou', quartier: 'Centre-ville', kind: 'maison', w: 14, h: 14, price: 2400, mx: 62, my: 30, desc: 'Proche des commerces.' },
  { id: 'jardins-5', name: '5, allée des Jardins', quartier: 'Les Jardins', kind: 'maison', w: 16, h: 12, price: 2000, mx: 82, my: 22, desc: 'Lotissement familial et tranquille.' },
  { id: 'jardins-8', name: '8, allée des Jardins', quartier: 'Les Jardins', kind: 'maison', w: 12, h: 14, price: 1700, mx: 90, my: 40, desc: 'Jardin profond, potager possible.' },
  { id: 'falaise', name: 'Villa de la Falaise', quartier: 'La Colline', kind: 'maison', w: 24, h: 20, price: 60000, mx: 7, my: 88, desc: 'Terrain de prestige face à la mer. Pour une villa de rêve.' },
  { id: 'domaine', name: 'Domaine des Balous', quartier: 'Les Jardins', kind: 'maison', w: 28, h: 24, price: 180000, mx: 93, my: 7, desc: 'Le plus grand terrain de Balouville : manoir, piscine, garage pour toute une collection.' },
  { id: 'immeuble-gare', name: 'Résidence de la Gare', quartier: 'Centre-ville', kind: 'immeuble', w: 18, h: 14, price: 0, mx: 44, my: 62, apartments: 4, desc: 'Immeuble de 4 appartements : gérez plusieurs familles.' },
  { id: 'immeuble-parc', name: 'Résidence du Parc', quartier: 'Les Lilas', kind: 'immeuble', w: 20, h: 16, price: 0, mx: 8, my: 44, apartments: 6, desc: 'Grand immeuble de 6 appartements sur 2 niveaux.' },
];
export const LOTS_BY_ID: Record<string, LotDef> = Object.fromEntries(LOTS.map((l) => [l.id, l]));

/** fonds de départ d'un foyer (le prix du terrain est déduit) */
export const STARTING_FUNDS = 7000;
/** fonds de départ d'une famille en immeuble (loyer simplifié) */
export const APARTMENT_FUNDS = 3000;
export const APARTMENT_RENT = 60;

// ——— Magasin BalouMarché
export interface Product {
  id: string;
  name: string;
  icon: string;
  kind: 'nourriture' | 'boisson' | 'loisir';
  price: number;
  portions: number;
  /** bonus d'humeur quand consommé (gourmet) */
  bonus?: number;
  tasteMatch?: string;
  desc: string;
}

export const PRODUCTS: Product[] = [
  { id: 'pates', name: 'Paquet de pâtes', icon: '🍝', kind: 'nourriture', price: 12, portions: 4, tasteMatch: 'Pâtes', desc: '4 repas simples.' },
  { id: 'pizza', name: 'Pizza surgelée', icon: '🍕', kind: 'nourriture', price: 9, portions: 2, tasteMatch: 'Pizza', desc: 'Toujours un bon plan.' },
  { id: 'legumes', name: 'Panier de légumes', icon: '🥗', kind: 'nourriture', price: 16, portions: 4, tasteMatch: 'Salade', bonus: 1, desc: 'Sain et frais.' },
  { id: 'sushi', name: 'Plateau de sushis', icon: '🍣', kind: 'nourriture', price: 22, portions: 2, tasteMatch: 'Sushi', bonus: 2, desc: 'Un petit luxe.' },
  { id: 'semoule', name: 'Couscous maison', icon: '🥘', kind: 'nourriture', price: 18, portions: 4, tasteMatch: 'Couscous', bonus: 1, desc: 'Pour toute la famille.' },
  { id: 'burger', name: 'Kit burgers', icon: '🍔', kind: 'nourriture', price: 15, portions: 3, tasteMatch: 'Burger', desc: 'Steak, cheddar, oignons.' },
  { id: 'crepes', name: 'Pâte à crêpes', icon: '🥞', kind: 'nourriture', price: 8, portions: 3, tasteMatch: 'Crêpes', desc: 'Sucrées ou salées.' },
  { id: 'curry', name: 'Curry du chef', icon: '🍛', kind: 'nourriture', price: 17, portions: 3, tasteMatch: 'Curry', bonus: 1, desc: 'Épicé juste ce qu’il faut.' },
  { id: 'saucisses', name: 'Saucisses', icon: '🌭', kind: 'nourriture', price: 7, portions: 3, desc: 'Parfait au barbecue.' },
  { id: 'eau', name: 'Pack d’eau', icon: '💧', kind: 'boisson', price: 4, portions: 6, desc: '6 bouteilles.' },
  { id: 'jus', name: 'Jus d’orange', icon: '🧃', kind: 'boisson', price: 6, portions: 4, bonus: 1, desc: 'Pressé du matin.' },
  { id: 'soda', name: 'Sodas', icon: '🥤', kind: 'boisson', price: 7, portions: 6, desc: 'Pétillant.' },
  { id: 'cafe', name: 'Café en grains', icon: '☕', kind: 'boisson', price: 9, portions: 8, desc: 'Réveille les morts.' },
  { id: 'cartes', name: 'Jeu de cartes', icon: '🃏', kind: 'loisir', price: 6, portions: 5, desc: 'Cinq parties de belote.' },
  { id: 'magazine', name: 'Magazine people', icon: '📖', kind: 'loisir', price: 4, portions: 2, desc: 'Les potins de Balouville.' },
  { id: 'ballon', name: 'Ballon', icon: '⚽', kind: 'loisir', price: 12, portions: 8, desc: 'Pour taper la balle.' },
];
export const PRODUCTS_BY_ID: Record<string, Product> = Object.fromEntries(PRODUCTS.map((p) => [p.id, p]));

export const PET_SPECIES = [
  { id: 'chien', label: 'Chien', icon: '🐶', price: 250, colors: ['#c68642', '#3b2a1a', '#f2e3c6', '#8d8d8d'] },
  { id: 'chat', label: 'Chat', icon: '🐱', price: 150, colors: ['#ff9f1c', '#2b2d42', '#f4f1de', '#8d8d8d'] },
  { id: 'lapin', label: 'Lapin', icon: '🐰', price: 80, colors: ['#ffffff', '#c9a27e', '#6b6b6b'] },
] as const;
export const PET_NAMES = ['Rex', 'Filou', 'Moustache', 'Caramel', 'Pompon', 'Biscuit', 'Nala', 'Oscar', 'Plume', 'Choupette', 'Tigrou', 'Kiwi'];
