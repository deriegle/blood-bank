# Incremental package indexing

Use a clean worktree containing the reviewed `data/census.json`. Run a single writer at a time. The server never calls GitHub during a search.

```sh
blood build bank.main -o bank
blood build indexer.main -o bank-index
./bank census-coverage
./bank-index census-audit
./bank-index census-recent 15
./bank-index census-incremental 10
./bank verify
./bank census-coverage
git diff --stat -- data/census.json
```

- **Coverage** counts official and community descriptions and tagged releases separately, after the catalog merge. A declared manifest version alone does not establish a release.
- **Audit** lists unresolved workspace members by repository ID. Optionally pass a local JSON file produced by the separate discovery command, e.g. `./bank-index census-audit leads.json`. The report distinguishes aliases, unobserved paths, repositories outside the census, excluded candidates, unavailable files and successful observations. Review leads against GitHub before including them. An observed manifest may still be filtered from the website.
- **Recent** starts from the first 100 repositories sorted by recent activity on every invocation. It shares the survey cache and cooldown with the full sweep and leaves its cursor alone. The sweep skips older push timestamps when resuming a saved page. Both modes keep the last complete survey until the replacement is ready.
- **Incremental** uses anonymous public GET requests with an explicit budget of 1–50 (default 25), including search, commit resolution, file reads and optional workspace tree lookups. It reports successful body bytes, calls, cache hits, changed and unchanged repository counts, elapsed milliseconds and the earliest retry time in Unix seconds. A successful command may have updated zero repositories. Re-run to continue. A nonzero retry time means wait for the cooldown before resuming.
- **Reparse** runs offline using `./bank-index census-reparse`. This upgrades legacy HEAD records only when cached raw observations match their original file timestamp and identity. Optional public repository search pages in `data/census-cache/metadata/*.json` supply repository descriptions by stable ID. Keep these raw legacy files local. A clean checkout already includes the extracted data.

## Scope and trust

Each incremental sweep partitions repository search by creation date, new ranges first. Search pages are paced ten seconds apart. Page order may drift with star counts, so repeated sweeps reconcile by repository ID. Missing search hits never delete observations. Repositories pushed since the previous pinned survey get a new commit lookup. Changes limited to stars, name or repository description reuse the pinned survey. A zero result for a missing manifest is distinct from a failed request. A 403 or 429 saves a cooldown with the retry and reset headers. An invalid tree, oversized response or other network failure aborts the command. Retain the published snapshot and inspect the failed job before proposing changes.

The incremental path handles safe literal members and one-level trailing globs such as `pkg/*`. It records unresolved patterns and excess members beyond 100. It extracts literal direct dependencies with explicit `.Blood` sources separately from unresolved names. A package description wins over an excerpt from its own README at that commit. Repository text is an independent metadata fallback only for a root package without a workspace. A legacy HEAD record has no revision guarantee. Treat every summary as untrusted text.

To continue between trusted jobs, preserve the reviewed candidate data together with the ignored `data/census-cache/cursor.json`, `cooldown` and `pin-*.json` files. Only restore checkpoints from trusted runs of the same branch. Never publish the cache. Incremental checkpoints keep selected public metadata and parsed observations. They omit commit author information and raw file bodies. Mutable HEAD lookups expire after a day and cached 404s after six hours. Removing the incremental cache starts another sweep without removing the saved census.

Review the resulting data diff and coverage before merging. Roll back by restoring the prior reviewed census and restarting the application. An interrupted sweep does not establish complete GitHub coverage. For a one-off local replay, use a separate worktree with a copy of the data.
