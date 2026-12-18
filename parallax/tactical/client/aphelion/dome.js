import { center,height as y } from '../../shared/cupola.js'
import { amber,cyan,slate,zinc,tar,ice,deep,bronze,teal,sides,red } from './palette.js'
import { label } from './panels.js'

// The glazed nose uses seven facets. Each has a horizontal sill and an angled
// skylight held by the same compression ribs. There is no upright on centre.
const edges=[-15.22,-11.56,-7.76,-3.87,3.87,7.76,11.56,15.22]
const foot=x=>[x,y+.686,-18.663]
const knuckle=x=>[x*.985,y+4.21,-18.663]
const crown=x=>[x*.923,y+8.17,-14.36]
const rib=0x293f52

function fitting(f,x,k){
  const a=foot(x),b=knuckle(x),c=crown(x)
  f.beam(a,b,.132,slate,'hull',8,true)
  f.beam(b,c,.171,rib,'hull',8,true)
  f.beam([x,y+.785,-18.491],[b[0],b[1],b[2]+.183],.052,deep,'trim',6,true)
  f.beam([b[0],b[1],b[2]+.183],[c[0],c[1]-.096,c[2]+.224],.057,bronze,'trim',6,true)
  f.box(x,y+.881,-18.66,.412,.576,.644,rib,'hull',true)
  f.box(x,y+.916,-18.32,.213,.196,.056,zinc,'trim',true)
  f.box(x,y+.912,-18.289,.134,.052,.027,k%2?cyan:amber,'light',true)
  f.box(b[0],b[1],b[2],.334,.391,.463,slate,'hull',true)
  f.box(b[0],b[1],b[2]+.214,.177,.117,.114,deep,'trim',true)
  for(const dz of [-.14,.14])f.beam([b[0],b[1]+dz,b[2]+.18],[b[0],b[1]+dz,b[2]+.266],.041,zinc,'trim',6,true)
  f.box(c[0],c[1],c[2],.584,.552,.77,rib,'hull',true)
}

function windows(f){
  f.box(0,y+.355,-18.757,31.03,.731,.732,deep,'hull',true)
  f.box(0,y+.724,-18.644,31.01,.143,.649,zinc,'trim',true)
  f.box(0,y+.611,-18.348,29.916,.054,.167,ice,'light',true)
  f.box(0,y+8.265,-9.63,31.12,.425,9.77,slate,'hull',true)
  f.beam([-15.2,y+4.22,-18.66],[15.2,y+4.22,-18.66],.078,deep,'trim',8,true)
  f.beam([-15.2,y+8.06,-14.33],[15.2,y+8.06,-14.33],.193,rib,'trim',8,true)
  for(let i=0;i<edges.length;i++){
    const x=edges[i]
    fitting(f,x,i)
    if(i===0)continue
    const prev=edges[i-1]
    f.surface([foot(prev),foot(x),knuckle(x),knuckle(prev)],ice,'crystal')
    f.surface([knuckle(prev),knuckle(x),crown(x),crown(prev)],ice,'crystal')
  }
  for(const s of sides){
    const x=s*15.21
    f.box(x,y+4.34,-11.62,.52,8.23,13.78,deep,'hull',true)
    f.surface([knuckle(s*15.22),crown(s*15.22),[x,y+8.43,-14.31],[x,y+4.16,-18.75]],slate,'hull')
    f.box(x*.628,y+6.72,-4.707,11.42,3.23,.517,deep,'hull',true)
    for(let i=0;i<4;i++){
      const z=-13.47+i*2.27
      f.box(s*9.19,y+7.954,z,12.06,.268,.273,rib,'trim',true)
      f.box(s*8.97,y+7.79,z,9.84,.082,.151,zinc,'trim',true)
      f.box(s*10.76,y+7.739,z,4.68,.046,.111,i===0?ice:cyan,'light',true)
      f.beam([x,y+4.78,z],[s*11.525,y+7.9,z],.326,rib,'hull',8,true)
      f.beam([x,y+4.43,z],[s*11.384,y+7.56,z],.068,bronze,'trim',8,true)
    }
    f.box(x*.164,y+7.934,-9.519,.534,.243,9.76,deep,'hull',true)
    f.box(x*.164,y+7.793,-9.516,.313,.043,8.962,cyan,'light',true)
  }
  f.box(0,y+6.861,-4.704,9.21,2.966,.58,deep,'hull',true)
  f.box(0,y+5.87,-4.777,30.71,.239,.751,slate,'trim',true)
  f.box(0,y+5.79,-5.174,16.39,.071,.151,amber,'light',true)
}

