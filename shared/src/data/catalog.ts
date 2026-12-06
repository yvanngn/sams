import { EXTRA_CATALOG } from './catalog2';
// Catalogue des objets. Chaque objet est dessiné à partir de « boîtes » isométriques
// (coordonnées en cases, hauteur en unités de 32 px) : le rendu est procédural et coloriable.

export interface Box {
  x: number; y: number; w: number; d: number; z: number; h: number;
  /** couleur hexadécimale, ou '$' = couleur choisie par le joueur, '$d' = version foncée */
  c: string;
}

export type ObjCategory =
  | 'camping' | 'cuisine' | 'salle de bain' | 'chambre' | 'salon' | 'bureau'
  | 'loisirs' | 'deco' | 'jardin' | 'garage' | 'animaux' | 'construction';

export type Fx = 'screen' | 'flame' | 'leaves' | 'water' | 'canvas' | 'books' | 'lamp' | 'fridge' | 'pillow' | 'keys' | 'strings' | 'wheels' | 'mail' | 'statue' | 'glass' | 'flowers' | 'chess' | 'tent' | 'car';

export interface ObjDef {
  id: string;
  name: string;
  cat: ObjCategory;
  price: number;
  /** palier de catalogue : 0 dès le départ … 4 = luxe */
  tier: number;
  w: number;
  d: number;
  actions: string[];
  look: Box[];
  fx?: Fx[];
  /** les sims peuvent marcher dessus (tapis) */
  walkable?: boolean;
  /** multiplicateur d'efficacité (confort / qualité) */
  quality?: number;
  /** humeur bonus quand présent dans la maison (déco) */
  decor?: number;
  color?: string;
  colors?: string[];
  desc: string;
  /** nécessite d'être à l'intérieur (sol posé) */
  indoor?: boolean;
  /** objet unique non vendable (boîte aux lettres) */
  fixed?: boolean;
  /** récompense d'une carrière (débloquée par promotion) */
  reward?: string;
  /** prix fixé à la main (non multiplié par le palier) */
  fixedPrice?: boolean;
  /** véhicule : doit être posé sur un sol (garage, allée) */
  vehicle?: boolean;
}

const b = (x: number, y: number, w: number, d: number, z: number, h: number, c: string): Box => ({ x, y, w, d, z, h, c });

const WOOD = '#b07a4a';
const WOOD_D = '#7c5230';
const METAL = '#9aa5b1';
const WHITE = '#f4f4f0';
const DARK = '#2f3640';

export const TIERS = [
  { tier: 0, label: 'Débutant', earned: 0 },
  { tier: 1, label: 'Confort', earned: 1500 },
  { tier: 2, label: 'Aisé', earned: 10000 },
  { tier: 3, label: 'Prestige', earned: 50000 },
  { tier: 4, label: 'Luxe', earned: 200000 },
];

