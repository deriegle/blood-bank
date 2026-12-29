# Blood HTML components

[Vanilla](http://127.0.0.1:4194/) · [Optimized HTMX](http://127.0.0.1:4197/) · [Components](http://127.0.0.1:4201/search)

I recommend the simplified component version. It keeps the optimized HTMX navigation, uses Blood’s existing `html` dependency and adds 146 lines (4.5%) over plain HTMX. That includes three additional inline tests. The main benefit is less manual work when adding or changing views.

## Where changes go

- Vanilla builds the catalog in browser JavaScript using JSON and hash routes. It has the fewest lines and the smallest transfers here. The client owns formatting, escaping and route state.
- [Optimized HTMX](HTMX-PROTOTYPE.md) moves rendering into Blood. Pages share data selection with the API and support direct links. The app assembles markup in strings, with escaping handled at each interpolation.
- This prototype uses the same HTMX routes, JS, CSS and API. The app chooses data and links in pages.blood and package_page.blood. The private functions in [components.blood](components.blood), [icons.blood](icons.blood) and [package_page.blood](package_page.blood) take typed inputs and return `html.Html`. The template escapes plain text and preserves nested components. The app still assembles the document shell.

For example, changing the Official badge once updates cards and publisher details. Adding a field to `Card` requires updating the app's mapping too. Keep one-off page logic in the app. Keep attribute names developer-controlled and pass untrusted values as text, with parsed html.Url values for links. No registry publish or frontend build is needed.

## Three-way comparison

Physical lines including blanks and inline tests, excluding vendors, separate test scripts, docs and manifests. The Blood count covers server, api, browse, details, site, pages, package_page and the components and icons files where present.

| Area | Vanilla 3af1e58 | HTMX 4541992 | Components b09bbf9 |
| --- | ---: | ---: | ---: |
| JavaScript | 1,494 | 1,231 | 1,231 |
| HTML and partials | 100 | 126 | 126 |
| CSS | 1,022 | 991 | 991 |
| Blood app | 520 | 908 | 1,054 |
| Total | 3,136 | 3,256 | 3,402 |

The optimized HTMX views call the manual `esc` helper 45 times. In the component version, typed templates handle escaping and the app explicitly escapes the page title once. The tradeoff is maintaining the mapping from catalog records to typed card inputs.

Compared with the standalone package at `9df0ff7`, moving the functions into the app removes four measured lines. The larger simplification is outside that count. The workspace, path dependency, extra manifest and custom Docker and deployment rules are gone. Full documents and HTMX fragments matched byte for byte across ten routes before and after the move.

## Browser results

Chrome medians in milliseconds unless marked. Three fresh contexts per route, build and profile, rotating build order. All builds used warm local servers and the same Brotli proxy. Mobile simulated 4× CPU slowdown, 150 ms latency and 1.6 Mbps download. Navigation measures action to the first animation frame with the expected DOM. Small differences within a frame are inconclusive. These are local results, with no physical iPhone or production Cloudflare measurements.

| Metric | Vanilla | HTMX | Components |
| --- | ---: | ---: | ---: |
| Desktop search largest contentful paint | 44 | 28 | 32 |
| Desktop home largest contentful paint | 44 | 40 | 44 |
| Mobile search largest contentful paint | 856 | 552 | 552 |
| Mobile home first contentful paint | 536 | 656 | 548 |
| Mobile home largest contentful paint | 980 | 944 | 936 |
| Mobile centrifuge ready | 2,735 | 2,929 | 2,922 |
| Mobile page 2 | 167 | 188 | 191 |
| Mobile search for redis | 177 | 182 | 175 |
| Mobile package detail | 190 | 180 | 178 |
| Mobile Projects → Packages → Home (each click) | 13 / 172 / 15 | 12 / 6 / 8 | 13 / 7 / 8 |
| Search / home transfer (KiB, main context) | 69 / 101 | 82 / 114 | 82 / 114 |

**Mobile layout shift.** 34 of 36 initial loads recorded zero layout shift. One mobile home load in each HTMX build recorded 0.024 CLS. A separate trace of the simplified build showed the search form, centrifuge and controls moving down 24 px around 1.06 seconds after navigation. Inter finished loading around the same time in separate trials, so font swapping is a possible cause. This needs confirmation.

Mobile home first paint ranged from 540 to 660 ms across the HTMX builds, so the difference in their medians is inconclusive.

The centrifuge ready time marks the presence of the ready canvas. The Home navigation time measures when the rotor container appears. Pagination and filtered searches still take a network round trip.

## Repeat locally

Start each build in its own checkout with the same catalog and the ports above, using e.g. `blood build -o bank-local && ./bank-local serve 4201` or a compiled binary with `serve 4201`. From this checkout with Playwright and Chrome installed, run

```sh
node tests/compare-htmx.mjs 4194 4197 3 4201
node tests/compare-render.mjs 4197 4201
```

The second command alternates the two Blood servers with five warmups and 51 samples per route. Times include Node fetch, loopback transport and reading the fragment body. They cannot isolate renderer CPU time.

| Fragment | HTMX median / p95 ms | Components median / p95 ms |
| --- | ---: | ---: |
| Redis search | 0.42 / 0.49 | 0.45 / 0.55 |
| Page 2 | 0.84 / 1.12 | 0.89 / 1.14 |
| Authors A–Z | 0.17 / 0.23 | 0.23 / 0.29 |
| Redis v0.0.24 | 0.14 / 0.19 | 0.16 / 0.20 |
| Projects | 0.10 / 0.13 | 0.10 / 0.15 |
