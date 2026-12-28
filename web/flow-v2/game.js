import { draw } from '/draw.js'

const feedback = document.querySelector('#feedback')
const score = document.querySelector('#score')
const beats = document.querySelectorAll('#beats i')
const target = document.querySelector('.target')
const tip = document.querySelector('#tip span')
const sample = document.querySelector('#sample')
const period = 60000 / 68
let paused, start, taps = 0, points = 0, lastBeat, loading = false
let best = 0
try { best = Number(localStorage.getItem('flow.best')) || 0 } catch {}

export function setPaused(value) {
  if (value === paused) return
  paused = value
  target.style.removeProperty('--ring')
  target.style.removeProperty('--flash')
  if (!loading && taps < 5) reset()
}
function reset() {
  taps = points = 0
  score.textContent = '0 / 5'
  feedback.textContent = paused ? 'Tap five times to unlock a package' : 'Tap five beats to unlock a package'
  tip.textContent = 'Tap to start'
  for (const beat of beats) beat.className = ''
}

export function tick(phase, frozen) {
  if (frozen) return phase
  const playing = taps > 0 && taps < 5
  const cycle = playing ? ((performance.now()-start)/period)%1 : (phase+.895)%1
  target.style.setProperty('--ring',playing ? 1.38-.25*cycle : 1.17-.17*cycle)
  target.style.setProperty('--flash',.25+.75*Math.exp(-Math.min(cycle,1-cycle)*10))
  return (cycle+.105)%1
}

async function reward() {
  loading = true
  tip.textContent = 'Drawing…'
  try {
    const { items, slot } = await draw(true)
    const item = items[slot]
    const meta = document.createElement('small')
    meta.textContent = (item.official ? 'Official' : 'Third-party') + ' · ' + item.repo
    sample.href = '/#/package/' + encodeURIComponent(item.id)
    sample.replaceChildren(item.name + ' ↗',meta)
    sample.hidden = false
    tip.textContent = 'Play again'
    if (!paused) sample.animate([{transform:'scale(.8)',opacity:0},{transform:'scale(1)',opacity:1}],{duration:240})
  } catch {
    tip.textContent = 'Retry draw'
    feedback.textContent = 'Package lookup failed. Tap to retry.'
  } finally { loading = false }
}

export function tap() {
  if (loading) return
  if (taps === 5) {
    if (sample.hidden) return reward()
    reset()
  }
  const now = performance.now()
  if (!taps) {
    sample.hidden = true
    start = now
    lastBeat = 0
    tip.textContent = paused ? 'Keep tapping' : 'Tap on the pulse'
  }
  const beat = Math.round((now-start)/period)
  const delta = now-start-beat*period
  const error = Math.abs(delta)
  const hit = paused || !taps || (beat > lastBeat && error < 210)
  const perfect = !paused && hit && error < 95
  lastBeat = beat
  beats[taps++].className = perfect ? 'perfect' : hit ? 'hit' : 'off'
  points += perfect ? 100 : hit ? 50 : 0
  score.textContent = taps + ' / 5'
  feedback.textContent = paused ? 'Keep tapping' : taps === 1 ? 'Match the next pulse' :
    perfect ? 'Perfect · +100' : hit ? 'On beat · +50' : delta < 0 ? 'Early' : 'Try the next pulse'
  if (!paused) {
    target.animate([{boxShadow:'0 0 0 0 #ff8a82aa'},{boxShadow:'0 0 0 26px #ff8a8200'}],{duration:420})
  }
  if (taps < 5) return
  if (paused) feedback.textContent = 'Package unlocked'
  else {
    best = Math.max(best,points)
    try { localStorage.setItem('flow.best',String(best)) } catch {}
    feedback.textContent = points + ' / 500 points · Best ' + best
  }
  reward()
}
