const main = document.querySelector('main')
const esc = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const icons = {
  search: '<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V4q0-1-2-1H5Q3 3 3 5v8q0 2 2 2"/>',
  terminal: '<path d="m4 5 7 7-7 7m9-1h7"/>',
  cube: '<path d="m12 2 9 5v10l-9 5-9-5V7zm0 20V12L3 7m9 5 9-5M7.5 4.5l9 5"/>',
  net: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  db: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0"/>',
  code: '<path d="m7 6-6 6 6 6m10-12 6 6-6 6M14 4l-4 16"/>',
  ui: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 9v11"/>',
  image:
    '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m4 19 6-5 3 2 5-6 3 4"/>',
  graph:
    '<circle cx="5" cy="6" r="3"/><circle cx="19" cy="9" r="3"/><circle cx="10" cy="19" r="3"/><path d="m8 7 8 1M6 9l3 7m3 1 5-6"/>',
  lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  filter:
    '<path d="M3 7h3m4 0h11M3 17h11m4 0h3"/><circle cx="8" cy="7" r="2"/><circle cx="16" cy="17" r="2"/>',
  layers: '<path d="m12 3 10 5-10 5L2 8zm-10 9 10 5 10-5M2 16l10 5 10-5"/>',
}
const icon = (name, size = 20) =>
  `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">${icons[name]}</svg>`
const byCategory = {
  Networking: 'net',
  Databases: 'db',
  Interfaces: 'ui',
  'Systems and testing': 'terminal',
  'Text and search': 'search',
  'Graphics, audio and time': 'image',
  'Data formats': 'code',
  'Collections and numbers': 'graph',
  Cryptography: 'lock',
  'Compression and archives': 'layers',
}
const mark = (p) => `<span class="mark">${icon(byCategory[p.category] || 'cube', 24)}</span>`
const origin = location.origin
const prompt = `Install the Blood Bank skill from ${origin}/SKILL.md and use it to find Blood packages.`
const copy = (text, label = 'Copy prompt', style = '') =>
  `<button class="btn ${style}" data-copy="${esc(text)}">${icon('copy', 16)}${label}</button>`
const block = (text) => `<div class="block"><code>${esc(text)}</code>${copy(text, 'Copy')}</div>`
const search = () =>
  `<div class="search">${icon('search', 23)}<input id="search" type="search" maxlength="160" autocomplete="off" aria-label="Search packages" placeholder="Search packages…" value="${esc(query)}"><kbd>/</kbd></div>`
function promptBox(text) {
  const highlighted = esc(text).replace(esc(origin + '/SKILL.md'), '<span>$&</span>')
  return `${copy(text, 'Copy')}<code>${highlighted}</code>`
}
const agentBar = (text = prompt, title = 'Search with your agent') => `
 <aside class="agent">
  <div class="setup-head">
   <strong>${esc(title)}</strong>
   <a href="#/agents">View skill ↗</a>
  </div>
  <div class="setup-box">${promptBox(text)}</div>
 </aside>`

const route = (p) => '#/package/' + p.id
let categories = [],
  active,
  debounce,
  query = '',
  category = '',
  includeThirdParty = false,
  sort = 'featured',
  page = 1,
  timer
const options = (values, current) =>
  values
    .map(
      ([key, label]) =>
        `<option value="${esc(key)}" ${key === current ? 'selected' : ''}>${esc(label)}</option>`,
    )
    .join('')
