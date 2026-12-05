# Déployer « Les Sam's » sur un VPS

Le déploiement est automatique : chaque `push` sur `main` lance GitHub Actions, qui :

1. vérifie les types, lance les tests unitaires, API et de bout en bout (mobile + ordinateur) ;
2. construit l'image Docker et la publie sur GitHub Container Registry (`ghcr.io/yvanngn/sams`) ;
3. se connecte en SSH au VPS et met à jour les conteneurs (`docker compose pull && up -d`).

Les migrations de base de données s'appliquent toutes seules au démarrage du serveur.

## 1. Préparer le VPS (une seule fois)

```bash
# Docker + plugin compose (Debian/Ubuntu)
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER   # puis se reconnecter

sudo mkdir -p /opt/sams && sudo chown $USER /opt/sams
cd /opt/sams
# Créer le fichier .env (voir .env.example du dépôt)
cat > .env <<'EOF'
POSTGRES_PASSWORD=un-long-mot-de-passe-aleatoire
SAMS_PORT=3000
SAMS_IMAGE=ghcr.io/yvanngn/sams:latest
EOF
chmod 600 .env
```

> **Votre PostgreSQL existant** : le `docker-compose.yml` démarre son propre PostgreSQL 16 (volume `sams-db`).
> Pour utiliser le Postgres déjà installé sur le VPS, supprimez le service `db` et mettez dans `.env` :
> `DATABASE_URL=postgres://utilisateur:motdepasse@host.docker.internal:5432/sams`
> (puis remplacez la ligne `DATABASE_URL` du service `app` par `DATABASE_URL: ${DATABASE_URL}` et ajoutez
> `extra_hosts: ["host.docker.internal:host-gateway"]`). Créez la base avec `createdb sams`.

## 2. Secrets GitHub

Dans **Settings → Secrets and variables → Actions** du dépôt :

| Secret | Valeur |
|---|---|
| `VPS_HOST` | IP ou nom du VPS |
| `VPS_USER` | utilisateur SSH (membre du groupe `docker`) |
| `VPS_SSH_KEY` | clé **privée** SSH (la clé publique dans `~/.ssh/authorized_keys` du VPS) |
| `VPS_PORT` | *(optionnel)* port SSH, 22 par défaut |
| `VPS_PATH` | *(optionnel)* dossier de déploiement, `/opt/sams` par défaut |

Créer une clé dédiée :
```bash
ssh-keygen -t ed25519 -f sams_deploy -C "github-actions" -N ""
ssh-copy-id -i sams_deploy.pub utilisateur@vps   # puis coller le contenu de sams_deploy dans VPS_SSH_KEY
```

Créez aussi un **environnement** `production` (Settings → Environments) : vous pourrez y exiger une validation manuelle avant chaque mise en ligne.

## 3. Nginx + HTTPS

```bash
sudo cp deploy/nginx-sams.conf /etc/nginx/sites-available/sams   # remplacez jeu.example.com par votre domaine
sudo ln -s /etc/nginx/sites-available/sams /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d votre-domaine.fr
```

## 4. Premier déploiement

Poussez sur `main` (ou lancez le workflow à la main : Actions → « CI et déploiement » → *Run workflow*).
Vérification : `curl https://votre-domaine.fr/api/health` doit répondre `{"ok":true}`.

## Commandes utiles sur le VPS

```bash
cd /opt/sams
docker compose logs -f app          # journaux
docker compose restart app          # redémarrer
docker compose exec db pg_dump -U sams sams > sauvegarde.sql   # sauvegarde de la base
```

## Développement local

```bash
npm install
# PostgreSQL local : base « sams », utilisateur sams/sams (ou DATABASE_URL=...)
npm run dev -w server     # API sur :3000
npm run dev -w client     # jeu sur :5173 (proxy /api)
npm test                  # tests unitaires + API (TEST_DATABASE_URL)
npm run build && npm run test:e2e   # tests de bout en bout Playwright
```
