const main = document.querySelector('main')
const esc = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const prompt = `Install the Blood Bank skill from ${location.origin}/SKILL.md and use it to find Blood packages.`
const icon = (path) =>
  `<svg width="22" height="22" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`
const arrow = icon('<path d="M3 12h17m-7-7 7 7-7 7"/>')
const glyphs = {
  Networking:
    '<circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4.5" ry="10"/><path d="M2 12h20"/>',
  Databases:
    '<ellipse cx="12" cy="6" rx="9" ry="3.5"/><path d="M3 6v12c0 5 18 5 18 0V6M3 12c0 5 18 5 18 0"/>',
  Interfaces: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M2 9h20M9 9v11"/>',
  'Data formats': '<path d="M4 3h12l4 4v14H4Zm5 6h3m-3 4h6m-6 4h6"/>',
  'Graphics, audio and time':
    '<rect x="2" y="3" width="20" height="18" rx="2"/><circle cx="8" cy="9" r="2"/><path d="m2 18 5-4 4 3 6-7 5 6"/>',
  default: '<path d="M12 2 2 7v10l10 5 10-5V7ZM2 7l10 5 10-5m-10 5v10"/>',
}
const search = (q) => `<form role="search" id="finder">
  ${icon('<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>')}
  <input id="search" name="q" aria-label="Search packages" type="search" maxlength="160" autocomplete="off" placeholder="Search Blood packages…" value="${esc(q)}">
  <button aria-label="Search"><span>Search</span>${arrow}</button>
</form>`
const snippet = (text) =>
  `<div class="snippet"><code>${esc(text)}</code><button data-copy="${esc(text)}">${icon('<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V3H3v12h2"/>')}Copy</button></div>`
const packageUrl = (id, tag) =>
  '#/package/' + encodeURIComponent(id) + (tag ? '?version=' + encodeURIComponent(tag) : '')
const cards = (packages) =>
  `<div class="packages">${packages
    .map(
      (p) => `
  <a class="package-link" href="${packageUrl(p.id)}"><div class="badge">${icon(glyphs[p.category] || glyphs.default)}</div>
    <div><h3>${esc(p.name)} <small>${esc(p.latest)}</small></h3>
    <p>${p.official ? '' : 'Community · '}${esc(p.description)}</p></div>${arrow}
  </a>`,
    )
    .join('')}</div>`
const option = (v, selected, label = v) =>
  `<option value="${esc(v)}" ${v === selected ? 'selected' : ''}>${esc(label)}</option>`
