import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { boxes } from '../shared/storm.js'
import { buildBarricade } from '../client/dress-barricade.js'
import { makeDressAtlas } from '../client/dress-posters.js'

const gates = [1, -1].map(side => boxes.filter(b => b.kind === 'crate' && Math.abs(b.x) < 6 && b.z * side > 20))

// The scans are unit boxes standing on their base. Headless, a rounded sack or
// case is stood in for by a slightly smaller block, so the check errs strict.
function solid(wall) {
  const group = wall.group.clone()
  for (const [kind, list] of Object.entries(wall.scans)) {
    const [w, h] = kind === 'bag' ? [.9, .9] : [.98, .99]
    const unit = new THREE.BoxGeometry(w, h, .9).translate(0, h / 2, 0)
    for (const item of list) {
      const mesh = new THREE.Mesh(unit, new THREE.MeshBasicMaterial())
      mesh.position.fromArray(item.at)
      mesh.rotation.set(0, item.yaw, item.roll || 0, 'YXZ')
      mesh.scale.fromArray(item.size)
      group.add(mesh)
    }
  }
  group.updateMatrixWorld(true)
  group.traverse(o => { if (o.isMesh) o.material.side = THREE.DoubleSide })
  return group
}

test('each gate is three solid boxes and both faces of every one read solid', () => {
  for (const list of gates) {
    assert.equal(list.length, 3)
    const wall = buildBarricade(list, makeDressAtlas()), group = solid(wall)
    const ray = new THREE.Raycaster()
    for (const b of list) {
      for (const side of [1, -1]) {
        const face = b.z + side * b.d / 2
        let holes = 0, deep = 0, rays = 0
        for (let x = b.x - b.w / 2 + .04; x < b.x + b.w / 2 - .02; x += .08) {
          for (let y = .04; y < b.h - .08; y += .08) {
            ray.set(new THREE.Vector3(x, y, face + side), new THREE.Vector3(0, 0, -side))
            const hit = ray.intersectObject(group, true)[0]
            rays++
            if (!hit || (face - hit.point.z) * side > b.d) { holes++; console.log('hole', x.toFixed(2), y.toFixed(2), 'of', b.x, b.h) }
            else if ((face - hit.point.z) * side > .42) deep++
          }
        }
        const name = `${wall.name} box at x ${b.x.toFixed(1)}, side ${side}`
        assert.equal(holes, 0, `${name}: ${holes} of ${rays} rays pass through a solid box`)
        assert.ok(deep <= rays * .005, `${name}: ${deep} of ${rays} rays go deeper than 0.42 m`)
      }
    }
  }
})

test('nothing that reads as cover stands outside the boxes', () => {
  for (const list of gates) {
    const group = solid(buildBarricade(list, makeDressAtlas()))
    const low = Math.min(...list.map(b => b.z - b.d / 2)), high = Math.max(...list.map(b => b.z + b.d / 2))
    const left = Math.min(...list.map(b => b.x - b.w / 2)), right = Math.max(...list.map(b => b.x + b.w / 2))
    const ray = new THREE.Raycaster()
    // Down the two ends and across both faces, a hand outside the boxes: nothing.
    for (let y = .1; y < 2.7; y += .1) {
      for (let x = left + .05; x < right; x += .1) {
        for (const b of list.filter(box => Math.abs(x - box.x) < box.w / 2)) {
          for (const side of [1, -1]) {
            ray.set(new THREE.Vector3(x, y, b.z + side * (b.d / 2 + .7)), new THREE.Vector3(0, 0, -side))
            ray.far = .58
            assert.equal(ray.intersectObject(group, true).length, 0, `proud of the face at ${x.toFixed(2)}, ${y.toFixed(2)}`)
          }
        }
      }
      for (let z = low; z < high; z += .1) {
        for (const [edge, side] of [[left, -1], [right, 1]]) {
          ray.set(new THREE.Vector3(edge + side * .7, y, z), new THREE.Vector3(-side, 0, 0))
          ray.far = .58
          assert.equal(ray.intersectObject(group, true).length, 0, `past the end at ${y.toFixed(2)}, ${z.toFixed(2)}`)
        }
      }
    }
    // Over the top only thin things show: the flag, a shaft end.
    ray.far = Infinity
    for (const b of list) {
      let seen = 0, rays = 0
      for (let x = b.x - b.w / 2 + .05; x < b.x + b.w / 2; x += .07) {
        for (let y = b.h + .16; y < b.h + .8; y += .07) {
          ray.set(new THREE.Vector3(x, y, b.z + 3), new THREE.Vector3(0, 0, -1))
          ray.far = 6
          rays++
          if (ray.intersectObject(group, true).length) seen++
        }
      }
      assert.ok(seen < rays * .1, `${seen} of ${rays} rays over the box at x ${b.x} are blocked`)
    }
  }
})
