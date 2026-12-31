let widgetScript
function loadTurnstile() {
  if (!widgetScript) {
    widgetScript = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      script.onload = resolve
      script.onerror = () => {
        widgetScript = undefined
        reject(new Error('Turnstile unavailable'))
      }
      document.head.append(script)
    })
  }
  return widgetScript
}

async function prepareForm(form, signal) {
  const button = form.querySelector('button')
  const notice = document.querySelector('#project-notice')
  const status = form.querySelector('[role="status"]')
  const widget = form.querySelector('.verification')
  let token = ''
  let widgetId
  try {
    const response = await fetch('/api/v1/projects/config', { signal })
    if (!response.ok) throw new Error('Unavailable')
    const config = await response.json()
    if (signal.aborted) return
    if (config.mode === 'preview') {
      widget.hidden = true
      notice.textContent = 'This preview checks the form and discards your suggestion. Share public information only.'
      button.disabled = false
    } else {
      if (!config.siteKey) throw new Error('Missing site key')
      notice.textContent = config.mode === 'local'
        ? 'Local test. Suggestions are saved to D1 on this computer only. Use sample data.'
        : 'Suggestions are reviewed before publication. Share public project details only.'
      status.textContent = 'Loading verification…'
      await loadTurnstile()
      if (signal.aborted) return
      widgetId = window.turnstile.render(widget, {
        sitekey: config.siteKey, theme: 'dark', size: widget.clientWidth < 300 ? 'compact' : 'flexible', action: 'suggest_project',
        'response-field': false,
        callback(value) {
          token = value
          button.disabled = false
          if (status.textContent === 'Loading verification…') status.textContent = ''
        },
        'expired-callback'() {
          token = ''
          button.disabled = true
          window.turnstile.reset(widgetId)
        },
        'error-callback'() {
          token = ''
          button.disabled = true
          status.textContent = 'Verification failed. Check your connection or reload the page.'
        },
      })
      signal.addEventListener('abort', () => window.turnstile.remove(widgetId), { once: true })
    }
    form.addEventListener('submit', async event => {
      if (button.disabled) return
      const sent = await submit(event, token)
      if (!sent || signal.aborted) return
      if (widgetId !== undefined) {
        token = ''
        window.turnstile.reset(widgetId)
      } else button.disabled = false
    })
  } catch {
    status.textContent = 'Project submissions are unavailable. Please reload the page to try again.'
  }
}

async function submit(event, token) {
  const form = event.currentTarget
  const button = form.querySelector('button')
  if (button.disabled) return
  const status = form.querySelector('[role="status"]')
  const data = {}
  for (const field of form.querySelectorAll('label input,label textarea')) {
    const value = field.value.trim()
    if (!value) field.setCustomValidity('Enter a value for this field.')
    if (field.name === 'url' && value) {
      const url = URL.parse(value)
      if (!url || url.protocol !== 'https:' || url.username || url.password)
        field.setCustomValidity('Enter a public HTTPS link without a username or password.')
    }
    if (!field.reportValidity()) return
    data[field.name] = value
  }

  button.disabled = true
  status.textContent = 'Sending…'
  try {
    const response = await fetch('/api/v1/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token && { 'X-Turnstile-Token': token }) },
      body: JSON.stringify(data),
    })
    const result = await response.json()
    if (response.status === 202 && result.accepted && typeof result.stored === 'boolean') {
      form.reset()
      status.textContent = result.stored
        ? 'Suggestion received for review. It hasn’t been published.'
        : 'Validated for this preview. No project was saved or published.'
    } else {
      status.textContent = result.error || 'Submission failed. Check your details and try again.'
    }
  } catch {
    status.textContent = 'Could not confirm your submission. Try again later.'
  }
  return true
}

export async function projects(main, signal) {
  const controls = main.querySelector('.project-controls')
  const query = controls.querySelector('input')
  const origin = controls.querySelector('select')
  const rows = [...main.querySelectorAll('.project-row')].map(row => ({
    row,
    source: row.querySelector('.official') ? 'official' : 'community',
    text: [row.dataset.repo, ...[...row.querySelectorAll('h3, small, p')].map(el => el.textContent)].join(' ').toLowerCase(),
  }))
  const empty = main.querySelector('.no-projects')
  function filter() {
    const terms = query.value.trim().toLowerCase().split(/\s+/)
    let count = 0
    for (const { row, source, text } of rows) {
      row.hidden = (origin.value !== 'all' && origin.value !== source) || !terms.every(term => text.includes(term))
      if (!row.hidden) count++
    }
    main.querySelector('#project-count').textContent = count
    empty.hidden = count > 0
  }
  controls.hidden = false
  controls.addEventListener('input', filter)
  empty.querySelector('button').onclick = () => {
    query.value = ''
    origin.value = 'all'
    filter()
    query.focus()
  }
  filter()

  const form = main.querySelector('#project-submission')
  main.querySelector('.project-jump').addEventListener('click', () => {
    form.elements.namedItem('name').focus({ preventScroll: true })
    main.querySelector('.project-submit').scrollIntoView({ block: 'start' })
  })
  form.addEventListener('input', (event) => {
    event.target.setCustomValidity('')
    form.querySelector('[role="status"]').textContent = ''
  })
  form.addEventListener('submit', event => {
    event.preventDefault()
    event.stopPropagation()
  })
  await prepareForm(form, signal)
}
