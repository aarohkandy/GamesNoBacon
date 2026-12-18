import { seeded } from '../bay-surfaces.js'
import { fir } from './evergreen.js'

// Each peninsula starts behind the last public float. The shallow outer
// shelf dips under the ripples, including at the tips of the two spits.
export function bankEdge(u,s) {
  const rock=Math.cos(.51*u)*.77+Math.sin(u*1.42+s)*.53
  const cove=6.4*Math.sin(u*.053+s)+3.7*Math.sin(u*.116+s*3)
  return -82 + Math.min(1,u/45)*(-34+cove+rock)
}

function rise(u,t,s) {
  const mound=12.4+2.4*Math.sin(u*.078+s)+1.3*Math.sin(u*.16)
  const slope=Math.sin(t*Math.PI)
  return -1.4+1.21*t+Math.max(0,slope)*Math.min(1,u*.045)*mound*.633
}

function bank(f,s,low){
  const rand=seeded(9013+s),from=s===1?141:60
  const point=(u,t)=>{
    const z=bankEdge(u,s)
    return f.p(s*(u+from),rise(u,t,s),z+(-79-z)*t)
  }
  const count=low?51:89,bands=low?6:10
  const span=256/count
  for(let j=0;j<bands;j++)for(let i=0;i<count;i++){
    const a=i*span,b=a+span
    const c=j/bands,d=(j+1)/bands
    const corners=[point(a,c),point(a,d),point(b,d),point(b,c)]
    if(s<0)corners.reverse()
    const colors=j===0?[0x665952,0x786b61,0x514749]:[0xb2ac89,0x989a85,0x8d9876]
    f.quad(j===0?'concrete':'bank',colors[Math.floor(rand()*3)],...corners)
  }

  // Sit the tallest spires behind the smaller trees at the waterline.
  for (let i=0;i<(low?41:86);i++){
    const u=3+rand()*195,t=.28+.6*rand()
    const [x,y,z]=point(u,t)
    const young=1-.64*Math.max(0,.61-t)
    const height=(6.2+rand()*14+4*Math.sin(u*.19))*young
    fir(f,x,z,y-.61,height,rand)
  }
  for(let i=0;i<(low?23:43);i++){
    const u=5+rand()*143,t=.15+.16*rand()
    const [x,y,z]=point(u,t)
    fir(f,x,z,y-.36,3.2+rand()*8,rand)
  }
  for(let i=0;i<(low?96:240);i++){
    const u=6+rand()*221,t=.089+rand()*.194
    const [x,y,z]=point(u,t)
    const size=.59+rand()*.79, tilt=rand()*.55
    const inks=[0x53483d,0x6a6159,0x3c3c34,0x7f765e]
    const color=inks[Math.floor(rand()*inks.length)]
    const ridge=(a,b)=>f.p(x+size*a,y-.7+size*b,z+(a*tilt+b)*size)
    f.quad('concrete',color,ridge(-1,0),ridge(1,0),ridge(.6,.74),ridge(-.31,.94))
  }
}

export function banks(kit,low){
  const f=kit.frame()
  bank(f,-1,low)
  bank(f,1,low)
}
