import * as T from '/vendor/three/three.module.min.js'
import {studio,group,add,vec,box,cylinder,lathe,batch,paint,lit,steel,polished,graphite,enamel,seal,sample,tau} from './studio.js'
import {ease} from './art.js'

const white=lit(0xffffff)
white.color.multiplyScalar(5)
const red=lit(0xff1406)
const wall=paint(0x304450,.25,.68)
function room(scene,vault) {
  const hall=group(scene)
  box(hall,wall,0,0,-24,66,28,1)
  box(hall,graphite,0,-4,0,65,.2,60)
  for(let i=-6;i<=6;i++) {
    const x=i*3.5
    box(hall,steel,x,0,-21,.43,16,.55)
    box(hall,graphite,x,0,-19,1.5,11,1.2)
    if(i%3 && !vault) box(hall,red,x+.45,2.85,-18.38,.13,.13,.05)
    for(let j=0;j<4;j++){
      box(hall,steel,x,5,-j*6,.2,.2,7)
      if(j>1 || !vault) box(hall,white,x+.6,(vault?5:3.85)+(i%2)*.26,-j*6,.71,.105,1.18)
    }
    if (!vault) continue
    const bay=group(hall,x,0,-6+Math.abs(i)*.36)
    bay.rotation.y=-i*.05
    box(bay,seal,0,1,-.3,3.45,10,.65)
    for(let row=0;row<14;row++){
      const y=row*.61-2
      box(bay,steel,0,y,.12,3.42,.075,.47)
      box(bay,graphite,0,y+.095,.16,3.41,.13,.48)
      for(let col=0;col<14;col++){
        if((row*13+col*37+i)%21===0) continue
        cylinder(bay,steel,.061,.31,y-.19,col*.23-1.5,.26,8)
      }
    }
    box(bay,steel,-1.72,1,.22,.074,10,.35)
    box(bay,i%3?white:red,1.28,2.99,.42,.12,.04,.04)
  }
  batch(hall)
}

function arc(parent,m,r,w,h,y) {
  const a=r-w/2,b=r+w/2
  lathe(parent,m,[[a,y],[a,y-h],[b,y-h],[b,y-.012],[b-.012,y],[a,y]],256)
}

export function conveyor(canvas,gl) {
  const {scene,camera,render}=studio(canvas,gl,false)
  room(scene,false)
  const rail=group(scene,-6,0,-8)
  const belt=group(rail)
  arc(rail,graphite,10,1.92,.78,-.17)
  arc(rail,steel,10,1.94,.25,-.33)
  arc(rail,seal,10,1.82,.07,-.12)
  for(const sign of [-1,1]) {
    arc(rail,enamel,10+sign*.88,.22,.34,-.11)
    arc(rail,polished,10+sign*.43,.065,.19,.046)
    arc(rail,graphite,10+sign*.48,.07,.16,.025)
  }
  arc(rail,seal,11.12,.33,.35,-.26)
  arc(rail,enamel,11.49,.42,.52,-.215)
  for(let i=0;i<390;i++){
    const rib=box(rail,graphite,0,-.235,0,.117,.05,.32)
    rib.rotation.y=tau*i/390
    rib.translateZ(11.12)
  }
  batch(rail)
  const step=tau/88, scan=Math.atan2(6,8)
  const make=sample(false)
  // Each tube travels with its socket and drive teeth around a common axis.
  const station=group(belt)
  box(station,steel,0,-.068,10,.684,.117,.8)
  cylinder(station,seal,.31,.047,.006,0,10)
  cylinder(station,polished,.281,.059,.018,0,10)
  cylinder(station,graphite,.249,.065,.03,0,10)
  for(let j=0;j<7;j++) {
    box(station,graphite,(j-3)*.107,-.135,10.64,.074,.042,.206)
  }
  for(let i=0;i<88;i++) {
    const g=i===0?station:add(belt,station.clone())
    g.rotation.y=i*step
    make(belt,10*Math.sin(i*step),10*Math.cos(i*step),1.48+.125*Math.sin(i*23))
  }
  batch(belt)
  const back=group(scene,-16,0,-7)
  arc(back,steel,10,1.36,.5,0)
  for(let i=0;i<44;i++) {
    const a=i*step
    cylinder(back,seal,.24,2,1,10*Math.sin(a),10*Math.cos(a),10)
    cylinder(back,enamel,.255,.22,2.1,10*Math.sin(a),10*Math.cos(a),10)
  }
  batch(back)
  const sensor=group(rail)
  sensor.rotation.y=scan
  box(sensor,graphite,0,-.06,10.88,.43,.24,.24)
  box(sensor,red,0,.062,10.88,.25,.01,.03)
  scene.traverse(o=>{ if(o.isMesh && !o.material.transparent){o.castShadow=true;o.receiveShadow=true} })
  let start=0,end=0
  function frame(t) {
    const travel=1-(1-t)**4*(1+4*t)
    belt.rotation.y=scan+start+(end-start)*travel
    const push=ease(t,.51,1)-ease(t,0,.23)
    camera.position.set(.07,2.94,7.35-.66*push)
    camera.lookAt(0,1.25,0)
    render(camera.position.distanceTo(vec(0,1,.1)),t===1)
  }
  frame(1)
  return {frame,start(slot){start=end%tau;end=start+(16+slot)*step}}
}

