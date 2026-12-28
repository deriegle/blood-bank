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
const terminal = (folder) =>
  `curl -fsS --create-dirs --no-clobber ${origin}/SKILL.md -o ${folder}/skills/blood-bank/SKILL.md`
const copy = (text, label = 'Copy prompt', style = '') =>
  `<button class="btn ${style}" data-copy="${esc(text)}">${icon('copy', 16)}${label}</button>`
const block = (text) => `<div class="block"><code>${esc(text)}</code>${copy(text, 'Copy')}</div>`
const search = () =>
  `<div class="search">${icon('search', 23)}<input id="search" type="search" autocomplete="off" aria-label="Search packages" placeholder="Search packages…" value="${esc(query)}"><kbd>/</kbd></div>`
function promptBox(text) {
  const highlighted = esc(text).replace(esc(origin + '/SKILL.md'), '<span>$&</span>')
  return `${copy(text, 'Copy')}<code>${highlighted}</code>`
}
const agentBar = () => `
 <aside class="agent">
  <div class="setup-head">
   <div class="setup-tabs" role="group" aria-label="Setup method">
    <button data-mode="agent" aria-pressed="true">Agent</button>
    <button data-mode="terminal" aria-pressed="false">Terminal</button>
   </div>
   <a href="#/agents">View skill ↗</a>
  </div>
  <div class="setup-box">${promptBox(prompt)}</div>
  <p class="setup-tip">Paste into Claude Code or Codex.</p>
  <div class="setup-target" hidden>
   <select aria-label="Install skill for"><option value=".claude">Claude Code</option><option value=".agents">Codex</option></select>
   <span>Run from your project root.</span>
  </div>
 </aside>`

