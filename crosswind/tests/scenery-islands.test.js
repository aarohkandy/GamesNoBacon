import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { buildIslands, capeIslandFootprints } from '../client/scenery-islands.js'
import { moorings } from '../client/scenery-moorings.js'

const seaLevel = -6.4

function islandScene(quality) {
  let seed = 714
  const scene = new THREE.Scene()
  const random = () => (seed = Math.imul(seed,1664525) + 1013904223 >>> 0) / 4294967296
  buildIslands(scene,seaLevel,random,quality)
  return scene
}

test('Cape islands retain two draw batches, stable shorelines and tiered geometry', t => {
  assert.equal(capeIslandFootprints.length, 16)
  assert.deepEqual(capeIslandFootprints[0],[-90,-60,25,16,.28])
  const totals = []
  for (const quality of ['low','medium','high']) {
    const scene = islandScene(quality)
    assert.equal(scene.children.length,2)
    let count = 0
    for (const mesh of scene.children) {
      const geometry = mesh.geometry
      const { position, color, normal } = geometry.attributes
      assert.equal(position.count,normal.count)
      assert.equal(position.count,color.count)
      assert.ok(position.array.every(Number.isFinite))
      assert.ok(geometry.index.array.every(i => i < position.count))
      count += geometry.index.count / 3
    }
    const hills = scene.getObjectByName('Sierra del Aire')
    const { position } = hills.geometry.attributes
    for (const [x,z,a,b,angle] of capeIslandFootprints) {
      assert.ok(a > 0 && b > 0 && Number.isFinite(angle))
      const center = new THREE.Vector3(x,100,z)
      const [crest] = new THREE.Raycaster(center,new THREE.Vector3(0,-1,0)).intersectObject(hills)
      assert.ok(crest?.point.y > seaLevel, 'missing island at ' + [x,z])
    }
    assert.ok(position.count < 16000)
    assert.equal(hills.material.bumpMap,quality === 'low' ? null : hills.material.map)
    // Allow the hulls to ride down through the full two-wave trough.
    for (const { x, z, yaw, length } of moorings) {
      for (const t of [-.55,0,.55]) {
        const origin = new THREE.Vector3(x+t*length*Math.sin(yaw),100,z+t*length*Math.cos(yaw))
        const [rock] = new THREE.Raycaster(origin,new THREE.Vector3(0,-1,0)).intersectObject(hills)
        assert.ok(!rock || rock.point.y < seaLevel-.2, quality + ' rock at mooring ' + [x,z,t])
      }
    }
    totals.push(count)
    verifyTerraces(scene,quality)
  }
  t.diagnostic('Triangle counts for low, medium, high ' + totals.join(', '))
  assert.ok(totals[0] < totals[1] && totals[1] < totals[2])
  assert.ok(totals[0] < 21000 && totals[2] < 42000)
})

// Read the four upper corners of each sandstone cap from the batched mesh.
function verifyTerraces(scene,quality) {
  const [hills,village] = scene.children
  const { position, normal, color } = village.geometry.attributes
  const cap = new THREE.Color(0xe5d3ac)
  let terraces = 0
  for (let i = 0; i < position.count; i++) {
    if (normal.getY(i) < .99 || Math.abs(color.getX(i) - cap.r) > .0001 ||
        Math.abs(color.getY(i) - cap.g) > .0001) continue
    const center = new THREE.Vector3()
    for (let n = 0; n < 4; n++) {
      assert.equal(position.getY(i+n),position.getY(i))
      center.add(new THREE.Vector3().fromBufferAttribute(position,i+n))
    }
    center.multiplyScalar(.25)
    const ray = new THREE.Raycaster(center.clone().setY(100),new THREE.Vector3(0,-1,0))
    const [ground] = ray.intersectObject(hills)
    const support = center.y - ground?.point.y
    assert.ok(support >= 0 && support <= 1.94, quality + ' terrace at ' + center.toArray() + ' clearance ' + support)
    // A supported midpoint can hide several metres of open air at the ends.
    for (let n = 0; n < 4; n++) {
      const corner = new THREE.Vector3().fromBufferAttribute(position,i+n)
      ray.ray.origin.copy(corner).setY(100)
      const [rock] = ray.intersectObject(hills)
      assert.ok(corner.y - rock?.point.y <= 2.5, quality + ' unsupported wall at ' + corner.toArray())
    }
    terraces++
    i += 3
  }
  assert.equal(terraces,15)
}
