import { DynamicDrawUsage, MathUtils, Vector3 } from 'three'

const { clamp, lerp } = MathUtils
const rest = [.87,.15,.045,-.096,-.252]
const limits = [[.12,1.3],[-.04,.46],[-.16,.2],[-.32,.1],[-.57,.05]]

// Curl and fan travel with the palm. A wrist-only observation can keep
// moving the arm even when there is no identifiable finger in the crop.
export function fingerPose() {
  const curl = new Float32Array(5), fan = new Float32Array(rest)
  const pose = {amount:0,curl,fan,measure,reset}
  function measure(cue,alpha) {
    const valid=cue.curls?.length===5 && cue.curls.every(Number.isFinite)
    const first = pose.amount<.01
    pose.amount=lerp(pose.amount,valid?1:0,alpha)
    if(!valid)return
    for(let i=0;i<5;i++){
      const raw=cue.spread?.[i], range=limits[i]
      const angle=Number.isFinite(raw)?clamp(raw,range[0],range[1]):rest[i]
      // The padded knuckles permit a closed palm without crossing fingers.
      const spread=i>1?Math.min(fan[i-1]+.026,angle):angle
      curl[i]=lerp(curl[i],clamp(cue.curls[i],0,1),first?1:alpha)
      fan[i]=lerp(fan[i],spread,first?1:alpha)
    }
  }
  function reset(){pose.amount=0}
  return pose
}

const pad = Array.from({length:6},()=>new Vector3())
const support = Array.from({length:3},()=>new Vector3())
const scale = [1,1.065,.986,.822]
const spans = [.034,.028,.021,.009]
const fold = [1.42,2.23,2.72,3.06]
function indexToLittle(side,id,c,fan) {
  const height=.034-id*.023
  const angle=fan*(1-.81*c)
  const rise=Math.sin(angle), forward=Math.cos(angle)
  const root=side*(.031-.009*c)
  pad[0].set(root-side*.005,height,-.013)
  pad[1].set(root,height,-.042)
  for(let i=0;i<4;i++){
    const a=lerp(.048+.047*i,fold[i],c)
    const length=spans[i]*scale[id], along=length*Math.cos(a)
    pad[i+2].set(-side*length*Math.sin(a),rise*along,-forward*along).add(pad[i+1])
  }
}

function thumb(side,c,fan) {
  // Opposition starts at the heel of the hand and travels across the palm.
  const reach = (fan-.8)*(1-c)
  pad[0].set(-side*.018,.003,.038)
  pad[1].set(-side*(.024+.015*c),.026-.003*c,.032)
  pad[2].set(-side*(.024+.027*c),.048-.006*c,.021-.003*c)
  pad[3].set(-side*(.021+.04*c),.073-.029*c+.011*reach,.006-.015*c+.014*reach)
  pad[4].set(-side*(.014+.05*c),.087-.059*c+.026*reach,-.014-.017*c+.03*reach)
  pad[5].set(-side*(.011+.055*c),.091-.076*c+.035*reach,-.023-.013*c+.036*reach)
}

const thumbRadius=[.018,.021,.018,.016,.014,.007]
const sectionRadius=[1,1.1,1,.94,.83,.47]
const emitterRadius=[.011,.01,.005], guardRadius=[.012,.011,.009], tapeRadius=[.011,.006]
function stations(id,side){
  // The cap, guards and tape follow the same three moving index joints.
  // They are emitted directly after that finger by the equipment tailor.
  if(id==='emitter'){
    support[0].lerpVectors(pad[3],pad[4],.81)
    support[1].lerpVectors(pad[4],pad[5],.75)
    support[2].lerpVectors(pad[4],pad[5],1.18)
    return emitterRadius
  }
  if(id==='tape'){
    support[0].lerpVectors(pad[3],pad[4],.81)
    support[1].lerpVectors(pad[4],pad[5],1.18)
    return tapeRadius
  }
  if(id==='guard'){
    support[0].lerpVectors(pad[1],pad[2],.09)
    support[1].lerpVectors(pad[1],pad[2],.79)
    support[2].lerpVectors(pad[2],pad[3],.17)
    for(const p of support)p.x+=side*.005
    return guardRadius
  }
  return id==='thumb'?thumbRadius:sectionRadius
}

const axis=new Vector3(), across=new Vector3(), high=new Vector3(), up=new Vector3(0,1,0)
const point=new Vector3(), normal=new Vector3()
const ring = [5,6].map(n=>Array.from({length:n},(_,i)=>{
  const angle=(i+.5)*Math.PI*2/n
  return [Math.cos(angle),Math.sin(angle)]
}))

function write(target,source,extend,i,v,w,subtract) {
  const x=lerp(source.getX(i),v.x,w)-extend.getX(i)*subtract
  const y=lerp(source.getY(i),v.y,w)-extend.getY(i)*subtract
  const z=lerp(source.getZ(i),v.z,w)-extend.getZ(i)*subtract
  target.setXYZ(i,x,y,z)
}

