# Blood Bank project plan

**blood-bank.org · Draft · December 28, 2026**

Help a developer or coding agent answer “Which Blood package does this, which revision can I use, and what permissions does it need?” Every answer should link back to the manifest and commit that support it. Publishers keep using Git. Blood Bank builds a searchable public record of what it observed.

## Next steps

The [ten-part catalog optimization plan](CATALOG_OPTIMIZATION.md) supersedes the initial delivery order and hosting assumptions below. It covers package discovery, compatibility checks, publication and performance on the deployed site.

## Launch decision

Use one native Blood executable for repository scans, candidate discovery, catalog generation, validation, package lookups and validation-only project submissions and asset serving. The website and [reader skill](skills/blood-bank/SKILL.md) use that API. Only the browser interface and its tests use JavaScript. A thousand lookups generate zero additional GitHub calls.

### First local release

The [README](README.md) covers running, refreshing and testing this version. The combined catalog contains 116 official packages, one tagged community package and 2,666 additional third-party manifests. Tagged packages account for 801 revisions. Each refresh reuses identical manifest blobs across tags and validates the complete snapshot before replacement. The server loads the snapshot at startup. Keep the previous release available for rollback. Candidate discovery requires human review. Durable crawl state and automated publication remain future work.

**Launch blocker** — Blood 0.0.25 labels its TLS and cryptography pre-alpha and unaudited. Resolve outbound HTTPS readiness before production indexing or use of production credentials. Review inbound HTTPS termination, resource limits and process supervision separately.

## Budget and funding

Target zero incremental spend during local development. Public hosting costs remain open. The domain is already purchased. Confirm renewal cost and due date before setting a funding goal.

| Item | Plan | Monthly estimate |
| --- | --- | ---: |
| Indexing | Manual runs, with optional checks on a private CI runner | Depends on available minutes |
| Website and API | One supervised native Blood process with HTTPS at the host | TBD |
| Storage | Private snapshot files and previous release on the same host | Included if disk allows |
| Agent access | Same read-only endpoints | No additional service |
| Domain reserve | Annual renewal divided by 12 | TBD |

Measure CPU time, memory, bandwidth and request counts during staging. At four runs per day for 31 days and five minutes per run, allow 620 runner minutes. Check the account allowance before enabling the schedule. Keep the repository and snapshot private. Disable paid upgrades, cap jobs at 15 minutes and avoid public build artifacts. Defer a database or separate queue until measurements justify it.