export const CATALOG: ObjDef[] = [
  // ——— Kit de camping (départ)
  { id: 'tente', name: 'Tente igloo', cat: 'camping', price: 120, tier: 0, w: 2, d: 2, actions: ['dormir', 'sieste'], look: [b(0.1, 0.1, 1.8, 1.8, 0, 1.1, '$')], fx: ['tent'], color: '#2a9d8f', colors: ['#2a9d8f', '#e76f51', '#f4a261', '#3a86ff'], quality: 0.7, desc: 'Pour dormir à la belle étoile… presque.' },
  { id: 'sac-couchage', name: 'Sac de couchage', cat: 'camping', price: 40, tier: 0, w: 1, d: 2, actions: ['dormir', 'sieste'], look: [b(0.15, 0.1, 0.7, 1.8, 0, 0.18, '$'), b(0.2, 0.15, 0.6, 0.4, 0.18, 0.1, '#f1f1f1')], color: '#e76f51', colors: ['#e76f51', '#3a86ff', '#76b041'], quality: 0.55, desc: 'Le dos s’en souviendra.' },
  { id: 'glaciere', name: 'Glacière', cat: 'camping', price: 60, tier: 0, w: 1, d: 1, actions: ['manger', 'grignoter', 'boire'], look: [b(0.15, 0.25, 0.7, 0.5, 0, 0.55, '$'), b(0.12, 0.22, 0.76, 0.56, 0.55, 0.1, WHITE)], color: '#3a86ff', colors: ['#3a86ff', '#e63946', '#2a9d8f'], quality: 0.7, desc: 'Sandwichs et boissons fraîches.' },
  { id: 'douche-solaire', name: 'Douche solaire', cat: 'camping', price: 80, tier: 0, w: 1, d: 1, actions: ['doucher'], look: [b(0.1, 0.1, 0.8, 0.8, 0, 0.08, '#8d6e63'), b(0.45, 0.1, 0.1, 0.1, 0, 2.2, METAL), b(0.25, 0.05, 0.5, 0.3, 2.0, 0.35, '#111111')], fx: ['water'], quality: 0.7, desc: 'Chauffée au soleil de Balouville.' },
  { id: 'toilettes-seches', name: 'Toilettes sèches', cat: 'camping', price: 70, tier: 0, w: 1, d: 1, actions: ['toilettes'], look: [b(0.05, 0.05, 0.9, 0.9, 0, 2, '#a1887f'), b(0.05, 0.05, 0.9, 0.9, 2, 0.15, '#6d4c41')], quality: 0.6, desc: 'Une cabane en bois avec vue sur rien.' },
  { id: 'feu-camp', name: 'Feu de camp', cat: 'camping', price: 30, tier: 0, w: 1, d: 1, actions: ['feu-camp', 'griller'], look: [b(0.2, 0.2, 0.6, 0.6, 0, 0.12, '#6d6d6d'), b(0.35, 0.3, 0.3, 0.4, 0.12, 0.08, WOOD_D)], fx: ['flame'], desc: 'Chaleur et grillades.' },
  { id: 'jerrican', name: "Jerrican d'eau", cat: 'camping', price: 20, tier: 0, w: 1, d: 1, actions: ['boire-eau', 'laver-mains'], look: [b(0.3, 0.3, 0.4, 0.3, 0, 0.6, '#1d7fd1'), b(0.4, 0.38, 0.12, 0.12, 0.6, 0.12, '#0f3d66')], desc: 'De l’eau claire, gratuite.' },
  { id: 'chaise-pliante', name: 'Chaise pliante', cat: 'camping', price: 25, tier: 0, w: 1, d: 1, actions: ['asseoir'], look: [b(0.25, 0.25, 0.5, 0.5, 0.45, 0.08, '$'), b(0.25, 0.25, 0.5, 0.08, 0.45, 0.6, '$'), b(0.3, 0.3, 0.05, 0.05, 0, 0.45, METAL), b(0.65, 0.65, 0.05, 0.05, 0, 0.45, METAL)], color: '#2a9d8f', colors: ['#2a9d8f', '#e9c46a', '#e63946'], desc: 'Légère et pas chère.' },

  // ——— Fixes
  { id: 'boite-lettres', name: 'Boîte aux lettres', cat: 'jardin', price: 0, tier: 0, w: 1, d: 1, actions: ['courrier', 'journal', 'aller-courses', 'sortir'], look: [b(0.45, 0.45, 0.1, 0.1, 0, 1, WOOD_D), b(0.28, 0.35, 0.44, 0.3, 1, 0.4, '#d62828')], fx: ['mail'], fixed: true, desc: 'Courrier et petites annonces.' },

  // ——— Cuisine
  { id: 'frigo', name: 'Réfrigérateur Basique', cat: 'cuisine', price: 450, tier: 0, w: 1, d: 1, actions: ['manger', 'cuisiner', 'grignoter', 'boire'], look: [b(0.1, 0.15, 0.8, 0.7, 0, 2.3, '$')], fx: ['fridge'], color: WHITE, colors: [WHITE, '#d0d7de', '#e63946', '#2b2d42'], indoor: true, desc: 'Garde vos courses au frais.' },
  { id: 'frigo-luxe', name: 'Frigo américain Polaris', cat: 'cuisine', price: 2600, tier: 3, w: 2, d: 1, actions: ['manger', 'cuisiner', 'grignoter', 'boire'], look: [b(0.08, 0.12, 1.84, 0.76, 0, 2.6, '$')], fx: ['fridge'], color: '#c0c6cc', colors: ['#c0c6cc', '#2b2d42'], quality: 1.4, indoor: true, desc: 'Distributeur de glaçons inclus.' },
  { id: 'plan-travail', name: 'Plan de travail', cat: 'cuisine', price: 180, tier: 0, w: 1, d: 1, actions: ['cuisiner'], look: [b(0, 0.1, 1, 0.8, 0, 1.05, '$'), b(0, 0.08, 1, 0.84, 1.05, 0.1, '#e0d8c8')], color: '#8ecae6', colors: ['#8ecae6', WOOD, WHITE, '#2b2d42', '#ffb703'], indoor: true, desc: 'Pour préparer de vrais repas.' },
  { id: 'gaziniere', name: 'Gazinière', cat: 'cuisine', price: 380, tier: 0, w: 1, d: 1, actions: ['cuisiner'], look: [b(0.05, 0.1, 0.9, 0.8, 0, 1.1, WHITE), b(0.05, 0.08, 0.9, 0.84, 1.1, 0.06, DARK)], quality: 1.1, indoor: true, desc: 'Quatre feux, zéro excuse.' },
  { id: 'evier', name: 'Évier', cat: 'cuisine', price: 160, tier: 0, w: 1, d: 1, actions: ['boire-eau', 'laver-mains'], look: [b(0, 0.1, 1, 0.8, 0, 1.05, '$'), b(0.15, 0.2, 0.7, 0.6, 1.05, 0.08, METAL)], fx: ['water'], color: WHITE, colors: [WHITE, WOOD, '#8ecae6'], indoor: true, desc: 'Eau courante !' },
  { id: 'table-cuisine', name: 'Table de cuisine', cat: 'cuisine', price: 140, tier: 0, w: 2, d: 1, actions: ['manger', 'ecrire', 'devoirs'], look: [b(0.1, 0.1, 1.8, 0.8, 0.95, 0.1, '$'), b(0.15, 0.15, 0.1, 0.1, 0, 0.95, '$d'), b(1.75, 0.75, 0.1, 0.1, 0, 0.95, '$d'), b(1.75, 0.15, 0.1, 0.1, 0, 0.95, '$d'), b(0.15, 0.75, 0.1, 0.1, 0, 0.95, '$d')], color: WOOD, colors: [WOOD, WHITE, '#264653', '#e9c46a'], indoor: false, desc: 'On y mange, on y discute.' },
  { id: 'chaise', name: 'Chaise en bois', cat: 'cuisine', price: 60, tier: 0, w: 1, d: 1, actions: ['asseoir'], look: [b(0.25, 0.25, 0.5, 0.5, 0.55, 0.08, '$'), b(0.25, 0.25, 0.5, 0.08, 0.55, 0.8, '$'), b(0.27, 0.27, 0.07, 0.07, 0, 0.55, '$d'), b(0.66, 0.66, 0.07, 0.07, 0, 0.55, '$d')], color: WOOD, colors: [WOOD, WHITE, '#e63946', '#2a9d8f'], desc: 'Classique.' },
  { id: 'micro-ondes', name: 'Micro-ondes', cat: 'cuisine', price: 110, tier: 1, w: 1, d: 1, actions: ['grignoter', 'manger'], look: [b(0.15, 0.25, 0.7, 0.5, 0, 0.5, DARK)], fx: ['screen'], quality: 1.1, indoor: true, desc: 'Réchauffe en 2 minutes chrono.' },
  { id: 'machine-cafe', name: 'Machine à expresso', cat: 'cuisine', price: 290, tier: 2, w: 1, d: 1, actions: ['boire'], look: [b(0.25, 0.3, 0.5, 0.4, 0, 0.7, '#3d3d3d'), b(0.3, 0.32, 0.4, 0.2, 0.7, 0.1, METAL)], quality: 1.3, desc: 'Un petit noir et ça repart.' },
  { id: 'cuisine-chef', name: 'Piano de cuisson du Chef', cat: 'cuisine', price: 3200, tier: 3, w: 2, d: 1, actions: ['cuisiner'], look: [b(0.05, 0.1, 1.9, 0.8, 0, 1.1, '#bfc5ca'), b(0.05, 0.08, 1.9, 0.84, 1.1, 0.08, DARK)], fx: ['flame'], quality: 1.6, indoor: true, desc: 'Les plats y gagnent une étoile.' },

  // ——— Salle de bain
  { id: 'douche', name: 'Douche simple', cat: 'salle de bain', price: 420, tier: 0, w: 1, d: 1, actions: ['doucher'], look: [b(0.02, 0.02, 0.96, 0.96, 0, 0.1, WHITE), b(0.02, 0.02, 0.96, 0.05, 0.1, 2.2, '#bde0fe'), b(0.02, 0.02, 0.05, 0.96, 0.1, 2.2, '#bde0fe')], fx: ['water', 'glass'], indoor: true, desc: 'Propreté garantie.' },
  { id: 'baignoire', name: 'Baignoire Bulle', cat: 'salle de bain', price: 950, tier: 1, w: 2, d: 1, actions: ['bain', 'doucher'], look: [b(0.05, 0.1, 1.9, 0.8, 0, 0.7, '$'), b(0.15, 0.2, 1.7, 0.6, 0.55, 0.12, '#8ecae6')], color: WHITE, colors: [WHITE, '#ffafcc', '#caffbf'], quality: 1.3, indoor: true, desc: 'Mousse et canard en plastique.' },
  { id: 'wc', name: 'Toilettes', cat: 'salle de bain', price: 250, tier: 0, w: 1, d: 1, actions: ['toilettes'], look: [b(0.3, 0.2, 0.4, 0.55, 0, 0.5, WHITE), b(0.3, 0.1, 0.4, 0.15, 0.4, 0.7, WHITE)], indoor: true, desc: 'Indispensables.' },
  { id: 'lavabo', name: 'Lavabo', cat: 'salle de bain', price: 160, tier: 0, w: 1, d: 1, actions: ['laver-mains', 'boire-eau'], look: [b(0.4, 0.3, 0.2, 0.2, 0, 0.9, WHITE), b(0.2, 0.15, 0.6, 0.5, 0.9, 0.18, WHITE)], fx: ['water'], indoor: true, desc: 'Se laver les mains, c’est important.' },
  { id: 'miroir', name: 'Grand miroir', cat: 'salle de bain', price: 220, tier: 1, w: 1, d: 1, actions: ['miroir'], look: [b(0.15, 0.4, 0.7, 0.15, 0, 2, WOOD_D), b(0.22, 0.38, 0.56, 0.1, 0.1, 1.8, '#cfe8ff')], fx: ['glass'], desc: 'Idéal pour travailler son charisme.' },
  { id: 'jacuzzi', name: 'Jacuzzi Lagon', cat: 'salle de bain', price: 5200, tier: 4, w: 2, d: 2, actions: ['bain', 'nager'], look: [b(0.05, 0.05, 1.9, 1.9, 0, 0.75, '#e9edf0'), b(0.2, 0.2, 1.6, 1.6, 0.6, 0.12, '#48cae4')], fx: ['water'], quality: 1.8, decor: 3, desc: 'Bulles et détente absolue.' },

  // ——— Chambre
  { id: 'lit-simple', name: 'Lit simple', cat: 'chambre', price: 300, tier: 0, w: 1, d: 2, actions: ['dormir', 'sieste'], look: [b(0.05, 0.05, 0.9, 1.9, 0, 0.45, '$d'), b(0.08, 0.1, 0.84, 1.8, 0.45, 0.18, '$'), b(0.05, 0.05, 0.9, 0.12, 0, 1.1, '$d')], fx: ['pillow'], color: '#a8dadc', colors: ['#a8dadc', '#ffafcc', '#e9c46a', '#cdb4db', '#90be6d'], quality: 1, indoor: true, desc: 'Pour de bonnes nuits.' },
  { id: 'lit-double', name: 'Lit double Douillet', cat: 'chambre', price: 750, tier: 1, w: 2, d: 2, actions: ['dormir', 'sieste'], look: [b(0.05, 0.05, 1.9, 1.9, 0, 0.45, '$d'), b(0.08, 0.1, 1.84, 1.8, 0.45, 0.2, '$'), b(0.05, 0.05, 1.9, 0.12, 0, 1.3, '$d')], fx: ['pillow'], color: '#ffafcc', colors: ['#ffafcc', '#a8dadc', '#cdb4db', '#f4a261', '#2a9d8f'], quality: 1.3, indoor: true, desc: 'Pour deux, ou pour s’étaler.' },
  { id: 'lit-baldaquin', name: 'Lit à baldaquin Royal', cat: 'chambre', price: 4200, tier: 4, w: 2, d: 2, actions: ['dormir', 'sieste'], look: [b(0.05, 0.05, 1.9, 1.9, 0, 0.5, '#6d3b1f'), b(0.08, 0.1, 1.84, 1.8, 0.5, 0.22, '$'), b(0.05, 0.05, 0.1, 0.1, 0, 2.6, '#6d3b1f'), b(1.85, 0.05, 0.1, 0.1, 0, 2.6, '#6d3b1f'), b(0.05, 1.85, 0.1, 0.1, 0, 2.6, '#6d3b1f'), b(1.85, 1.85, 0.1, 0.1, 0, 2.6, '#6d3b1f'), b(0.05, 0.05, 1.9, 1.9, 2.6, 0.12, '$')], fx: ['pillow'], color: '#9d0208', colors: ['#9d0208', '#5a189a', '#ffd166'], quality: 1.7, decor: 3, indoor: true, desc: 'Dormez comme un roi de Balouville.' },
  { id: 'commode', name: 'Commode', cat: 'chambre', price: 200, tier: 0, w: 1, d: 1, actions: ['changer-tenue'], look: [b(0.05, 0.2, 0.9, 0.6, 0, 1.1, '$')], color: WOOD, colors: [WOOD, WHITE, '#264653'], decor: 1, desc: 'Range tout, même le bazar.' },
  { id: 'armoire', name: 'Grande armoire', cat: 'chambre', price: 380, tier: 1, w: 2, d: 1, actions: ['changer-tenue'], look: [b(0.05, 0.4, 1.9, 0.55, 0, 2.3, '$'), b(0.98, 0.38, 0.04, 0.05, 0.2, 1.9, '$d')], color: WOOD, colors: [WOOD, WHITE, '#264653', '#cdb4db'], decor: 1, desc: 'Une garde-robe pour tous les styles.' },
  { id: 'valise', name: 'Valise de vêtements', cat: 'camping', price: 35, tier: 0, w: 1, d: 1, actions: ['changer-tenue'], look: [b(0.2, 0.3, 0.6, 0.4, 0, 0.45, '$'), b(0.42, 0.45, 0.16, 0.1, 0.45, 0.1, '#333333')], color: '#bc4749', colors: ['#bc4749', '#3a86ff', '#2a9d8f'], desc: 'Changez de tenue même en camping.' },
  { id: 'coffre-jouets', name: 'Coffre à jouets', cat: 'chambre', price: 120, tier: 0, w: 1, d: 1, actions: ['jouer'], look: [b(0.1, 0.25, 0.8, 0.5, 0, 0.6, '$'), b(0.08, 0.23, 0.84, 0.54, 0.6, 0.1, '$d')], color: '#ffb703', colors: ['#ffb703', '#ef476f', '#06d6a0'], desc: 'Des heures de jeu pour les petits.' },

  // ——— Salon
  { id: 'canape', name: 'Canapé Moelleux', cat: 'salon', price: 420, tier: 0, w: 2, d: 1, actions: ['asseoir', 'sieste'], look: [b(0.05, 0.15, 1.9, 0.75, 0, 0.5, '$'), b(0.05, 0.15, 1.9, 0.2, 0.5, 0.55, '$d'), b(0.05, 0.15, 0.2, 0.75, 0.5, 0.25, '$d'), b(1.75, 0.15, 0.2, 0.75, 0.5, 0.25, '$d')], color: '#e76f51', colors: ['#e76f51', '#457b9d', '#6a994e', '#8d99ae', '#ffb703'], quality: 1, desc: 'On s’y enfonce avec plaisir.' },
  { id: 'fauteuil', name: 'Fauteuil club', cat: 'salon', price: 260, tier: 1, w: 1, d: 1, actions: ['asseoir', 'lire'], look: [b(0.1, 0.15, 0.8, 0.75, 0, 0.5, '$'), b(0.1, 0.15, 0.8, 0.2, 0.5, 0.6, '$d'), b(0.1, 0.15, 0.15, 0.75, 0.5, 0.25, '$d'), b(0.75, 0.15, 0.15, 0.75, 0.5, 0.25, '$d')], color: '#8b4513', colors: ['#8b4513', '#264653', '#b5838d'], desc: 'Pour lire au calme.' },
  { id: 'tv', name: 'Télé Cathodique', cat: 'salon', price: 280, tier: 0, w: 1, d: 1, actions: ['regarder-tv'], look: [b(0.15, 0.2, 0.7, 0.6, 0, 0.55, WOOD_D), b(0.2, 0.25, 0.6, 0.5, 0.55, 0.6, '#3a3a3a')], fx: ['screen'], quality: 0.9, desc: 'Grésille un peu.' },
  { id: 'tv-plasma', name: 'Écran plat 65"', cat: 'salon', price: 1800, tier: 2, w: 2, d: 1, actions: ['regarder-tv'], look: [b(0.1, 0.35, 1.8, 0.4, 0, 0.5, DARK), b(0.05, 0.45, 1.9, 0.08, 0.6, 1.1, '#111111')], fx: ['screen'], quality: 1.6, desc: 'Comme au cinéma.' },
  { id: 'table-basse', name: 'Table basse', cat: 'salon', price: 120, tier: 0, w: 2, d: 1, actions: [], look: [b(0.15, 0.2, 1.7, 0.6, 0.35, 0.08, '$'), b(0.2, 0.25, 1.6, 0.5, 0, 0.35, '$d')], color: WOOD, colors: [WOOD, WHITE, DARK], decor: 1, desc: 'Pour poser les pieds… ou le café.' },
  { id: 'chaine-hifi', name: 'Chaîne hi-fi', cat: 'salon', price: 320, tier: 1, w: 1, d: 1, actions: ['ecouter-musique', 'danser'], look: [b(0.15, 0.3, 0.7, 0.4, 0, 0.9, DARK), b(0.2, 0.28, 0.25, 0.05, 0.2, 0.5, '#555555'), b(0.55, 0.28, 0.25, 0.05, 0.2, 0.5, '#555555')], fx: ['screen'], desc: 'Monte le son !' },
  { id: 'bibliotheque', name: 'Bibliothèque', cat: 'salon', price: 340, tier: 0, w: 1, d: 1, actions: ['lire'], look: [b(0.05, 0.3, 0.9, 0.45, 0, 2.2, '$')], fx: ['books'], color: WOOD, colors: [WOOD, WHITE, DARK], decor: 1, desc: 'Des livres pour tous les goûts.' },
  { id: 'lampe', name: 'Lampadaire', cat: 'salon', price: 90, tier: 0, w: 1, d: 1, actions: [], look: [b(0.4, 0.4, 0.2, 0.2, 0, 0.08, DARK), b(0.47, 0.47, 0.06, 0.06, 0, 1.8, DARK), b(0.3, 0.3, 0.4, 0.4, 1.8, 0.4, '$')], fx: ['lamp'], color: '#ffe8a3', colors: ['#ffe8a3', '#ffffff', '#ffafcc'], decor: 1, desc: 'Une lumière chaleureuse.' },
  { id: 'tapis', name: 'Tapis', cat: 'deco', price: 80, tier: 0, w: 2, d: 2, actions: [], walkable: true, look: [b(0.1, 0.1, 1.8, 1.8, 0, 0.03, '$')], color: '#bc4749', colors: ['#bc4749', '#386641', '#3a86ff', '#e9c46a', '#cdb4db'], decor: 1, desc: 'Ça réunit la pièce.' },
  { id: 'plante', name: 'Plante verte', cat: 'deco', price: 60, tier: 0, w: 1, d: 1, actions: [], look: [b(0.32, 0.32, 0.36, 0.36, 0, 0.45, '$')], fx: ['leaves'], color: '#c26a3d', colors: ['#c26a3d', WHITE, DARK], decor: 1, desc: 'Un peu de nature.' },
  { id: 'tableau', name: 'Tableau abstrait', cat: 'deco', price: 150, tier: 1, w: 1, d: 1, actions: ['admirer'], look: [b(0.15, 0.45, 0.7, 0.06, 0.6, 1, '#3d2b1f'), b(0.2, 0.43, 0.6, 0.04, 0.68, 0.84, '$')], fx: ['canvas'], color: '#f4a261', colors: ['#f4a261', '#2a9d8f', '#e63946', '#6a4c93'], decor: 2, desc: 'Ça ne veut rien dire, et c’est beau.' },
  { id: 'aquarium', name: 'Aquarium tropical', cat: 'deco', price: 650, tier: 2, w: 1, d: 1, actions: ['admirer'], look: [b(0.1, 0.25, 0.8, 0.5, 0, 0.8, WOOD_D), b(0.1, 0.25, 0.8, 0.5, 0.8, 0.7, '#48cae4')], fx: ['glass'], decor: 3, desc: 'Des poissons qui ne demandent rien.' },
  { id: 'statue', name: 'Statue de marbre', cat: 'deco', price: 2400, tier: 3, w: 1, d: 1, actions: ['admirer'], look: [b(0.2, 0.2, 0.6, 0.6, 0, 0.6, '#e8e8e8'), b(0.35, 0.35, 0.3, 0.3, 0.6, 1.4, '#f5f5f5')], fx: ['statue'], decor: 4, desc: 'Classe éternelle.' },
  { id: 'cheminee', name: 'Cheminée en pierre', cat: 'salon', price: 1500, tier: 2, w: 2, d: 1, actions: ['feu-camp'], look: [b(0.05, 0.4, 1.9, 0.55, 0, 2.4, '#9e9e9e'), b(0.4, 0.35, 1.2, 0.1, 0, 0.9, '#3a3a3a')], fx: ['flame'], decor: 3, indoor: true, desc: 'Les soirées d’hiver n’ont qu’à bien se tenir.' },
  { id: 'lustre', name: 'Lustre de cristal', cat: 'deco', price: 3800, tier: 4, w: 1, d: 1, actions: ['admirer'], walkable: true, look: [b(0.47, 0.47, 0.06, 0.06, 2.2, 0.6, '#d4af37'), b(0.25, 0.25, 0.5, 0.5, 1.8, 0.4, '#e0f7ff')], fx: ['lamp'], decor: 5, desc: 'Scintillant de mille feux.' },

  // ——— Bureau
  { id: 'bureau', name: 'Bureau', cat: 'bureau', price: 180, tier: 0, w: 2, d: 1, actions: ['ecrire', 'devoirs'], look: [b(0.05, 0.1, 1.9, 0.8, 0.95, 0.1, '$'), b(0.05, 0.1, 0.5, 0.8, 0, 0.95, '$d'), b(1.8, 0.1, 0.1, 0.8, 0, 0.95, '$d')], color: WOOD, colors: [WOOD, WHITE, DARK], desc: 'Un vrai poste de travail.' },
  { id: 'ordinateur', name: 'Ordinateur Balou PC', cat: 'bureau', price: 650, tier: 0, w: 1, d: 1, actions: ['chercher-emploi', 'jouer-pc', 'programmer', 'ecrire-pc', 'commander', 'adopter', 'inviter', 'sortir', 'banque'], look: [b(0.1, 0.2, 0.8, 0.6, 0, 0.95, '#d8d8d8'), b(0.25, 0.5, 0.5, 0.1, 0.95, 0.6, DARK)], fx: ['screen'], desc: 'Annonces, jeux, courses en ligne…' },
  { id: 'pc-gamer', name: 'PC Gamer RGB', cat: 'bureau', price: 2200, tier: 2, w: 2, d: 1, actions: ['chercher-emploi', 'jouer-pc', 'programmer', 'ecrire-pc', 'commander', 'adopter', 'inviter', 'sortir', 'banque'], look: [b(0.05, 0.1, 1.9, 0.8, 0, 0.95, DARK), b(0.2, 0.5, 1.2, 0.08, 0.95, 0.75, '#111111'), b(1.5, 0.3, 0.35, 0.5, 0.95, 0.8, '#7b2cbf')], fx: ['screen'], quality: 1.5, desc: '240 images par seconde.' },
  { id: 'telephone', name: 'Téléphone fixe', cat: 'bureau', price: 50, tier: 0, w: 1, d: 1, actions: ['inviter', 'commander', 'chercher-emploi', 'sortir', 'banque'], look: [b(0.3, 0.3, 0.4, 0.4, 0, 0.9, WOOD_D), b(0.35, 0.35, 0.3, 0.3, 0.9, 0.15, '#e63946')], desc: 'Allô ?' },
  { id: 'echiquier', name: 'Table d’échecs', cat: 'bureau', price: 260, tier: 1, w: 1, d: 1, actions: ['echecs'], look: [b(0.15, 0.15, 0.7, 0.7, 0.8, 0.08, '#efe6d2'), b(0.4, 0.4, 0.2, 0.2, 0, 0.8, WOOD_D)], fx: ['chess'], desc: 'Stratégie et logique.' },

  // ——— Loisirs / compétences
  { id: 'chevalet', name: 'Chevalet', cat: 'loisirs', price: 220, tier: 0, w: 1, d: 1, actions: ['peindre'], look: [b(0.3, 0.45, 0.05, 0.05, 0, 1.6, WOOD), b(0.65, 0.45, 0.05, 0.05, 0, 1.6, WOOD), b(0.2, 0.4, 0.6, 0.06, 0.7, 0.8, '#fdfdfd')], fx: ['canvas'], desc: 'Peignez et vendez vos toiles.' },
  { id: 'guitare', name: 'Guitare', cat: 'loisirs', price: 180, tier: 0, w: 1, d: 1, actions: ['guitare'], look: [b(0.4, 0.45, 0.25, 0.1, 0, 0.5, '$'), b(0.48, 0.48, 0.08, 0.05, 0.5, 0.8, WOOD_D)], fx: ['strings'], color: '#d4a373', colors: ['#d4a373', '#e63946', DARK], desc: 'Quelques accords et c’est parti.' },
  { id: 'piano', name: 'Piano droit', cat: 'loisirs', price: 1600, tier: 2, w: 2, d: 1, actions: ['piano'], look: [b(0.05, 0.4, 1.9, 0.55, 0, 1.6, '$'), b(0.1, 0.2, 1.8, 0.25, 0.8, 0.1, '$')], fx: ['keys'], color: '#2b2d42', colors: ['#2b2d42', WOOD_D, WHITE], quality: 1.3, decor: 2, desc: 'Pour les mélomanes.' },
  { id: 'etabli', name: 'Établi', cat: 'loisirs', price: 300, tier: 0, w: 2, d: 1, actions: ['bricoler', 'reparer'], look: [b(0.05, 0.15, 1.9, 0.7, 0.9, 0.12, WOOD), b(0.1, 0.2, 0.1, 0.6, 0, 0.9, WOOD_D), b(1.8, 0.2, 0.1, 0.6, 0, 0.9, WOOD_D), b(0.4, 0.3, 0.5, 0.3, 1.02, 0.2, '#e63946')], desc: 'Fabriquez et revendez des objets.' },
  { id: 'bloc-sculpture', name: 'Bloc de sculpture', cat: 'loisirs', price: 350, tier: 1, w: 1, d: 1, actions: ['sculpter'], look: [b(0.2, 0.2, 0.6, 0.6, 0, 0.5, WOOD_D), b(0.28, 0.28, 0.44, 0.44, 0.5, 0.9, '#d9d4cc')], fx: ['statue'], desc: 'Libérez la forme cachée dans la pierre.' },
  { id: 'banc-muscu', name: 'Banc de musculation', cat: 'loisirs', price: 400, tier: 0, w: 1, d: 2, actions: ['sport'], look: [b(0.3, 0.2, 0.4, 1.6, 0.4, 0.12, DARK), b(0.4, 0.3, 0.2, 0.2, 0, 0.4, METAL), b(0.4, 1.5, 0.2, 0.2, 0, 0.4, METAL), b(0.05, 0.4, 0.9, 0.06, 1.1, 0.06, METAL)], desc: 'Gonflez vos muscles.' },
  { id: 'tapis-course', name: 'Tapis de course', cat: 'loisirs', price: 1100, tier: 2, w: 1, d: 2, actions: ['sport'], look: [b(0.15, 0.1, 0.7, 1.8, 0, 0.25, DARK), b(0.15, 0.1, 0.08, 0.1, 0.25, 1.2, METAL), b(0.77, 0.1, 0.08, 0.1, 0.25, 1.2, METAL), b(0.15, 0.08, 0.7, 0.12, 1.3, 0.12, DARK)], quality: 1.4, desc: 'Courir sans la pluie.' },
  { id: 'kit-jonglage', name: 'Kit de jonglage', cat: 'loisirs', price: 45, tier: 0, w: 1, d: 1, actions: ['jongler'], look: [b(0.3, 0.3, 0.4, 0.4, 0, 0.3, '#ef476f'), b(0.35, 0.35, 0.12, 0.12, 0.3, 0.12, '#ffd166'), b(0.52, 0.42, 0.12, 0.12, 0.3, 0.12, '#06d6a0')], desc: 'Balles et quilles.' },
  { id: 'billard', name: 'Billard', cat: 'loisirs', price: 2800, tier: 3, w: 2, d: 2, actions: ['jouer'], look: [b(0.1, 0.3, 1.8, 1.4, 0.8, 0.15, '#2d6a4f'), b(0.05, 0.25, 1.9, 1.5, 0.75, 0.08, WOOD_D), b(0.2, 0.4, 0.2, 0.2, 0, 0.8, WOOD_D), b(1.6, 1.4, 0.2, 0.2, 0, 0.8, WOOD_D)], decor: 2, desc: 'Pour briller en soirée.' },

  // ——— Jardin
  { id: 'arbre', name: 'Chêne', cat: 'jardin', price: 150, tier: 0, w: 1, d: 1, actions: [], look: [b(0.4, 0.4, 0.2, 0.2, 0, 1.2, '#6d4c41')], fx: ['leaves'], decor: 1, desc: 'De l’ombre l’été.' },
  { id: 'massif-fleurs', name: 'Massif de fleurs', cat: 'jardin', price: 70, tier: 0, w: 1, d: 1, actions: ['admirer'], walkable: false, look: [b(0.05, 0.05, 0.9, 0.9, 0, 0.18, '#6d4c41')], fx: ['flowers'], decor: 1, desc: 'Des couleurs partout.' },
  { id: 'barbecue', name: 'Barbecue', cat: 'jardin', price: 260, tier: 1, w: 1, d: 1, actions: ['griller'], look: [b(0.2, 0.25, 0.6, 0.5, 0.6, 0.35, DARK), b(0.25, 0.3, 0.05, 0.05, 0, 0.6, METAL), b(0.7, 0.7, 0.05, 0.05, 0, 0.6, METAL)], fx: ['flame'], desc: 'Grillades entre voisins.' },
  { id: 'balancoire', name: 'Balançoire', cat: 'jardin', price: 350, tier: 1, w: 2, d: 1, actions: ['jouer'], look: [b(0.05, 0.45, 0.1, 0.1, 0, 2, '#e63946'), b(1.85, 0.45, 0.1, 0.1, 0, 2, '#e63946'), b(0.05, 0.45, 1.9, 0.1, 2, 0.1, '#e63946'), b(0.7, 0.4, 0.6, 0.2, 0.5, 0.06, WOOD)], desc: 'Pour petits et grands.' },
  { id: 'piscine', name: 'Piscine', cat: 'jardin', price: 6500, tier: 3, w: 3, d: 3, actions: ['nager'], walkable: false, look: [b(0, 0, 3, 3, 0, 0.12, '#e9edf0'), b(0.2, 0.2, 2.6, 2.6, 0.04, 0.1, '#48cae4')], fx: ['water'], decor: 4, quality: 1.5, desc: 'Plouf !' },
  { id: 'portail', name: 'Muret fleuri', cat: 'jardin', price: 50, tier: 0, w: 1, d: 1, actions: [], look: [b(0, 0.4, 1, 0.2, 0, 0.6, '#d6ccc2')], fx: ['flowers'], decor: 1, desc: 'Une jolie clôture basse.' },

  // ——— Garage
  { id: 'voiture-occasion', name: 'Citadine d’occasion', cat: 'garage', price: 6000, fixedPrice: true, vehicle: true, tier: 1, w: 2, d: 3, actions: ['conduire', 'reparer'], look: [b(0.2, 0.1, 1.6, 2.8, 0.15, 0.65, '$'), b(0.35, 0.8, 1.3, 1.3, 0.8, 0.55, '#bde0fe')], fx: ['wheels', 'car'], color: '#ffb703', colors: ['#ffb703', '#e63946', '#3a86ff', '#8d99ae', WHITE], quality: 1.1, desc: 'Fini le bus bondé : les trajets fatiguent moins.' },
  { id: 'voiture-electrique', name: 'Citadine électrique Zéphyr', cat: 'garage', price: 15000, fixedPrice: true, vehicle: true, tier: 2, w: 2, d: 3, actions: ['conduire'], look: [b(0.2, 0.15, 1.6, 2.7, 0.15, 0.6, '$'), b(0.3, 0.7, 1.4, 1.5, 0.75, 0.5, '#9ad1f5')], fx: ['wheels', 'car'], color: WHITE, colors: [WHITE, '#06d6a0', '#118ab2', '#2b2d42'], quality: 1.3, desc: 'Silencieuse et écolo.' },
  { id: 'suv', name: 'SUV Balou Trek', cat: 'garage', price: 45000, fixedPrice: true, vehicle: true, tier: 3, w: 2, d: 3, actions: ['conduire', 'reparer'], look: [b(0.12, 0.08, 1.76, 2.84, 0.25, 0.85, '$'), b(0.22, 0.5, 1.56, 2, 1.1, 0.6, '#bde0fe')], fx: ['wheels', 'car'], color: '#2b2d42', colors: ['#2b2d42', '#6c757d', '#9b2226', WHITE], quality: 1.7, decor: 2, desc: 'Prêt pour toutes les aventures.' },
  { id: 'cabriolet', name: 'Cabriolet Riviera', cat: 'garage', price: 90000, fixedPrice: true, vehicle: true, tier: 3, w: 2, d: 3, actions: ['conduire'], look: [b(0.15, 0.05, 1.7, 2.9, 0.12, 0.5, '$'), b(0.3, 1.1, 1.4, 0.1, 0.62, 0.3, '#bde0fe'), b(0.35, 1.3, 1.3, 0.8, 0.5, 0.2, '#6d4c41')], fx: ['wheels', 'car'], color: '#ef476f', colors: ['#ef476f', '#ffd166', '#118ab2', WHITE], quality: 2, decor: 3, desc: 'Cheveux au vent sur la corniche.' },
  { id: 'voiture-sport', name: 'Bolide Balou GT', cat: 'garage', price: 180000, fixedPrice: true, vehicle: true, tier: 4, w: 2, d: 3, actions: ['conduire'], look: [b(0.15, 0.05, 1.7, 2.9, 0.12, 0.5, '$'), b(0.3, 1, 1.4, 1, 0.62, 0.35, '#1d3557')], fx: ['wheels', 'car'], color: '#d00000', colors: ['#d00000', '#ffba08', '#111111', WHITE, '#2a9d8f'], quality: 2.4, decor: 5, desc: 'Le rêve de tout Balouvillois.' },
  { id: 'limousine', name: 'Limousine Prestige', cat: 'garage', price: 320000, fixedPrice: true, vehicle: true, tier: 4, w: 2, d: 4, actions: ['conduire'], look: [b(0.15, 0.08, 1.7, 3.84, 0.15, 0.7, '$'), b(0.25, 0.6, 1.5, 2.6, 0.85, 0.45, '#1b1b1b')], fx: ['wheels', 'car'], color: '#111111', colors: ['#111111', WHITE, '#6c757d'], quality: 2.6, decor: 6, desc: 'Avec chauffeur imaginaire.' },
  { id: 'hypercar', name: 'Balou Hyperion', cat: 'garage', price: 650000, fixedPrice: true, vehicle: true, tier: 4, w: 2, d: 3, actions: ['conduire'], look: [b(0.12, 0.02, 1.76, 2.96, 0.1, 0.42, '$'), b(0.35, 1.05, 1.3, 0.9, 0.52, 0.28, '#0b132b'), b(0.15, 2.6, 1.7, 0.3, 0.52, 0.12, '$d')], fx: ['wheels', 'car'], color: '#ffd166', colors: ['#ffd166', '#06d6a0', '#7b2cbf', '#e5e5e5', '#111111'], quality: 3, decor: 8, desc: 'La plus belle voiture de Balouville. Point.' },
  { id: 'etagere-outils', name: 'Étagère à outils', cat: 'garage', price: 140, tier: 0, w: 1, d: 1, actions: ['reparer'], look: [b(0.05, 0.4, 0.9, 0.5, 0, 1.8, METAL)], fx: ['books'], desc: 'Tout le nécessaire du bricoleur.' },

  // ——— Animaux
  { id: 'gamelle', name: 'Gamelle', cat: 'animaux', price: 25, tier: 0, w: 1, d: 1, actions: [], look: [b(0.3, 0.3, 0.4, 0.4, 0, 0.12, '#e63946')], desc: 'Pour nourrir vos compagnons.' },
  { id: 'panier', name: 'Panier pour animal', cat: 'animaux', price: 90, tier: 0, w: 1, d: 1, actions: [], look: [b(0.1, 0.15, 0.8, 0.7, 0, 0.25, '#bc6c25'), b(0.18, 0.22, 0.64, 0.56, 0.1, 0.18, '#fefae0')], desc: 'Douillet.' },

  // ——— Construction
  { id: 'escalier', name: 'Escalier', cat: 'construction', price: 400, tier: 0, w: 1, d: 1, actions: [], walkable: true, look: [b(0, 0, 1, 0.25, 0, 0.5, '$'), b(0, 0.25, 1, 0.25, 0, 1, '$'), b(0, 0.5, 1, 0.25, 0, 1.5, '$'), b(0, 0.75, 1, 0.25, 0, 2, '$')], color: WOOD, colors: [WOOD, WHITE, DARK, '#9e9e9e'], desc: 'Relie un niveau au niveau supérieur (sous-sol, étages, grenier).' },
  { id: 'escalier-droit', name: 'Escalier droit', cat: 'construction', price: 600, tier: 0, w: 1, d: 2, actions: [], walkable: true, look: [b(0, 0.00, 1, 0.25, 0, 0.36, '$'), b(0, 0.25, 1, 0.25, 0, 0.72, '$'), b(0, 0.50, 1, 0.25, 0, 1.08, '$'), b(0, 0.75, 1, 0.25, 0, 1.44, '$'), b(0, 1.00, 1, 0.25, 0, 1.80, '$'), b(0, 1.25, 1, 0.25, 0, 2.16, '$'), b(0, 1.50, 1, 0.25, 0, 2.52, '$'), b(0, 1.75, 1, 0.25, 0, 2.88, '$')], color: '#b07a4a', colors: ['#b07a4a', '#7c5230', '#f4f4f0', '#2f3640'], desc: 'Un escalier classique sur deux cases : on monte en marchant tout droit.' },
];