function bend(geometry,base,part,arm,muzzle) {
  const {id,start,sides,hand}=part, pose=arm.digits
  const digit=id==='thumb'?0:typeof id==='number'?id+1:1
  const paired=digit<2
  const c=pose.curl[digit], fan=pose.fan[digit]
  if(id==='thumb')thumb(hand,c,fan)
  else if(id==='index'||typeof id==='number')indexToLittle(hand,digit-1,c,fan)
  const radii=stations(id,hand)
  const centers=radii===thumbRadius||radii===sectionRadius?pad:support
  const size=radii===sectionRadius?.013-(digit-1)*.00051:1
  // Replace the broad wave extension only on the measured fingers. Leave
  // the pinch morph untouched, so both pads still meet at the shot origin.
  const channel=(hand>0?1:0)+(paired?2:0)
  const extension=base.morphAttributes.position[channel]
  const normals=base.morphAttributes.normal[channel]
  const weight=arm.amount*pose.amount*(paired?1-arm.touch:1)
  const subtract=weight*(paired?arm.pair:arm.spread)
  // seatCoil has placed the flash on the nominal open-to-contact path.
  // As it converges, add the measured index offset in mirrored mount space.
  if(muzzle?.visible && digit===1 && centers===pad){
    point.set(hand*pad[5].x-.021,pad[5].y-.041,pad[5].z+.14)
    muzzle.position.addScaledVector(point,weight)
  }
  const dest=geometry.attributes, source=base.attributes
  const last=radii.length-1
  for(let j=0;j<=last;j++){
    axis.subVectors(centers[Math.min(last,j+1)],centers[Math.max(0,j-1)]).normalize()
    across.crossVectors(up,axis).normalize()
    high.crossVectors(axis,across)
    for(let k=0;k<sides;k++){
      const [x,y]=ring[sides-5][k], i=start+j*sides+k
      normal.copy(across).multiplyScalar(x).addScaledVector(high,y)
      point.copy(centers[j]).addScaledVector(normal,radii[j]*size)
      write(dest.position,source.position,extension,i,point,weight,subtract)
      write(dest.normal,source.normal,normals,i,normal,weight,subtract)
    }
  }
  return start+radii.length*sides
}

// Move the illuminated marking to the firing index. The two ends have
// different numbers of sections, but use the same five-sided profile.
function switchLamp(geometry,source,left) {
  const tape=source.userData.digits.find(d=>d.id==='tape')
  const lamp=source.userData.digits.find(d=>d.id==='emitter')
  for(const attr of ['color','uv']){
    const target=geometry.attributes[attr], base=source.attributes[attr]
    target.clearUpdateRanges()
    for(const part of [tape,lamp]){
      const count=(part===tape?2:3)*part.sides
      const from=left?(part===tape?lamp:tape):part
      for(let i=0;i<count;i++){
        const j=left?i%part.sides:i
        target.copyAt(part.start+i,base,from.start+j)
      }
      target.addUpdateRange(part.start*target.itemSize,count*target.itemSize)
    }
    target.needsUpdate=true
  }
}

// One private skin for the local camera player. Only the two short ranges
// occupied by glove vertices change on the GPU. Teammates retain their
// pooled geometry and the same world-space silhouette for shadow casting.
export function localFingers() {
  let base, skin, left=false
  function dispose(){
    skin?.dispose()
    base=skin=null
    left=false
  }
  function pose(body,geometry,limbs,leftHanded=false,flash=null) {
    if(base!==geometry)dispose()
    if(!geometry.userData.digits || !leftHanded && !limbs.some(l=>l.mirror.amount*l.mirror.digits.amount>.001)){
      if(skin)body.geometry=geometry
      return
    }
    if(!skin){
      base=geometry
      skin=base.clone()
      skin.attributes.position.setUsage(DynamicDrawUsage)
      skin.attributes.normal.setUsage(DynamicDrawUsage)
    }
    if(left!==leftHanded){
      left=leftHanded
      switchLamp(skin,base,left)
    }
    body.geometry=skin
    const {position,normal}=skin.attributes
    position.clearUpdateRanges()
    normal.clearUpdateRanges()
    for(const limb of limbs){
      let first=Infinity,last=0
      const muzzle=limb.side===(left?-1:1)?flash:null
      for(const part of base.userData.digits){
        if(part.hand!==limb.side)continue
        first=Math.min(first,part.start)
        last=bend(skin,base,part,limb.mirror,muzzle)
      }
      position.addUpdateRange(first*3,(last-first)*3)
      normal.addUpdateRange(first*3,(last-first)*3)
    }
    position.needsUpdate=normal.needsUpdate=true
  }
  return {pose,dispose}
}
