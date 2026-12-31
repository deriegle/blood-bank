#!/bin/bash
set -euo pipefail
trap 'exit $((30 + LINENO))' ERR
[[ $(id -u) != 0 && $(uname -m) == x86_64 && ! -e /var/run/docker.sock ]]
grep -Eq '^CapEff:[[:space:]]+0+$' /proc/self/status
grep -Eq '^NoNewPrivs:[[:space:]]+1$' /proc/self/status
[[ $(awk -F: 'NR>2 {gsub(/ /,"",$1);print $1}' /proc/net/dev) == lo ]]
for tool in timeout getent sha256sum tar gzip setpriv; do command -v "$tool" >/dev/null; done
# A resolution, TCP connection or unexpected tool failure blocks all uploads.
rc=0
timeout 6 getent ahosts github.com >/dev/null || rc=$?
[[ $rc == 2 || $rc == 124 ]]
rc=0
timeout 4 bash -c 'exec 3<>/dev/tcp/1.1.1.1/443' 2>/dev/null || rc=$?
[[ $rc == 1 || $rc == 124 ]]
rc=0
timeout 1 sleep 10 || rc=$?
[[ $rc == 124 ]]
