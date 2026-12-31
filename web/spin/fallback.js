// Orthographic illustration for devices without WebGL. Draw the rear
// stations first, then the motor and front row. No GPU or scene assets needed.
export function illustration(root) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  root.replaceChildren(canvas)
  const tau = 2 * Math.PI
  const metal = ['#525256','#f9f8f5','#a6a7a7','#777a7b','#eef0ef','#68696c','#393a3a','#ccc','#949597']
  const red = ['#65080d','#b91b1e','#e03330','#b3151c','#870a11','#550712']
  function fill(width, colors) {
    if (typeof colors === 'string') return colors
    const gradient = ctx.createLinearGradient(-width/2,0,width/2,0)
    colors.forEach((color,i) => gradient.addColorStop(i/(colors.length-1),color))
    return gradient
  }
  function oval(y, r, color, aspect=.67) {
    ctx.fillStyle=fill(2*r,color)
    ctx.beginPath()
    ctx.ellipse(0,y,r,r*aspect,0,0,tau)
    ctx.fill()
  }
  function drum(y, r, h, color, top) {
    const gradient = fill(2*r,color)
    ctx.fillStyle=gradient
    ctx.fillRect(-r,y,2*r,h)
    oval(y+h,r,color)
    oval(y,r,top)
  }
  function stripe(y, w, height, colors, radius=0) {
    ctx.fillStyle = fill(w,colors)
    ctx.beginPath()
    ctx.roundRect(-w/2,y,w,height,radius)
    ctx.fill()
  }
  function vial({ a, number }, speed) {
    const sin = Math.sin(a), cos = Math.cos(a)
    const tilt = .643 + .54*speed
    const dirX = Math.sin(tilt)*sin
    const dirY = .74*Math.cos(tilt)+.67*Math.sin(tilt)*cos
    const length = Math.hypot(dirX,dirY)
    ctx.save()
    ctx.translate(190*sin,127*cos-16)
    ctx.rotate(-Math.atan2(dirX,dirY))
    stripe(-24,56,174*length+24,['#909498','#fafafa','#c4c8cb','#f9f9f9','#8a8d93'],27)
    stripe(28*length,51,141*length,red,[3,3,25,25])
    ctx.fillStyle='#fff6'
    ctx.fillRect(-17,36*length,3,110*length)
    stripe(-56*length,55,54*length,'#fdfbf8')
    for(let x=-24;x<25;x+=4) {
      ctx.fillStyle = '#454444'
      ctx.fillRect(x,-45*length,2,21*length)
    }
    stripe(-18*length,78,38*length+3,metal,5)
    stripe(-12*length,78,2,'#fff8')
    stripe(13*length,77,6,'#333')
    stripe(-57*length,63,9,red,2)
    stripe(-87*length,69,31*length,metal,4)
    for(let x=-31;x<=29;x+=5) {
      ctx.fillStyle = '#fff9'
      ctx.fillRect(x,-86*length,3,27*length)
    }
    const ellipse = Math.sqrt(Math.max(.002,1-length*length))
    oval(-87*length,34,'#9a9998',ellipse)
    oval(-87*length,30,'#f8f8f7',ellipse)
    ctx.translate(0,-87*length)
    ctx.scale(1,ellipse)
    ctx.rotate(a)
    ctx.font='bold 24px monospace'
    ctx.fillStyle='#202022'
    ctx.textAlign='center'
    ctx.fillText(number,0,8)
    ctx.restore()
  }
  let lastAngle=0
  let lastSpeed=0
  function render(angle=lastAngle,speed=lastSpeed) {
    lastAngle=angle
    lastSpeed=speed
    const scale = canvas.width/(716+73*speed)
    ctx.setTransform(scale,0,0,scale,canvas.width/2,canvas.height/2-28*scale)
    ctx.clearRect(-500,-500,1000,1000)
    const stations=Array.from({length:8},(_,i)=>({a:angle+i*tau/8,number:'0'+(i+1)}))
    stations.sort((l,r)=>Math.cos(l.a)-Math.cos(r.a))
    drum(76,167,19,metal,'#55555a')
    drum(64,167,12,red,'#333')
    drum(40,168,24,metal,'#393939')
    drum(-23,149,46,metal,'#393a40')
    drum(-29,149,6,red,'#47474c')
    stations.slice(0,4).forEach((station)=>vial(station,speed))
    drum(-42,126,12,metal,'#a8aaaf')
    for(let i=0;i<8;i++){
      ctx.save()
      const a = angle+(i+.5)*tau/8
      ctx.translate(110*Math.sin(a),74*Math.cos(a))
      oval(-42,9,'#343438')
      ctx.restore()
    }
    drum(-50,97,8,metal,'#2d2e31')
    drum(-55,84,6,red,'#5a5a5b')
    drum(-59,83,5,metal,'#efeeed')
    ctx.save()
    ctx.translate(0,-59)
    ctx.scale(1.7,1.2)
    ctx.rotate(-angle)
    ctx.translate(-18,-21)
    ctx.fillStyle='#e21b18'
    ctx.fill(new Path2D('M18 0C15 7 2 18 2 26a16 16 0 0 0 32 0C34 18 21 7 18 0Z'))
    ctx.fillStyle='white'
    ctx.fill(new Path2D('M9 23q0 11 10 13Q5 36 9 23'))
    ctx.restore()
    stations.slice(4).forEach((station)=>vial(station,speed))
  }
  const resize = new ResizeObserver(() => {
    if (!root.clientWidth || !root.clientHeight) return
    canvas.width = root.clientWidth*Math.min(devicePixelRatio,2)
    canvas.height = root.clientHeight*Math.min(devicePixelRatio,2)
    render()
    root.classList.add('ready')
  })
  resize.observe(root)
  return render
}
