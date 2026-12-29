# Relay on Docker

[Quick install](../README.md#docker-production) · [Docker Hub](https://hub.docker.com/r/alimaster/mikrotik-relay) · [Operator guide](operator.md)

Use a private Linux host or Docker Desktop with Linux containers, Bash, OpenSSL, tar and Docker Compose 2.24.4 or newer. The controller runs without Bun, Git or a Docker socket mounted in the app. It supports Linux ARM64 and AMD64. Use the same OS user, Docker context and instance name for every operation.

## First launch

Run `./relay` in a terminal to see the menu or `./relay install 0.2.0` to install a specific release. With no tag, install and upgrade resolve `latest`. The controller pins the pulled digest and extracts that release’s Compose files. MongoDB, Redis, the replica-set initializer and migrations run before Relay becomes ready. An exit code of zero is expected for `init` and `migrate`.

```bash
./relay status
curl -fsS http://localhost:4391/health
# {"ready":true,"demo":false}
```

Read `OWNER_PASSWORD` privately from the indicated settings file and sign in as `owner`. Changing that entry after bootstrap does not reset the stored password. Never regenerate `MASTER_KEY` on a populated deployment.

| First-launch setting | Default | Purpose |
| --- | --- | --- |
| `RELAY_INSTANCE` | `production` | Compose project suffix. Use lowercase letters, digits and hyphens. Keep exporting this for subsequent commands. |
| `RELAY_PORT` | `4391` | Loopback host port |
| `RELAY_ORIGIN` | `http://localhost:4391` | Browser origin, derived from the chosen port unless specified |
| `XDG_DATA_HOME` | `~/.local/share` | Parent directory of `relay/<instance>`, required on subsequent runs if customized |

The controller uses project `relay-production` by default. It leaves source installations such as `mikrotik-chat-portal` alone. A fresh install does not import their chats, accounts or settings. Use a different port if running both. For manual Compose deployment, supply a private environment file with the same keys as the controller and use `docker compose --env-file /private/relay.env -f compose.yml -f compose.prod.yml up -d --no-build --wait --wait-timeout 180`. Keep manual and controller projects separate. Never add `compose.local.yml` to production.

## Remote access

```bash
RELAY_PORT=4492 RELAY_ORIGIN=https://relay.example.com ./relay install 0.2.0
```

Terminate TLS at a trusted proxy on the same host and forward to `127.0.0.1:4492`. Keep Host, Origin and WebSocket upgrade headers intact and turn off buffering for streamed responses. Set the exact browser origin without a path or trailing slash. Neither MongoDB nor Redis publishes a host port. Use a firewall and private access controls.

Edit the installation’s `.env` to set `MCP_URLS`, `PROVIDER_URLS` and other [service allowlists](operator.md#real-services). Run `./relay restart` and then [add your connections](../README.md#connect-your-routers). A host-based subscription connector still runs separately. The web and worker containers run as an unprivileged user with a read-only root, writable temporary space and no Linux capabilities. The migration job writes Prisma metadata inside its disposable container.

## Operations

| Command | Behavior |
| --- | --- |
| `./relay status` | List all service states, image digest, settings path and URL |
| `./relay logs web` | Follow the last 80 lines. Omit the service to see the stack. Ctrl+C exits. |
| `./relay stop` / `./relay start` | Stop services or reconcile the pinned stack and wait for health checks |
| `./relay restart` | Stop and start, applying edited configuration |
| `./relay backup` | Stop services, archive all four volumes, validate the archive and resume |
| `./relay upgrade [tag]` | Resolve a release, validate Compose, back up a changed installation, migrate and start. An unchanged digest skips the restart. |
| `./relay remove` | Remove containers and network. Keep settings, snapshots and volumes. Resume with `./relay start`. |
| `./relay purge` | Require the typed project confirmation, delete active volumes and settings. Existing backup copies remain sensitive. |

Schedule downtime for backups and upgrades. Ensure sufficient free space and pause scheduled jobs first. Keep an encrypted off-host copy of each completed backup. `RELAY_OFFLINE=1` skips explicit pulls during staging tests. It requires the images to be present with matching digests. To update the controller itself, repeat the extraction in the README into a new file, inspect it and replace the old script.

## Recovery

Backups live under `<installation>/backups/<UTC timestamp>/`. Keep `.env`, `current`, the digest directory and `volumes.tar.gz` together. A file named `partial` is incomplete. If an upgrade fails after migration starts, the controller retains the attempted digest so `logs` shows the correct services. Inspect logs before retrying `start`. Avoid running older code against a migrated database.

To rehearse a restore, use an **unused** instance and port on an isolated host. Keep outbound networking blocked if the backup contains live integrations or scheduled jobs. Run the following in a Bash subshell with `backup` set to the absolute path of a trusted snapshot. It uses the original Docker volume ownership and file permissions.

```bash
(
  set -eu
  umask 077
  : "${backup:?Set backup to the snapshot directory}"
  export RELAY_INSTANCE=recovery
  dest=${XDG_DATA_HOME:-$HOME/.local/share}/relay/recovery
  test ! -e "$dest"
  existing=$(docker volume ls -q --filter name=^relay-recovery_)
  test -z "$existing"
  digest=$(cat "$backup/current")
  image=alimaster/mikrotik-relay@$digest
  docker pull "$image"
  mkdir -p "$dest"
  cp -R "$backup/current" "$backup/$digest" "$dest/"
  sed -e 's/^WEB_PORT=.*/WEB_PORT=4494/' -e 's|^ORIGIN=.*|ORIGIN=http://localhost:4494|' \
    "$backup/.env" > "$dest/.env"
  RELAY_IMAGE="$image" docker compose -p relay-recovery --env-file "$dest/.env" \
    -f "$dest/$digest/compose.yml" -f "$dest/$digest/compose.prod.yml" create --no-build
  docker run --rm -i --network none --user 0:0 --entrypoint tar \
    -v relay-recovery_mongo:/snapshot/mongo -v relay-recovery_key:/snapshot/key \
    -v relay-recovery_redis:/snapshot/redis -v relay-recovery_blobs:/snapshot/blobs \
    "$image" -C /snapshot -xzf - < "$backup/volumes.tar.gz"
  ./relay start
  ./relay status
)
```

Verify sign-in, a known chat and an attachment before switching traffic. Keep using `RELAY_INSTANCE=recovery` to manage the restored stack. If a command was forcibly interrupted, check that no deployment is active before removing an abandoned `.lock` directory with `rmdir`.

## Release checks

Build from a clean checkout. Use `docker buildx build --platform linux/amd64,linux/arm64 --load --provenance=false --build-arg VERSION=0.2.0 --build-arg REVISION="$(git rev-parse HEAD)" -t alimaster/mikrotik-relay:0.2.0 .` with a multi-platform image store. Preload the MongoDB and Redis images pinned in `compose.yml`. Run `bash scripts/docker-check.sh 0.2.0` on a disposable Docker host with port 4493 free and run the [application checks](development.md). The lifecycle test deletes only its randomly named test instance on success and prints its private directory for diagnosis on failure.

Publish the numbered tag first. Check both platforms with `docker buildx imagetools inspect`, promote the verified index by digest to `latest` and compare the two registry digests.

After each Docker Hub release, publish a GitHub Release tagged `v<version>` on the exact commit in the image’s `org.opencontainers.image.revision` label. Write the changes since the previous image, upgrade instructions, compatibility notes, supported platforms and verified image digest. Verify the public release, tag target and Docker links.
