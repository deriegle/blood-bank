import * as T from '/vendor/three/three.module.min.js'

export const tau = 2*Math.PI
export const vec = (x,y,z)=>new T.Vector3(x,y,z)
export const paint = (color,metalness=0,roughness=.36,extra={}) =>
  new T.MeshStandardMaterial({color,metalness,roughness,...extra})
export const lit = color => new T.MeshBasicMaterial({color})
export const steel = paint(0xc3d2d7,.88,.25)
export const polished = paint(0xe3f0f7,.96,.105)
export const graphite = paint(0x243039,.67,.32)
export const seal = paint(0x090e13,.14,.48)
export const enamel = paint(0xaec6cd,.43,.3)
export function add(parent,obj,x=0,y=0,z=0) {
  parent.add(obj)
  obj.position.set(x,y,z)
  return obj
}
export const group = (parent,x,y,z)=>add(parent,new T.Group(),x,y,z)
const cube=new T.BoxGeometry()
export function box(parent,m,x,y,z,w,h,d) {
  const obj=add(parent,new T.Mesh(cube,m),x,y,z)
  obj.scale.set(w,h,d)
  return obj
}
const cylinders=new Map()
export function cylinder(parent,m,r,h,y,x=0,z=0,n=40) {
  if (!cylinders.has(n)) cylinders.set(n,new T.CylinderGeometry(1,1,1,n))
  const obj=add(parent,new T.Mesh(cylinders.get(n),m),x,y,z)
  obj.scale.set(r,h,r)
  return obj
}
export function lathe(parent,m,profile,n=40) {
  return add(parent,new T.Mesh(new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),n),m))
}

// Batch repeated hardware in local space so the assembly can still move as one.
export function batch(root) {
  root.updateWorldMatrix(true,true)
  const inverse=root.matrixWorld.clone().invert(), sets=new Map()
  root.traverse(obj=>{
    if(!obj.isMesh || obj.isInstancedMesh) return
    const key=obj.geometry.id+'-'+obj.material.id
    if(!sets.has(key)) sets.set(key,[])
    sets.get(key).push(obj)
  })
  for(const meshes of sets.values()) {
    if(meshes.length<2) continue
    const inst=new T.InstancedMesh(meshes[0].geometry,meshes[0].material,meshes.length)
    meshes.forEach((mesh,i)=>{
      inst.setMatrixAt(i,mesh.matrixWorld.premultiply(inverse))
      mesh.removeFromParent()
    })
    root.add(inst)
  }
}

// A linear radiance map of the cool overhead panels and narrow side windows.
// Values above one give the glass bright highlights even at grazing angles.
function laboratory() {
  const w=512,h=256,data=new Float32Array(w*h*4)
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    const i=4*(x+y*w)
    let v=y<76 ? .12 : y<126 ? .04 : y<183 ? .22 : .42
    if(y>90 && y<199 && (x%97<4 || x%81<2)) v=3.1
    if(y>106 && y<169 && (x<15 || (x>260 && x<274) || (x>365 && x<370))) v=6
    if(y>175 && y<204 && x%120<73) v=4.2
    if(y>145 && y<155 && x%175<64) v=1.9
    data.set([v*.74,v*.93,v*1.05,1],i)
  }
  const map=new T.DataTexture(data,w,h,T.RGBAFormat,T.FloatType)
  map.mapping=T.EquirectangularReflectionMapping
  map.needsUpdate=true
  return map
}