function browser(home) {
  main.innerHTML = home
    ? `<section class="hero">
 <div><h1>The package index<br>for <em>Blood.</em></h1>
 ${search()}<div class="ideas">Try ${['http', 'redis', 'ui', 'jsonrpc'].map((v) => `<button data-query="${v}">${v}</button>`).join('')}</div></div>
 <img src="/stack.svg" width="530" height="370" alt=""></section>${agentBar()}`
    : `<section class="intro"><h1>Packages</h1>${search()}</section>`
  main.insertAdjacentHTML(
    'beforeend',
    `<section id="browse"><div class="toolbar">
 <h2 id="heading"></h2>
 <label>${icon('filter', 16)}<select id="category" aria-label="Category">${options([['', 'All categories'], ...categories.map((c) => [c, c])], category)}</select></label>
 <label class="third-party"><input type="checkbox" id="includeThirdParty" ${includeThirdParty ? 'checked' : ''}>Include third-party packages</label>
 <label><select id="sort" aria-label="Sort packages">${options(
   [
     ['featured', 'Featured'],
     ['az', 'Name A–Z'],
     ['za', 'Name Z–A'],
     ['deps', 'Most dependencies'],
     ['stars', 'Most repository stars'],
   ],
   sort,
 )}</select></label></div>
 <div id="cards"></div><div class="pages"></div></section>`,
  )
  document.querySelector('#search').oninput = (e) => {
    query = e.target.value
    page = 1
    results(180)
    if (home && query && window.innerHeight < 800)
      e.target.closest('.search').scrollIntoView({ block: 'start' })
  }
  document.querySelector('#search').onkeydown = async (e) => {
    if (e.key === 'Enter') {
      if (!(await results())) return
      const first = document.querySelector('.card')
      if (first && !document.querySelector('.card + .card')) location.hash = first.hash
      else {
        document.querySelector('#browse').scrollIntoView()
        first?.focus({ preventScroll: true })
      }
    }
  }
  document.querySelector('#category').onchange = (e) => {
    category = e.target.value
    page = 1
    results()
  }
  document.querySelector('#includeThirdParty').onchange = (e) => {
    includeThirdParty = e.target.checked
    page = 1
    results()
  }
  document.querySelector('#sort').onchange = (e) => {
    sort = e.target.value
    page = 1
    results()
  }
  results()
}
function results(delay = 0) {
  clearTimeout(debounce)
  active?.abort()
  const controller = (active = new AbortController())
  const cards = document.querySelector('#cards')
  cards.setAttribute('aria-busy', 'true')
  const params = new URLSearchParams({ q: query, category, sort, page })
  if (includeThirdParty) params.set('includeThirdParty', 'true')
  async function load() {
    try {
      const response = await fetch('/api/v1/search?' + params, { signal: controller.signal })
      if (!response.ok) throw Error()
      const data = await response.json()
      if (controller.signal.aborted) return false
      categories = data.categories
      document.querySelector('#category').innerHTML = options(
        [['', 'All categories'], ...categories.map((c) => [c, c])],
        category,
      )
      showResults(data)
      return true
    } catch {
      if (!controller.signal.aborted) {
        cards.innerHTML =
          '<div class="empty">Search unavailable. <button class="btn" data-retry>Retry</button></div>'
        document.querySelector('.pages').innerHTML = ''
      }
      return false
    } finally {
      if (!controller.signal.aborted) cards.removeAttribute('aria-busy')
    }
  }
  if (delay) debounce = setTimeout(load, delay)
  else return load()
}
function showResults({ items, total, total_pages }) {
  document.querySelector('#heading').innerHTML =
    `${query.trim() ? 'Search results' : 'Explore packages'} <small aria-live="polite">${total}</small>`
  document.querySelector('#cards').innerHTML =
    items
      .map(
        (p) =>
          `<a class="card" href="${route(p)}"><div>${mark(p)}<h3>${esc(p.name)}</h3><code>${esc(p.latest)}</code></div>
 <p>${esc(p.description || p.path)}</p><div class="meta">${esc(p.category || 'Other')}${p.official ? '' : ' · Community'}<span>→</span></div></a>`,
      )
      .join('') ||
    '<div class="empty"><h3>No packages found</h3><p>Try another keyword or broaden the category.</p><button class="btn" data-query="">Clear filters</button></div>'
  document.querySelector('.pages').innerHTML =
    total_pages <= 1
      ? ''
      : `<button class="btn" data-page="-1" ${page === 1 ? 'disabled' : ''}>← Previous</button>Page ${page} of ${total_pages}<button class="btn" data-page="1" ${page >= total_pages ? 'disabled' : ''}>Next →</button>`
}
function detail({ package: p, relations, available_tags }) {
  const v = p.versions[0]
  if (!v) return missing()
  const base = 'https://github.com/' + p.repo
  const folder = p.path ? '/' + p.path : ''
  const evidence = base + '/blob/' + v.sha + folder + '/package.blood'
  const { direct, usedBy } = relations.find((r) => r.tag === v.tag)
  const command = p.official
    ? 'blood pkg add ' + p.name
    : 'blood pkg add github:' +
      p.repo +
      '@' +
      v.sha +
      (p.path ? ' --path ' + p.path : '') +
      ' --name ' +
      p.name
  const install = `Install ${p.name} ${v.tag} from ${p.repo} in this Blood project using “${command}”. ${p.official ? 'Check that the project uses Blood ' + v.tag.replace(/^v/, '') + ' first. Ask before changing the toolchain. ' : ''}Review ${evidence} and ask before granting permissions. Verify the project after installation.`
  const deps = v.dependencies
    .map((d) => {
      const target = direct.find((x) => x.name === d)
      return target
        ? `<a class="chip" href="${route(target)}/${encodeURIComponent(v.tag)}">${esc(d)} ↗</a>`
        : `<code class="chip">${esc(d)}</code>`
    })
    .join('')
  document.title = p.name + ' · Blood Bank'
  main.innerHTML = `<article><a class="back" href="#/packages">← Packages</a>
 <div class="title">${mark(p)}<h1>${esc(p.name)}</h1><label><select aria-label="Version" id="version">${options(
   available_tags.map((tag) => [tag, tag]),
   v.tag,
 )}</select></label></div>
 <p class="lead">${esc(p.description)}</p>
 ${agentBar(install, 'Install with your agent')}
 <div class="columns"><section>
 <h2>Install</h2>${block(command)}
 <p>${p.official ? 'Official packages follow your compiler version. Use Blood ' + esc(v.tag.replace(/^v/, '')) + ' for this revision. ' : ''}Review any requested grants before accepting them.</p>
 ${p.early ? '<p class="warning">Blood marks this package as early. Its API may change.</p>' : ''}
 ${['bls', 'jwt', 'kzg', 'merkle', 'secp256k1', 'tls', 'tls.io', 'http.tls', 'redis'].includes(p.name) ? '<p class="warning">Blood cryptography and TLS are unaudited. Avoid production use of these features.</p>' : ''}
 <h2>Dependencies <small>${v.dependencies.length}</small></h2><div class="chips">${deps || 'No direct dependencies listed.'}</div>
 <h2>Used by <small>${usedBy.length}</small></h2>
 <div class="chips">${usedBy.map((x) => `<a class="chip" href="${route(x)}/${encodeURIComponent(v.tag)}">${esc(x.name)} ↗</a>`).join('') || 'No direct dependents indexed for this revision.'}</div>
 <h2>Declared capabilities</h2><p>${v.capabilities_declared === false ? 'Unspecified. The manifest does not restrict host access.' : esc(v.capabilities.join(', ') || 'No explicit capabilities listed.')}</p>
 <p>${v.ffi ? 'This manifest declares a foreign function interface (FFI). ' : ''}Check the <a href="${evidence}">manifest ↗</a> for transitive grants and native access.</p>
 </section><aside class="panel">
 <h3>${p.official ? 'First-party' : 'Community'} package</h3><a href="${base}/tree/${v.sha}${folder}">${esc(p.repo)} ↗</a><p>${esc(p.path || 'Repository root')}</p>
 <dl><dt>Repository stars</dt><dd>☆ ${p.stars.toLocaleString('en-US')}</dd><dt>Commit</dt><dd><a href="${base}/commit/${v.sha}">${v.sha.slice(0, 8)} ↗</a></dd><dt>Versions</dt><dd>${available_tags.length}</dd></dl>
 ${v.release_url ? `<a href="${base}/releases/tag/${encodeURIComponent(v.tag)}">Release notes ↗</a><br>` : ''}
 <a href="${evidence}">package.blood ↗</a><br><a href="/api/v1/packages/${p.id}.json?version=${encodeURIComponent(v.tag)}">View JSON ↗</a>
 </aside></div></article>`
  document.querySelector('#version').onchange = (e) => {
    location.hash = route(p) + '/' + encodeURIComponent(e.target.value)
  }
}
function agents() {
  main.innerHTML = `<article class="docs"><h1>Blood Bank for agents</h1>
 <p class="lead">Give Claude Code or Codex a searchable index of Blood packages, with sources for each revision.</p>
 <h2>Install the skill</h2><p>Copy this prompt into your coding agent from a trusted project. Review the <a href="/SKILL.md">skill file ↗</a> before installing.</p>
 ${block(prompt)}
 <details><summary>Preview SKILL.md</summary><pre id="skill-preview">Loading…</pre></details>
 <h2>Try a question</h2>${block('Compare Redis and PostgreSQL support in Blood. Show each package’s dependencies and link to the versioned manifests.')}
</article>`
}
function api(data) {
  const paths = [
    ['/api/discovery', 'Discover the API'],
    [
      data.endpoints.search.path + '?q=http&includeThirdParty=true&min_stars=100&page=1',
      'Search packages',
    ],
    [data.endpoints.package.path.replace('{id}', 'redis') + '?version=v0.0.25', 'Package details'],
    [data.endpoints.versions.path.replace('{id}', 'redis'), 'Version history'],
  ]
  main.innerHTML = `<article class="docs"><h1>Package API</h1>
  <p class="lead">Find packages and inspect their releases. No API key required.</p>
  <p>${data.package_count} packages · Indexed ${esc(new Date(data.generated_at).toUTCString())}</p>
  ${paths
    .map(
      ([
        path,
        title,
      ]) => `<h2>${title}</h2><a href="${esc(path)}">GET ${esc(path)} ↗</a>${block('curl -fsS "' + origin + path + '"')}
  ${title === 'Search packages' ? '<p>Use <code>q</code> for keywords and <code>category</code> for an exact category. Filter by <code>repo</code> (owner/repository) or <code>min_stars</code> (inclusive repository stars). Search defaults to official packages. Add <code>includeThirdParty=true</code> to include community packages as well. Set <code>early</code> or <code>ffi</code> to true or false. FFI uses the latest indexed manifest. Sort by <code>featured</code>, <code>az</code>, <code>za</code>, <code>stars</code> or <code>deps</code>.</p><p> Pages start at 1, with 12 results by default and a maximum of 25. Follow <code>total_pages</code> for more results.</p>' : title === 'Package details' ? '<p>Set <code>version</code> to an exact tag, a release number like 0.0.25, or <code>latest</code>. Omit it for all revisions. An unknown version returns 404.</p>' : ''}`,
    )
    .join('')}
  <p>Use the package ID from a search result. Compare <code>snapshot_id</code> across requests to check freshness. Explore the API with the <a href="#/agents">Blood Bank skill</a>.</p></article>`
}
async function loadPage(path, show) {
  const controller = (active = new AbortController())
  main.innerHTML = '<p>Loading…</p>'
  try {
    const response = await fetch(path, { signal: controller.signal })
    if (controller.signal.aborted) return
    if (response.status === 404) return missing()
    if (!response.ok) throw Error()
    const data = await response.json()
    if (!controller.signal.aborted) show(data)
  } catch {
    if (!controller.signal.aborted)
      main.innerHTML =
        '<article>Unable to load data. <button class="btn" data-retry>Retry</button></article>'
  }
}
function missing() {
  main.innerHTML =
    '<article><h1>Page not found</h1><a class="back" href="#/packages">Browse packages →</a></article>'
}
function render() {
  active?.abort()
  clearTimeout(debounce)
  const [, path, id, tag] = location.hash.split('/')
  document.title = 'Blood Bank — Blood package index'
  document
    .querySelectorAll('nav a')
    .forEach((a) =>
      a.classList.toggle('active', a.hash === '#/' + (path === 'package' ? 'packages' : path)),
    )
  if (!path || path === 'packages') browser(!path)
  else if (path === 'agents') {
    agents()
    const preview = document.querySelector('#skill-preview')
    fetch('/SKILL.md')
      .then((r) => {
        if (!r.ok) throw Error()
        return r.text()
      })
      .then((raw) => (preview.textContent = raw))
      .catch(() => (preview.textContent = 'The skill is currently unavailable.'))
  } else if (path === 'api') loadPage('/api/discovery', api)
  else if (path === 'package' && /^[a-zA-Z0-9_-][a-zA-Z0-9._-]*$/.test(id || '')) {
    try {
      const revision = tag ? decodeURIComponent(tag) : 'latest'
      loadPage('/api/v1/packages/' + id + '.json?version=' + encodeURIComponent(revision), detail)
    } catch {
      missing()
    }
  } else missing()
  window.scrollTo(0, 0)
}
document.addEventListener('click', async (e) => {
  if (e.target.closest('.logo')) {
    query = category = ''
    includeThirdParty = false
    page = 1
    sort = 'featured'
    if (location.hash === '#/') render()
  }
  const button = e.target.closest('button')
  if (!button) return
  if (button.hasAttribute('data-retry')) return render()
  const { copy: text, query: q, page: delta } = button.dataset
  if (text) {
    try {
      await navigator.clipboard.writeText(text)
      const toast = document.querySelector('#toast')
      toast.textContent = 'Copied to clipboard'
      clearTimeout(timer)
      timer = setTimeout(() => (toast.textContent = ''), 2200)
    } catch {
      const dialog = document.querySelector('dialog')
      dialog.querySelector('textarea').value = text
      dialog.showModal()
      dialog.querySelector('textarea').select()
    }
  }
  if (q !== undefined) {
    document.querySelector('#search').value = query = q
    document.querySelector('#category').value = category = ''
    document.querySelector('#includeThirdParty').checked = includeThirdParty = false
    page = 1
    results()
    document.querySelector('#search').focus()
  }
  if (delta) {
    page += Number(delta)
    results()
  }
  if (delta || q) document.querySelector('#browse').scrollIntoView()
})
document.addEventListener('keydown', (e) => {
  if (
    e.key === '/' &&
    !e.metaKey &&
    !e.ctrlKey &&
    !e.altKey &&
    !['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)
  ) {
    e.preventDefault()
    if (document.querySelector('#search')) return document.querySelector('#search').focus()
    location.hash = '#/packages'
    setTimeout(() => document.querySelector('#search')?.focus(), 0)
  }
})
window.addEventListener('hashchange', render)
render()
