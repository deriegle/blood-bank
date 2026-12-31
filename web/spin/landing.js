import { landing } from './root.js'
const $ = id => landing.querySelector('#' + id)
const prompt = $('prompt')
const source = document.createElement('b')
source.textContent = location.origin + '/SKILL.md'
prompt.append('Install the Blood Bank skill from ', source, ' and use it to find Blood packages.')
const copy = landing.querySelector('[data-copy]')
let reset
copy.addEventListener('click', async () => {
  const text = copy.querySelector('span')
  const icon = copy.querySelector('use')
  clearTimeout(reset)
  try {
    await navigator.clipboard.writeText(prompt.textContent)
    text.textContent = 'Copied'
    icon.setAttribute('href', '#tick')
    $('announcement').textContent = 'Agent prompt copied'
  } catch {
    const range = document.createRange()
    range.selectNodeContents(prompt)
    getSelection().removeAllRanges()
    getSelection().addRange(range)
    text.textContent = 'Select & copy'
    $('announcement').textContent = 'Text selected. Copy it manually.'
  }
  reset = setTimeout(() => {
    text.textContent = 'Copy'
    icon.setAttribute('href', '#copy')
  }, 2200)
})

export const packageUrl = (item) => '/package/' + encodeURIComponent(item.id)
