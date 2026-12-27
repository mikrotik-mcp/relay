#!/bin/sh
set -eu
umask 077
set -C
pw=$(openssl rand -hex 24)
owner=$(openssl rand -hex 14)
cat > .env <<VARS
MONGO_PASSWORD=$pw
MONGO_ROOT_PASSWORD=$(openssl rand -hex 32)
DATABASE_URL=mongodb://portal:$pw@127.0.0.1:27391/relay?replicaSet=rs0&directConnection=true
REDIS_URL=redis://127.0.0.1:26391
MASTER_KEY=$(openssl rand -hex 32)
OWNER_PASSWORD=$owner
ORIGIN=http://localhost:4391
DEMO=true
VARS
echo 'Created local demo settings. Read OWNER_PASSWORD in .env to sign in.'
