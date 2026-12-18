import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { lightField, lightMaterials } from '../client/light-field.js'
import { createViewModel } from '../client/models.js'

function gradient() {
  const data = new Uint8Array(32)
  for (let i = 0; i < 8; i++) {
    const x = (i & 1) * 255, z = ((i >> 1) & 1) * 255, y = (i >> 2) * 255
    data.set([x, y, z, 255 - x], i * 4)
  }
  return lightField({ data, size: 2, span: 2, layers: 2, height: 2 })
}

test('wrist and contact sampling match voxel centres, hardware interpolation and clamped edges', () => {
  const { texture, sample } = gradient()
  assert.ok(texture.isData3DTexture)
  assert.equal(texture.minFilter, THREE.LinearFilter)
  assert.equal(texture.magFilter, THREE.LinearFilter)
  for (const [x, y, z, expected] of [
    [-.5, .5, -.5, [0, 0, 0, 1]],
    [.5, 1.5, .5, [1, 1, 1, 0]],
    [.25, .75, -.25, [.75, .25, .25, .25]],
    [0,1,0,[.5,.5,.5,.5]],
    [3,-1,-3,[1,0,0,0]]
  ]) assert.deepEqual([0,1,2,3].map(channel => sample({x,y,z},channel)), expected)
})

test('the independent glove lens uses skinned positions and a moving eye transform', () => {
  const field = gradient()
  const lights = lightMaterials(field)
  const eye = new THREE.PerspectiveCamera(72, 16 / 9, .055, 1100)
  const hands = new THREE.PerspectiveCamera(68, 16 / 9, .01, 5)
  const rig = createViewModel(hands)
  const wrist = new THREE.Vector3()
  const lightAt = point => field.sample(wrist.copy(point).applyMatrix4(eye.matrixWorld))
  const emitter = name => rig.group.getObjectByName(name).children[0].children[0].children
    .find(mesh => mesh.isSkinnedMesh && mesh.material.isMeshBasicMaterial).material.color.r
  const instrument = () => rig.group.getObjectByName('chargeMeter/light').material.color.r
  lights.shade(rig.group, eye)
  const surface = rig.group.getObjectByName('Locking cuff/shell')
  const shader = { ...THREE.ShaderLib.standard, uniforms:{} }
  surface.material.onBeforeCompile(shader)
  assert.equal(shader.uniforms.eyeToWorld.value, eye.matrixWorld)
  assert.match(shader.vertexShader, /eyeToWorld \* mvPosition/)
  assert.match(shader.fragmentShader, /sampler3D shelterMap/)
  assert.ok(shader.fragmentShader.includes('getPointLightInfo'))
  rig.update({ gun:'pulse', lightAt }, 0)
  assert.ok(emitter('gripGlove') > emitter('supportGlove'))
  const first = instrument()
  // The eye stays on the threshold. Turning around swaps the lit hand.
  eye.rotation.y = Math.PI
  eye.updateMatrixWorld(true)
  rig.update({ gun:'pulse', lightAt }, 0)
  assert.ok(emitter('gripGlove') < emitter('supportGlove'))
  assert.ok(instrument() < first)
  rig.dispose()
})
