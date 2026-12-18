import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { district } from '../client/arena-mesh.js'
import { layStreets } from '../client/arena-paving.js'
import { scanMaps, SCAN_METRES } from '../client/materials.js'
import { shelterLight } from '../client/shelter-light.js'
import { finishPaving } from '../client/cape-paving.js'

for (const low of [true,false]) test('Solis limestone keeps route paint and ground contact, '+(low?'low':'high'),()=>{
  const paving = new THREE.CanvasTexture({width:low?512:1024})
  paving.colorSpace = THREE.SRGBColorSpace
  const contact = new THREE.Texture()
  contact.channel = 1
  const {frame,build} = district(low,{paving},()=>contact)
  layStreets(frame,{})
  const group = build(null)
  const floor = group.getObjectByName('Solis / paving')
  const {geometry,material} = floor
  const copy = geometry.clone()
  const count = group.children.length
  const scan = scanMaps('concrete')
  if (!low) material.bumpMap = paving
  finishPaving(floor,low)
  assert.equal(group.children.length,count)
  assert.equal(floor.material,material)
  assert.equal(material.map,paving)
  assert.equal(material.aoMap,contact)
  assert.equal(contact.channel,1)
  assert.equal(material.bumpMap,null)
  assert.equal(material.normalMap,scan.normalMap)
  assert.equal(material.roughnessMap,scan.roughnessMap)
  assert.equal(material.metalness,0)
  assert.ok(material.roughness>.75 && material.roughness<=1)
  for (const name of ['position','color','uv','uv1']) {
    assert.deepEqual(geometry.attributes[name].array,copy.attributes[name].array)
  }
  const {position,uv} = geometry.attributes
  let arrows=0
  for (let i=0;i<position.count;i++) {
    if (position.getY(i)<.01) continue
    assert.equal(uv.getX(i),position.getX(i)/4)
    assert.equal(uv.getY(i),-position.getZ(i)/4)
    arrows++
  }
  assert.ok(arrows>0)
  const light=shelterLight([])
  light.install(floor)
  const shader={...THREE.ShaderLib.standard,uniforms:{}}
  material.onBeforeCompile(shader)
  assert.equal(shader.uniforms.capeStone.value,scan.map)
  assert.equal(shader.uniforms.capeFrequency.value,4/SCAN_METRES.concrete)
  assert.equal(shader.uniforms.shelterMap.value,light.map)
  assert.match(shader.fragmentShader,/texture2D\( map, capeCourseUV \)/)
  assert.match(shader.fragmentShader,/texture2D\( normalMap, capeStoneUV \)/)
  assert.match(shader.fragmentShader,/texture2D\( roughnessMap, capeStoneUV \)/)
  assert.match(shader.fragmentShader,/#include <color_fragment>/)
  assert.match(shader.fragmentShader,/#include <aomap_fragment>/)
  assert.match(shader.fragmentShader,/shelterAt\(vShelterPoint\)/)
})
