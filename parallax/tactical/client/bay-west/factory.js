import { westWorks,catwalk } from '../../shared/bay-west.js'
import { cord } from '../bay-lines.js'
import { freights } from './docks.js'

const beam=0x31544f, iron=0x273a38, dark=0x292d2e,shade=0x332725
const stone=0xc7b08f,clay=0xe5b19b,brass=0xc99a59
const yellow=0xde943a,white=0xffffee,red=0x932d1d,light=0xffd78d
const sides=[-1,1]
const hallX=-91.5

function brickwork(kit,b,uv,low){
  const {x,z,w,d,h,y}=b
  const across=w>d,width=across?w:d
  const middle=kit.frame(x,z)
  middle.box(0,y+h*.5,0,w,h,d,clay,'brick')
  const door=b.role==='lintel'
  for(const s of sides){
    const f=kit.frame(x+(across?0:s*w*.5),z+(across?s*d*.5:0),across?0:s,across?s:0)
    if(!door){
      f.box(0,.364,.039,width,.728,.134,stone,'concrete')
      if(width>3.6){
        const n=Math.max(1,Math.round(width/3.7))
        for(let k=0;k<n;k++){
          const u=(k+.5-n*.5)*width/n,span=width/n*.733
          f.face(u,2.025,.036,span,2.29,white,'trade',uv[k%2?'work2':'work0'])
          f.box(u,.941,.108,span+.159,.133,.287,stone,'concrete')
          f.face(u,.824,.029,span+.163,.093,shade,'trim')
          if(!low)for(const j of sides)f.face(u+j*span*.482,1.95,.058,.078,1.966,brass,'trim')
        }
      }
    }else{
      f.box(0,3.135,.092,width+.323,.253,.273,iron)
      f.face(0,3.186,.233,width+.323,.076,yellow,'trim')
      for(const j of sides){
        const u=j*(width*.5+.182)
        f.box(u,1.628,.128,.286,3.256,.317,iron)
        f.face(u,1.545,.294,.167,2.771,yellow,'trim')
        for(let k=0;k<4;k++)f.face(u,.596+k*.572,.306,.17,.25,dark,'trim')
      }
    }
    f.box(0,3.717,.097,width,.187,.252,stone,'concrete')
    const n=Math.max(1,Math.round(width/3.78))
    for(let k=0;k<n;k++){
      const u=(k+.5-n*.5)*width/n,span=width/n*.743
      f.face(u,6.222,.032,span,3.876,white,'trade',uv[(k*7+Math.floor(x))%3?'work1':'work2'])
      f.box(u,4.246,.087,span+.206,.126,.237,stone,'concrete')
      if(!low){
        const pos=u-width/n*.5
        f.box(pos,6.272,.06,.196,4.887,.164,0xc48c76,'brick')
      }
    }
  }
}