function gripper(scene) {
  const head=group(scene)
  const body=group(head)
  const collar=(r,h,y,m)=>cylinder(body,m,r,h,y)
  collar(.29,6,4.38,polished)
  collar(.63,1.18,2.23,enamel)
  collar(.641,.09,1.72,graphite)
  collar(.66,.12,1.87,steel)
  collar(.46,.72,1.13,steel)
  collar(.52,.13,1.47,graphite)
  collar(.49,.12,1.59,steel)
  collar(.5,.06,.78,polished)
  collar(.49,.14,.68,graphite)
  collar(.345,.19,.52,steel)
  for(let i=0;i<11;i++) collar(.473,.022,.87+.047*i,graphite)
  for(let i=0;i<10;i++) {
    const a=tau*i/10
    cylinder(body,polished,.038,.055,.58,.42*Math.sin(a),.42*Math.cos(a),6)
  }
  box(body,graphite,0,.35,0,.95,.2,.56)
  box(body,steel,0,.35,.282,.89,.16,.023)
  const jaws=[]
  for(const sign of [-1,1]) {
    const jaw=group(head)
    box(jaw,graphite,0,.078,0,.105,.39,.23)
    box(jaw,steel,0,.105,.121,.095,.29,.016)
    box(jaw,seal,-sign*.056,-.031,0,.022,.14,.196)
    cylinder(jaw,polished,.032,.029,.18,0,.14,6).rotation.x=Math.PI/2
    cylinder(body,seal,.032,.04,.35,sign*.35,.304,6).rotation.x=Math.PI/2
    const fitting=group(body,sign*.47,1.35,0)
    fitting.rotation.z=sign*tau/4
    cylinder(fitting,polished,.092,.19,0,0,0,6)
    cylinder(fitting,graphite,.064,.1,-.12)
    const path=new T.CatmullRomCurve3([vec(.57*sign,1.35,0),vec(.76*sign,1.26,0),
      vec(1.23*sign,.96,-.22),vec(1.72*sign,1.51,-.51),vec(1.66*sign,3.2,-.7),vec(1.65*sign,7,-.8)])
    add(body,new T.Mesh(new T.TubeGeometry(path,74,.047,12),sign===1?graphite:paint(0x759bae,.44,.25)))
    const hose=new T.CatmullRomCurve3([vec(.32*sign,.71,.26),vec(.62*sign,.62,.39),
      vec(1.1*sign,.59,.37),vec(1.83*sign,1.12,.16),vec(2.1*sign,2.4,-.18),vec(2*sign,6,-.2)])
    add(body,new T.Mesh(new T.TubeGeometry(hose,62,.027,10),polished))
    jaws.push({jaw,sign})
  }
  batch(body)
  return (x,y,z,close)=>{
    head.position.set(x,y,z)
    for(const {jaw,sign} of jaws) jaw.position.x=sign*(.386-.068*close)
  }
}

export function claw(canvas,gl) {
  const {scene,camera,render}=studio(canvas,gl,true)
  room(scene,true)
  const rack=group(scene)
  const shade=new T.MeshBasicMaterial({color:0x021023,opacity:.26,transparent:true,depthWrite:false})
  box(rack,graphite,0,-.56,-2.8,11,1.1,7.5)
  box(rack,steel,0,-.055,-2.8,11,.1,7.5)
  box(rack,steel,0,-.18,.96,11,.18,.04)
  for(let i=-5;i<=5;i++) cylinder(rack,graphite,.035,.019,-.18,i,.985,6).rotation.x=tau/4
  const make=sample(true), row=[]
  const cap=paint(0x20367d,.13,.35)
  for(let j=0;j<9;j++) for(let i=-7;i<=7;i++){
    const x=i*.713,z=-j*.704
    cylinder(rack,shade,.345,.002,.001,x+.027,z-.01,24)
    cylinder(rack,seal,.319,.015,.003,x,z,32)
    cylinder(rack,graphite,.263,.026,.005,x,z,24)
    if(j===0 && Math.abs(i)<=4) {
      row.push(make(scene,x,z,1.56+.09*Math.sin(i*7)))
    } else {
      cylinder(rack,cap,.254,.23,.133,x,z,32)
      cylinder(rack,seal,.164,.011,.246,x,z,24)
    }
  }
  batch(rack)
  for(const sign of [-1,1]) {
    const frame=group(scene,sign*4.87,0,-.35)
    cylinder(frame,steel,.135,8,2)
    cylinder(frame,graphite,.21,.27,.145)
    box(frame,steel,0,4.75,0,1.04,1.07,1.63)
  }
  const move=gripper(scene)
  scene.traverse(o=>{ if(o.isMesh && !o.material.transparent){o.castShadow=true;o.receiveShadow=true} })
  let old=4,selected=4
  function frame(t){
    // Return over the empty socket before lowering. Traverse only with
    // raised jaws, and finish the vertical lift before carrying forward.
    const down=ease(t,.09,.265),slide=ease(t,.33,.49),lift=ease(t,.65,.9),carry=ease(t,.9,1)
    const x=((old-4)*ease(t,0,.09)+(selected-old)*slide)*.713*(1-carry)
    const high=1-down+lift
    const y=.14+2.82*high
    const z=.72*(1-ease(t,0,.09)+carry)
    for(let i=0;i<row.length;i++) row[i].position.set((i-4)*.713,-1.95,0)
    if(high>0) row[t<.3?old:selected].position.set(x,y-2.09,z)
    const clear=.44*(ease(t,.295,.33)-ease(t,.49,.56))
    move(x,y+clear,z,1-ease(t,.265,.295)+ease(t,.56,.65))
    camera.position.set(3.75,4.31,10.2)
    camera.lookAt(x*.32,1.92,0)
    render(camera.position.distanceTo(vec(x,1.6,z)),t===1)
  }
  frame(1)
  return {frame,start(slot){old=selected;selected=(old+1+slot)%9}}
}
