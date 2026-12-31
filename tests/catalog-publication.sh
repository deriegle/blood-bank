#!/usr/bin/env bash
# Offline rollback drill in a private copy. Never overwrite the working snapshot.
set -euo pipefail
root=$PWD
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/data" "$tmp/fixture"
for name in bank bank-tools bank-index scripts skills web; do ln -s "$root/$name" "$tmp/$name"; done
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

# A future cooldown prevents network access while testing the real cursor gate.
mkdir -p data/census-cache
echo 4102444800 > data/census-cache/cooldown
echo stale > data/census-cache/cursor.json
scripts/catalog-candidate.sh refresh > report
grep -q '"retry_at":4102444800' report
grep -q '^changed=false$' report
[[ ! -e data/census-cache/cursor.json ]]
shasum -a 256 -c data/census-cache/base.sha256
echo current > data/census-cache/cursor.json
scripts/catalog-candidate.sh refresh > report
grep -q current data/census-cache/cursor.json

# Simulate an interrupted promotion after replacing the catalog alone.
jq -n --rawfile catalog data/catalog.json --rawfile census data/census.json \
  --arg new "$(shasum -a 256 fixture/catalog.json | cut -d ' ' -f1)" \
  '{catalog:$catalog,census:$census,new_catalog:$new,new_census:"unused"}' > data/.publication-pending.json
cp fixture/catalog.json data/catalog.json
scripts/catalog-candidate.sh dry-run > report
cmp data/catalog.json "$root/data/catalog.json"
[[ ! -e data/.publication-pending.json ]]

# Exercise tag and metadata handling without fetching any repository.
mkdir bin
cat > bin/git <<'GIT'
#!/bin/bash
set -euo pipefail
sha=1111111111111111111111111111111111111111
case "$1" in
  ls-remote) printf '%s\t%s\n' "$sha" "$5" ;;
  init) exit 0 ;;
  --git-dir=*)
    case "$2" in
      -c) exit 0 ;;
      rev-parse) echo "$sha" ;;
      ls-tree) printf '100644 blob %s 55\tpackage.blood\n' "$sha" ;;
      cat-file) echo 'Package { name: "batatui" version: "99.0.0" }' ;;
      grep) printf '%s:demo.blood:pub fn example() {}\n' "$sha" ;;
      *) exit 2 ;;
    esac ;;
  *) exit 2 ;;
esac
GIT
chmod +x bin/git
export PATH="$tmp/bin:$PATH"
scripts/index-release.sh orhun/batatui v99.0.0
jq -e 'any(.packages[]; .repo=="orhun/batatui" and .versions[0].tag=="v99.0.0" and
  .versions[0].documentation.signatures==["pub fn example()"])' data/catalog.json >/dev/null
if scripts/index-release.sh orhun/batatui v0.1.1 >/dev/null 2>&1; then exit 1; fi
echo "Verified cooldown, cursor invalidation, interrupted publication and tagged import."
