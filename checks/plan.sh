#!/usr/bin/env bash
set -euo pipefail
[[ ${1:-} == changed || ${1:-} == full ]]
# Fail closed if any record could expand the matrix beyond the reviewed pilot.
awk 'NF!=2 || $1=="prepare" || $1=="isolation" || ($1 !~ /^[a-z]+$/ && $1 != "gh-1511881673-23fe1c9bc122fc43") || $2 !~ /^([A-Za-z]+|-)$/ || seen[$1]++ { exit 1 }
     END { if (NR != 25) exit 1 }' checks/fixtures.tsv
jq -e 'type=="array"' data/checks.json >/dev/null
while read -r id symbol; do
  if [[ $1 == full ]]; then
    echo "$id"
  else
    checks/run.sh "$id" plan
  fi
done < checks/fixtures.tsv | jq -Rc . | jq -sc .