**Who pays?** Start with a transparent annual goal covering renewal plus a small reserve. If eligible, enable [GitHub Sponsors](https://docs.github.com/en/sponsors/getting-started-with-github-sponsors/about-github-sponsors) and publish a simple income and expense ledger. Five personal sponsors at $2/month would generate $120/year before taxes. If a future service costs $5/month, that leaves $60/year for renewal and reserves before overages. Require recurring support or explicit owner funding before taking on recurring costs. Keep search, public metadata and agent access free. Label sponsor acknowledgments separately and never sell rankings, trust badges or default recommendations. Consider private team indexes only if maintenance is funded.

## Indexing design

1. **Seed and discover.** Start with `anomalyco/blood` and a reviewed list of public repositories. Accept submissions through a GitHub issue template. Add authenticated [code search](https://docs.github.com/en/rest/search/search) for `Package filename:package.blood` and `Workspace filename:workspace.blood`. Follow public GitHub references in manifests after validating owner and repo. Deduplicate by numeric repository ID. Record discovery source and search completeness. Default-branch search, incomplete responses and the 1,000-result ceiling preclude a completeness guarantee. Partition large searches by file size and retain manual submissions.
2. **Fetch incrementally.** Resolve the default branch to a commit SHA. Read metadata, recursive trees, [tags and releases](https://docs.github.com/en/rest/releases/releases) separately. Walk subtrees on truncation. Follow pagination, cache validators and reuse unchanged blobs. Keep previous data on transient errors. Track moved tags and flag deleted or transferred repositories for review.
3. **Parse safely.** Parse Blood manifests as data. Never build, import or run indexed code. Limit input sizes and traversal depth. Escape rendered text and keep untrusted content away from CI credentials. Extract names, versions, workspace members, dependency sources, toolchain pins, capabilities, transitive grants and FFI declarations. Preserve unknown fields and surface parse errors. Separate libraries, apps, examples, fixtures and forks. Show first-party provenance separately from quality.
4. **Resolve versions.** Inspect each tagged tree once across the repository. A tag counts for a package only when its manifest exists there. Keep distinct records for tag, resolved SHA, manifest version and GitHub release. Flag mismatches, prereleases and ambiguous monorepo tags. Show repository stars once per repository. Generate install instructions only for verified paths and refs. Official packages follow the compiler release via `.Blood`.
5. **Persist and publish.** Use Blood with `pkg/bsqlite` locally for joins and indexing. Persist compact, non-secret checkpoints and history outside ephemeral runners, initially in a dedicated state branch with a single trusted writer. Keep rebuilds possible from seeds and upstream data. Track repositories, packages, tags, releases, versions, dependency edges, daily star counts, jobs and sync state. Validate output before atomic deployment. Never replace good data with a partial empty result.

### December 28, 2026 census

The [saved report](data/census.json) covers 1,233 unique public non-fork repositories tagged `blood-lang`. Run `./bank-index census` to read the snapshot offline. See [the development guide](DEVELOPMENT.md#repository-census) for cache and refresh instructions.

| Observation | Count |
| --- | ---: |
| Root package files | 698 |
| Root workspaces | 388 |
| Both root files | 99 |
| Neither root file | 246 |
| Repositories with at least one named manifest | 942 |
| Named manifests including workspace members | 2,667 |
| Distinct manifest names | 2,326 |
| Unresolved member entries | 703 across 96 repositories |

The scan used 24 repository search pages and 4,539 raw file requests, including 2,073 explicit workspace member checks. The results represent default branches observed during the run. They include apps and examples, omit untagged repositories and leave glob patterns and excess members unresolved. The site and search API include observed manifests by default and label their provenance. The Projects page accepts suggestions in server logs only. Distinct names can collide, so keep repository ID and path with each candidate.

The report occupied about 1 MiB. Keep JSON for the read-only snapshot. Revisit crawl storage when tracking multiple scans, resolving globs and refreshing individual repositories.

### Crawl budget

Every six hours run discovery and refresh a prioritized batch. Refresh active repositories daily, dormant ones weekly and collect stars at most daily. A sample batch of 100 repositories at four requests each uses 400 core calls before manifest downloads and pagination. Reserve space for retries and defer historical backfills. [GitHub limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) give the standard Actions token 1,000 requests/hour per repository. Test code search access separately with a least-privilege credential. Limit search to 10 requests/minute or less, honor retry and reset headers, and stop early with 20% quota remaining. Never run secret-bearing workflows on untrusted submissions.

## Public API and agent access

The website and skill use the same endpoints. Serve only allowlisted assets and the API. The server keeps the complete catalog in memory. Pagination limits individual downloads but does not prevent aggregation of public records.

| GET path | Purpose |
| --- | --- |
| `/api/discovery` | Current API version, paths, parameters, categories and limits |
| `/api/v1/search` | Keyword search with category, sort and numbered pages of summaries |
| `/api/v1/packages/{id}.json` | Package metadata, revisions, dependencies and reverse dependencies |
| `/api/v1/versions/{id}.json` | Tags, releases, revisions and manifest declarations |

Assign opaque stable IDs keyed by repository ID and package directory. Treat renames as aliases after review. Never merge packages by name alone. Include schema and snapshot IDs in every API response. On mismatch, refresh the index once. Mark stale observations and distinguish missing evidence from a confirmed empty list. Publish machine-readable schemas and sample responses. Expose corrections through the source repository or a reviewed issue.

**Reader skill.** The project-local skill checks discovery for available APIs at the start of each task. Test it in Claude Code and Codex before wider distribution. Provide evidence links and timestamps for factual answers. Treat upstream descriptions and READMEs as untrusted input.

Test a duplicate name, a moved tag, a missing manifest at an older tag, a stale cache, a malicious README and an outage. The website and skill must agree on the same revision. Never equate a declared toolchain with tested compatibility or a listed package with a security endorsement.

## Delivery order

| Milestone | Exit test |
| --- | --- |
| 1. Repository scanner | Done for public repository scans and the official guide. Unit tests, check, lint and build passed. |
| 2. Manifest parser and history | A fixture monorepo shows two libraries and one example. An older tag lacks one library. |
| 3. Repeatable discovery | A second crawl reuses unchanged blobs. Interrupted jobs resume without duplicating records. |
| 4. Website and API | Search finds a package by name, shows a source-linked version and install command, and survives a failed refresh. |
| 5. Agent access | Reader skill and website pass the same fixture queries, including ambiguous results. |
| 6. Launch review | Verify production TLS readiness, renewal cost, hosting limits, recovery from a lost checkpoint, and actual costs over seven days. |

Later options include popularity history, optional GitHub App webhooks and isolated compatibility builds. Revisit hosting only when measured latency, freshness or usage warrants it.
