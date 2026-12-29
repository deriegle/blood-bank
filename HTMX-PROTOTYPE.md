# Blood + HTMX prototype

**Recommendation** — Adopt server-rendered catalog pages for shareable deep links. Keep HTMX scoped to browsing the catalog until we have tested the Cloudflare path. The full-site conversion adds maintenance work and makes a few common transitions slower. If clean URLs are the only priority, the existing client can use the History API with matching server routes.

## Local comparison

- [Existing homepage](http://127.0.0.1:4194/) and [existing search](http://127.0.0.1:4194/#/search)
- [Prototype homepage](http://127.0.0.1:4196/), [search](http://127.0.0.1:4196/search), [versioned package](http://127.0.0.1:4196/package/redis?version=v0.0.24), [authors](http://127.0.0.1:4196/authors), [projects](http://127.0.0.1:4196/projects) and [activity](http://127.0.0.1:4196/activity)

For a quick comparison, open Search in fresh tabs, filter by category, follow a package, switch versions and go back. Then try visiting Projects from a package. For a direct link test, disable JavaScript and reload a package page.

## What changed

Blood serves a full document for direct requests and a title and main element for HTMX requests. The header and footer stay mounted during navigation. The HTML views and JSON endpoints share typed search, author and version selection logic. The public API stays available independently. The existing hash links redirect in the browser because the fragment never reaches Blood.

The homepage includes the featured cards in the initial HTML. Projects are rendered from editorial picks at startup. JavaScript still handles the live rotor, interactive chart, clipboard, install tabs, automatic filter submission and the Turnstile and submission lifecycle. The local submission endpoint discards preview submissions. A direct visit without JavaScript supports basic search, reading package details, following links and pagination. Interactive controls still need scripts.

## Size and maintenance

Physical lines including blanks and inline Blood tests, compared to commit `3af1e58`. Counts cover web JS, HTML, partials and CSS excluding vendors, plus the four existing Blood modules touched by this change and three new view modules. Separate test scripts, documentation, manifests and lockfiles are excluded.

| Area | Existing | Prototype | Change |
| --- | ---: | ---: | ---: |
| Application JavaScript | 1,494 | 1,207 | −287 |
| HTML and partials | 100 | 123 | +23 |
| CSS | 1,022 | 1,016 | −6 |
| Blood modules | 520 | 879 | +359 |
| **Total** | **3,136** | **3,225** | **+89** |

HTMX 2.0.11 is vendored with its license. It adds 52,182 bytes before compression. There is no new frontend build step. Blood now declares a direct dependency on the same HTML package version already in the lockfile.

- **Easier** — A search result card lives in one Blood function. Server-side tests can exercise it with fixture data. The browser no longer rebuilds package views from JSON or maintains a full route dispatcher.
- **Harder** — Changing much of the markup now requires recompiling Blood. Some HTML is inside long interpolated strings. Metadata must be escaped at each insertion. A typed template layer would be useful if we promote this.
- **Integration work** — HTMX snapshots the destination of a boosted link during setup. The spinner needs a request hook to follow the latest selected vial. Home also preserves a live canvas across page swaps. The browser tests exercise both cases. History snapshots are disabled to keep form contents and live widget state out of HTMX storage. Going back fetches fresh content.
- **Deployment** — Check direct links, history restoration and fragment responses through Cloudflare before rollout. In particular, any shared cache must distinguish the HTML variants or bypass fragment caching. Both versions use a Blood container. Neither the cold-start cost nor production traffic was simulated.

## Browser measurements

| Metric in ms | Desktop existing | Desktop HTMX | Mobile existing | Mobile HTMX |
| --- | ---: | ---: | ---: | ---: |
| Search LCP on direct entry | 48 | 28 | 860 | 576 |
| Homepage LCP | 40 | 32 | 976 | 932 |
| Live centrifuge ready | 108 | 119 | 2,750 | 2,923 |
| Page two | 20 | 19 | 180 | 190 |
| Search for redis | 17 | 15 | 179 | 175 |
| Open redis | 16 | 14 | 199 | 181 |
| Navigate to Projects | 15 | 15 | 10 | 198 |

On simulated mobile, Search LCP improved by 33%. First contentful paint on Search moved from 544 to 576 ms. The existing page paints its shell first. The prototype delivers the populated listing in the initial document. Compressed Search body transfers rose from 69 to 80 KiB across the document and its resources. Both builds recorded zero initial layout shift. Opening Projects now waits for HTML over the network. The existing site already has the project cards in its JavaScript.

Eight sample API responses were byte-for-byte identical across both servers, covering discovery, default and filtered searches, authors, package details, a specific version and release history.

These are local Chrome medians from three fresh browser contexts per build, route and profile, 24 navigations total. Test order alternates between builds. Both warm Blood servers have the same snapshot and an identical loopback Brotli proxy. Desktop uses 1440 × 900 without throttling. Simulated mobile uses 390 × 844, DPR 3, 4× CPU throttling, 150 ms latency and 1.6 Mbps download. This uses a desktop GPU. Small differences under one frame are inconclusive.

LCP measures the largest painted element on direct entry. Scene readiness is the first canvas marked ready. Warm interactions are measured from a scripted action to the first animation frame with the expected DOM. They exclude user think time. The benchmark also reports DOM insertion time separately from paint and main-document resource bytes that exclude worker imports.

The direct-load benefit comes from returning populated HTML with the first response. HTMX handles subsequent navigation. These measurements compare the two complete implementations and do not isolate the library's cost.

## Reproduce

Use a second checkout of `3af1e58` for the baseline. In each checkout run `blood pkg fetch` and `blood build -o bank` with Blood 0.0.25. Serve the baseline with `./bank serve 4194` and the prototype with `./bank serve 4196`, each from its own checkout. Install the locked npm dependencies, Playwright Chromium and local Chrome. In the prototype checkout run

```sh
blood test
blood test --release --guard
blood check
blood lint --dead --entry bank.main
./bank verify
BANK_URL=http://127.0.0.1:4196 node tests/cloudflare.mjs
BANK_URL=http://127.0.0.1:4196 node tests/browser.mjs
GITHUB_ACTIONS=true BANK_URL=http://127.0.0.1:4196 node tests/browser.mjs
node tests/compare-htmx.mjs 4194 4196 3
```
