#!/usr/bin/env bash
# PlanHR deploys (first called orgGrid: the server's folders and pm2 apps keep that name). On the VPS, inside a project folder: /var/www/orgGrid is production (branch main),
# /var/www/orgGrid-staging is staging (branch staging).
#
#   ./deploy.sh                     pull the newest code for this branch, build it, swap it in with no downtime
#   ./deploy.sh rollback [release]  put the previous build back (or a kept one, by its folder name)
#   ./deploy.sh status              what production and staging run, and whether their folders match
#
# GitHub Actions does the same after its checks pass, through the server's deploy gate (scripts/deploy/gate.sh,
# reached by scripts/deploy/remote.sh). One deploy or rollback runs at a time on the server; the next waits for it.
# The builds live in /var/www/orggrid-releases/<environment> (current, previous); the engine is scripts/deploy/release.sh.
set -euo pipefail
here=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
cd -- "$here"

say() { printf '[deploy] %s\n' "$*"; }
die() { say "$*" >&2; exit 1; }
usage() { sed -n '5,7p' "$here/deploy.sh" | sed 's/^# \{0,1\}//'; }

# Node, npm and pm2 come from nvm, which a non-interactive SSH command (GitHub's) does not load.
if ! command -v npm >/dev/null 2>&1 || ! command -v pm2 >/dev/null 2>&1; then
  export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
  [[ -s $NVM_DIR/nvm.sh ]] || die "Node is not installed through nvm in $NVM_DIR."
  set +eu
  . "$NVM_DIR/nvm.sh"
  set -eu
fi

commit_of() { local release; release=$(readlink -- "$1" 2>/dev/null) && cat -- "$release/.commit" 2>/dev/null || true; }
status() {
  local environment folder live previous head shows
  for environment in production staging; do
    folder=/var/www/orgGrid
    [[ $environment == staging ]] && folder=/var/www/orgGrid-staging
    live=$(commit_of "/var/www/orggrid-releases/$environment/current")
    previous=$(commit_of "/var/www/orggrid-releases/$environment/previous")
    head=$(git -C "$folder" rev-parse HEAD 2>/dev/null || echo "?")
    if [[ $head == "$live" ]]; then shows="matches the live code"; else shows="differs from the live code"; fi
    git -C "$folder" diff --quiet HEAD 2>/dev/null || shows="$shows, and has files edited on the server"
    printf '%-11s live %s, previous %s; %s at %s %s\n' "$environment:" "${live:0:7}" "${previous:0:7}" "$folder" "${head:0:7}" "$shows"
  done
}

command=${1:-deploy}
case $command in
  status) status; exit 0 ;;
  deploy) [[ $# -le 1 ]] || { usage; exit 2; } ;;
  rollback) [[ $# -le 2 ]] || { usage; exit 2; } ;;
  *) usage; exit 2 ;;
esac

# One deploy or rollback at a time on this server, production and staging alike: they share one CPU, and a
# ./deploy.sh run by hand must not race GitHub's. The pull below happens inside the lock too. flock -o keeps the
# lock in flock's own process, so nothing the deploy starts (a pm2 daemon) can hold on to it.
if [[ -z ${ORGGRID_LOCKED:-} ]]; then
  lock=${ORGGRID_LOCK_FILE:-/var/www/orggrid-releases/.deploy.lock}
  flock -n "$lock" true || say "Another deploy or rollback is running on this server. Waiting for it (up to 20 minutes)."
  export ORGGRID_LOCKED=1
  exec flock -o -w 1200 -E 75 "$lock" bash "$here/deploy.sh" "$@"
fi

branch=$(git branch --show-current 2>/dev/null || true)
case $branch in
  main)
    environment=production app=orggrid port=3020 ecosystem=ecosystem.config.js ;;
  staging)
    environment=staging app=orggrid-staging port=3021 ecosystem=ecosystem.staging.config.js ;;
  *) die "This folder is on '${branch:-a detached commit}'. Production deploys main, staging deploys staging." ;;
esac
# The public address a new build must answer on: the one the app itself uses, so moving it is one line in .env.local.
origin=$(sed -n 's/^BETTER_AUTH_URL=//p' .env.local 2>/dev/null | tail -n 1 | tr -d "\"' \r") || true
[[ $origin =~ ^https://[A-Za-z0-9.-]+/?$ ]] || die "BETTER_AUTH_URL in $here/.env.local is not an https address."

if [[ $command == deploy && -z ${ORGGRID_PULLED:-} ]]; then
  git diff --quiet HEAD || die "Files in $here were edited on the server. Deploys take what is on GitHub: put the change through a pull request, then 'git restore .' here."
  before=$(git hash-object deploy.sh)
  git pull --ff-only --quiet origin "$branch"
  # A pull that changed this script runs the new copy.
  if [[ $(git hash-object deploy.sh) != "$before" ]]; then ORGGRID_PULLED=1 exec bash "$here/deploy.sh" "$@"; fi
fi
# GitHub names the commit its checks passed on. A newer one on the branch has its own run, which deploys it once its
# checks pass, so this run steps aside instead of shipping code nobody has checked.
if [[ $command == deploy && -n ${ORGGRID_EXPECT_COMMIT:-} && $(git rev-parse HEAD) != "$ORGGRID_EXPECT_COMMIT" ]]; then
  say "$branch has moved on to $(git log -1 --format='%h %s'); its own run deploys it. Nothing to do here."
  exit 0
fi

export ORGGRID_REPOSITORY=$here ORGGRID_RELEASE_ROOT=/var/www/orggrid-releases/$environment
export ORGGRID_APP=$app ORGGRID_PORT=$port ORGGRID_ECOSYSTEM=$ecosystem ORGGRID_PUBLIC_ORIGIN=$origin
[[ -d $ORGGRID_RELEASE_ROOT/shared/logs ]] || die "$ORGGRID_RELEASE_ROOT is not set up: run scripts/deploy/prepare-vps.sh $environment first."
exec > >(tee -a "$ORGGRID_RELEASE_ROOT/shared/logs/deploy.log") 2>&1
say "$(date -u '+%Y-%m-%d %H:%M:%S UTC') $command $environment from $here at $(git log -1 --format='%h %s')"

source "$here/scripts/deploy/release.sh"
if [[ $command == deploy ]]; then
  deploy_release "$(git rev-parse HEAD)"
else
  rollback_release "${2:-}"
fi
