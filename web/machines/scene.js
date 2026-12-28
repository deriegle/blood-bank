import {surface,layer,room,tube,box,grad,oval,glow,ease,steel,black} from './art.js'

function camera(canvas) {
  canvas.width=1600
  canvas.height=1080
  return surface(canvas)
}
const vessels = blue => Array.from({length:8},(_,i)=>tube(blue,166+((i*17)%41)-18,i))
function vial(c,image,x,y,scale) {
  c.drawImage(image,x-48*scale,y-265*scale,96*scale,276*scale)
}

const count=88
const step=2*Math.PI/count
const center=Math.asin(5/11)
// Pinhole projection of a circular conveyor. The front scan position is at x=400.
function track(angle,radius=11,altitude=0) {
  const scale=690/(15.4-radius*Math.cos(angle))
  return {x:400+(radius*Math.sin(angle)-5)*scale,y:65+(3-altitude)*scale,scale}
}
function rail(c) {
  for(const [radius,height,width,color] of [
    [11,-.64,.72,'#050f18'],[11,-.49,.72,'#415664'],[11,-.46,.72,'#a5bfcb'],
    [11,-.42,.72,'#112431'],[11,-.24,.72,'#304754'],[11,-.2,.72,'#97b7c9'],
    [11,-.14,.73,'#daf5ff'],[11,-.12,.66,'#101c27'],[11,-.075,.58,'#24384a'],
    [11,0,.43,'#0b151d'],[10.46,.02,.06,'#bbdeed'],[11.55,.02,.05,'#88a8b9']
  ]) {
    c.beginPath()
    for(const sign of [1,-1]) {
      for(let j=0;j<=256;j++){
        const p=track(sign*j*Math.PI/128,radius+sign*width,height)
        c.lineTo(p.x,p.y)
      }
      c.closePath()
    }
    c.fillStyle=color
    c.fill('evenodd')
  }
}
export function conveyor(canvas) {
  const c=camera(canvas), bg=room(false), images=vessels(false)
  rail(bg)
  // A second return lane recedes behind the foreground scanner.
  const back=layer()
  for(let i=0;i<40;i++){
    const x=390-i*15, y=172+i*i*.19
    vial(back,images[i%8],x,y,.19+i*.004)
    box(back,x-9,y,21,13,'#587889')
  }
  bg.filter='blur(7px)'
  bg.drawImage(back.canvas,0,0,800,540)
  bg.filter='none'
  const far=layer()
  const stripes=layer()
  for(let i=0;i<320;i++) {
    const a=i*Math.PI/160
    const p=track(a,11.44,-.08), q=track(a,11.52,-.08)
    stripes.strokeStyle='#00101ca8'
    stripes.lineWidth=2
    stripes.beginPath()
    stripes.moveTo(p.x,p.y)
    stripes.lineTo(q.x,q.y)
    stripes.stroke()
  }
  bg.drawImage(stripes.canvas,0,0,800,540)
  let from=0, to=0
  function frame(t) {
    const offset=from+(to-from)*(1-(1-t)**4*(1+4*t))
    const points=Array.from({length:count},(_,i)=>({
      ...track(center+(i-offset)*step), i
    })).sort((a,b)=>a.scale-b.scale)
    c.drawImage(bg.canvas,0,0,800,540)
    far.clearRect(0,0,800,540)
    let target=far
    for(const p of points) {
      if (target===far && p.scale>=73) {
        c.filter='blur(5px)'
        c.drawImage(far.canvas,0,0,800,540)
        c.filter='none'
        target=c
      }
      if(p.x < -100 || p.x>900) continue
      const s=p.scale/126
      oval(target,p.x,p.y,49*s,12*s,'#000a')
      oval(target,p.x,p.y-2*s,43*s,10*s,'#809aab')
      oval(target,p.x,p.y-4*s,40*s,9*s,'#071725')
      vial(target,images[p.i%8],p.x,p.y,s)
    }
    const {y}=track(center)
    const focus=ease(t,.82,1)
    glow(c,400,y+21,62,'#ff253681')
    box(c,368,y+17,64,5,'#ff4b58',2)
    const line=y-255+233*(.5-.5*Math.cos(t*Math.PI*8))
    c.shadowBlur=18
    c.shadowColor='#65eaff'
    if (t>0 && t<.97) box(c,355,line,90,2,'#aeffff')
    c.strokeStyle=focus>.5?'#bcffff':'#9fdae4aa'
    c.lineWidth=2
    for (const x of [-1,1]) for(const dy of [-1,1]){
      const a=400+x*(55-6*focus), b=y-128+dy*142
      c.beginPath()
      c.moveTo(a-14*x,b)
      c.lineTo(a,b)
      c.lineTo(a,b-dy*14)
      c.stroke()
    }
    c.shadowBlur=0
  }
  frame(1)
  return {frame,start(slot) { from=to%count; to=from+16+(slot-from%8+8)%8 }}
}

