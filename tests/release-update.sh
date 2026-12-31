#!/usr/bin/env bash
# Exercise the actual update command and Git operations entirely offline.
set -euo pipefail
pilot=${1:?absolute path to the compiled pilot}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp"/{bin,repo/checks/daytona/results,repo/data}
cp checks/daytona/results/0.0.28.results.json "$tmp/repo/checks/daytona/results/"
jq '{packages:[.packages[] | select(.official) | .versions |= map(select(.tag=="v0.0.28")) | select(.versions|length>0)]}' data/catalog.json > "$tmp/repo/data/catalog.json"
export PATH="$tmp/bin:$PATH" GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null
export GIT_AUTHOR_NAME=fixture GIT_AUTHOR_EMAIL=fixture@example.org GIT_COMMITTER_NAME=fixture GIT_COMMITTER_EMAIL=fixture@example.org
cat > "$tmp/bin/gh" <<'STUB'
#!/usr/bin/env bash
set -eu
if [[ $1 == auth ]]; then exit 0; fi
[[ $1 == pr && $2 == create && $3 == --repo && $4 == deriegle/blood-bank && $5 == --base && $6 == main && $7 == --head && $8 == checks/releases-* ]]
echo created >> ../calls
STUB
cat > "$tmp/bin/curl" <<'STUB'
#!/usr/bin/env bash
set -eu
if [[ ${!#} == https://codeload.github.com/anomalyco/blood/tar.gz/1111111111111111111111111111111111111111 ]]; then
  while [[ $1 != -o ]]; do shift; done
  echo 'source fixture' > "$2"
  exit 0
fi
[[ ${!#} == https://api.github.com/repos/anomalyco/blood/releases\?per_page=25 ]]
while [[ $1 != -o ]]; do shift; done
jq -n --arg hash "6722f48ec0407017595c0539682077132385607710f1657e3766884a6483365b" \
  '[{draft:false,prerelease:false,tag_name:"v0.0.28",assets:[{name:"blood-0.0.28-linux-x86_64.tar.gz",digest:("sha256:"+$hash)}]}]' > "$2"
if [[ -e ../../../new-release ]]; then
  jq '. + [.[0] | .tag_name="v0.0.29" | .assets[0].name="blood-0.0.29-linux-x86_64.tar.gz"]' "$2" > "$2.tmp"
  mv "$2.tmp" "$2"
fi
STUB
cd "$tmp/repo"
mkdir scripts
cat > scripts/index-release.sh <<'STUB'
#!/usr/bin/env bash
set -eu
[[ $1 == anomalyco/blood && $2 == v0.0.29 ]]
jq '.packages[] |= (.versions += [(.versions[0] | .tag="v0.0.29" | .sha="1111111111111111111111111111111111111111")])' data/catalog.json > data/new
mv data/new data/catalog.json
STUB
chmod +x scripts/index-release.sh
printf '#!/bin/sh\ntest "$1" = verify && test -s data/official-checks.json\n' > bank
chmod +x bank ../bin/*
echo .wrangler/ > .gitignore
echo '[]' > checks/daytona/releases.json
git init -q -b main
git init -q --bare ../origin
git remote add origin ../origin
git add .
git commit -qm fixture
git push -q -u origin main
cd checks/daytona
"$pilot" update
if "$pilot" update --max-vms 13; then exit 1; fi
"$pilot" update --max-vms 0 --pr
test "$(cat ../../../calls)" = created
test "$(git diff --name-only main HEAD)" = data/official-checks.json
test "$(git rev-parse HEAD)" = "$(git rev-parse '@{u}')"
git switch -q main
git merge -q --ff-only -
git push -q origin main
"$pilot" update --max-vms 0 --pr
test "$(wc -l < ../../../calls)" -eq 1
mv results/0.0.28.results.json ../../../saved
if "$pilot" update --max-vms 0; then exit 1; else test "$?" = 3; fi
test ! -f ../../.wrangler/daytona/pending
git diff --exit-code -- ../../data/official-checks.json

mv ../../../saved results/0.0.28.results.json
touch ../../../new-release
"$pilot" update
git diff --exit-code
if "$pilot" update --max-vms 0 --pr; then exit 1; else test "$?" = 3; fi
jq -e 'length == 1 and .[0].compiler == "0.0.29" and (.[0].archive_sha256 | length) == 64' releases.json >/dev/null
git diff --exit-code -- ../../data/official-checks.json
if "$pilot" update --max-vms 0 --resume-pr; then exit 1; else test "$?" = 3; fi
test "$(wc -l < ../../../calls)" -eq 1
