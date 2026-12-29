#!/bin/bash
# Runs only in the offline sandbox. No build, test, run, or package install.
set -eu
package=$1 symbol=$2 directory=$3
path=${directory#*/}
mkdir work && cd work
mkdir app
# Preserve root-relative batch globs. Only the reviewed, pinned subdirectory
# enters the scratch workspace. No checkout, links or hooks are needed.
tar --extract --gzip --file - --strip-components=1 \
    --no-same-owner --no-same-permissions "$directory" || exit 20
[[ -f "$path/package.blood" ]] || exit 20
[[ -z "$(find . ! -type f ! -type d -print -quit)" ]] || exit 20
printf 'Workspace { members: ["app","%s"] }\n' "$path" > workspace.blood
printf 'Package { name: "bank_probe", deps: [Dep { name: "%s", source: .Path { path: "../%s" }, caps: [] }] }\n' "$package" "$path" > app/package.blood
printf 'namespace bank_probe\npub fn imported(value: %s.%s) -> bool { true }\n' "$package" "$symbol" > app/main.blood
blood pkg lock --offline >/dev/null || exit 20
# Only standalone packages are supported. The actual source pin lives in the
# external fixture lock because Blood's workspace deps are absent from package.lock.
[[ "$(tr -d '[:space:]' < package.lock)" == 'Lock{deps:[]}' ]] || exit 22
blood check >/dev/null || { status=$?; [[ $status == 1 ]] && exit 21; exit 23; }
