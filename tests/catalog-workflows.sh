#!/usr/bin/env bash
# Exercise both scheduled paths without network access or GitHub credentials.
set -euo pipefail
root=$PWD
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export RUNNER_TEMP="$work" GITHUB_OUTPUT="$work/outputs" GITHUB_STEP_SUMMARY="$work/summary"
export GITHUB_REPOSITORY=owner/repo GITHUB_RUN_ID=123 GITHUB_RUN_ATTEMPT=1 GITHUB_SERVER_URL=https://github.com
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
export PATH="$work/bin:$PATH"
mkdir "$work/bin" "$work/candidate"
cat > "$work/bin/gh" <<'STUB'
#!/usr/bin/env bash
set -eu
case "$1 $2" in
  'pr list') cat "$RUNNER_TEMP/prs" ;;
  'api repos/owner/repo/commits/main') echo "$BASE" ;;
  'auth setup-git') ;;
  'pr create') printf '%s\n' "$@" > "$RUNNER_TEMP/request" ;;
  *) exit 1 ;;
esac
STUB
chmod +x "$work/bin/gh"
git init -q --bare "$work/remote"
git init -q -b main "$work/repo"
cd "$work/repo"
git remote add origin "$work/remote"
mkdir scripts data
echo 'cat "$RUNNER_TEMP/feed"' > scripts/blood-releases.sh
echo '{"packages":[]}' > data/catalog.json
echo '{}' > data/census.json
git add data
git -c user.name=test -c user.email=test@example.org commit -qm base
BASE=$(git rev-parse HEAD)
export BASE GITHUB_SHA="$BASE"

plan() {
  : > "$GITHUB_OUTPUT"
  bash "$root/scripts/catalog-plan.sh" "$1"
}
: > "$work/feed"
plan blood
[[ ! -s "$GITHUB_OUTPUT" ]] || exit 1
printf '%s\n' v0.0.30 v0.0.31 > "$work/feed"
cat > "$work/prs" <<'JSON'
[{"isCrossRepository":false,"headRefName":"catalog/automatic-refresh-1","url":"local"},
 {"isCrossRepository":true,"headRefName":"catalog/automatic-blood-2","url":"fork"}]
JSON
plan blood
grep -qx 'proceed=true' "$GITHUB_OUTPUT"
grep -qx 'release=v0.0.30' "$GITHUB_OUTPUT"
plan refresh
[[ ! -s "$GITHUB_OUTPUT" ]] || exit 1
echo '[]' > "$work/prs"
plan refresh
grep -qx 'proceed=true' "$GITHUB_OUTPUT"

publish() { bash "$root/scripts/catalog-pr.sh"; }
export MODE=blood RELEASE=v0.0.30
echo '{"packages":[{"official":true,"versions":[{"tag":"v0.0.30"}]}]}' > "$work/candidate/catalog.json"
echo '{"changed":true}' > "$work/candidate/census.json"
if publish >/dev/null 2>&1; then exit 1; fi
git show HEAD:data/census.json > "$work/candidate/census.json"
if GITHUB_SHA=stale bash "$root/scripts/catalog-pr.sh" >/dev/null 2>&1; then exit 1; fi
if RELEASE=v0.0.31 bash "$root/scripts/catalog-pr.sh" >/dev/null 2>&1; then exit 1; fi
[[ ! -e "$work/request" ]] || exit 1
publish
grep -qx 'Index Blood releases starting with v0.0.30' "$work/request"
[[ $(git diff --name-only "$BASE" origin/catalog/automatic-blood-123-1) == data/catalog.json ]] || exit 1
git switch -q main
export MODE=refresh RELEASE=''
echo 42 > "$work/candidate/pending-count"
echo '{"changed":true}' > "$work/candidate/census.json"
publish
grep -q '42 projects await editorial review' "$work/request"
grep -qx 'Refresh package observations' "$work/request"
[[ $(git diff --name-only "$BASE" origin/catalog/automatic-refresh-123-1) == $'data/catalog.json\ndata/census.json' ]] || exit 1
echo 'Verified independent refresh plans, publication guards and data-only PRs.'
