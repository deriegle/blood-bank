#!/usr/bin/env bash
# Use a local bare remote and fake verifier. No API calls or VM credentials.
set -euo pipefail
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
git init -q --bare "$tmp/origin"
git init -q -b main "$tmp/work"
mkdir -p "$tmp/work/checks/daytona" "$tmp/work/scripts" "$tmp/work/data"
cp scripts/verification-tick.sh "$tmp/work/scripts/"
cd "$tmp/work"
git config user.name Fixture
git config user.email test@example.org
git remote add origin ../origin
echo '#!/bin/bash
echo "$*" >> ../calls' > checks/daytona/run.sh
chmod +x checks/daytona/run.sh
echo '{}' > data/catalog.json
git add checks scripts data
git commit -qm fixture
git push -q origin main
tick() { scripts/verification-tick.sh 2 4; }
tick
tick
[[ $(wc -l < ../calls) -eq 1 ]]
grep -qx -- 'verify-libraries --max-vms 2 --daily-limit 4 --pr' ../calls
echo '{}' > data/catalog-overrides.json
git add data
git commit -qm review
git push -q origin main
tick
[[ $(wc -l < ../calls) -eq 2 ]]
touch .wrangler/daytona/pending
if tick; then exit 1; fi
