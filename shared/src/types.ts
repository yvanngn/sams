// Modèle de données du jeu « Les Sam's ». Tout l'état d'une partie tient dans GameState,
// sérialisable en JSON (sauvegardé tel quel en JSONB dans PostgreSQL).

export type Gender = 'femme' | 'homme' | 'autre';
export type AgeStage = 'enfant' | 'ado' | 'adulte' | 'senior';
export type NeedKey = 'faim' | 'soif' | 'energie' | 'hygiene' | 'distraction' | 'social';
export type SkillKey =
  | 'cuisine' | 'bricolage' | 'peinture' | 'musique' | 'ecriture'
  | 'informatique' | 'charisme' | 'sport' | 'sculpture' | 'jonglage';

export interface Appearance {
  skin: string;
  hairStyle: string;
  hairColor: string;
  eyeColor: string;
  /** 0.85 (petit) → 1.15 (grand) */
  height: number;
  /** 0.8 (mince) → 1.35 (fort) */
  weight: number;
  top: string;
  topColor: string;
  bottom: string;
  bottomColor: string;
  shoesColor: string;
  accessory: string;
}

export interface Tastes {
  food: string;
  color: string;
  music: string;
  hobby: string;
}

export interface Pt { x: number; y: number; l: number }

export interface ActionRun {
  uid: string;
  def: string;
  objId?: string;
  simId?: string;
  petId?: string;
  /** destination simple (« aller ici ») */
  tile?: Pt;
  /** minutes déjà effectuées */
  progress: number;
  started: boolean;
  /** tentative de chemin échouée */
  failed?: boolean;
  /** action déclenchée par le libre arbitre */
  auto?: boolean;
  /** minutes passées à attendre que l'objet se libère */
  waited?: number;
  arrived?: boolean;
  /** produit consommé (repas) */
  product?: string;
}

export interface SimJob {
  careerId: string;
  level: number; // 0-based
  performance: number; // 0..100
  daysWorked: number;
  /** jour (index) du dernier salaire versé */
  lastPaidDay: number;
}

export interface Sim {
  id: string;
  householdId: string;
  firstName: string;
  lastName: string;
  gender: Gender;
  age: number;
  stage: AgeStage;
  appearance: Appearance;
  tastes: Tastes;
  needs: Record<NeedKey, number>;
  skills: Record<SkillKey, number>;
  /** -100 (agressif) → +100 (adorable) */
  kindness: number;
  job?: SimJob;
  pos: Pt;
  dir: 1 | -1;
  path: Pt[];
  queue: ActionRun[];
  /** absent du terrain (travail, courses…) */
  away?: { reason: 'travail' | 'courses' | 'ecole' | 'balade'; until: number };
  /** réaction en cours à une interaction (anim jouée par la cible) */
  react?: { anim: string; until: number; withId?: string };
  /** bulle de pensée/parole affichée au-dessus de la tête */
  bubble?: { icon: string; until: number };
  /** dernière décision du libre arbitre (minute absolue) */
  nextAutonomy?: number;
  /** pnj de passage (voisin invité) */
  visitor?: { neighborId: string; leaveAt: number };
  /** souvenirs / bulles d'humeur temporaires */
  moodlets: Moodlet[];
  /** cumul quotidien pour la personnalité */
  careToday: number;
  careSamples: number;
}

export interface Moodlet { id: string; label: string; value: number; until: number }

export type WallKind = 'mur' | 'porte' | 'fenetre' | 'garage' | 'arche';

export interface Floor {
  level: number;
  /** id du revêtement de sol par case (index y*w+x), null = vide (herbe au niveau 0) */
  tiles: (string | null)[];
  /** clé `${x},${y},n|w` : arête nord ou ouest de la case */
  walls: Record<string, { kind: WallKind; color: string }>;
}

export interface PlacedObject {
  id: string;
  type: string;
  x: number;
  y: number;
  l: number;
  rot: 0 | 1 | 2 | 3;
  color?: string;
  householdId?: string;
  /** état propre à l'objet (œuvre en cours, plat préparé…) */
  data?: Record<string, number | string | boolean>;
}

export interface Pet {
  id: string;
  householdId: string;
  name: string;
  species: 'chien' | 'chat' | 'lapin';
  color: string;
  pos: Pt;
  path: Pt[];
  dir: 1 | -1;
  needs: { faim: number; affection: number };
  wanderAt: number;
}

export interface Household {
  id: string;
  name: string;
  money: number;
  earnedTotal: number;
  simIds: string[];
  /** zone de l'appartement (immeuble) */
  zone?: { x0: number; y0: number; x1: number; y1: number; label: string };
  /** produits du garde-manger (id produit → portions) */
  pantry: Record<string, number>;
  pets: Pet[];
  jobOffers: string[];
  /** catalogue : objets débloqués par achats coûteux / progression */
  unlocks: string[];
}

export interface Relationship {
  amitie: number; // -100..100
  amour: number; // 0..100
  statut: 'inconnus' | 'connaissances' | 'amis' | 'meilleurs amis' | 'amoureux' | 'en couple' | 'ennemis';
  together?: boolean;
}

export interface Mail {
  id: string;
  day: number;
  from: string;
  subject: string;
  body: string;
  read: boolean;
  householdId?: string;
  offerCareer?: string;
}

export interface Neighbor {
  id: string;
  firstName: string;
  lastName: string;
  gender: Gender;
  age: number;
  stage: AgeStage;
  appearance: Appearance;
  tastes: Tastes;
  kindness: number;
  address: string;
}

export type LotKind = 'maison' | 'immeuble';

export interface GameState {
  v: 1;
  lotId: string;
  lot: { w: number; h: number; kind: LotKind; name: string };
  time: { day: number; minute: number };
  speed: number;
  floors: Floor[];
  objects: PlacedObject[];
  sims: Sim[];
  households: Household[];
  activeHousehold: string;
  selectedSim?: string;
  relationships: Record<string, Relationship>;
  mail: Mail[];
  neighbors: Neighbor[];
  log: LogEntry[];
  seq: number;
  stats: { playMinutes: number };
  /** événements transitoires destinés à l'interface (non sauvegardés) */
  pending?: GameEvent[];
}

export type GameEvent =
  | { type: 'open'; panel: 'mail' | 'jobs' | 'store' | 'pets' | 'neighbors' | 'wardrobe'; simId: string; delivery?: boolean; householdId: string }
  | { type: 'toast'; text: string; kind?: LogEntry['kind'] }
  | { type: 'sound'; id: string; simId?: string };

export interface LogEntry { day: number; minute: number; text: string; kind?: 'argent' | 'travail' | 'social' | 'info' | 'alerte' }
