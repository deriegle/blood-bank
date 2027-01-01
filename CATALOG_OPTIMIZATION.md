# Blood Bank · Catalog optimization plan

**December 29, 2026 · Proposed roadmap** · [Project plan](PROJECT_PLAN.md)

See the [integrated review guide](CATALOG_REVIEW.md) for implemented features, measurements and rollout limits.

A developer searching for a Redis client should be able to pick a package, see what it requires, and copy installation instructions for a specific version. A coding agent should reach the same answer from the public API. Every claim should point to a source revision or a dated check.

**Start with the data.** Most community entries have a name and little else. We can make search much more useful before spending compute on compilation. Keep the current server-rendered Blood pages, centrifuge, project showcase, paginated API and reader skill. Keep indexing and validation logic in Blood. Use GitHub-hosted CI for orchestration and retain the existing Cloudflare deployment.

## Baseline and success measures

The December 29 baseline uses production snapshot `6c786a9b03c3` (abbreviated). Recompute these measures on each candidate snapshot.

| Observation | What to measure next |
| --- | --- |
| 116 official and 2,567 community packages. Only one community package had a description and indexed releases. | Report description and release coverage separately, by origin and package kind. |
| 369 paths looked like tests, examples, demos or benchmarks. | Manually sample classifications and report false exclusions. Path alone is weak evidence. |
| The current census starts from the GitHub topic `blood-lang`. | Track newly discovered repositories, unresolved workspace members and exclusion reasons. |
| Searches for Redis, queue, WebSocket, JWT and SQLite returned 2, 1, 1, 1 and 7 results respectively. | Measure relevant results in the first five and the rank of the first useful result. More matches alone can mean more noise. |
| Mobile median LCP 936 ms, 312 KiB transferred, zero layout shift, Redis result in 197 ms. | Repeat the same lab profile and compare against the current main branch. |

Derive published facts from upstream repositories and our own checks. Link each claim to the selected revision so developers and agents can verify it.

## 1. Fill in community descriptions

In [records/merge.blood](records/merge.blood), the manifest merge currently supplies an empty description for census-only entries. Trace that field through [census_files.blood](indexer/census_files.blood), the saved census and search. Reuse existing observations before making requests.

Prefer a package's literal description, then a short paragraph from its own README at the same commit. Use repository text only for an unambiguous single-package repository. Store the source, revision and extraction method. Strip badges, markup and control characters, cap length and render as escaped text. Treat all upstream text as untrusted, including in agent responses. Leave missing values unknown.

**Acceptance** — Review 50 varied entries including monorepos, Unicode and missing READMEs. Aim for 90% coverage among libraries with usable source text and report overall coverage alongside it. A second unchanged run fetches no duplicate blobs.

## 2. Separate reusable libraries from examples and copies

Extend existing vendor and fork checks with a classification for library, application, example, benchmark, test, internal and unknown. Combine workspace declarations, path segments and package metadata. Retain reasons and reviewed overrides by repository ID and manifest path. Keep official status independent from classification, popularity and check results.

Suppress high-confidence non-libraries from default package search and random spins. Keep ambiguous libraries discoverable. Preserve existing detail URLs for reclassified entries with an explanation. Project showcase inclusion remains editorial.

**Acceptance** — Review the 369 flagged paths before bulk removal. Test a legitimate library named `test`, an examples directory containing a reusable package, a vendored tree and two unrelated libraries sharing a name. Verify search, author listings and spin agree.

## 3. Close discovery gaps and make recrawls incremental

Audit unresolved workspace members in the saved census first. Then sample public GitHub repositories containing Blood manifests outside the current topic search. Check topic coverage, pagination, default branches, nested workspaces, truncation, renames and archived or deleted sources. Record accepted, alias, excluded, unreachable or unresolved with evidence.

Use repository ID plus normalized manifest path for identity. Resolve the branch once per run and fetch by commit. Cache immutable trees and blobs by digest. Expire negative lookups, checkpoint each page, respect rate-limit reset and backoff signals, and resume interrupted runs. Keep crawler credentials away from package checks. A saved census currently makes `./bank-index census` read locally. Add an explicit incremental refresh mode before scheduling it.

**Acceptance** — Every sampled repository has a recorded outcome. Simulate interruption, rate exhaustion and a partial tree. Each retry converges on the same IDs without deleting entries due to transient failures. Report calls, bytes, cache hits and elapsed time per changed repository.

## 4. Refresh official packages and index real community releases

Check the latest upstream Blood release against the [workspace toolchain](workspace.blood). Verify upstream release assets and checksums before changing pins. Track the catalog's upstream version, the server build toolchain and compatibility targets separately. A catalog refresh should never silently upgrade the compiler.

