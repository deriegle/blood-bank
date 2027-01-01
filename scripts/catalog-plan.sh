#!/usr/bin/env bash
# Skip expensive builds when the release feed is current or review is pending.
set -euo pipefail
mode=${1:?expected blood or refresh}
[[ "$mode" == blood || "$mode" == refresh ]] || exit 1

if [[ "$mode" == blood ]]; then
  bash scripts/blood-releases.sh > "$RUNNER_TEMP/releases"
  if [[ ! -s "$RUNNER_TEMP/releases" ]]; then
    echo 'Blood releases are up to date.' >> "$GITHUB_STEP_SUMMARY"
    exit 0
  fi
  echo "release=$(head -1 "$RUNNER_TEMP/releases")" >> "$GITHUB_OUTPUT"
  echo "Missing Blood releases: $(paste -sd, "$RUNNER_TEMP/releases")" >> "$GITHUB_STEP_SUMMARY"
fi

pending=$(gh pr list --state open --base main --limit 100 --json isCrossRepository,headRefName,url |
  jq -r --arg prefix "catalog/automatic-$mode-" '
    .[] | select(.isCrossRepository == false and (.headRefName | startswith($prefix))) | .url')
if [[ -n "$pending" ]]; then
  echo "Review pending $mode update $pending" >> "$GITHUB_STEP_SUMMARY"
  exit 0
fi
echo "proceed=true" >> "$GITHUB_OUTPUT"
