# Feuille de route — Les Sam's

## ✅ Version 1 : les bases (terminée)
- Page de présentation, profil pseudo + code PIN, plusieurs parties par joueur
- Plan de Balouville : 10 terrains de maison et 2 immeubles
- Création de famille : nombre de membres libre, apparence complète, vêtements, goûts
- Mode construction : outil Pièce, murs, portes, fenêtres, porte de garage, arches, sols, peinture, annulation
- Mode achat : couleurs, rotation, déplacement, revente
- Mode vie : 6 besoins, humeur, roue d'actions, file d'actions, libre arbitre, jour et nuit, sommeil
- Kit de camping de départ, garde-manger, repas facturés quand il n'y a plus de provisions
- 12 carrières × 5 niveaux, promotions, compétences, vente des œuvres
- Avance rapide quand toute la famille dort ou travaille
- Sauvegarde PostgreSQL (automatique + copie de secours locale), détection de conflit entre appareils
- Déploiement automatique sur zedtk.com/sams, tests unitaires, API et de bout en bout sur mobile

## ✅ Version 2 : la vie de quartier (terminée)
- Sous-sol, étages et grenier reliés par escalier
- Immeubles : plusieurs familles et appartements, loyer, changement de famille active
- Relations : amitié, amour, couple, emménagement d'un voisin, ennemis et bagarres
- 10 voisins, invitations, visites spontanées
- Personnalité évolutive : gentil si bien soigné, agressif si délaissé
- BalouMarché : courses sur place ou livraison, plat préféré
- Animaux (chien, chat, lapin), que les sims nourrissent d'eux-mêmes
- Catalogue débloqué en 5 paliers, voiture d'occasion puis bolide
- Garde-robe en jeu
- Son entièrement synthétisé : effets, voix « simlish », musique générative, ambiance

## ✅ Version 2.5 : finitions (terminée le 5 décembre)
- **Animations** : déplacements en 8 directions, personnages vus de dos, assis dans le sens des chaises et canapés, assis à table pour manger, écrire ou faire ses devoirs
- **Performances** : grille de navigation numérique mise en cache et A* sur tableaux typés (simulation 2,8× plus rapide), 15 images/s quand rien ne bouge
- **Boutique doublée** : 161 objets (contre 76), dont 12 récompenses de carrière
- **Personnalisation** : 22 coiffures, 16 hauts, 10 bas, 16 accessoires, 12 teintes de peau, 10 couleurs d'yeux, 18 couleurs de cheveux, 28 couleurs de vêtements, plus une couleur libre partout
- **Corrections** : objets de départ toujours accessibles, libre arbitre qui ne reste plus bloqué devant un objet inaccessible

## ✅ Version 3 : le temps qui passe (terminée)
- [x] Anniversaires et vieillissement (bébé → enfant → ado → adulte → senior), réglables (activés ou non, durée d'une année)
- [x] Naissances (couples) et adoption d'enfants ; soins des bébés (biberon, couche, câlins)
- [x] École : devoirs, moyenne sur 20, bulletin chaque vendredi, aide aux devoirs, bourse d'excellence
- [x] Souhaits (3 par sim, renouvelés chaque matin) et peurs, points de bonheur
- [x] Récompenses de vie à acheter avec les points de bonheur (élixir, talent, endurance…)
- [x] 20 traits de caractère choisis à la création (3 maximum, avec incompatibilités)
- [x] Récompenses de carrière : un objet exclusif au 3e niveau de chaque carrière
- [x] Banque : prêt avec remboursement quotidien ; huissier après 3 jours à découvert
- [x] Retraite des seniors avec pension
- [ ] Arbre généalogique *(reporté en version 5)*

## ✅ Version 4 : la ville vivante (terminée)
- [x] 8 lieux publics à visiter : parc, café, salle de sport, cinéma, musée, médiathèque, plage, club (horaires, prix, rencontres)
- [x] Voisins qui ont leur propre vie : emplois, couples, animaux, emménagements, relatés dans la Gazette quotidienne
- [x] Saisons (7 jours chacune), météo quotidienne (soleil, nuages, pluie, orage, neige, canicule) avec effets sur l'humeur, la soif, la plage et le potager
- [x] Rendu saisonnier : herbe et feuillage qui changent, neige, pluie et orage animés
- [x] Événements : fête de quartier un samedi sur deux, anniversaire de Balouville, fêtes de fin d'année
- [x] Jardinage : potager (planter, arroser, désherber, récolter selon la saison), composteur, compétence Jardinage
- [x] Toits automatiques (vue extérieure), baies vitrées, murets, 5 styles de murs (enduit, brique, pierre, bois, faïence), 16 revêtements de sol
- [ ] Lieux publics visitables en 3D (terrains communautaires) *(les sorties se font pour l'instant hors écran)*

## ✅ Version 4.5 : consolidation (terminée le 6 décembre)
- [x] Le serveur vérifie la cohérence des sauvegardes : le temps ne recule pas, la vitesse et les gains restent possibles ; sinon la partie passe « hors classement »
- [x] Déménagement en une seule opération côté serveur (transaction)
- [x] Lavabo dans chaque appartement ; le libre arbitre va au lavabo quand la douche est occupée ou réservée
- [x] Simulation automatique de 30 jours (`tests/unit/economie.test.ts`) : mode Activité plafonné (+5 % de salaire, primes ≤ 60 §/jour)
- [x] `life.ts` découpé : `actions.ts`, `autonomy.ts`, `pets.ts`, `household.ts`

## ✅ Version 5 : social et multijoueur (terminée le 6 décembre)
- [x] Partager sa maison (☰ → 🌍 Partager) et visiter celle d'un ami avec son pseudo, en lecture seule
- [x] Galerie des maisons partagées (récentes / plus aimées) avec « J'aime »
- [x] Défis hebdomadaires communs à tous les joueurs (3 par semaine, 500 § chacun) et classement
- [x] Arbre généalogique (couples, enfants nés ou adoptés)
- ~~Albums photo~~ (abandonné)

## ✅ Version 5.5 : application (terminée le 6 décembre)
- [x] Application installable (manifeste, icônes, service worker)
- [x] Jeu hors ligne : copie locale des parties, synchronisation automatique au retour du réseau
- [x] Notifications : retour du travail ou de l'école, décision au travail, faim (jeu ouvert en arrière-plan)

## ✅ Version 6 : la ville visible (terminée le 6 décembre)
- [x] Parc, Café du Port et Salle de sport : on y va vraiment (terrains publics avec habitants), jusqu'à 6 h, pendant que la maison continue de vivre
- [x] Voisins qui passent sur le trottoir : les saluer ou les inviter à entrer
- [x] Toits des maisons en L, en T… (un toit à deux pans par partie de la maison)
- [x] Escalier droit sur deux cases

## 🔜 Version 7 : idées
- [ ] Cinéma, musée, plage et club visibles à leur tour
- [ ] Copier une maison de la galerie dans sa partie (plans partagés)
- [ ] Animaux promenés par les passants, voitures qui circulent
- [ ] Toits en croupe et lucarnes ; escaliers en colimaçon

## 🎨 Améliorations continues (voir AUDIT.md)
- [ ] Graphismes dessinés à la main (remplacement progressif du rendu procédural)
- [ ] Toits à plusieurs pans pour les formes en L, escaliers droits sur deux cases
- [ ] Mode daltonien, taille du texte, traductions
- [ ] Tableau de bord d'administration (parties hors classement, statistiques)
