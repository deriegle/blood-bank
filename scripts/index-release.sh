#!/usr/bin/env bash
# Stage only regular, bounded metadata blobs. No checkout, hooks or submodules.
set -euo pipefail
export LC_ALL=C GIT_TERMINAL_PROMPT=0 GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null
repo=${1:?owner/repo}
tag=${2:?stable tag}
[[ "$repo" =~ ^[A-Za-z0-9_-][A-Za-z0-9_.-]*/[A-Za-z0-9_-][A-Za-z0-9_.-]*$ ]]
[[ "$tag" =~ ^([A-Za-z0-9_][A-Za-z0-9_.-]*/)?v?[0-9]+\.[0-9]+\.[0-9]+$ ]]
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
remote="https://github.com/$repo.git"
git ls-remote --exit-code --tags "$remote" "refs/tags/$tag" "refs/tags/$tag^{}" > "$dir/refs"
sha=$(awk 'END {print $1}' "$dir/refs")
[[ $sha =~ ^[0-9a-f]{40}$ ]]
known=$(jq -r --arg repo "$repo" --arg tag "$tag" '.packages[] | select(.repo == $repo) | .versions[] | select(.tag == $tag) | .sha' data/catalog.json | sort -u)
if [[ -n "$known" ]]; then
  [[ "$known" == "$sha" ]] || { echo "Moved tag. Review required." >&2; exit 1; }
  if [[ ${REINDEX:-0} != 1 ]]; then exit 0; fi
fi
if [[ "$repo" == anomalyco/blood ]]; then
  curl --proto '=https' --max-time 30 --max-filesize 1048576 -fsS "https://api.github.com/repos/$repo/releases/tags/$tag" |
    jq -er 'select(.prerelease == false and .draft == false) | .published_at' > "$dir/date"
else
  jq -e --arg repo "$repo" '.repositories | any(.repo.full_name == $repo and (.repo.fork or .repo.private | not))' data/census.json >/dev/null
fi
git init -q --bare "$dir/tree"
tree() { git --git-dir="$dir/tree" "$@"; }
(ulimit -f 524288; tree -c protocol.allow=never -c protocol.https.allow=always -c fetch.fsckObjects=true fetch --quiet --no-tags --depth=1 "$remote" "refs/tags/$tag")
[[ $(tree rev-parse 'FETCH_HEAD^{commit}') == "$sha" ]]
tree ls-tree -rl "$sha" > "$dir/tree.txt"
awk '$1 == "100644" && $4 <= 262144 && $5 ~ /(^|\/)(package.blood|README.md|LICENSE|LICENSE.md|LICENSE.txt)$/ && NF == 5 {print $3, $5}' "$dir/tree.txt" > "$dir/blobs"
[[ $(wc -l < "$dir/blobs") -le 2000 ]]
while read -r oid path; do
  [[ $path =~ ^([a-zA-Z0-9_-][a-zA-Z0-9_.-]*/)*[a-zA-Z0-9_.-]+$ ]] || continue
  mkdir -p "$dir/files/$(dirname "$path")"
  tree cat-file blob "$oid" > "$dir/files/$path"
done < "$dir/blobs"
tree grep --no-textconv -I -E '^pub (fn|struct|enum|trait) ' "$sha" -- '*.blood' > "$dir/signatures" || [[ $? == 1 ]]
[[ $(wc -c < "$dir/signatures") -lt 16777216 ]]
./bank-index import-release "$repo" "$tag" "$sha" "$dir"