// Blast curtains telescope down into the outside of the sill. The upper
// bevels remain visible during the reveal so the glass still reads as glass.
function curtain(scene,dock){
  const root=dock.mechanism(scene,'Aphelion / cupola sun shield',f=>{
    const h=8.64/12
    for(let i=0;i<12;i++){
      const v=i*h+h*.5
      f.box(0,v,0,31.33,h-.039,.194,i%2?slate:rib,'hull',true)
      f.box(0,v-h*.4,.114,31.33,.063,.052,deep,'trim',true)
      for(const side of sides){
        f.box(side*12.779,v,.122,.361,h-.094,.073,bronze,'trim',true)
        if(i%3===0)f.box(side*12.779,v,.166,.063,h*.46,.032,cyan,'light',true)
      }
    }
    f.box(0,8.61,0,31.283,.224,.417,deep,'hull',true)
    f.box(0,8.64,.218,28.738,.032,.021,amber,'light',true)
    f.plate(0,2.44,.121,5.9,2.08,.109,.153,tar)
    label(f,'orbit',0,2.441,.238,5.623,1.817,1.36)
  })
  root.position.set(center,y-.06,-19.23)
  return root
}

export function buildDome(scene,dock,uniforms){
  dock.locate(center,-15)
  const f=dock.frame(center,0)
  windows(f)
  const shield=curtain(scene,dock)
  let last=null,amount=0,active=false
  return function update(time,camera){
    const p=camera?.position
    const dt=last===null?0:Math.min(.115,Math.max(0,time-last))
    last=time
    if(p&&p.y<16&&Math.abs(p.x-center)<(active?14:5.91)&&p.z< (active?7.6:-.52)&&p.z> -23){
      active=true
    }else active=false
    amount=Math.max(0,Math.min(1,amount+dt*(active?.57:-.44)))
    const a=amount*amount*(3-2*amount)
    shield.position.y=y-.06-8.51*a
    shield.visible=amount<1
    uniforms.domeOpen.value=a
  }
}

// Mirrored control stations and low, sprung watch seats face the glass.
export function controls(f,b,low){
  const x=b.x,y=b.y,z=b.z,w=b.w,d=b.d
  if(b.role==='glass'){
    f.box(x,y+.311,z,w,.601,.394,deep,'hull',true)
    f.box(x,y+.743,z,w,.244,.449,slate,'hull',true)
    f.beam([x-w*.5,y+.979,z+.177],[x+w*.5,y+.979,z+.177],.053,zinc,'trim',9,true)
    for(let k=0;k<6;k++){
      const u=x+w*((k+.5)/6-.5)
      f.box(u,y+.722,z+.21,w*.12,.068,.089,k%2?teal:tar,'trim',true)
      f.glow(u,y+.723,z+.262,w*.064,.034,cyan)
    }
    return
  }
  if(b.role==='pilot'){
    f.beam([x,y,z],[x,y+.577,z],.18,slate,'trim',10,true)
    f.beam([x,y,z],[x,y+.113,z],.489,deep,'hull',10,true)
    f.box(x,y+.533,z,1.073,.223,.867,tar,'hull',true)
    f.box(x,y+.688,z-.053,.836,.167,.829,bronze,'hull',true)
    f.box(x,y+1.037,z+.382,1.09,.904,.21,tar,'hull',true)
    f.plate(x,y+1.173,z+.479,.987,.694,.118,.154,slate)
    f.box(x,y+1.577,z+.443,.592,.359,.284,deep,'hull',true)
    for(const side of sides){
      f.box(x+side*.493,y+.89,z,.154,.374,.733,deep,'hull',true)
      f.box(x+side*.493,y+1.11,z,.138,.083,.719,zinc,'trim',true)
      f.box(x+side*.384,y+.926,z+.583,.071,.874,.061,bronze,'trim',true)
    }
    return
  }
  const higher=b.role==='helm'
  const n=higher?5:4,h=higher?1.08:.764,t=z+d*.5-.12
  f.box(x,y+h*.48,z,w-.126,h*.95,d-.105,deep,'hull',true)
  f.box(x,y+h,z,w,.146,d,slate,'hull',true)
  const faceZ=t-.41
  for(let i=0;i<n;i++){
    const a=w/n,u=x-w*.5+a*(i+.5)
    f.box(u,y+h+.375,faceZ-.092,a-.064,.82,.261,tar,'trim',true)
    f.plate(u,y+h+.394,faceZ,a-.096,.806,.067,.086,rib)
    label(f,'data'+((i+Number(x>center))%4),u,y+h+.391,faceZ+.081,a-.247,.649,1.326)
    f.box(u,y+h+.069,t-.121,a-.082,.044,.41,tar,'trim',true)
    for(let j=0;j<8;j++){
      const v=u-a*.373+j*a*.108
      f.box(v,y+h+.118,t-.142,a*.083,.046,.11,j===6?amber:j%3?teal:ice,j%3?'trim':'light',true)
      if(!low)f.box(v,y+h+.113,t+.029,a*.069,.037,.071,j%3?zinc:red,'trim',true)
    }
    f.plate(u,y+h*.56,t+.084,a-.16,h*.57,.116,.069,slate)
    f.glow(u,y+.125,t+.058,a*.71,.041,i===1?amber:ice)
  }
}
