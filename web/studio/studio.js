import { printCells } from './illustration.js'

const main = document.querySelector('main')
const escape = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const fragment = (value) => encodeURIComponent(value)
const skillURL = location.origin + '/SKILL.md'
const setup = `Install the Blood Bank skill from ${skillURL} and use it to find Blood packages.`
const icon = (name) => {
  const drawings = {
    copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5V3H4v13h1"/>',
    arrow: '<path d="M3 12h18m-8-8 8 8-8 8"/>',
    search: '<circle cx="10" cy="10" r="7.5"/><path d="m16 16 6 6"/>',
    http: '<circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4" ry="10"/><path d="M2 12h20"/>',
    redis: '<path d="m2 7 10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5"/>',
    ui: '<rect x="2" y="3" width="20" height="18" rx="1"/><path d="M2 9h20M9 9v12"/>',
    csv: '<rect x="3" y="3" width="18" height="18" rx="1"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
    grpc: '<circle cx="5" cy="12" r="3"/><circle cx="19" cy="5" r="3"/><circle cx="19" cy="19" r="3"/><path d="m8 11 8-5m-8 7 8 5"/>',
    image:
      '<rect x="2" y="3" width="20" height="18" rx="2"/><circle cx="8" cy="9" r="2"/><path d="m2 19 5-5 3 3 7-8 5 6"/>',
    box: '<path d="m12 2 10 5v10l-10 5-10-5V7Zm0 20V12L2 7m10 5 10-5"/>',
  }
  return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${drawings[name] || drawings.box}</svg>`
}
const route = (id, tag) => '#/package/' + fragment(id) + (tag ? '?version=' + fragment(tag) : '')
const search = (query = '') => `<form role="search">${icon('search')}
  <input id="search" type="search" placeholder="Search packages" value="${escape(query)}" aria-label="Search packages" autocomplete="off" maxlength="160">
  <kbd>/</kbd><button aria-label="Search">${icon('arrow')}</button></form>`
const copy = (value, name) => `<section class="prompt">
  <div><h2>${escape(name)}</h2><button data-copy="${escape(value)}">${icon('copy')}<span>Copy</span></button></div>
  <code>${escape(value).replace(escape(skillURL), '<strong>$&</strong>')}</code>
</section>`
function items(packages) {
  return packages
    .map(
      (p) => `<a class="package-link" href="${route(p.id)}">
    <span class="symbol">${icon(p.id)}</span>
    <div><h3>${escape(p.name)}</h3><small>${escape(p.latest)}</small>
    <p>${escape(p.description || p.path)}${p.official ? '' : ' · ' + escape(p.repo)}</p></div>
    ${icon('arrow')}</a>`,
    )
    .join('')
}
const cellLayout = new ResizeObserver((entries) => {
  for (const { target } of entries) if (target.clientWidth) printCells(target)
})
function home() {
  main.innerHTML = `<div class="hero">
    <div>
      <div class="overline">Package directory</div>
      <h1>Build with <em>Blood.</em></h1>
      <p>Blood is a systems programming language with typed effects, ownership and built-in verification. <a href="https://blood-lang.org/">Learn more ↗</a></p>
      ${search()}
    </div>
    <canvas aria-hidden="true" width="500" height="360"></canvas>
  </div>
  ${copy(setup, 'Search with your agent')}
  <section><div class="section-head"><div><h2>Featured packages</h2><span class="tag">First-party</span></div><a href="#/search">Browse all ${icon('arrow')}</a></div>
    <div class="grid" id="picks">Loading packages…</div></section>`
  const picks = document.querySelector('#picks')
  cellLayout.observe(main.querySelector('canvas'))
  get('/api/v1/search?sort=featured&per_page=6', picks, (data) => {
    picks.innerHTML = items(data.items)
  })
}
const option = (v, label, selected) =>
  `<option value="${escape(v)}" ${v === selected ? 'selected' : ''}>${escape(label)}</option>`
function searchPage(params) {
  const query = params.get('q') || ''
  document.title = (query || 'Packages') + ' — Blood Bank'
  main.innerHTML = `<section class="inside"><a href="#/">← Home</a>
    <h1>${query ? 'Search results' : 'All packages'}</h1>
    ${search(query)}
    <div class="filters">
      <label><input type="checkbox" id="includeThirdParty" ${params.get('includeThirdParty') === 'true' ? 'checked' : ''}>Include third-party packages</label>
      <select aria-label="Category" id="category"><option value="">All categories</option></select>
      <select aria-label="Sort" id="sort">${[
        ['featured', 'Featured'],
        ['az', 'Name A–Z'],
        ['za', 'Name Z–A'],
        ['stars', 'Most repository stars'],
        ['deps', 'Most dependencies'],
      ]
        .map(([k, v]) => option(k, v, params.get('sort')))
        .join('')}</select>
    </div>
    <div id="matches" aria-live="polite">Searching…</div></section>`
  const matches = main.querySelector('#matches')
  get('/api/v1/search?' + params, matches, (data) => {
    main
      .querySelector('#category')
      .insertAdjacentHTML(
        'beforeend',
        data.categories.map((c) => option(c, c, params.get('category'))).join(''),
      )
    const pageLink = (n) => {
      const next = new URLSearchParams(params)
      next.set('page', n)
      return '#/search?' + escape(next)
    }
    matches.innerHTML = `<p>${data.total} ${data.total === 1 ? 'package' : 'packages'} found</p>
      ${data.items.length ? `<div class="grid">${items(data.items)}</div>` : '<div class="empty">No matches on this page. <a href="#/search">Clear all filters →</a></div>'}
      ${
        data.total_pages > 1
          ? `<nav class="pages" aria-label="Pages">
      ${data.page > 1 ? `<a href="${pageLink(data.page - 1)}" rel="prev">← Previous</a>` : ''}
      <span>Page ${data.page} of ${data.total_pages}</span>
      ${data.page < data.total_pages ? `<a href="${pageLink(data.page + 1)}" rel="next">Next →</a>` : ''}
      </nav>`
          : ''
      }`
  })
}
function detail(id, params) {
  const endpoint =
    '/api/v1/packages/' +
    fragment(id) +
    '.json?version=' +
    fragment(params.get('version') || 'latest')
  main.innerHTML = '<p class="inside">Loading package…</p>'
  get(endpoint, main, ({ package: p, relations, available_tags: tags }) => {
    const v = p.versions[0]
    document.title = p.name + ' — Blood Bank'
    const repo = 'https://github.com/' + p.repo
    const path = p.path ? '/' + p.path : ''
    const file = repo + '/blob/' + v.sha + path + '/package.blood'
    const command = p.official
      ? 'blood pkg add ' + p.name
      : `blood pkg add github:${p.repo}@${v.sha}${p.path ? ' --path ' + p.path : ''} --name ${p.name}`
    const versionNote = p.official
      ? `Check for Blood ${v.tag.replace(/^v/, '')} first and ask before changing compilers. `
      : ''
    const prompt = `Install ${p.name} ${v.tag} from ${p.repo} using ${command}. ${versionNote}Review ${file} and ask before granting permissions. Verify the installation.`
    const linked = (item) => `<a href="${route(item.id, v.tag)}">${escape(item.name)} ↗</a>`
    const rel = relations.find((r) => r.tag === v.tag)
    const deps = v.dependencies.map((name) => {
      const target = rel.direct.find((x) => x.name === name)
      return target ? linked(target) : escape(name)
    })
    main.innerHTML = `<article class="inside"><a href="#/search">← All packages</a>
      <div class="detail-title"><h1>${escape(p.name)}</h1><select id="version" aria-label="Version">${tags.map((t) => option(t, t, v.tag)).join('')}</select></div>
      <p class="lead">${escape(p.description)}</p>
      <div class="meta">${p.official ? 'First-party' : 'Community'} · ${escape(p.category)} · <a href="${escape(repo)}">${escape(p.repo)} ↗</a> · ${p.stars.toLocaleString('en-US')} repository stars</div>
      ${copy(prompt, 'Install with your agent')}
      ${copy(command, 'Add to your project')}
      <p>${escape(versionNote)}Review any requested grants before accepting them.</p>
      ${p.early ? '<p class="notice">This library is marked early and its API may change.</p>' : ''}
      <dl>
        <dt>Source</dt><dd><a href="${escape(file)}">package.blood ↗</a> · <code>${escape(v.sha.slice(0, 8))}</code></dd>
        <dt>Dependencies</dt><dd>${deps.join(', ') || 'None listed'}</dd>
        <dt>Used by</dt><dd>${rel.usedBy.map(linked).join(', ') || 'No indexed dependents'}</dd>
        <dt>Declared capabilities</dt><dd>${v.capabilities_declared ? escape(v.capabilities.join(', ') || 'Empty list') : 'Unspecified'}</dd>
        <dt>FFI declaration</dt><dd>${v.ffi ? 'Yes' : 'None listed'}</dd>
      </dl>
      <a href="${escape(endpoint)}">View JSON ↗</a></article>`
    main.querySelector('#version').onchange = (e) => {
      location.hash = route(p.id, e.target.value)
    }
  })
}
function skill() {
  document.title = 'Agent skill — Blood Bank'
  main.innerHTML = `<article class="inside"><a href="#/">← Home</a>
    <h1>Agent skill</h1>
    <p class="lead">Give your coding agent access to Blood Bank’s package directory.</p>
    ${copy(setup, 'Set up Blood Bank')}
    <p>Review the <a href="/SKILL.md">skill file ↗</a>, then paste the prompt into Claude Code or Codex. The skill uses <a href="/api/discovery">API discovery ↗</a> to check current search options and version data.</p>
    ${copy('Find a Blood client for PostgreSQL. Show the exact manifest and explain which grants it needs.', 'Try a question')}
  </article>`
}
let controller
async function get(url, target, render) {
  const signal = controller.signal
  try {
    const response = await fetch(url, { signal })
    if (!response.ok) throw new Error()
    const data = await response.json()
    if (!signal.aborted) render(data)
  } catch {
    if (!signal.aborted)
      target.innerHTML =
        '<div class="empty">Unable to load this selection. <button id="retry">Retry</button> or <a href="#/search">browse packages</a>.</div>'
  }
}
const params = () => new URLSearchParams(location.hash.split('?')[1])
function render() {
  cellLayout.disconnect()
  controller?.abort()
  controller = new AbortController()
  window.scrollTo(0, 0)
  const [, page, id] = location.hash.split('?')[0].split('/')
  document.title = 'Blood Bank — Package directory'
  if (page === 'search') searchPage(params())
  else if (page === 'package' && /^[a-zA-Z0-9._-]+$/.test(id || '')) detail(id, params())
  else if (page === 'skill') skill()
  else home()
}
function find() {
  const data = new URLSearchParams()
  const query = main.querySelector('#search').value.trim()
  if (query) data.set('q', query)
  if (main.querySelector('#includeThirdParty')?.checked) data.set('includeThirdParty', 'true')
  for (const key of ['category', 'sort']) {
    const value = main.querySelector('#' + key)?.value
    if (value && value !== 'featured') data.set(key, value)
  }
  location.hash = '#/search' + (data.size ? '?' + data : '')
}
main.addEventListener('submit', (e) => {
  e.preventDefault()
  find()
})
main.addEventListener('change', (e) => {
  if (e.target.closest('.filters')) find()
})
main.addEventListener('click', async (e) => {
  if (e.target.id === 'retry') return render()
  const button = e.target.closest('[data-copy]')
  if (!button) return
  try {
    await navigator.clipboard.writeText(button.dataset.copy)
    button.querySelector('span').textContent = 'Copied'
    setTimeout(() => (button.querySelector('span').textContent = 'Copy'), 1800)
  } catch {
    const dialog = document.querySelector('dialog')
    dialog.querySelector('textarea').value = button.dataset.copy
    dialog.showModal()
    dialog.querySelector('textarea').select()
  }
})
window.addEventListener('keydown', (e) => {
  if (
    e.key === '/' &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey &&
    !['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)
  ) {
    e.preventDefault()
    if (!main.querySelector('#search')) location.hash = '#/search'
    setTimeout(() => main.querySelector('#search')?.focus(), 0)
  }
})
window.addEventListener('hashchange', render)
render()
