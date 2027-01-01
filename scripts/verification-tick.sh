#!/usr/bin/env bash
# Optional local scheduler entry point for a dedicated trusted checkout.
# Fetch only the configured main branch. Never reset local work on a conflict.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ $(git branch --show-current) == main ]] || exit 1
[[ $# == 2 && $1 =~ ^([1-9]|1[0-2])$ && $2 =~ ^([1-9]|1[0-2])$ && $1 -le $2 ]] || {
  echo 'Pass the approved per-run and daily VM ceilings (1–12).' >&2
  exit 2
}
state=.wrangler/daytona
mkdir -p "$state"
mkdir "$state/tick-lock" || exit 1
trap 'rmdir "$state/tick-lock"' EXIT
[[ ! -e "$state/pending" ]] || { echo 'Inspect pending cleanup before resuming.' >&2; exit 1; }
git fetch origin main
git merge --ff-only FETCH_HEAD
# Only queue on a changed input tree or a new UTC day. Evidence-only merges
# must not trigger another check of the same revisions.
key="$(date -u +%F) $(git ls-tree HEAD -- data/catalog.json data/catalog-overrides.json checks/daytona/allowlist.json \
  checks/daytona/releases.json checks/daytona/*.blood classification.blood review.blood | git hash-object --stdin)"
if [[ -e "$state/last-tick" && $(cat "$state/last-tick") == "$key" ]]; then exit 0; fi
checks/daytona/run.sh verify-libraries --max-vms "$1" --daily-limit "$2" --pr
printf '%s\n' "$key" > "$state/last-tick"
