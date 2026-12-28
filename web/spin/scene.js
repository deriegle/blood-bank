import * as THREE from '/vendor/three/three.module.min.js'

const TAU = Math.PI * 2
const vector = (x, y, z) => new THREE.Vector3(x,y,z)

function texture(width, height, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  paint(canvas.getContext('2d'), width, height)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// Equirectangular light tent with long strip lights for chrome reflections.
function softboxes() {
  const env = texture(1024, 512, (ctx,w,h) => {
    const gradient = ctx.createLinearGradient(0,0,0,h)
    for (const [x,color] of [[0,'#f7f7f6'],[.26,'#838486'],[.37,'#f4f3f1'],[.49,'#444449'],[.56,'#0d1013'],[.64,'#c2c2c2'],[.85,'#59595c'],[1,'#333235']]) {
      gradient.addColorStop(x,color)
    }
    ctx.fillStyle = gradient
    ctx.fillRect(0,0,w,h)
    for (const [left,top,width,height,color] of [
      [0,95,130,255,'#fff'],[143,57,52,335,'#151518'],[200,90,24,285,'white'],
      [323,124,30,195,'#131313'],[355,105,83,269,'#fff'],[472,58,9,330,'white'],
      [569,30,172,380,'#19191b'],[577,90,40,305,'white'],[628,100,7,290,'white'],
      [800,88,120,270,'#fff'],[949,70,35,370,'#16161a']
    ]) {
      ctx.fillStyle = color
      ctx.fillRect(left,top,width,height)
    }
  })
  env.mapping = THREE.EquirectangularReflectionMapping
  return env
}

function lidArt() {
  return texture(512,512,(ctx) => {
    ctx.translate(256,256)
    const satin = ctx.createRadialGradient(-100,-200,0,0,0,285)
    satin.addColorStop(0,'#fff')
    satin.addColorStop(1,'#c7c8c9')
    ctx.fillStyle = satin
    ctx.fillRect(-256,-256,512,512)
    ctx.fillStyle = '#383839'
    for(let i=0;i<96;i++) {
      ctx.rotate(TAU/96)
      ctx.fillRect(-1,-236,2,i%12 ? 9 : 25)
    }
    ctx.save()
    ctx.scale(6,6)
    ctx.translate(-18,-21)
    ctx.fillStyle = '#e21b18'
    ctx.fill(new Path2D('M18 0C15 7 2 18 2 26a16 16 0 0 0 32 0C34 18 21 7 18 0Z'))
    ctx.fillStyle = 'white'
    ctx.fill(new Path2D('M9 23q0 11 10 13Q5 36 9 23'))
    ctx.restore()
  })
}

function capArt(index) {
  return texture(192,192,(ctx) => {
    ctx.fillStyle = '#e8e6e4'
    ctx.fillRect(0,0,192,192)
    ctx.fillStyle = '#111216'
    ctx.font = 'bold 76px monospace'
    ctx.textAlign = 'center'
    ctx.fillText('0' + (index+1),96,121)
  })
}

function labelArt() {
  return texture(512,128,(ctx) => {
    ctx.fillStyle = '#f7f7f5'
    ctx.fillRect(0,0,512,128)
    ctx.fillStyle = '#191919'
    for (let x=16;x<504;x+=7+(x%5)) {
      ctx.fillRect(x,12,2+(x%5),79)
    }
    ctx.font = 'bold 24px monospace'
    ctx.fillText('     BB    08   005   •   15245',8,119)
  })
}

function capSides() {
  return texture(512,64,(ctx) => {
    const shade = ctx.createLinearGradient(0,0,0,64)
    shade.addColorStop(0,'#e7e4e3')
    shade.addColorStop(.72,'#fff')
    shade.addColorStop(1,'#c0c1c0')
    ctx.fillStyle = shade
    ctx.fillRect(0,0,512,64)
    for(let i=0;i<512;i+=16) {
      ctx.fillStyle='rgba(17,16,14,.55)'
      ctx.fillRect(i,0,3,64)
      ctx.fillStyle='rgba(61,58,48,.22)'
      ctx.fillRect(i+3,0,3,64)
    }
  })
}

function mount(parent, object, y=0, z=0) {
  object.position.set(0,y,z)
  parent.add(object)
  return object
}

function mesh(parent, shape, finish, y, z) {
  return mount(parent, new THREE.Mesh(shape,finish),y,z)
}

function turnProfile(points) {
  return new THREE.LatheGeometry(points.map(([r,y])=>new THREE.Vector2(r,y)),96)
}

function drum(parent, radius,height,y,finish,bevel = 0) {
  const h = height/2
  const geometry = bevel ? turnProfile([[0,-h],[radius-bevel,-h],[radius,-h+bevel],[radius,h-bevel],[radius-bevel,h],[0,h]]) : new THREE.CylinderGeometry(radius,radius,height,96)
  return mesh(parent, geometry, finish,y)
}

function face(parent, radius, y, material) {
  const disk = mesh(parent,new THREE.CircleGeometry(radius,80),material,y)
  disk.rotation.x = -Math.PI/2
  return disk
}

const finish = (color,metalness=0,roughness=.34,extra={}) =>
  new THREE.MeshStandardMaterial({color,metalness,roughness,...extra})
const flat = (color,map=null) => new THREE.MeshBasicMaterial({color,map})

// A closed rounded-bottom sample tube. The glass is a separate shell over
// the red core. The pooled lowlights and white streaks follow the view vector.
function tubeProfile(r,top) {
  const points = [[0,-1.47-r]]
  for (let i=1;i<=12;i++) {
    const a = Math.PI/2 * i/12
    points.push([r*Math.sin(a),-1.47-r*Math.cos(a)])
  }
  points.push([r,top-.04],[r-.012,top],[0,top])
  return turnProfile(points)
}

function buildRotor(scene) {
  const wheel = mount(scene,new THREE.Group())
  const stainless = finish(0xd6d7d8,.97,.22)
  const mirror = finish(0xf0f0ef,1,.075)
  const brushed = finish(0xb4b4b7,.85,.36)
  const rubber = finish(0x202027,.15,.57)
  const carbide = finish(0x38383c,.78,.29)
  const seam = finish(0x16161a,.55,.35)
  const signal = finish(0xb70904,.17,.27,{emissive:0x520300})
  const chalk = finish(0xfaf8f6,.08,.47)
  const ribbed = finish(0xffffff,.1,.41,{map:capSides()})
  const sticker = finish(0xffffff,0,.58,{map:labelArt()})
  const glass = new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      varying vec3 n;
      varying float level;
      void main(){
        n=normalMatrix*normal;
        level=position.y;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 n;
      varying float level;
      void main(){
        vec3 normal=normalize(n);
        float rim=pow(1.-clamp(normal.z,0.,1.),1.75);
        float softbox=pow(max(dot(normal,normalize(vec3(-.62,.28,.81))),0.),55.);
        float glint=pow(max(dot(normal,normalize(vec3(.90,.1,.44))),0.),42.);
        float hit=.38*softbox+.6*glint;
        float gap=smoothstep(-.435,-.41,level);
        float opacity=.026 + .64*rim + hit + gap*.26;
        vec3 glass=mix(vec3(1.),vec3(.40,.44,.49),max(gap,rim)-hit);
        gl_FragColor=vec4(glass,opacity);
        #include <colorspace_fragment>
      }`
  })
  const fluid = finish(0x800008,.44,.105,{emissive:0x360005})
  const surface = finish(0x550005,.2,.17)
  const glassLip = finish(0xe1e7eb,.66,.24)
  const shellShape = tubeProfile(.286,.015)
  const coreShape = tubeProfile(.261,-.405)
  const cylinders = new Map()
  function sleeve(parent,radius,height,y,material,closed=false) {
    const key = [radius,height,closed].join(',')
    if(!cylinders.has(key)) cylinders.set(key,new THREE.CylinderGeometry(radius,radius,height,48,1,!closed))
    return mesh(parent,cylinders.get(key),material,y)
  }

  // Non-rotating foundation, motor spindle and stepped bearing race.
  drum(scene,1.57,.15,-1.22,rubber,.035)
  drum(scene,1.69,.18,-1.105,brushed,.036)
  drum(scene,1.67,.085,-.978,seam)
  drum(scene,1.68,.042,-.965,signal)
  drum(scene,1.672,.32,-.78,stainless,.044)
  drum(scene,1.51,.075,-.613,carbide,.02)
  drum(scene,.94,.39,-.432,mirror,.058)
  drum(scene,1.07,.1,-.33,seam)
  drum(wheel,1.55,.18,-.179,brushed,.042)
  drum(wheel,1.55,.053,-.062,mirror)
  drum(wheel,1.51,.31,.101,carbide,.04)
  drum(wheel,1.53,.058,.244,signal,.01)
  drum(wheel,1.5,.11,.319,stainless,.02)
  drum(wheel,1.39,.04,.376,seam)
  drum(wheel,1.265,.17,.441,brushed,.029)
  drum(wheel,1.16,.043,.535,mirror)
  drum(wheel,.995,.134,.592,carbide,.035)
  drum(wheel,.84,.056,.675,signal)
  drum(wheel,.847,.067,.731,mirror,.015)
  drum(wheel,.764,.024,.775,rubber)
  face(wheel,.728,.79,flat(0xffffff,lidArt()))

  const sockets = []
  const arm = new THREE.BoxGeometry(.76,.258,.62)
  const bolt = new THREE.CylinderGeometry(.114,.114,.058,32)
  const hex = new THREE.CylinderGeometry(.061,.061,.012,6)
  for(let i=0;i<8;i++) {
    const station = mount(wheel,new THREE.Group())
    station.rotation.y = TAU*i/8
    mesh(station,arm,brushed,.106,1.57)
    const pivot = mount(station,new THREE.Group(),.22,1.908)
    sockets.push(pivot)
    // The trunnion is fixed, but the vial swings outward as the rotor accelerates.
    const pin = sleeve(pivot,.115,.91,0,mirror,true)
    pin.rotation.z=Math.PI/2
    sleeve(pivot,.378,.31,0,stainless,true)
    sleeve(pivot,.392,.045,.123,mirror,true)
    sleeve(pivot,.383,.055,-.161,rubber,true)
    sleeve(pivot,.31,.04,-.2,mirror,true)
    sleeve(pivot,.302,.077,.158,rubber,true)
    sleeve(pivot,.286,.315,.333,sticker,true)
    sleeve(pivot,.326,.086,.506,signal,true)
    sleeve(pivot,.342,.039,.553,mirror,true)
    sleeve(pivot,.349,.271,.703,ribbed,true)
    sleeve(pivot,.342,.043,.848,chalk,true)
    sleeve(pivot,.294,.018,.875,rubber,true)
    face(pivot,.278,.886,flat(0xffffff,capArt(i)))
    sleeve(pivot,.271,.027,-.407,surface,true)
    sleeve(pivot,.285,.021,-.225,glassLip,true)
    mesh(pivot,coreShape,fluid)
    mesh(pivot,shellShape,glass)
    const screw = mount(wheel,new THREE.Group())
    screw.rotation.y=TAU*(i+.5)/8
    mesh(screw,bolt,mirror,.549,1.078)
    mesh(screw,hex,seam,.583,1.078)
  }

  // Projected streaks are deliberately sparse so the samples stay legible at speed.
  const streaks = []
  for (let i=0;i<8;i++) {
    const material = new THREE.MeshBasicMaterial({
      color:0xe01b1c,side:THREE.DoubleSide,transparent:true,opacity:0,depthWrite:false
    })
    const r = 3.14 + (i%3)*.073
    const ring = mesh(wheel,new THREE.RingGeometry(r,r+.021,48,1,i*TAU/8,.52),material,-.46-(i%2)*.11)
    ring.rotation.x=-Math.PI/2
    streaks.push(ring)
  }
  return (rotation,speed) => {
    wheel.rotation.y=rotation
    for (const pivot of sockets) {
      pivot.rotation.x = -.643 - .54*speed
      pivot.position.z = 1.908 + .105*speed
    }
    for(const ring of streaks) {
      ring.visible=speed>.1
      ring.material.opacity=.54*speed
    }
  }
}

export function centrifuge(root, fallback) {
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'})
  if (!gl) throw Error('WebGL 2 unavailable')
  const renderer = new THREE.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true})
  renderer.setClearColor(0,0)
  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-3.58,3.58,3,-3,.1,30)
  camera.position.copy(vector(0,8,9))
  camera.lookAt(0,-.19,0)
  scene.environment = softboxes()
  scene.environmentIntensity = 1.1
  const key = new THREE.DirectionalLight(0xfff9f3,2.35)
  key.position.set(-4,6,5)
  scene.add(key)
  const edge = new THREE.DirectionalLight(0xfffaff,1.55)
  edge.position.set(3,4,-3)
  scene.add(edge)
  const setAngle = buildRotor(scene)
  let orientation = 0
  let speed = 0
  function render(angle=orientation, motion=speed) {
    orientation = angle
    speed = motion
    setAngle(angle,motion)
    const radius = 3.52+.46*motion
    const height = radius*root.clientHeight/Math.max(1,root.clientWidth)
    camera.left=-radius
    camera.right=radius
    camera.top=height-.28
    camera.bottom=-height-.28
    camera.updateProjectionMatrix()
    renderer.render(scene,camera)
  }
  root.replaceChildren(canvas)
  const resize = new ResizeObserver(() => {
    renderer.setPixelRatio(Math.min(2, Math.max(1.5,devicePixelRatio)))
    renderer.setSize(root.clientWidth,root.clientHeight,false)
    render()
  })
  resize.observe(root)
  canvas.addEventListener('webglcontextlost',() => {
    resize.disconnect()
    renderer.dispose()
    fallback()
  },{once:true})
  return render
}
