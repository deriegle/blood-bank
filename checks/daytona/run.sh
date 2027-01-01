#!/bin/bash
set -euo pipefail
umask 077
cd "$(dirname "$0")"
mkdir -p ../../.wrangler/daytona
if [[ ${1:-} == verify-libraries ]]; then
  (cd ../.. && blood pkg fetch --offline && blood build bank.main -o bank) >&2
  blood pkg fetch --offline >&2
fi
blood build -o ../../.wrangler/daytona/pilot >&2
exec ../../.wrangler/daytona/pilot "$@"
