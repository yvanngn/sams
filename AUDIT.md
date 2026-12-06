# Audit de « Les Sam's » — 5 décembre 2026

Périmètre : le jeu complet après les versions 1 à 4. On a regardé le gameplay, l'ergonomie mobile, les performances, la sécurité, le code et les tests.

Méthode :
- tests automatiques ;
- simulations longues (14 jours en autonomie, maison et immeuble) ;
- captures d'écran sur mobile (Pixel 7, 390×844) ;
- profilage du moteur avec `node --cpu-prof` ;
- relecture du code.

Légende : 🔴 à corriger en priorité · 🟠 important · 🟢 mineur · ✅ corrigé pendant l'audit.

---

## 1. Synthèse

| Domaine | Note | En bref |
|---|---|---|
| Gameplay | 7,5/10 | Très riche : vie quotidienne, carrières, relations, âges, saisons, jardinage. L'équilibrage reste à affiner. |
| Ergonomie mobile | 8/10 | Tout se fait au doigt (roue, pincer, glisser). Le HUD tient sur 390 px. La création de sim est longue sur petit écran. |
| Performances | 8/10 | Moteur rapide : 7 jours avec 8 sims en ~0,7 s de calcul. Rendu à mesurer sur de vrais téléphones d'entrée de gamme. |
| Sécurité | 7/10 | PIN haché (scrypt), sessions hachées, limitation de débit. Le serveur fait confiance à l'état envoyé par le client. |
| Code | 7/10 | TypeScript strict, moteur partagé et testable. Deux fichiers trop gros, pas de linter. |
| Tests | 7,5/10 | 36 tests unitaires et API, 8 parcours de bout en bout sur mobile. Pas de mesure de couverture. |

---

## 2. Gameplay

**Points forts**
- La boucle de base fonctionne : besoins, roue d'actions, libre arbitre, travail, salaire, achats, construction.
- La progression a plusieurs niveaux : compétences, 5 paliers de catalogue, 60 postes (12 carrières × 5 niveaux), récompenses de carrière, souhaits et points de bonheur.
- La vie s'étale dans le temps : âges, naissances, école, retraite, saisons, événements, Gazette.
- Les traits de caractère ont de vrais effets : envies, vitesse des besoins, apprentissage, relations.

**Problèmes constatés**
- ✅ Certains objets de départ étaient inaccessibles (kit de camping trop serré). Le libre arbitre retentait sans fin la même action, et des familles mouraient de faim en autonomie. **Corrigé** : placement vérifié et objets inaccessibles évités pendant 3 h. Un test de 14 jours le surveille désormais.
- 🟠 **La personnalité bascule trop vite** : en 14 jours, la gentillesse atteint souvent ±100. Le pas quotidien (+5 / −7) est trop fort. *Recommandation* : ±2 par jour et une inertie au-delà de ±60.
- 🟠 **L'hygiène baisse en immeuble** : une seule douche par appartement, souvent occupée, et les sims attendent puis abandonnent. *Recommandation* : laisser le libre arbitre choisir le lavabo quand la douche est prise ; afficher « occupé » dans la roue.
- 🟠 **Économie** : un adulte gagne 70 à 650 §/jour et les factures sont faibles. Avec deux salaires, l'argent devient abondant vers le jour 15. *Recommandation* : factures proportionnelles à la surface construite, entretien des appareils, objets de luxe plus chers.
- 🟢 Les sorties en ville se passent hors écran. C'est fonctionnel mais moins vivant que de vrais terrains publics (prévu en version 5).
- 🟢 Les voisins simulés n'existent que dans la Gazette : ils ne se croisent jamais à l'écran sans invitation.
- 🟢 Pas de mort de vieillesse (choix « tout public » assumé) : à terme, une famille grossit jusqu'à la limite de 8.

## 3. Ergonomie mobile

