#!/usr/bin/env bash
# Replay public release metadata without credentials, network or repository writes.
set -euo pipefail
root=$PWD
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/data" "$work/bin"
cd "$work"
export PATH="$work/bin:$PATH"
cat > bin/curl <<'STUB'
#!/usr/bin/env bash
cat feed.json
STUB
chmod +x bin/curl
cat > data/catalog.json <<'CATALOG'
{"packages":[
  {"official":true,"repo":"anomalyco/blood","versions":[{"tag":"v0.0.11"},{"tag":"v0.0.8"}]},
  {"official":false,"repo":"owner/lib","versions":[{"tag":"v0.0.9"}]}
]}
CATALOG
feed() {
  printf '%s\n' "$@" | jq -Rn '[inputs | {tag_name:., draft:false, prerelease:false, published_at:"2027-01-01T00:00:00Z"}]' > feed.json
}
scan() { bash "$root/scripts/blood-releases.sh"; }
feed v0.0.11 v0.0.8 v0.0.7 v0.0.12-rc.1 'v0.0.12;echo' v0.0.012
scan > actual
[[ ! -s actual ]]
feed v0.0.13 v0.0.14 v0.0.15 v0.0.11
jq '.[0].draft=true | .[1].prerelease=true | .[2].published_at=null' feed.json > filtered
mv filtered feed.json
scan > actual
[[ ! -s actual ]]
feed v0.0.13 v0.0.12 v0.0.11 v0.0.10 v0.0.9 v0.0.9
scan > actual
printf '%s\n' v0.0.9 v0.0.10 v0.0.12 | cmp - actual
feed v0.0.13
if scan >/dev/null 2>&1; then exit 1; fi
: > feed.json
if scan >/dev/null 2>&1; then exit 1; fi
echo 'Verified stable release selection, ordering, gap detection and import limit.'
