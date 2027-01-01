# Developing Blood Bank

Start with the [local preview](README.md#preview). Run commands from the repository root.

[Website](#website) · [Census](#repository-census) · [Refresh](#refresh-the-data) · [Deployment](#deployment) · [API](#api) · [Verification](#verification) · [Tagged releases](#incremental-tagged-releases)

## Local preview

Open [the landing page](http://127.0.0.1:4173/), [Redis](http://127.0.0.1:4173/package/redis), [skill file](http://127.0.0.1:4173/SKILL.md) or [API discovery](http://127.0.0.1:4173/api/discovery). Pass a port as in `./bank serve 8080` to use a different port. Press / to search. Open a package and select a version to see dependencies, reverse dependencies, capabilities and the pinned manifest. An official install uses the version matching the project's Blood compiler.

The copy button creates a setup prompt using the current site origin. A loopback URL works for agents on the same host while the preview is running. For hosted agents, use a reachable deployment or provide the files directly. For manual setup, copy [the skill folder](skills/blood-bank) into your project’s `.claude/skills/` or `.agents/skills/` directory. The site itself never installs anything.

### Resolving a failed classification check

The required Blood build compares the candidate merge with the PR or merge group base by package ID. Existing visible unknowns can remain. New unknown IDs, formerly classified packages that become unknown and previously excluded unknowns returning to search fail the check. Removing another unknown cannot offset a new one. The refresh workflow still opens its PR for review.

On the PR branch, fetch the base, integrate current main if needed, then run these commands from the repository root with the pinned Blood toolchain and Node 22+.

```sh
git fetch origin main
blood pkg fetch
blood build bank.main -o bank
npm run catalog:check
```

The check prints each failing package ID, repository, manifest path and name. Look up the ID in `dist/catalog-audit.json` and inspect its source. For a recurring pattern, update the classifier and add a regression test. For individual exceptions, edit `data/catalog-overrides.json`.

- Add the package ID to `components` for a bundled application or CLI. It stays accessible by direct link without nominating the repository for the showcase. An indexed release ends this override.
- Add the package ID to `ignored` to exclude it entirely from the public catalog.
- For an explicit classification, add an object to `decisions` with the audit row's `id`, `repo`, `revision` and the chosen `kind`, such as `library` or `application`. Kind overrides expire when the revision changes. Use `visibility` of `block` to exclude an entire repository. Blocks persist across revisions.

Rebuild after code changes, rerun `npm run catalog:check` and commit the fix on the PR branch. To match a specific base, run `npm run catalog:check -- --base <trusted-ref>`. The check builds that base in a temporary directory with cached dependencies.

Use `npm run catalog:audit` for reproducible JSON and Markdown in `dist/catalog-audit.*` and `dist/project-candidates.*`. The audit compares the original classifier and current decisions over one merged snapshot. Catalog refresh runs attach the editorial report for seven days. Reports are generated locally and never automatically featured.

### Website

Blood renders full pages for direct links and HTML fragments for [HTMX](web/vendor/htmx-license.txt) navigation. The shared shell lives in `web/index.html`. Edit the typed views in `components.blood`, `pages.blood`, `package_page.blood` and `site.blood`. Restart the server after changing web assets. The server reads them at startup.

Home, unfiltered Packages and Projects are included in each initial document for immediate navigation. Reload to pick up a new deployment in an open tab. Old hash links redirect to clean URLs.

### Search indexing and link previews

The server builds `/robots.txt` and `/sitemap.xml` at startup using the production origin in [seo.blood](seo.blood). The sitemap includes the four directory and home routes, editorial projects and packages visible in default search with at least one revision that passed a compiler check. Unverified packages remain accessible and shareable with `noindex`. When a listed package qualifies for the sitemap, the same check removes `noindex`. Version links and old package IDs point to the current package URL through the canonical link. Filtered and paginated listings, hidden packages and error pages use `noindex`.

Set a canonical `path` and description on each new public `Page` and include the route in `sitemap`. A blank path opts out of indexing. Other pages share [the default preview](web/social.jpg). Run `npm run test:browser` against the local server to check the sitemap and metadata with and without JavaScript.

After deployment, submit `https://blood-bank.org/sitemap.xml` in the verified site's [Google Search Console](https://search.google.com/search-console) Sitemaps report to monitor discovery.

### Project cards

Run `blood run bank.cards.main` from the repository root after changing a project’s name, category, icon or media. Install the renderer once with `npm ci` and `npx playwright install chromium`. The generator reads the project records directly and works with the server stopped.

[Blood](project_cards.blood) selects the artwork and writes the card pages to `dist/project-cards/`. [Playwright](scripts/screenshot.mjs) fits the titles, seeks any video frames and captures the JPEGs. Commit the 1200 × 630 cards in `web/og/` and restart any running preview server to load them.

### Homepage

Spin the centrifuge to draw from default search results or clear **Include third-party** to select official packages only. Drag the rotor or use the arrow keys to move between vials. The homepage uses [Three.js](web/vendor/three/LICENSE.txt) with a Canvas fallback and supports reduced motion. Package pages use the heart to link to the GitHub repository.

## Repository census

See the [catalog review guide](CATALOG_REVIEW.md) for feature walkthroughs, coverage, performance and hosted publication. Use [incremental indexing](CENSUS.md) for routine updates.

Build the optional GitHub indexer from the project root with `blood build indexer.main -o bank-index`. Only [the indexer](indexer/main.blood) provides `http.Client.Host` and `tls.Unaudited`. The website serves plain HTTP behind Cloudflare and reads local snapshots. Both use [records](records/package.blood) for parsing, validation and merging with no host capabilities. The production image includes only the website executable and its data and assets.

Run `./bank-index census` from the project root. At startup Blood Bank merges named manifests from this survey with the tagged catalog by repository and package path. An indexed release wins on overlap. Other entries receive stable IDs derived from repository ID and manifest path. They are marked third-party and may include applications or examples.

The public index skips packages nested under dependency directories (`vendor`, `vendors`, `vendored`, `deps`, `third_party`, `third-party`, `thirdparty`, or `node_modules`, case insensitive). The directory must be a parent of the package, so a tool at `tools/vendor` remains searchable. New surveys skip those dependencies before fetching files. The same rule applies to GitHub code search candidates.

For copies outside these directories, the merge checks the package name, exact upstream path, dependencies, capabilities, capability declaration and FFI flag against official releases. Reviewed exceptions in `copied_library` cover two relocated or patched copies by repository ID, path and name. These checks use manifest metadata and can miss modified copies or mistake an independently written package with identical metadata for a copy. The saved census retains the original observations for review. Its raw counts precede filtering. Run `./bank verify` for the published count.

* With a saved [census](data/census.json), the command reads it locally and prints counts without contacting GitHub.
* On a first run it searches public non-forks with the `blood-lang` topic. It splits creation dates to stay under GitHub’s 1,000-result ceiling, checks for paging drift and deduplicates by repository ID. Repository search pages are spaced at least seven seconds apart.
* It checks `package.blood` and `workspace.blood` on the default branch at HEAD, then follows up to 100 distinct safe, literal workspace member paths per repository. Raw requests are sequential with a minimum 500 ms pause. A 404 means the path was unavailable at observation time. Other request failures stop the run after applicable retries.
* Each successful search page and raw observation, including 404s, is cached atomically in the ignored `data/census-cache/` directory. Rerun the same command after an interruption. The separate final report contains the repository metadata, path statuses, observation times, literal manifest fields and unresolved workspace entries. It can be read without the cache.
* To reparse the cached inputs, move the saved report aside. For a fresh survey, archive both the report and cache before running the command again. Run one survey at a time.

GitHub search is a moving sample. Topic membership, files and repository names can change during the run. Workspace globs, unsafe paths and excess members remain unresolved. Unlisted nested packages and repositories without the topic are outside the survey. A named manifest may be an application, example or library. Treat all upstream metadata as untrusted.

## Refresh the data

Run `./bank-index refresh` to rebuild the catalog from GitHub. For a dry run, pass a separate output path such as `./bank-index refresh /tmp/candidate.json`. The command validates the result before replacing the output atomically. Restart the server to read new data or website assets. The running process keeps its last successful snapshot.

- [Scanner](indexer/main.blood) uses Blood's HTTP client to scan public repositories. Run `./bank-index OWNER/REPO` for a raw report. Truncated trees stop the scan.
- [Catalog generator](indexer/refresh.blood) reads stable tagged trees, reuses manifest blobs across tags and matches the newest official package guide. A rename can omit older history. It parses literal declarations without running indexed code.
- The [catalog](data/catalog.json) pins reviewed community repository IDs, paths and tags. The [verification allowlist](checks/daytona/allowlist.json) contains only catalog package IDs. A changed identity, moved tag or mismatched package name aborts the refresh.
- [Candidate discovery](indexer/discover.blood) is optional. `./bank-index discover 1` searches for public packages and workspaces with a page limit of 1–10 per search. It reads `GITHUB_TOKEN` from the environment and emits a JSON report for human review. No candidate is added automatically. Keep credentials out of the server process. See the TLS warning below before using authentication.
- [Server](server.blood) serves an allowlist of website assets, the skill, read-only package endpoints and a validation-only project form. Blood handles project validation and prepares the Discord message. JavaScript handles the browser UI and the Cloudflare integrations, including Turnstile, rate limiting, D1 storage and webhook delivery.
- The committed snapshots are public. Keep credentials, local caches and submission data out of Git. Serve only the assets and API routes exposed by the application. Never serve the repository root as a static directory.

## Deployment

The [Cloudflare guide](cloudflare/README.md) covers local Wrangler testing and production configuration. The main branch deploys through [GitHub Actions](.github/workflows/ci.yml) after CI passes.

The [Blood HTTP package](https://github.com/anomalyco/blood/blob/HEAD/pkg/http/README.md) pinned in [package.lock](package.lock) warns against production use of its pre-alpha TLS and cryptography. This affects outbound GitHub requests from the indexer. Avoid production credentials. The website reads the saved snapshot locally.

For a standalone staging run, build on the target OS and architecture. Include the executable, `web/`, `skills/blood-bank/SKILL.md`, `data/catalog-overrides.json`, `data/endpoints.json`, `data/census.json`, `data/checks.json`, `data/official-checks.json`, `data/community-checks.json` and `data/catalog.json`. Run `./bank verify`, then supervise `./bank serve 4173` on loopback behind an HTTPS proxy.

## API

Start with [discovery](http://127.0.0.1:4173/api/discovery). It lists current GET paths, parameters, limits, categories, and the snapshot ID. Search returns summaries only. Use IDs from the results for details and revision history.

```sh
curl -fsS http://127.0.0.1:4173/api/discovery
curl -fsS 'http://127.0.0.1:4173/api/v1/search?q=http&page=1&per_page=12'
curl -fsS http://127.0.0.1:4173/api/v1/packages/redis.json
curl -fsS http://127.0.0.1:4173/api/v1/versions/redis.json
```

Search includes third-party results by default. Use `kind=all` to include examples, benchmarks, applications and tests. Use `capability=Net`, `capability=none` or `capability=unknown` for direct declarations. Set `includeThirdParty=false` for official packages only. Check `official` on each summary and package. When `latest` is null, fetch details without `version` to see the observed `manifest`, `observed_at` and an empty `versions` list. Use the returned ID because package names may repeat. Search combines `q`, `category`, `min_stars` (inclusive), `author=owner`, `repo=owner/name`, `early=true|false` and `ffi=true|false` before pagination. Author matches the exact GitHub owner or organization, ignoring case. For example, `?author=R3DIANCE&includeThirdParty=true` finds the indexed community packages from that owner. Stars apply to the GitHub repository. FFI reflects the latest indexed manifest. Use `sort=stars` for descending repository stars, `page` for the page number and `per_page` (1–25) for page size.

Use [Verified for Blood 0.0.29](http://127.0.0.1:4173/search?verifiedFor=0.0.29) or `GET /api/v1/search?verifiedFor=v0.0.29` to restrict results to passing Linux x86-64 offline type checks. Discovery lists `verified_compilers`. Open the returned `verified_tag` using `?version=…` on the package endpoint. It can differ from `latest`. Capability, FFI and dependency sorting apply to that matching revision. Untested and failed revisions are excluded. Runtime behavior remains untested.

For the offline verification queue and optional bounded execution, see [Library verification](checks/daytona/README.md#library-verification).

Run `checks/daytona/run.sh update` to discover stable releases and preview the verification plan without starting any VMs. The [Daytona runner](checks/daytona/README.md) can open a bounded release update PR and automatically exports completed official releases to `data/official-checks.json`. The site also reads the earlier 0.0.25 checks from `data/checks.json`.

Select the @username on a package page to browse packages from that GitHub owner. The [Authors directory](http://127.0.0.1:4173/authors) is also available from the footer.

Package details accept `?version=v0.0.25`, `?version=0.0.25`, or `?version=latest`. The response narrows `package.versions` and `relations` to one revision and retains `available_tags`. Omit the parameter to include all versions. Unknown versions return 404.

Snapshot IDs must match across requests. Review the pinned manifest before accepting grants. The install prompt on each package page follows the selected tag.

## Projects

[Projects](http://127.0.0.1:4173/projects) features editorial selections. Send JSON to `POST /api/v1/projects` with `name` (1–100 characters), `url` (HTTPS, up to 2,048 characters), and `description` (1–500 characters). The request limit is 16 KiB. The standalone server and default deployment validate and discard submissions, returning HTTP 202 with `{"accepted":true,"stored":false}`. For a persistent local review queue, follow [Local project submissions](cloudflare/README.md#local-project-submissions).

## Verification

```sh
blood test
blood test --release --guard
blood check
blood lint --dead --entry bank.main --entry bank.cards.main --entry indexer.main --entry tools.main
blood build bank.main -o bank
blood build indexer.main -o bank-index
blood build tools.main -o bank-tools
./bank verify
```

[bank-tools](tools/main.blood) is a separate host executable for catalog publication, the offline compatibility pilot and independent HTTP checks. Only `bank` ships in the web container. Run the tools from the repository root. The HTTP checks use curl for transport and Blood for assertions.

Run `blood test --tag model` to isolate the seven offline checks in [model_tests.blood](model_tests.blood), [indexer/model_tests.blood](indexer/model_tests.blood), [tools/model_tests.blood](tools/model_tests.blood) and [indexer/recovery_tests.blood](indexer/recovery_tests.blood). All seven also run in the normal CI test suites. Blood’s test-only `verify` dependency requires exhaustive exploration of these finite models. Each test pins its reachable state count so losing coverage fails the test.

- **Publication (48 states).** Vary the visibility threshold, unresolved count, official count and release identity. A 5% drop is allowed only if every other safeguard passes.
- **Publication recovery (5 states).** Interrupt the two-file update before or after each atomic write and journal removal. Verify that repeating recovery preserves either the old or the committed pair.
- **Project submissions (288 states).** Cross six name cases, six description cases, four URLs and both preview and private storage modes. Check validation boundaries, normalized fields, preview privacy and the exact literal Discord message with mentions and embeds disabled.
- **Crawler (202 states).** A three-request budget and a 65-second cooldown. Blood replays request attempts, throttles and clock ticks against the crawler’s reservation and deadline functions, including refused requests and the exact expiry second. HTTP, disk checkpoints and process restarts are outside this model.
- **Search (144 states).** Three compiler settings, three FFI settings, two network capability settings, two third-party settings and four pages. Each state checks the real search function against expected IDs, revision tags, FFI, origin and counts on a three-package fixture. These checks cover the fixture and selected filters only.
- **Interrupted refresh (32 states).** Try every combination of stops between six requests for a workspace. The old snapshot must remain byte-for-byte intact and the cursor must stay on the pending repository until the README and member manifest are ready.
- **Checkpoint recovery (14 states).** Restore each prefix of five saved observations, plus the case where the catalog was saved before the cursor advanced. Repeat with a changed upstream push timestamp. Check request counts, revision isolation and idempotent replay.

Run `node tests/submissions.mjs` with Node 22.13+ to check the Worker separately. It exercises all 27 three-step histories of submitting with or without a webhook and approving a pending URL. The test uses the project migration in memory with SQLite and mocks Turnstile, Blood and Discord.

The refresh tests run the production incremental crawler with stubbed HTTP, a fixed clock and an in-memory filesystem. They simulate recovery from saved files and assume individual atomic writes succeed.

After building `bank` and `bank-tools`, start `./bank serve` first, then run the website checks in a second terminal with Node 24 and curl.

```sh
npm ci --ignore-scripts
npx playwright install chromium
BANK_URL=http://127.0.0.1:4173 ./bank-tools smoke
npm run test:browser
```

Set `BANK_URL` to override the browser target. The smoke check includes package evidence unless `EXPECT_LIVE_PROJECTS=true`. Run `./bank-tools evidence` or `./bank-tools search` to isolate those checks. Run `node tests/search-scale.mjs` to benchmark the real and synthetic censuses. Run `node tests/mobile-navigation.mjs` with Playwright WebKit and Chromium installed to check mobile navigation.

For a local benchmark, run `node tests/performance.mjs 4173 3` with Chrome installed. The script reports individual runs and medians for desktop and simulated mobile (390 × 844, 4× CPU slowdown, 150 ms latency and 1.6 Mbps download). Timings are milliseconds. The scene time marks the first live canvas. Navigation measures the first animation frame with the expected markup. Transfer sizes are compressed KiB in the main document context and exclude worker imports.

### Continuous integration

[CI](.github/workflows/ci.yml) runs on pull requests, merge queue checks, pushes to main and manual runs. One job checks the locked dependencies, runs Blood tests in development and guarded release modes, checks types and ownership, lints for dead code, compiles the server and verifies the snapshot. The other builds the container with Wrangler and exercises the local Worker and site in Chromium. Both jobs must pass before deployment from main.

[Dependabot](.github/dependabot.yml) checks GitHub Actions, npm and Docker weekly.

The [Blood release watcher](.github/workflows/blood-releases.yml) checks twice an hour. The [community refresh](.github/workflows/community-refresh.yml) runs hourly. The [review guide](CATALOG_REVIEW.md#refresh-and-publication) covers manual runs, data PRs and pause controls.

See [the project plan](PROJECT_PLAN.md) for costs and future milestones. Inter is served locally under its [font license](web/inter-license.txt).

### Upgrade Blood

Run `scripts/upgrade-blood.sh` for the latest stable release or `scripts/upgrade-blood.sh X.Y.Z` for a specific version. The command needs the Blood CLI, curl and jq. It installs the compiler, updates the workspace and standalone package pins, records the Linux archive checksum from GitHub and refreshes both lockfiles.

CI and Docker use the same [installer](scripts/install-ci-blood.sh) and read the version from [workspace.blood](workspace.blood). Review the diff and upstream migration guide, then run the [verification steps](#verification). Catalog imports and compatibility checks have their own release targets.

### Incremental tagged releases

Run `scripts/index-release.sh anomalyco/blood v0.0.26` or
`scripts/index-release.sh orhun/batatui v0.1.1` after building `./bank-index` and `./bank-tools`.
Requires Git, curl and Bash. Blood compares an advertised tag (including
peeled annotated tags) with the saved SHA before downloading a shallow bare
tree. Moved tags fail. Set `REINDEX=1` to rebuild documentation for an existing
tag. Nothing checks out or executes the package. Review the data diff and run
`./bank verify` before publishing.

Community imports require a matching public census repository, manifest path,
literal package name and matching stable version. A package-prefixed tag such
as `core/v1.2.3` must match the package name. A repository-wide tag can match
multiple members. Missing versions, renamed paths and prereleases require
manual review. IDs stay stable across promotion. The compiler pin is separate
from the indexed Blood release. The full `./bank-index refresh` is a backfill for the
official and explicitly pinned catalogs and preserves separately indexed releases.
