# Blood Bank

A static package index for the Blood programming language. The website and skill read the same [checked-in catalog](data/catalog.json). The first snapshot covers 116 official libraries and 797 package revisions across seven release tags.

## Preview

Use Node.js 22 or newer. The preview runs from the saved catalog without a GitHub token or an npm install.

```sh
npm run dev
```

Open [the landing page](http://127.0.0.1:4173/), [Redis](http://127.0.0.1:4173/#/package/redis), [agent setup](http://127.0.0.1:4173/#/agents) or [API documentation](http://127.0.0.1:4173/#/api). Set `PORT` to use a different port. Press / to search. Open a package and select a version to see dependencies, reverse dependencies, capabilities and the pinned manifest. An official install uses the version matching the project's Blood compiler.

The copy button creates a setup prompt using the current site origin. A loopback URL works for agents on the same host while the preview is running. For hosted agents, use a reachable deployment or provide the files directly. For manual setup, copy [the skill folder](skills/blood-bank) into your project’s `.claude/skills/` or `.agents/skills/` directory. The site itself never installs anything.

## Refresh the data

Use Blood 0.0.25, Python 3.9+, Git, curl and a supported native compiler. Run `npm run refresh` to scan public GitHub metadata, build a temporary partial Git mirror and regenerate the static site. An existing up-to-date mirror can be supplied via `BLOOD_BANK_MIRROR`. GitHub API access is still needed.

- [Blood scanner](main.blood) reads GitHub repository metadata and parses literal fields of official manifests. Run `blood run -- OWNER/REPO` for a raw scan of a public repository. Truncated trees stop the scan.
- [Catalog generator](scripts/index.py) joins stable tags, manifests and the newest package guide. It includes current libraries at their current paths across matching tags. A rename can omit older history. A listed version means its manifest was found. No third-party builds run.
- [Candidate search](scripts/discover.py) is optional. With a public-read GitHub credential in `GITHUB_TOKEN`, run `python3 scripts/discover.py --pages 1 > /tmp/blood-candidates.json`. Inspect completeness flags and review results before considering inclusion. This command does not add community packages to the catalog.
- [Static builder](scripts/build.mjs) validates the snapshot, stages a replacement and writes `dist/`. Publish the directory contents at the root of a static host. Preserve `_headers` for cross-origin API reads on supporting hosts. No hosting account is required for local use.

## API

Read `/api/v1/index.json` for the full catalog. Use the exact package ID in `/api/v1/packages/{id}.json` or `/api/v1/versions/{id}.json`. Every response carries a schema version, snapshot ID and generation time. Check snapshot IDs before combining records. Stars belong to the source repository. Read the manifest to check transitive grants and constraints beyond the extracted fields.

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
