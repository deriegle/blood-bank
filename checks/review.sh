#!/usr/bin/env bash
# Validate bounded single-case reports. Write the candidate to stdout, never to Git.
# Both local objects and the workflow's single-element arrays are supported.
set -euo pipefail
(( $# > 0 && $# <= 25 ))
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/data"
cp -R checks "$work/"
cp data/catalog.json "$work/data/"
for report in "$@"; do
  [[ -f "$report" && ! -L "$report" && $(wc -c < "$report") -le 2048 ]]
  jq -esc 'if length!=1 then error("multiple records")
       elif .[0]|type=="object" then .[0]
       elif .[0]|type=="array" and length==1 then .[0][0]
       else error("invalid record") end' < "$report" >> "$work/input"
done
jq -esf checks/validate.jq "$work/input" > "$work/reports"
jq -ef checks/validate.jq data/checks.json > "$work/original"
(
  cd "$work"
  # Ask the offline planner to match the claimed lock, revision and harness.
  # Never import a verdict for an unsupported fixture.
  jq 'map(.status="passed")' reports > data/checks.json
  jq -r '.[] | [.id,.status] | @tsv' reports | while read -r id status; do
    symbol=$(awk -v p="$id" '$1==p {print $2}' checks/fixtures.tsv)
    [[ -n "$symbol" && $id != prepare && $id != isolation ]]
    if [[ $symbol == - ]]; then
      [[ $status == unchecked ]]
      checks/run.sh "$id" >/dev/null
      jq -e --slurpfile expected ".wrangler/checks/results/$id.json" \
        'any(.[]; del(.checked_at) == ($expected[0]|del(.checked_at)))' reports >/dev/null
    else
      planned=$(checks/run.sh "$id" plan)
      [[ -z "$planned" ]] || { echo "Stale fixture" >&2; exit 1; }
    fi
  done
  jq -s '.[1] as $updates | (.[0] | map(select(.id as $old | all($updates[]; .id!=$old)))) + $updates' \
    original reports | jq -ef checks/validate.jq
)
