// Options de personnalisation des personnages.

export const SKIN_TONES = ['#ffe0c7', '#f6cfa8', '#e8b48a', '#c98d5e', '#a86b42', '#7d4a2b', '#5a3420', '#fff0e1', '#f1c27d', '#d9a066', '#8d5524', '#3d2314'];
export const HAIR_COLORS = ['#1f1a17', '#4a2f1d', '#7a4b2a', '#b5793c', '#e2b866', '#f3e0a1', '#b3392b', '#e8833a', '#d9d9d9', '#6b4bd6', '#2c9e8f', '#ef6aa8', '#ffffff', '#3a86ff', '#06d6a0', '#ff7b00', '#8b0000', '#c0c0c0'];
export const EYE_COLORS = ['#3b2a1a', '#5a7d2a', '#2d6fb5', '#6a6a6a', '#8b5a2b', '#3aa08c', '#7fc8f8', '#9b5de5', '#c99b38', '#111111'];
export const CLOTH_COLORS = [
  '#e4572e', '#f3a712', '#ffd23f', '#76b041', '#2a9d8f', '#3a86ff', '#6a4c93', '#ef476f',
  '#f4f1de', '#264653', '#2b2d42', '#8d99ae', '#a0522d', '#ffffff', '#111111', '#f28482',
  '#bde0fe', '#ffafcc', '#cdb4db', '#caffbf', '#9b2226', '#005f73', '#ee9b00', '#7f5539', '#588157', '#c9184a', '#3c096c', '#e9d8a6',
];

export interface StyleOption { id: string; label: string }

export const HAIR_STYLES: StyleOption[] = [
  { id: 'court', label: 'Court' },
  { id: 'rase', label: 'Rasé' },
  { id: 'meche', label: 'Mèche' },
  { id: 'carre', label: 'Carré' },
  { id: 'long', label: 'Long' },
  { id: 'queue', label: 'Queue de cheval' },
  { id: 'chignon', label: 'Chignon' },
  { id: 'afro', label: 'Afro' },
  { id: 'couettes', label: 'Couettes' },
  { id: 'crete', label: 'Crête' },
  { id: 'boucles', label: 'Boucles' },
  { id: 'chauve', label: 'Chauve' },
  { id: 'tresses', label: 'Tresses' },
  { id: 'dreads', label: 'Dreadlocks' },
  { id: 'frange', label: 'Frange droite' },
  { id: 'mulet', label: 'Mulet' },
  { id: 'banane', label: 'Banane' },
  { id: 'ondule', label: 'Long ondulé' },
  { id: 'pixie', label: 'Pixie' },
  { id: 'bob', label: 'Bob' },
  { id: 'haut', label: 'Chignon haut' },
  { id: 'macarons', label: 'Macarons' },
];

export const TOPS: StyleOption[] = [
  { id: 'tshirt', label: 'T-shirt' },
  { id: 'chemise', label: 'Chemise' },
  { id: 'pull', label: 'Pull' },
  { id: 'debardeur', label: 'Débardeur' },
  { id: 'veste', label: 'Veste' },
  { id: 'robe', label: 'Robe' },
  { id: 'sweat', label: 'Sweat à capuche' },
  { id: 'costume', label: 'Costume' },
  { id: 'polo', label: 'Polo' },
  { id: 'mariniere', label: 'Marinière' },
  { id: 'hawaienne', label: 'Chemise hawaïenne' },
  { id: 'salopette', label: 'Salopette' },
  { id: 'kimono', label: 'Kimono' },
  { id: 'doudoune', label: 'Doudoune' },
  { id: 'blouse', label: 'Blouse à volants' },
  { id: 'carreaux', label: 'Chemise à carreaux' },
];

export const BOTTOMS: StyleOption[] = [
  { id: 'jean', label: 'Jean' },
  { id: 'short', label: 'Short' },
  { id: 'jupe', label: 'Jupe' },
  { id: 'pantalon', label: 'Pantalon' },
  { id: 'jogging', label: 'Jogging' },
  { id: 'cargo', label: 'Cargo' },
  { id: 'legging', label: 'Legging' },
  { id: 'jupe-longue', label: 'Jupe longue' },
  { id: 'pantacourt', label: 'Pantacourt' },
  { id: 'slim', label: 'Slim' },
];

export const ACCESSORIES: StyleOption[] = [
  { id: 'aucun', label: 'Aucun' },
  { id: 'lunettes', label: 'Lunettes' },
  { id: 'casquette', label: 'Casquette' },
  { id: 'bonnet', label: 'Bonnet' },
  { id: 'noeud', label: 'Nœud' },
  { id: 'barbe', label: 'Barbe' },
  { id: 'moustache', label: 'Moustache' },
  { id: 'boucles', label: "Boucles d'oreilles" },
  { id: 'chapeau', label: 'Chapeau' },
  { id: 'couronne', label: 'Couronne' },
  { id: 'echarpe', label: 'Écharpe' },
  { id: 'collier', label: 'Collier' },
  { id: 'bandana', label: 'Bandana' },
  { id: 'casque', label: 'Casque audio' },
  { id: 'rousseur', label: 'Taches de rousseur' },
  { id: 'monocle', label: 'Monocle' },
];

export const TASTE_OPTIONS = {
  food: ['Pizza', 'Sushi', 'Couscous', 'Salade', 'Burger', 'Crêpes', 'Pâtes', 'Curry'],
  color: ['Rouge', 'Bleu', 'Vert', 'Jaune', 'Violet', 'Rose', 'Noir', 'Blanc'],
  music: ['Pop', 'Rock', 'Jazz', 'Classique', 'Rap', 'Électro', 'Reggae', 'Chanson'],
  hobby: ['Peinture', 'Musique', 'Écriture', 'Jeux vidéo', 'Sport', 'Bricolage', 'Cuisine', 'Jonglage', 'Sculpture'],
} as const;

export const FIRST_NAMES = {
  femme: ['Léa', 'Chloé', 'Inès', 'Manon', 'Jade', 'Louise', 'Zoé', 'Lina', 'Rose', 'Nina', 'Alice', 'Mila', 'Sarah', 'Yasmine', 'Lou', 'Ambre'],
  homme: ['Lucas', 'Hugo', 'Nathan', 'Léo', 'Gabriel', 'Adam', 'Raphaël', 'Noah', 'Tom', 'Sacha', 'Yanis', 'Jules', 'Malo', 'Rayan', 'Paul', 'Enzo'],
  autre: ['Camille', 'Charlie', 'Alex', 'Sam', 'Eden', 'Noa', 'Andréa', 'Maxime'],
};

export const LAST_NAMES = ['Martin', 'Bernard', 'Dubois', 'Moreau', 'Laurent', 'Garcia', 'Roux', 'Fontaine', 'Benali', 'Nguyen', 'Petit', 'Lefèvre', 'Diallo', 'Mercier', 'Balou', 'Chevalier'];

export const AGE_STAGES = [
  { id: 'bebe', label: 'Bébé', min: 0, max: 4 },
  { id: 'enfant', label: 'Enfant', min: 5, max: 12 },
  { id: 'ado', label: 'Ado', min: 13, max: 17 },
  { id: 'adulte', label: 'Adulte', min: 18, max: 64 },
  { id: 'senior', label: 'Senior', min: 65, max: 95 },
] as const;

export function stageForAge(age: number) {
  if (age <= 4) return 'bebe' as const;
  if (age <= 12) return 'enfant' as const;
  if (age <= 17) return 'ado' as const;
  if (age <= 64) return 'adulte' as const;
  return 'senior' as const;
}
