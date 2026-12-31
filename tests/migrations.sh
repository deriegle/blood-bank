#!/usr/bin/env bash
set -euo pipefail

# Isolate the test from both production and the developer's local submissions.
state=$(mktemp -d)
trap 'rm -rf "$state"' EXIT
export WRANGLER_SEND_METRICS=false WRANGLER_HIDE_BANNER=true
wrangler=node_modules/.bin/wrangler
db=(SUBMISSIONS --env local --local --persist-to "$state")

"$wrangler" d1 migrations apply "${db[@]}" --force
"$wrangler" d1 execute "${db[@]}" --command \
  "INSERT INTO project_submissions (name, url, description) VALUES ('Fixture', 'https://example.org', 'Local test')" >/dev/null
"$wrangler" d1 migrations apply "${db[@]}" --force
"$wrangler" d1 execute "${db[@]}" --json --command \
  "SELECT status FROM project_submissions WHERE name = 'Fixture'" |
  node -e "require('node:assert/strict').deepEqual(JSON.parse(require('node:fs').readFileSync(0, 'utf8'))[0].results, [{status:'pending'}])"
echo 'D1 migrations preserved the pending submission on the second run.'
