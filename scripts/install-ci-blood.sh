#!/usr/bin/env bash
set -euo pipefail

# Run from the repository root. Docker supplies a destination, Actions uses RUNNER_TEMP.
version=$(awk -F'"' '/^[[:space:]]*toolchain:/ {print $2}' workspace.blood)
[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
archive="blood-$version-linux-x86_64.tar.gz"
dest=${1:-"$RUNNER_TEMP/blood-sdk"}
mkdir -p "$dest"
curl --fail --silent --show-error --location --retry 2 --max-time 120 \
  "https://github.com/anomalyco/blood/releases/download/v$version/$archive" \
  -o "$dest/$archive"
(cd "$dest" && sha256sum --check) < scripts/blood-linux.sha256
tar -xzf "$dest/$archive" -C "$dest"
if [[ $# == 0 ]]; then echo "$dest" >> "$GITHUB_PATH"; fi
