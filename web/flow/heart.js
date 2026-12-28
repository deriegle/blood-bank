import { Mesh, OrthographicCamera, Scene, ShaderMaterial, WebGLRenderer, DoubleSide, Float32BufferAttribute } from '/vendor/three/three.module.min.js'
import { sculpture } from './sculpture.js'

// Project the front surface once for soft self-shadows. The same depth map can
// rasterize a still model on browsers without a WebGL2 context.
function bake(geometry, canvas, software) {
  const side = software ? 790 : 490, count = side*side, scale = side/540
  const depth = new Float32Array(count).fill(-500)
  const p=geometry.attributes.position.array, indices=geometry.index.array
  const level=geometry.attributes.level.array
  const levels = software && new Float32Array(count)
  const normals = geometry.attributes.normal.array
  const lit = software && new Float32Array(count*3)
  const screen = p.map((v,i)=>i%3===2?v:side/2+v*scale*(i%3?-1:1))

  for (let i=0;i<indices.length;i+=3) {
    const a=3*indices[i], b=3*indices[i+1], c=3*indices[i+2]
    const x0=screen[a], y0=screen[a+1], x1=screen[b], y1=screen[b+1], x2=screen[c], y2=screen[c+1]
    const maxX=Math.min(side-1,Math.max(x0,x1,x2)), maxY=Math.min(side-1,Math.max(y0,y1,y2))
    const minX=Math.max(0,Math.ceil(Math.min(x0,x1,x2))), minY=Math.max(0,Math.ceil(Math.min(y0,y1,y2)))
    const det=(y1-y2)*(x0-x2)+(x2-x1)*(y0-y2)
    if (Math.abs(det)<.0001) continue
    for(let y=minY;y<=maxY;y++) for(let x=minX;x<=maxX;x++) {
      const u=((y1-y2)*(x-x2)+(x2-x1)*(y-y2))/det
      const v=((y2-y0)*(x-x2)+(x0-x2)*(y-y2))/det
      const w=1-u-v
      if(u<0||v<0||w<0) continue
      const z=u*p[a+2]+v*p[b+2]+w*p[c+2]
      const idx=y*side+x
      if(z<=depth[idx]) continue
      depth[idx]=z
      if(software){
        levels[idx]=u*level[a/3]+v*level[b/3]+w*level[c/3]
        for(let k=0;k<3;k++) lit[idx*3+k]=u*normals[a+k]+v*normals[b+k]+w*normals[c+k]
      }
    }
  }
  const samples = []
  for(let i=0;i<24;i++){
    const a=i*2.4, r=4+35*(i/24)**1.7
    samples.push([Math.round(Math.cos(a)*scale*r)+side*Math.round(Math.sin(a)*scale*r),r])
  }
  const occ=(idx,z)=>{
    let shade=0
    for(let i=0;i<samples.length;i++) {
      const [offset,r]=samples[i], d=depth[idx+offset]-z-r*.9
      if(d>0) shade+=Math.min(1,d/(r*.95))
    }
    return Math.max(.34,1-shade*.064)
  }
  if(!software) {
    const shade = level.map((_,i)=>occ(Math.round(screen[i*3])+side*Math.round(screen[i*3+1]),screen[i*3+2]))
    geometry.setAttribute('shade',new Float32BufferAttribute(shade,1))
    return
  }
  canvas.width=canvas.height=side
  const ctx=canvas.getContext('2d')
  const pixels=ctx.createImageData(side,side)
  for(let i=0;i<count;i++) {
    if(depth[i]===-500) continue
    const k=i*3, sign=lit[k+2]>0?1:-1
    const x=lit[k]*sign,y=lit[k+1]*sign,z=lit[k+2]*sign
    const s=levels[i]*occ(i,depth[i])
    const key=Math.max(0,-x*.48+y*.63+z*.61)
    const spec=Math.pow(Math.max(0,-x*.27+y*.46+z*.846),55)
    const rim=Math.pow(Math.max(0,x*.81+y*.2+z*.55),45)
    const bright=Math.pow(1-z,2)
    const red=(.22+.56*key+.68*bright+.22*z)*s
    const glint=(.56*spec+.63*rim+.14*bright)*s*s
    pixels.data[i*4]=(red+glint)*255
    pixels.data[i*4+1]=(.024*red+.083*key+glint)*255
    pixels.data[i*4+2]=(.076*red+.067*key+glint)*255
    pixels.data[i*4+3]=255
  }
  ctx.putImageData(pixels,0,0)
}