function hall(kit,uv,low){
  const f=kit.frame(hallX,21)
  const crown=12.345,eave=8.946
  for(const s of sides){
    const end=kit.frame(hallX,21+s*15,0,s)
    const gable=(k,h,v)=>end.p(k,h,v)
    for(const v of [-.391,.009]){
      const side=v>0?1:-1
      end.quad('brick',clay,gable(-17.53*side,8.803,v),gable(17.53*side,8.803,v),
        gable(0,crown,v),gable(0,crown,v))
    }
    end.box(0,8.94,0,35.3,.363,.813,stone,'concrete')
    end.box(0,8.711,.212,35.21,.123,.438,shade,'trim')
    end.box(0,10.273,.116,9.214,2.266,.321,iron)
    end.face(0,10.273,.284,9.098,2.149,white,'trade',uv.quay0)
    end.box(0,3.741,.407,5.127,1.257,.193,iron)
    end.face(0,3.741,.518,5.052,1.227,white,'trade',s===-1?uv.quay1:uv.quay2)
    const aisle=kit.frame(hallX+s*17.5,21,s,0)
    aisle.box(0,eave-.241,0,30.74,.412,.724,stone,'concrete')
    aisle.box(0,eave-.048,.742,15.617,1.946,.315,iron)
    aisle.face(0,eave-.02,.915,7.328,1.769,white,'trade',uv.quay0)
    for(const j of sides){
      aisle.face(j*5.777,eave-.032,.919,1.794,1.784,white,'trade',uv.sardine)
      aisle.box(j*14.868,4.28,.051,.553,8.564,.629,stone,'concrete')
    }
    const p=(u,v)=>f.p(s*u,crown+.123-u*.194,v)
    const a=-15.62*s,b=15.62*s
    f.quad('steel',0x485756,p(0,b),p(18.143,b),p(18.143,a),p(0,a))
    f.quad('wood',0xac8a6f,p(0,a),p(18.143,a),p(18.143,b),p(0,b))
    for(let j=0;j<8;j++){
      const z=-13.16+j*3.76
      const pane=(u,t)=>f.p(u*s,crown+.18-.194*u,z+t*s)
      f.quad('trade',white,pane(4,1.17),pane(10,1.17),pane(10,-1.17),pane(4,-1.17),uv.work3)
      f.beam(0,crown+.02,s*18.143,eave-.017,z-.32,.244,.174,iron)
    }
    for(const u of [4,10])f.box(u*s,crown+.138-.194*u,0,.156,.173,31.17,iron)
  }
  f.box(0,crown+.146,0,.483,.173,31.53,iron)
  for(const z of [-10.44,-5.226,0,5.226,10.44]){
    f.box(0,7.92,z,34.36,.211,.157,beam)
    for(const s of sides){
      f.beam(0,crown-.113,s*17.337,eave-.336,z,.236,.198,beam)
      f.beam(0,crown-.253,s*8.51,7.93,z,.192,.151,beam)
      f.beam(s*8.51,7.93,s*17.25,eave-.271,z,.179,.147,beam)
      f.beam(s*8.51,7.93,s*8.51,10.422,z,.191,.144,beam)
      const u=s*5.203
      cord(f,f.p(u,7.93,z),f.p(u,6.55,z),.027)
      f.pipe(u,6.482,z,.375,.164,iron,'steel',low?6:10)
      f.pipe(u,6.373,z,.27,.092,light,'light',low?6:9)
    }
  }
  for(const s of sides){
    const x=s*6.5
    f.box(x,6.791,0,.189,.185,29.21,red)
    f.box(x+.28,6.776,0,.082,.081,29.11,brass,'trim')
    f.box(x,6.146,3.64,3.81,.971,.128,iron)
    const reverse=kit.frame(hallX,21,0,-1)
    const label=s===-1?uv.quay12:uv.quay13
    f.face(x,6.146,3.719,3.731,.923,white,'trade',label)
    reverse.face(-x,6.146,-3.566,3.731,.923,white,'trade',label)
    for(const u of [-.715,.715])f.box(x+u,7.187,3.64,.064,1.343,.055,dark)
  }
  // The upper landing is a physical 3.42 m floor. Steam risers and
  // lockers sit at the glazed rear wall, clear of the corridor.
  const back=kit.frame(hallX,35.52,0,-1)
  back.box(0,7.611,.064,8.071,2.196,.109,beam)
  back.face(0,7.611,.127,8.007,2.068,white,'trade',uv.quay2)
  for(const s of sides)back.face(s*10.69,5.437,.167,3.521,3.712,white,'trade',uv.locker)
}

