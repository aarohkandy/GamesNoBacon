import {
  bends, curve, driveWidth, grade, gradeRise, gradeRun, gradeSteps,
  hillBase, hillTop, offset, south, stairEdge, summit
} from '../../shared/bay-hill.js'

const cream=0xece2c9, curb=0xd1bd99, road=0x686765, asphalt=0x625955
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
  // The outside rail follows the actual stair pitch. Leave a clear
  // break at the two passages between the inner rows of houses.
  const edge=kit.frame(x+s*(rad-.132),0,1,0)
  for(let i=0;i<16;i++){
    if((s<0&&(i===5||i===6))||(s>0&&(i===8||i===9)))continue
    const z=hillBase+i*6,h=grade(z)
    edge.beam(-z,h+.896,-z-6,h+2.096,0,.082,.087,bronze)
    edge.beam(-z,h+.962,-z-6,h+2.162,0,.054,.094,guard,'trim')
    for(let j=0;j<3;j++){
      edge.box(-z-2*j,h+.377+.4*j,0,.081,1.131,.081,bronze)
    }
  }
  edge.box(-160,summit+.467,0,.081,1.18,.081,bronze)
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

function avenue(f,s,low) {
  const mark=(x,z,w,d,tint,h=.043)=>strip(f,s*x-w*.5,z,s*x+w*.5,z+d,h,'trim',tint)
  const slab=(l,r,h,c)=>strip(f,s<0?-r:l,hillBase-gradeRun,s<0?-l:r,hillTop-gradeRun,h,'concrete',c)
  slab(20.71,31.57,.049,0xcebda7)
  slab(31.56,40.48,0,road)
  slab(40.46,52,.053,0xd1be9e)
  for(let j=0;j<32;j++){
    const z=hillBase-gradeRun+j*3
    for(const x of [25.89,46.25]){
      mark(x,z,10.96,.022,0x72675b,.063)
      if(!low)mark(x,z+1.5,10.96,.02,0x756957,.064)
    }
    for(const side of sides){
      mark(36+side*.121,z,.084,3,0xcb913e)
      if(j%2===0)mark(36+side*3.11,z,.105,2.368,0xd6d1b4)
    }
    if(!low){
      mark(31.45,z,.182,3,j%9===0?0xb84531:0xd0ba97,.059)
      mark(40.56,z,.188,3,j%7===0?0xe8af43:0xb89e82,.059)
    }
  }
  for(const z of [hillBase-3.79,hillTop+.74]){
    for(let k=0;k<9;k++)mark(32.81+.78*k,z,.41,1.62,0xdcd8bc,.043)
  }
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

export function pavement(kit,low){
  const f=kit.frame()
  strip(f,-52,52,52,hillBase-gradeRun,0,'concrete',asphalt)
  strip(f,-52,hillTop-gradeRun,52,south,0,'concrete',0xb4aa9a)
  strip(f,-stairEdge,hillBase-gradeRun,stairEdge,hillTop-gradeRun,0,'bark',0x827b4f)
  for(const s of sides){
    const a=s>0?stairEdge:-stairEdge-4.061,b=a+4.062
    f.quad('concrete',curb,f.p(a,0,64),f.p(b,0,64),f.p(b,0,hillBase-gradeRun),f.p(a,0,hillBase-gradeRun))
    steps(kit,s)
    avenue(f,s,low)
  }
  for(let x=-50;x<51;x+=3.69)strip(f,x,57.41,x+1.94,57.539,.023,'trim',cream)
  for(const z of [53.67,61.32,162.1]){
    for(let k=0;k<11;k++)strip(f,-4+k*.741,z,-3.658+k*.741,z+1.69,.021,'trim',cream)
  }
  drive(f,low)
  perimeter(kit)
}
