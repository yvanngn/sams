# Déployer « Les Sam's » sur www.zedtk.com/sams

Le jeu utilise le même VPS, le même Nginx, le même certificat HTTPS, le même utilisateur `deploy` et le même serveur PostgreSQL que **Farmwest**, mais avec ses propres éléments :

| | Farmwest | Les Sam's |
|---|---|---|
| Adresse | `/farmwest/` | `/sams/` |
| Port local | 3000 | **3001** |
| Service systemd | `farmwest` | `sams` |
| Code | — | `/srv/sams-server` |
| Base / rôle PostgreSQL | `farmwest` | `sams` |
| Identifiants | `/etc/farmwest/env` | `/etc/sams/env` |
| Sauvegardes | `/var/backups/farmwest` | `/var/backups/sams` |

À chaque `push` sur `main`, GitHub Actions :
1. vérifie les types et lance les tests unitaires, API et de bout en bout (mobile et ordinateur) ;
2. compile le jeu ;
3. copie le tout dans `/srv/sams-server`, installe les dépendances et redémarre le service `sams` ;
4. vérifie que `https://www.zedtk.com/sams/` et `https://www.zedtk.com/sams/api/health` répondent.

Les tables de la base sont créées ou mises à jour automatiquement au démarrage (migrations Drizzle).

## 1. Sur le VPS (une seule fois)

```bash
# depuis votre PC
scp -i ~/.ssh/farmwest deploy/setup-sams.sh ubuntu@179.237.81.198:~
ssh -i ~/.ssh/farmwest ubuntu@179.237.81.198
sudo bash setup-sams.sh
```

Le script crée la base et le rôle `sams` (mot de passe aléatoire dans `/etc/sams/env`), le service `sams` sur le port 3001, la permission pour `deploy` de redémarrer ce service, et la sauvegarde nocturne.

## 2. Nginx (une seule fois)

```bash
sudo nano /etc/nginx/sites-available/zedtk.conf
```
Dans le bloc `server` **HTTPS** (`listen 443`), à côté des blocs `/farmwest` (sans les modifier), collez le contenu de `deploy/nginx-zedtk-sams.conf`. Puis :
```bash
sudo nginx -t && sudo systemctl reload nginx
```
Le certificat de zedtk.com couvre déjà `/sams` : rien à faire côté HTTPS.

## 3. Secrets GitHub (une seule fois)

Dépôt `yvanngn/sams` → Settings → Secrets and variables → Actions → New repository secret :
- `VPS_HOST` : `179.237.81.198`
- `VPS_SSH_KEY` : tout le contenu de `~/.ssh/farmwest_deploy`, lignes `BEGIN` et `END` comprises (la même clé que Farmwest).

## 4. Déployer

Faites un `git push` sur `main`, ou lancez le workflow à la main (Actions → « Déploiement VPS » → Run workflow).

## Vérifier et dépanner
- Le jeu : https://www.zedtk.com/sams/
- Logs : `sudo journalctl -u sams -f`
- État : `systemctl status sams`
- Base : `sudo -u postgres psql sams`
- Farmwest toujours en ligne : `systemctl is-active farmwest` et https://zedtk.com/farmwest/

## Développement local

```bash
npm install
# PostgreSQL local : DATABASE_URL=postgres://... (par défaut postgres://sams:sams@localhost:5432/sams)
npm run dev -w server     # API sur :3000
npm run dev -w client     # jeu sur :5173 (proxy /api)
npm test                  # tests unitaires + API (TEST_DATABASE_URL)
npm run build && npm run test:e2e
```

Pour tester le sous-chemin en local : `npm run build && BASE_PATH=/sams PORT=3001 node server.js`, puis http://localhost:3001/sams/.

> Le `Dockerfile` et le `docker-compose.yml` restent disponibles pour un autre hébergement, mais ils ne servent pas au déploiement sur zedtk.com.
