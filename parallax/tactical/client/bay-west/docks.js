import * as T from 'three'
import { floats,floatWidth } from './floats.js'
import { westWorks,west,westFloors } from '../../shared/bay-west.js'
import { seeded } from '../bay-surfaces.js'
import { cord } from '../bay-lines.js'

const bronze=0xb98442,iron=0x30433f,slag=0x232b2c,blue=0x245369
const white=0xfffbef,brass=0xe1b267,cream=0xe3d1b1,light=0xffcf8a

export function dockPaint(low,rails){
  const canvas=document.createElement('canvas')
  const n=low?512:1024,r=seeded(419626)
  canvas.width=n;canvas.height=n*2
  const c=canvas.getContext('2d')
  c.scale(n/96,n/96);c.translate(-west,136)
  function rect(x,z,w,d,tint){
    c.fillStyle=tint;c.fillRect(x,z,w,d)
  }
  function mark(x,z,s,a=0){
    c.save();c.translate(x,z);c.rotate(a)
    c.textAlign='center';c.textBaseline='middle'
    c.font='900 1.43px Arial'
    c.fillStyle='#e2e0c69c';c.fillText(s,0,0,10.8)
    c.restore()
  }
  const yellow='#e6a8469e',white='#e9e6d491',tar='#17171383'
  for(let x=-116;x<-70;x+=3.36)rect(x,-49,.051,91,tar)
  for(let z=-49;z<42;z+=3.11)rect(-116,z,46,.049,tar)
  for(const b of westFloors){
    if(b.kind==='factory')continue
    const long=b.r-b.l>b.b-b.t
    for(let k=long?b.l:b.t;k<(long?b.r:b.b);k+=3.7){
      if(long)rect(k,b.t,.087,b.b-b.t,tar)
      else rect(b.l,k,b.r-b.l,.087,tar)
    }
  }
  for(const b of [...westWorks,...rails]){
    if(b.x>-52||b.y>.9||b.role==='stair')continue
    const {x,z,w,d}=b
    for(const margin of [.67,.37,.19,.121,.04]){
      rect(x-w*.5-margin,z-d*.5-margin,w+2*margin,d+2*margin,margin>.31?'#26131426':'#1c1a192e')
    }
  }
  for(let k=0;k<8;k++){
    rect(-76+k*.69,-31,.316,2.43,white)
    rect(-113+k*.66,-8.54,.294,1.862,white)
  }
  for(const z of [-42.51,-12.516,28.31]){
    rect(-69.61,z-2.12,17.31,.147,yellow)
    rect(-69.61,z+2.12,17.31,.147,yellow)
    for(let j=0;j<5;j++)rect(-68+j*3.2,z,1.29,.061,white)
  }
  rect(-96.1,6.46,8.91,29,'#25191940')
  for(const s of [-1,1]){
    const x=-91.5+s*8.6
    rect(x-1.41,15.3,2.821,10.33,'#30231f65')
    rect(-91.5+s*4.84,5,.143,31,yellow)
    rect(-107.5+s*2.36,-95,.117,26,yellow)
    rect(-86.511+s*1.83,-27.2,.154,24,white)
    for(let j=0;j<7;j++){
      rect(x-1.66,15.5+j*1.4,.151,.729,yellow)
      rect(x+1.51,15.5+j*1.4,.151,.729,yellow)
    }
  }
  for(const z of [-95.66,-93.29,-71.56,-69.24]){
    for(let x=-111.24;x<-103.91;x+=.63){
      c.save();c.translate(x,z);c.rotate(.449)
      rect(0,0,.319,.926,yellow);rect(.32,0,.227,.926,tar)
      c.restore()
    }
  }
  mark(-107.5,-67,'LOCK  01')
  mark(-107.5,-96.96,'LOCK  01',Math.PI)
  mark(-139.8,-3,'K DOCK',Math.PI/2)
  mark(-91.65,9.37,'1910',Math.PI)
  mark(-135.2,-94,'WATCH',Math.PI/2)
  mark(-98.5,-124.49,'RETURN')
  for(let i=0;i<7427;i++){
    const x=r()*91-144,z=r()*169-127
    rect(x,z,.14+r()*1.37,.04+r()*.123,r()<.49?'#fff3cf20':'#1c161822')
  }
  c.globalCompositeOperation='destination-out'
  for(let i=0;i<20541;i++)rect(r()*92-144,r()*166-126,.06+r()*.141,.046+r()*.14,'#0008')
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=low?2:5
  return map
}

