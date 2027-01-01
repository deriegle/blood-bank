#!/usr/bin/env bash
# Upgrade the host compiler without changing catalog releases or compatibility targets.
set -euo pipefail
cd "$(dirname "$0")/.."

target=latest
if [[ $# == 1 && $1 =~ ^v?[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  target="tags/v${1#v}"
elif [[ $# != 0 ]]; then
  echo "Usage: $0 [X.Y.Z]" >&2
  exit 2
fi

release=$(curl -fsSL --retry 2 "https://api.github.com/repos/anomalyco/blood/releases/$target")
version=$(jq -er '.tag_name | ltrimstr("v")' <<< "$release")
[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
archive="blood-$version-linux-x86_64.tar.gz"
digest=$(jq -er --arg name "$archive" '.assets[] | select(.name == $name) | .digest' <<< "$release")
if [[ ! $digest =~ ^sha256:[a-f0-9]{64}$ ]]; then
  echo "Missing SHA-256 for $archive" >&2
  exit 1
fi

blood toolchain install "$version"
export BLOOD_TOOLCHAIN="$version"
for manifest in workspace.blood cloudflare/package.blood checks/daytona/package.blood; do
  awk -v version="$version" -F'"' 'BEGIN { OFS=FS }
    /^[[:space:]]*toolchain:/ { $2=version; pins++ }
    { print }
    END { exit pins != 1 }
  ' "$manifest" > "$manifest.tmp"
  mv "$manifest.tmp" "$manifest"
done
printf '%s  %s\n' "${digest#sha256:}" "$archive" > scripts/blood-linux.sha256
blood pkg update
(cd checks/daytona && blood pkg update)
