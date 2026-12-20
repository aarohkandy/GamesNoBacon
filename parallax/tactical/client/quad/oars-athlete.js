import { Matrix4,Vector3 } from 'three'
import { flex,band } from './oars-mesh.js'
import { skin } from './oars-paint.js'
import { portrait } from './oars-face.js'

const charcoal=0x22212b, wedge=0x191a21, sock=0xf4f1e7
const skinTones=[0xbc7751,0x89533e,0xeeb28b,0xa96345,0xd99768,0x74422d,0xdca278,0xf3bf98]
const builds=[.943,.984,1.031,1.06,.962,1.059,.987,.957]
const sides=[-1,1]
const up=new Vector3(0,1,0)
const x=new Vector3(),y=new Vector3(),z=new Vector3(),frame=new Matrix4()
const first=new Vector3(),second=new Vector3()

// Retain the rings on both sides of each joint at reduced detail.
const contour=(rows,low,keep)=>low?keep.map(i=>rows[i]):rows

function jersey(m,hips,spine,neck,palette,i,tone){
  const lean=builds[i]
  const seat=band(hips,spine,15,181)
  m.loft(hips,charcoal,[[-78,126,80,17,.55],[-49,159,116,14,.76],
    [16,159,117,10],[88,145,100,4],[112,139,95,3,.65]],{n:m.low?8:14,profile:.83})
  m.loft(seat,0xffffff,contour([
    [68,151,107,4,.75],[103,157,104,3,.84],[128,148,105,5,1],
    [157,144,97,5,.83],[183,143,100,4],[233,143,93,5,.93],
    [301,153,99,4],[356,167,108,0],[402,182,120,-4,.93],
    [457,190,124,-7],[496,182,112,2],[527,161,99,7],
    [549,147,89,3],[565,119,77,1],[577,76,63,1,.8],
  ],m.low,[0,1,4,6,8,9,10,11,12,13,14]),{tile:i,n:m.low?10:20,profile:.92,shape(p,c,s,f,j){
    const belly=Math.max(0,1-Math.abs(p.y-195)/91)
    const wrinkle=belly*Math.sin(.081*p.y+3.8*s-2.8*f+i)
    p.x*=lean+.028*wrinkle
    p.z+=wrinkle*5
    if(p.y>380&&p.y<500&&f>0){
      const crest=1-Math.abs(f-.83)*4
      p.z-=Math.max(0,crest)*6
    }
    if(j>=(m.low?8:12))p.y-=Math.max(0,f)*(j-(m.low?7:11))*13
    c.multiplyScalar(1+.061*wrinkle-.15*Math.max(0,-f)*Math.pow(Math.abs(s),3))
  }})
  // A single sweep from traps to neck avoids a hard collar seam
  // when the athlete rolls their shoulders around a steady line of sight.
  m.loft(band(spine,neck,553,604),tone,[
    [431,171,86,4,.53],[468,196,79,5,.78],[512,214,73,3],
    [546,199,68,4],[568,150,55,3,.96],[581,106,56,1,.9],
    [590,78,57,1],[601,62,57,1],[630,60,58,0,.78],[656,63,64,1,.56],
  ],{n:m.low?10:18,tile:skin,shape(p,c,s,f){
    if(p.y<580){
      p.x*=lean
      p.y-=Math.max(f,0)*7
    }else{
      p.z+=Math.max(0,f)*4*Math.cos(6*s+.94)
      c.multiplyScalar(.96-.045*Math.cos(6*s+.94))
    }
  }})
  // Double-bound shoulder straps shape the arm holes of the racing suit.
  for(const side of sides){
    const path=[[473,-65,1],[501,-88,.9],[540,-76,1],[566,-54,1],
      [581,-27,1],[587,0,.96],[579,37,.9],[559,61,.96],
      [526,78,.96],[492,81,.94],[463,66,.87]]
    const strap=(a,b,color)=>{
      const edge=(x,y,z)=>[side*lean*x,y-(x-100)*.22,z*(1-(x-115)*.004)]
      m.strip(spine,color,path.map(([y,z,k])=>[
        edge(side<0?a:b,y,z),edge(side<0?b:a,y,z),k]))
    }
    if(m.low)strap(82,142,palette.top)
    else{
      strap(82,90,palette.trim)
      strap(90,136,palette.top)
      strap(136,142,palette.trim)
    }
  }

}

