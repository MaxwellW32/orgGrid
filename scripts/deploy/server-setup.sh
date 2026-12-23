#!/usr/bin/env bash
# One-time setup of the VPS for orgGrid. Run it once, with sudo, as the app user:
#
#   sudo bash server-setup.sh <your sign-in email>
#
# It is safe to run again: every step checks first and skips what is already there. What it does:
#   1. a 4 GiB swap file if the server has none (a Next.js build on this 1-CPU, 4 GB box needs it);
#   2. starts the system Postgres 16 and keeps it on at boot;
#   3. creates the databases orggrid_prod and orggrid_staging, each with its own login and a random password;
#   4. creates /var/www/orgGrid (production, branch main), /var/www/orgGrid-staging (staging) and
#      /var/www/orggrid-releases, owned by the app user;
#   5. writes each folder's .env.local (mode 600): its database address, a fresh BETTER_AUTH_SECRET, its public
#      address and the admin email. The passwords go straight into those files and are never printed;
#   6. adds the two https sites through /usr/local/sbin/certify-subdomains.sh (nginx + Let's Encrypt):
#      orggrid.squaremaxtech.com -> 3020 and orggrid-staging.squaremaxtech.com -> 3021. Each name needs its own
#      A record pointing at this server in Hostinger's DNS for squaremaxtech.com: the *.squaremaxtech.com
#      wildcard points at another server.
#
# Afterwards (docs/DEPLOY.md): clone the repository into both folders, run scripts/deploy/prepare-vps.sh for each,
# then ./deploy.sh in each. Google sign-in and email (SMTP) settings are added to the .env.local files by hand.
set -euo pipefail

admin_email=${1:-}
[[ $admin_email == *@*.* ]] || { echo "Usage: sudo bash server-setup.sh <your sign-in email>" >&2; exit 2; }
[[ $(id -u) == 0 ]] || { echo "Run it with sudo." >&2; exit 2; }
user=${SUDO_USER:-}
[[ -n $user && $user != root ]] || { echo "Run it with sudo from the app user's account (not as root directly)." >&2; exit 2; }
group=$(id -gn "$user")
say() { printf '[setup] %s\n' "$*"; }

# 1. Swap.
if [[ -z $(swapon --show --noheadings) ]]; then
  if [[ ! -f /swapfile ]]; then
    fallocate -l 4G /swapfile
    chmod 600 /swapfile
    mkswap /swapfile >/dev/null
  fi
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  say "Swap: 4 GiB on /swapfile."
else
  say "Swap: already on."
fi

# 2. Postgres.
systemctl enable --now postgresql >/dev/null 2>&1 || true
systemctl start postgresql@16-main 2>/dev/null || true
for _ in $(seq 1 20); do
  sudo -u postgres psql -qtAc 'select 1' >/dev/null 2>&1 && break
  sleep 1
done
sudo -u postgres psql -qtAc 'select 1' >/dev/null || { echo "Postgres did not start: see 'sudo journalctl -u postgresql@16-main'." >&2; exit 1; }
say "Postgres: running ($(sudo -u postgres psql -qtAc 'show server_version'))."

password() { openssl rand -hex 24; }
secret() { openssl rand -base64 32 | tr -d '\n'; }

# 3–5. One database, folder and .env.local per environment.
install -d -o "$user" -g "$group" -m 755 /var/www/orggrid-releases
setup_environment() {
  local environment=$1 folder=$2 database=$3 origin=$4 env_file pass
  env_file=$folder/.env.local
  install -d -o "$user" -g "$group" -m 755 "$folder"
  if sudo -u postgres psql -qtAc "select 1 from pg_roles where rolname = '$database'" | grep -q 1; then
    say "$environment: database login $database already exists."
    pass=""
  else
    pass=$(password)
    sudo -u postgres psql -q -v ON_ERROR_STOP=1 -c "create role $database login password '$pass'"
    say "$environment: created the login $database."
  fi
  if ! sudo -u postgres psql -qtAc "select 1 from pg_database where datname = '$database'" | grep -q 1; then
    sudo -u postgres psql -q -v ON_ERROR_STOP=1 -c "create database $database owner $database"
    sudo -u postgres psql -q -v ON_ERROR_STOP=1 -c "revoke all on database $database from public"
    say "$environment: created the database $database."
  fi
  if [[ -f $env_file ]]; then
    say "$environment: $env_file already exists; left as it is."
    return
  fi
  if [[ -z $pass ]]; then
    # The login exists but its password was never written here: give it a new one.
    pass=$(password)
    sudo -u postgres psql -q -v ON_ERROR_STOP=1 -c "alter role $database password '$pass'"
  fi
  (
    umask 077
    cat > "$env_file" <<ENV
# orgGrid $environment. Written by scripts/deploy/server-setup.sh; the app reads it on every start.
# A change here takes effect after: pm2 reload ${database/orggrid_prod/orggrid} (or the next deploy).
DATABASE_URL=postgres://$database:$pass@127.0.0.1:5432/$database

BETTER_AUTH_SECRET=$(secret)
BETTER_AUTH_URL=$origin

# Who may sign in before anyone is invited. They become admins on first sign-in.
ADMIN_EMAILS=$admin_email

# Google sign-in: remove the # and fill in (console.cloud.google.com, an OAuth client whose redirect URI is
# $origin/api/auth/callback/google).
# GOOGLE_CLIENT_ID=
# GOOGLE_CLIENT_SECRET=

# Email for sign-in links: remove the # and fill in (the same account as Trackwise works).
# EMAIL="info@squaremaxtech.com"
# EMAIL_PASS=""
# SMTP_HOST=smtp.hostinger.com
# SMTP_PORT=465
# EMAIL_FROM="orgGrid <info@squaremaxtech.com>"
ENV
  )
  chown "$user:$group" "$env_file"
  chmod 600 "$env_file"
  say "$environment: wrote $env_file."
}
setup_environment production /var/www/orgGrid orggrid_prod https://orggrid.squaremaxtech.com
setup_environment staging /var/www/orgGrid-staging orggrid_staging https://orggrid-staging.squaremaxtech.com
# The staging .env.local's reload hint names its own app.
sed -i 's/pm2 reload orggrid_staging/pm2 reload orggrid-staging/' /var/www/orgGrid-staging/.env.local

# 6. https sites.
certify=/usr/local/sbin/certify-subdomains.sh
for site in "orggrid.squaremaxtech.com 3020" "orggrid-staging.squaremaxtech.com 3021"; do
  read -r domain port <<< "$site"
  if grep -q "BEGIN certify: $domain " /etc/nginx/sites-enabled/lt-apps.conf 2>/dev/null; then
    say "Site $domain: already set up."
  else
    # The port, then yes if the helper asks to reuse a port another site already proxies to.
    printf '%s\ny\n' "$port" | "$certify" add "$domain"
  fi
done

say "Done. Next: docs/DEPLOY.md, 'First deploy'."
