import test from 'node:test'
import assert from 'node:assert/strict'
import { bakeLightField } from '../client/light-bake.js'
import { surroundingLights } from '../client/outer-light.js'
import { lightField } from '../client/light-field.js'

for(const id of ['quad','ridge']){
  test(id+' annexes preserve the source voxel spacing through the shared world and wrist sampler',()=>{
    const bake=bakeLightField(id)
    const base=lightField(bake),outer=lightField(surroundingLights(id,bake))
    const {width,height,depth,data}=outer.texture.image
    assert.ok(width>height&&height===bake.size&&depth===bake.layers)
    assert.ok(data.length<1536*1024)
    for(const z of [-29,9,26]){
      for(const x of [-34,-3,21,33]){
        const p={x,y:2.57,z}
        for(let k=0;k<4;k++)assert.ok(Math.abs(base.sample(p,k)-outer.sample(p,k))<1e-5)
      }
    }
    const pixel=([x,y,z],c)=>outer.sample({x,y,z},c)
    if(id==='ridge'){
      const open=[60.4,1.27,16.3],under=[68,1.61,-29]
      assert.ok(pixel(open,0)-pixel(under,0)>.28)
      for(const site of [[-40.7,.84,6.1],[66.74,1.23,24.86],[27.37,3.78,-5.89],[-78.49,1.45,13.7]]){
        assert.ok(pixel(site,1)>.31)
        assert.ok(pixel(site,1)>pixel(site,3)*2.4)
      }
    }else{
      const glass=[92,1.4,-27],shelter=[100,1.4,-8]
      assert.ok(pixel(glass,0)>.86&&pixel(shelter,0)<.51)
      assert.ok(pixel(glass,1)>.44&&pixel(glass,1)>2*pixel(glass,3))
    }
    for(const i of [0,Math.floor(width/2),width-1]){
      const x=((i+.5)/width-outer.offset)/outer.scale.x
      const z=(.5/height-.5)/outer.scale.y
      for(let c=0;c<4;c++)assert.ok(Math.abs(pixel([x,.5,z],c)*255-data[i*4+c])<.001)
    }
  })
}
