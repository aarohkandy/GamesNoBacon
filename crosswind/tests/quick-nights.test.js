// The two quick-match landmarks: within budget, outside the walls, and they put back what they hide.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { buildNights, setNight } from '../client/nights.js'
import { row } from '../client/nights/quick-cape.js'

function built(map) {
  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog(0x123456, 1, 96)
  const sun = new THREE.DirectionalLight(0xffc492, 3.1)
  const barque = new THREE.Mesh()
  barque.name = 'Solis / barque alongside'
  scene.add(sun, barque)
  const update = buildNights(scene, map)
  const group = scene.getObjectByName('Night / quick')
  return { scene, sun, barque, update, group }
}

for (const map of ['cape', 'ridge']) {
  test(`quick ${map}: at most 60,000 triangles and 12 draws, all of it beyond the walls`, () => {
    const { group, update } = built(map)
    update(3.2, null)
    group.updateMatrixWorld(true)
    let triangles = 0, draws = 0
    const p = new THREE.Vector3()
    group.traverse(o => {
      if (!o.isMesh && !o.isPoints) return
      draws++
      const { position } = o.geometry.attributes
      assert.ok(position.array.every(Number.isFinite), o.name)
      if (o.isPoints) return
      triangles += (o.geometry.index?.count ?? position.count) / 3
      // Skies sit round the eye and haze is nothing to walk into.
      if (/sky|spindrift|smoke|letters|reflection|litter|awnings|gulls|wet/.test(o.name) || o.matrixAutoUpdate === false) return
      for (let i = 0; i < position.count; i++) {
        p.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld)
        const inside = Math.abs(p.x) < 36 && Math.abs(p.z) < 36 && p.y > -.3 && p.y < 5.5
        assert.ok(!inside, `${o.name} inside the walls at ${p.toArray().map(n => n.toFixed(1))}`)
      }
    })
    assert.ok(triangles <= 60000, 'triangles ' + triangles)
    assert.ok(draws <= 12, 'draws ' + draws)
  })
}

test('quick cape hides the berthed barque and sets the morning, then puts both back', () => {
  const { scene, sun, barque, update } = built('cape')
  update(0, null)
  assert.equal(barque.visible, false)
  assert.equal(scene.fog.far, row.fog[2])
  assert.equal(sun.color.getHex(), 0xfff0d8)
  setNight('Thursday')
  assert.equal(barque.visible, true)
  assert.equal(scene.fog.far, 96)
  assert.equal(scene.fog.color.getHex(), 0x123456)
  assert.equal(sun.color.getHex(), 0xffc492)
  assert.equal(sun.intensity, 3.1)
  setNight('quick')
  update(1, null)
  assert.equal(barque.visible, false)
})

test('stored flat wall places still lie on a wall of the arena', async () => {
  const { FLAT_WALLS } = await import('../client/nights/flat-walls.js')
  const arena = await import('../shared/arena.js')
  for (const [map, places] of Object.entries(FLAT_WALLS)) {
    arena.activateMap(map)
    for (const [x, y, z, nx, nz] of places) {
      // The point is on a face of a solid: 15 cm out along the normal it is clear, 15 cm in it is inside.
      const inside = (px, pz) => arena.boxes.some(b => Math.abs(px - b.x) < b.w / 2 && Math.abs(pz - b.z) < b.d / 2 && (b.y ?? 0) <= y && (b.y ?? 0) + b.h >= y)
      assert.ok(inside(x - nx * .15, z - nz * .15), `${map}: nothing solid behind the place at ${x}, ${y}, ${z}`)
      assert.ok(!inside(x + nx * .15, z + nz * .15), `${map}: the place at ${x}, ${y}, ${z} is not on the outside face`)
    }
  }
})
