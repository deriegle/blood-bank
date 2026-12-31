#!/usr/bin/env bash
# Isolate upstream work from the checkout. Blood verifies and commits the pair.
set -euo pipefail
mode=${1:-dry-run}
export GIT_TERMINAL_PROMPT=0
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
mkdir "$stage/data"
for name in bank bank-tools bank-index scripts skills web; do ln -s "$PWD/$name" "$stage/$name"; done
cp data/{endpoints,checks,official-checks,community-checks}.json "$stage/data/"
if [[ $mode == refresh ]]; then
  mkdir -p data/census-cache
  ln -s "$PWD/data/census-cache" "$stage/data/census-cache"
elif [[ $mode == fixture ]]; then
  cp "${2:?fixture directory}"/{catalog,census}.json "$stage/data/"
fi
./bank-tools publish "$stage" "$mode" | tee "$stage/report"
if [[ -n ${GITHUB_OUTPUT:-} ]]; then tail -1 "$stage/report" >> "$GITHUB_OUTPUT"; fi
