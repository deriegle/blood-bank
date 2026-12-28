// Apply the preference before first paint, including on direct package links.
;(() => {
  const system = matchMedia('(prefers-color-scheme: dark)')
  const key = 'blood-bank-theme'
  let preference
  try {
    preference = localStorage.getItem(key)
  } catch {
    // Storage can be blocked in private browsing.
  }
  function applyTheme() {
    const dark = preference ? preference === 'dark' : system.matches
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    const button = document.querySelector('#theme')
    if (button) {
      button.setAttribute('aria-pressed', String(dark))
      button.title = dark ? 'Switch to light mode' : 'Switch to dark mode'
    }
  }
  applyTheme()
  system.addEventListener('change', applyTheme)
  document.addEventListener('DOMContentLoaded', () => {
    applyTheme()
    document.querySelector('#theme').addEventListener('click', () => {
      preference = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
      applyTheme()
      try {
        localStorage.setItem(key, preference)
      } catch {
        // Keep the selection for this page.
      }
    })
  })
})()
