import { seeded } from './bay-surfaces.js'

const coal=0x262522, blue=0x30423d, brass=0xb4884b, ochre=0xdb892f, paper=0xfffaef
const sides=[-1,1]

// Two crossed ribbons give a taut cable a consistent apparent width
// when the camera goes underneath or passes the mast in the seaplane.
export function cord(f,start,end,r,sag=0,tint=coal,segments=7) {
  const point=t=>[
    start[0]+(end[0]-start[0])*t,
    start[1]+(end[1]-start[1])*t-4*sag*t*(1-t),
    start[2]+(end[2]-start[2])*t
  ]
  const dx=end[0]-start[0],dy=end[1]-start[1],dz=end[2]-start[2]
  const d=Math.hypot(dx,dz)
  const cross=d<.001?[r,0,0]:[-dz*r/d,0,dx*r/d]
  const vertical=d<Math.abs(dy)?[0,0,r]:[0,r,0]
  const n=sag===0?1:segments
  const offset=(a,b,t)=>[a[0]+b[0]*t,a[1]+b[1]*t,a[2]+b[2]*t]
  let last=start
  for(let i=1;i<=n;i++){
    const p=point(i/n)
    for(const v of [cross,vertical]){
      f.quad('leaf',tint,offset(last,v,1),offset(p,v,1),offset(p,v,-1),offset(last,v,-1))
    }
    last=p
  }
  return point
}

function signal(kit,x,z,s,uv,key){
  const f=kit.frame(x,z,0,s)
  const u=2.81
  f.pipe(0,2.72,0,.069,5.44,blue,'steel',9)
  f.pipe(0,.347,0,.124,.69,blue,'steel',9)
  for(const y of [.148,.682,2.641,3.21,5.35])f.pipe(0,y,0,.098,.062,brass,'trim',9)
  f.beam(.06,5.08,u+.28,5.08,0,.084,.09,blue)
  f.beam(0,4.606,.786,5.08,0,.071,.071,blue)
  f.box(u,4.379,0,.448,1.289,.271,coal)
  f.face(u,4.379,.14,.389,1.18,ochre,'trim')
  f.box(u,4.379,.16,.341,1.111,.115,coal)
  for(let j=-1;j<=1;j++){
    const y=4.387+j*.349
    const lit=s<0?j===-1:j===1
    const tint=lit?(s<0?0x42d093:0xef371e):[0x233b30,0x4a3621,0x532426][j+1]
    let last
    for(let i=0;i<=12;i++){
      const a=i*Math.PI/6
      const p=f.p(u+.127*Math.cos(a),y+.127*Math.sin(a),.222)
      if(last){
        const c=f.p(u,y,.223)
        f.quad(lit?'light':'trim',tint,c,last,p,p)
        if(i<=6){
          const ext=v=>[v[0],v[1],v[2]+s*.165]
          f.quad('leaf',coal,last,ext(last),ext(p),p)
        }
      }
      last=p
    }
  }
  f.box(1.277,4.792,0,1.64,.431,.122,blue)
  f.face(1.277,4.792,.067,1.606,.4,paper,'paint',uv['street'+key])
  const side=kit.frame(x,z,s,0)
  side.box(0,4.146,.326,.098,.085,.665,blue)
  side.box(-.613,3.984,.654,1.26,.348,.097,blue)
  side.face(-.613,3.984,.707,1.235,.307,paper,'paint',uv.street0)
}

function festoon(f,a,b,drop,count,rand,low,flags=false) {
  const at=cord(f,a,b,.015,drop,coal,12)
  const swatches=[0xad402a,0xc3ae7c,0x294550,0xdfa949,0x7d2d24]
  const n=low?Math.floor(count*.67):count
  for(let j=0;j<n;j++){
    const [x,y,z]=at((j+.5)/n)
    if(flags){
      const [u,v,w]=at((j+.95)/n)
      const tip=[x+(u-x)*.45-.171,y-.436-rand()*.107,z+(w-z)*.47+.118+rand()*.094]
      f.quad('leaf',swatches[j%5],[x,y,z],[u,v,w],tip,tip)
    }else{
      const length=.056+rand()*.098
      f.box(x,y-length/2,z,.042,length,.042,coal,'trim')
      f.box(x,y-length-.048,z,.068,.097,.068,0xffce80,'light')
    }
  }
}

function lightingBracket(f,x,y,z,side) {
  f.box(x,y,z,.079,.643,.179,coal)
  f.beam(x,y+.22,x+side*1.38,y+.22,z,.059,.057,blue)
  f.beam(x,y-.22,x+side*.771,y+.22,z,.045,.045,blue)
  f.pipe(x+side*1.34,y+.122,z,.093,.191,blue,'trim')
  f.pipe(x+side*1.34,y+.04,z,.276,.086,blue,'trim')
  f.pipe(x+side*1.34,y-.018,z,.201,.051,0xffdc91,'light')
}

export function cables(kit,uv,low){
  const f=kit.frame(), rand=seeded(54849)
  // Anchor signal standards tightly against the return of the shop wall.
  signal(kit,-6.893,32.42,1,uv,3)
  signal(kit,6.89,21.74,-1,uv,4)
  for(const [z,x,w] of [[32.42,-6.89,7],[22.8,-7,7],[8,-8,15],[-1.44,-8,9],[-14,-4,4]]){
    const h=5.48,drop=.65
    const span=cord(f,[x,h,z],[w,h,z],.018,drop)
    for(const u of [-.686,.686]){
      const [,y]=span((u-x)/(w-x))
      f.box(u,(y+4.62)*.5,z,.029,y-4.62,.029,coal,'trim')
      f.box(u,4.61,z,.128,.069,.169,brass,'trim')
    }
  }
  for(const u of [-.686,.686]){
    cord(f,[u,4.62,-14],[u,4.62,32.42],.015)
    cord(f,[u,4.62,32.42],[u*14,5.82,46.68],.014,.25)
  }
  // The upper brace stays above the car's original collision hull.
  const brace=kit.frame(0,8,-1,0)
  brace.beam(-1.95,3.462,.64,4.61,.686,.062,.062,coal)
  brace.beam(-1.95,3.462,.64,4.61,-.686,.062,.062,coal)
  f.box(0,4.583,8.64,1.61,.076,.079,brass,'trim')
  for(const s of sides){
    lightingBracket(f,s*7,3.81,27,-s)
    lightingBracket(f,s*9,4.25,46,-s)
    lightingBracket(f,s*4,3.72,-17,-s)
  }
  for(const [a,b,sag,n] of [
    [[-7,5.56,30],[7,6.23,28.78],1.28,21],
    [[-7,5.19,20.5],[7,5.31,22.3],.91,18],
    [[-16.6,4.1,33],[-22,4.66,43],1,18],
    [[14,5,33],[16,5,46],.82,20],
    [[-32.96,5,-28],[-23,5.34,-21],1.22,21],
    [[-19.74,4.67,-28],[-7.4,5.03,-20],.86,21],
    [[13,4.49,-27],[5.5,4.49,-24],.86,13],
    [[23,4.86,11.87],[19,4.98,21],1.12,16]
  ])festoon(f,a,b,sag,n,rand,low)
  for(const [a,b] of [
    [[-35,5.84,1],[-23,5.24,-10]],
    [[-16,5.24,-10],[-10.8,5.66,-12]],
    [[16,5.77,-8],[23,5.84,2]]
  ])festoon(f,a,b,1.15,22,rand,low,true)
}
