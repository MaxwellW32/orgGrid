#!/usr/bin/env bash
# GitHub Actions' way into the VPS: asks the server's deploy gate (scripts/deploy/gate.sh, the only command the
# deploy key may run) for a deploy or rollback, and reports back on the run page.
#
#   bash scripts/deploy/remote.sh <production|staging>              deploy ORGGRID_EXPECT_COMMIT
#   bash scripts/deploy/remote.sh <production|staging> rollback [release]
#
# Needs the repository secrets VPS_HOST, VPS_USER, VPS_SSH_KEY and VPS_HOST_KEY in the environment, and
# ORGGRID_EXPECT_COMMIT (the commit the checks passed on) for a deploy. It retries when the connection itself
# fails (nothing reached deploy.sh, so nothing ran), never once deploy.sh has started. The [deploy] and [schema]
# lines go on the run's summary page; warnings and the reason a deploy stopped become annotations at its top.
set -euo pipefail

environment=${1:-}
shift || true
case $environment in
  production | staging) ;;
  *) echo "::error::Unknown environment '$environment'."; exit 2 ;;
esac
for name in VPS_HOST VPS_USER VPS_SSH_KEY VPS_HOST_KEY; do
  [[ -n ${!name:-} ]] || { echo "::error::The $name secret is missing."; exit 1; }
done

umask 077
dir=$(mktemp -d)
trap 'rm -rf -- "$dir"' EXIT
printf '%s\n' "$VPS_SSH_KEY" | tr -d '\r' > "$dir/key"
host_key=$VPS_HOST_KEY
case $host_key in ssh-* | ecdsa-*) host_key="$VPS_HOST $host_key" ;; esac
printf '%s\n' "$host_key" | tr -d '\r' > "$dir/known_hosts"

if [[ ${1:-} == rollback ]]; then
  remote="rollback $environment ${2:-}"
else
  [[ $# == 0 && ${ORGGRID_EXPECT_COMMIT:-} =~ ^[a-f0-9]{40}$ ]] || { echo "::error::A deploy needs ORGGRID_EXPECT_COMMIT, a full commit id."; exit 2; }
  remote="deploy $environment $ORGGRID_EXPECT_COMMIT"
fi

# An annotation is one line; GitHub reads %, CR and LF in it as escapes.
annotate() { local text=${2//%/%25}; printf '::%s::%s\n' "$1" "${text//$'\r'/}"; }

output=$dir/output
attempts=3
for ((attempt = 1; ; attempt++)); do
  set +e
  ssh -i "$dir/key" -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=yes \
    -o UserKnownHostsFile="$dir/known_hosts" -o ConnectTimeout=20 -o ServerAliveInterval=30 -o ServerAliveCountMax=6 \
    -- "$VPS_USER@$VPS_HOST" "$remote" 2>&1 | tee "$output"
  status=${PIPESTATUS[0]}
  set -e
  # 255 is ssh's own failure. With no [deploy] line, deploy.sh never started, so trying again is safe.
  if [[ $status == 255 ]] && ! grep -q '\[deploy\]' "$output" && ((attempt < attempts)); then
    annotate warning "Could not reach the server (try $attempt of $attempts). Trying again in 20 seconds."
    sleep 20
    continue
  fi
  break
done

lines=$(grep -E '\[(deploy|schema)\]' "$output" | tr -d '\r' || true)
if [[ -n ${GITHUB_STEP_SUMMARY:-} && -n $lines ]]; then
  { printf '### %s\n\n```\n%s\n```\n' "$environment" "$lines"; } >> "$GITHUB_STEP_SUMMARY"
fi
while IFS= read -r line; do
  [[ -n $line ]] && annotate warning "${line#*WARNING: }"
done < <(grep -F 'WARNING:' <<< "$lines" || true)

if [[ $status != 0 ]]; then
  case $status in
    75) reason="Another deploy kept the server busy for 20 minutes. Run this workflow again once it is done." ;;
    255)
      if grep -q '\[deploy\]' "$output"; then
        reason="The connection to the server dropped during the deploy. Check ./deploy.sh status on the server before running it again."
      else
        reason="Could not reach the server after $attempts tries. Nothing was deployed."
      fi
      ;;
    *) reason=$(grep -F '[deploy]' <<< "$lines" | tail -n 1 | sed 's/^\[deploy\] //') ;;
  esac
  annotate error "${reason:-The deploy failed; see the log above.}"
fi
exit "$status"
