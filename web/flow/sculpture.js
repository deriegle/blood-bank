import { Vector3, CatmullRomCurve3, BufferGeometry, Float32BufferAttribute } from '/vendor/three/three.module.min.js'

// Swept sections build one sculpture. Coordinates are in the drawing's 400 × 490 space.
const { sin, cos, PI, sqrt, exp, max, min, floor } = Math
const tau = 2 * PI
const point = (x, y, z) => new Vector3(x-200, 245-y, z)
const scale = (a,b,t) => a+(b-a)*t
const clamp = t => max(0,min(1,t))

// Catmull-Rom interpolation through measured cross sections.
function profile(points, t) {
  const n = points.length-1, f = clamp(t)*n, i = min(n-1, floor(f)), u = f-i
  const a = points[max(0,i-1)], b = points[i], c = points[i+1], d = points[min(n,i+2)]
  return b.map((p,j) => p + u*.5*(c[j]-a[j]+u*(2*a[j]-5*p+4*c[j]-d[j]+u*(-a[j]+3*p-3*c[j]+d[j]))))
}

// The ventricular groove, chamber twist, and veins share the same curved surface.
function ventricle(v, angle) {
  const [x,y,w,h] = profile([
    [166,123,.01,.01],[172,134,65,42],[184,158,105,65],[193,194,128,83],
    [198,229,145,100],[205,266,153,110],[215,307,149,110],[231,344,136,101],
    [249,380,116,87],[267,411,93,70],[282,437,68,52],[293,455,46,35],
    [299,465,24,22],[300,468,.01,.01],
  ],v)
  const groove = .14 + .27*sin(PI*v)
  const crease = .15*exp(-((angle-groove)**2)/.019)
  const z = h*cos(angle)*(1 - crease + .045*cos(3*angle+4*v))
  return point(x+w*sin(angle),y,z-12)
}

