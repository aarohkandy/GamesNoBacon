import { hill, monument, summit } from '../../shared/bay-hill.js'
import { seeded } from '../bay-surfaces.js'
import { bush } from './garden.js'
import { panelWall } from '../bay-quarter/blocks.js'

const brass=0xb78844, walnut=0x805136, ink=0x272928, iron=0x304139
const ivory=0xf3e1bd, cream=0xdeccab, stone=0xc6b891, oxblood=0x752b20
const sides=[-1,1],facings=[[0,-1],[1,0],[0,1],[-1,0]]
const white=0xffffff

function windowArch(f,base,width,h,dark,low){
  const r=width*.5
  f.face(0,base+h*.5,0,width,h,dark,'trim')
  const point=(a,rad)=>f.p(-Math.cos(a)*rad,base+h+Math.sin(a)*rad,0)
  const n=low?4:8
  const center=f.p(0,base+h,0)
  for(let i=0;i<n;i++){
    const a=i*Math.PI/n,b=(i+1)*Math.PI/n
    f.quad('trim',dark,center,point(b,r),point(a,r),point(a,r))
    f.quad('concrete',stone,point(a,r),point(b,r),point(b,r+.11),point(a,r+.11))
  }
  for(const s of sides)f.face(s*(r+.055),base+h*.5,0,.11,h,stone,'concrete')
}

function coit(kit,b,uv,low){
  const {x,z}=monument
  const f=kit.frame(x,z),base=b.y
  f.box(0,base+2.232,0,b.w,4.464,b.d,cream,'concrete')
  f.box(0,base+.231,0,b.w+.13,.462,b.d+.13,stone,'concrete')
  for(const [nx,nz] of facings){
    const wall=kit.frame(x+nx*5.287,z+nz*5.287,nx,nz)
    if(nz===1){
      wall.box(0,base+2.351,.041,8.319,4.005,.11,brass,'trim')
      wall.face(0,base+2.351,.106,8.149,3.891,white,'painted',uv.nightRun)
      continue
    }
    if(nx===0)windowArch(wall,base,2.346,2.58,ink,low)
    for(const s of sides){
      if(nx===0)wall.face(.571*s,base+1.277,.018,1.114,2.446,white,'painted',uv.door0)
      wall.box(3.141*s,base+1.939,.082,2.815,2.54,.09,brass,'trim')
      wall.face(3.141*s,base+1.939,.129,2.712,2.427,white,'painted',s>0?uv.journey0:uv.journey1)
      wall.box(2.893*s,base+4.299,1.978,1.63,.134,.251,0xf4c183,'light')
    }
    wall.face(0,base+2.937,.056,2.033,.473,white,'painted',uv.hillSign3)
  }

  // Fluting and the dim, recessed openings are visible from the crest
  // and across the bay. Radial faces keep highlights rolling round it.
  const layers=[
    [4.71,6.22,4.419,stone],[6.22,41.33,3.771,cream],[41.33,41.77,4.214,stone],
    [41.77,42.41,4.389,ivory],[42.41,48.52,4.205,cream],
    [48.52,48.92,4.411,stone],[48.92,49.76,4.509,ivory]
  ]
  for(const [a,t,r,tint] of layers)f.pipe(0,base+(a+t)*.5,0,r,t-a,tint,'concrete',24)
  for(let j=0;j<12;j++){
    const a=j*Math.PI/6
    f.pipe(3.674*Math.sin(a),base+23.72,3.674*Math.cos(a),.372,35.11,ivory,'concrete',low?5:8)
    const angle=a+Math.PI/12,nx=Math.sin(angle),nz=Math.cos(angle)
    const wall=kit.frame(x+nx*4.228,z+nz*4.228,nx,nz)
    windowArch(wall,base+43.17,1.381,3.44,0x373738,low)
    wall.box(0,base+43.08,.031,1.633,.162,.237,ivory,'concrete')
    for(const s of sides)wall.face(.285*s,base+44.879,.018,.047,3.598,0x797461,'trim')
    wall.face(0,base+46.477,.024,1.395,.136,stone,'trim')
  }
  f.pipe(0,base+51.4,0,.075,3.28,ink,'steel',6)
  f.pipe(0,base+53.061,0,.141,.277,0xec3924,'light',6)
}

function pillar(f,b){
  const {x,z,y,h}=b
  f.pipe(x,y+h*.5,z,.268,h,cream,'concrete',8)
  for(const a of [.253,h-.253]){
    f.box(x,y+a,z,.754,.486,.754,stone,'concrete')
    f.box(x,y+a,z,.761,.083,.761,brass,'trim')
  }
}