let controller, params, timeout
async function read(path, signal) {
  const response = await fetch('/api/v1/' + path, { signal })
  if (!response.ok)
    throw Error(
      response.status === 404 ? 'Package or version not found.' : 'Could not load this page.',
    )
  return response.json()
}
async function home(signal) {
  document.title = 'Blood Bank · Package discovery'
  main.innerHTML = `<section class="hero"><div class="wrap splash">
    <h1>Find your next<br>Blood package.</h1>
    <p><a href="https://blood-lang.org/">Blood ↗</a> is a fast, memory-safe systems language. Explore the packages that bring it to life.</p>
    <img src="./courier.svg" alt="" width="500" height="352">
    ${search('')}
  </div></section>
  <div class="wrap">
    <aside class="agent"><a href="/SKILL.md">Agent skill ↗</a>${snippet(prompt)}</aside>
    <div class="section-title"><h2>Top packages</h2><a href="#/search">Browse all ${arrow}</a></div>
    <div id="picks" aria-live="polite">Loading first-party picks…</div>
  </div>`
  const data = await read('search?sort=featured&per_page=6', signal)
  if (!signal.aborted) document.querySelector('#picks').innerHTML = cards(data.items)
}
async function results(signal) {
  const q = params.get('q') || ''
  document.title = (q || 'Packages') + ' · Blood Bank'
  main.innerHTML = `<section class="hero"><div class="wrap compact">${search(q)}</div></section>
    <section class="wrap inner" id="results" aria-live="polite">Loading results…</section>`
  const data = await read('search?' + params, signal)
  if (signal.aborted) return
  const link = (page) => {
    const next = new URLSearchParams(params)
    next.set('page', page)
    return '#/search?' + esc(next.toString())
  }
  document.querySelector('#results').innerHTML = `
    <h2>${q.trim() ? 'Results for “' + esc(q) + '”' : 'All packages'} <small>${data.total}</small></h2>
    <div class="filters">
    <select id="category" aria-label="Category"><option value="">All categories</option>${data.categories.map((c) => option(c, params.get('category'))).join('')}</select>
    <select id="sort" aria-label="Sort">${[
      ['featured', 'Featured'],
      ['az', 'Name A–Z'],
      ['za', 'Name Z–A'],
      ['stars', 'Repository stars'],
    ]
      .map(([v, l]) => option(v, params.get('sort'), l))
      .join('')}</select>
    <label><input type="checkbox" id="includeThirdParty" ${params.get('includeThirdParty') === 'true' ? 'checked' : ''}> Include third-party packages</label></div>
    ${data.items.length ? cards(data.items) : '<p>No results on this page. Try other keywords or <a href="#/search">clear filters</a>.</p>'}
    ${
      data.total_pages > 1
        ? `<div class="pages">${data.page > 1 ? `<a rel="prev" href="${link(data.page - 1)}">← Previous</a>` : ''}Page ${data.page} of ${data.total_pages}
    ${data.page < data.total_pages ? `<a rel="next" href="${link(data.page + 1)}">Next →</a>` : ''}</div>`
        : ''
    }`
}
async function detail(id, signal) {
  const version = params.get('version') || 'latest'
  const query =
    'packages/' + encodeURIComponent(id) + '.json?version=' + encodeURIComponent(version)
  main.innerHTML = '<div class="wrap inner">Loading package…</div>'
  const { package: p, available_tags, relations } = await read(query, signal)
  if (signal.aborted) return
  const v = p.versions[0]
  const manifest =
    'https://github.com/' +
    p.repo +
    '/blob/' +
    v.sha +
    (p.path ? '/' + p.path : '') +
    '/package.blood'
  const command = p.official
    ? 'blood pkg add ' + p.name
    : 'blood pkg add github:' +
      p.repo +
      '@' +
      v.sha +
      (p.path ? ' --path ' + p.path : '') +
      ' --name ' +
      p.name
  const install = `Install ${p.name} ${v.tag} using “${command}”. ${p.official ? 'Check that the compiler matches ' + v.tag + ' first. ' : ''}Review ${manifest} and ask before granting permissions or changing toolchains. Verify the installation.`
  const related = (label, items) =>
    `<h3>${label}</h3><p class="links">${items.map((x) => (x.id ? `<a href="${packageUrl(x.id, v.tag)}">${esc(x.name)}</a>` : esc(x.name))).join(' ') || 'None indexed'}</p>`
  document.title = p.name + ' · Blood Bank'
  main.innerHTML = `<article class="wrap inner"><a href="#/search">← All packages</a>
    <div class="section-title"><h2>${esc(p.name)}</h2><select aria-label="Version" id="version" data-id="${esc(p.id)}">${available_tags.map((x) => option(x, v.tag)).join('')}</select></div>
    <p>${esc(p.description)}</p>
    <p>${p.official ? 'First-party' : 'Community'} · ${esc(p.repo)} · ${p.stars.toLocaleString()} repository stars · <a href="${esc(manifest)}">Manifest ↗</a></p>
    <h3>Install with your agent</h3>${snippet(install)}
    <h3>Package command</h3>${snippet(command)}
    <p>${p.official ? 'Use the matching Blood compiler for this revision. ' : ''}Review requested grants before accepting them.</p>
    ${p.early ? '<p>This package is marked early in the Blood guide.</p>' : ''}
    <h3>Declared capabilities</h3><p>${v.capabilities_declared ? esc(v.capabilities.join(', ') || 'Empty list') : 'Unspecified'}${v.ffi ? ' · Declares FFI' : ''}</p>
    ${related(
      'Dependencies',
      v.dependencies.map((name) => relations[0].direct.find((x) => x.name === name) || { name }),
    )}
    ${related('Used by', relations[0].usedBy)}
  </article>`
}
function filter(key, value) {
  const next = new URLSearchParams(params)
  if (value) next.set(key, value)
  else next.delete(key)
  next.delete('page')
  location.hash = '#/search?' + next
}
main.addEventListener('submit', (e) => {
  e.preventDefault()
  filter('q', document.querySelector('#search').value.trim())
})
main.addEventListener('change', ({ target: t }) => {
  if (t.id === 'version') location.hash = packageUrl(t.dataset.id, t.value)
  if (t.id === 'includeThirdParty') filter(t.id, t.checked ? 'true' : '')
  if (['sort', 'category'].includes(t.id)) filter(t.id, t.value)
})
main.addEventListener('click', async (e) => {
  const button = e.target.closest('[data-copy]')
  if (!button) return
  try {
    await navigator.clipboard.writeText(button.dataset.copy)
    const notice = document.querySelector('#notice')
    notice.textContent = 'Copied to clipboard'
    clearTimeout(timeout)
    timeout = setTimeout(() => (notice.textContent = ''), 2000)
  } catch {
    const dialog = document.querySelector('dialog')
    dialog.querySelector('textarea').value = button.dataset.copy
    dialog.showModal()
    dialog.querySelector('textarea').select()
  }
})
document.addEventListener('keydown', (e) => {
  if (
    e.key === '/' &&
    !e.metaKey &&
    !e.ctrlKey &&
    !['TEXTAREA', 'INPUT', 'SELECT'].includes(e.target.tagName) &&
    document.querySelector('#search')
  ) {
    e.preventDefault()
    document.querySelector('#search').focus()
  }
})
async function render() {
  controller?.abort()
  controller = new AbortController()
  const { signal } = controller
  const [route, query] = location.hash.slice(1).split('?')
  params = new URLSearchParams(query)
  window.scrollTo(0, 0)
  main.focus({ preventScroll: true })
  try {
    if (route === '/search') await results(signal)
    else if (route?.startsWith('/package/')) await detail(route.slice(9), signal)
    else await home(signal)
  } catch (error) {
    if (signal.aborted) return
    const destination = document.querySelector('#picks,#results') || main
    destination.innerHTML = `<div class="inner">${esc(error.message)} <a href="#/search">Browse all packages</a></div>`
  }
}
window.addEventListener('hashchange', render)
render()
