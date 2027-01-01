#!/usr/bin/env bash
set -euo pipefail
[[ "$MODE" == blood || "$MODE" == refresh ]] || exit 1
[[ $(gh api "repos/$GITHUB_REPOSITORY/commits/main" --jq .sha) == "$GITHUB_SHA" ]] || exit 1
branch="catalog/automatic-$MODE-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT"
title='Refresh package observations'
body='Review repository identities, removals and search results.'
if [[ "$MODE" == blood ]]; then
  [[ "$RELEASE" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || exit 1
  title="Index Blood releases starting with $RELEASE"
  body="Review [Blood $RELEASE](https://github.com/anomalyco/blood/releases/tag/$RELEASE) and the imported package revisions. The compiler pin and compatibility evidence are unchanged. Follow up with the toolchain upgrade and Daytona checks."
fi
for name in catalog census; do
  file="$RUNNER_TEMP/candidate/$name.json"
  [[ -f "$file" && ! -L "$file" && $(wc -c < "$file") -lt 16777216 ]] || exit 1
  jq -es 'length==1 and (.[0]|type=="object")' "$file" >/dev/null
  install -m 644 "$file" "data/$name.json"
done
if [[ "$MODE" == blood ]]; then
  git diff --exit-code -- data/census.json
  jq -e --arg tag "$RELEASE" 'any(.packages[]; .official and any(.versions[]; .tag==$tag))' data/catalog.json >/dev/null
fi
git switch -c "$branch"
git add -- data/catalog.json data/census.json
git -c user.name='github-actions[bot]' -c user.email='41898282+github-actions[bot]@users.noreply.github.com' commit -m "$title"
gh auth setup-git
git push origin "HEAD:refs/heads/$branch"
gh pr create --base main --head "$branch" --title "$title" \
  --body "$body Require CI before merging. Source run $GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID"
