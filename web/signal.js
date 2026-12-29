import { mountHome } from './spin/root.js'
import { projects } from './projects.js'

let main, controller
function mount() {
  const next = document.querySelector('main')
  if (next === main) return
  main = next
  document.querySelector('#status').textContent = ''
  controller?.abort()
  controller = new AbortController()
  const home = main.querySelector('#home')
  for (const link of document.querySelectorAll('link[data-spin], link[data-directory]')) {
    link.media = link.hasAttribute('data-spin') === Boolean(home) ? 'all' : 'not all'
  }
  if (home) {
    mountHome(home)
    import('./spin/app.js')
  }
  if (main.querySelector('.projects')) projects(main, controller.signal)
  if (main.querySelector('.activity')) activity(controller.signal)
  if (main.querySelector('.install-tabs')) setupInstallTabs()
}

function legacy() {
  const route = location.hash.slice(1)
  if (route === '/') history.replaceState(null, '', '/')
  else if (route === '/skill') {
    history.replaceState(null, '', '/')
    document.querySelector('#agent-title')?.scrollIntoView()
  } else if (route.startsWith('/census')) {
    const params = new URLSearchParams(route.split('?')[1])
    const path = params.get('view') === 'authors' ? '/authors' : '/search'
    params.delete('view')
    location.replace(path + '?' + params)
    return true
  } else if (/^\/(search|authors|projects|activity|package\/[\w.-]+)(\?|$)/.test(route)) {
    location.replace(route)
    return true
  }
}
window.addEventListener('hashchange', legacy)
document.addEventListener('htmx:afterSwap', mount)
document.addEventListener('htmx:historyRestore', mount)
document.addEventListener('htmx:sendError', () => {
  document.querySelector('#status').textContent = 'Connection failed. Please try again.'
})
document.addEventListener('htmx:responseError', () => {
  document.querySelector('#status').textContent = 'Could not load this page. Please try again.'
})
document.addEventListener('change', ({ target }) => {
  const filters = document.querySelector('#filters')
  if (!filters || !target.matches('#category,#includeThirdParty,#author-sort')) return
  if (target.id === 'includeThirdParty') filters.elements.includeThirdParty.value = target.checked
  filters.requestSubmit()
})

async function request(path, signal) {
  const r = await fetch(path, { signal })
  if (!r.ok)
    throw Error(r.status === 404 ? 'Package or version not found.' : 'Could not load package data.')
  return r.json()
}
async function activity(signal) {
  let report
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      report = (await request('/api/v1/release-history', signal)).activity
      break
    } catch (error) {
      if (signal.aborted) return
      if (attempt === 0 && error instanceof TypeError) {
        await new Promise(resolve => setTimeout(resolve, 350))
        continue
      }
      main.innerHTML = `<article class="activity directory">
        <h1>Publication activity</h1>
        <p role="alert">Couldn’t load the release history.</p>
        <button type="button">Try again</button>
      </article>`
      main.querySelector('button').onclick = () => activity(signal)
      return
    }
  }
  if (signal.aborted) return
  document.title = 'Publication activity — Blood Bank'
  main.innerHTML = `<article class="activity directory">
    <h1>Publication activity</h1>
    <p>Indexed GitHub releases by publication date (UTC). Packages without a dated release are excluded.</p>
    <figure></figure>
    <p>Without publication dates · ${report.undated_packages} ${report.undated_packages === 1 ? 'package' : 'packages'}</p>
  </article>`
  drawHistory(report.days)
}

