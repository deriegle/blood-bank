# Blood Bank project plan

**blood-bank.org · Draft · December 28, 2026**

Help a developer or coding agent answer “Which Blood package does this, which revision can I use, and what permissions does it need?” Every answer should link back to the manifest and commit that support it. Publishers keep using Git. Blood Bank builds a searchable public record of what it observed.

## Launch decision

Run a scheduled Blood program that generates static HTML and a versioned JSON API. Browser search and the [reader skill](skills/blood-bank/SKILL.md) read the same snapshot. A thousand lookups should generate **zero additional GitHub calls**. Keep the last successful snapshot online when a scan fails.

### First local release

The [README](README.md) covers running, refreshing and testing this version. The first live upstream refresh found 116 official libraries and 797 package revisions across seven stable tags. Blood scans GitHub and reads manifest declarations. Python joins the Git history and guide. Static browser pages, the JSON API and the reader skill use one snapshot. Community discovery produces review candidates only. The persistent crawl queue, hosted deployment and ongoing refresh are still planned.

## Budget and funding

**Launch target of $0/month in new infrastructure costs**, conditional on a public project using standard hosted runners and free hosting within the API quota. The domain is already purchased. Record the actual renewal quote and due date from the registrar before announcing a funding goal. Developer time, taxes and any existing subscriptions are excluded.

| Item | Launch assumption | Monthly estimate |
| --- | --- | ---: |
| Indexing and generation | Four runs daily on standard Linux runners in a public GitHub repo | $0 |
| Website and JSON API | Static assets and a read-only Cloudflare Worker within free limits | $0 |
| Search and storage | Server-side filtering over an in-memory snapshot | $0 |
| Agent access | The reader skill uses the same public files | $0 |
| Domain reserve | Annual renewal price divided by 12 | TBD |

[GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) covers standard public runners. Private repositories, larger runners, artifacts and excess cache storage change the calculation. If the project stays private, start with local builds and manual uploads until the account allowance is checked. At 124 runs per 31-day month and five minutes each, budget 620 runner minutes. Measure actual time before increasing frequency.

Serve static assets separately from [Worker API requests](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/). Track dynamic requests and CPU consumption against [Cloudflare limits](https://developers.cloudflare.com/workers/platform/limits/). Debounce searches and cap responses at 25 summaries. The $0 estimate depends on staying within free allowances. A private repository also changes the Actions budget. Do not publish the server-side catalog or its history as a public repository.

**Cost controls.** Keep paid upgrades off. Set the Actions spending budget to zero with usage stopping enabled where available. Bound runs to 15 minutes, serialize deployments, skip unchanged output, and avoid persistent CI artifacts. Log run time, API quota, failures, file count, bytes and oldest record. At 80% of any measured allowance, slow the crawl or split the export and review costs. Avoid provisioning a database service, Redis or model inference at launch. If a dynamic service becomes necessary, compare actual usage first. Workers Paid starts at $5/month plus potential usage charges. It is not a hard $5 cap.

**Who pays?** Start with a transparent annual goal covering renewal plus a small reserve. If eligible, enable [GitHub Sponsors](https://docs.github.com/en/sponsors/getting-started-with-github-sponsors/about-github-sponsors) and publish a simple income and expense ledger. Five personal sponsors at $2/month would generate $120/year before taxes. If a future service costs $5/month, that leaves $60/year for renewal and reserves before overages. Require recurring support or explicit owner funding before taking on recurring costs. Keep search, public metadata and agent access free. Label sponsor acknowledgments separately and never sell rankings, trust badges or default recommendations. Consider private team indexes only if maintenance is funded.

## Indexing design

1. **Seed and discover.** Start with `anomalyco/blood` and a reviewed list of public repositories. Accept submissions through a GitHub issue template. Add authenticated [code search](https://docs.github.com/en/rest/search/search) for `Package filename:package.blood` and `Workspace filename:workspace.blood`. Follow public GitHub references in manifests after validating owner and repo. Deduplicate by numeric repository ID. Record discovery source and search completeness. Default-branch search, incomplete responses and the 1,000-result ceiling preclude a completeness guarantee. Partition large searches by file size and retain manual submissions.
2. **Fetch incrementally.** Resolve the default branch to a commit SHA. Read metadata, recursive trees, [tags and releases](https://docs.github.com/en/rest/releases/releases) separately. Walk subtrees on truncation. Follow pagination, cache validators and reuse unchanged blobs. Keep previous data on transient errors. Track moved tags and flag deleted or transferred repositories for review.
3. **Parse safely.** Parse Blood manifests as data. Never build, import or run indexed code. Limit input sizes and traversal depth. Escape rendered text and keep untrusted content away from CI credentials. Extract names, versions, workspace members, dependency sources, toolchain pins, capabilities, transitive grants and FFI declarations. Preserve unknown fields and surface parse errors. Separate libraries, apps, examples, fixtures and forks. Show first-party provenance separately from quality.
4. **Resolve versions.** Inspect each tagged tree once across the repository. A tag counts for a package only when its manifest exists there. Keep distinct records for tag, resolved SHA, manifest version and GitHub release. Flag mismatches, prereleases and ambiguous monorepo tags. Show repository stars once per repository. Generate install instructions only for verified paths and refs. Official packages follow the compiler release via `.Blood`.
5. **Persist and publish.** Use Blood with `pkg/bsqlite` locally for joins and indexing. Persist compact, non-secret checkpoints and history outside ephemeral runners, initially in a dedicated state branch with a single trusted writer. Keep rebuilds possible from seeds and upstream data. Track repositories, packages, tags, releases, versions, dependency edges, daily star counts, jobs and sync state. Validate output before atomic deployment. Never replace good data with a partial empty result.

### Crawl budget

Every six hours run discovery and refresh a prioritized batch. Refresh active repositories daily, dormant ones weekly and collect stars at most daily. A sample batch of 100 repositories at four requests each uses 400 core calls before manifest downloads and pagination. Reserve space for retries and defer historical backfills. [GitHub limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) give the standard Actions token 1,000 requests/hour per repository. Test code search access separately with a least-privilege credential. Limit search to 10 requests/minute or less, honor retry and reset headers, and stop early with 20% quota remaining. Never run secret-bearing workflows on untrusted submissions.

## Public API and agent access

The website and skill use the same endpoints. Serve only the built assets and the API. The server keeps the complete catalog in memory. Pagination limits individual downloads but does not prevent aggregation of public records.

| GET path | Purpose |
| --- | --- |
| `/api/discovery` | Current API version, paths, parameters, categories and limits |
| `/api/v1/search` | Keyword search with category, sort and numbered pages of summaries |
| `/api/v1/packages/{id}.json` | Package metadata, revisions, dependencies and reverse dependencies |
| `/api/v1/versions/{id}.json` | Tags, releases, revisions and manifest declarations |

Assign opaque stable IDs keyed by repository ID and package directory. Treat renames as aliases after review. Never merge packages by name alone. Include schema and snapshot IDs in every file. On mismatch, refresh the index once. Mark stale observations and distinguish missing evidence from a confirmed empty list. Publish machine-readable schemas and sample responses. Expose corrections through the source repository or a reviewed issue.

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
| 6. Launch review | Verify renewal cost, free-tier settings, recovery from a lost checkpoint, and actual costs over seven days. |

Later options include reverse dependencies, popularity history, optional GitHub App webhooks and isolated compatibility builds. Revisit hosting only when measured latency, freshness or usage warrants it.
