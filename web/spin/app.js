import { landing } from '/spin/root.js'
import { packageUrl, showFeatured } from './landing.js'
const $ = (id) => landing.querySelector('#' + id)
const lab = $('third') ? await import('/spin-v2/lab.js') : null
const rotor = $('rotor')
const gauge = $('gauge')
const spin = $('spin')
const sample = $('sample')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const fallbackNames = ['http', 'redis', 'ui', 'csv', 'grpc', 'image', 'pg', 'regex']
let samples = fallbackNames.map((name) => ({ id: name, name }))

let selection = 0
function setSample(index) {
  selection = index
  const item = samples[index]
  sample.href = packageUrl(item)
  lab?.describe(item, sample.href)
  sample.title = 'Open ' + item.name
  $('number').textContent = String(index + 1).padStart(2, '0')
  sample.querySelector('strong').textContent = item.name
  rotor.setAttribute('aria-valuenow', index + 1)
  rotor.setAttribute('aria-valuetext', item.name)
}
if (!lab) setSample(0)
showFeatured(official => {
  if (!lab && official.length === 8) {
    samples = official
    setSample(selection)
  }
})

// The front detent is angle zero. While the rotor is moving, numbers follow the
// current tube rather than pre-announcing the outcome.
const turn = 2 * Math.PI
const step = turn / 8
const indexAt = (angle) => ((Math.round(-angle / step) % 8) + 8) % 8
let draw = () => {}
let angle = 0
let motion
let grab
let frame = 0
let touched = false
function render(speed = 0) {
  const index = indexAt(angle)
  if (index !== selection) setSample(index)
  draw(angle, Math.min(1, Math.abs(speed) / 9))
  if (gauge) gauge.textContent = Math.round(Math.abs(speed) * 60 / turn) + ' rpm'
}
function stop(destination) {
  cancelAnimationFrame(frame)
  lab?.finish()
  angle = destination % turn
  motion = grab = null
  $('stage').classList.remove('moving')
  spin.querySelector('span').textContent = 'Spin for a package'
  render()
  if (lab) setSample(indexAt(angle))
  $('announcement').textContent = 'Selected ' + samples[selection].name
}
function update(now) {
  if (!landing.isConnected) return stop(motion.target)
  const { from, target, start, duration, spinUp } = motion
  const t = Math.min(1, Math.max(0, (now - start) / duration))
  if (t === 1) return stop(target)
  // A controlled acceleration then a long coast into the magnetic detent.
  const f = spinUp ? 6*t*t - 8*t*t*t + 3*t*t*t*t : 1 - (1-t)**3
  const df = spinUp ? 12*t*(1-t)**2 : 3*(1-t)**2
  angle = from + (target - from) * f
  render((target - from) * df * 1000 / duration)
  lab?.scan(t)
  frame = requestAnimationFrame(update)
}
function moveTo(target, duration, spinUp = false, welcome = false) {
  cancelAnimationFrame(frame)
  if (reduced.matches) return stop(target)
  motion = { from: angle, target, start: performance.now(), duration, spinUp, welcome }
  if (spinUp && !welcome) {
    $('stage').classList.add('moving')
    spin.querySelector('span').textContent = 'Stop spinning'
  }
  frame = requestAnimationFrame(update)
}
async function surprise() {
  if (spin.disabled) return
  touched = true
  if (motion?.spinUp && !motion?.welcome) {
    stop(lab ? motion.target : Math.round(angle / step) * step)
    return
  }
  if (lab) {
    stop(angle)
    try {
      const { items, slot } = await lab.pick()
      samples = items
      moveTo((Math.ceil(angle / turn) + 4) * turn - slot * step, 3450, true)
    } catch { lab.error() }
    return
  }
  const increment = 1 + Math.floor(Math.random() * 7)
  moveTo((Math.round(angle / step) + 24 + increment) * step, 3450, true)
}
spin.addEventListener('click', surprise)
rotor.addEventListener('keydown', (event) => {
  if (event.key === ' ' || event.key === 'Enter') {
    event.preventDefault()
    if (!event.repeat) surprise()
    return
  }
  if (lab && motion?.spinUp && !motion.welcome) return
  const next = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key]
  if (!next) return
  event.preventDefault()
  touched = true
  stop(Math.round(angle / step) * step)
  moveTo(angle - next * step, 360)
})
rotor.addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || !event.isPrimary) return
  touched = true
  if (lab && motion?.spinUp && !motion.welcome) return stop(motion.target)
  stop(angle)
  rotor.setPointerCapture(event.pointerId)
  grab = { id: event.pointerId, x: event.clientX, start: angle, last: performance.now(), velocity: 0 }
})
rotor.addEventListener('pointermove', (event) => {
  if (event.pointerId !== grab?.id) return
  const now = performance.now()
  const next = grab.start + (event.clientX - grab.x) / rotor.clientWidth * turn
  grab.velocity = Math.max(-16, Math.min(16, (next-angle)*1000 / Math.max(12, now-grab.last)))
  grab.last = now
  angle = next
  render()
})
rotor.addEventListener('lostpointercapture', (event) => {
  if (event.pointerId !== grab?.id) return
  const velocity = performance.now() - grab.last > 95 ? 0 : grab.velocity
  const tapped = Math.abs(angle-grab.start) < .03
  grab = null
  if (tapped) surprise()
  else moveTo(Math.round((angle + velocity*.2) / step) * step, 580)
})
rotor.addEventListener('pointercancel', () => stop(Math.round(angle/step)*step))
reduced.addEventListener('change', () => stop(motion?.target ?? Math.round(angle/step)*step))
document.addEventListener('visibilitychange', () => {
  if (document.hidden && motion) stop(motion.target)
})

lab?.init(items => {
  samples = items
  stop(0)
})

function mountScene(renderer) {
  draw = renderer
  if (!touched && !motion && !grab && !document.hidden && !reduced.matches) {
    // A single short sweep reveals the centrifugal action on arrival.
    touched = true
    angle = -turn
    moveTo(0, 1750, true, true)
  }
  render()
}
function useFallback() {
  import('./fallback.js').then(({ illustration }) => {
    mountScene(illustration(rotor))
  })
}
import('./scene.js').then(({ centrifuge }) => {
  mountScene(centrifuge(rotor, useFallback))
}).catch(useFallback)
