import { garden,stairs,terrace } from '../../shared/lantern-walk.js'
import { planter,parkBench } from './garden.js'

const iron=0x192929, moss=0x566044, bronze=0xa98248, paper=0xffcc86
const amber=0xec9748, wood=0x9a7151, ash=0xe4d2ae, rail=0x6c4d37
const uv=[0,0,1,0,1,1,0,1]

function wall(kit,b,low) {
  const f=b.w>b.d?kit.frame(b.x,b.z):kit.frame(b.x,b.z,-1,0)
  const span=Math.max(b.w,b.d),n=Math.ceil(span/1.61)
  f.box(0,garden+.124,0,span,.248,.167,iron)
  f.box(0,garden+.943,0,span,.078,.148,rail,'planks')
  f.box(0,garden+1.144,0,span,.127,.184,wood,'planks')
  for(let i=0;i<=n;i++){
    const x=span*(i/n-.5)
    f.box(x,garden+.657,0,.143,1.37,.157,rail,'planks')
    f.box(x,garden+1.286,0,.178,.12,.18,bronze,'trim')
    if(i%3===0){
      f.box(x,garden+1.438,0,.195,.221,.207,paper,'led')
      f.box(x,garden+1.583,0,.24,.071,.241,iron)
      for(const sign of [-1,1])f.box(x+sign*.098,garden+1.435,0,.018,.219,.221,iron)
      f.face(x,garden+1.43,.122,1.19,1.15,amber,'haze',uv)
    }
    if(i<n&&!low){
      const step=span/n
      for(let j=0;j<5;j++){
        const t=x+(j+.5)*step/5
        f.box(t,garden+.582,0,.052,.731,.074,wood,'planks')
      }
    }
  }
}

function stair(kit,x,loc,low) {
  for(const u of [x-.064,x+3.434]){
    const f=kit.frame(u,0,-1,0)
    f.beam(-8.56,.059,-19.2,garden+.059,0,.331,.178,rail,'planks')
    f.beam(-8.56,1.083,-19.2,garden+1.083,0,.127,.149,wood,'planks')
    for(const h of [.32,.569,.789])f.beam(-8.56,h,-19.2,garden+h,0,.028,.06,bronze,'trim')
    for(let i=0;i<=28;i+=4){
      const z=-8.56-i*.38,a=garden*i/28
      f.box(z,a*.5+.67,0,.133,a+1.297,.151,iron)
      f.box(z,a+1.146,0,.144,.147,.155,bronze)
      if(i%8===0||i===28){
        f.box(z,a+1.337,0,.166,.279,.178,paper,'led')
        f.box(z,a+1.51,0,.215,.066,.213,iron)
        if(!low)f.face(z,a+1.344,.092,1.38,1.37,amber,'haze',uv)
      }
    }
  }
  const f=kit.frame(x+1.685,-8.81)
  for(const u of [-1.762,1.762]){
    f.box(u,1.75,0,.119,3.5,.133,iron)
    f.box(u,3.281,0,.173,.088,.187,bronze)
  }
  f.box(0,2.962,0,3.96,.774,.136,iron)
  f.box(0,3.383,0,4.32,.16,.481,wood,'planks')
  f.face(0,2.956,.071,3.73,.659,0xfff6ec,'silk',loc.block2)
  f.face(0,2.57,.074,3.89,.037,paper,'led')
}

export function gardens(kit,loc,low) {
  const f=kit.frame()
  let i=0
  for(const b of terrace) {
    const {x,y,z,w,d,h}=b
    if(b.role==='stair'){
      f.box(x,h*.5,z,w,h,d,0xb3a8a0,'mortar')
      f.box(x,h-.054,z,w,.093,d+.012,wood,'planks')
      f.box(x,h-.032,z+d*.48,w,.074,.058,bronze)
      if(++i%4===0)for(const s of [-1,1])f.face(x+s*1.2,h-.114,z+d/2+.01,.72,.036,paper,'led')
    }else if(b.role==='deck'){
      f.box(x,y+h*.41,z,w,h*.738,d,iron)
      for(let j=0;j<20;j++)f.box(x,garden-.061,z+(j-9.5)*d/20,w,.122,d/20-.009,ash,'mortar')
      for(const u of [59.48,68.06,77.17])f.box(u,y-.18,z,.437,.44,d,wood,'planks')
      for(const v of [-32.66,-26.27,-19.74]){
        f.box(x,y-.068,v,w,.233,.5,wood,'planks')
        for(const u of [62.81,72.96]){
          f.box(u,y-.245,v,3.66,.165,.362,iron)
          f.box(u,y-.336,v,3.39,.061,.311,paper,'led')
          f.face(u,y-.329,v+.167,5.4,2.31,amber,'haze',uv)
        }
      }
      f.face(x,garden-.229,z+d/2+.016,w-.31,.331,moss)
      const side=kit.frame(x-w/2,z,-1,0)
      side.face(0,garden-.36,.013,d-.23,.641,0xffffff,'silk',loc.mural)
    }else if(b.role==='fence')wall(kit,b,low)
    else if(b.role==='timber'){
      f.box(x,h/2,z,w,h,d,wood,'planks')
      for(const v of [.22,3.84])f.box(x,v,z,w+.09,.245,d+.09,bronze)
      for(const s of [-1,1])f.beam(x,3.41,x+.946*s,4.48,z,.249,.327,rail,'planks')
    }else if(b.role==='grove')planter(kit,b,low)
    else if(b.role==='bench')parkBench(kit,b)
  }
  for(const x of stairs)stair(kit,x,loc,low)
}
