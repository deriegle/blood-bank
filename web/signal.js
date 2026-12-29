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
  if (home) {
    mountHome(home)
    import('./spin/app.js')
  }
  if (main.querySelector('.projects')) projects(main, controller.signal)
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
  } else if (/^\/(search|authors|projects|package\/[\w.-]+)(\?|$)/.test(route)) {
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
