import { grade,hill } from '../../shared/bay-hill.js'
import { timber } from './timber.js'
import { panelWall } from '../bay-quarter/blocks.js'

const paints=[0x77a2a8,0xe4af82,0x8ca398,0xf0d697,0xa1b6c8,0xb9755b,0x60919a,
  0xa08d8e,0xc5d5c7,0xda9873,0x8593ae,0xe6ad91,0x91a677,0xe7d3ab,0x92574b,0x6c9980,0x8095ad]
const shades=[0x314f4d,0x612e27,0x493848,0x41516b,0x524030]
const trim=[0xfff1cf,0xd7c8ad,0xf4d7b9,0xefe6d2]
const roof=[0x584c42,0x555352,0x595448,0x50545d]
const shadow=0x25272b, gold=0xbe9352
const sides=[-1,1]

function sash(f,u,y,v,w,h,uv,id,molding){
  f.face(u,y,v,w+.184,h+.185,molding,'trim')
  f.face(u,y,v+.009,w+.08,h+.07,shadow,'trim')
  f.face(u,y,v+.017,w,h,0xd1d1c9,'glass',uv['room'+id%8])
  f.face(u,y+.146,v+.033,w,.061,molding,'trim')
  f.face(u,y+.049,v+.038,.046,h-.062,molding,'trim')
  f.face(u,y-h*.5-.088,v+.032,w+.313,.077,molding,'trim')
}

function bow(f,u,y,w,h,uv,id,tint,molding){
  const v=.594,r=w*.5
  const front=w*.696
  f.face(u,y,v,front,h,tint,'painted',uv.siding0)
  for(const side of sides){
    const x=u+r*side
    const point=(t,d)=>f.p(x-r*.304*d*side,t,v*d)
    const [a,b]=side>0?[1,0]:[0,1]
    const lo=y-h*.5,hi=y+h*.5
    f.quad('shell',tint,point(lo,a),point(lo,b),point(hi,b),point(hi,a))
    f.box(u+r*.696*side,y,v,.104,h,.091,molding,'trim')
    f.box(x,y,.012,.137,h,.124,molding,'trim')
    for(const s of sides){
      const h1=y+h*.25*s
      const start=a===1?.89:.116,stop=a===1?.116:.89
      const inset=(height,p)=>f.p(x-r*.304*p*side,h1+height,v*p+.011)
      f.quad('glass',0x96a3aa,inset(-.979,start),inset(-.979,stop),
        inset(.979,stop),inset(.979,start),uv['room'+(id+1)%8])
    }
  }
  for(let j=0;j<3;j++){
    const h1=y+h*.5*(j-1)
    f.box(u,h1,v*.51,w+.218,.164,v+.143,molding,'shell')
    f.face(u,h1-.067,v+.152,w+.18,.047,shades[id%5],'trim')
    if(j!==2){
      const mid=h1+h*.25
      for(const s of sides)sash(f,u+s*front*.248,mid,v+.022,front*.371,1.926,uv,id+(s>0?2:1),molding)
    }
  }
}

function portico(f,b,uv,sign,low){
  const {z,d,h,tone:i}=b
  const ground=grade(z),bottom=ground+1.03,ledge=bottom+2.758
  const color=paints[i],molding=trim[i%4],dark=shades[i%5]
  const width=d-.05,axis=sign*.219*width
  f.face(0,(bottom+ground-1.34)*.5,.024,width,2.37,0xae9678,'concrete')
  for(let j=0;j<2;j++){
    const y=j===0?bottom:ledge,end=j===0?ledge:h
    const hh=end-y
    f.face(0,(y+end)*.5,.041,width,hh,color,'painted',uv[j?'siding0':'siding1'])
    f.box(0,end,.104,width+.26,.19,.323,molding,'shell')
    f.face(0,end-.142,.213,width+.08,.078,dark,'trim')
  }
  for(const side of sides){
    f.box(side*(width*.5-.081),(bottom+h)/2,.091,.161,h-bottom,.126,molding,'trim')
    f.face(side*(width*.5-.219),(bottom+h)/2,.076,.053,h-bottom,dark,'trim')
  }
  const doorX=-axis
  f.face(doorX,bottom+1.279,.09,1.654,2.733,molding,'trim')
  f.face(doorX,bottom+1.237,.111,1.359,2.509,0xfff5ea,'painted',uv['door'+i%4])
  for(let k=0;k<3;k++){
    const top=bottom-.216*k-.022
    const foot=ground-.231
    f.box(doorX,(top+foot)*.5,.146+k*.296,1.734,top-foot,.298,0xb4a38b,'concrete')
    f.face(doorX,top-.046,.301+k*.296,1.731,.077,dark,'trim')
  }
  // One front on a grade, one porch on the landing. A continuous plinth
  // below the door absorbs the difference in height along the street.

  f.box(doorX,bottom+2.612,.295,1.984,.182,.593,dark,'wood')
  f.face(doorX+sign*1.054,bottom+1.732,.163,.429,.291,0xffffee,'painted',uv['number'+i%16])
  f.box(doorX+sign*1.024,bottom+1.354,.145,.266,.389,.164,dark,'trim')
  f.face(doorX+sign*1.024,bottom+1.362,.231,.148,.229,0xffdf9a,'light')
  f.face(axis,bottom+.089,.051,width*.345,3.891,shadow,'trim')
  f.face(axis,bottom+.127,.068,width*.329,3.742,0xe9dfc1,'painted',uv.cellar)
  const top=(h+ledge)*.5
  if(!low||i%2===0)bow(f,axis,top,width*.42,h-ledge-.172,uv,i,color,molding)
  else for(const side of sides)sash(f,axis,top+side*(h-ledge)*.256,.087,1.72,2.11,uv,i,molding)
  for(const side of sides){
    const y=top+side*(h-ledge)*.252
    sash(f,doorX,y,.066,1.63,1.955,uv,i+3,molding)
    if(!low){
      f.box(doorX,y+1.16,.139,1.988,.139,.196,molding,'trim')
      f.face(doorX,y-1.151,.129,2.037,.047,gold,'trim')
      f.face(axis,y-1.218,.635,1.806,.078,dark,'trim')
    }
  }
}

