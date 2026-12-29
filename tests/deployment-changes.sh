#!/usr/bin/env bash
set -euo pipefail
check="$PWD/scripts/deployment-changes.sh"
repo=$(mktemp -d)
trap 'rm -rf "$repo"' EXIT
cd "$repo"
git init -q
git config user.email test@example.org
git config user.name Test

commit() {
  git add -A
  git commit -qm fixture
}
expect() {
  local actual
  actual=$(bash "$check" "$1" HEAD)
  [[ "$actual" == "changed=$2" ]] || { echo "Expected $2, got $actual"; exit 1; }
}

mkdir -p pkg/components migrations web/css cloudflare tests .github/workflows data skills/blood-bank
touch README.md
commit
base=$(git rev-parse HEAD)
touch migrations/README.md .github/workflows/ci.yml tests/browser.mjs cloudflare/README.md cloudflare/preview.mjs package-lock.json
commit
expect "$base" false
for file in migrations/0001_test.sql server.blood pkg/components/details.blood package.lock Dockerfile .dockerignore web/css/page.css \
  skills/blood-bank/SKILL.md data/{catalog,census,endpoints}.json cloudflare/worker.js cloudflare/submissions.mjs cloudflare/release.mjs wrangler.jsonc; do
  touch "$file"
  commit
  expect HEAD^ true
done
expect 0000000000000000000000000000000000000000 true
git mv web/css/page.css tests/page.css
commit
expect HEAD^ true
echo notes >> README.md
commit
expect HEAD^ false
expect HEAD~2 true
git mv tests/page.css web/css/page.css
commit
expect HEAD~3 false
echo 'Deployment change checks passed.'
