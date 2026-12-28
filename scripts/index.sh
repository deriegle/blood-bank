#!/bin/sh
# Build a fresh catalog of official and reviewed community packages without checking out or evaluating packages.
set -eu
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
blood build -o "$work/bank"
"$work/bank" anomalyco/blood >"$work/repo.json"
if [ -z "${BLOOD_BANK_MIRROR:-}" ]; then
    git clone --bare --filter=blob:none https://github.com/anomalyco/blood.git "$work/upstream.git"
    BLOOD_BANK_MIRROR="$work/upstream.git"
fi
python3 scripts/index.py "$work/bank" "$work/repo.json" "$BLOOD_BANK_MIRROR"
