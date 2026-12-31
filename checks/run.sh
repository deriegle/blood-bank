#!/usr/bin/env bash
# From repo root. Only the reviewed static fixture set is eligible.
set -euo pipefail
cache=.wrangler/checks
image=bb-local-check
mkdir -p "$cache/results"
digest() { shasum -a 256 | cut -d ' ' -f1; }
verify() { [[ "$(digest < "$1")" == "$2" ]]; }
stage() {
  local path=$1 sum=$2 url=$3
  if [[ -f $path ]] && verify "$path" "$sum"; then return; fi
  curl --proto '=https' --proto-redir '=https' -fsSL --max-time 90 --max-filesize 160000000 -o "$path.part" "$url"
  verify "$path.part" "$sum" || { echo "Source digest mismatch" >&2; exit 1; }
  mv "$path.part" "$path"
}
isolate() {
  docker run --rm -i --pull never --platform linux/amd64 --network none --user 10001:10001 \
    --cap-drop ALL --security-opt no-new-privileges --read-only --memory 1536m --memory-swap 1536m \
    --cpus 1 --pids-limit 64 --tmpfs /tmp:rw,noexec,nodev,nosuid,size=512m,mode=1777 \
    --log-driver none "$image" timeout -k 2 "$@" >/dev/null 2>&1
}
if [[ $1 == prepare ]]; then
  stage "$cache/sdk.tgz" 0c5e90877eda2a174500dbe02f37b35b0c5e771a7e60919b3eb42cb517fd7e84 \
    https://github.com/anomalyco/blood/releases/download/v0.0.25/blood-0.0.25-linux-x86_64.tar.gz
  mkdir -p "$cache/sdk"
  cp "$cache/sdk.tgz" "$cache/sdk/"
  docker build --platform linux/amd64 -t "$image" -f checks/Dockerfile "$cache/sdk"
  exit
fi
if [[ $1 == isolation ]]; then
  isolate 15 bash -ec '
    [[ $(id -u) = 10001 && ! -w /sdk && ! -e /var/run/docker.sock ]]
    [[ $(ls /sys/class/net) = lo ]]
    grep -Eq "^CapEff:[[:space:]]+0+$" /proc/self/status
    grep -Eq "^NoNewPrivs:[[:space:]]+1$" /proc/self/status
    touch /tmp/ok
    blood --version
  ' </dev/null
  status=0
  isolate 1 sleep 10 </dev/null || status=$?
  [[ $status == 124 ]]
  exit
fi
id=${1:?package}
if [[ ${2:-} == plan ]]; then exec ./bank-tools plan "$id"; fi
fixture=$(./bank-tools probe "$id")
read -r name symbol archive sum repo sha directory <<< "$fixture"
code=22
if [[ $symbol != - ]]; then
  stage "$cache/$archive.tgz" "$sum" "https://codeload.github.com/$repo/tar.gz/$sha"
  if [[ ${2:-} == negative ]]; then symbol=IntentionallyMissingType; fi
  code=0
  isolate 100 bash -c "$(cat checks/probe.sh)" probe "$name" "$symbol" "$directory" < "$cache/$archive.tgz" || code=$?
  if [[ ${2:-} == negative ]]; then [[ $code == 21 ]]; exit; fi
fi
exec ./bank-tools result "$id" "$code"