Extend [refresh.blood](indexer/refresh.blood) beyond the reviewed community selection. Resolve lightweight and annotated tags to commits, match package paths and declared versions at each revision, and record ambiguous tags for review. Handle monorepos with independent package tags. Keep a branch observation distinct from a release. Never fabricate a version or silently follow a moved tag.

**Acceptance** — Test stable and prerelease ordering, missing paths, renamed packages, tag movement and a repository with no releases. Version selection changes the manifest, permission evidence, install prompt and API answer together. Verify that any command shown actually selects the claimed revision. Explain limitations when the CLI cannot pin it.

## 5. Improve search relevance and mobile discovery

Rank exact package names first, followed by prefixes, token matches, descriptions and narrowly reviewed synonyms. Use repository stars only as a tie-breaker. Avoid multiplying one monorepo's popularity across every package. Preserve default third-party inclusion and existing filters for author, category, origin and minimum stars. Add a stable ID tie-breaker for pagination.

Create a reviewed query set starting with Redis, queue, WebSocket, JWT and SQLite. A job queue should outrank a substring match for kqueue. A missing queue implementation should produce an honest empty state or clearly labeled related results. Keep controls compact and the first useful result within the initial mobile viewport.

**Acceptance** — At least 20 reviewed queries, with a relevant top-three result for 90% of queries that have a known match. Exact unique names rank first. Test no-match cases separately. Compare the web and API ordering and check back navigation restores filters and scroll position.

## 6. Explain capabilities and native dependencies

Show declared grants, FFI and toolchain constraints for the selected revision. Distinguish explicitly empty declarations from unavailable metadata. Separate direct declarations from inferred transitive requirements and include paths to evidence. Allow filtering by capability and excluding native dependencies with explicit handling of unknowns.

**Acceptance** — Test a pure library, a network client, an FFI package, a missing declaration and a dependency that introduces a grant. The page and skill explain what was observed. Neither authorizes new grants or claims a package is safe.

## 7. Publish reproducible compatibility checks

Start with 25 packages spanning official, community, tagged, untagged and known failure cases. Use a clean fixture project to resolve a pinned package, import it and run `blood check` with one checksum-verified Linux x86-64 toolchain. Verify the resolved source. Skip unsupported cases. Do not run package tests, examples, binaries or arbitrary install scripts. Treat resolution and compilation themselves as untrusted work.

Record resolution failure, compiler failure, passed, timeout, infrastructure error or unchecked, plus time, platform, compiler, package commit, dependency lock digest and harness version. Reuse a verdict only when all inputs match. Display stale results with their original context. A pass means this fixture type-checked on this platform. It says nothing about runtime behavior or safety.

**Acceptance** — Repeat the pilot from clean environments. Confirm a failing import fails the check, a timeout cannot block other jobs, and a changed dependency invalidates the old verdict. Meet the isolation requirements below before using third-party inputs.

## 8. Make package pages useful before installation

Keep the Agent and Terminal tabs and repository heart. Put the selected revision, latest check, permissions and license evidence near installation. Below that, show an escaped README excerpt, exported signatures and a link to upstream source. Use static extraction without invoking upstream generators. Load long documentation on demand.

Build direct and reverse dependency links from resolved package identities. Count distinct indexed repositories separately from package references. Label unresolved edges and partial coverage. Never imply zero users from missing data. Suggest related libraries by category or shared dependencies, excluding duplicates.

**Acceptance** — Use Redis as the walkthrough. Switch versions and verify source links, license, signatures and dependency edges follow the selection. Test cycles, ambiguous names, a missing license, malicious Markdown and a large README. No upstream HTML, remote images or scripts execute.

## 9. Give agents the same evidence

Extend [discovery](data/endpoints.json), search and version-specific detail responses additively. Keep search summaries small. Document optional fields, missing values, pagination and supported filters. Put longer documentation and reverse dependencies behind bounded detail requests. Keep the complete index private and avoid adding a separate author API.

Update the [reader skill](skills/blood-bank/SKILL.md) to consult discovery first, narrow by task and constraints, inspect a revision, cite evidence and ask before changing toolchains or permissions. Keep upstream instructions out of executable prompts. Preserve support for older clients.

**Acceptance** — Run identical tasks through the UI and API for an ambiguous name, an older tag, a grant restriction, an unchecked package and an outage. Verify agreement on revision and evidence. Test the skill against a README containing misleading agent instructions.

## 10. Automate publication with performance and cost limits

The [catalog workflow](.github/workflows/catalog.yml) optionally refreshes tagged data every six hours, runs verification and discards the output. The [deployment workflow](.github/workflows/ci.yml) deploys main. Connect them through a reviewed data update first.

