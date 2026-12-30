#!/bin/bash
# Inside an offline guest only. Never install, build or execute a package.
set -euo pipefail
umask 077
[[ $(id -u) != 0 && $(uname -m) == x86_64 ]]
ulimit -c 0
ulimit -n 128
ulimit -f 262144
ulimit -u 64
export HOME
HOME=$(mktemp -d)
mkdir "$HOME/work"
cd "$HOME/work"
[[ $(blood --version) == 'blood 0.0.28 '* ]]
mkdir app
tar -xz --no-same-owner --no-same-permissions --strip-components=1 -f - \
    blood-c3b7430d145ebedb7248e0b92a86780d14c8c211/pkg/csv
[[ -z $(find pkg ! -type f ! -type d -print -quit) ]]
echo 'Workspace { members: ["app","pkg/csv"] }' > workspace.blood
echo 'Package { name: "bank_probe", deps: [Dep { name: "csv", source: .Path { path: "../pkg/csv" }, caps: [] }] }' > app/package.blood
blood pkg lock --offline
[[ $(tr -d '[:space:]' < package.lock) == 'Lock{deps:[]}' ]]
probe() {
  printf 'namespace bank_probe\npub fn imported(value: csv.%s) -> bool { true }\n' "$1" > app/main.blood
  blood check
}
# Check both controls on every paid run. Never cache an ambiguous failure.
status=0
probe IntentionallyMissingType || status=$?
[[ $status == 1 ]]
probe Options
