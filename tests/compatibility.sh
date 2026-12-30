#!/usr/bin/env bash
set -euo pipefail
jq -ef checks/validate.jq data/checks.json >/dev/null
checks/plan.sh full | jq -e 'length == 25 and (unique|length)==25' >/dev/null
if checks/run.sh '../unknown' plan >/dev/null; then exit 1; fi
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/data"
cp -R checks "$work/"
cp data/catalog.json "$work/data/"
# Test invalidation against a trusted record without building or accessing the network.
jq -e '[.[]|select(.id=="csv" and .status=="passed")]|if length==1 then . else error("missing csv fixture") end' \
  data/checks.json > "$work/data/original"
cd "$work"
cp data/original data/checks.json
[[ -z "$(checks/run.sh csv plan)" ]]
for change in '.[0].compiler="different"' '.[0].status="timeout"' '.[0].sha=""' '.[0].harness=""' '.[0].lock_sha256=""' '.[0].platform="linux-arm64"'; do
  jq "$change" data/original > data/checks.json
  [[ "$(checks/run.sh csv plan)" == csv ]]
done
for invalid in '.[0].raw_log="private"' '.[0].sha="invalid"' '.[0].status="unexpected"' '.+.'; do
  if jq "$invalid" data/original | jq -ef checks/validate.jq >/dev/null 2>&1; then exit 1; fi
done
cp data/original data/checks.json
checks/review.sh data/original | jq -e 'length==1 and .[0].id=="csv"' >/dev/null
jq '.[0].lock_sha256="0"*64' data/original > data/stale
if checks/review.sh data/stale >/dev/null 2>&1; then exit 1; fi
if checks/review.sh data/original data/original >/dev/null 2>&1; then exit 1; fi
jq '.[0].id="unknown"' data/original > data/unknown
if checks/review.sh data/unknown >/dev/null 2>&1; then exit 1; fi
printf '\n' >> checks/probe.sh
[[ "$(checks/run.sh csv plan)" == csv ]]
echo 'Compatibility pilot validation and invalidation passed.'

# The official allowlist belongs to exactly one pinned release. New catalog
# releases may add newer versions without changing this historical plan.
jq -e --slurpfile graph checks/daytona/official.json '
  [.packages[] | select(.official and .repo=="anomalyco/blood")
    | select(any(.versions[]; .tag=="v0.0.28" and .sha=="c3b7430d145ebedb7248e0b92a86780d14c8c211"))
    | {id,path}] | sort_by(.id) as $expected
  | $graph[0] as $members
  | ($members | map(.id)) as $ids
  | ($ids | length)==128 and ($ids | unique)==$ids
    and all($members[]; (.deps - $ids)==[])
    and ($members | map({id,path:("pkg/" + (if .id=="blood_core" then "core" else (.id | gsub("[.]";"/")) end))}))==$expected
' data/catalog.json >/dev/null
echo 'Verified the pinned official package list and dependency references.'