// Thin, reflective tube wall over a solid volume of liquid. Its surface
// reflects the same window strips as the surrounding stainless steel.
const glass = paint(0xb7e5f2,.52,.095,{transparent:true,opacity:.28,depthWrite:true})
glass.onBeforeCompile = shader => {
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    float edge = 1.-abs(dot(normal,normalize(vViewPosition)));
    diffuseColor.a = clamp(.09 + .8*pow(edge,2.) + .37*max(outgoingLight.g-.34,0.),.09,.95);
    #include <opaque_fragment>
  `)
}
const cap=paint(0xccdce0,.14,.32)
const blue=paint(0x20367d,.13,.35)
const serum=paint(0xb20209,.03,.32)
serum.onBeforeCompile = shader => {
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    diffuseColor.rgb *= .18 + 1.17 * smoothstep(-.58,.39,vHeight);
  `).replace('void main() {','varying float vHeight; void main() {')
  shader.vertexShader=shader.vertexShader.replace('void main() {','varying float vHeight; void main() { vHeight=position.y;')
}
export function sample(vault) {
  const vial=new T.Group()
  lathe(vial,glass,[[0,0],[.17,0],[.207,.013],[.224,.042],[.23,.087],[.23,1.93],[.213,1.975],[.21,2.02]])
  cylinder(vial,polished,.205,.014,.041)
  const fluid=cylinder(vial,serum,.202,1,0)
  const surface=cylinder(vial,paint(0xb11a24,.02,.18),.204,.014,0)
  const lid=group(vial,0,1.98)
  cylinder(lid,graphite,.223,.045,-.022)
  lathe(lid,vault?blue:cap,[[0,0],[.24,0],[.254,.015],[.254,.204],[.244,.218],[.171,.218],[.162,.207],[.162,.173],[0,.173]])
  cylinder(lid,seal,.16,.014,.185)
  cylinder(lid,graphite,.118,.003,.193)
  // A curved paper identification band, printed on the lifted specimen.
  if(vault) {
    const paper=document.createElement('canvas')
    paper.width=512
    paper.height=240
    const ctx=paper.getContext('2d')
    ctx.fillStyle='#f5f6f2'
    ctx.fillRect(0,0,512,240)
    ctx.fillStyle='#14191e'
    for(let i=22;i<487;i+=5+(i%8)) ctx.fillRect(i,32,2+(i%5),131)
    ctx.font='35px monospace'
    ctx.fillText('BB   /   084  7216',36,209)
    const map=new T.CanvasTexture(paper)
    map.colorSpace=T.SRGBColorSpace
    add(vial,new T.Mesh(new T.CylinderGeometry(.232,.232,.43,28,1,true,-1.61,2.22),paint(0xffffff,0,.53,{map})),0,1.24)
  }
  return (parent,x,z,height)=>{
    fluid.scale.y=height
    fluid.position.y=.065+height/2
    surface.position.y=.065+height
    return add(parent,vial.clone(),x,0,z)
  }
}

// Lens blur uses camera-space depth, keeping the focal plane on the sample.
// The lightweight post-pass also adds fine sensor noise and a soft highlight rolloff.
const lens = `
uniform sampler2D photo, depths;
uniform float focus, aperture;
varying vec2 uv0;
void main(){
  float depth=texture2D(depths,uv0).r;
  float z=30./(60.-depth*59.5);
  float coc=clamp((1.-focus/z)*aperture,-.015,.015);
  vec3 c=texture2D(photo,uv0).rgb;
  float weights=1.;
  float angle=6.283*fract(dot(gl_FragCoord.xy,vec2(.4627,.7791)));
  vec2 dir=vec2(cos(angle),sin(angle));
  for(int i=0;i<22;i++){
    dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
    vec2 p=uv0+dir*vec2(.675,1.)*sqrt((float(i)+.5)/22.)*coc;
    vec3 pixel=texture2D(photo,p).rgb;
    float w=1.+min(3.,dot(pixel,vec3(.18,.42,.1)));
    c+=pixel*w;
    weights+=w;
  }
  c/=weights;
  c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);
  c=pow(c,vec3(.48));
  c*=1.-.52*dot(uv0-.5,uv0-.5);
  c+=(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5)*.036;
  gl_FragColor=vec4(c,1.);
}`
export function studio(canvas,context,vault) {
  const renderer=new T.WebGLRenderer({canvas,context})
  const scene=new T.Scene()
  scene.background=new T.Color(0x223540)
  scene.environment=laboratory()
  scene.environmentIntensity=.62
  const sun=add(scene,new T.DirectionalLight(0xe1f6ff,2.32),-5,8,3)
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  sun.castShadow=true
  sun.shadow.mapSize.set(1024,1024)
  sun.shadow.normalBias=.009
  sun.shadow.bias=-.00018
  Object.assign(sun.shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:.1,far:18})
  sun.shadow.camera.updateProjectionMatrix()
  add(scene,new T.DirectionalLight(0xd6edff,1.45),2,5,-5)
  const camera=new T.PerspectiveCamera(vault?29:34,800/540,.5,60)
  const target=new T.WebGLRenderTarget(800,540,{
    type:context.getExtension('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,
    depthTexture:new T.DepthTexture(800,540)
  })
  const uniforms={photo:{value:target.texture},depths:{value:target.depthTexture},focus:{value:8},aperture:{value:vault ? .032 : .038}}
  const post=new T.Scene()
  const screen=new T.OrthographicCamera(-1,1,1,-1,0,2)
  post.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms,vertexShader:'varying vec2 uv0; void main(){uv0=uv; gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:lens
  })))
  function render(focus,still) {
    const width=Math.round(Math.min(still?1400:720,Math.max(520,canvas.clientWidth*(still?2:1.35))))
    const height=Math.round(width*.675)
    if(canvas.width!==width || canvas.height!==height) renderer.setSize(width,height,false)
    if(target.width!==width) target.setSize(width,height)
    uniforms.focus.value=focus
    renderer.setRenderTarget(target)
    renderer.render(scene,camera)
    renderer.setRenderTarget(null)
    renderer.render(post,screen)
  }
  return {scene,camera,render}
}
