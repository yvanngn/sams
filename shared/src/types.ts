// Modèle de données du jeu « Les Sam's ». Tout l'état d'une partie tient dans GameState,
// sérialisable en JSON (sauvegardé tel quel en JSONB dans PostgreSQL).

export type Gender = 'femme' | 'homme' | 'autre';
export type AgeStage = 'bebe' | 'enfant' | 'ado' | 'adulte' | 'senior';
export type NeedKey = 'faim' | 'soif' | 'energie' | 'hygiene' | 'distraction' | 'social';
export type SkillKey =
  | 'cuisine' | 'bricolage' | 'peinture' | 'musique' | 'ecriture'
  | 'informatique' | 'charisme' | 'sport' | 'sculpture' | 'jonglage' | 'jardinage';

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
  /** siège utilisé pendant l'action (chaise près d'une table…) */
  seatId?: string;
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
  /** parents (arbre généalogique, version 5) */
  parents?: string[];
  adopted?: boolean;
  householdId: string;
  firstName: string;
  lastName: string;
  gender: Gender;
  age: number;
  stage: AgeStage;
  appearance: Appearance;
  tastes: Tastes;
  /** traits de caractère (3 max) */
  traits?: string[];
  needs: Record<NeedKey, number>;
  skills: Record<SkillKey, number>;
  /** -100 (agressif) → +100 (adorable) */
  kindness: number;
  job?: SimJob;
  pos: Pt;
  dir: 1 | -1;
  /** vu de dos (se déplace vers le haut de l'écran) */
  back?: boolean;
  path: Pt[];
  queue: ActionRun[];
  /** absent du terrain (travail, courses…) */
  away?: { reason: 'travail' | 'courses' | 'ecole' | 'balade' | 'sortie'; until: number; place?: string; live?: boolean };
  /** réaction en cours à une interaction (anim jouée par la cible) */
  react?: { anim: string; until: number; withId?: string };
  /** bulle de pensée/parole affichée au-dessus de la tête */
  bubble?: { icon: string; until: number };
  /** objets inaccessibles récemment (id → minute absolue de fin) */
  avoid?: Record<string, number>;
  /** dernière décision du libre arbitre (minute absolue) */
  nextAutonomy?: number;
  /** pnj de passage (voisin invité) */
  visitor?: { neighborId: string; leaveAt: number };
  /** souvenirs / bulles d'humeur temporaires */
  moodlets: Moodlet[];
  /** version 3 */
  ageDays?: number;
  school?: { grade: number; homework: boolean };
  wishes?: Wish[];
  fears?: string[];
  happiness?: number;
  perks?: string[];
  pension?: number;
  /** mode Activité : journée de travail en cours */
  work?: { perf: number; money: number; mood: number; next: number; event?: string; lastId?: string; expires?: number };
  /** cumul quotidien pour la personnalité */
  careToday: number;
  careSamples: number;
}

export interface Moodlet { id: string; label: string; value: number; until: number }

export type WallKind = 'mur' | 'porte' | 'fenetre' | 'garage' | 'arche' | 'baie' | 'muret';

export type WallStyle = 'lisse' | 'brique' | 'pierre' | 'bois' | 'carrelage';

export interface Floor {
  level: number;
  /** id du revêtement de sol par case (index y*w+x), null = vide (herbe au niveau 0) */
  tiles: (string | null)[];
  /** clé `${x},${y},n|w` : arête nord ou ouest de la case */
  walls: Record<string, { kind: WallKind; color: string; style?: WallStyle }>;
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
  /** version 3 : prêt bancaire, jours à découvert, bébé attendu */
  loan?: { remaining: number; daily: number };
  debtDays?: number;
  expecting?: { due: number; parents: string[] };
}

export interface Wish { id: string; kind: string; target?: string; amount?: number; label: string; icon: string; points: number }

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
  /** vie simulée (version 4) */
  life?: { job?: string; partner?: string; pets?: number; garden?: number };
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
  /** marqué par le serveur si la progression est incohérente (exclu des classements) */
  unranked?: boolean;
  /** terrain public temporaire (version 6) */
  town?: { place: string; money?: number; earned?: number };
  /** défis de la semaine (version 5) */
  challenges?: { week: number; base: Record<string, number>; claimed: string[] };
  /** version 4 : saison, météo et réglages de la partie */
  env?: { season: number; weather: Weather; temp: number };
  settings?: { aging: boolean; yearDays: number; roofs?: boolean; mode?: 'libre' | 'activite' };
  /** événements transitoires destinés à l'interface (non sauvegardés) */
  pending?: GameEvent[];
}

export type Weather = 'soleil' | 'nuageux' | 'pluie' | 'orage' | 'neige' | 'canicule';

export type GameEvent =
  | { type: 'open'; panel: 'mail' | 'jobs' | 'store' | 'pets' | 'neighbors' | 'wardrobe' | 'outing' | 'bank' | 'rewards' | 'work'; simId: string; delivery?: boolean; householdId: string }
  | { type: 'toast'; text: string; kind?: LogEntry['kind'] }
  | { type: 'sound'; id: string; simId?: string };

export interface LogEntry { day: number; minute: number; text: string; kind?: 'argent' | 'travail' | 'social' | 'info' | 'alerte' }