CATALOG.push(...EXTRA_CATALOG);

/** équilibrage : plus un objet est beau (palier élevé), plus il est cher */
export const TIER_PRICE_MULT = [1, 2.5, 6, 12, 25];
for (const o of CATALOG) {
  if (o.fixedPrice || o.reward || o.tier >= TIER_PRICE_MULT.length) continue;
  o.price = Math.round((o.price * TIER_PRICE_MULT[o.tier]) / 10) * 10;
}
const esc = CATALOG.find((o) => o.id === 'escalier');
if (esc) esc.price = 1500;
const escD = CATALOG.find((o) => o.id === 'escalier-droit');
if (escD) escD.price = 1800;
const scoot = CATALOG.find((o) => o.id === 'scooter');
if (scoot) Object.assign(scoot, { price: 2500, tier: 1, fixedPrice: true, vehicle: true });
const fam = CATALOG.find((o) => o.id === 'voiture-familiale');
if (fam) Object.assign(fam, { price: 25000, tier: 2, fixedPrice: true, vehicle: true });
const velo = CATALOG.find((o) => o.id === 'velo');
if (velo) velo.vehicle = true;

export const CATALOG_BY_ID: Record<string, ObjDef> = Object.fromEntries(CATALOG.map((o) => [o.id, o]));