**Points forts**
- Cibles tactiles d'au moins 40 px, vérifiées par un test automatique.
- Aucun débordement horizontal.
- Roue d'actions radiale qui reste à l'écran, panneaux qu'on ferme en glissant vers le bas, retours par vibration.
- Pause automatique en construction et en achat. Construire une pièce d'un seul glissé est très efficace au doigt.
- Mode paysage pris en charge (barres d'outils repositionnées).

**Problèmes**
- ✅ Les vignettes du catalogue débordaient sur le texte (règle CSS trop large sur `#game canvas`). **Corrigé.**
- 🟠 **La création de sim est longue sur téléphone** : 6 onglets et beaucoup de défilement. *Recommandation* : aperçu fixé en haut, onglets en bas, et une option « tenue complète » aléatoire par onglet.
- 🟠 **Roue sociale chargée** : jusqu'à 16 options sur deux anneaux. *Recommandation* : regrouper par catégories (Amical, Romantique, Méchant, Famille), comme dans les jeux de référence.
- 🟢 La barre du bas est juste à 390 px (5 boutons). Prévoir un bouton « Plus » sous 360 px.
- 🟢 Pas de tutoriel interactif : seul le panneau d'accueil guide. Un premier objectif guidé (« Trouvez un emploi ») aiderait.

## 4. Performances

| Mesure | Avant | Après |
|---|---|---|
| Simulation : 7 jours, 8 sims, 1 animal (pas d'1 minute) | ~2 000 ms | **~700 ms** |
| Recherche de chemin | Clés texte et `Map` | Tableaux typés, cache de navigation |
| Images/s à l'arrêt (mobile) | 50 | **15** (remonte au moindre toucher) |
| Sol et décor | Redessinés à chaque modification | Mis en cache en texture |

- ✅ Le profilage montrait 65 % du temps dans l'A* et le contrôle des murs. Désormais, la grille de navigation est recalculée seulement quand la maison change.
- 🟠 **Rendu non mesuré sur appareil réel**. Les tests tournent avec un rendu logiciel (SwiftShader). *Recommandation* : mesurer les images/s sur un Android d'entrée de gamme avec une maison de 100 objets. Si besoin, fusionner les murs d'un même niveau en un seul objet graphique.
- 🟢 Chaque pose de personnage est un SVG converti en texture, soit jusqu'à environ 60 textures par sim. C'est raisonnable, mais un atlas réduirait la mémoire.
- 🟢 Les objets animés (flammes) sont redessinés à chaque image ; c'est sans effet notable tant qu'il y en a moins de 20.

## 5. Sécurité

**En place**
- PIN haché (scrypt avec sel), comparaison à temps constant.
- Jetons de session aléatoires de 256 bits, stockés hachés (SHA-256), valables 60 jours.
- Blocage de 10 minutes après 8 PIN erronés pour un même pseudo ; 15 tentatives d'authentification par minute et par IP ; 600 requêtes par minute au total.
- Requêtes SQL paramétrées (Drizzle) ; chaque requête de sauvegarde est filtrée par profil.
- Base et rôle PostgreSQL dédiés ; secrets hors du dépôt (`/etc/sams/env`, secrets GitHub).
- Serveur à l'écoute uniquement en local (127.0.0.1:3002), derrière Nginx en HTTPS.
- `npm audit --omit=dev` : 0 vulnérabilité.

**À améliorer**
- 🟠 **Un PIN à 4 chiffres reste faible.** Le blocage est gardé en mémoire et disparaît au redémarrage. *Recommandation* : conserver les échecs en base, retarder les réponses de façon progressive, et conseiller 6 chiffres.
- 🟠 **Le serveur croit le client** : l'état de la partie est validé seulement dans sa structure. Tricher sur l'argent est donc possible. C'est acceptable pour un jeu solo, mais à revoir avant toute fonction multijoueur (version 5).
- 🟠 **Injection dans les SVG** : couleurs et styles de l'apparence sont insérés tels quels dans du SVG (`innerHTML`). Une sauvegarde forgée par l'API pourrait injecter du code. Le risque se limite au propre compte du joueur, mais il faut le fermer avant tout partage de familles. *Recommandation* : côté serveur, accepter uniquement des couleurs `#rrggbb` et des identifiants connus ; échapper côté client.
- 🟢 Pas d'en-têtes de sécurité (CSP, `X-Frame-Options`, `Referrer-Policy`). *Recommandation* : `@fastify/helmet` avec une CSP stricte (aucun script tiers n'est utilisé).
- 🟢 Le jeton est stocké en `localStorage`, donc exposé en cas de XSS. Avec la CSP ci-dessus, le risque est faible.

## 6. Code

- TypeScript strict partout ; le moteur de jeu (`shared/`) est pur et partagé entre le client et les tests.
- 🟠 `shared/src/sim/life.ts` (1 400 lignes) et `client/src/game/render.ts` (900 lignes) concentrent trop de responsabilités. *Recommandation* : découper en `needs.ts`, `actions.ts`, `work.ts`, `social.ts` et `autonomy.ts` ; côté rendu en `ground.ts`, `walls.ts`, `actors.ts` et `effects.ts`.
- 🟠 Pas d'ESLint ni de Prettier : le style est cohérent mais rien ne l'impose. *Recommandation* : les ajouter à la CI (ils restent rapides).
- 🟢 Dépendance circulaire `create.ts` ↔ `life2.ts` (fonctions seulement, sans effet au chargement). Elle disparaîtra avec le découpage.
- 🟢 Les données du catalogue sont en code TypeScript ; un JSON validé faciliterait l'ajout d'objets sans développeur.

## 7. Tests

| Suite | Contenu | Durée locale |
|---|---|---|
| Unitaires (28) | Création, besoins, actions, travail, promotions, relations, construction, achats, sauvegarde, version 3 (âges, bébés, souhaits, banque, récompenses), version 4 (sorties, saisons, jardinage), performances, test d'endurance de 14 jours | ~4 s |
| API (8) | Inscription, connexion, blocage, sessions, sauvegardes, conflits, accès d'un autre joueur, sous-chemin /sams | ~2 s |
| Bout en bout (8, mobile) | Parcours complet, roue d'actions, construction et achat, emploi, magasin, voisins, sortie en ville, ergonomie | ~1 min 15 en local (2 en parallèle) |

- 🟠 Pas de mesure de couverture. *Recommandation* : `vitest --coverage`, avec un objectif de 70 % sur `shared/`.
- 🟠 Les tests de bout en bout dépendent de coordonnées d'écran : un changement de caméra peut les casser. Des aides centrent désormais la vue et éloignent les sims, mais des sélecteurs de test dédiés seraient plus solides.
- 🟢 Pas de test de rendu visuel (comparaison de captures). À envisager sur 3 écrans clés.

## 8. Recommandations par priorité

1. 🔴 **Valider l'apparence côté serveur** (couleurs et identifiants) et ajouter `@fastify/helmet` avec une CSP, avant toute fonction de partage.
2. 🟠 **Équilibrage** : personnalité plus lente, factures proportionnelles, partage de la douche en immeuble.
3. 🟠 **Mesurer les images/s sur un vrai téléphone d'entrée de gamme** ; fusionner les murs si nécessaire.
4. 🟠 **Découper `life.ts` et `render.ts`** ; ajouter ESLint et Prettier en CI.
5. 🟠 **Création de sim plus rapide sur mobile** ; roue sociale par catégories.
6. 🟢 Couverture de tests, captures de référence, tutoriel guidé.


## Mise à jour du 6 décembre (version 4.5)
- ✅ Personnalité trop rapide, argent trop abondant, sauvegardes non vérifiées, en-têtes de sécurité : **corrigés**.
- ✅ Hygiène en immeuble : lavabo fourni, et le libre arbitre n'attend plus devant une douche occupée.
- ✅ Le serveur contrôle la progression (temps et richesse). Une partie incohérente reste jouable mais est marquée « hors classement » (définitif, conservé au déménagement).
- ✅ Déménagement atomique.
- Économie mesurée (couple, 2 emplois, autonomie seule) : environ 200 §/jour net au début, 400 §/jour vers le jour 100. Un étage « bof » (≈ 7 000 §) demande environ 35 jours de jeu, soit 4 à 5 h à vitesse ×3 ; un bel étage (≈ 320 000 §) plusieurs centaines de jours, soit plusieurs dizaines d'heures. Mode Activité : +20 à 30 % sur 120 jours (surtout grâce aux promotions).
- 🟠 Restent ouverts : création de sim longue, roue sociale chargée, poids du jeu (410 Ko), tutoriel.
- 🟢 Constat : une carrière dont la compétence ne s'entraîne pas à la maison (ex. BTP sans établi) stagne en autonomie. C'est voulu (le joueur doit acheter l'objet), mais un conseil dans le panneau Emploi aiderait.

## Version 5 / 5.5 — points de vigilance
- Les défis sont vérifiés par le serveur à chaque sauvegarde, mais à partir de valeurs de départ mémorisées dans la partie : un joueur très motivé pourrait les trafiquer. Acceptable pour un classement amical ; à durcir (valeurs de départ côté serveur) si le classement prend de l'importance.
- Les navigateurs mobiles ralentissent fortement les onglets en arrière-plan : le temps peut y avancer moins vite, et Android peut suspendre l'application au bout de quelques minutes.

## Version 6 — points de vigilance
- Pendant une sortie visible, le lieu public est une copie temporaire : seuls les sims, les relations, l'argent dépensé ou gagné et le journal reviennent à la maison. Une sortie n'est jamais sauvegardée en tant que telle : si le jeu est fermé pendant une sortie, les sims rentrent au chargement suivant (effets de sortie hors écran).
- Pendant une sortie, les sims concernés ne partent pas au travail ni à l'école : une sortie qui chevauche l'heure de travail fait manquer la journée.
- Les passants sont uniquement affichés (ils ne sont pas sauvegardés).
