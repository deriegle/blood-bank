#!/usr/bin/env bash
set -euo pipefail
cd "$RUNNER_TEMP"
mkdir blood-sdk
curl --fail --silent --show-error --location --retry 2 --max-time 120 \
  https://github.com/anomalyco/blood/releases/download/v0.0.29/blood-0.0.29-linux-x86_64.tar.gz \
  -o blood.tar.gz
echo '9b79537d6096747979ea1d63d92a14aacd4a041ab8e1b4c6e8e74329ab421083  blood.tar.gz' | sha256sum --check
tar -xzf blood.tar.gz -C blood-sdk
echo "$RUNNER_TEMP/blood-sdk" >> "$GITHUB_PATH"