function fare(kit,b,uv,low){
  const {x,z,w,d,h,y}=b
  const f=kit.frame(x,z)
  f.box(0,y+h*.5,0,w,h,d,iron,'wood')
  f.box(0,y+3.33,0,w+.668,.277,d+.664,walnut)
  f.box(0,y+3.522,0,w+.849,.113,d+.821,brass,'trim')
  f.box(0,y+.105,0,w+.068,.225,d+.068,ink,'concrete')
  for(const [a,c] of facings){
    const side=kit.frame(x+a*w*.5,z+c*d*.5,a,c)
    const width=a?d:w
    for(const s of sides){
      side.box(s*(width*.5-.178),y+1.694,.042,.103,3.25,.123,brass,'trim')
      side.box(s*(width*.5-.311),y+1.694,.042,.066,3.25,.111,brass,'trim')
    }
    if(c===0){
      side.face(0,y+1.756,.061,2.28,2.02,white,'painted',a===1?uv.journey1:uv.journey0)
    }else if(c===1){
      side.face(0,y+1.525,.043,1.649,3.05,white,'painted',uv.door1)
      for(const s of sides)side.face(s*2.341,y+1.82,.031,1.61,1.49,0xb6ab8d,'glass',uv.room0)
    }
  }

  const front=kit.frame(x,z-d*.5,0,-1)
  front.box(0,y+3.591,.429,4.924,1.257,.155,ink,'trim')
  front.face(0,y+3.591,.511,4.874,1.207,white,'painted',uv.hillSign1)
  for(const s of sides){
    front.box(s*1.649,y+2.849,.334,.194,.328,.193,ink)
    front.box(s*1.649,y+2.707,.333,.131,.164,.136,0xffd181,'light')
    front.face(s*2.647,y+1.737,.059,1.394,1.394,white,'painted',s<0?uv.nightTimes:uv.fareBoard)
    front.face(s*2.647,y+1.01,.067,1.409,.049,brass,'trim')
  }
  front.face(0,y+1.738,.016,3.08,1.52,brass,'trim')
  front.face(0,y+1.738,.023,2.917,1.437,0xb49570,'glass',uv.room3)
  front.box(0,y+1.012,.253,3.47,.121,.574,walnut,'wood')
  front.face(0,y+1.012,.542,3.454,.071,brass,'trim')
  front.box(0,y+1.603,.092,2.961,.049,.046,brass)
  for(let i=-10;i<=10;i++){
    const bottom=Math.abs(i)<2?1.41:1.072
    front.box(i*.141,y+(bottom+2.476)*.5,.067,.029,2.476-bottom,.036,brass,'trim')
  }
  // Objects left after the kiosk closed. Face the old fare counter from
  // downhill to see the coins beneath the ticket window.
  if(low)return
  for(const [u,v,n] of [[-.541,.367,5],[-.464,.254,2],[-.378,.329,1],[.328,.376,1],[.473,.229,7]]){
    front.pipe(u,y+1.074+n*.004,v,.045,n*.008,brass,'steel',8)
    front.pipe(u,y+1.076+n*.008,v,.032,.004,stone,'trim',8)
  }
  front.box(.747,y+1.102,.368,.479,.058,.294,0x9d6f40,'trim')
  front.box(.747,y+1.146,.368,.391,.039,.216,ivory,'trim')
}

function terminus(kit,b,uv){
  const {x,z,w,d,h,y,tone}=b
  const f=kit.frame(x,z)
  f.box(0,y+h*.5,0,w,h,d,tone?0xc19977:0xada287,tone?'brick':'concrete')
  f.box(0,y+h,0,w+.536,.404,d+.536,iron)
  f.box(0,y+h+.277,0,w+.649,.151,d+.649,stone,'concrete')
  for(const [a,c] of facings){
    const width=a?d:w
    const side=kit.frame(x+a*w*.5,z+c*d*.5,a,c)
    panelWall(side,width-.298,y+3.81,y+h-.446,9+tone,uv)
    side.box(0,y+3.731,.213,width+.096,.233,.477,cream,'concrete')
    const count=Math.max(2,Math.floor(width/3))
    for(let k=0;k<count;k++){
      const u=(k+.5-count*.5)*width/count
      const door=k===1,span=width/count-.237
      side.face(u,y+1.694,.022,span,3.286,iron,'trim')
      side.face(u,y+1.694,.056,span-.156,3.142,0xe3d3b7,door?'painted':'glass',door?uv.door2:uv['room'+k])
      side.box(u,y+2.684,.097,span,.123,.181,brass,'trim')
    }
    if(c===1){
      side.face(0,y+h*.5,.211,width-.271,Math.min(h-.614,(width-.271)*.5),white,'painted',uv.nightRun)
    }
    if(c===-1||a===-1){
      side.box(0,y+3.156,.552,width-.49,.256,1.126,oxblood,'wood')
      side.box(0,y+3.647,.991,4.689,1.179,.161,ink)
      side.face(0,y+3.647,1.074,4.649,1.134,white,'painted',tone?uv.hillSign5:uv.hillSign4)
    }
  }
}

function seat(f,b){
  for(const s of sides){
    f.box(b.x+s*1.128,b.y+.247,b.z,.093,.531,.642,iron)
    f.box(b.x+s*1.128,b.y+.69,b.z+.32,.077,.577,.071,iron)
  }
  for(let k=0;k<4;k++){
    f.box(b.x,b.y+.491,b.z-.278+k*.164,b.w,.064,.139,walnut,'wood')
    if(k!==3)f.box(b.x,b.y+.614+k*.144,b.z+.32,b.w,.116,.051,walnut,'wood')
  }
}

export function park(kit,uv,low){
  const f=kit.frame(),r=seeded(7738)
  f.box(-33,summit-.013,174,22.31,.102,18.665,stone,'concrete')
  for(const b of hill){
    const {x,y,z,w,h,d}=b
    switch(b.role){
      case 'tower':coit(kit,b,uv,low);break
      case 'column':pillar(f,b);break
      case 'gallery':
        f.box(x,y+h*.5,z,w,h,d,cream,'concrete')
        f.box(x,y+h-.08,z,w+.122,.127,d+.122,brass,'trim')
        break
      case 'fare':fare(kit,b,uv,low);break
      case 'depot':terminus(kit,b,uv);break
      case 'settee':seat(f,b);break
      case 'yard':
        f.box(x,y+.212,z,w,.96,d,0xb3a084,'concrete')
        f.box(x,y+.667,z,w+.126,.104,d+.126,ivory,'concrete')
        f.box(x,y+.71,z,w-.164,.064,d-.171,0x563f30,'bark')
        for(let j=0;j<4;j++){
          bush(f,x+(j%2?-.228:.228)*w,y+.73,z+(j<2?.223:-.223)*d,.55,.451,Math.floor(r()*12),r,low)
        }
        break
    }
  }
}