function drawHistory(days) {
  const figure = main.querySelector('figure')
  if (!days.length) {
    figure.textContent = 'No dated releases yet.'
    return
  }

  // The API omits quiet days. Carry the previous total forward.
  const series = []
  for (const day of days) {
    const timestamp = Date.parse(day.date)
    const previous = series.at(-1)
    for (let t = previous?.timestamp + 86400000; t < timestamp; t += 86400000) {
      series.push({ timestamp: t, packages: previous.packages, new_packages: 0 })
    }
    series.push({ ...day, timestamp })
  }
  const values = series.map(day => day.packages)
  const last = series.length - 1
  const total = values[last]
  const format = n => n.toLocaleString('en-US')
  const date = (i, year) => new Date(series[i].timestamp).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year, timeZone: 'UTC'
  })
  const min = values[0]
  const peak = values.reduce((a, b) => Math.max(a, b))
  const rough = Math.max(1, (peak - min) / 4)
  const unit = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 2.5, 5, 10].map(n => n * unit).find(n => Number.isInteger(n) && n >= rough)
  const bottom = Math.max(0, Math.floor(min / step) * step - (peak === min ? step : 0))
  const ticks = Math.max(2, Math.ceil((peak - bottom) / step))
  const x = i => last ? 100 * i / last : 50
  const y = i => 100 - 100 * (values[i] - bottom) / (ticks * step)
  const points = values.map((_, i) => x(i) + ',' + y(i)).join(' ')
  const intervals = Math.min(6, last)
  figure.innerHTML = `<figcaption>
    <h2>${format(total)} total packages</h2>
    <output></output>
  </figcaption>
  <div class="plot">
    ${Array.from({ length: ticks + 1 }, (_, i) =>
      `<span class="gridline" style="bottom:${100 * i / ticks}%"><span>${format(bottom + i * step)}</span></span>`).join('')}
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="wash" x2="0" y2="1">
        <stop stop-color="currentColor" stop-opacity=".2"/>
        <stop offset="1" stop-color="currentColor" stop-opacity="0"/>
      </linearGradient></defs>
      <polygon points="0,100 ${points} 100,100" fill="url(#wash)"/>
      <polyline points="${points}" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    </svg>
    ${Array.from({length: intervals + 1}, (_, j) => {
      const i = Math.round(last * j / (intervals || 1))
      return `<span class="tick ${j && j !== intervals ? 'interior' : ''}" style="left:${x(i)}%">${date(i)}</span>`
    }).join('')}
    <span class="marker"></span>
    <input type="range" aria-label="Publication date" min="0" max="${last}" value="${last}">
  </div>`
  const input = figure.querySelector('input')
  const marker = figure.querySelector('.marker')
  const output = figure.querySelector('output')
  function inspect(i) {
    marker.style.left = x(i) + '%'
    marker.style.top = y(i) + '%'
    const label = `packages (+${format(series[i].new_packages)})`
    output.innerHTML = `<time>${date(i, 'numeric')}</time> · <b>${format(values[i])} ${label}</b>`
    input.value = i
    input.setAttribute('aria-valuetext', output.textContent)
  }
  input.oninput = () => inspect(input.valueAsNumber)
  input.onpointermove = event => {
    if (event.pointerType === 'mouse' && !event.buttons) {
      const rect = input.getBoundingClientRect()
      inspect(Math.round(last * Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width))))
    }
  }
  inspect(last)
}
function setupInstallTabs() {
  const install = main.querySelector('#install-panel code').innerHTML
  const command = main.querySelector('#install-panel b').textContent
  const list = main.querySelector('.install-tabs')
  const tabs = [...list.querySelectorAll('[role="tab"]')]
  const panel = main.querySelector('#install-panel')
  function select(tab) {
    for (const item of tabs) {
      item.setAttribute('aria-selected', String(item === tab))
      item.tabIndex = item === tab ? 0 : -1
    }
    panel.setAttribute('aria-labelledby', tab.id)
    const code = panel.querySelector('code')
    if (tab.id === 'agent-tab') {
      code.innerHTML = install
    } else {
      code.textContent = command
    }
  }
  for (const tab of tabs) tab.onclick = () => select(tab)
  list.onkeydown = (event) => {
    const index = tabs.indexOf(event.target)
    const next = {
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key]
    if (typeof next !== 'number') return
    event.preventDefault()
    select(tabs[next])
    tabs[next].focus()
  }
  select(tabs[0])
}

let timeout
document.addEventListener('click', async (e) => {
  if (e.target.closest('#home')) return
  const button = e.target.closest('button[data-copy]')
  if (!button) return
  const code = button.previousElementSibling
  const status = document.querySelector('#status')
  try {
    await navigator.clipboard.writeText(code.textContent)
    status.textContent = 'Copied to clipboard'
  } catch {
    const range = document.createRange()
    range.selectNodeContents(code)
    window.getSelection().removeAllRanges()
    window.getSelection().addRange(range)
    status.textContent = 'Text selected. Copy it manually.'
  }
  clearTimeout(timeout)
  timeout = setTimeout(() => (status.textContent = ''), 2200)
})
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !e.ctrlKey && !e.altKey && !e.metaKey && !e.target.matches('input,select,textarea')) {
    e.preventDefault()
    const field = document.querySelector('#search')
    if (field) field.focus()
    else document.querySelector('nav a[href="/search"]').click()
  }
})

// Boosted links capture href on mount. The rotor changes it on every selection.
document.addEventListener('htmx:configRequest', event => {
  if (event.target.matches('#result,#sample')) {
    if (!event.target.hasAttribute('href')) event.preventDefault()
    else event.detail.path = event.target.pathname
  }
})

// Store only the pristine public markup, before widgets or form fields change.
// Keep the same HTMX swap lifecycle for local and network navigation.
const screens = new Map()
for (const template of document.querySelectorAll('template[data-page]')) {
  screens.set(template.dataset.page, template.innerHTML)
  template.remove()
}
if (!location.search && ['/', '/search', '/projects'].includes(location.pathname)) {
  screens.set(location.pathname, document.querySelector('title').outerHTML + document.querySelector('main').outerHTML)
}
function showScreen(event, path, push) {
  const html = screens.get(path)
  if (!html) return
  event.preventDefault()
  if (push) {
    history.replaceState({ htmx: true }, '', location.href)
    history.pushState({ htmx: true }, '', path)
  }
  htmx.swap('#content', html, { swapStyle: 'innerHTML', settleDelay: 0 })
  window.scrollTo(0, 0)
}
document.addEventListener('htmx:configRequest', event => {
  if (event.target.matches('a') && event.detail.boosted) showScreen(event, event.detail.path, true)
})
document.addEventListener('htmx:historyCacheMiss', event => showScreen(event, event.detail.path, false))

if (!legacy()) mount()
