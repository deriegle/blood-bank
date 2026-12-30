#!/bin/bash
set -euo pipefail
umask 077
cd "$(dirname "$0")"
mkdir -p ../../.wrangler/daytona
blood build -o ../../.wrangler/daytona/pilot
exec ../../.wrangler/daytona/pilot "$@"
