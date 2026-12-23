#!/usr/bin/env bash

# The build-and-swap engine behind ./deploy.sh, which sources it and calls deploy_release or rollback_release.
# A release is one exact commit built in its own folder under $ORGGRID_RELEASE_ROOT/releases; pm2 starts the new
# workers while the old ones still serve, checks them, then moves the current and previous pointers.
set -euo pipefail
umask 022

: "${ORGGRID_REPOSITORY:?Run ./deploy.sh}"
: "${ORGGRID_RELEASE_ROOT:?Run ./deploy.sh}"
: "${ORGGRID_APP:?Run ./deploy.sh}"
: "${ORGGRID_PUBLIC_ORIGIN:?Run ./deploy.sh}"
: "${ORGGRID_PORT:?Run ./deploy.sh}"
: "${ORGGRID_ECOSYSTEM:?Run ./deploy.sh}"

root=$ORGGRID_RELEASE_ROOT
repo=$ORGGRID_REPOSITORY
tools=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
shared=$root/shared
releases=$root/releases
assets=$shared/_next/static
launcher=$root/launcher.cjs
candidate=
original=
former_previous=
mode=
activated=false
completed=false

msg() { printf '[deploy] %s\n' "$*"; }
die() { msg "$*" >&2; exit 1; }
point() {
  local destination=$1 path=$2 scratch
  if [[ -z $path ]]; then
    rm -f -- "$destination"
    return
  fi
  scratch=$(mktemp -d "$root/.pointer.XXXXXX")
  ln -s -- "$path" "$scratch/link"
  mv -fT -- "$scratch/link" "$destination"
  rmdir -- "$scratch"
}

