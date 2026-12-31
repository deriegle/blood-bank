#!/usr/bin/env bash
# Stage only regular, bounded metadata blobs. No checkout, hooks or submodules.
set -euo pipefail
export LC_ALL=C GIT_TERMINAL_PROMPT=0 GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null
repo=${1:?owner/repo}
tag=${2:?stable tag}
./bank-tools release-input "$repo" "$tag"
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
remote="https://github.com/$repo.git"
git ls-remote --exit-code --tags "$remote" "refs/tags/$tag" "refs/tags/$tag^{}" > "$dir/refs"
sha=$(./bank-tools resolve "$repo" "$tag" "$dir/refs")
[[ -n "$sha" ]] || exit 0
if [[ "$repo" == anomalyco/blood ]]; then
  curl -q --proto '=https' --max-time 30 --max-filesize 1048576 -fsS "https://api.github.com/repos/$repo/releases/tags/$tag" > "$dir/release"
  ./bank-tools release-date "$dir/release" > "$dir/date"
fi
git init -q --bare "$dir/tree"
tree() { git --git-dir="$dir/tree" "$@"; }
(ulimit -f 524288; tree -c protocol.allow=never -c protocol.https.allow=always -c fetch.fsckObjects=true fetch --quiet --no-tags --depth=1 "$remote" "refs/tags/$tag")
[[ $(tree rev-parse 'FETCH_HEAD^{commit}') == "$sha" ]]
tree ls-tree -rl "$sha" > "$dir/tree.txt"
./bank-tools blobs "$dir/tree.txt" > "$dir/blobs"
while read -r oid path; do
  mkdir -p "$dir/files/$(dirname "$path")"
  tree cat-file blob "$oid" > "$dir/files/$path"
done < "$dir/blobs"
tree grep --no-textconv -I -E '^pub (fn|struct|enum|trait) ' "$sha" -- '*.blood' > "$dir/signatures" || [[ $? == 1 ]]
[[ $(wc -c < "$dir/signatures") -lt 16777216 ]]
./bank-index import-release "$repo" "$tag" "$sha" "$dir"