function legs(m,hip,knee,shin,shoe,palette,i,tone){
  const bend=flex(hip,knee,shin,448,85)
  const k=builds[i]
  const muscle=(p,c,s,f)=>{
    p.x*=k
    p.z+=Math.max(0,-f)*Math.max(0,1-Math.abs(598-p.y)/120)*6
    if(f>.5)c.multiplyScalar(.96+s*.12)
    const flush=Math.max(0,1-Math.abs(445-p.y)/59)
    c.g*=1-.079*flush
    c.b*=1-.106*flush
  }
  const n=m.low?6:10
  // Fitted black suit, team leg gripper, then the patella and calf.
  m.loft(hip,charcoal,[[-55,67,82,0,.72],[3,90,102,1,.84],[89,92,101,-5],
    [151,90,99,-6],[226,83,88,-5],[259,78,84,-4,.84]],{n,caps:1,shape:muscle})
  m.loft(hip,palette.trim,[[241,83,89,-5,.83],[255,81,87,-5]],{n,caps:0,shape:muscle})
  m.loft(bend,tone,contour([
    [251,77,83,-4,.58],[284,76,81,-3,.96],[326,72,78,-6],
    [363,66,71,-8],[401,61,63,-7],[438,60,65,-7],
    [457,60,65,-10],[487,56,58,-8,.86],[530,53,57,-2],
    [580,58,66,6],[646,55,63,7],[693,46,55,6],
    [733,42,46,4],[767,37,42,3],
  ],m.low,[0,2,4,5,6,7,9,11,13]),{n,tile:skin,caps:0,shape:muscle})
  m.loft(shin,sock,contour([[734,45,49,5,.78],[770,42,47,4],[819,39,45,2],
    [857,40,46,0],[881,38,43,0,.57]],m.low,[0,2,4]),{n,caps:1})
  if(!m.low)m.loft(shin,palette.top,[[749,46,50,5],[759,45,49,5]],{n,caps:0})
  m.loft(shoe,wedge,[[-28,55,119,-27],[-11,56,121,-29]],{n})
  m.loft(shoe,sock,[[-12,56,120,-32,.81],[17,55,122,-36],[45,51,102,-23],
    [69,49,72,8],[80,46,53,16,.83]],{n,shape(p,c,s,f){p.y+=Math.max(0,f)*24}})
  if(!m.low)m.loft(shoe,palette.top,[[41,55,28,-79,.84],[58,48,31,-75],[69,41,23,-67]],{n:7})
}

function arms(m,upper,elbow,lower,hand,i,tone,side){
  const bend=flex(upper,elbow,lower,335,66)
  const n=m.low?6:10
  m.loft(bend,tone,contour([
    [-61,27,32,0,.72],[-47,47,52,1,.88],[-23,59,64,4],
    [18,67,73,3],[59,66,71,6],[103,57,63,5],
    [144,54,62,4],[190,55,65,5],[233,53,62,3],
    [281,46,51,0],[313,43,44,-2,.92],[335,43,46,-4,.83],
    [351,42,44,-1,.96],[381,46,47,3],[427,49,54,6],
    [467,48,51,5],[524,40,43,5],[577,33,36,1],
    [618,29,31,0,.96],[649,30,31,0,.82],[682,27,29,0,.78],
  ],m.low,[0,2,4,6,8,9,10,11,12,14,16,18,20]),{n,tile:skin,caps:1,shape(p,c,s,f){
    const scale=builds[i]
    p.x*=scale
    p.z*=scale
    const tendon=Math.max(0,1-Math.abs(204-p.y)/98)
    p.z-=Math.max(0,f)*Math.abs(s)*5*tendon
    const flush=Math.max(0,1-Math.abs(335-p.y)/51)
    c.g*=1-.075*flush
    c.b*=1-.113*flush
    const shade=Math.max(0,1-Math.abs(25-p.y)/125)*Math.max(0,-f)
    c.multiplyScalar(1+.047*s+.096*f*tendon-.146*shade)
  }})
  if(i%3===2)m.loft(lower,0x242226,[[598,37,37,0],[619,35,36,0]],{n,caps:0})
  // The grip axis is X. Curl four distinct fingers around the front of
  // the handle. The thumb comes under their pads on the opposite side.
  m.loft(hand,tone,[[-26,32,22,17,.56],[-4,42,25,12,.84],
    [28,46,33,3],[45,39,27,-2],[49,27,14,-1]],{tile:skin,n:m.low?5:8})
  if(m.low)return
  m.loft(hand,tone,[[-32,8,11,-4,.57,-28*side],[-21,12,14,9,.82,-31*side],
    [2,14,15,21,.94,-29*side],[21,13,14,20,.95,-22*side]],{tile:skin,n:6})
  for(let j=0;j<4;j++){
    const u=(j-1.5)*20
    m.loft(hand,tone,[[-21,8,9,-17,.49,u],[2,10,11,-26,.84,u],
      [21,11,13,-26,1,u],[34,10,13,-19,.96,u],[39,9,11,-12,.93,u]],{tile:skin,n:5})
  }
}

