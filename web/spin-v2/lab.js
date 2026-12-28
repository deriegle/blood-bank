import { landing } from '/spin/root.js'
import { page, draw } from '/draw.js'

const third = landing.querySelector('#third')
const pool = landing.querySelector('#pool')
const result = landing.querySelector('#result')
const field = landing.querySelector('#field')
const ctx = field.getContext('2d')
const stage = landing.querySelector('#stage')
const spin = landing.querySelector('#spin')
let first, destination, active = false
export function describe(item, href) {
  if (active) return
  result.textContent = (item.official ? 'Official' : 'Third-party') + ' · ' + item.repo + ' / ' + item.name + ' ↗'
  result.href = href
}

function fill(items) {
  return Array.from({ length:8 }, (_,i) => items[i % items.length])
}
async function load() {
  first = await page(third.checked)
  if (pool) {
    pool.textContent = first.total.toLocaleString('en-US') + ' packages ↗'
    pool.href = third.checked ? '/#/search' : '/#/search?includeThirdParty=false'
  }
  return fill(first.items)
}

export function busy(value) {
  spin.disabled = third.disabled = value
  stage.inert = value
}
export function error() {
  first = null
  result.textContent = 'Couldn’t load packages. Spin to retry.'
  result.removeAttribute('href')
  busy(false)
}
export function init(reset) {
  async function refresh() {
    busy(true)
    try {
      const items = await load()
      reset(items)
      busy(false)
    } catch { error() }
  }
  third.onchange = refresh
  refresh()
}
export async function pick() {
  busy(true)
  if (!first) await load()
  const group = await draw(third.checked, first)
  destination = [0,1,2,3,5,6,7,8][Math.floor(Math.random()*8)]
  active = true
  result.textContent = "Finding your package…"
  result.removeAttribute("href")
  busy(false)
  third.disabled = true
  return { ...group, items:fill(group.items) }
}

// Composite the live rotor into nine stations using one WebGL context.
// The camera pulls back from the center, then travels to a perimeter station.
const ease = n => {
  const t = Math.min(1, Math.max(0,n))
  return t*t*(3-2*t)
}
export function scan(t) {
  if (!active) return
  const source = landing.querySelector('#rotor canvas')
  if (!source?.width || !source.height) return
  if (field.hidden) {
    field.hidden = false
    stage.classList.add('scanning')
    field.width = source.width
    field.height = source.height
  }
  const w = field.width, h = field.height
  const zoom = 1 - .728 * (ease(t/.3) - ease((t-.58)/.37))
  const pan = ease((t-.47)/.47)
  const dx = destination%3 - 1, dy = Math.floor(destination/3) - 1
  ctx.clearRect(0,0,w,h)
  ctx.save()
  ctx.translate(w/2,h/2)
  ctx.scale(zoom,zoom)
  ctx.translate(-dx*w*pan,-dy*h*pan)
  for (let i=0;i<9;i++) {
    if ((t < .08 && i !== 4) || (t > .92 && i !== destination)) continue
    ctx.save()
    ctx.translate((i%3-1)*w,(Math.floor(i/3)-1)*h)
    ctx.globalAlpha = i===destination ? 1 : 1-.64*ease((t-.35)/.16)
    const glow = ctx.createRadialGradient(0,0,0,0,0,h*.5)
    glow.addColorStop(0,i===destination && t>.34 ? '#ff3b3088' : '#39333644')
    glow.addColorStop(1,'transparent')
    ctx.fillStyle=glow
    ctx.fillRect(-w/2,-h/2,w,h)
    if (i === destination && t > .34 && t < .85) {
      ctx.strokeStyle = '#e02824'
      ctx.lineWidth = w*.008
      ctx.beginPath()
      ctx.ellipse(0,0,w*.48,h*.48,0,0,2*Math.PI)
      ctx.stroke()
    }
    ctx.drawImage(source,-w/2,-h/2,w,h)
    ctx.restore()
  }
  ctx.restore()
}
export function finish() {
  active = false
  field.hidden = true
  stage.classList.remove('scanning')
  third.disabled = false
}
