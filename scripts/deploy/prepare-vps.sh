#!/usr/bin/env bash
# First-time setup of one environment's release folders. Run as the app user, from a checkout on the VPS:
#   bash scripts/deploy/prepare-vps.sh <staging|production> [workers]
set -euo pipefail
umask 022
tools=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
workers=${2:-1}
[[ $# -ge 1 && $# -le 2 && $workers =~ ^[1-4]$ ]] || { echo "Usage: prepare-vps.sh <staging|production> [workers]" >&2; exit 2; }
case "$1" in
  production) checkout=/var/www/OrgGrid; branch=main ;;
  staging) checkout=/var/www/OrgGrid-staging; branch=staging ;;
  *) exit 2 ;;
esac
[[ $(git -C "$checkout" branch --show-current) == "$branch" && -f $checkout/.env.local ]]
root=/var/www/orggrid-releases/$1
shared=$root/shared
install -d -m 755 "$root" "$root/releases" "$shared" "$shared/_next/static"
install -d -m 700 "$shared/logs" "$shared/health"
if [[ ! -e $shared/app-env && ! -L $shared/app-env ]]; then ln -s -- "$checkout/.env.local" "$shared/app-env"; fi
[[ $(readlink -f -- "$shared/app-env") == "$(readlink -f -- "$checkout/.env.local")" ]]
if [[ ! -f $shared/action-key ]]; then
  (umask 077; set -o noclobber; node -e 'console.log(require("node:crypto").randomBytes(32).toString("base64"))' > "$shared/action-key")
fi
if [[ ! -f $root/launcher.cjs ]]; then install -m 644 "$tools/launcher.cjs" "$root/launcher.cjs"; fi
cmp -s "$tools/launcher.cjs" "$root/launcher.cjs" || { echo "Installed launcher differs. Plan its update separately." >&2; exit 1; }
printf '%s\n' "$workers" > "$shared/workers"
touch -- "$shared/enabled"
# The deploy gate GitHub's key is pinned to (scripts/deploy/gate.sh), shared by both environments.
install -m 755 "$tools/gate.sh" /var/www/orggrid-releases/gate.sh
echo "[deploy] $1 release folders prepared. Run ./deploy.sh in $checkout to start its first release."
