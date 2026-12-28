const $ = selector=>document.querySelector(selector)
const game = $('#game') ? await import('/flow-v2/game.js') : null
const url = location.origin + '/SKILL.md'
const skill = $('code')
const highlight = document.createElement('b')
highlight.textContent = url
skill.append('Install the Blood Bank skill from ',highlight,' and use it to find Blood packages.')
let timer
$('[data-copy]').onclick = async () => {
  const status=$('.agent [role=status]')
  try{
    await navigator.clipboard.writeText(skill.textContent)
    status.textContent = 'Copied to clipboard.'
  } catch {
    const range=document.createRange()
    range.selectNodeContents(skill)
    getSelection().removeAllRanges()
    getSelection().addRange(range)
    status.textContent='Prompt selected. Copy it manually.'
  }
  clearTimeout(timer)
  timer=setTimeout(()=>status.textContent='',2300)
}

$('form').onsubmit = e => {
  e.preventDefault()
  const q=$('#search').value.trim()
  location.href='/#/search'+(q?'?'+new URLSearchParams({q}):'')
}
document.addEventListener('keydown',e=>{
  if(e.key==='/'&&!e.altKey&&!e.metaKey&&!e.ctrlKey&&e.target!==$('#search')){
    e.preventDefault()
    $('#search').focus()
  }
})
const endpoint='/api/v1/search?includeThirdParty=false&sort=featured&per_page=25'
let picks=['http','redis','ui','pg','csv','grpc']
const get=async path=>{
  const r=await fetch(path)
  if(!r.ok) throw Error('Catalog unavailable')
  return r.json()
}
get('/api/discovery').then(data=>{
  $('#count').textContent=data.package_count.toLocaleString('en-US')+' packages indexed'
}).catch(()=>{})
get(endpoint).then(data=>{
  const packages=data.items.filter(p=>p.official)
  if(!packages.length) return
  picks=packages.map(p=>p.id)
  $('#packages').replaceChildren(...packages.slice(0,6).map(p=>{
    const a=document.createElement('a')
    a.href='/#/package/'+encodeURIComponent(p.id)
    a.className='package'
    const title=document.createElement('h3'), arrow=document.createElement('span')
    title.textContent=p.name
    arrow.textContent='↗'
    title.append(arrow)
    const desc=document.createElement('p'), meta=document.createElement('small')
    desc.textContent=p.description
    meta.textContent='Official · '+p.latest
    a.append(title,desc,meta)
    return a
  }))
}).catch(()=>{})

const button=$('#pulse'), sample=$('#sample'), pause=$('#pause'), trace=$('#trace')
const ctx=trace.getContext('2d')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let draw=()=>{}, paused=reduced.matches, visible=true, frame=0
let time=0, phase=0, pulse=0, tx=0,ty=0,x=0,y=0, last=0, boost=0, previous=''
const gaussian=(x,width)=>Math.exp(-((x/width)**2))
function ecg(){
  const w=trace.width, h=trace.height
  ctx.clearRect(0,0,w,h)
  ctx.lineWidth=2.6
  ctx.lineJoin='round'
  ctx.strokeStyle='#ff5550'
  ctx.beginPath()
  for(let i=0;i<w;i++){
    const t=((phase-i*3.1/w+4.5)%1)-.5
    const v=.12*gaussian(t-.15,.043)-.17*gaussian(t-.037,.018)+gaussian(t,.014)-.43*gaussian(t+.04,.02)+.22*gaussian(t+.21,.087)
    ctx.lineTo(w-i,h*(.64-.55*v))
  }
  ctx.stroke()
}
function animate(now){
  frame=0
  if(!paused && now>last && now-last<30) {
    frame=requestAnimationFrame(animate)
    return
  }
  const dt=paused?0:Math.min((now-last)/1000,.06)
  last=now
  time+=dt
  boost*=Math.exp(-dt*.67)
  const bpm=68+boost
  if($('#bpm').textContent!==String(Math.round(bpm))) $('#bpm').textContent=Math.round(bpm)
  phase=(phase+bpm*dt/60)%1
  if (game) phase=game.tick(phase,paused)
  x+=(tx-x)*Math.min(dt*8,1)
  y+=(ty-y)*Math.min(dt*8,1)
  pulse=gaussian(phase-.105,.075)+.38*gaussian(phase-.31,.078)
  draw(pulse,x+Math.sin(time*.85)*.14,y+Math.cos(time*.69)*.09)
  ecg()
  if(visible&&!paused)frame=requestAnimationFrame(animate)
}
function reset(){
  cancelAnimationFrame(frame)
  pause.setAttribute('aria-label',paused?'Play motion':'Pause motion')
  pause.querySelector('path').setAttribute('d',paused?'M4 3l8 5-8 5z':'M5 3v10m6-10v10')
  game?.setPaused(paused)
  last=performance.now()
  if(visible) animate(last)
}
new IntersectionObserver(([entry])=>{
  visible=entry.isIntersecting
  reset()
}).observe($('.monitor'))
pause.onclick=()=>{paused=!paused; reset()}
reduced.addEventListener('change',()=>{paused=reduced.matches;reset()})
button.onpointermove=e=>{
  const rect=button.getBoundingClientRect()
  tx=(e.clientX-rect.left)/rect.width*2-1
  ty=(e.clientY-rect.top)/rect.height*2-1
}
button.onpointerleave=()=>{tx=ty=0}
function reveal(){
  const available=picks.filter(p=>p!==previous)
  previous=available[Math.floor(Math.random()*available.length)]||picks[0]
  sample.href='/#/package/'+encodeURIComponent(previous)
  sample.textContent=previous+' ↗'
  sample.hidden=false
  $('#tip span').textContent='Tap again'
  if(!paused){
    phase=0
    boost=Math.min(boost+30,82)
    sample.animate([{transform:'translateY(10px) scale(.83)',opacity:.2},{transform:'translateY(-3px) scale(1.04)'},{transform:'none',opacity:1}],{duration:310})
    $('.target').animate([{transform:'scale(.7)',opacity:.35},{transform:'scale(1.12)',opacity:1},{transform:'scale(1)'}],{duration:490})
  }
}
button.onclick=$('#tip').onclick=game ? game.tap : reveal
reset()
import('./heart.js').then(({makeHeart})=>{
  draw=makeHeart($('#heart'))
  reset()
  $('#heart').classList.add('loaded')
}).catch(()=>{ /* The static Blood mark and discovery control remain available. */ })
