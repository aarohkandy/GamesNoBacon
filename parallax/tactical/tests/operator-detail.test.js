import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createAvatar } from '../client/models.js'

test('pack, cuffs, gloves, shoulder and harness carry independent finish masks without another draw', t => {
  const masks = new Set(), atlas = new Set()
  for(const team of ['a','b']) for(const wrist of [false,true]) for(const id of [0,1,2]) {
    const p = createAvatar(team,id)
    t.after(p.dispose)
    p.update({id,alive:true,wrist,gun:'vector'},1/60)
    const body = p.group.getObjectByName('Athlete')
    const { detail, position, skinIndex } = body.geometry.attributes
    assert.equal(detail?.count,position.count)
    const surfaces = new Set()
    for(let i=0;i<detail.count;i++) {
      const x = detail.getX(i), y = detail.getY(i)
      assert.ok(x>0 && x<1 && y>0 && y<1)
      const tile = Math.floor(x*4)+4*Math.floor(y*4)
      masks.add(tile)
      if (tile) surfaces.add(body.skeleton.bones[skinIndex.getX(i)].name.split('.')[0])
    }
    for(const name of ['Power pack','Spine','Forearm','Glove','Sleeve','Pelvis']) assert.ok(surfaces.has(name),name)
    atlas.add(body.material.map)
    assert.equal(body.geometry.groups.length,0)
    assert.ok(body.geometry.index.count<30000)
  }
  assert.equal(atlas.size,1)
  assert.ok(masks.size>=12)
  const {data,width,height} = [...atlas][0].image
  assert.ok(width<=512 && height<=512)
  for (const tile of masks) {
    const x=tile%4*128,y=Math.floor(tile/4)*128
    const values = new Set()
    for(let j=0;j<128;j++) for(let i=0;i<128;i++) values.add(data[4*((y+j)*width+x+i)+3])
    assert.ok(tile ? values.size>20 : values.size===1)
  }
})

test('operator relief and coating still share the renderer’s single material program', t => {
  const rig = createAvatar('a',0)
  t.after(rig.dispose)
  const shader = {...T.ShaderLib.standard,uniforms:{}}
  rig.group.getObjectByName('Athlete').material.onBeforeCompile(shader)
  assert.match(shader.vertexShader,/attribute vec2 detail/)
  assert.ok(shader.fragmentShader.includes('texture2D(map, vDetail).a'))
  assert.equal(shader.fragmentShader.match(/float grainHeight/g).length,1)
})
