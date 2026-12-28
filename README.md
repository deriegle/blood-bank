# Blood Bank

A searchable package index for the Blood programming language. The website and skill use a paginated API backed by a server-side snapshot. The catalog includes first-party libraries and the community [eventemitter](https://github.com/R3DIANCE/blood-eventemitter/tree/v0.3.0/eventemitter) package.

## Preview

Use Node.js 22 or newer. The preview runs from the saved catalog without a GitHub token or an npm install.

```sh
npm run dev
```

Open [the landing page](http://127.0.0.1:4173/), [Redis](http://127.0.0.1:4173/#/package/redis), [agent setup](http://127.0.0.1:4173/#/agents) or [API documentation](http://127.0.0.1:4173/#/api). Set `PORT` to use a different port. Press / to search. Open a package and select a version to see dependencies, reverse dependencies, capabilities and the pinned manifest. An official install uses the version matching the project's Blood compiler.

The copy button creates a setup prompt using the current site origin. A loopback URL works for agents on the same host while the preview is running. For hosted agents, use a reachable deployment or provide the files directly. For manual setup, copy [the skill folder](skills/blood-bank) into your project’s `.claude/skills/` or `.agents/skills/` directory. The site itself never installs anything.

## Design previews

Use [design review](http://127.0.0.1:4173/designs/) to compare the landing pages, the same package, or the same search. Mobile sets the frame to 390 pixels wide. Open launches the active design at full width. The original homepage is still at `/`.

- [Studio](http://127.0.0.1:4173/studio/)
- [Signal](http://127.0.0.1:4173/signal/)
- [Atlas](http://127.0.0.1:4173/atlas/)

Each design uses its own directory under `web/` and the shared search, package and skill endpoints. Featured selections are editorial picks. Repository stars are shared across first-party libraries.

## Refresh the data

Use Blood 0.0.25, Python 3.9+, Git, curl and a supported native compiler. Run `npm run refresh` to scan public GitHub metadata, build a temporary partial Git mirror and regenerate the catalog and website. An existing up-to-date mirror can be supplied via `BLOOD_BANK_MIRROR`. GitHub API access is still needed.

- [Blood scanner](main.blood) reads GitHub repository metadata and parses literal fields of official manifests. Run `blood run -- OWNER/REPO` for a raw scan of a public repository. Truncated trees stop the scan.
- [Catalog generator](scripts/index.py) joins stable tags, manifests and the newest package guide. It includes current libraries at their current paths across matching tags. A rename can omit older history. A listed version means its manifest was found. No third-party builds run.
- [Community selections](data/community.json) lists reviewed repository IDs, package paths and pinned tags. Refresh verifies repository identity, tag SHAs and package names, then parses only those manifests. A moved tag aborts the refresh. Review new versions before adding them.
- [Candidate search](scripts/discover.py) is optional. With a public-read GitHub credential in `GITHUB_TOKEN`, run `python3 scripts/discover.py --pages 1 > /tmp/blood-candidates.json`. Inspect completeness flags and review results before considering inclusion. This command does not add community packages to the catalog.
- [Builder](scripts/build.mjs) validates the catalog and writes public assets to `dist/`. Serve with `npm start`. Restart after refreshing the snapshot. For Cloudflare, [the Worker entry point](scripts/worker.mjs) and [Wrangler configuration](wrangler.jsonc) pair the same API with those assets. Deploying the static directory alone will leave search unavailable.
- Keep the repository private if the complete snapshot should stay private. The server reads `data/catalog.json` from the checkout. Never publish the repository root or attach the catalog to public artifacts. Public summaries and individual package records can still be collected by paging.

## API

Start with [discovery](http://127.0.0.1:4173/api/discovery). It lists current GET paths, parameters, limits, categories, and the snapshot ID. Search returns summaries only. Use IDs from the results for details and revision history.

```sh
curl -fsS http://127.0.0.1:4173/api/discovery
curl -fsS 'http://127.0.0.1:4173/api/v1/search?q=http&page=1&per_page=12'
curl -fsS http://127.0.0.1:4173/api/v1/packages/redis.json
curl -fsS http://127.0.0.1:4173/api/v1/versions/redis.json
```

Search defaults to official packages. Add `includeThirdParty=true` to also include community packages. Search combines `q`, `category`, `min_stars` (inclusive), `repo=owner/name`, `early=true|false` and `ffi=true|false` before pagination. Stars apply to the GitHub repository. FFI reflects the latest indexed manifest. Use `sort=stars` for descending repository stars, `page` for the page number and `per_page` (1–25) for page size.

Package details accept `?version=v0.0.25`, `?version=0.0.25`, or `?version=latest`. The response narrows `package.versions` and `relations` to one revision and retains `available_tags`. Omit the parameter to include all versions. Unknown versions return 404.

Snapshot IDs must match across requests. Review the pinned manifest before accepting grants. The install prompt on each package page follows the selected tag.

## Verification

```sh
blood test
python3 scripts/index_test.py
python3 scripts/discover_test.py
blood check && blood lint && blood build -o /tmp/blood-bank-cli
npm run build
npm test
npm ci --ignore-scripts
npx playwright install chromium
npm run test:browser
```

Browser checks use a temporary loopback port and five viewport sizes. The [workflow](.github/workflows/catalog.yml) supports manual checks and an optional six-hour refresh when the repository variable `BANK_SCHEDULE_REFRESH` equals `true`. It uploads a one-day build artifact and does not deploy or change the repository.

See [the project plan](PROJECT_PLAN.md) for costs and future milestones. Inter is served locally under its [font license](web/inter-license.txt).
