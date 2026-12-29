#!/usr/bin/env bash
set -euo pipefail
umask 077
tmp=$(mktemp -d "${TMPDIR:-/tmp}/relay.XXXXXXXX")
trap 'rm -rf -- "$tmp"' EXIT
export RELAY_INSTANCE=testing XDG_DATA_HOME="$tmp" RESTIC_REPOSITORY="$tmp/vault" RESTIC_PASSWORD_FILE="$tmp/password"
unset RESTIC_REPOSITORY_FILE RESTIC_PASSWORD_COMMAND RESTIC_PASSWORD
printf 'local-fixture' >"$RESTIC_PASSWORD_FILE"
dir="$tmp/relay/testing/backups/20261201T000000Z"
mkdir -p "$dir" "$tmp"/{mongo,key,redis,blobs}
digest=sha256:$(printf '%064d' 0)
echo "$digest" > "$dir/current"
mkdir "$dir/$digest"
echo demo > "$dir/.env"
if [[ -n ${1:-} ]]; then cp "$1" "$tmp/mongo/observations"; fi
tar -czf "$dir/volumes.tar.gz" -C "$tmp" mongo key redis blobs
restic init
if scripts/vault.sh status; then exit 1; fi
touch "$dir/partial"
if scripts/vault.sh archive; then exit 1; fi
rm "$dir/partial"
scripts/vault.sh archive
scripts/vault.sh status
scripts/vault.sh verify
