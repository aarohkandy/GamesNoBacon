import { describe, expect, it } from 'vitest'
import { aimField, horizontalEdge, verticalEdge } from '../tactical/client/aim-field'
import { ShoulderAim } from '../tactical/client/shoulder-aim'

describe('mirror brackets and continuous turn',()=>{
  for (const left of [true,false]) for (const [x,y,w,h] of [[.5,.43,.24,.15],[.5,.19,.77,.21],[.57,.5,.16,.11]]) {
    it('shares the same reach for '+(left?'left':'right')+' at width '+w,()=>{
      const f=aimField(x,y,w,h,left)
      for(const axis of ['left','right','up','down'] as const) {
        const horizontal=axis==='left'||axis==='right'
        const direction=axis==='left'||axis==='up'?-1:1
        for(const outside of [false,true]){
          const offset=((horizontal?horizontalEdge:verticalEdge)+(outside?.08:-.08))*f[axis]*direction
          const hand={x:f.cx+(horizontal?offset:0),y:f.cy+(horizontal?0:offset),pinch:false}
          const aim=new ShoulderAim()
          aim.observe({x:f.cx,y:f.cy,pinch:false},x,y,w,h,-200,false,false,left)
          let delta=0
          for(let i=0;i<45;i++){
            aim.observe(hand,x,y,w,h,i*25,false,false,left)
            const turn=aim.step(.025)
            delta=horizontal?turn.yaw:turn.pitch
          }
          if(outside)expect(-delta*direction).toBeGreaterThan(0)
          else expect(delta).toBe(0)
        }
      }
    })
  }
})