export function sculpture() {
  const positions=[], levels=[], faces=[]
  function skin(rows,cols,getPoint,level) {
    const first = levels.length
    for(let j=0;j<=rows;j++) {
      const t = j/rows
      for(let k=0;k<cols;k++) {
        const p = getPoint(t,tau*k/cols)
        positions.push(p.x,p.y,p.z)
        levels.push(typeof level==='function'?level(t):level)
        if(j===0) continue
        const a = first+(j-1)*cols+k, b = first+(j-1)*cols+(k+1)%cols
        faces.push(a,b,a+cols,b,b+cols,a+cols)
      }
    }
  }
  skin(144,180,(v,a)=>ventricle(v,a>PI?a-tau:a),1)
  function chamber(points,light) {
    skin(70,80,(t,a)=>{
      const [x,y,z,w,h]=profile(points,t)
      const r = 1+.045*cos(3*a+6*t)+.018*sin(5*a-t*4)
      return point(x+w*sin(a)*r,y,z+h*cos(a)*r)
    },light)
  }
  chamber([[79,129,4,.1,.1],[72,144,31,29,31],[60,178,24,37,55],[56,218,11,38,55],
    [61,253,4,37,41],[79,292,-4,26,22],[100,303,-5,.1,.1]],.94)
  chamber([[97,119,57,.1,.1],[103,129,60,30,24],[108,144,64,42,38],
    [106,167,65,49,36],[96,187,62,39,30],[77,212,51,28,27],[58,234,33,.1,.1]],1.02)
  chamber([[303,153,30,.1,.1],[308,162,37,31,23],[311,181,35,38,28],[307,206,37,36,28],
    [302,221,36,21,13],[292,225,32,.1,.1]],.98)

  // Hollow vessels have a rolled rim, a real inner wall, and a recessed end.
  function tube(path,radius,light=1) {
    const curve = new CatmullRomCurve3(path.map(p=>point(...p)))
    const steps = 42, frame = curve.computeFrenetFrames(steps,false)
    const end = curve.getPointAt(1), size = radius.at(-1)
    const lip = [[0,1],[.056,.98],[.088,.93],[.094,.86],[.065,.8],[0,.77],[-.24,.77],[-.53,.76],[-.86,.76],[-.9,.01]]
    const rows = steps+lip.length-1
    const centers = Array.from({length:steps+1},(_,i)=>curve.getPointAt(i/steps))
    skin(rows,52,(t,a)=>{
      const i = Math.round(t*rows), k = min(i,steps)
      const [shift,f] = lip[i-k]
      const r = (k===steps?size:profile(radius.map(x=>[x]),k/steps)[0])*f
      return (i<=steps?centers[i]:end).clone().addScaledVector(frame.tangents[k],size*shift)
        .addScaledVector(frame.normals[k],cos(a)*r).addScaledVector(frame.binormals[k],sin(a)*r)
    },t=>light*(1-.95*clamp((t*rows-steps-4)/3)))
  }

  tube([[110,244,-23],[67,195,0],[57,142,8],[43,79,18],[37,58,28]],[33,31,26],.86)
  tube([[98,181,-1],[68,151,-7],[41,134,-1],[16,130,10]],[23,16],.83)
  tube([[234,206,-46],[309,177,-18],[363,148,-11],[385,139,1]],[30,21,16],.78)
  tube([[252,229,-51],[315,201,-11],[368,185,-3],[387,184,4]],[24,17,13],.84)

  tube([[146,191,28],[145,113,26],[178,69,16],[225,65,9],[261,87,-5],[258,149,-68],[228,214,-83]],[42,42,39,35,32],1)
  tube([[161,102,21],[152,60,22],[139,31,29],[131,16,39]],[26,19,16],.99)
  tube([[194,79,10],[194,45,14],[191,21,19],[189,9,27]],[22,15,13],1.04)
  tube([[237,85,10],[243,54,13],[250,34,18],[258,20,31]],[23,17,15],1)
  tube([[173,227,29],[186,186,66],[216,145,87],[274,115,73],[331,97,62],[360,89,75]],[31,46,39,27,24],1.05)
  tube([[242,139,23],[301,104,18],[318,69,20],[337,55,28]],[26,19,13],.89)

  function artery(path,r) {
    const curve = new CatmullRomCurve3(path.map(([v,a])=>ventricle(v,a).add(new Vector3(0,0,r*.075))))
    const n=path.length*6, frames=curve.computeFrenetFrames(n,false)
    const centers=Array.from({length:n+1},(_,i)=>curve.getPointAt(i/n))
    skin(n,r>4?14:9,(t,a)=>{
      const i=Math.round(t*n), size = r*(1-.86*t)*min(1,15*(1-t),25*t)
      return centers[i].clone().addScaledVector(frames.normals[i],size*cos(a)).addScaledVector(frames.binormals[i],size*sin(a))
    },1.12)
  }
  artery([[.24,.51],[.30,.38],[.36,.46],[.42,.39],[.49,.43],[.55,.32],[.61,.36],[.66,.28],[.72,.36],[.8,.27],[.86,.39],[.95,.33]],10)
  artery([[.30,.38],[.28,.14],[.26,-.2],[.23,-.4],[.25,-.77],[.32,-1.10],[.43,-1.32]],7)
  artery([[.25,-.72],[.30,-.56],[.39,-.65],[.45,-.5],[.55,-.55],[.63,-.44],[.71,-.49]],6)
  artery([[.31,.39],[.27,.59],[.25,.87],[.27,1.04],[.33,1.37]],6.5)
  artery([[.36,.42],[.38,.55],[.42,.67],[.47,.71],[.54,.85],[.64,.9]],5.8)
  artery([[.47,.71],[.5,.64],[.54,.65],[.59,.72]],2.6)
  artery([[.46,.43],[.49,.2],[.54,.09],[.59,.01],[.61,-.12],[.68,-.19]],5)
  artery([[.53,.09],[.55,-.06],[.55,-.14],[.59,-.31]],2.7)
  artery([[.6,.33],[.62,.47],[.69,.53],[.72,.67],[.81,.78]],4)
  artery([[.68,.3],[.72,.1],[.80,.034],[.87,-.08]],3.6)
  artery([[.28,-.21],[.33,-.07],[.4,.01],[.43,.15],[.47,.23]],4)
  artery([[.28,-.21],[.33,-.23],[.38,-.31],[.42,-.27],[.47,-.32]],2.9)
  artery([[.37,-.64],[.41,-.92],[.46,-1.07],[.54,-1.24]],3.6)
  artery([[.52,-.53],[.56,-.71],[.62,-.77]],2.8)
  artery([[.26,.89],[.32,.86],[.39,.98],[.43,1.27]],3.8)
  const geometry = new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setAttribute('level',new Float32BufferAttribute(levels,1))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  return geometry
}