const vertexShader = `
  attribute float level, shade;
  uniform float beat;
  varying vec3 n, p;
  varying float ao, red;
  void main(){
    vec3 q = position;
    float chamber = 1.0-smoothstep(0.0,140.0,q.y);
    float squeeze = beat*chamber;
    // The apex pulls upward and inward while the root stays anchored.
    q.x = (q.x-25.0)*(1.0-.075*squeeze)+25.0-5.0*squeeze;
    q.z *= 1.0-.058*squeeze;
    q.y += (34.0-q.y)*.056*squeeze;
    q += normal*(beat*1.2*(1.0-chamber));
    n = normalMatrix*normal;
    ao=shade;
    red=level;
    p = q;
    gl_Position = projectionMatrix*modelViewMatrix*vec4(q,1.);
  }
`
const fragmentShader = `
  varying vec3 n, p;
  varying float ao, red;
  uniform float beat;
  float lobe(vec3 N, vec3 H, float sharpness) {
    return pow(max(0.,dot(N,normalize(H))),sharpness);
  }
  void main(){
    vec3 N=normalize(n);
    if (N.z<0.) N=-N;
    vec3 L=normalize(vec3(-.63,.76,.53));
    float glow=max(0.,dot(N,L));
    float side=max(0.,dot(N,normalize(vec3(.86,.38,.13))));
    float fresnel=pow(1.0-N.z,2.1);
    float level=red*ao;
    float s=clamp(level*.6+.4,0.,1.);
    float variance=.045*sin(.074*p.x+.052*p.y)+.035*sin(.055*p.z-.062*p.y);
    float light=(.14+.58*glow+.225*N.z+.29*side+variance)*level;
    vec3 c=vec3(light*1.09,.04*light*light,.075*light);
    c += vec3(.71,.032,.022)*fresnel*level;
    c += vec3(.29,.012,.016)*lobe(N,vec3(-.65,-.66,.54),6.)*level;
    c += vec3(.19,.044,.08)*side*side*level;
    float box=lobe(N,vec3(-.32,.47,.82),47.);
    float key=lobe(N,vec3(-.32,.47,.82),145.);
    float strip=lobe(N,vec3(.83,.28,.48),80.);
    float fill=lobe(N,vec3(-.75,.26,.60),85.);
    float softbox=lobe(N,vec3(-.13,.20,.96),24.);
    float reflection=(.35*box+.51*key+.82*strip+.36*fill+.145*softbox);
    float lamps=light+.15;
    c += vec3(1.,.79,.75)*reflection*s*lamps*level;
    c += vec3(.91,.38,.36)*fresnel*fresnel*level*max(0.,N.y*.76+.28);
    c += vec3(.076,.012,.01)*beat*level;
    gl_FragColor=vec4(c,1.);
  }
`

export function makeHeart(canvas) {
  const geometry=sculpture()
  const context=canvas.getContext('webgl2',{antialias:true,alpha:true,powerPreference:'low-power'})
  if(!context) {
    bake(geometry, canvas, true)
    geometry.dispose()
    return (beat,x,y)=>{
      canvas.style.transform=`perspective(900px) rotateY(${x*8}deg) rotateX(${y*8}deg) scale(${1-beat*.053})`
    }
  }
  bake(geometry,canvas,false)
  const renderer=new WebGLRenderer({canvas,context,antialias:true,alpha:true})
  const camera=new OrthographicCamera(-270,270,270,-270,1,1400)
  camera.position.z=800
  const scene=new Scene()
  const material=new ShaderMaterial({side:DoubleSide,uniforms:{beat:{value:0}},vertexShader,fragmentShader})
  const heart=new Mesh(geometry,material)
  scene.add(heart)
  function resize() {
    const size=Math.min(1150,Math.round(canvas.clientWidth*Math.min(devicePixelRatio,2)))
    if(size>0 && size!==canvas.width) {
      renderer.setSize(size,size,false)
      renderer.render(scene,camera)
    }
  }
  new ResizeObserver(resize).observe(canvas)
  resize()
  return (beat,x,y)=>{
    material.uniforms.beat.value=beat
    heart.rotation.set(.03+y*.22,-.12+x*.46,-.066+beat*.021)
    renderer.render(scene,camera)
  }
}
