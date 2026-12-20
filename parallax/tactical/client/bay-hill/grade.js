import { hillSurface } from './asphalt.js'
import {
  bends, curve, driveWidth, grade, gradeRise, gradeRun, gradeSteps,
  hillBase, hillTop, offset, south, stairEdge, summit
} from '../../shared/bay-hill.js'

const cream=0xece2c9, curb=0xd1bd99, road=0xecf3ff
const bronze=0x425349,guard=0xb99957
const sides=[-1,1]

// A rectangular patch of the slope. The gradient changes at the two
// cross streets, but the masonry UVs stay in metres between patches.
export function strip(f,l,t,r,b,height,material,tint){
  function point(x,z){return f.p(x,grade(z)+height,z)}
  f.quad(material,tint,point(l,b),point(r,b),point(r,t),point(l,t))
}

function steps(kit,s){
  const f=kit.frame(),x=s*(stairEdge+2.03),rad=2.03
  const a=x-rad,b=x+rad
  for(let i=0;i<gradeSteps;i++){
    const z=hillBase+i*gradeRun,end=z+gradeRun,h=(i+1)*gradeRise
    const p=(x,z,y=h)=>f.p(x,y,z)
    f.quad('concrete',i%7===0?0xc8b394:0xcab99e,p(a,end),p(b,end),p(b,z),p(a,z))
    f.quad('concrete',0x8e806b,p(b,z,h-gradeRise),p(a,z,h-gradeRise),p(a,z),p(b,z))
    f.quad('trim',0x958264,p(a,z+.081,h+.005),p(b,z+.081,h+.005),
      p(b,z+.01,h+.005),p(a,z+.01,h+.005))
  }
  // Carry the rail along the beds, leaving an opening at each hairpin.
  // The front doors and the passages between homes remain accessible.
  const edge=kit.frame(s*(stairEdge-.036),0,1,0)
  let first=hillBase
  for(let j=s<0?0:1;j<11;j+=2){
    const turn=hillBase+j*(hillTop-hillBase)/9
    const end=Math.min(hillTop,turn-3.17)
    if(end>first){
      const h=grade(first),top=grade(end)
      edge.beam(-first,h+.896,-end,top+.896,0,.082,.087,bronze)
      edge.beam(-first,h+.962,-end,top+.962,0,.054,.094,guard,'trim')
      const n=Math.ceil((end-first)/1.982)
      for(let k=0;k<=n;k++){
        const z=first+k*(end-first)/n
        edge.box(-z,grade(z)+.377,0,.081,1.131,.081,bronze)
      }
    }
    first=turn+3.17
  }
}

function drive(f,low) {
  const half=driveWidth*.5
  for (const [start,end] of [[60.14,hillBase-gradeRun],[hillBase-gradeRun,hillBase],[hillTop,162.22]]) {
    const {x}=curve(end>hillTop?hillTop:hillBase)
    strip(f,x-half,start,x+half,end,.021,'brick',0xe4a887)
  }
  let distance=0
  const point=(z,d,height)=>{
    const [x,t]=offset(z,d)
    return f.p(x,grade(t)+height,t)
  }
  const step=low?4:2
  for(let k=step;k<bends.length;k+=step){
    const z=bends[k-step],next=bends[k]
    const [ax,az]=offset(z,0),[bx,bz]=offset(next,0)
    const arc=distance+Math.hypot(ax-bx,az-bz)
    const r=half+.032
    const a=distance*.561,b=arc*.561
    f.quad('brick',0xe4a887,point(next,-r,.021),point(next,r,.021),
      point(z,r,.021),point(z,-r,.021),[0,b,2.71,b,2.71,a,0,a])
    for(const s of sides){
      const l=s>0?z:next,t=s>0?next:z
      const inside=half*s,outside=(half+.186)*s
      const white=k%14?cream:curb
      f.quad('concrete',white,point(l,inside,.004),point(t,inside,.004),
        point(t,inside,.156),point(l,inside,.156))
      f.quad('concrete',0xd4c4a8,point(l,inside,.156),point(t,inside,.156),
        point(t,outside,.156),point(l,outside,.156))
      f.quad('concrete',0x827862,point(t,outside,.0),point(l,outside,.0),
        point(l,outside,.156),point(t,outside,.156))
    }
    distance=arc
  }
}

function avenue(f,s) {
  const slab=(l,r,h)=>strip(f,s<0?-r:l,hillBase-gradeRun,s<0?-l:r,hillTop-gradeRun,h,'hillway',road)
  slab(20.71,31.57,.049)
  slab(31.56,40.48,0)
  slab(40.46,52,.053)
}

function perimeter(kit){
  const f=kit.frame()
  const intervals=[52,hillBase-gradeRun,hillTop-gradeRun,south]
  for(const s of sides){
    const side=kit.frame(s*51.94,0,1,0)
    for(let k=1;k<intervals.length;k++){
      const a=intervals[k-1],b=intervals[k],low=grade(a),top=grade(b)
      side.beam(-a,low+.429,-b,top+.429,0,.986,.191,curb,'concrete')
      side.beam(-a,low+1.042,-b,top+1.042,0,.234,.257,0x8e7c62)
      const n=Math.ceil((b-a)/3)
      for(let i=0;i<=n;i++){
        const z=a+(b-a)*i/n
        side.box(-z,grade(z)+.586,0,.32,1.343,.367,0xd3c7b2,'concrete')
      }
      const p=(z,y)=>f.p(s*52,y,z)
      f.quad('leaf',0x605644,p(a,-1.61),p(b,-1.61),p(b,top),p(a,low))
    }
  }
  f.box(0,summit+.516,south-.031,104,1.24,.219,0x93846f,'concrete')
  f.box(0,summit+1.116,south-.031,104,.237,.293,0xd2c09b,'concrete')
}

export function pavement(kit,materials,low){
  materials.hillway=hillSurface(low)
  const f=kit.frame()
  strip(f,-52,52,52,hillBase-gradeRun,0,'hillway',road)
  strip(f,-52,hillTop-gradeRun,52,south,0,'hillway',road)
  strip(f,-stairEdge,hillBase-gradeRun,stairEdge,hillTop-gradeRun,0,'bark',0x827b4f)
  for(const s of sides){
    const a=s>0?stairEdge:-stairEdge-4.061,b=a+4.062
    f.quad('concrete',curb,f.p(a,0,64),f.p(b,0,64),f.p(b,0,hillBase-gradeRun),f.p(a,0,hillBase-gradeRun))
    steps(kit,s)
    avenue(f,s)
  }
  drive(f,low)
  perimeter(kit)
}
