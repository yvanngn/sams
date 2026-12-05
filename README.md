# Les Sam's

Simulation de vie en 2D isométrique, jouable sur mobile, qui se déroule dans la ville de **Balouville**.

- Créez autant de membres de famille que vous voulez (apparence, vêtements, goûts).
- Construisez la maison de vos rêves : murs, sols, portes, fenêtres, garage, sous-sol, étages et grenier.
- Meublez-la grâce à un catalogue qui s'agrandit avec vos gains.
- Vivez : besoins, roue d'actions, emplois, compétences, relations, voisins, animaux, courses, voiture…
- Gérez un immeuble avec plusieurs familles.
- Faites grandir vos sims : anniversaires, bébés, école, souhaits, traits de caractère.
- Vivez au rythme de la ville : saisons, météo, sorties, Gazette, jardinage.

Stack : TypeScript, PixiJS 8, Fastify 5, Drizzle ORM, PostgreSQL.

En ligne : https://www.zedtk.com/sams/

- `DEPLOY.md` explique comment déployer et développer en local.
- `DECISIONS.md` liste les choix de conception.
- `MANUEL.md` est le manuel du joueur, `ROADMAP.md` la feuille de route, `AUDIT.md` l’audit du jeu.

## Structure
- `shared/` : données du jeu et moteur de simulation (testés en unitaire)
- `server/` : API (profils pseudo/PIN, sauvegardes) et service des fichiers du jeu
- `client/` : interface et rendu
- `tests/` : tests unitaires, API et de bout en bout (Playwright, mobile et ordinateur)
