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
[[ $1 =~ ^[a-z]+$ || $1 == gh-1511881673-23fe1c9bc122fc43 ]]
id=$1
symbol=$(awk -v id="$id" '$1 == id { print $2 }' checks/fixtures.tsv)
[[ $symbol == - || $symbol =~ ^[A-Za-z]+$ ]]
if [[ $id == gh-1511881673-23fe1c9bc122fc43 ]]; then
  repo=R3DIANCE/blood-eventemitter
  path=eventemitter
  sha=c27a099137a2a5d9fc6b245dfd5ef5e8ee96e170
  archive=emitter
  sum=7635ea3920dcfad1f67db9467dfd142edda29df691b598c80fe413a3f17fbf43
else
  repo=anomalyco/blood
  path=pkg/$id
  sha=427981f4d5a53da52eaa1f70b75170bd23c2de46
  archive=blood
  sum=dfb8e56d2ba0c6db691c971b5eaff9f90c2eaffb21c30b80cf037b14817ba0a6
fi
name=${path##*/}
jq -e --arg name "$name" --arg id "$id" --arg repo "$repo" --arg path "$path" --arg sha "$sha" \
  'any(.packages[]; .id==$id and .name==$name and .repo==$repo and .path==$path and any(.versions[]; .sha==$sha))' \
  data/catalog.json >/dev/null
harness=$(cat checks/{Dockerfile,probe.sh,run.sh} | digest)
lock=$(printf '%s\n' "$repo" "$sha" "$path" "$sum" "$name" "$symbol" 'Lock{deps:[]}' | digest)
if [[ ${2:-} == plan ]]; then
  previous=$(awk -v digest="$harness" '$1==digest {print $2}' checks/compatible-harness.tsv)
  jq -en --arg previous "$previous" --arg id "$id" --arg sha "$sha" --arg harness "$harness" --arg lock "$lock" \
    --arg symbol "$symbol" --slurpfile checks data/checks.json \
    '$symbol != "-" and all($checks[0][]; .id!=$id or .sha!=$sha or .compiler!="0.0.25" or
      .platform!="linux-x86_64" or (.harness!=$harness and ($previous=="" or .harness!=$previous)) or .lock_sha256!=$lock or
      (.status!="passed" and .status!="compiler_failed"))' >/dev/null && echo "$id"
  exit 0
fi
status=unchecked
if [[ $symbol != - ]]; then
  stage "$cache/$archive.tgz" "$sum" "https://codeload.github.com/$repo/tar.gz/$sha"
  directory=${repo##*/}-$sha/$path
  if [[ ${2:-} == negative ]]; then symbol=IntentionallyMissingType; fi
  code=0
  isolate 100 bash -c "$(cat checks/probe.sh)" probe "$name" "$symbol" "$directory" < "$cache/$archive.tgz" || code=$?
  case $code in
    0) status=passed ;;
    20) status=resolution_failed ;;
    21) status=compiler_failed ;;
    22) status=unchecked ;;
    124) status=timeout ;;
    *) status=infrastructure_error ;;
  esac
  if [[ ${2:-} == negative ]]; then [[ $status == compiler_failed ]]; exit; fi
fi
jq -n --arg id "$id" --arg sha "$sha" --arg status "$status" --arg checked_at "$(date -u +%FT%TZ)" \
  --arg harness "$harness" --arg lock_sha256 "$lock" \
  '{$id,$sha,$status,$checked_at,platform:"linux-x86_64",compiler:"0.0.25",$lock_sha256,$harness}' \
  > "$cache/results/$id.json"
echo "$id $status"
[[ $status != infrastructure_error ]]
