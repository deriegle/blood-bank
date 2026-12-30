# Sourced by run.sh. No bearer credentials in URLs, argv, environment or logs.
api=https://api.daytona.com/sandboxes
request() {
  local auth=$1 method=$2 url=$3 code
  shift 3
  code=$(printf 'Authorization: Bearer %s\n' "$auth" | curl -q --silent --show-error \
    --proto '=https' --connect-timeout 8 --max-time 115 --max-filesize 65536 \
    -H @- -X "$method" -o "$tmp/response" -w '%{http_code}' "$@" "$url") || return 1
  case $code in
    200|201|202|204) ;;
    *) echo "Daytona $method failed (HTTP $code)" >&2
       jq -r '.code // empty | select(test("^[A-Z_]{1,60}$"))' "$tmp/response" >&2 2>/dev/null || true
       jq -r '.message // "" | scan("cpu_arch|cpu_type|cores_max|disk_mib|memory_mib|network_policy|allow_domains|allow_cidrs|timeout_seconds|lifecycle_policy|memory_max_mib|disk_max_mib|user|region_id|idempotency_key|block_all|persistent|permission|quota")' "$tmp/response" 2>/dev/null || true
       return 1 ;;
  esac
}

process() {
  # Only the fixed namespace launcher starts privileged. It drops privileges
  # before the shell, tools, archive extraction or compiler can run.
  local command=$1 seconds=$2
  jq -n --arg cmd "$command" --argjson seconds "$seconds" \
    '{kind:"exec",argv:["/usr/bin/unshare","--net","--","/usr/bin/setpriv",
       "--reuid=65534","--regid=65534","--clear-groups","--bounding-set=-all",
       "--no-new-privs","/usr/bin/env","-i","PATH=/usr/bin:/bin",
       "/bin/bash","-ec",$cmd],cwd:"/tmp",user:"root",
      keepLogs:"none",timeoutMs:($seconds*1000)}' > "$tmp/request"
  request "$access" POST "$toolbox/processes?waitMs=$((seconds*1000+2000))" \
    -H 'Content-Type: application/json' --data-binary "@$tmp/request"
  local pid
  if jq -e '.state!="terminal"' "$tmp/response" >/dev/null; then
    pid=$(jq -er '.id | select(test("^[a-zA-Z0-9_-]+$"))' "$tmp/response")
    request "$access" GET "$toolbox/processes/$pid/wait?timeoutMs=$((seconds*1000))"
    jq -e ' .reason=="exited" and .exitCode==0' "$tmp/response" >/dev/null
    return
  fi
  jq -e '.state=="terminal" and .reason=="exited" and .exitCode==0' "$tmp/response" >/dev/null
}

upload() {
  local piece
  split -b 16777216 "$2" "$tmp/part-"
  for piece in "$tmp"/part-*; do
    request "$access" POST "$toolbox/files/upload?path=/tmp/$1.${piece##*/}" -F "file=@$piece"
    rm "$piece"
  done
  process "cat $1.part-* > $1" 15
}

delete_sandbox() {
  request "$secret" DELETE "$api/$sandbox" || return 1
  request "$secret" GET "$api/$sandbox?wait_exact=deleted&timeout_ms=20000" || return 1
  jq -e '.status=="deleted"' "$tmp/response" >/dev/null
}

remote_check() {
  local toolbox access attempt
  echo 'Creating one ephemeral sandbox'
  request "$secret" POST "$api" -H 'Content-Type: application/json' --data-binary "@$dir/create.json"
  sandbox=$(jq -er '.id|select(test("^[A-Za-z0-9_-]+$"))' "$tmp/response")
  printf '%s\n' "$sandbox" > "$pending"
  access=$(jq -er '.access_token|select(test("^[A-Za-z0-9_.=-]+$"))' "$tmp/response")
  echo 'Checking VM limits and lifecycle'
  request "$secret" GET "$api/$sandbox?wait=running&timeout_ms=60000"
  jq -e '.status=="running" and .persistent==false and .cpu==1 and .cores_max==1 and
    .memory_mib==2048 and .memory_max_mib==2048 and .kvm!=true and
    (.port_map|length==0) and .lifecycle_policy.on_timeout=="delete" and
    (.lifecycle_policy.timeout_seconds|.>0 and .<=300)' "$tmp/response" >/dev/null
  echo "Validating toolbox address"
  toolbox=$(jq -er '.toolbox_proxy_url|select(test("^https://proxy[.][a-z0-9.-]+[.]daytona[.]app/toolbox$"))' "$tmp/response")
  toolbox="${toolbox%/}/$sandbox"
  echo 'Verifying applied network policy and guest isolation'
  for attempt in 1 2 3 4 5; do
    request "$secret" GET "$api/$sandbox/network-policy"
    if jq -e -f "$dir/policy.jq" "$tmp/response" >/dev/null; then break; fi
    [[ $attempt != 5 ]] || return 1
    sleep 1
  done
  process "$(cat "$dir/isolation.sh")" 20
  echo 'Uploading pinned SDK'
  upload sdk.tgz "$sdk"
  process "echo '$sdk_hash  sdk.tgz' | sha256sum -c - && mkdir sdk && tar -xzf sdk.tgz -C sdk" 40
  echo 'Uploading official source and running offline controls'
  upload blood.tgz "$source_file"
  local script
  script=$(jq -Rs '@sh' -r < "$dir/probe.sh")
  process "$(cat "$dir/isolation.sh")
echo '$source_hash  blood.tgz' | sha256sum -c - && exec env -i PATH=/tmp/sdk:/usr/bin:/bin timeout -k 2 100 bash -c $script < blood.tgz" 105
}
