#!/usr/bin/env bash
# One invocation, one checkout. No daemon, hosted credential or background job.
set -euo pipefail
cd "$(dirname "$0")/.."
blood pkg fetch --offline
blood build bank.main -o bank
mkdir -p .wrangler/daytona
(cd checks/daytona && blood pkg fetch --offline && blood build -o ../../.wrangler/daytona/pilot)
exec python3 scripts/verify-libraries.py "$@"
