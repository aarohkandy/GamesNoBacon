import { westWorks } from '../../shared/bay-west.js'
import { seaLions } from './colony.js'
import { tradeSheet } from './trade.js'
import { tideLock,machinery } from './machinery.js'
import { post,moorings } from './docks.js'
import { factory } from './factory.js'

const white=0xfffffa,iron=0x324a44,brass=0xd39a44,cream=0xebd397
const sides=[-1,1]
const workshop={shed:6,workshop:7,ice:8,auction:9}

function tradehouse(kit,b,uv,low){
  const {x,z,w,d,h,role}=b
  const f=kit.frame(x,z)
  const key=workshop[role],stone=key===8,brick=key===9
  f.box(0,h*.5,0,w,h,d,stone?0xb3bfc1:brick?0xd29d8a:0xb99064,stone?'concrete':brick?'brick':'wood')
  f.box(0,.261,0,w+.168,.522,d+.161,iron)
  f.box(0,h-.21,0,w+.24,.331,d+.24,iron)
  f.box(0,h,0,w+.43,.117,d+.42,brass,'trim')
  const main=w>d?w:d
  const gable=w>d?kit.frame(x,z,1,0):kit.frame(x,z)
  const short=Math.min(w,d)
  for(const s of sides){
    const a=short*.5+.271,b=main*.5+.241
    const p=(u,y,v)=>gable.p(u*s,y,v*s)
    gable.quad('wood',0x946d4b,p(-a,h,b),p(a,h,b),p(0,h+1.792,b),p(0,h+1.792,b))
    gable.quad('steel',0x4a504f,p(0,h+1.849,b),p(a,h,b),p(a,h,-b),p(0,h+1.849,-b))
    gable.beam(-a,h,0,h+1.811,b*s,.179,.223,cream,'trim')
    gable.beam(0,h+1.811,a,h,b*s,.179,.223,cream,'trim')
  }
  for(const [a,c] of [[-1,0],[1,0],[0,-1],[0,1]]){
    const side=kit.frame(x+a*w*.5,z+c*d*.5,a,c)
    const span=a?d:w
    const count=Math.max(1,Math.floor(span/3.63))
    const pitch=span/count
    for(let j=0;j<count;j++){
      const u=(j+.5-count*.5)*pitch
      const door=j===Math.floor(count/2)
      side.face(u,door?1.755:2.163,.03,pitch*.811,door?3.51:2.396,white,'trade',door?uv.slat:uv.work3)
      side.box(u,3.517,.091,pitch*.848,.131,.236,cream,'trim')
      if(!low)side.box(u-pitch*.5,h*.5,.041,.153,h-.15,.138,iron)
    }
    if(c===1||a===-1||c===-1||span>8){
      const sign=Math.min(span-.271,6.351)
      side.box(0,h-.639,.137,sign,sign*.25,.184,iron)
      side.face(0,h-.638,.233,sign-.083,sign*.25-.078,white,'trade',uv['quay'+key])
      side.box(0,h-.511-sign*.125,.461,sign+.193,.137,.931,0x91351e)
      side.box(0,h-.606-sign*.125,.716,sign*.47,.058,.122,0xffd18a,'light')
    }
  }
}

export function westWharf(kit,scene,materials,uv,low){
  materials.trade=tradeSheet(uv,low)
  factory(kit,uv,low)
  tideLock(kit,uv,low)
  moorings(kit.frame(),low)
  for(const b of westWorks){
    if(b.role==='lookout')post(kit,b,uv)
    if(b.role in workshop)tradehouse(kit,b,uv,low)
  }
  const line=machinery(scene,materials,uv,low)
  const colony=seaLions(scene,low)
  return (time,camera)=>{
    line(time,camera)
    colony(time,camera)
  }
}
