import { draw, page } from '/draw.js'
import { showFeatured, packageUrl } from '/spin/landing.js'

showFeatured()
const $ = id => document.getElementById(id)
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const machine = $('machine')
const grab = machine.closest('.instrument').dataset.model === 'claw'
const video = machine.querySelector('video')
const canvas = machine.querySelector('canvas')
const model = grab ? 'claw' : 'conveyor'
const classic = new URLSearchParams(location.search).get('v') === '1'
const gl = !classic && canvas?.getContext('webgl2',{powerPreference:'low-power'})
machine.classList.toggle('classic',classic)
let scene
if (!video) {
  const module = gl ? await import('./equipment.js') : await import('./scene.js')
  scene = module[model](canvas,gl)
}
const button = $('spin')
const title = button.querySelector('span')
const label = title.textContent
const action = machine.getAttribute('aria-label')
const third = $('third')
const sample = $('sample')
const result = $('result')
let first, animation
let returning = false

function lock(value) {
  button.disabled = machine.disabled = third.disabled = value
}
function clear(text) {
  result.removeAttribute('href')
  sample.removeAttribute('href')
  sample.querySelector('strong').textContent = text
  result.textContent = ''
}
function publish(item) {
  result.href = sample.href = packageUrl(item)
  sample.querySelector('strong').textContent = item.name
  result.textContent = (item.official ? 'Official' : 'Third-party') + ' · ' + item.repo + ' / ' + item.name + ' ↗'
}
async function load() {
  first = await page(third.checked)
  $('pool').textContent = first.total.toLocaleString('en-US') + ' packages ↗'
  $('pool').href = third.checked ? '/#/search' : '/#/search?includeThirdParty=false'
}
function fail() {
  first = null
  clear('Unavailable')
  result.textContent = 'Couldn’t load packages. Try again.'
  $('state').textContent = 'Offline'
  $('pool').textContent = 'All packages ↗'
  $('pool').href = '/#/search'
  title.textContent = 'Retry'
  lock(false)
}
async function reset() {
  lock(true)
  clear('Loading')
  try {
    await load()
    publish(first.items[0])
    title.textContent = label
    $('state').textContent = 'Ready'
    lock(false)
  } catch { fail() }
}
function finish() {
  if (!animation) return
  cancelAnimationFrame(animation.id)
  if (video) {
    clearTimeout(animation.timeout)
    video.onplaying = video.onended = video.onerror = null
    if (grab && video.ended) {
      returning = !returning
      machine.querySelector('img').src = returning ? './lifted.jpg' : './still.jpg'
    }
    video.hidden = true
    video.pause()
    video.removeAttribute('src')
    video.load()
  } else scene.frame(1)
  publish(animation.item)
  animation = null
  machine.classList.remove('running')
  machine.setAttribute('aria-label',action)
  $('state').textContent = 'Selected'
  title.textContent = label
  lock(false)
}
function tick(now) {
  const t = Math.max(0,(now-animation.start)/(grab ? 4100 : 3200))
  if (t >= 1) return finish()
  $('state').textContent = grab ? (t < .45 ? 'Positioning' : t < .7 ? 'Gripping' : 'Lifting') : (t < .8 ? 'Scanning' : 'Locking')
  scene.frame(t)
  animation.id = requestAnimationFrame(tick)
}
async function run() {
  if (animation) return finish()
  lock(true)
  clear('Drawing…')
  try {
    if (!first) await load()
    const {items,slot} = await draw(third.checked,first)
    scene?.start(slot)
    animation = { item:items[slot], start:performance.now() }
  } catch { return fail() }
  if (document.hidden || reduced.matches) return finish()
  title.textContent = 'Skip animation'
  machine.setAttribute('aria-label',title.textContent)
  machine.classList.add('running')
  button.disabled = machine.disabled = false
  if (!video) return tick(performance.now())
  // The draw is already settled. Playback can be skipped or fail without
  // changing the selection or leaving the picker locked.
  const current = animation
  const complete = () => { if (animation === current) finish() }
  current.timeout = setTimeout(complete, 10000)
  video.onplaying = () => { video.hidden = false }
  video.onended = video.onerror = complete
  video.src = returning ? './return.webm' : './draw.webm'
  video.play().catch(complete)
}
button.onclick = machine.onclick = run
third.onchange = reset
document.addEventListener('visibilitychange', () => { if (document.hidden) finish() })
reduced.addEventListener('change',finish)
reset()
