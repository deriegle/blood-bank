#!/usr/bin/env bash
set -euo pipefail

# Compare the complete push, including deletions and moves out of deployed paths.
before=${1:?previous main SHA required}
after=${2:?current main SHA required}
if [[ "$before" =~ ^0{40}$ ]]; then
  before=$(git hash-object -t tree -w --stdin </dev/null)
fi

# Keep these inputs aligned with Dockerfile and wrangler.jsonc.
if git diff --quiet --no-renames "$before" "$after" -- \
  ':(top,glob)*.blood' ':(top,glob)pkg/components/*.blood' package.lock Dockerfile .dockerignore \
  ':(top,glob)migrations/*.sql' web/ skills/blood-bank/SKILL.md data/catalog.json data/census.json data/endpoints.json \
  cloudflare/worker.js cloudflare/submissions.mjs cloudflare/release.mjs wrangler.jsonc; then
  echo 'changed=false'
else
  status=$?
  if [[ $status != 1 ]]; then exit "$status"; fi
  echo 'changed=true'
fi
