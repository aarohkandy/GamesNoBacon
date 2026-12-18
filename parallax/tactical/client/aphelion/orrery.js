import { height as y } from '../../shared/cupola.js'
import { amber,cyan,slate,zinc,tar,ice,deep,bronze,teal,sides,red,pearl,copper,olive,gilt } from './palette.js'
import { label } from './panels.js'

function sphere(f,r,n,tone,x=0,y=0,z=0){
  function point(i,j){
    const theta=i*Math.PI*2/n,a=Math.PI*(j/(n*.5)-.5)
    return [x+r*Math.sin(theta)*Math.cos(a),y+r*Math.sin(a),z+r*Math.cos(theta)*Math.cos(a)]
  }
  for(let i=0;i<n;i++)for(let j=0;j<n*.5;j++){
    const a=point(i,j),b=point(i+1,j),c=point(i+1,j+1),d=point(i,j+1)
    f.surface(j===0?[b,c,d]:j===n*.5-1?[a,b,c]:[a,b,c,d],tone,'hull')
  }
}

function ring(f,r,angle,count,color,offset=0,thickness=.019){
  const x=t=>r*Math.cos(t)
  const y=t=>r*Math.sin(t)*Math.sin(angle)+offset
  const z=t=>r*Math.sin(t)*Math.cos(angle)
  const p=t=>[x(t),y(t),z(t)]
  for(let i=0;i<count;i++){
    const t=i*Math.PI*2/count
    f.beam(p(t),p(t+2*Math.PI/count),thickness,color,'trim',5)
  }
}

// The central globe, brass
// arc and two observation moons all turn on visible coaxial shafts.
export function orrery(scene,dock,b){
  const x=b.x,z=b.z
  const f=dock.frame(x,z)
  const n=dock.low?14:24
  f.beam([0,y,0],[0,y+.177,0],1.49,deep,'hull',n,true)
  f.beam([0,y+.147,0],[0,y+.756,0],1.302,slate,'hull',n,true)
  f.beam([0,y+.713,0],[0,y+.847,0],1.36,bronze,'trim',n,true)
  f.beam([0,y+.841,0],[0,y+.947,0],1.34,deep,'hull',n,true)
  f.beam([0,y+.947,0],[0,y+2.528,0],.059,gilt,'trim',10,true)
  for(let i=0;i<n;i++){
    const a=i*2*Math.PI/n
    f.beam([1.149*Math.cos(a),y+.95,1.149*Math.sin(a)],
      [1.27*Math.cos(a),y+.95,1.27*Math.sin(a)],.023,i%3?gilt:cyan,i%3?'trim':'light',5,true)
  }
  const station=dock.frame(x,z,0,-1)
  station.box(0,y+.479,1.28,1.482,.467,.258,tar,'trim',true)
  label(station,'forecast',0,y+.489,1.413,1.306,.379)
  const globe=dock.mechanism(scene,'Aphelion / Lumen orrery',f=>{
    sphere(f,.583,n,teal)
    for(const h of [-.314,0,.314])ring(f,Math.sqrt(.59**2-h**2),0,n,zinc,h,.008)
    ring(f,.607,Math.PI/2,n,copper)
    ring(f,.833,.876,n,gilt)
    const orbit=dock.low?16:32
    ring(f,1.06,.226,orbit,gilt)
    ring(f,1.29,-.521,orbit,gilt)
    sphere(f,.129,10,pearl,1.06)
    sphere(f,.192,12,copper,-1.29)
  })
  globe.position.set(x,y+1.97,z)
  globe.rotation.z=.148
  return t=>{globe.rotation.y=t*.251}
}

function leaves(f,u,h,v,size,low,seed){
  let state=seed*96651
  const random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
  const leaves=low?12:29
  for(let j=0;j<leaves;j++){
    const a=j*2.398+random()*.21,scale=(.62+random()*.55)*size
    const r=scale*(.14+random()*.773)
    const rise=scale*(.53+random()*.71)
    const curl=rise*(.04+.62*random())
    function pt(t,s=0){
      const d=Math.sin(t*1.67)*r
      const w=t===0||t===1?0:scale*.133*s
      return [u+d*Math.cos(a)+w*Math.sin(a),h+t*rise-t*t*curl+.036*Math.abs(s),v+d*Math.sin(a)-w*Math.cos(a)]
    }
    const color=[olive,0x418456,0x78ab46,0x76a644,0x4c843b][j%5]
    const tip=pt(1),mid=pt(.49)
    f.beam(pt(0),mid,.013*size,olive,'trim',4)
    for(const s of sides){
      const wedge=pt(.43,s)
      for(const tri of [[pt(0),mid,wedge],[mid,tip,wedge]]){
        f.surface(tri,color,'hull',1.65)
        f.surface(tri.reverse(),0x2c6240,'hull')
      }
    }
    if(j%4===1){
      const [x,q,z]=tip
      f.beam(tip,[x,q+.11*scale,z],.04*scale,j%3?red:amber,'hull',5,true)
    }
  }
}

export function hydroponics(dock,b,index) {
  const {x,z,w,d}=b
  const f=dock.frame(x,z)
  f.box(0,y+.347,0,w,.673,d,deep,'hull',true)
  f.box(0,y+.644,0,w+.041,.142,d+.041,zinc,'trim',true)
  f.box(0,y+.747,0,w-.164,.164,d-.13,tar,'hull',true)
  const seeds=b.role==='seeds'
  for(const s of sides){
    f.box(s*w*.501,y+.471,0,.086,.058,d-.224,teal,'light',true)
    f.box(0,y+.412,s*d*.5,w-.2,.099,.039,cyan,'light',true)
    if(seeds)for(const t of sides){
      f.box(s*w*.468,y+1.711,t*d*.476,.074,2.705,.086,slate,'trim',true)
    }
  }
  for(let j=0;j<4;j++){
    const u=(j%2-.5)*.678,v=(Math.floor(j/2)-.5)*1.217
    leaves(f,u,y+.833,v,seeds?.893:1.26,dock.low,index*41+j)
  }
  if(seeds){
    f.box(0,y+3.176,0,w,.213,d,slate,'hull',true)
    for(const s of sides)f.box(.441*s,y+3.038,0,.151,.074,d-.13,ice,'light',true)
  }
}
