#!/usr/bin/env bash
# Les Sam's — mise en route sur le VPS de zedtk.com (à lancer UNE seule fois) : sudo bash setup-sams.sh
# Réutilise le VPS, Nginx, le certificat, l'utilisateur « deploy » et le serveur PostgreSQL de Farmwest,
# avec une base, un rôle, un port (3002) et un service à part.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Lance ce script avec sudo."; exit 1; }
APP=/srv/sams-server

# Dossier du serveur (rempli ensuite par GitHub à chaque déploiement)
install -d -o deploy -g deploy -m 755 "$APP"

# Base PostgreSQL à part : rôle et base « sams »
if [ ! -f /etc/sams/env ]; then
  PASS=$(openssl rand -hex 24)
  sudo -u postgres psql -v ON_ERROR_STOP=1 <<SQL
CREATE ROLE sams LOGIN PASSWORD '$PASS';
CREATE DATABASE sams OWNER sams;
REVOKE ALL ON DATABASE sams FROM PUBLIC;
SQL
  install -d -m 750 -o root -g deploy /etc/sams
  printf 'DATABASE_URL=postgres://sams:%s@127.0.0.1:5432/sams\n' "$PASS" > /etc/sams/env
  chmod 640 /etc/sams/env && chown root:deploy /etc/sams/env
  echo "Base « sams » créée ; identifiants dans /etc/sams/env"
fi

# Service systemd « sams » (port 3002, en local seulement, sous /sams)
cat > /etc/systemd/system/sams.service <<UNIT
[Unit]
Description=Les Sam's - serveur de jeu
After=network.target postgresql.service

[Service]
User=deploy
WorkingDirectory=$APP
EnvironmentFile=/etc/sams/env
Environment=PORT=3002 HOST=127.0.0.1 NODE_ENV=production BASE_PATH=/sams
ExecStart=/usr/bin/node server.js
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable sams

# deploy peut redémarrer ce service (et rien d'autre) sans mot de passe
echo 'deploy ALL=(root) NOPASSWD: /usr/bin/systemctl restart sams, /usr/bin/systemctl status sams' > /etc/sudoers.d/sams
chmod 440 /etc/sudoers.d/sams && visudo -cf /etc/sudoers.d/sams

# Sauvegarde de la base chaque nuit (7 jours gardés)
install -d -o postgres -g postgres -m 750 /var/backups/sams
cat > /etc/cron.d/sams-backup <<'CRON'
30 3 * * * postgres pg_dump -Fc sams > /var/backups/sams/sams-$(date +\%F).dump && find /var/backups/sams -name '*.dump' -mtime +7 -delete
CRON

echo
echo "✅ Prêt. Ajoute maintenant le bloc Nginx /sams (deploy/nginx-zedtk-sams.conf), puis fais un git push."