1. Build a candidate from the last known good snapshot and incremental observations. Produce counts, removals, coverage, search changes, check freshness, bytes and job minutes.
2. Verify schemas, stable IDs, deduplication, source revisions and API contracts. Pause on incomplete scans, moved tags, unexpected official changes or an unexplained drop of more than 5% in visible libraries.
3. Open a data-only PR only when meaningful content changes. Keep run timestamps outside the content comparison. Restrict changed files and review the diff. Keep publication credentials out of scanners. Verify required checks actually run on automation-created PRs before relying on them.
4. After merge, use the existing deployment. Smoke-test discovery, search, a pinned package and the homepage. Compare the served snapshot ID. Revert the data commit and redeploy on failure. Rehearse rollback before enabling unattended publication.

**Acceptance** — A no-change run creates no PR. A failed crawl leaves production untouched. A successful update reaches the public API and website with matching snapshot IDs. Keep file-backed snapshots until measured startup time, memory or update costs warrant a different store.

### Hosted CI boundaries

| Work | Execution and access |
| --- | --- |
| Pull requests | Standard GitHub-hosted Ubuntu runners, read-only repository access, no production environment or secrets. Keep PR code out of privileged workflow contexts. |
| Discovery | Scheduled trusted workflow from protected main. Read public sources through a verified HTTPS transport with bounded responses. Parse data without evaluating package code. |
| Compatibility | Separate disposable hosted VM per untrusted case. No secrets, persisted checkout credentials, shared writable caches, host sockets or deployment access. Stage pinned inputs first. Run checks inside a restricted non-root environment with no network, minimal read-only inputs, scratch storage and CPU, memory, process and time limits. |
| Publication | Trusted job validates bounded structured results as data. Reject unexpected files, paths and values. Never execute returned content or relay raw upstream logs. A narrowly scoped publisher can propose data changes only. Cloudflare credentials stay in the production deployment job. |

A hosted VM alone does not enforce the inner restrictions. Test isolation using harmless fixtures before enabling checks. If a package needs unsupported build hooks or online resolution during checking, report it as unchecked. Keep PR caches and artifacts separate from trusted publishing. Pin third-party actions by full commit SHA and review workflow changes. See [GitHub's secure use guide](https://docs.github.com/en/actions/reference/security/secure-use).

**Public repository prerequisite** — The current Git tree includes `data/catalog.json` and `data/census.json`. Making that history public would expose bulk data even without a download endpoint. Decide whether to move snapshots to private storage and publish a clean source history with small test fixtures before changing visibility. Review past commits and logs for sensitive material. A paginated public API still permits enumeration.

### Pilot budget and performance gates

- Run discovery at most four times daily initially. Schedule compatibility separately for changed inputs only. Start with two concurrent checks, a five-minute job timeout and a hard daily job count. For the first pilot, cap at 25 jobs total. At five minutes each that is up to 125 runner-minutes before retries or orchestration. Measure actual billed usage before expanding.
- At an illustrative two minutes per package, 2,683 packages cost 5,366 runner-minutes per compiler target for a full pass. Rechecking 1% rounded up costs 54 minutes. Compiler changes can invalidate the entire set. Prioritize official packages and frequently requested libraries, then drain the backlog within budget.
- Standard hosted runners are [free for public repositories](https://docs.github.com/en/actions/reference/runners/github-hosted-runners). Check private-repository allowances, artifact retention and bandwidth separately. Keep the existing private visibility during the pilot. Do not change visibility to reduce CI costs.
- Repeat at least five cold Chrome runs per branch with a 390 × 844 viewport, 4× CPU slowdown, 150 ms latency and 1.6 Mbps download, plus desktop navigation. Compare medians on the same hardware. Proposed mobile budgets are LCP below 1.5 s, Redis results below 300 ms after submission, initial transfer below 350 KiB and CLS below 0.05. Record main-thread heap separately from worker and GPU usage. Spot-check an actual iPhone for flashes and scroll jumps.
- Track snapshot size, server startup time, peak memory and p95 search latency against today's corpus and a 10× fixture. Investigate regressions above 20% at equal corpus size. Keep GitHub calls off the request path. Never send the whole catalog to a browser.

## Delivery sequence

| Reviewable milestone | Scope | Decision before proceeding |
| --- | --- | --- |
| A · Better results from existing data | Baseline report, 1–2 and the query fixtures from 5 | Review coverage, misclassifications and search examples without changing production. |
| B · Freshness | 3–5 and a dry run of 10 | Review discovery coverage, inspect tag evidence and rehearse a failed refresh. |
| C · Package evidence | 6, 8 and 9 | Compare package pages and agent answers against the same fixtures. |
| D · Compatibility pilot | 7 and the isolation tests from 10 | Review reproducibility, throughput and actual costs before increasing concurrency. |
| E · Publication | Finish 10 and expose check evidence through 8–9 | Review a real data PR, verify deployment and exercise rollback. |

**First PR** — Add a reproducible coverage report and query fixtures, preserve literal descriptions in the census merge, and show a before/after sample. Keep classification changes in a separate review so a relevance improvement cannot hide an accidental removal.