export function westRail(kit,b,low){
  const along=b.d>b.w,length=Math.max(b.w,b.d)
  const f=kit.frame(b.x,b.z,along?-1:0,along?0:1)
  const a=-length*.5,c=length*.5
  const lookout=b.x<=-116&&b.x>=-136&&Math.abs(b.z)<=24
  for(const y of [.153,.461,.762])cord(f,f.p(a,y,0),f.p(c,y,0),lookout?.017:.033,0,iron)
  f.box(0,1.104,0,length,lookout?.044:.088,lookout?.062:.118,lookout?iron:bronze,'trim')
  const n=Math.ceil(length/(low?3.63:2.77))
  for(let j=0;j<=n;j++){
    const u=a+j*length/n
    f.box(u,.567,0,.088,1.136,.089,iron)
    if(j%5===3){
      f.box(u,1.148,0,.211,.085,.222,slag,'trim')
      f.box(u,1.278,0,.153,.197,.159,light,'light')
      f.box(u,1.409,0,.248,.061,.247,iron)
    }
  }
}

export function westDeck(f,b){
  const stone=b.kind==='factory',w=b.r-b.l,d=b.b-b.t
  f.box(b.l+w*.5,-.173,b.t+d*.5,w,.346,d,stone?0xceb28e:0xb99472,stone?'concrete':'wood')
}

export function freights(kit,b,uv,low){
  const f=kit.frame(b.x,b.z)
  const {w,h,d,y}=b
  const parcel=b.role==='mail'
  f.box(0,y+h*.5,0,w,h,d,parcel?0xe0bd85:0xc69f6d,'wood')
  for(const s of [-1,1]){
    const end=kit.frame(b.x,b.z+s*d*.5,0,s)
    for(const x of [-.427*w,.427*w]){
      end.box(x,y+h*.5,.018,.092,h,.067,slag)
      f.box(x,y+h+.031,0,.092,.064,d,slag)
    }
    for(const t of [.074,h-.064])end.face(0,y+t,.061,w,.109,bronze,'trim')
    if(!low)end.beam(-w*.413,y+.139,w*.413,y+h-.133,.048,.094,.047,bronze,'trim')
    if(parcel){
      end.face(0,y+h*.518,.091,w*.674,h*.405,white,'trade',uv.quay14)
      end.face(w*.262,y+h*.241,.11,.416,.403,cream,'paint',uv.post0)
    }else end.face(-w*.171,y+h*.592,.116,.722,.721,white,'trade',uv.sardine)
    const side=kit.frame(b.x+s*w*.5,b.z,s,0)
    side.face(0,y+h*.346,.014,d*.588,h*.241,white,'paint',uv.load)
    for(const x of [-.467*d,.467*d])side.face(x,y+h*.5,.011,.071,h,iron)
  }
}

export function post(kit,b,uv) {
  const f=kit.frame(b.x,b.z)
  for(const s of [-1,1]){
    f.box(.534*s,.744,0,.129,1.48,.139,iron)
    f.box(.534*s,.162,0,.243,.334,.28,slag)
  }
  f.box(0,1.42,0,1.437,1.354,.154,blue)
  const index=b.z<-90?1:0
  for(const s of [-1,1]){
    const side=kit.frame(b.x,b.z,0,s)
    side.face(0,1.42,.081,1.292,1.293,white,'trade',uv['notice'+index])
  }
  f.box(0,2.109,0,1.523,.071,.222,brass,'trim')
  f.box(0,2.161,0,.662,.036,.122,light,'light')
}

// Pairs of tarred pilings hold each pontoon in place. The collars remain
// below the gunwale so the deck can ride the waves without clipping them.
export function moorings(f,low){
  const n=low?6:9
  for(const [k,[x,z]] of floats.entries())for(const s of [-1,1]){
    const u=x+s*(floatWidth*.5+.411),v=z+(k%2?1.68:-1.68)*s
    const top=-.04+.139*Math.sin(14*k+s)+.14*s
    f.pipe(u,(top-1.21)*.5,v,.127,top+1.21,0x554131,'wood',n)
    f.pipe(u,top-.106,v,.142,.143,iron,'trim',n)
    f.pipe(u,top,v,.134,.076,0xa19474,'trim',n)
    if(!low){
      f.pipe(u,-.944,v,.186,.136,slag,'steel',n)
      f.box(u-s*.171,-.934,v,.241,.084,.179,iron)
    }
  }
}