is_release() {
  local path=$1 name
  name=${path##*/}
  [[ $path == "$releases/$name" && $name =~ ^[0-9]{14}-[a-f0-9]{40}-[A-Za-z0-9]{6}$ && -d $path && ! -L $path ]]
}
read_pointer() {
  if [[ -e $1 || -L $1 ]]; then
    local target
    [[ -L $1 ]] || return 1
    target=$(readlink -- "$1") || return 1
    is_release "$target" && [[ -f $target/.successful ]] || return 1
    printf '%s' "$target"
  fi
}
pm_state() { node "$tools/verify.mjs" mode "$ORGGRID_APP" "$repo" "$launcher"; }
prepare() {
  [[ -f $shared/enabled && -r $shared/app-env && -r $shared/action-key && -f $launcher ]] ||
    die "Release deployment is not prepared for $ORGGRID_APP."
  [[ -d $releases && ! -L $releases && -d $assets && ! -L $assets ]] || die "Unexpected release directories."
  workers=2
  if [[ -f $shared/workers ]]; then read -r workers < "$shared/workers"; fi
  [[ $workers =~ ^[1-4]$ ]] || die "Set the worker count to 1–4 in shared/workers."
  if [[ -e $shared/activation ]]; then recover; fi
  original=$(read_pointer "$root/current") || die "Current release pointer is invalid."
  former_previous=$(read_pointer "$root/previous") || die "Previous release pointer is invalid."
  mode=$(pm_state) || die "Cannot identify the PM2 app."
  # orgGrid has always run as release clusters; a pm2 app started by hand from the checkout is not replaced.
  if [[ $mode == legacy ]]; then die "PM2 runs $ORGGRID_APP from the checkout. Releases only replace a release cluster."; fi
  if [[ -z $original && $mode == cluster ]]; then die "Cluster is running without a verified release pointer."; fi
}
select_release() {
  export ORGGRID_RELEASE_DIR=$1
  export ORGGRID_RELEASE_ID=${1##*/}
  export ORGGRID_WORKERS=$workers
  ORGGRID_HEALTH_DIR=$(mktemp -d "$shared/health/$ORGGRID_RELEASE_ID.XXXXXX")
  export ORGGRID_HEALTH_DIR
}
start_release() {
  select_release "$1" || return 1
  local config=$1/$ORGGRID_ECOSYSTEM
  pm2 startOrReload "$config" --only "$ORGGRID_APP" --update-env || return 1
  local count
  count=$(node "$tools/verify.mjs" count "$ORGGRID_APP") || return 1
  if [[ $count != "$workers" ]]; then pm2 scale "$ORGGRID_APP" "$workers" || return 1; fi
  node "$tools/verify.mjs" ready "$ORGGRID_APP" "$1" "$launcher" "$ORGGRID_RELEASE_ID" "$workers" "$ORGGRID_HEALTH_DIR" "$ORGGRID_PORT" "$ORGGRID_PUBLIC_ORIGIN"
}
restore() {
  msg "Restoring the last verified app."
  if [[ -n $original ]]; then
    start_release "$original" || return 1
  else
    if [[ $(pm_state) == cluster ]]; then pm2 delete "$ORGGRID_APP" || return 1; fi
  fi
  point "$root/current" "$original" &&
    point "$root/previous" "$former_previous" &&
    pm2 save && rm -f -- "$shared/activation"
}
recover() {
  msg "Recovering a deployment interrupted during activation."
  local -a interrupted
  mapfile -t interrupted < "$shared/activation"
  [[ ${#interrupted[@]} == 3 ]] || die "Invalid activation journal. Restore manually."
  original=${interrupted[0]}
  former_previous=${interrupted[1]}
  mode=${interrupted[2]}
  if [[ -n $original ]]; then is_release "$original" && [[ -f $original/.successful ]] || die "Invalid recovery release."; fi
  if [[ -n $former_previous ]]; then is_release "$former_previous" && [[ -f $former_previous/.successful ]] || die "Invalid previous release."; fi
  [[ $mode == missing || $mode == cluster ]] || die "Invalid recovery mode."
  restore || die "Recovery failed. Inspect PM2 and shared/activation before retrying."
}

cleanup() {
  local failure=false path pid_paths active_now prior_now folder
  active_now=$(read_pointer "$root/current") || return 1
  prior_now=$(read_pointer "$root/previous") || return 1
  pid_paths=$(node "$tools/verify.mjs" active "$ORGGRID_APP") || return 1
  local -a assets_in_use=()
  for path in "$releases"/*; do
    is_release "$path" || continue
    if [[ $path == "$active_now" || $path == "$prior_now" ]] || grep -Fxq -- "$path" <<< "$pid_paths"; then
      assets_in_use+=("$path/.static-assets")
    else
      rm -rf -- "$path" || failure=true
    fi
  done
  for folder in "$shared"/health/*; do
    [[ -d $folder && ! -L $folder ]] || continue
    if ! grep -Fxq -- "$folder" <<< "$pid_paths"; then rm -rf -- "$folder" || failure=true; fi
  done
  node "$tools/assets.mjs" prune "$assets" "${assets_in_use[@]}" || failure=true
  [[ $failure == false ]]
}

finish() {
  local status=$?
  trap - EXIT HUP INT TERM
  set +e
  if [[ $completed == true ]]; then
    cleanup || msg "Cleanup needs attention; no active release was removed."
  elif [[ $activated == true ]]; then
    if restore; then
      msg "Activation failed. Previous app restored."
      cleanup || msg "Cleanup needs attention."
    else
      msg "Activation and recovery failed. The recovery journal and releases were kept." >&2
    fi
  elif [[ -n $candidate ]] && is_release "$candidate"; then
    cleanup || msg "Cleanup needs attention."
  fi
  exit "$status"
}
begin() {
  trap finish EXIT
  trap 'exit 129' HUP
  trap 'exit 130' INT
  trap 'exit 143' TERM
}

activate() {
  local target=$1 journal
  journal=$(mktemp "$shared/.activation.XXXXXX")
  printf '%s\n' "$original" "$former_previous" "$mode" > "$journal"
  mv -fT -- "$journal" "$shared/activation"
  activated=true
  msg "Activating ${target##*/}."
  start_release "$target"
  touch -- "$target/.successful"
  point "$root/previous" "$original"
  point "$root/current" "$target"
  pm2 save
  rm -f -- "$shared/activation"
  completed=true
}

# scripts/deploy/schema.ts from the release in the current folder, with this environment's settings (not exported,
# so they stay out of the app's own environment). Called by deploy_release, whose schema_env it reads.
schema_step() {
  ORGGRID_SCHEMA_ENV=$schema_env ORGGRID_SCHEMA_BACKUPS="$shared/schema-backups" \
    ORGGRID_SCHEMA_HOST_FILE="$shared/database-host" npx tsx scripts/deploy/schema.ts "$@" < /dev/null
}

# Builds commit $1 (from git, never the folder's working files) and swaps it in. Does nothing when it is already live.
deploy_release() {
  local commit=$1 live="" available schema_env schema_status=0
  case $ORGGRID_APP in orggrid) schema_env=production ;; *) schema_env=staging ;; esac
  prepare
  if [[ -n $original && -f $original/.commit ]]; then read -r live < "$original/.commit"; fi
  if [[ $live == "$commit" ]]; then
    msg "$ORGGRID_APP already runs ${commit:0:7}. Nothing to deploy."
    return 0
  fi
  begin
  cleanup || die "Could not safely clean up abandoned builds."
  shopt -s nullglob
  local builds=("$releases"/*)
  [[ ${#builds[@]} -lt 5 ]] || die "Five build directories are still in use or need operator review."
  available=$(df -Pk "$releases" | awk 'NR == 2 { print $4 }')
  [[ $available =~ ^[0-9]+$ && $available -ge 3145728 ]] || die "Need at least 3 GiB free on the release filesystem."
  msg "$ORGGRID_APP: building $commit."
  candidate=$(mktemp -d "$releases/$(date -u +%Y%m%d%H%M%S)-$commit-XXXXXX")
  chmod 755 -- "$candidate"
  git -C "$repo" archive "$commit" | tar -x -C "$candidate"
  ln -s -- "$shared/app-env" "$candidate/.env.local"
  printf '%s\n' "$commit" > "$candidate/.commit"
  (
    cd -- "$candidate"
    npm ci --include=dev
    # Additions go in before the build (the running app ignores what it does not know), removals wait until
    # after the switch (below), and anything else, such as a rename, stops the deploy here with the live app
    # untouched. scripts/deploy/schema.ts, docs/DEPLOY.md.
    schema_step || schema_status=$?
    if [[ $schema_status == 2 ]]; then
      die "The $schema_env database needs a person before this commit can go out (see the [schema] lines above). Nothing changed. A rename is the usual cause: add the new column, copy the data, and remove the old one in a later commit; or back up the database, run npm run db:push against it, then deploy again."
    fi
    [[ $schema_status == 0 ]] || die "The schema step failed; nothing was changed in the live app."
    export ORGGRID_RELEASE_ID="${candidate##*/}"
    export NEXT_DEPLOYMENT_ID="$ORGGRID_RELEASE_ID"
    export NEXT_SERVER_ACTIONS_ENCRYPTION_KEY
    read -r NEXT_SERVER_ACTIONS_ENCRYPTION_KEY < "$shared/action-key"
    npm run build
  )
  [[ -s $candidate/.next/BUILD_ID && -d $candidate/.next/static ]] || die "The build did not produce Next.js output."
  mv -- "$candidate/.next/static" "$candidate/.static-assets"
  node "$tools/assets.mjs" publish "$assets" "$candidate/.static-assets"
  ln -s -- "$assets" "$candidate/.next/static"
  activate "$candidate"
  # Every worker now runs the new code, so what only the old code used can go (after another backup). The new
  # release is live whatever happens here: a failure leaves the old tables or columns for the next deploy.
  schema_status=0
  (cd -- "$candidate" && ORGGRID_SCHEMA_DROPPED_FILE="$candidate/.schema-dropped" schema_step --phase=after) ||
    schema_status=$?
  if [[ $schema_status != 0 ]]; then
    msg "WARNING: the new release is live, but removing what the code no longer uses failed (see the [schema] lines above). The next deploy tries again."
  fi
  msg "Deployment successful: ${candidate##*/}."
}

# Puts the previous build back, or the kept release named by its folder name.
rollback_release() {
  local target
  prepare
  target=$former_previous
  if [[ -n ${1:-} ]]; then target=$releases/$1; fi
  [[ -n $original && $target != "$original" ]] || die "Select a different retained release."
  is_release "$target" && [[ -f $target/.successful ]] || die "No verified rollback release."
  if [[ -s $original/.schema-dropped ]]; then
    msg "WARNING: the build being replaced removed these from the database, and ${target##*/} may still use them:"
    sed 's/^/[deploy]   /' "$original/.schema-dropped"
    msg "WARNING: if it errors on them, restore them from the newest folders in $shared/schema-backups."
  fi
  begin
  activate "$target"
  msg "Rollback successful: ${target##*/}."
}
