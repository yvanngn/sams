# Feuille de route — Les Sam's

## ✅ Version 1 : les bases (terminée)
- Page de présentation, profil pseudo + code PIN, plusieurs parties par joueur
- Plan de Balouville : 10 terrains de maison et 2 immeubles
- Création de famille : nombre de membres libre, apparence complète, vêtements, goûts
- Mode construction : outil Pièce, murs, portes, fenêtres, porte de garage, arches, sols, peinture, annulation
- Mode achat : environ 70 objets dans 12 catégories, couleurs, rotation, déplacement, revente
- Mode vie : 6 besoins, humeur, roue d'actions, file d'actions, libre arbitre, jour et nuit, sommeil
- Kit de camping de départ, garde-manger, repas facturés quand il n'y a plus de provisions
- 12 carrières × 5 niveaux, promotions, 10 compétences, vente des œuvres
- Avance rapide quand toute la famille dort ou travaille
- Sauvegarde PostgreSQL (automatique + copie de secours locale), détection de conflit entre appareils
- Déploiement Docker + GitHub Actions, tests unitaires, API et de bout en bout sur mobile

## ✅ Version 2 : la vie de quartier (terminée)
- Sous-sol, étages et grenier reliés par escalier
- Immeubles : plusieurs familles et appartements, loyer, changement de famille active
- Relations : amitié, amour, couple, emménagement d'un voisin, ennemis et bagarres
- 10 voisins, invitations, visites spontanées
- Personnalité évolutive : gentil si bien soigné, agressif si délaissé
- BalouMarché : courses sur place ou livraison, plat préféré
- Animaux (chien, chat, lapin), que les sims nourrissent d'eux-mêmes
- Catalogue débloqué en 5 paliers, voiture d'occasion puis bolide
- Garde-robe : changer de tenue et de coiffure en jeu
- Son entièrement synthétisé : effets, voix « simlish », musique générative, ambiance jour et nuit
- Performances : A* sur tas binaire, carte d'occupation mise en cache, sol pré-rendu, 50 images/s sur mobile

## 🔜 Version 3 : le temps qui passe
- [ ] Anniversaires et vieillissement (enfant → ado → adulte → senior), avec gâteau
- [ ] Naissances et adoption d'enfants ; arbre généalogique
- [ ] Devoirs et notes scolaires qui influencent l'avenir
- [ ] Souhaits et peurs (objectifs à court terme qui donnent des points de bonheur)
- [ ] Traits de caractère choisis à la création (sportif, gourmand, timide…)
- [ ] Récompenses de carrière (objets exclusifs)
- [ ] Factures détaillées et possibilité de faire un prêt

## 🔭 Version 4 : la ville vivante
- [ ] Lieux publics à visiter : parc, café, salle de sport, cinéma (nouveaux terrains « communautaires »)
- [ ] Voisins qui ont leur propre vie (simulation légère des autres familles de la ville)
- [ ] Événements : fête de quartier, anniversaire de Balouville, météo et saisons (neige, pluie)
- [ ] Jardinage : potager, récolte, vente au marché
- [ ] Toits automatiques et plus de styles d'architecture (murs arrondis, terrasses, piscines à débordement)

## 🌐 Version 5 : social et multijoueur
- [ ] Visiter le terrain d'un ami (lecture seule) avec son pseudo
- [ ] Partage de maisons et de familles (galerie)
- [ ] Défis hebdomadaires
- [ ] Application installable (PWA) avec mode hors ligne et synchronisation
- [ ] Notifications : « Votre sim rentre du travail »

## 🎨 Améliorations continues
- [ ] Graphismes dessinés à la main (remplacement progressif du rendu procédural)
- [ ] Animations plus riches (marche en diagonale, s'asseoir sur les chaises orientées)
- [ ] Mode daltonien et réglage de la taille du texte
- [ ] Traductions (anglais, espagnol)
- [ ] Tableau de bord d'administration (nombre de joueurs, sauvegardes)