export const CATEGORY_LABELS: Record<ObjCategory, string> = {
  camping: '⛺ Camping',
  cuisine: '🍳 Cuisine',
  'salle de bain': '🛁 Salle de bain',
  chambre: '🛏️ Chambre',
  salon: '🛋️ Salon',
  bureau: '💻 Bureau',
  loisirs: '🎨 Loisirs',
  deco: '🖼️ Déco',
  jardin: '🌳 Jardin',
  garage: '🚗 Garage',
  animaux: '🐾 Animaux',
  construction: '🪜 Construction',
};

export function tierForEarned(earned: number) {
  let t = 0;
  for (const tier of TIERS) if (earned >= tier.earned) t = tier.tier;
  return t;
}

export interface FloorDef { id: string; name: string; price: number; color: string; pattern: 'plain' | 'planks' | 'tiles' | 'checker' | 'carpet' | 'stone' | 'grass' | 'concrete'; tier: number }
export const FLOORS: FloorDef[] = [
  { id: 'parquet', name: 'Parquet chêne', price: 10, color: '#c8955e', pattern: 'planks', tier: 0 },
  { id: 'parquet-fonce', name: 'Parquet wengé', price: 14, color: '#7a5233', pattern: 'planks', tier: 1 },
  { id: 'carrelage', name: 'Carrelage blanc', price: 12, color: '#e9e6df', pattern: 'tiles', tier: 0 },
  { id: 'damier', name: 'Damier rétro', price: 16, color: '#f1f1f1', pattern: 'checker', tier: 1 },
  { id: 'moquette', name: 'Moquette bleue', price: 8, color: '#7aa6c2', pattern: 'carpet', tier: 0 },
  { id: 'moquette-rose', name: 'Moquette rose', price: 8, color: '#e8a5b8', pattern: 'carpet', tier: 0 },
  { id: 'beton', name: 'Béton', price: 5, color: '#a8a8a8', pattern: 'concrete', tier: 0 },
  { id: 'terrasse', name: 'Dalles de terrasse', price: 9, color: '#c9b79c', pattern: 'stone', tier: 0 },
  { id: 'marbre', name: 'Marbre', price: 40, color: '#f3f0ea', pattern: 'tiles', tier: 3 },
  { id: 'tomettes', name: 'Tomettes', price: 15, color: '#c0603a', pattern: 'tiles', tier: 1 },
  { id: 'chevron', name: 'Parquet chevron', price: 22, color: '#b9834f', pattern: 'planks', tier: 2 },
  { id: 'paves', name: 'Pavés', price: 12, color: '#9a948a', pattern: 'stone', tier: 0 },
  { id: 'gazon', name: 'Gazon synthétique', price: 6, color: '#5fb24d', pattern: 'carpet', tier: 0 },
  { id: 'tapis-rouge', name: 'Tapis rouge', price: 25, color: '#a4161a', pattern: 'carpet', tier: 2 },
  { id: 'ardoise', name: 'Ardoise', price: 20, color: '#4a5560', pattern: 'tiles', tier: 1 },
  { id: 'terrazzo', name: 'Terrazzo', price: 28, color: '#e6ddd0', pattern: 'stone', tier: 2 },
];
for (const f of FLOORS) f.price = f.price * 3;

export const FLOORS_BY_ID: Record<string, FloorDef> = Object.fromEntries(FLOORS.map((f) => [f.id, f]));

export const WALL_COLORS = ['#f2e8cf', '#2b2d42', '#e07a5f', '#81b29a', '#f9c74f', '#ffffff', '#e9c46a', '#a8dadc', '#f4a261', '#cdb4db', '#90be6d', '#bc4749', '#8d99ae', '#d6ccc2', '#b08968', '#457b9d'];
export const WALL_PRICES = { mur: 35, porte: 250, fenetre: 220, garage: 1500, arche: 80, baie: 600, muret: 25 } as const;
export const WALL_LABELS = { mur: 'Mur', porte: 'Porte', fenetre: 'Fenêtre', garage: 'Porte de garage', arche: 'Arche', baie: 'Baie vitrée', muret: 'Muret' } as const;
export const WALL_STYLES = [
  { id: 'lisse', label: 'Enduit', price: 0 },
  { id: 'brique', label: 'Brique', price: 25 },
  { id: 'pierre', label: 'Pierre', price: 40 },
  { id: 'bois', label: 'Bardage bois', price: 30 },
  { id: 'carrelage', label: 'Faïence', price: 30 },
] as const;
