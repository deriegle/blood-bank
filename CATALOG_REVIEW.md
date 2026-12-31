# Catalog review and operating guide

The [roadmap](CATALOG_OPTIMIZATION.md) describes the goals. This guide describes the implementation, measurements and limits as of December 29, 2026. The current working tree contains the full stack. The server loads a local snapshot at startup. Website traffic never issues GitHub requests.

## Review locally

Build with Blood 0.0.29 and run `./bank serve` from the repository root. The compiler stays pinned independently of the indexed upstream releases. The standalone server validates project suggestions without saving them.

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
blood lint --dead --entry bank.main --entry indexer.main --entry tools.main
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

1. Start with the [census guide](CENSUS.md). Use `./bank-index census-audit` to inspect unresolved workspace members. The current census has 703 unresolved entries. A partial scan cannot establish complete coverage. Legacy observations stay unpinned until refreshed.
2. Run `bash scripts/catalog-candidate.sh dry-run` offline. In a clean disposable checkout use `bash scripts/catalog-candidate.sh refresh` for network access. A successful refresh writes candidate data in that checkout. The 25-call budget covers the census only. Two Git tag lists and up to two tag lookups, two shallow Git fetches and one official release API lookup are separate. A cooldown skips tag work. The job checks the latest stable official tag and rotates one reviewed community repository per six-hour window. Use the [tag importer](DEVELOPMENT.md#incremental-tagged-releases) to backfill missed releases. Package sources stay outside the request path.
3. A live trial used all 25 calls, read 1.66 MB and completed four repository surveys in 57 seconds. The trial was separate from the reviewed snapshot. At that rate four runs per day would need about 77 days to revisit 1,233 repositories. Workspaces vary substantially. Track completed repositories, cache hits, pending work and retries before raising the cap. Large repositories resume across runs. The original unbounded backfill is manual.
4. On main, run **Refresh package observations** with the refresh box checked. Leave `BANK_SCHEDULE_REFRESH` unset for manual runs. Setting this repository variable to `true` opts into four attempts per day. The trusted job persists parsed checkpoints, checks the base digest before resuming, handles rate-limit cooldowns and verifies the candidate. With publishing off, changed data is discarded. The next run can reuse immutable observations.
5. **Optional data PRs** require a private repository, the `BANK_CATALOG_PR=true` repository variable and GitHub Actions permission to create pull requests. Only the publisher gets write permissions. A one-day private artifact transfers the two JSON files. The job refuses stale main, unexpected files outside its fixed copy list and duplicate pending updates. It never merges. GitHub may require a maintainer to [approve CI for a token-created PR](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow). Require passing checks and human review before merging. No additional Cloudflare token is needed.
6. An unchanged run produces no proposal. Blood validates the staged files before replacing either snapshot. If the process stops during publication, rerun the dry run to restore both files from `data/.publication-pending.json`. Recovery refuses to overwrite unrelated edits. The lock serializes local publishers. The two renames are individually atomic and a reader can see a mixed pair while publication is in progress. Automatic proposals stop on lost tag pins, new unresolved paths or more than 5% fewer visible packages. Inspect identity, removals and any official change manually. Caches are disposable. If a sweep gets stuck, inspect upstream, keep the reviewed snapshot and restart the cursor after resolving the cause.
7. Main deploys through existing Cloudflare CI after checks. The deployment verifies the served snapshot ID. On a mismatch, check rollout status, revert the offending data change through review, then verify the previous ID and package URLs. The offline fixture tests exercise restoration. No live rollback was performed.

Keep raw crawls, tokens and compiler logs private. Before opening the repository, review Git history for bulk data as well as credentials. The website omits a bulk endpoint, but the checked-in snapshots are visible to anyone who can read this repository.
