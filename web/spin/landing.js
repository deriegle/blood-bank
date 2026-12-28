import { landing } from '/spin/root.js'
const $ = id => landing.querySelector('#' + id)
landing.querySelector('form').addEventListener('submit', (event) => {
  event.preventDefault()
  const q = $('search').value.trim()
  location.href = '/#/search' + (q ? '?' + new URLSearchParams({ q }) : '')
})
document.addEventListener('keydown', (event) => {
  if (!landing.isConnected) return
  if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey && event.target !== $('search')) {
    event.preventDefault()
    $('search').focus()
  }
})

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

export const packageUrl = (item) => '/#/package/' + encodeURIComponent(item.id)
async function populate(onFeatured) {
  const result = await fetch('/api/v1/search?includeThirdParty=false&sort=featured&per_page=8')
  if (!result.ok) throw Error()
  const data = await result.json()
  const official = data.items.filter((pkg) => pkg.official)
  onFeatured?.(official)
  const cards = official.slice(0, 6).map((pkg) => {
    const link = document.createElement('a')
    link.className = 'card'
    link.href = packageUrl(pkg)
    link.innerHTML = '<h3><span></span><small class="label"></small><svg class="diag"><use href="#arrow"/></svg></h3><p></p>'
    link.querySelector('span').textContent = pkg.name
    link.querySelector('small').textContent = pkg.latest
    link.querySelector('p').textContent = pkg.description
    return link
  })
  $('featured').replaceChildren(...cards)
}
const count = $('count')
if (count) fetch('/api/discovery').then((response) => response.json()).then((meta) => {
  if (meta.package_count) count.textContent = meta.package_count.toLocaleString('en-US') + ' packages indexed'
}).catch(() => {})


export function showFeatured(onFeatured) {
  populate(onFeatured).catch(() => {
    $('featured').innerHTML = '<a href="/#/search">Browse packages →</a>'
  })
}
