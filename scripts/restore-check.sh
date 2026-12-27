#!/bin/sh
set -eu
docker compose exec -T mongo bash -se <<'MONGO'
set -eu
umask 077
file=$(mktemp)
trap 'rm "$file"' EXIT
db="restorecheck_${RANDOM}_${RANDOM}"
auth=(--username root --password "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin)
mongodump "${auth[@]}" --quiet --db relay --archive="$file"
mongorestore "${auth[@]}" --quiet --nsFrom='relay.*' --nsTo="$db.*" --archive="$file"
mongosh "${auth[@]}" --quiet --eval "
 const check = db.getSiblingDB('$db')
 for(const name of ['accounts','entries','turns','events','schedules']){
  if(check[name].countDocuments()!==db.getSiblingDB('relay')[name].countDocuments())quit(1)
 }
 check.dropDatabase()
 print('Restore counts match')
"
MONGO
