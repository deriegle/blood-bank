# Blood HTML components

[Vanilla](http://127.0.0.1:4194/) · [Optimized HTMX](http://127.0.0.1:4197/) · [Components](http://127.0.0.1:4201/search)

I would keep the component version for continued development. It preserves the optimized HTMX navigation and gives shared markup an explicit interface. It adds 146 lines to the measured application code and uses the existing Blood html dependency. For a site with very few future UI changes, plain HTMX would be simpler to own.

## Where changes go

- Vanilla builds the catalog in browser JavaScript using JSON and hash routes. It has the fewest lines and the smallest transfers here. The client owns formatting, escaping and route state.
- [Optimized HTMX](HTMX-PROTOTYPE.md) moves rendering into Blood. Pages share data selection with the API and support direct links. The app assembles markup in strings, with escaping handled at each interpolation.
- This prototype uses the same HTMX routes, JS, CSS and API. The app chooses data and links in pages.blood and package_page.blood. The private functions in [components.blood](components.blood), [icons.blood](icons.blood) and [package_page.blood](package_page.blood) take typed inputs and return `html.Html`. The template escapes plain text and preserves nested components. The app still assembles the document shell.

For example, changing the Official badge once updates cards and publisher details. Adding a field to `Card` requires updating the app's mapping too. Keep one-off page logic in the app. Keep attribute names developer-controlled and pass untrusted values as text, with parsed html.Url values for links. No registry publish or frontend build is needed.

## Three-way comparison

Physical lines including blanks and inline tests, excluding vendors, separate test scripts, docs and manifests. The Blood count covers server, api, browse, details, site, pages, package_page and the components and icons files where present.

| Area | Vanilla 3af1e58 | HTMX 4541992 | Components |
| --- | ---: | ---: | ---: |
| JavaScript | 1,494 | 1,231 | 1,231 |
| HTML and partials | 100 | 126 | 126 |
| CSS | 1,022 | 991 | 991 |
| Blood app | 520 | 908 | 1,054 |
| Total | 3,136 | 3,256 | 3,402 |

The timings below were collected with the original component build at `9df0ff7`. After moving the functions into the app, we verified byte-identical full pages and HTMX fragments across ten routes. Timings have not been rerun since the move.

Chrome medians in milliseconds unless marked. Three fresh contexts per route, build and profile, rotating build order. All builds used warm local servers and the same Brotli proxy. Mobile simulated 4× CPU slowdown, 150 ms latency and 1.6 Mbps download. Navigation measures action to the first animation frame with the expected DOM. Small differences within a frame are inconclusive. These are local results, with no physical iPhone or production Cloudflare measurements.

| Metric | Vanilla | HTMX | Components |
| --- | ---: | ---: | ---: |
| Desktop search largest contentful paint | 44 | 28 | 28 |
| Desktop home largest contentful paint | 48 | 28 | 36 |
| Mobile search largest contentful paint | 848 | 552 | 552 |
| Mobile home first contentful paint | 536 | 640 | 640 |
| Mobile home largest contentful paint | 976 | 928 | 944 |
| Mobile centrifuge ready | 2,764 | 2,915 | 2,922 |
| Mobile page 2 | 178 | 191 | 196 |
| Mobile search for redis | 177 | 171 | 177 |
| Mobile package detail | 192 | 180 | 171 |
| Mobile Projects → Packages → Home (each click) | 9 / 172 / 15 | 7 / 6 / 8 | 7 / 6 / 8 |
| Search / home transfer (KiB, main context) | 69 / 101 | 82 / 114 | 82 / 114 |

All runs reported zero cumulative layout shift. The component layer leaves the slower mobile home first paint and centrifuge startup worth investigating. Pagination and filtered searches still take a network round trip.

## Repeat locally

Start each build in its own checkout with the same catalog and the ports above, using e.g. `blood build -o bank-local && ./bank-local serve 4201` or a compiled binary with `serve 4201`. From this checkout with Playwright and Chrome installed, run

```sh
node tests/compare-htmx.mjs 4194 4197 3 4201
node tests/compare-render.mjs 4197 4201
```

The second command alternates the two Blood servers with five warmups and 51 samples per route. Times include Node fetch, loopback transport and reading the fragment body. They cannot isolate renderer CPU time.

| Fragment | HTMX median / p95 ms | Components median / p95 ms |
| --- | ---: | ---: |
| Redis search | 0.42 / 0.49 | 0.44 / 0.57 |
| Page 2 | 0.80 / 0.89 | 0.87 / 0.98 |
| Authors A–Z | 0.17 / 0.27 | 0.23 / 0.41 |
| Redis v0.0.24 | 0.13 / 0.17 | 0.15 / 0.18 |
| Projects | 0.09 / 0.11 | 0.09 / 0.14 |
