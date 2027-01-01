# Catalog review and operating guide

The [roadmap](CATALOG_OPTIMIZATION.md) describes the goals. This guide describes the implementation, measurements and limits as of December 29, 2026. The current working tree contains the full stack. The server loads a local snapshot at startup. Website traffic never issues GitHub requests.

## Review locally

Build with the [pinned Blood toolchain](README.md#preview) and run `./bank serve` from the repository root. The compiler stays pinned independently of the indexed upstream releases. The standalone server validates project suggestions without saving them.

| Try | Expected behavior |
| --- | --- |
| [Search for Redis](http://127.0.0.1:4173/search?q=redis) | Exact name first. Filter by Net and exclude FFI. Go back to restore controls. |
| [Queue](http://127.0.0.1:4173/search?q=queue) | Check descriptions and publishers before picking a library. |
| [Examples](http://127.0.0.1:4173/search?kind=example) and [all kinds](http://127.0.0.1:4173/search?kind=all) | Hidden workspace entries still have working links and classification reasons. Spin and default search use the same eligible set. |
| [Redis v0.0.26](http://127.0.0.1:4173/package/redis?version=v0.0.26) | Check the compiler reminder, source, direct and dependency capabilities, README, declarations, usage and related packages. Switch to an older release. Evidence unavailable for that revision stays absent. |
| [CSV v0.0.25](http://127.0.0.1:4173/package/csv?version=v0.0.25) and [CSV v0.0.24](http://127.0.0.1:4173/package/csv?version=v0.0.24) | The 0.0.25 fixture passed. The other revision remains unchecked. |
| [Tagged community library](http://127.0.0.1:4173/package/gh-1508632847-8872893bfa0e2851) | Change versions and compare the exact Git SHA in the source and Terminal tab. |
| [Discovery](http://127.0.0.1:4173/api/discovery), [package JSON](http://127.0.0.1:4173/api/v1/packages/redis.json?version=v0.0.26) and [skill](http://127.0.0.1:4173/SKILL.md) | Compare the selected revision with the web page. The skill reads discovery before using optional fields. |

**Coverage.** There are 2,689 records across all kinds, 2,233 in default search and 943 indexed revisions. The default includes 538 classified libraries and 1,695 ambiguous entries. The remaining 456 are 300 examples, 73 applications, 51 benchmarks and 32 tests. The original 369 path candidates included one retained library. Of 122 official packages across the release history, 119 were present at v0.0.26. Of 2,567 community packages, 611 have descriptions and 23 have tagged releases. Repository descriptions are publisher statements. Coverage is incomplete, especially inside workspaces.

**Evidence.** The offline pilot ran twice with identical outcomes apart from timestamps. Nineteen fixtures passed, four could not resolve their dependencies offline and two were unsupported. Results identify the compiler, commit, fixture lock, harness and platform. A failed fixture alone cannot establish a broken library. The [pilot guide](checks/README.md) explains how to review a result. The hosted pilot is manual, with two concurrent jobs and 25 cases per invocation. Repeated invocations can use additional minutes.

## Scale and repeatability

Local measurements use the integrated build, synthetic copies of the repository census and warm loopback requests. They exclude internet latency, Cloudflare cold starts and concurrent production traffic.

| Measurement | Current | 10× census |
| --- | ---: | ---: |
| Default search records | 2,233 | 21,250 |
| Time to first discovery | 30 ms | 88 ms |
| Maximum sampled server RSS | 15.8 MiB | 105.3 MiB |
| Redis search p95 | 0.54 ms | 1.65 ms |
| Unfiltered search p95 | 0.62 ms | 4.50 ms |

Five cold Chrome trials with a local Brotli proxy, 390 × 844 viewport, 4× CPU slowdown, 150 ms latency and 1.6 Mbps download had a median homepage LCP of 660 ms and zero measured layout shift. Median search interaction took 187 ms. The rotor became interactive around 2.52 seconds. Resource timing in this test omits worker traffic. Mobile WebKit and Chromium navigation tests emulate an iPhone. A physical device and production edge still need verification.

Run these checks from the checkout. Browser checks expect the server to be running and Playwright browsers installed.

```sh
blood test
blood test --release --guard
blood check
blood lint --dead --entry bank.main --entry bank.cards.main --entry indexer.main --entry tools.main
blood build bank.main -o bank
blood build indexer.main -o bank-index
blood build tools.main -o bank-tools
./bank verify
./bank report
bash tests/compatibility.sh
bash tests/catalog-publication.sh
BANK_URL=http://127.0.0.1:4173 ./bank-tools smoke
npm run test:browser
node tests/mobile-navigation.mjs
node tests/search-scale.mjs
node tests/performance.mjs 4173 5
```

## Refresh and publication

1. [Watch Blood releases](.github/workflows/blood-releases.yml) runs at minutes 7 and 37 each hour. [Refresh community packages](.github/workflows/community-refresh.yml) runs at minute 17. Each has its own manual trigger on main. Run [Check Blood Bank](.github/workflows/catalog.yml) manually for validation without importing data. GitHub may delay scheduled jobs. Set `BANK_SCHEDULE_REFRESH=false` to pause both schedules or `BANK_CATALOG_PR=false` to run checks without creating data PRs.
2. For a read-only release check run `bash scripts/blood-releases.sh`. It compares the last 25 GitHub releases with official catalog history, skips drafts and prereleases, and lists up to three missing stable tags in numeric order. No overlap requires manual review. A scheduled check with no missing releases stops before installing the compiler. A release PR lists metadata only. Review [the upgrade](DEVELOPMENT.md) separately and run the [Daytona update](checks/daytona/README.md) to verify compatibility.
3. Build `bank`, `bank-tools` and `bank-index` in a disposable checkout. Use `bash scripts/catalog-candidate.sh dry-run` to validate the current snapshot offline, `bash scripts/catalog-candidate.sh blood` to import missing Blood releases, or `bash scripts/catalog-candidate.sh refresh` for the [community census](CENSUS.md). Successful imports write candidate data in that checkout. The hourly job reserves 15 requests for recent activity and 10 for the resumable sweep. Outside that budget, it also checks one of four community repositories on a six-hour rotation unless GitHub asks us to wait.
4. Only the [shared publisher](.github/workflows/catalog-pr.yml) has write permissions. GitHub Actions must be allowed to create pull requests. The public one-day artifact contains only the two public JSON snapshots. The publisher checks the main commit, file types, sizes and JSON before staging those paths. Blood updates must preserve the census. The workflow skips a second proposal of the same kind while one is open. A pending census PR does not block a Blood release.
5. Review and merge manually. GitHub may require a maintainer to [approve CI for a token-created PR](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow). No Cloudflare or Daytona credential is used. The workflow never approves or merges a PR.
6. An unchanged run produces no proposal. Blood validates the staged files before replacing either snapshot. If the process stops during publication, rerun the dry run to restore both files from `data/.publication-pending.json`. Recovery refuses to overwrite unrelated edits. The lock serializes local publishers. The two renames are individually atomic and a reader can see a mixed pair while publication is in progress. Automatic proposals stop on lost tag pins, new unresolved paths or more than 5% fewer visible packages. Inspect identity, removals and any official change manually. Caches are disposable. If a sweep gets stuck, inspect upstream, keep the reviewed snapshot and restart the cursor after resolving the cause.
7. Main deploys through existing Cloudflare CI after checks. The deployment verifies the served snapshot ID. On a mismatch, check rollout status, revert the offending data change through review, then verify the previous ID and package URLs. The offline fixture tests exercise restoration. No live rollback was performed.

Keep raw crawls, tokens and compiler logs private. The website omits a bulk endpoint, but the checked-in snapshots are visible to anyone who can read this repository.