function head(c,x,y,k,closed) {
  // y marks the contact point on the cap. Telescoping shaft and hoses
  // stay attached to the gantry while the two jaws travel symmetrically.
  c.save()
  c.translate(x,y)
  c.scale(k,k)
  for(const side of [-1,1]){
    c.save()
    c.scale(side,1)
    for (const [w,color] of [[14,'#020d18'],[10,'#426073'],[4,'#152234'],[1,'#bcefff']]) {
      c.lineWidth=w
      c.strokeStyle=color
      c.beginPath()
      c.moveTo(42,-114)
      c.bezierCurveTo(186,-50,115,-226,239,-810)
      c.stroke()
    }
    c.restore()
  }
  box(c,-34,-720,68,644,steel,6)
  box(c,-61,-226,122,91,steel,12)
  for(let i=0;i<7;i++) box(c,-63,-211+i*9,126,5,black,2)
  box(c,-55,-147,110,75,steel,9)
  box(c,-57,-142,114,8,black,3)
  box(c,-53,-85,106,7,'#172839')
  box(c,-27,-123,54,25,'#102332',4)
  box(c,-18,-113,36,5,closed>.8?'#ff5566':'#7dfeff',2)
  glow(c,0,-111,41,closed>.8?'#ff213a88':'#29ffff88')
  box(c,-39,-74,78,32,black,7)
  box(c,-64,-65,128,25,steel,4)
  for (const sign of [-1,1]){
    c.save()
    c.scale(sign,1)
    c.translate(47-21*closed,0)
    box(c,-6,-57,21,68,black,4)
    box(c,-4,-55,17,57,steel,3)
    box(c,-7,-10,18,21,'#182635',3)
    oval(c,4,-43,6,6,'#162435')
    oval(c,4,-43,3,3,'#add4e5')
    c.restore()
  }
  c.restore()
}
export function claw(canvas) {
  const c=camera(canvas), bg=room(true), images=vessels(true)
  // Rack rows share a vanishing point. Each vial occludes the row behind it.
  const rack=[]
  for(let row=5;row>=0;row--){
    const scale=1/(1+.063*row)
    for(let col=-10;col<=10;col++){
      const x=400+col*63*scale
      if(x < -50 || x>850) continue
      rack.push({x,y:142+427*scale,k:.63*scale,image:images[(col+16+row)%8],col,row})
    }
  }
  box(bg,0,305,800,235,grad(bg,0,305,0,235,['#12212f','#729db3','#122b46']))
  let held=rack.find(p=>p.col===0 && p.row===0), next=held
  function frame(t) {
    const lower=ease(t,0,.21), travel=ease(t,.27,.47), lift=ease(t,.68,.9)
    const carry=ease(t,.86,1)
    const z=1-lower+lift
    const picked=t<.28 ? held : next
    const x=(400+(held.x-400)*lower+(next.x-held.x)*travel)*(1-carry)+400*carry
    const y=picked.y+(333-picked.y)*z
    const k=picked.k+(.82-picked.k)*z
    const close=1-ease(t,.2,.26)+ease(t,.59,.68)
    const rise=82*(ease(t,.25,.32)-ease(t,.46,.59))
    c.drawImage(bg.canvas,0,0,800,540)
    for(const p of rack){
      oval(c,p.x,p.y,47*p.k,15*p.k,'#b4d6eb')
      oval(c,p.x,p.y,43*p.k,12*p.k,'#0a1421')
      if(p!==picked || z===0) vial(c,p.image,p.x,p.y,p.k)
    }
    // The front wall hides the lower part of the stored tubes.
    box(c,0,493,800,47,grad(c,0,493,0,47,['#e1f9ff','#7097ae','#273f55','#102233']))
    for(let i=-6;i<=6;i++) {
      const col=400+i*63
      box(c,col-19,501,38,6,black,2)
      box(c,col-16,502,32,2,picked.col===i?'#ff4350':'#6b9aac')
    }
    box(c,0,521,800,4,'#182d3a')
    if(z>0) {
      glow(c,x,y-101,145,'#6fdbff33')
      vial(c,picked.image,x,y,k)
    }
    head(c,x,y-232*k-rise,k,close)
  }
  frame(1)
  return {frame,start(slot) {
    held=next
    next=rack.find(p=>p.row===0 && p.col===[-4,-3,-2,-1,1,2,3,4][slot])
    if(next===held) next=rack.find(p=>p.row===0 && p.col===-held.col)
  }}
}
