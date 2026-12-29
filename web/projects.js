// Editorial picks. The project submission endpoint never adds cards to this list.
const picks = [
  {
    name: 'Bloodshot',
    repo: 'anomalyco/bloodshot',
    category: 'Film production',
    description: 'Build 3D scenes, animate graphics, edit footage and mix sound in Blood.',
    icon: 'M3 10h18v10H3zM3 10V6l17-3 1 4-18 3Zm4-5 3 4m3-5 3 4',
  },
  {
    name: 'Blood Browser',
    repo: 'context-dot-dev/blood-browser',
    category: 'Web automation',
    description: 'Run a headless browser to capture screenshots or turn web pages into Markdown.',
    icon: 'M3 4h18v16H3zM3 9h18M6 6.5h.1m2.9 0h.1M7 12l3 2.5L7 17m6 0h4',
  },
  {
    name: 'Blood Native',
    repo: 'erkamyaman/blood-native',
    category: 'Mobile apps',
    description: 'Write native iOS and Android apps in Blood and preview them with Expo.',
    icon: 'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2Zm3 3h4m-3 14h2',
  },
  {
    name: 'BloodDB',
    repo: '0xkernveil/BloodDB',
    category: 'Databases',
    description: 'Branch and merge local data, compare snapshots and search vectors in a single database file.',
    icon: 'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0Zm0 0v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0',
  },
  {
    name: 'llama.blood',
    repo: 'Heman10x-NGU/llama.blood',
    category: 'Local AI',
    description: 'Run language models from GGUF files using Apple Metal or NVIDIA CUDA.',
    icon: 'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
  },
  {
    name: 'Retina',
    repo: 'BenGFly/retina',
    category: 'Rendering',
    description: 'Describe models, lighting and camera moves in Blood and render films with a GPU path tracer.',
    icon: 'M12 3 3 8v9l9 5 9-5V8zM3 8l9 5 9-5m-9 5v9M7.5 5.5l9 5',
  },
]

function card({ name, repo, category, description, icon }) {
  return `<a class="package project-card" href="https://github.com/${repo}">
    <span class="tile" aria-hidden="true">
      <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="${icon}"/></svg>
    </span>
    <h3>${name}</h3><span class="project-arrow" aria-hidden="true"></span>
    <small>${category}</small><p>${description}</p>
    <small class="project-repo">${repo}</small>
  </a>`
}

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
  document.title = 'Projects — Blood Bank'
  main.innerHTML = `<article class="projects">
    <h1>Projects built with <em>Blood.</em></h1>
    <section class="picks" aria-labelledby="project-picks">
      <div class="rail">
        <h2 id="project-picks">Featured projects</h2>
        <button class="project-jump" type="button">Suggest a project</button>
      </div>
      <div class="list">${picks.map(card).join('')}</div>
    </section>
    <section class="project-submit" aria-labelledby="project-heading">
      <div>
        <h2 id="project-heading">Suggest a project</h2>
        <p id="project-notice">Share public project details only.</p>
      </div>
      <form id="project-submission" aria-labelledby="project-heading" aria-describedby="project-notice">
        <label>Project name<input required name="name" maxlength="100" /></label>
        <label>Project URL<input required name="url" type="url" maxlength="2048"
          placeholder="https://github.com/owner/project" spellcheck="false" /></label>
        <label>Description<textarea required name="description" maxlength="500" rows="3"
          placeholder="What can people do with it?"></textarea></label>
        <div class="verification"></div>
        <button type="submit" disabled>Submit project</button>
        <p role="status"></p>
      </form>
    </section>
  </article>`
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
