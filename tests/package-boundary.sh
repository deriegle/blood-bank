#!/usr/bin/env bash
# Exercise both CLI entry points without credentials or network requests.
set -euo pipefail
if grep -nE 'tls\.Unaudited|http\.Client|GITHUB_TOKEN|name: "tls"' ./*.blood records/*.blood; then
  echo 'The GitHub client belongs in the indexer package.' >&2
  exit 1
fi
if LC_ALL=C grep -aqE 'GITHUB_TOKEN|api\.github\.com|blood-bank-census' ./bank; then
  echo 'Found GitHub client strings in the website executable.' >&2
  exit 1
fi
status=0
./bank census-audit >/dev/null 2>&1 || status=$?
[[ $status == 2 ]]
./bank-index census-audit | jq -e 'type == "array"' >/dev/null
./bank report | jq -e '.coverage.official > 0' >/dev/null
