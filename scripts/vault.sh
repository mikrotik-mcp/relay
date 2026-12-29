#!/usr/bin/env bash
# Run only from a trusted host. Restic reads its own repository and password settings.
set -euo pipefail
umask 077
instance=${RELAY_INSTANCE:-production}
[[ $instance =~ ^[a-z0-9][a-z0-9-]{0,39}$ ]] || exit 2
root=${XDG_DATA_HOME:-$HOME/.local/share}/relay/$instance
[[ $root = /* ]] || exit 2
tag="relay-$instance"
case "${1:-}" in
  snapshot)
    "$(dirname "$0")/../relay" backup
    exec "$0" archive ;;
  archive)
    snapshots=("$root"/backups/????????T??????Z)
    source_dir=${snapshots[${#snapshots[@]}-1]}
    cd "$source_dir"
    [[ -s .env && -s current && ! -e partial && -s volumes.tar.gz ]] || exit 3
    digest=$(cat current)
    [[ $digest =~ ^sha256:[a-f0-9]{64}$ && -d $digest ]] || exit 3
    tar -tzf volumes.tar.gz >/dev/null
    restic backup --tag "$tag" .env current "$digest" volumes.tar.gz
    restic check ;;
  verify)
    restic check --read-data
    tmp=$(mktemp -d "${TMPDIR:-/tmp}/relay.XXXXXXXX")
    trap 'rm -rf -- "$tmp"' EXIT
    restic restore latest --tag "$tag" --verify --target "$tmp"
    archive=$(find "$tmp" -type f -name volumes.tar.gz -print -quit)
    [[ -s $archive && -s ${archive%/*}/.env && -s ${archive%/*}/current ]] || exit 4
    tar -tzf "$archive" >"$tmp/files"
    for volume in mongo key redis blobs; do grep -Eq "^$volume(/|$)" "$tmp/files"; done
    echo "Verified snapshot for $instance" ;;
  status)
    restic snapshots --tag "$tag" --latest 1
    restic snapshots --tag "$tag" --json | bun -e '
      const rows=JSON.parse(await Bun.stdin.text())
      const age=Date.now()-Math.max(...rows.map(r=>Date.parse(r.time)))
      if(!Number.isFinite(age)||age<0||age>36*3600000){console.error("Missing or stale backup");process.exit(1)}' ;;
  *) echo "Usage: scripts/vault.sh snapshot|archive|verify|status" >&2; exit 2 ;;
esac