function gable(kit,b,uv,nx,low){
  const {x,z,w,d,h,tone:i}=b
  const span=d+.44,peak=h+1.53+(i%4)*.226
  const molding=trim[i%4]
  for(const s of sides){
    const f=kit.frame(x+s*w*.5,z,s,0)
    const p=(u,y,v)=>f.p(u,y,v)
    const tile=uv.shingle0
    f.quad('painted',paints[i],p(-span*.5,h,.026),p(span*.5,h,.026),p(0,peak,.026),p(0,peak,.026),
      [tile[0],tile[1],tile[2],tile[3],(tile[2]+tile[0])*.5,tile[5],tile[6],tile[7]])
    if(s===nx){
      f.face(0,(h+peak)*.5,.087,span*.968,peak-h,0xfff4dc,'painted',uv.ornament)
    }
    for(const dir of sides){
      if(!low||nx===s)f.beam(0,peak,dir*span*.5,h,.16,.195,.331,molding,'shell')
      f.beam(0,peak+.121,dir*(span*.5+.074),h+.084,.175,.129,.373,shades[i%5],'steel')
    }
    const roofPoint=(u,t)=>p(u*span*.5,h+.126+(peak-h)*(1-u),t)
    f.quad('painted',roof[i%4],roofPoint(0,.369),roofPoint(1,.369),roofPoint(1,-w-.369),roofPoint(0,-w-.369),uv.shingle1)
  }
  const f=kit.frame(x,z)
  if(i%4!==0){
    const u=-nx*w*.24,v=-d*.204
    f.box(u,peak,v,.691,2.63,.672,0xad8875,'brick')
    f.box(u,peak+1.284,v,.796,.194,.824,molding,'concrete')
  }
}

function cornice(kit,b,nx,low){
  const {x,z,w,d,h,tone:i}=b
  const f=kit.frame(x+nx*w*.5,z,nx,0),molding=trim[i%4]
  const dark=shades[i%5]
  f.box(0,h+.093,-w*.5,d+.197,.244,w+.141,dark,'shell')
  f.box(0,h+.398,.078,d+.24,.493,.337,paints[i],'shell')
  f.box(0,h+.697,.084,d+.427,.102,.582,molding,'trim')
  f.box(0,h+.815,.087,d+.507,.107,.683,dark,'steel')
  const count=low?5:9
  for(let j=0;j<count;j++){
    const u=(j/(count-1)-.5)*(d-.21)
    f.face(u,h+.431,.254,d/(count*1.51),.272,dark,'trim')
    f.face(u,h+.431,.267,d/(count*1.97),.213,molding,'trim')
    f.box(u,h-.143,.19,.186,.565,.286,molding,'trim')
  }
  for(const s of sides)f.box((d*.5+.018)*s,h+.227,-w*.5,.161,.331,w,paints[i],'shell')
  f.box(.177*d,h+.571,-w*.55,d*.267,.77,w*.34,roof[i%4],'steel')
}

export function houses(kit,materials,uv,low){
  materials.painted=timber(uv,low)
  for(const b of hill){
    if(b.role!=='house')continue
    const {x,z,w,d,h,tone:i}=b
    const f=kit.frame(x,z)
    f.box(0,h*.5,0,w,h,d,paints[i],'shell')
    const nx=-Math.sign(x)
    const front=kit.frame(x+nx*w*.5,z,nx,0)
    portico(front,b,uv,nx,low)
    for(const s of sides){
      const side=kit.frame(x,z+s*d*.5,0,s)
      const y0=grade(z+s*d*.5)
      side.face(0,(y0+h)*.5,.012,w-.084,h-y0,paints[i],'painted',uv.siding1)
      const n=low?1:2
      for(let k=0;k<n;k++) {
        for(let level=1;level<=2;level++){
          const y=h-level*3.11+1.46
          sash(side,(k+.5-n*.5)*w*.486,y,.029,1.429,1.83,uv,i+level,trim[i%4])
        }
      }
      side.face(0,h-.221,.067,w,.381,trim[i%4],'trim')
    }
    const back=kit.frame(x-nx*w*.5,z,-nx,0)
    if(Math.abs(x)<35){
      panelWall(back,w-.324,grade(z)+.32,h-.167,i%4,uv)
      back.box(0,h-.216,.087,d,.23,.254,trim[i%4],'trim')
      back.face(nx*1.63,grade(z)+.936,.026,2.637,2.984,0xbaa28b,'painted',uv.cellar)
    }
    if(i%4===0||i===11)cornice(kit,b,nx,low)
    else gable(kit,b,uv,nx,low)
  }
}
