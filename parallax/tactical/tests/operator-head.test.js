import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createAvatar } from '../client/models.js'
import { RUBBER } from '../client/operator-mesh.js'

test('unmasked crew share one closed facial surface and retain one indexed kit draw', () => {
  for (const team of ['a', 'b']) {
    const actor = createAvatar(team, 2)
    try {
      const body = actor.group.getObjectByName('Athlete')
      const { geometry, skeleton } = body
      const { position, normal, color, skinIndex, uv } = geometry.attributes
      const head = skeleton.bones.findIndex(b => b.name === 'Helmet')
      assert.ok(geometry.index.count / 3 <= 10000)
      assert.equal(geometry.groups.length, 0)
      assert.ok(!Array.isArray(body.material))

      // The warm skin on the helmet joint uses the smooth, non-emissive tile.
      const skin = new Set()
      for (let i = 0; i < position.count; i++) {
        if (skinIndex.getX(i) !== head || color.getX(i) <= color.getY(i)) continue
        if (Math.floor(uv.getX(i) * 2) + 2 * Math.floor(uv.getY(i) * 4) === RUBBER) skin.add(i)
      }
      assert.ok(skin.size)
      const edges = new Map()
      const point = new THREE.Vector3()
      for (let i = 0; i < geometry.index.count; i += 3) {
        const tri = Array.from(geometry.index.array.subarray(i, i + 3))
        if (!skin.has(tri[0])) continue
        for (const [j, a] of tri.entries()) {
          const b = tri[(j + 1) % 3]
          assert.ok(skin.has(a))
          assert.ok(Math.abs(point.fromBufferAttribute(normal, a).lengthSq() - 1) < .001)
          const edge = Math.min(a, b) * position.count + Math.max(a, b)
          edges.set(edge, (edges.get(edge) ?? 0) + 1)
        }
      }
      assert.ok([...edges.values()].every(count => count === 2), 'open seams in facial surface')
      // A closed, connected triangular shell has Euler characteristic two.
      assert.equal(skin.size - edges.size / 3, 2)
      const front = [...skin].filter(i => Math.abs(position.getX(i)) < .0001 && position.getZ(i) < -.1)
      const nose = front.filter(i => position.getY(i) < .001 && position.getY(i) > -.019)
      const lips = front.filter(i => position.getY(i) < -.034 && position.getY(i) > -.05)
      const depth = ids => Math.max(...ids.map(i => -position.getZ(i)))
      assert.ok(depth(nose) - depth(lips) > .011 && depth(nose) - depth(lips) < .028)
      assert.ok(lips.length >= 4)
      assert.ok(Math.min(...lips.map(i => color.getY(i))) < .5 * Math.max(...lips.map(i => color.getY(i))))
    } finally {
      actor.dispose()
    }
  }
})

test('the wraparound shield has a recessed seal and a moving reflection on the original kit material', t=>{
  const actor=createAvatar('b',1)
  t.after(actor.dispose)
  const { material }=actor.group.getObjectByName('Athlete')
  const { width,data }=material.roughnessMap.image
  const sample=(x,y)=>Array.from(data.slice(4*(x+width*(256+y)),4*(x+width*(256+y))+3))
  const centre=sample(128,64), gasket=sample(128,9)
  assert.ok(gasket[1]-centre[1]>90,'seal should be rougher than the glass')
  assert.ok(centre[2]-gasket[2]>72,'the gasket reflected as brightly as the lens')
  const edge=Array.from({length:16},(_,i)=>sample(88,8+i)[0])
  assert.ok(Math.max(...edge)-Math.min(...edge)>55,'missing recessed lip')
  const shader={...THREE.ShaderLib.standard,uniforms:{}}
  material.onBeforeCompile(shader)
  assert.match(shader.fragmentShader,/reflect\(-normalize\(vViewPosition\), normal\) \* mat3\(viewMatrix\)/)
})

test('tied hair and the main crown share a strand response independent from the equipment finish',t=>{
  const actor=createAvatar('a',2)
  t.after(actor.dispose)
  const { material,geometry }=actor.group.getObjectByName('Athlete')
  const { position,seam }=geometry.attributes
  let bun=0, crown=0
  for(let i=0;i<position.count;i++){
    const textile=Math.floor(seam.getX(i)*2)+2*Math.floor(seam.getY(i)*4)
    if(textile!==5)continue
    if(position.getZ(i)>.16)bun++
    if(position.getZ(i)<0)crown++
  }
  assert.ok(crown>55 && bun>10,'shared strand UV on crown and knot')
  const shader={...THREE.ShaderLib.standard,uniforms:{}}
  material.onBeforeCompile(shader)
  assert.match(shader.fragmentShader,/strandAxis/)
})

test('the tinted shield has a physical return to its frame at every edge, including the temples', t=>{
  const actor=createAvatar('a',2)
  t.after(actor.dispose)
  const body=actor.group.getObjectByName('Athlete')
  const {position,uv,skinIndex}=body.geometry.attributes
  const helmet=body.skeleton.bones.findIndex(b=>b.name==='Helmet')
  const glass=[], frame=new Set()
  for(let i=0;i<position.count;i++){
    if(skinIndex.getX(i)!==helmet)continue
    const layer=Math.floor(2*uv.getX(i))+2*Math.floor(4*uv.getY(i))
    const key=position.getX(i)+','+position.getY(i)+','+position.getZ(i)
    if(layer!==4)frame.add(key)
    else if([0,20].includes(glass.length%21) || Math.abs(uv.getY(i)-.625)>.1)glass.push(key)
    else glass.push(null)
  }
  const edge=glass.filter(Boolean)
  assert.ok(edge.length>=50)
  assert.ok(edge.every(key=>frame.has(key)),'open edge along the visor')
})

test('helmet fit hardware and reflective strips wrap onto the rear shell in one draw',t=>{
  const actor=createAvatar('a',1)
  t.after(actor.dispose)
  actor.update({id:1,wrist:true,alive:true},1/60)
  const {geometry,skeleton}=actor.group.getObjectByName('Athlete')
  const {position,detail,skinIndex}=geometry.attributes
  const helmet=skeleton.bones.findIndex(b=>b.name==='Helmet')
  let left=0, right=0, lock=0
  for(let i=0;i<position.count;i++){
    if(skinIndex.getX(i)!==helmet || position.getZ(i)<.11)continue
    const panel=Math.floor(detail.getX(i)*4)+4*Math.floor(detail.getY(i)*4)
    if(panel===10){
      if(position.getX(i)<-.03)left++
      if(position.getX(i)>.03)right++
    }
    if(panel===6 && position.getZ(i)>.149)lock++
  }
  assert.ok(left>6 && right>6,'rear reflective tape')
  assert.ok(lock>8,'moulded retention housing')
  assert.equal(geometry.groups.length,0)
  assert.ok(geometry.index.count/3<10000)
})