function setSetupMode(panel, mode) {
  const isAgent = mode === 'agent'
  for (const tab of panel.querySelectorAll('[data-mode]')) {
    tab.setAttribute('aria-pressed', String(tab.dataset.mode === mode))
  }
  panel.querySelector('.setup-tip').hidden = !isAgent
  panel.querySelector('.setup-target').hidden = isAgent
  const text = isAgent ? prompt : terminal(panel.querySelector('select').value)
  panel.querySelector('.setup-box').innerHTML = promptBox(text)
}
document.addEventListener('change', (e) => {
  if (e.target.matches('.setup-target select')) setSetupMode(e.target.closest('.agent'), 'terminal')
})
const featured = [
  'http',
  'redis',
  'ui',
  'csv',
  'mcp',
  'image',
  'pg',
  'regex',
  'git',
  'svg',
  'tui',
  'bsqlite',
]
const priority = (p) => (featured.includes(p.name) ? featured.indexOf(p.name) : 999)
const route = (p) => '#/package/' + p.id
let catalog,
  packages,
  query = '',
  category = '',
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
  const categories = [...new Set(packages.map((p) => p.category).filter(Boolean))].sort()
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
 <label><select id="sort" aria-label="Sort packages">${options(
   [
     ['featured', 'Featured'],
     ['az', 'Name A–Z'],
     ['za', 'Name Z–A'],
     ['deps', 'Most dependencies'],
   ],
   sort,
 )}</select></label></div>
 <div id="cards"></div><div class="pages"></div></section>`,
  )
  document.querySelector('#search').oninput = (e) => {
    query = e.target.value
    page = 1
    results()
    if (home && query && window.innerHeight < 800)
      e.target.closest('.search').scrollIntoView({ block: 'start' })
  }
  document.querySelector('#search').onkeydown = (e) => {
    if (e.key === 'Enter') {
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
  document.querySelector('#sort').onchange = (e) => {
    sort = e.target.value
    page = 1
    results()
  }
  results()
}
function results() {
  const words = query.toLowerCase().trim().split(/\s+/)
  const matches = packages.filter(
    (p) =>
      (!category || p.category === category) &&
      words.every((w) =>
        [p.name, p.description, p.category, p.repo].join(' ').toLowerCase().includes(w),
      ),
  )
  const score = (p) =>
    p.name === query.trim().toLowerCase()
      ? -2
      : query.trim() && p.name.startsWith(words[0])
        ? -1
        : priority(p)
  matches.sort(
    (a, b) =>
      (sort === 'featured'
        ? score(a) - score(b)
        : sort === 'deps'
          ? b.versions[0].dependencies.length - a.versions[0].dependencies.length
          : 0) || (sort === 'za' ? -1 : 1) * a.name.localeCompare(b.name),
  )
  const start = (page - 1) * 12
  document.querySelector('#heading').innerHTML =
    `${query.trim() ? 'Search results' : 'Explore packages'} <small aria-live="polite">${matches.length}</small>`
  document.querySelector('#cards').innerHTML =
    matches
      .slice(start, start + 12)
      .map(
        (p) =>
          `<a class="card" href="${route(p)}"><div>${mark(p)}<h3>${esc(p.name)}</h3><code>${esc(p.versions[0].tag)}</code></div>
 <p>${esc(p.description || p.path)}</p><div class="meta">${esc(p.category || 'Other')}<span>→</span></div></a>`,
      )
      .join('') ||
    '<div class="empty"><h3>No packages found</h3><p>Try another keyword or broaden the category.</p><button class="btn" data-query="">Clear filters</button></div>'
  document.querySelector('.pages').innerHTML =
    matches.length <= 12
      ? ''
      : `<button class="btn" data-page="-1" ${page === 1 ? 'disabled' : ''}>← Previous</button>Page ${page} of ${Math.ceil(matches.length / 12)}<button class="btn" data-page="1" ${start + 12 >= matches.length ? 'disabled' : ''}>Next →</button>`
}
function detail(p, tag) {
  const v = tag ? p.versions.find((v) => v.tag === tag) : p.versions[0]
  if (!v) return missing()
  const base = 'https://github.com/' + p.repo
  const folder = p.path ? '/' + p.path : ''
  const evidence = base + '/blob/' + v.sha + folder + '/package.blood'
  const usedBy = packages.filter(
    (x) =>
      x.versions.some((t) => t.tag === v.tag && t.dependencies.includes(p.name)) &&
      x.repo === p.repo,
  )
  const command = p.official
    ? 'blood pkg add ' + p.name
    : 'blood pkg add github:' + p.repo + '@' + v.sha + (p.path ? ' --path ' + p.path : '')
  const deps = v.dependencies
    .map((d) => {
      const target = packages.find(
        (x) => x.name === d && x.repo === p.repo && x.versions.some((t) => t.tag === v.tag),
      )
      return target
        ? `<a class="chip" href="${route(target)}/${encodeURIComponent(v.tag)}">${esc(d)} ↗</a>`
        : `<code class="chip">${esc(d)}</code>`
    })
    .join('')
  document.title = p.name + ' · Blood Bank'
  main.innerHTML = `<article><a class="back" href="#/packages">← Packages</a>
 <div class="title">${mark(p)}<h1>${esc(p.name)}</h1><label><select aria-label="Version" id="version">${options(
   p.versions.map((x) => [x.tag, x.tag]),
   v.tag,
 )}</select></label></div>
 <p class="lead">${esc(p.description)}</p>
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
 <h3>Package source</h3><a href="${base}/tree/${v.sha}${folder}">${esc(p.repo)} ↗</a><p>${esc(p.path || 'Repository root')}</p>
 <dl><dt>Repository stars</dt><dd>☆ ${p.stars.toLocaleString('en-US')}</dd><dt>Commit</dt><dd><a href="${base}/commit/${v.sha}">${v.sha.slice(0, 8)} ↗</a></dd><dt>Versions</dt><dd>${p.versions.length}</dd></dl>
 ${v.release_url ? `<a href="${base}/releases/tag/${encodeURIComponent(v.tag)}">Release notes ↗</a><br>` : ''}
 <a href="${evidence}">package.blood ↗</a><br><a href="/api/v1/packages/${p.id}.json">View JSON ↗</a>
 </aside></div></article>${agentBar()}`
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
 <h2>Connect an MCP client</h2><p>Download and review the <a href="/mcp/server.mjs" download>read-only MCP server</a>. With Node.js 22 or later installed, replace the path in this client configuration with the absolute path to your copy.</p>
 ${block(JSON.stringify({ mcpServers: { 'blood-bank': { command: 'node', args: ['/absolute/path/to/server.mjs', '--url', origin + '/api/v1/index.json'] } } }, null, 2))}
 <p>Use <code>search_packages</code>, <code>get_package</code>, <code>list_versions</code> and <code>get_version</code>. For offline access, save the <a href="/api/v1/index.json">catalog</a> and replace <code>--url</code> and its URL with <code>--file</code> and the local file path.</p></article>`
}
function api() {
  const example = (packages.find((p) => p.name === 'redis') || packages[0]).id
  main.innerHTML = `<article class="docs"><h1>Catalog API</h1><p class="lead">Read the same public JSON snapshot as the website. No API key required.</p>
 <h2>Current snapshot</h2><p>${packages.length} packages · Indexed ${esc(new Date(catalog.generated_at).toUTCString())}</p>
 <p>This edition covers packages from the Blood repository. Stars belong to the whole repository. Tags identify revisions where a manifest was found.</p>
 ${[
   ['index', 'All packages'],
   ['packages/' + example, 'One package'],
   ['versions/' + example, 'Version history'],
 ]
   .map(
     ([path, title]) =>
       `<h2>${title}</h2><a href="/api/v1/${path}.json">GET /api/v1/${path}.json ↗</a>${block('curl -fsSL ' + origin + '/api/v1/' + path + '.json')}`,
   )
   .join('')}
 <p>Use IDs from the index. Compare <code>snapshot_id</code> across files and refresh if they differ. Filter results locally. See <a href="#/agents">agent setup</a> for MCP access.</p></article>`
}
function missing() {
  main.innerHTML =
    '<article><h1>Page not found</h1><a class="back" href="#/packages">Browse packages →</a></article>'
}
function render() {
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
  } else if (path === 'api') api()
  else if (path === 'package' && packages.some((p) => p.id === id)) {
    try {
      detail(
        packages.find((p) => p.id === id),
        tag && decodeURIComponent(tag),
      )
    } catch {
      missing()
    }
  } else missing()
  window.scrollTo(0, 0)
}
document.addEventListener('click', async (e) => {
  if (e.target.closest('.logo')) {
    query = category = ''
    page = 1
    sort = 'featured'
    if (location.hash === '#/') render()
  }
  const button = e.target.closest('button')
  if (!button) return
  if (button.dataset.mode) return setSetupMode(button.closest('.agent'), button.dataset.mode)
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
try {
  const response = await fetch('/api/v1/index.json')
  if (!response.ok) throw Error('Catalog unavailable')
  catalog = await response.json()
  packages = catalog.packages
  window.addEventListener('hashchange', render)
  render()
} catch {
  main.innerHTML =
    '<article><h2>Unable to load the catalog</h2><p>Check the connection and <a href="">try again</a>.</p></article>'
}
