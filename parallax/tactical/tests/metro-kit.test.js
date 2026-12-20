import test from 'node:test'
import assert from 'node:assert/strict'
import { MeshBasicMaterial } from 'three'
import { streetscape } from '../client/metro-kit.js'

test('Triangle panels share the four-corner layout and skip zero-area indices',()=>{
  const kit=streetscape(false)
  const f=kit.frame()
  const a=f.p(-1,0,0),b=f.p(1,0,0),c=f.p(0,1,0),d=f.p(-1,1,0)
  f.quad('trim',0xffeebb,a,b,c,c)
  f.quad('trim',0xeebbff,a,b,c,[...c])
  f.quad('trim',0xeeffbb,a,b,c,d)
  const mat=new MeshBasicMaterial({vertexColors:true})
  const group=kit.finish('tapers',{trim:mat})
  const mesh=group.children[0]
  const g=mesh.geometry
  for(const attr of Object.values(g.attributes))assert.equal(attr.count,12)
  assert.deepEqual([...g.index.array],[0,1,2,4,5,6,8,9,10,8,10,11])
  g.dispose()
  mat.dispose()
})
