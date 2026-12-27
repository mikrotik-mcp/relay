#!/bin/sh
set -eu
# Run after the disposable suite, with the regular worker stopped.
docker compose exec -T web sh -ec 'test "$DEMO" = true'
docker compose exec -T mongo bash -se <<'MONGO'
set -eu
umask 077
file=$(mktemp)
trap 'rm "$file"' EXIT
db="restorecheck_$(cat /proc/sys/kernel/random/uuid | tr -d -)"
auth=(--username root --password "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin)
mongodump "${auth[@]}" --quiet --db relay --archive="$file"
mongorestore "${auth[@]}" --quiet --nsFrom='relay.*' --nsTo="$db.*" --archive="$file"
RESTORE_DB="$db" mongosh "${auth[@]}" --quiet --eval '
 const check = db.getSiblingDB(process.env.RESTORE_DB)
 const live = db.getSiblingDB("relay")
 function digest(coll) {
   const hash=require("crypto").createHash("sha256")
   coll.find().sort({_id:1}).forEach(doc=>hash.update(EJSON.stringify(doc,{relaxed:false})))
   return hash.digest("hex")
 }
 try{
  for(const name of live.getCollectionNames()){
   if(check[name].countDocuments()!==live[name].countDocuments()||digest(check[name])!==digest(live[name]))throw Error("Restore mismatch "+name)
  }
  print("Restore counts and contents match")
 }finally{check.dropDatabase()}
'
MONGO

docker compose exec -T web sh -se <<'BLOBS'
umask 077
tmp=$(mktemp -d)
file=$(mktemp .data/.recovery.XXXXXX)
trap 'rm -f "$file"; rm -r "$tmp"' EXIT
printf 'synthetic attachment\n' >"$file"
tar -cf "$tmp/archive.tar" .data
tar -C "$tmp" -xf "$tmp/archive.tar"
diff -qr .data "$tmp/.data"
echo "Blob restore matched"
BLOBS

docker compose exec -T redis sh -se <<'REDIS'
umask 077
tmp=$(mktemp -d)
key="recovery-$(cat /proc/sys/kernel/random/uuid)"
trap 'redis-cli del "$key" >/dev/null; redis-cli -s "$tmp/redis.sock" shutdown nosave >/dev/null 2>&1 || true; rm -r "$tmp"' EXIT
test "$(redis-cli set "$key" synthetic NX EX 120)" = OK
cp -R /data/appendonlydir "$tmp/"
redis-server --dir "$tmp" --port 0 --unixsocket "$tmp/redis.sock" --appendonly yes --daemonize yes --pidfile "$tmp/pid" --logfile "$tmp/log"
for i in 1 2 3 4 5; do
 if [ -S "$tmp/redis.sock" ] && [ "$(redis-cli -s "$tmp/redis.sock" get "$key")" = synthetic ]; then
  echo "Redis AOF replay matched"
  exit 0
 fi
 sleep 1
done
exit 1
REDIS
