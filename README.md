# Blood Bank

A searchable package index for the Blood programming language. The website and skill use a paginated API backed by a server-side snapshot. The index combines tagged packages with observed default-branch manifests.

## Preview

Use Blood 0.0.25 and its native build toolchain. From the repository root, fetch locked dependencies and build the single executable. The server reads the saved snapshot offline.

```sh
blood pkg fetch
blood build -o bank
./bank verify
./bank serve
```

Open [the landing page](http://127.0.0.1:4173/), [Redis](http://127.0.0.1:4173/#/package/redis), [skill file](http://127.0.0.1:4173/SKILL.md) or [API discovery](http://127.0.0.1:4173/api/discovery). Pass a port as in `./bank serve 8080` to use a different port. Press / to search. Open a package and select a version to see dependencies, reverse dependencies, capabilities and the pinned manifest. An official install uses the version matching the project's Blood compiler.

The copy button creates a setup prompt using the current site origin. A loopback URL works for agents on the same host while the preview is running. For hosted agents, use a reachable deployment or provide the files directly. For manual setup, copy [the skill folder](skills/blood-bank) into your project’s `.claude/skills/` or `.agents/skills/` directory. The site itself never installs anything.

### Landing page experiments

Open [design review](http://127.0.0.1:4173/designs/) to switch between the Spin, Conveyor, Claw and Flow previews and the [previous Signal homepage](http://127.0.0.1:4173/#/signal). The phone control limits the preview to 390 pixels wide. Use Open for a standalone tab. Search results and package links open in the main application.

- [Spin](http://127.0.0.1:4173/spin/) lets you drag a centrifuge or spin it for a package. Focus the rotor and use the arrow keys to step through vials.
- [Spin V2](http://127.0.0.1:4173/spin-v2/) draws from all packages by default. Clear Include third-party to draw only from official packages. The nine stations visualize the draw. Every package in the selected pool has equal odds, including those on the last page.
- [Spin V3](http://127.0.0.1:4173/spin-v3/) pairs the same full-catalog draw and official filter with a dark theme.
- [Conveyor](http://127.0.0.1:4173/conveyor/) moves glass vials along a curved belt and stops one at the red sensor.
- [Claw](http://127.0.0.1:4173/claw/) returns a vial to its slot, moves to another slot and lifts the selected vial. Both machines use the same random draw as Spin V3. Tap again to skip the animation and reveal the same result.
- [Conveyor V2](http://127.0.0.1:4173/conveyor-v2/) and [Claw V2](http://127.0.0.1:4173/claw-v2/) play silent Blender Cycles renders. The draw runs independently of playback. Reduced motion uses just the still. See [the editable scenes and rendering instructions](tools/cycles/README.md).
- [Conveyor V3](http://127.0.0.1:4173/conveyor-v3/) and [Claw V3](http://127.0.0.1:4173/claw-v3/) use new Cycles scenes composed against photographic references. Compare them with V2 in [design review](http://127.0.0.1:4173/designs/#conveyor-v3).
- [Flow](http://127.0.0.1:4173/flow/) uses a beating heart to reveal packages. Tap the heart and follow the package link. The monitor includes a pause control.
- [Flow V2](http://127.0.0.1:4173/flow-v2/) rewards five taps with a random package. Match the 68 BPM pulse to score up to 500 points. The best score stays in this browser. Pause motion to play without scoring.

The random pickers use paginated search to fetch the selected group of eight. Package pages use a still of the Flow heart to link to GitHub, where the visitor can star the repository.

The live versions of Conveyor and Claw use 3D models with depth of field and real-time lighting. The [original conveyor](http://127.0.0.1:4173/conveyor/?v=1) and [original claw](http://127.0.0.1:4173/claw/?v=1) also supply the Canvas 2D fallback. The live designs load the local ES modules from Three.js 0.180.0 ([MIT license](web/vendor/three/LICENSE.txt)). They respect reduced motion and include fallbacks for browsers without WebGL 2. The homepage uses dark Spin V3. Direct package links load the directory without the centrifuge.

## Repository census

Run `./bank census` from the project root. At startup Blood Bank merges named manifests from this survey with the tagged catalog by repository and package path. An indexed release wins on overlap. Other entries receive stable IDs derived from repository ID and manifest path. They are marked third-party and may include applications or examples.

The public index skips packages nested under dependency directories (`vendor`, `vendors`, `vendored`, `deps`, `third_party`, `third-party`, `thirdparty`, or `node_modules`, case insensitive). The directory must be a parent of the package, so a tool at `tools/vendor` remains searchable. New surveys skip those dependencies before fetching files. The same rule applies to GitHub code search candidates.

For copies outside these directories, the merge checks the package name, exact upstream path, dependencies, capabilities, capability declaration and FFI flag against official releases. Reviewed exceptions in `copied_library` cover two relocated or patched copies by repository ID, path and name. These checks use manifest metadata and can miss modified copies or mistake an independently written package with identical metadata for a copy. The saved census retains the original observations for review. Its raw counts precede filtering. Run `./bank verify` for the published count.

* With a saved [census](data/census.json), the command reads it locally and prints counts without contacting GitHub.
* On a first run it searches public non-forks with the `blood-lang` topic. It splits creation dates to stay under GitHub’s 1,000-result ceiling, checks for paging drift and deduplicates by repository ID. Repository search pages are spaced at least seven seconds apart.
* It checks `package.blood` and `workspace.blood` on the default branch at HEAD, then follows up to 100 distinct safe, literal workspace member paths per repository. Raw requests are sequential with a minimum 500 ms pause. A 404 means the path was unavailable at observation time. Other request failures stop the run after applicable retries.
* Each successful search page and raw observation, including 404s, is cached atomically in the ignored `data/census-cache/` directory. Rerun the same command after an interruption. The separate final report contains the repository metadata, path statuses, observation times, literal manifest fields and unresolved workspace entries. It can be read without the cache.
* To reparse the cached inputs, move the saved report aside. For a fresh survey, archive both the report and cache before running the command again. Run one survey at a time.

GitHub search is a moving sample. Topic membership, files and repository names can change during the run. Workspace globs, unsafe paths and excess members remain unresolved. Unlisted nested packages and repositories without the topic are outside the survey. A named manifest may be an application, example or library. Treat all upstream metadata as untrusted.

## Refresh the data

Run `./bank refresh` to rebuild the catalog from GitHub. For a dry run, pass a separate output path such as `./bank refresh /tmp/candidate.json`. The command validates the result before replacing the output atomically. Restart the server to read new data or website assets. The running process keeps its last successful snapshot.

- [Scanner](main.blood) uses Blood's HTTP client to scan public repositories. Run `./bank OWNER/REPO` for a raw report. Truncated trees stop the scan.
- [Catalog generator](refresh.blood) reads stable tagged trees, reuses manifest blobs across tags and matches the newest official package guide. A rename can omit older history. It parses literal declarations without running indexed code.
- [Community selections](data/community.json) pin reviewed repository IDs, paths and tags. A changed identity, moved tag or mismatched package name aborts the refresh.
- [Candidate discovery](discover.blood) is optional. `./bank discover 1` searches for public packages and workspaces with a page limit of 1–10 per search. It reads `GITHUB_TOKEN` from the environment and emits a JSON report for human review. No candidate is added automatically. Keep credentials out of the server process. See the TLS warning below before using authentication.
- [Server](server.blood) serves an allowlist of website assets, the skill, read-only package endpoints and a log-only project form. The server, indexer, discovery, validation and backend tests are Blood. Only the browser UI and its Playwright tests use JavaScript.
- Keep the repository private if the complete snapshot should stay private. The server reads `data/catalog.json` from the checkout. Never publish the repository root or attach the catalog to public artifacts. Public summaries and individual package records can still be collected by paging.

## Deployment status

See the [Cloudflare guide](cloudflare/README.md) for local Wrangler testing and the opt-in GitHub Actions workflow.

Local development only. The pinned [Blood HTTP package](https://github.com/anomalyco/blood/blob/v0.0.25/pkg/http/README.md) warns against production use of its pre-alpha TLS and cryptography. This affects outbound GitHub requests. Avoid production credentials. A TLS proxy for incoming traffic would leave outbound requests unchanged.

For a private staging run, build on the target OS and architecture. Use a working directory containing the executable, `web/`, `skills/blood-bank/SKILL.md`, `data/endpoints.json`, `data/census.json` and `data/catalog.json`. Include `data/community.json` for refresh jobs. Run `./bank verify`, then supervise `./bank serve 4173` on loopback. A future public host needs HTTPS termination, restricted access to the data directory, a tested refresh and restart procedure, and a production-ready outbound transport. No hosting resources are provisioned here.

## API

Start with [discovery](http://127.0.0.1:4173/api/discovery). It lists current GET paths, parameters, limits, categories, and the snapshot ID. Search returns summaries only. Use IDs from the results for details and revision history.

```sh
curl -fsS http://127.0.0.1:4173/api/discovery
curl -fsS 'http://127.0.0.1:4173/api/v1/search?q=http&page=1&per_page=12'
curl -fsS http://127.0.0.1:4173/api/v1/packages/redis.json
curl -fsS http://127.0.0.1:4173/api/v1/versions/redis.json
```

Search includes third-party results by default. Set `includeThirdParty=false` for official packages only. Check `official` on each summary and package. When `latest` is null, fetch details without `version` to see the observed `manifest`, `observed_at` and an empty `versions` list. Use the returned ID because package names may repeat. Search combines `q`, `category`, `min_stars` (inclusive), `author=owner`, `repo=owner/name`, `early=true|false` and `ffi=true|false` before pagination. Author matches the exact GitHub owner or organization, ignoring case. For example, `?author=R3DIANCE&includeThirdParty=true` finds the indexed community packages from that owner. Stars apply to the GitHub repository. FFI reflects the latest indexed manifest. Use `sort=stars` for descending repository stars, `page` for the page number and `per_page` (1–25) for page size.

[Publication activity](http://127.0.0.1:4173/#/activity) uses GitHub release publication dates in UTC. Each package enters the count on its first dated release in the current catalog. Versions count each package and tag pair. The chart excludes undated tags and census-only manifests. Author browsing remains available in the website and is omitted from API discovery.

Package details accept `?version=v0.0.25`, `?version=0.0.25`, or `?version=latest`. The response narrows `package.versions` and `relations` to one revision and retains `available_tags`. Omit the parameter to include all versions. Unknown versions return 404.

Snapshot IDs must match across requests. Review the pinned manifest before accepting grants. The install prompt on each package page follows the selected tag.

## Projects

[Projects](http://127.0.0.1:4173/#/projects) features editorial selections. Send JSON to `POST /api/v1/projects` with `name` (1–100 characters), `url` (HTTPS, up to 2,048 characters), and `description` (1–500 characters). The request limit is 16 KiB. The preview writes the validated suggestion to stderr and returns HTTP 202 with `{"accepted":true,"stored":false}`. Host logs may retain that information. There is no project database, publication, or review queue.

## Verification

```sh
blood test
blood test --release --guard
blood check
blood lint --dead --entry bank.main
blood build -o bank
./bank verify
```

For website checks only, start `./bank serve` first, then use Node 22+ in a second terminal.

```sh
npm ci --ignore-scripts
npx playwright install chromium
npm run test:browser
```

Set `BANK_URL` to override the browser target.

### Continuous integration

[CI](.github/workflows/ci.yml) runs on pull requests, merge queue checks, pushes to main and manual runs. One job checks the locked dependencies, runs Blood tests in development and guarded release modes, checks types and ownership, lints for dead code, compiles the server and verifies the snapshot. The other builds the container with Wrangler and exercises the local Worker and site in Chromium. Both jobs must pass before an opted-in deployment from main.

[Dependabot](.github/dependabot.yml) checks GitHub Actions, npm and Docker weekly. Update the Blood SDK, archive checksum and Blood package lock manually. Keep the SDK version and checksum in the Dockerfile and catalog workflow in sync.

The [catalog workflow](.github/workflows/catalog.yml) runs manual checks and supports an optional six-hour refresh when `BANK_SCHEDULE_REFRESH` equals `true`. It verifies the result on the runner and discards it. It never publishes or updates a running service.

See [the project plan](PROJECT_PLAN.md) for costs and future milestones. Inter is served locally under its [font license](web/inter-license.txt).
