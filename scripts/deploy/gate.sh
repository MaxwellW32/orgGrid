#!/usr/bin/env bash
# The only thing GitHub's deploy key can run on the VPS. Its line in ~/.ssh/authorized_keys reads
#
#   command="/var/www/orggrid-releases/gate.sh",no-port-forwarding,no-X11-forwarding,no-agent-forwarding,no-pty ssh-ed25519 AAAA... orggrid-deploy
#
# so whatever the key asks for arrives here in SSH_ORIGINAL_COMMAND, and only these get through:
#
#   deploy <production|staging> <40-character commit>   ./deploy.sh in that folder, expecting that commit
#   rollback production [release folder name]           ./deploy.sh rollback
#   status                                              ./deploy.sh status
#
# Installed (copied, so a pull cannot change it) by scripts/deploy/prepare-vps.sh.
set -euo pipefail
read -r -a words <<< "${SSH_ORIGINAL_COMMAND:-}"
folder_of() {
  case $1 in
    production) echo /var/www/OrgGrid ;;
    staging) echo /var/www/OrgGrid-staging ;;
    *) echo "[deploy] Unknown environment '$1'." >&2; exit 2 ;;
  esac
}
case "${words[0]:-}:${#words[@]}" in
  deploy:3)
    folder=$(folder_of "${words[1]}")
    [[ ${words[2]} =~ ^[a-f0-9]{40}$ ]] || { echo "[deploy] Not a commit." >&2; exit 2; }
    cd -- "$folder" && ORGGRID_EXPECT_COMMIT=${words[2]} exec bash deploy.sh
    ;;
  rollback:2 | rollback:3)
    [[ ${words[1]} == production || ${words[1]} == staging ]] || { echo "[deploy] Unknown environment." >&2; exit 2; }
    folder=$(folder_of "${words[1]}")
    if [[ ${#words[@]} == 3 ]]; then
      [[ ${words[2]} =~ ^[0-9]{14}-[a-f0-9]{40}-[A-Za-z0-9]{6}$ ]] || { echo "[deploy] Not a release folder name." >&2; exit 2; }
      cd -- "$folder" && exec bash deploy.sh rollback "${words[2]}"
    fi
    cd -- "$folder" && exec bash deploy.sh rollback
    ;;
  status:1)
    cd /var/www/OrgGrid && exec bash deploy.sh status
    ;;
  *)
    echo "[deploy] This key only deploys OrgGrid: deploy <production|staging> <commit>, rollback <environment> [release], status." >&2
    exit 2
    ;;
esac
