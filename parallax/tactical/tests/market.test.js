import test from 'node:test'
import assert from 'node:assert/strict'
import { bakeLightField } from '../client/light-bake.js'
import { lightField } from '../client/light-field.js'
import { boxes } from '../shared/quad.js'
import { kiosk } from '../client/quad/market.js'
import { streetscape } from '../client/metro-kit.js'

test('Pendant lighting reaches the machines in all nine stalls without lighting the walk',()=>{
  const field=lightField(bakeLightField('quad'))
  const sources=[]
  for(const b of boxes.filter(b=>b.kind==='stall')){
    const side=b.d>b.w, nx=side?-Math.sign(b.x):0, nz=side?0:1
    const f=streetscape(false).frame(b.x,b.z,nx,nz)
    kiosk(f,Math.max(b.w,b.d),Math.min(b.d,b.w),b.h,b.tone,sources)
    const warm=field.sample({x:b.x,y:1.5,z:b.z},1)
    assert.ok(warm>.4)
    assert.ok(field.sample({x:b.x+3*nx,y:1.5,z:b.z+3*nz},1)<warm*.5)
  }
  assert.equal(sources.length,18)
  assert.ok(sources.flat().every(Number.isFinite))
})
