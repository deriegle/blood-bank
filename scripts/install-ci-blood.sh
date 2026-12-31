#!/usr/bin/env bash
set -euo pipefail
cd "$RUNNER_TEMP"
mkdir blood-sdk
curl --fail --silent --show-error --location --retry 2 --max-time 120 \
  https://github.com/anomalyco/blood/releases/download/v0.0.28/blood-0.0.28-linux-x86_64.tar.gz \
  -o blood.tar.gz
echo '6722f48ec0407017595c0539682077132385607710f1657e3766884a6483365b  blood.tar.gz' | sha256sum --check
tar -xzf blood.tar.gz -C blood-sdk
echo "$RUNNER_TEMP/blood-sdk" >> "$GITHUB_PATH"