function segment(bone,start,a,normal){
  bone.position.copy(start)
  z.crossVectors(normal,a).normalize()
  bone.quaternion.setFromRotationMatrix(frame.makeBasis(normal,a,z))
}

function chain(a,b,c,start,pivot,end){
  first.subVectors(pivot,start).normalize()
  second.subVectors(end,pivot).normalize()
  x.crossVectors(first,second).normalize()
  segment(a,start,first,x)
  segment(c,pivot,second,x)
  b.position.copy(pivot)
  b.quaternion.slerpQuaternions(a.quaternion,c.quaternion,.5)
}

export function athlete(m,palette,i) {
  const at=(name,offset=0)=>m.bone('Seat '+(i+1)+' / '+name,offset)
  const hips=at('Pelvis'),torso=at('Spine'),neck=at('Neck',524),head=at('Head')
  const tone=skinTones[i]
  jersey(m,hips,torso,neck,palette,i,tone)
  portrait(m,head,palette,tone,i)
  const limbs=sides.map(s=>{
    const side=(name,k=0)=>at(name+(s<0?'.L':'.R'),k)
    const hip=side('Hip'),knee=side('Knee',448),shin=side('Calf',448),shoe=side('Shoe')
    const upper=side('Shoulder'),elbow=side('Elbow',335),lower=side('Forearm',335),hand=side('Grip')
    legs(m,hip,knee,shin,shoe,palette,i,tone)
    arms(m,upper,elbow,lower,hand,i,tone,s)
    return (p,oar)=>{
      chain(hip,knee,shin,p.kneeBase,p.knee,p.foot)
      chain(upper,elbow,lower,p.shoulder,p.elbow,p.hand)
      shoe.position.copy(p.foot)
      shoe.rotation.set(.39,-s*.042,0)
      x.copy(oar).multiplyScalar(Math.sign(oar.x))
      z.crossVectors(x,up).normalize()
      y.crossVectors(z,x)
      hand.position.copy(p.hand)
      hand.quaternion.setFromRotationMatrix(frame.makeBasis(x,y,z))
    }
  })
  return (p,phase)=>{
    hips.position.copy(p.hips)
    y.subVectors(p.chest,p.hips).normalize()
    x.subVectors(p.limbs[1].shoulder,p.limbs[0].shoulder).normalize()
    z.crossVectors(x,y).normalize()
    x.crossVectors(y,z)
    torso.position.copy(p.hips)
    torso.quaternion.setFromRotationMatrix(frame.makeBasis(x,y,z))
    torso.scale.y=p.hips.distanceTo(p.chest)/.524
    y.subVectors(p.head,p.chest).normalize()
    x.set(1,0,0)
    segment(neck,p.chest,y,x)
    const beat=Math.sin(2*Math.PI*phase+.12*i)
    head.position.copy(p.head)
    head.rotation.set(-.081+.052*beat-.009*i,.055*Math.sin(i*3.71)+.046*beat,.019*Math.sin(i+phase*Math.PI*2),'YXZ')
    for(let j=0;j<2;j++)limbs[j](p.limbs[j],p.oar)
  }
}
