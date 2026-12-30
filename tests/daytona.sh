#!/bin/bash
# Offline only. Operate on disposable data with no real credentials or provider.
set -euo pipefail
dir=checks/daytona
(cd "$dir" && blood test && blood check && blood lint)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/checks/daytona/results" "$tmp/.wrangler/daytona" "$tmp/bin"
cp "$dir"/*.{blood,sh,json,jq} "$tmp/checks/daytona/"
"$tmp/checks/daytona/run.sh" plan
cd "$tmp"
# Even with a cache regression, no transport is available.
for tool in curl docker; do
  printf '#!/bin/bash\ntouch transport-attempted\nexit 1\n' > "bin/$tool"
  chmod +x "bin/$tool"
done
export PATH="$tmp/bin:$PATH" HOME="$tmp"
run=$dir/run.sh
cache=.wrangler/daytona/cache
results=$dir/results
"$run" plan | grep -q 'cache miss'
"$cache" save daytona "$results" 2026-12-30T00:00:00Z
"$run" live | grep -q 'cache hit'
"$run" plan docker | grep -q 'cache miss'
file=$(echo "$results"/*.json)
jq '.target.id="other"' "$file" > "$results/other.json"
jq '.target.compiler="0.0.25"' "$file" > "$results/older.json"
"$run" invalidate daytona --package csv --compiler 0.0.27
"$run" plan | grep -q 'cache hit'
"$run" invalidate daytona --package csv --version 0.0.28 --compiler v0.0.28
[[ ! -f $file && -f $results/other.json && -f $results/older.json ]]
"$run" plan | grep -q 'cache miss'
"$run" invalidate daytona --compiler 0.0.25
[[ ! -f $results/older.json && -f $results/other.json ]]
"$run" invalidate daytona --package other
[[ ! -f $results/other.json ]]
if "$run" invalidate daytona; then exit 1; fi
touch .wrangler/daytona/pending
if "$run" live 2>/dev/null; then exit 1; fi
mkdir .wrangler/daytona/lock
if "$run" plan 2>/dev/null; then exit 1; fi
rmdir .wrangler/daytona/lock
echo '{}' > "$file"
if "$run" live 2>/dev/null; then exit 1; fi
[[ ! -e transport-attempted ]]

jq -e '.cpu==1 and .cores_max==1 and .memory_max_mib==2048 and
  .persistent==false and .lifecycle_policy.timeout_seconds<=300 and
  .lifecycle_policy.on_timeout=="delete" and .network_policy.block_all==true' "$dir/create.json" >/dev/null
jq '{status:"applied",desired_revision:1,applied_revision:1,desired:.network_policy,applied:.network_policy}' "$dir/create.json" > closed
jq -ef "$dir/policy.jq" closed >/dev/null
for change in '.status="pending"' '.applied_revision=0' '.applied.block_all=false' \
  '.desired.allow_domains=["example.com"]' '.applied.allow_cidrs=["0.0.0.0/0"]' \
  '.applied.outbound_proxy={}' '.applied=null'; do
  if jq "$change" closed | jq -ef "$dir/policy.jq" >/dev/null; then exit 1; fi
done
echo 'Offline cache, invalidation, interruption and network policy checks passed.'

# Validate the exact launch request without using the API or running a compiler in a VM.
source "$dir/remote.sh"
toolbox=https://invalid.invalid
access=test
request() {
  jq -e '.argv[0:3]==["/usr/bin/unshare","--net","--"] and
    .argv[3]=="/usr/bin/setpriv" and .argv[4]=="--reuid=65534" and
    (.argv|index("--bounding-set=-all")!=null) and
    (.argv|index("--no-new-privs")!=null) and .keepLogs=="none"' "$tmp/request" >/dev/null
  echo '{"state":"terminal","reason":"exited","exitCode":0}' > "$tmp/response"
}
process "true" 15
echo 'Offline sandbox launcher checks passed.'