function staircase(kit,b){
  const {x,z,h,y,w,d,role}=b
  const f=kit.frame(x,z)
  if(role==='stair'){
    f.box(0,h*.5,0,w,h,d,0x766656,'wood')
    f.face(0,h-.049,-d*.5-.012,w,.088,yellow,'trim')
    f.box(0,h+.009,-d*.5+.074,w,.014,.116,brass,'trim')
  }else if(role==='deck'){
    f.box(0,y+h*.5,0,w,h,d,0xbe915f,'wood')
    for(let i=0;i<14;i++)f.box((i+.5)*w/14-w*.5,y-.093,0,.115,.197,d,beam)
  }else if(role==='pillar'){
    f.box(0,h*.5,0,w,h,d,iron)
    f.box(0,.204,0,w+.193,.408,d+.191,brass,'trim')
  }else if(role==='hand'){
    const rail=kit.frame(x,z,-1,0)
    rail.beam(-d*.5,h-.491,d*.5,h+.079,0,.094,.112,brass,'trim')
    rail.beam(-d*.5,h-1.007,d*.5,h-.437,0,.069,.067,beam)
    rail.box(-d*.5,h-1.018,0,.092,1.069,.094,iron)
  }else if(role==='rail'){
    const axis=w>d?kit.frame(x,z):kit.frame(x,z,1,0)
    const length=Math.max(w,d)
    for(const height of [.116,.574,1.048])axis.box(0,catwalk+height,0,length,.082,.121,height>1?brass:iron)
    for(let k=-length*.5;k<=length*.5;k+=1.43)axis.box(k,catwalk+.523,0,.081,1.068,.098,beam)
  }
}

function stack(f,b,low){
  const {x,z,h}=b,n=low?10:16
  f.pipe(x,h*.5,z,1.297,h,0x9e513f,'brick',n)
  for(const y of [1,5,10,h-1.023]){
    f.pipe(x,y,z,1.372,.157,iron,'steel',n)
  }
  f.pipe(x,h-.04,z,1.412,.258,stone,'concrete',n)
  f.pipe(x,h+.113,z,1.191,.064,dark,'trim',n)
}

function press(kit,b,uv,low){
  const {x,z,w,d,h}=b
  const f=kit.frame(x,z)
  f.box(0,.261,0,w,.522,d,iron)
  f.pipe(0,h*.5,0,1.691,h,0xb17947,'steel',low?9:16)
  f.pipe(0,h-.183,0,1.822,.244,brass,'steel',low?9:16)
  f.pipe(0,h+.533,0,.27,1.086,beam,'steel',8)
  f.box(0,3.153,0,3.375,.249,.174,red)
  for(const x of sides){
    f.pipe(x*1.673,1.819,0,.129,2.92,brass,'steel',6)
    const face=kit.frame(b.x,b.z+x*1.726,0,x)
    face.face(0,1.417,.098,1.559,1.549,white,'trade',uv.pressure)
    face.box(0,2.439,.116,1.436,.221,.323,dark)
    face.box(0,2.314,.162,.764,.038,.153,light,'light')
  }
}

export function factory(kit,uv,low){
  const f=kit.frame()
  hall(kit,uv,low)
  for(const b of westWorks){
    const {x,z,w,d}=b
    switch(b.role){
      case 'brick':case 'lintel':brickwork(kit,b,uv,low);break
      case 'stair':case 'deck':case 'hand':case 'rail':case 'pillar':staircase(kit,b);break
      case 'stack':stack(f,b,low);break
      case 'mail':case 'bench':case 'load':{
        freights(kit,b,uv,low)
        if(b.role==='mail'){
          const side=kit.frame(x-w*.5,z,-1,0)
          side.face(0,catwalk+.67,.026,1.071,1.049,white,'trade',uv.notice2)
        }
        break
      }
      case 'press':press(kit,b,uv,low);break
      case 'line':
        f.box(x,.442,z,w,.884,d,0x285158)
        f.box(x,.925,z,w-.138,.082,d-.146,shade,'trim')
        for(const s of sides){
          f.box(x+s*.863,.956,z,.078,.156,d,brass)
          f.box(x,.988,z+s*(d*.5-.52),1.611,.39,.957,iron)
          f.box(x,1.253,z+s*(d*.5-.52),1.446,.128,.817,yellow,'trim')
        }
        break
    }
  }
}
