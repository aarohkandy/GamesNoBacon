import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { lamps } from '../shared/storm.js'
import { buildLamps } from '../client/lamps.js'

function build(quality) {
  const scene = new THREE.Scene()
  const update = buildLamps(scene,quality)
  const group = scene.getObjectByName('Blackwater / transit infrastructure')
  const camera = new THREE.PerspectiveCamera()
  const lights = group.children.filter(obj => obj.isPointLight)
  const effects = group.children.find(obj => obj.geometry?.isInstancedBufferGeometry)
  const arcs = group.children.find(obj => obj.isLineSegments)
  return { group, update, camera, lights, effects, arcs }
}

test('Blackwater street furniture stays batched and uses the shared lamp anchors', () => {
  const costs = []
  for (const quality of ['low','high']) {
    const { group,effects } = build(quality)
    const meshes = group.children.filter(obj => obj.isMesh)
    // iron, two sodium batches and the glass, split so the avenue can black out
    assert.ok(meshes.length <= 5)
    const geometry = effects.geometry
    const anchors = geometry.getAttribute('anchor')
    const config = geometry.getAttribute('config')
    assert.equal(geometry.instanceCount,anchors.count)
    assert.equal(config.count,anchors.count)
    for (const post of lamps) {
      let found = false
      // Avenue standards draw as their own batch so the fusebox can kill them.
      for (const mesh of group.children.filter(o => o.geometry?.isInstancedBufferGeometry)) {
      const anchors = mesh.geometry.getAttribute('anchor'), config = mesh.geometry.getAttribute('config')
      for (let i=0;i<anchors.count;i++) {
        if (config.getX(i) !== 0) continue
        const dx = Math.abs(anchors.getX(i)-post.x)
        if (dx<1.8 && Math.abs(anchors.getZ(i)-post.z)<.6 && anchors.getY(i)>3.9) found = true
      }
      }
      assert.ok(found,'Missing elevated fixture at '+post.x+','+post.z)
    }
    assert.equal(effects.material.depthWrite,false)
    assert.equal(effects.material.side,THREE.FrontSide)
    let triangles = 0
    for (const mesh of meshes) {
      for (const attr of Object.values(mesh.geometry.attributes)) {
        assert.ok(attr.array.every(Number.isFinite))
      }
      triangles += mesh.geometry.index.count/3 * (mesh.geometry.instanceCount || 1)
    }
    costs.push(triangles)
  }
  assert.ok(costs[0]<costs[1])
  assert.ok(costs[1]<50000)
})

test('nearby lights follow the viewpoint and the broken line sparks intermittently', () => {
  const { update,camera,lights,effects,arcs } = build('medium')
  assert.equal(lights.length,2)
  camera.position.set(0,1.55,29)
  update(3.025,camera)
  assert.equal(effects.material.uniforms.seconds.value,3.025)
  assert.ok(lights.every(light => light.position.z>20 && light.intensity>0))
  assert.ok(arcs.visible)
  const first = arcs.geometry.getAttribute('position').array.slice()
  update(3.056,camera)
  assert.ok(arcs.geometry.drawRange.count>0)
  const current = arcs.geometry.getAttribute('position').array
  assert.ok(current.every(Number.isFinite))
  assert.notDeepEqual(first,current)
  camera.position.set(0,1.55,-29)
  update(5,camera)
  assert.ok(lights.every(light => light.position.z< -23 && light.intensity>0))
  assert.equal(arcs.visible,false)
})
