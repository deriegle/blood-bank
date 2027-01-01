#!/usr/bin/env bash
set -euo pipefail
cd "$RUNNER_TEMP"
mkdir blood-sdk
curl --fail --silent --show-error --location --retry 2 --max-time 120 \
  https://github.com/anomalyco/blood/releases/download/v0.0.30/blood-0.0.30-linux-x86_64.tar.gz \
  -o blood.tar.gz
echo '634709a5df3dcea0b6922ad6d48c426cfe92987f1457c4a13e678ab4915cf1ab  blood.tar.gz' | sha256sum --check
tar -xzf blood.tar.gz -C blood-sdk
echo "$RUNNER_TEMP/blood-sdk" >> "$GITHUB_PATH"
