// Draw in an 800 x 540 camera frame. Cache the room and glasswork at
// device resolution so only moving parts need repainting on each frame.
export function layer(w=800,h=540) {
  const canvas = document.createElement('canvas')
  canvas.width = w*2
  canvas.height = h*2
  return surface(canvas)
}
export function surface(canvas) {
  const c = canvas.getContext('2d')
  c.scale(2,2)
  return c
}
export const ease = (t,a,b) => {
  const v = Math.max(0,Math.min(1,(t-a)/(b-a)))
  return v*v*v*(10+v*(-15+6*v))
}
export const steel = ['#172a39','#94b5c8','#e8faff','#7192a6','#374e61','#1a3043','#142633','#547080','#c9e2eb','#465766']
export const black = ['#020910','#334554','#111b24','#030a12','#263e4c','#081521']
export function grad(c,x,y,w,h,colors) {
  const g=c.createLinearGradient(x,y,x+w,y+h)
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
  return g
}
export function box(c,x,y,w,h,fill,r=0) {
  c.fillStyle=Array.isArray(fill)?grad(c,x,y,w,0,fill):fill
  c.beginPath()
  c.roundRect(x,y,w,h,r)
  c.fill()
}
export function oval(c,x,y,w,h,color) {
  c.fillStyle=color
  c.beginPath()
  c.ellipse(x,y,w,h,0,0,Math.PI*2)
  c.fill()
}
export function glow(c,x,y,r,color) {
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color)
  g.addColorStop(1,'transparent')
  c.fillStyle=g
  c.fillRect(x-r,y-r,r*2,r*2)
}
export function room(vault) {
  const c=layer()
  box(c,0,0,800,540,grad(c,0,0,0,540,['#162938','#436073','#0b1925','#122334']))
  for(let i=0;i<12;i++) {
    const x=i*82-31
    box(c,x,0,72,540,black)
    if(vault) {
      for(let j=0;j<14;j++){
        const y=33*j+4
        box(c,x,y,71,4,'#739ab5')
        for(let k=0;k<6;k++){
          box(c,x+k*11+3,y+4,7,21,['#1c4156','#85aabd','#173342'],2)
          box(c,x+k*11+2,y+7,9,6,'#295884')
        }
      }
    } else {
      box(c,x,55,72,155,'#23435395')
      box(c,x,80+i%3*12,55,6,'#6b8597')
    }
  }
  for (const x of [28,270,645,786]) box(c,x,0,23,540,steel)
  for(const [x,y] of [[40,65],[103,46],[238,77],[291,95],[481,39],[495,72],[651,73],[694,56],[778,31]]){
    glow(c,x,y,86,'#b4ebffdd')
    box(c,x-21,y-10,42,20,'#e7ffff',7)
  }
  for(const x of [75,196,453,712]){
    glow(c,x,126,27,'#ff24317a')
    oval(c,x,126,6,6,'#e12231')
  }
  const bg=layer()
  bg.filter=vault?'blur(5px)':'blur(7px)'
  bg.drawImage(c.canvas,-10,-10,820,560)
  bg.filter='none'
  box(bg,0,0,800,540,grad(bg,0,0,0,540,['#03111e45','#00132325','#041322bb']))
  glow(bg,374,316,390,'#74d3ff44')
  for(const x of [119,305,609,701]) {
    glow(bg,x,67,66,'#b2e9ff5c')
    oval(bg,x,67,11,7,'#e2f9ffac')
  }
  return bg
}

// The glass, fluid meniscus and reflections share one local coordinate system.
// The bottom of the tube is the anchor, both on the belt and in the jaws.
export function tube(blue,fill,index) {
  const c=layer(96,276)
  c.translate(48,265)
  oval(c,0,-8,35,9,'#020b10be')
  box(c,-32,-226,64,223,['#f6ffffc9','#5598aa7a','#e2ffff29','#0a263366','#eafaff63','#6792a598','#e9ffffb0'],19)
  const top=-fill
  box(c,-27,top,54,fill-10,['#58020c','#b50b16','#e91b24','#b60812','#8b030e','#66030a','#350004'],10)
  box(c,-27,top,54,fill-10,grad(c,0,top,0,fill,['#ff3a3822','#55000c55','#17000bcc']),10)
  oval(c,0,top+3,27,6,'#ff7378')
  oval(c,0,top+4,26,5,'#dc2835')
  oval(c,-5,top+2,13,2,'#ffdcd944')
  oval(c,0,-12,25,5,'#35000d')
  for(const [x,w,a] of [[-31,1,.75],[-26,3,.52],[-21,2,.28],[12,1,.13],[23,3,.35],[29,1,.85]]) {
    c.globalAlpha=a
    box(c,x,-211,w,194,grad(c,0,-211,0,194,['#a5d3e2','#ffffff','#c9e8ff55','#fff']),1)
  }
  c.globalAlpha=1
  box(c,-18,-199,8,171,grad(c,0,-199,0,171,['#fff3','#fff1','#fff0']),3)
  box(c,-29,-182,1.8,147,'#ffdbce88')
  oval(c,-23,-205,5,3,'#ffffffdd')
  oval(c,0,-7,24,3,'#d2faff55')
  box(c,-32,-228,64,15,black,5)
  const cap=blue?['#0d2363','#4271da','#7595ef','#254fb6','#182875','#12235c','#4470b2']:['#5b7384','#d5eef5','#efffff','#a7bfca','#7791a2','#50677a','#adc5cf']
  box(c,-36,-251,72,35,cap,7)
  for(let x=-33;x<34;x+=3) box(c,x,-246,1,25,'#01132433')
  oval(c,0,-249,36,8,blue?'#7095ee':'#e3faff')
  oval(c,0,-249,29,6,'#52687a')
  oval(c,0,-248,27,5,'#102335')
  if(!blue){
    box(c,-18,-242,36,20,'#e7f0f0',2)
    c.fillStyle='#152835'
    c.textAlign='center'
    c.font='bold 15px monospace'
    c.fillText(String(index+1).padStart(2,'0'),0,-227)
  } else {
    box(c,-26,-156,52,49,['#91abba','#ffffff','#d9e4ee','#9baeba'],2)
    for(let x=-22;x<22;x+=3) box(c,x,-149,1+(x*index%3===0),26,'#13212d')
    box(c,-17,-117,34,3,'#345978')
  }
  return c.canvas
}
