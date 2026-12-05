# Décisions prises pendant le développement (nuit du 4 au 5 décembre 2026)

Le cahier des charges laissait certains points ouverts : voici les choix faits, faciles à changer.

## Technique
- **TypeScript partout**, monorepo npm (`shared`, `server`, `client`).
- **Le moteur de simulation est dans `shared/`** et tourne dans le navigateur : le serveur ne fait que stocker les parties. Le temps s'arrête donc naturellement quand le jeu est fermé.
- **Serveur** : Fastify 5 + Drizzle ORM + PostgreSQL. La partie complète est sauvegardée en JSONB (une ligne par famille/terrain), avec un numéro de révision pour détecter les conflits entre deux appareils.
- **Rendu** : PixiJS 8, 2D isométrique. Les objets sont dessinés à partir de « boîtes » colorées (recoloriables) ; les personnages sont des SVG générés (même code pour la création de sim, les portraits et le jeu).
- **Sauvegarde** : automatique toutes les 45 s, au changement de mode, quand l'appli passe en arrière-plan, plus une copie locale de secours (fermeture brutale).
- **Comptes** : pseudo + PIN de 4 à 6 chiffres, haché avec scrypt ; blocage 10 min après 8 erreurs ; limitation de débit sur la connexion.

## Jeu
- **Chaque joueur a sa propre Balouville** (12 terrains, dont 2 immeubles). Un même terrain ne peut accueillir qu'une partie par joueur.
- **Besoins** : faim, soif, énergie, hygiène, distraction, social. L'**humeur** est calculée à partir d'eux (plus la déco et les « ressentis »). « Fatigue » et « énergie » ont été fusionnées en une seule jauge pour rester lisible sur mobile.
- **Fonds** : 7 000 § moins le prix du terrain (1 200 à 4 200 §). En immeuble : 3 000 § par famille et un loyer de 60 §/jour.
- **Catalogue débloqué** selon le total gagné : 800 § (Confort), 4 000 § (Aisé), 12 000 § (Prestige), 35 000 § (Luxe, avec la voiture de sport).
- **12 carrières × 5 niveaux**. Promotion = performance élevée + niveau de compétence suffisant. Les enfants et ados vont à l'école en semaine.
- **Personnalité** : chaque jour, la gentillesse monte si l'humeur moyenne a été bonne et baisse sinon ; en dessous de −40, le sim insulte et cherche la bagarre de lui-même.
- **Niveaux** : sous-sol, rez-de-chaussée, 1er étage, grenier. Un sol d'étage doit reposer sur un sol ou un mur du dessous ; l'escalier se trouve dans Achat → Construction.
- **Les sims ne vieillissent pas** (pour l'instant) et il n'y a pas de naissance.
- **Courses** : boîte aux lettres → « Aller au BalouMarché » (le sim s'absente une heure) ou commande en ligne (+15 § de livraison). Sans provisions, chaque repas est facturé.
- **Voisins** : 10 voisins générés, à inviter par téléphone ou ordinateur. Un voisin très amoureux peut emménager.
- **Interface** : murs « coupés » par défaut pour bien voir l'intérieur (Menu → murs pleins). Construction et Achat mettent le jeu en pause.

## Limites connues
- Les graphismes sont procéduraux (pas de sprites dessinés à la main) : on peut les remplacer plus tard.
- Son entièrement synthétisé (Web Audio) : aucun fichier audio, réglable dans le menu.
- Le libre arbitre est volontairement simple.

## Session du 5 décembre (après-midi) : versions 2.5, 3 et 4
- **Navigation** : grille numérique (tableaux typés) mise en cache et invalidée par `markDirty()` à chaque modification de la maison ; A* en 8 directions (pas de coin de mur coupé en diagonale).
- **Orientation** : face/dos et gauche/droite calculés sur les axes de l'écran ; sièges orientés selon la rotation de l'objet ; une chaise voisine d'une table est utilisée automatiquement pour manger, écrire ou faire ses devoirs.
- **Libre arbitre** : un objet inaccessible est évité pendant 3 h, ce qui empêchait auparavant certaines familles de manger. Le kit de départ est placé pour rester accessible.
- **Âges** : 1 an de sim = 5 jours par défaut (réglable de 3 à 10, ou désactivé). Nouveau stade « bébé » (0-4 ans) : immobile, il dépend des adultes. Pas de décès (jeu tout public) : les seniors restent seniors.
- **Naissances** : action « Avoir un bébé » pour un couple adulte du même foyer (amour ≥ 80), naissance 3 jours plus tard, sans détail biologique.
- **Saisons** : 7 jours chacune, une année de calendrier = 28 jours.
- **Sorties** : les lieux publics se visitent hors écran (absence de 2 à 3 h, effets au retour). Des terrains communautaires en 3D sont prévus plus tard.
- **Voisins simulés** : une vie légère (emploi, couple, animaux, emménagements) racontée dans la Gazette, sans simulation complète des autres foyers.
- **Banque** : intérêts de 10 %, remboursement en 30 jours, plafond = 2 000 § + 50 % des gains totaux ; huissier après 3 jours à découvert.
- **Récompenses de carrière** : un objet par carrière, débloqué au 3e niveau (palier « 99 » du catalogue, prix 0).
- **Toits** : vue extérieure à activer dans le menu (sinon on ne verrait pas l'intérieur) ; un toit à quatre pans par bloc de pièces.
