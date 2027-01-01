import { mountHome } from './spin/root.js'
import { projects } from './projects.js'

const pageMetadata = () => document.head.querySelectorAll(
  'link[rel="canonical"], meta[name="description"], meta[name="robots"], meta[property^="og:"], meta[name^="twitter:"]'
)

let main, controller
function mount() {
  const next = document.querySelector('main')
  if (next === main) return
  main = next
  const head = main.querySelector('template[data-head]')
  if (head) {
    pageMetadata().forEach(node => node.remove())
    document.head.append(head.content)
    head.remove()
  }
  document.querySelector('#status').textContent = ''
  controller?.abort()
  controller = new AbortController()
  const home = main.querySelector('#home')
  if (home) {
    mountHome(home)
    import('./spin/app.js')
  }
  if (main.querySelector('.projects')) projects(main, controller.signal)
  if (main.querySelector('#filter-menu')) setupFilters(controller.signal)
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
  if (target.id === 'author-sort') target.form.requestSubmit()
})

const preference = 'blood-bank.verifiedFor'
function savedVersion() {
  try {
    const value = localStorage.getItem(preference)
    return /^\d+\.\d+\.\d+$/.test(value) && value.length <= 48 ? value : ''
  } catch { return '' }
}
function saveVersion(value) {
  try {
    if (value) localStorage.setItem(preference, value)
    else localStorage.removeItem(preference)
  } catch {
    document.querySelector('#status').textContent = 'Browser storage unavailable. Filters still apply to this search.'
  }
}

// Native details and the GET form also work without the dialog enhancement.
function setupFilters(signal) {
  const menu = main.querySelector('#filter-menu')
  const form = main.querySelector('#filters')
  const trigger = document.createElement('button')
  trigger.type = 'button'
  trigger.id = 'filter-trigger'
  trigger.setAttribute('aria-haspopup', 'dialog')
  trigger.append(...menu.querySelector('summary').childNodes)
  const dialog = document.createElement('dialog')
  dialog.className = 'filter-dialog'
  dialog.setAttribute('aria-labelledby', 'filter-title')
  dialog.append(menu.querySelector('.filter-panel'))
  menu.replaceWith(trigger, dialog)
  const version = dialog.querySelector('#verifiedFor')
  const remember = dialog.querySelector('#remember-version')
  const thirdParty = dialog.querySelector('#includeThirdParty')
  const selects = [...dialog.querySelectorAll('select')]
  const committed = new Map(selects.map(field => [field, field.value]))
  const position = () => {
    if (!dialog.open) return
    const anchor = trigger.getBoundingClientRect()
    dialog.style.setProperty('--anchor', anchor.bottom + 8 + 'px')
    dialog.style.setProperty('--left', anchor.right - dialog.offsetWidth + 'px')
  }
  window.addEventListener('resize', position, { signal })
  const syncRemember = () => {
    remember.disabled = !version.value
    if (remember.disabled) remember.checked = false
  }
  version.onchange = syncRemember
  trigger.onclick = () => {
    remember.checked = !!version.value && savedVersion() === version.value
    syncRemember()
    dialog.showModal()
    position()
  }
  const cancel = () => {
    for (const [field, value] of committed) field.value = value
    thirdParty.checked = thirdParty.defaultChecked
    dialog.close()
  }
  dialog.oncancel = cancel
  dialog.onclick = e => { if (e.target === dialog) cancel() }
  dialog.querySelector('#filter-close').onclick = cancel
  dialog.querySelector('#filter-reset').onclick = () => {
    for (const field of selects) field.selectedIndex = 0
    thirdParty.checked = true
    syncRemember()
  }
  form.addEventListener('submit', () => {
    if (!dialog.open) return
    const saved = savedVersion()
    if (remember.checked) saveVersion(version.value)
    else if (saved && saved === committed.get(version)) saveVersion('')
    form.elements.includeThirdParty.value = thirdParty.checked
    dialog.close()
  }, true)
  main.addEventListener('click', event => {
    const chip = event.target.closest('[data-remove]')
    if (!chip || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    if (['verifiedFor', 'all'].includes(chip.dataset.remove) && version.value === savedVersion()) saveVersion('')
  }, true)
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
  const initial = document.querySelector('main').cloneNode(true)
  const head = document.createElement('template')
  pageMetadata().forEach(node => head.content.append(node.cloneNode(true)))
  initial.append(head)
  screens.set(location.pathname, document.querySelector('title').outerHTML + initial.outerHTML)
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
  const { target, detail } = event
  if (detail.path === '/search' && target.matches('nav a, #home form')) {
    const version = savedVersion()
    if (version) {
      detail.parameters.verifiedFor = version
      return
    }
  }
  if (target.id === 'filters' && target.closest('.results')) {
    const defaults = { category: '', kind: 'default', ffi: 'any', capability: 'any', verifiedFor: '', includeThirdParty: 'true', q: '' }
    for (const [name, value] of Object.entries(defaults)) {
      if (detail.parameters[name] === value) delete detail.parameters[name]
    }
  }
  if (target.matches('a') && detail.boosted) showScreen(event, detail.path, true)
})
document.addEventListener('htmx:historyCacheMiss', event => showScreen(event, event.detail.path, false))

if (!legacy()) {
  // An explicit query always takes precedence over a local default.
  const preferred = location.pathname === '/search' && !location.search && savedVersion()
  if (preferred) location.replace('/search?verifiedFor=' + preferred)
  else mount()
}
