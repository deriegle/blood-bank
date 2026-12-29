# Blood + HTMX prototype

**Recommendation** — Adopt server-rendered catalog pages for shareable deep links. Keep HTMX scoped to browsing the catalog until we have tested the Cloudflare path. Top-level navigation is fast locally. The remaining tradeoffs include extra markup, history handling and a slower interactive centrifuge on simulated mobile. If clean URLs are the only priority, the existing client can use the History API with matching server routes.

## Local comparison

- [Existing homepage](http://127.0.0.1:4194/) and [existing search](http://127.0.0.1:4194/#/search)
- [Prototype homepage](http://127.0.0.1:4197/), [search](http://127.0.0.1:4197/search), [versioned package](http://127.0.0.1:4197/package/redis?version=v0.0.24), [authors](http://127.0.0.1:4197/authors), [projects](http://127.0.0.1:4197/projects) and [activity](http://127.0.0.1:4197/activity)

For a quick comparison, open Search in fresh tabs, filter by category, follow a package, switch versions and go back. Then try visiting Projects from a package. For a direct link test, disable JavaScript and reload a package page.

## What changed

Blood serves a full document for direct requests and a title and main element for HTMX requests. The header and footer stay mounted during navigation. The HTML views and JSON endpoints share typed search, author and version selection logic. The public API stays available independently. The existing hash links redirect in the browser because the fragment never reaches Blood.

The homepage includes the featured cards in the initial HTML. Projects are rendered from editorial picks at startup. JavaScript still handles the live rotor, interactive chart, clipboard, install tabs, automatic filter submission and the Turnstile and submission lifecycle. The local submission endpoint discards preview submissions. A direct visit without JavaScript supports basic search, reading package details, following links and pagination. Interactive controls still need scripts.

## Size and maintenance

Physical lines including blanks and inline Blood tests, compared to commit `3af1e58`. Counts cover web JS, HTML, partials and CSS excluding vendors, plus the four existing Blood modules touched by this change and three new view modules. Separate test scripts, documentation, manifests and lockfiles are excluded.

| Area | Existing | Prototype | Change |
| --- | ---: | ---: | ---: |
| Application JavaScript | 1,494 | 1,231 | −263 |
| HTML and partials | 100 | 126 | +26 |
| CSS | 1,022 | 1,001 | −21 |
| Blood modules | 520 | 908 | +388 |
| **Total** | **3,136** | **3,266** | **+130** |

HTMX 2.0.11 is vendored with its license. It adds 52,182 bytes before compression. There is no new frontend build step. Blood now declares a direct dependency on the same HTML package version already in the lockfile.

- **Easier** — A search result card lives in one Blood function. Server-side tests can exercise it with fixture data. The browser no longer rebuilds package views from JSON or maintains a full route dispatcher.
- **Harder** — Changing much of the markup now requires recompiling Blood. Some HTML is inside long interpolated strings. Metadata must be escaped at each insertion. A typed template layer would be useful if we promote this.
- **Integration work** — HTMX snapshots the destination of a boosted link during setup. The spinner needs a request hook to follow the latest selected vial. Home also preserves a live canvas across page swaps. The browser tests exercise both cases. History snapshots are disabled to keep form contents and live widget state out of HTMX storage. Back and Forward reuse the initial public markup for the three primary destinations. Other history entries fetch fresh content.
- **Deployment** — Check direct links, history restoration and fragment responses through Cloudflare before rollout. In particular, any shared cache must distinguish the HTML variants or bypass fragment caching. Both versions use a Blood container. Neither the cold-start cost nor production traffic was simulated.

## Mobile navigation

Keep the dark background and base styles active across every route. Changing stylesheet media on navigation caused WebKit to request CSS again and briefly paint the default page. Home and directory selectors now scope overlapping rules to their respective content. The mobile test taps the header links with an iPhone viewport, samples every animation frame and checks for additional CSS requests.

## Browser measurements

The following timing comparison uses prototype commit `8da7d9d`, before the mobile stylesheet fix.

| Metric in ms | Desktop existing | Desktop HTMX | Mobile existing | Mobile HTMX |
| --- | ---: | ---: | ---: | ---: |
| Search LCP on direct entry | 44 | 32 | 856 | 564 |
| Homepage LCP | 44 | 28 | 976 | 936 |
| Live centrifuge ready | 110 | 110 | 2,746 | 2,925 |
| Page two | 20 | 18 | 173 | 183 |
| Search for redis | 16 | 11 | 175 | 184 |
| Open redis | 15 | 14 | 186 | 172 |
| Navigate to Projects | 15 | 14 | 6 | 6 |
| Navigate to Packages | 6 | 4 | 171 | 7 |
| Navigate home (rotor container present) | 16 | 15 | 14 | 8 |

### Why Projects took 198 ms in the first prototype

The original client already had the cards in JavaScript. The first prototype pre-rendered the cards in Blood at startup but fetched the HTML after each click. In five additional throttled mobile runs the median was 201 ms. The browser waited 150 ms for the first byte, spent 36 ms receiving the response, then took about 5 ms to swap the markup. The warm loopback origin took 0.5 ms. The timing components overlap and are separate medians.

Blood now sends inert templates for the remaining top-level destinations with each full entry page. The browser keeps clean copies of Home, unfiltered Packages and Projects in memory until a full reload. Clicking a primary link swaps in the matching markup immediately. No hover or speculative requests are needed. Fresh submission configuration still loads separately. Filtered searches, pagination and package details still use the network. A tab can show the previous snapshot on the three local screens until reloaded after a deployment.

The same five-run test measured **13 ms** after the change with zero Projects page requests. Compressed page and resource totals increased from 80 to 82 KiB on Search and from 111 to 114 KiB on Home compared with the first prototype. The browser suite checks for zero page requests during navigation and Back/Forward and verifies that unsaved project input is discarded.

Eight sample API responses were byte-for-byte identical across both servers, covering discovery, default and filtered searches, authors, package details, a specific version and release history.

These are local Chrome medians from three fresh browser contexts per build, route and profile, 24 navigations total. Test order alternates between builds. Both warm Blood servers have the same snapshot and an identical loopback Brotli proxy. Desktop uses 1440 × 900 without throttling. Simulated mobile uses 390 × 844, DPR 3, 4× CPU throttling, 150 ms latency and 1.6 Mbps download. This uses a desktop GPU. Small differences under one frame are inconclusive.

LCP measures the largest painted element on direct entry. Scene readiness is the first canvas marked ready. Warm interactions are measured from a scripted action to the first animation frame with the expected DOM. They exclude user think time. The benchmark also reports DOM insertion time separately from paint and main-document resource bytes that exclude worker imports.

The direct-load benefit comes from returning populated HTML with the first response. HTMX handles subsequent navigation. These measurements compare the two complete implementations and do not isolate the library's cost.

## Reproduce

Use a second checkout of `3af1e58` for the baseline. In each checkout run `blood pkg fetch` and `blood build -o bank` with Blood 0.0.25. Serve the baseline with `./bank serve 4194` and the prototype with `./bank serve 4197`, each from its own checkout. Install the locked npm dependencies, Playwright Chromium, Playwright WebKit and local Chrome. In the prototype checkout run

```sh
blood test
blood test --release --guard
blood check
blood lint --dead --entry bank.main
./bank verify
BANK_URL=http://127.0.0.1:4197 node tests/cloudflare.mjs
BANK_URL=http://127.0.0.1:4197 node tests/browser.mjs
GITHUB_ACTIONS=true BANK_URL=http://127.0.0.1:4197 node tests/browser.mjs
BANK_URL=http://127.0.0.1:4197 node tests/mobile-navigation.mjs
node tests/compare-htmx.mjs 4194 4197 3
```
