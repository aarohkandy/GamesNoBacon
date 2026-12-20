import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { district } from '../client/arena-mesh.js'
import { finishTimber } from '../client/cape-wood.js'
import { scanMaps } from '../client/materials.js'
import { shelterLight } from '../client/shelter-light.js'

const near = (value, target) => assert.ok(Math.abs(value-target) < .0001, value+' vs '+target)

for (const low of [true, false]) test('Solis painted timber retains one lit batch on '+(low?'low':'full'), () => {
  const { frame, build } = district(low, {})
  const f = frame(-12, 23, 1, 0)
  const teal = 0x286b70
  f.face(0, 1.14, .078, 1.29, 2.28, teal, 'timber')
  f.face(0, 1, .114, 1.23, .095, teal, 'timber')
  for (const offset of [-.26, .26]) {
    f.solid(offset, 4.59, .075, 1.04*.482, 1.46, .105, teal, 'timber')
  }
  const group = build(null)
  const mesh = group.getObjectByName('Solis / timber')
  const { geometry, material } = mesh
  const original = geometry.clone()
  assert.equal(material.map, null)
  if (!low) material.bumpMap = new THREE.Texture()
  finishTimber(mesh, low)
  assert.equal(group.children.length, 1)
  assert.equal(mesh.material, material)
  assert.equal(mesh.geometry, geometry)
  assert.equal(geometry.groups.length, 0)
  assert.deepEqual(geometry.index.array, original.index.array)
  for (const name of ['position', 'normal', 'color', 'uv']) {
    assert.deepEqual(geometry.attributes[name].array, original.attributes[name].array)
  }
  const scan = scanMaps('timber')
  assert.equal(material.map, scan.map)
  assert.equal(material.normalMap, low ? null : scan.normalMap)
  assert.equal(material.roughnessMap, low ? null : scan.roughnessMap)
  assert.equal(material.bumpMap, null)
  assert.equal(material.vertexColors, true)

  const { timberUv: uv, timberFace: face } = geometry.attributes
  assert.ok(uv.array.every(Number.isFinite))
  assert.ok(face.array.every(Number.isFinite))
  // Door boards run vertically, the crossbar runs horizontally.
  near(uv.getX(1), uv.getX(0))
  assert.ok(uv.getX(3) > uv.getX(0))
  near(uv.getX(7), uv.getX(4))
  assert.ok(uv.getX(5) > uv.getX(4))
  // Both shutters have twelve boards. The side returns receive no slits.
  for (const i of [8, 32]) {
    near(face.getW(i), -1.46)
    near(face.getW(i+8), 1.46)
    near((uv.getY(i+3)-uv.getY(i))*13, 12)
    near((uv.getY(i)*13)%1, .5)
  }
  assert.notEqual(uv.getX(8), uv.getX(32))

  const light = shelterLight([])
  light.install(group)
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} }
  material.onBeforeCompile(shader)
  assert.equal(shader.uniforms.shelterMap.value, light.map)
  assert.match(shader.vertexShader, /vMapUv = timberUv/)
  assert.match(shader.fragmentShader, /#include <color_fragment>/)
  assert.match(shader.fragmentShader, /shelterAt\(vShelterPoint\)/)
  assert.equal(shader.fragmentShader.match(/texture2D\(map,/g).length, 1)
})
