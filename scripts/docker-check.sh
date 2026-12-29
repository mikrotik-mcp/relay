#!/usr/bin/env bash
# Run against a locally staged release, without contacting any router or provider.
set -euo pipefail
RELAY_INSTANCE="check-$(openssl rand -hex 6)" RELAY_PORT=${RELAY_TEST_PORT:-4493} RELAY_OFFLINE=1
XDG_DATA_HOME=$(mktemp -d)
export XDG_DATA_HOME RELAY_INSTANCE RELAY_PORT RELAY_OFFLINE
unset RELAY_ORIGIN
root=$XDG_DATA_HOME/relay/$RELAY_INSTANCE
tag=${1:?pass the locally built release tag}
echo "Test state   $root"
output=$(./relay install "$tag")
[[ $output == *"Dashboard   http://localhost:$RELAY_PORT"* && $output == *"Username    owner"* ]]
[[ $output == *"See OWNER_PASSWORD in $root/.env"* ]]
[[ $output != *"$(sed -n 's/^OWNER_PASSWORD=//p' "$root/.env")"* ]]
./relay status
cp "$root/.env" "$root/expected"
./relay upgrade "$tag" | grep 'Already on'
if printf 'no\n' | ./relay purge; then exit 1; fi
./relay backup
tar -tzf "$root"/backups/*/volumes.tar.gz > "$root/contents"
for dir in mongo key redis blobs; do grep -qx "$dir/" "$root/contents"; done
./relay remove
docker volume inspect "relay-${RELAY_INSTANCE}_mongo" >/dev/null
./relay start
cmp "$root/expected" "$root/.env"
curl -fsS "http://localhost:$RELAY_PORT/health" | grep '"demo":false'
printf 'purge relay-%s\n' "$RELAY_INSTANCE" | ./relay purge
[[ ! -e $root/.env && -z $(docker volume ls -q --filter "name=^relay-${RELAY_INSTANCE}_") ]]
rm -rf "$XDG_DATA_HOME"
echo 'Docker lifecycle passed'
