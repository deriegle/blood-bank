#!/usr/bin/env bash
set -euo pipefail
[[ ${1:-} == changed || ${1:-} == full ]]
exec ./bank-tools plan "$1"
