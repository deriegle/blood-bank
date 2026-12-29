#!/usr/bin/env bash
# Offline rollback drill in a private copy. Never overwrite the working snapshot.
set -euo pipefail
root=$PWD
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/data" "$tmp/fixture"
for name in bank skills web; do ln -s "$root/$name" "$tmp/$name"; done
cp data/*.json "$tmp/data/"
cd "$tmp"
run() { bash "$root/scripts/catalog-candidate.sh" fixture fixture; }
cp data/{catalog,census}.json fixture/
jq '.generated_at = "2026-01-01T00:00:00Z"' data/catalog.json > fixture/catalog.json
run | grep -q 'changed=false'
cmp data/catalog.json "$root/data/catalog.json"
jq '.packages[0].stars += 1' data/catalog.json > fixture/catalog.json
run | grep -q 'changed=true'
cmp data/catalog.json fixture/catalog.json
jq '.packages[0].versions[0].sha = "1111111111111111111111111111111111111111"' data/catalog.json > fixture/catalog.json
if run >/dev/null 2>&1; then exit 1; fi
cp data/catalog.json fixture/
jq '.repositories=[]' data/census.json > fixture/census.json
if run >/dev/null 2>&1; then exit 1; fi
cmp data/census.json "$root/data/census.json"
cp "$root/data/catalog.json" data/
./bank verify
echo "Verified unchanged data, accepted update, moved tag, mass removal and rollback."
