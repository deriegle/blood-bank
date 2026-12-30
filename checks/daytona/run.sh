#!/bin/bash
set +x
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
dir=checks/daytona
state=.wrangler/daytona
action=${1:-plan}
backend=${2:-daytona}
case "$backend" in
  daytona) results=$dir/results ;;
  docker) results=$state/docker ;;
  *) exit 2 ;;
esac
case "$action" in
  plan) [[ $# -le 2 ]] ;;
  docker-check) [[ $# -eq 2 && $backend == docker ]] ;;
  live) [[ $# -eq 1 ]] ;;
  invalidate) [[ $# -ge 4 ]] ;;
  *) exit 2 ;;
esac
mkdir -p "$state" "$results"
lock=$state/lock
mkdir "$lock" 2>/dev/null || { echo 'Pilot locked. Inspect the existing run first.' >&2; exit 1; }
tmp=$(mktemp -d "$state/work.XXXXXX")
sandbox=''
pending=$state/pending
cleanup() {
  local rc=$?
  trap - EXIT INT TERM HUP
  if [[ -n $sandbox ]]; then
    if delete_sandbox; then echo 'Sandbox deletion confirmed'
    else echo "Check Daytona cleanup for $sandbox (5 minute expiry)" >&2; rc=1; fi
  fi
  rm -f "$tmp"/part-* "$tmp/request" "$tmp/response" "$tmp/download"
  rmdir "$tmp" "$lock"
  exit "$rc"
}
trap cleanup EXIT
trap 'exit 1' INT TERM HUP
if [[ $action == invalidate ]]; then
  shift 2
  package='' compiler='' version=''
  while [[ $# -gt 0 ]]; do
    [[ $# -ge 2 && -n $2 ]] || exit 2
    case "$1" in
      --package) package=$2 ;;
      --compiler) compiler=${2#v} ;;
      --version) version=v${2#v} ;;
      *) exit 2 ;;
    esac
    shift 2
  done
  [[ -n $package || -n $compiler || -n $version ]] || exit 2
  for file in "$results"/*.json; do
    [[ -f $file ]] || continue
    if jq -e --arg id "$package" --arg compiler "$compiler" --arg version "$version" \
      '($id=="" or .target.id==$id) and ($compiler=="" or .target.compiler==$compiler)
       and ($version=="" or .target.version==$version)' "$file" >/dev/null; then
      echo "Invalidating $file"
      mv "$file" "$state/$(basename "$file").invalidated"
    fi
  done
  exit 0
fi
cache=$state/cache
build_id=$(cat "$dir/package.blood" "$dir/cache.blood" | shasum -a 256 | cut -d' ' -f1)
if [[ ! -x $cache || ! -f $state/build-id || $(cat "$state/build-id") != "$build_id" ]]; then
  (cd "$dir" && blood build -o "../../$cache")
  echo "$build_id" > "$state/build-id"
fi
result=$("$cache" lookup "$backend" "$results")
echo "$backend csv v0.0.28 on Blood 0.0.28: cache $result"
if [[ $result == hit || $action == plan ]]; then exit 0; fi
if [[ $backend == daytona ]]; then
  [[ ! -e $pending ]] || { echo 'Live check disabled or a previous attempt needs review.' >&2; exit 1; }
  key=$HOME/.config/blood-bank/daytona.key
  [[ -f $key && ! -L $key && -O $key ]]
  case "$(uname -s)" in
    Darwin) mode=$(stat -f '%Lp' "$key") ;;
    Linux) mode=$(stat -c %a "$key") ;;
    *) exit 2 ;;
  esac
  [[ $mode == 600 ]] || { echo "Set key permissions to 600" >&2; exit 1; }
  secret=$(cat "$key")
  [[ $secret =~ ^[A-Za-z0-9_.=-]+$ ]]
fi
target=$("$cache" target)
sdk_hash=$(jq -er .sdk_sha256 <<<"$target")
source_hash=$(jq -er .archive_sha256 <<<"$target")
sha=$(jq -er .sha <<<"$target")
mkdir -p "$state/sdk"
sdk=$state/sdk/sdk.tgz
source_file=$state/source.tgz
stage() {
  if [[ ! -f $1 ]]; then
    curl -q -fsSL --proto '=https' --proto-redir '=https' --max-time 120 --max-filesize 160000000 -o "$tmp/download" "$3"
    [[ $(shasum -a 256 "$tmp/download" | cut -d' ' -f1) == "$2" ]]
    mv "$tmp/download" "$1"
  fi
  [[ $(shasum -a 256 "$1" | cut -d' ' -f1) == "$2" ]]
}
stage "$sdk" "$sdk_hash" https://github.com/anomalyco/blood/releases/download/v0.0.28/blood-0.0.28-linux-x86_64.tar.gz
stage "$source_file" "$source_hash" "https://codeload.github.com/anomalyco/blood/tar.gz/$sha"
if [[ $backend == daytona ]]; then
  source "$dir/remote.sh"
  # A crash, ambiguous response or failed control must never trigger another charge.
  (set -C; echo creating > "$pending")
  remote_check
else
  docker build --network none --platform linux/amd64 -t bb-check-csv28 -f "$dir/Dockerfile" "$state/sdk" >/dev/null
  docker run --rm -i --pull never --network none --platform linux/amd64 --user 10001:10001 \
    --cap-drop ALL --security-opt no-new-privileges --read-only --memory 1536m --memory-swap 1536m \
    --cpus 1 --pids-limit 64 --tmpfs /tmp:rw,noexec,nodev,nosuid,size=512m,mode=1777 \
    --log-driver none bb-check-csv28 timeout -k 2 100 bash -c "$(cat "$dir/probe.sh")" < "$source_file" >/dev/null 2>&1
fi
"$cache" save "$backend" "$results" "$(date -u +%FT%TZ)"
if [[ $backend == daytona ]]; then rm "$pending"; fi
echo "Passed both controls. Cached $backend result."
