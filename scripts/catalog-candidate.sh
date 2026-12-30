#!/usr/bin/env bash
# Run from a clean root with both executables built. Keep the last known-good data on failure.
set -euo pipefail
mode=${1:-dry-run}
[[ "$mode" == dry-run || "$mode" == refresh || "$mode" == fixture ]]
stage=$(mktemp -d)
cp data/{catalog,census}.json "$stage"
restore() {
  if [[ ${approved:-no} != yes ]]; then cp "$stage"/{catalog,census}.json data/; fi
  rm -rf "$stage"
}
trap restore EXIT
fingerprint() {
  jq -cS 'del(.generated_at)' data/catalog.json
  jq -cS 'del(.observed_at) | .repositories |= (map(.files |= map(del(.at))) | sort_by(.repo.id))' data/census.json
}
fingerprint > "$stage/before"
./bank verify
./bank report > "$stage/baseline"
if [[ "$mode" == refresh ]]; then
  mkdir -p data/census-cache
  # A cursor can only skip observations present in this checkout.
  if ! shasum -a 256 -c data/census-cache/base.sha256 >/dev/null 2>&1; then
    rm -f data/census-cache/cursor.json
  fi
  ./bank-index census-incremental 25 | tee "$stage/budget"
  if jq -e '.updated > 0' "$stage/budget" >/dev/null; then
    jq -c --arg at "$(date -u +%FT%TZ)" '.generated_at = $at' data/catalog.json > "$stage/stamped"
    mv "$stage/stamped" data/catalog.json
  fi
  if jq -e '.retry_at == 0' "$stage/budget" >/dev/null; then
    # One stable official release and one rotating reviewed community repository.
    # ls-remote uses public Git transport and never runs repository code.
    export GIT_TERMINAL_PROMPT=0
    repositories=(butttons/dora orhun/batatui ilyasakin/bloodpdf baronunread/blood-oath)
    rotation=$(( $(date +%s) / 21600 % ${#repositories[@]} ))
    for repo in anomalyco/blood "${repositories[$rotation]}"; do
      git ls-remote --tags --refs "https://github.com/$repo.git" > "$stage/refs"
      latest=$(awk -F/ '$3 ~ /^v[0-9]+\.[0-9]+\.[0-9]+$/ && NF==3 {print $3}' "$stage/refs" | sort -V | tail -1)
      [[ -n "$latest" ]]
      scripts/index-release.sh "$repo" "$latest"
    done
  fi
elif [[ "$mode" == fixture ]]; then
  # A local test can supply candidate files without performing network I/O.
  cp "${2:?fixture directory}"/{catalog,census}.json data/
fi
./bank verify
./bank report > "$stage/after"
cat "$stage/baseline" "$stage/after"
# Fail closed on lost release pins, identity drift, unresolved growth and major removals.
jq -en --slurpfile a "$stage/baseline" --slurpfile b "$stage/after" '
  $b[0].visible * 100 >= $a[0].visible * 95 and
  $b[0].unresolved <= $a[0].unresolved and
  $b[0].official >= $a[0].official' >/dev/null
jq -en --slurpfile old "$stage/catalog.json" --slurpfile new data/catalog.json '
  def pins: [.packages[] as $p | $p.versions[] |
    [$p.id,$p.repo,$p.path,$p.name,$p.official,.tag,.sha]];
  (($old[0]|pins) - ($new[0]|pins)) == []' >/dev/null
fingerprint > "$stage/after-data"
changed=true
if cmp -s "$stage/before" "$stage/after-data"; then
  changed=false
  cp "$stage"/{catalog,census}.json data/
fi
if [[ "$mode" == refresh ]]; then
  shasum -a 256 data/census.json > data/census-cache/base.sha256
fi
if [[ -n ${GITHUB_OUTPUT:-} ]]; then echo "changed=$changed" >> "$GITHUB_OUTPUT"; fi
echo "changed=$changed"
approved=yes
