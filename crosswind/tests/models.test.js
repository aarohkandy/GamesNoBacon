import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createTagger, createViewModel } from '../client/models.js'
import { GEAR } from '../shared/gear.js'

function playerView(aspect = 16 / 9) {
  const camera = new THREE.PerspectiveCamera(68, aspect, 0.01, 20)
  const view = createViewModel(camera)
  function pose(state, frames = 60) {
    for (let i = 0; i < frames; i++) view.update({ time: 0, ...state }, 1 / 60)
    camera.updateMatrixWorld(true)
  }
  return { camera, view, pose }
}

test('each sport tagger has an independent transform, cached mesh and compact athlete model', () => {
  const lengths = new Set()
  for (const id of Object.keys(GEAR)) {
    const a = createTagger(id, true), b = createTagger(id, true)
    const box = new THREE.Box3().setFromObject(a, true)
    lengths.add(box.getSize(new THREE.Vector3()).z.toFixed(2))
    assert.notEqual(a, b)
    assert.equal(a.children[0].geometry, b.children[0].geometry)
    let draws = 0, triangles = 0
    a.traverseVisible(object => {
      if (!object.isMesh) return
      assert.equal(object.castShadow, !object.material.isMeshBasicMaterial)
      assert.equal(object.receiveShadow, object.castShadow)
      draws++
      triangles += object.geometry.index.count / 3
      assert.ok(object.geometry.attributes.position.array.every(Number.isFinite))
    })
    assert.ok(draws <= 2)
    assert.ok(triangles < 800)
  }
  assert.equal(lengths.size, Object.keys(GEAR).length)
  assert.throws(() => createTagger('invalid'), /Unknown tagger/)
})

test('first-person textile, painted casting and alloy have distinct local surfaces with fine relief', () => {
  const { view, pose } = playerView()
  const textures = new Set(), normals = new Set(), roughness = new Set()
  pose({ gun: 'vector' })
  view.group.traverseVisible(mesh => {
    if (!mesh.isMesh) return
    assert.equal(mesh.castShadow, false)
    assert.equal(mesh.receiveShadow, false)
    if (!mesh.material.map) return
    const { uv, position } = mesh.geometry.attributes
    assert.equal(uv.count, position.count)
    assert.ok(uv.array.every(Number.isFinite))
    const image = mesh.material.map.image
    assert.equal(image.data.length, image.width * image.height * 4)
    textures.add(mesh.material.map)
    normals.add(mesh.material.normalMap)
    roughness.add(mesh.material.roughnessMap)
  })
  assert.equal(textures.size, 3)
  assert.equal(roughness.size, 3)
  assert.equal(normals.size, 3)
  let bytes = 0
  for (const map of [...textures, ...normals, ...roughness]) {
    assert.ok(map?.isDataTexture && map.generateMipmaps)
    assert.equal(map.wrapS, THREE.RepeatWrapping)
    assert.equal(map.wrapT, THREE.RepeatWrapping)
    const { data } = map.image
    bytes += data.byteLength
    let low = 255, high = 0
    for (let i = 0; i < data.length; i += 4) {
      const channel = data[i + Number(roughness.has(map))]
      low = Math.min(low, channel)
      high = Math.max(high, channel)
      if (normals.has(map)) {
        const length = Math.hypot(data[i] - 128, data[i + 1] - 128, data[i + 2] - 128)
        assert.ok(length > 124 && length < 130)
        assert.ok(data[i + 2] > 190)
      }
    }
    assert.ok(high - low > 40)
  }
  assert.ok(bytes <= 2.25 * 1024 * 1024)
  view.dispose()
})

test('idle and fully focused equipment leave the crosshair unobstructed on different screens', () => {
  const ray = new THREE.Raycaster()
  for (const aspect of [16 / 9, 4 / 3, 21 / 9]) {
    const { camera, view, pose } = playerView(aspect)
    for (const gun of Object.keys(GEAR)) {
      for (const aim of [false, true]) {
        pose({ gun, aim, ammo: 2, team: 'b' })
        const visible = []
        view.group.traverseVisible(object => { if (object.isMesh) visible.push(object) })
        assert.ok(visible.length > 0 && visible.length < 20)
        for (const x of [-0.009, 0, 0.009]) {
          ray.setFromCamera(new THREE.Vector2(x, 0), camera)
          assert.equal(ray.intersectObjects(visible, false).length, 0, gun + ' obscures the reticle')
        }
      }
    }
    view.dispose()
    assert.equal(camera.children.length, 0)
  }
})

test('fire, charge, reload and objective animation track live match state', () => {
  const { view, pose } = playerView()
  const carry = view.group.getObjectByName('Carry')
  for (const [gun, gear] of Object.entries(GEAR)) {
    pose({ gun, ammo: gear.mag })
    const active = view.group.getObjectByName('tagger/' + gun)
    assert.equal(active.visible, true)
    assert.equal(carry.children.filter(item => item.visible && item.name.startsWith('tagger/')).length, 1)
    const meter = active.getObjectByName('chargeMeter/light')
    const cell = active.getObjectByName('powerCell')
    const rest = cell.position.clone()
    const home = carry.position.clone()
    assert.equal(meter.geometry.drawRange.count, meter.geometry.index.count)
    pose({ gun, fireAge: 0.024, ammo: 1 }, 1)
    assert.equal(active.getObjectByName('pulseFlash').visible, true)
    assert.ok(carry.position.distanceTo(home) > 0.01)
    assert.equal(meter.geometry.drawRange.count, meter.geometry.index.count / 5)
    pose({ gun, reload: gear.reload / 2, ammo: 0 }, 1)
    assert.equal(meter.geometry.drawRange.count, 0)
    assert.equal(meter.visible, false)
    assert.ok(cell.position.distanceTo(rest) > 0.2)
    pose({ gun, interact: 0.63 })
    assert.ok(cell.position.distanceTo(rest) < 1e-6)
    assert.equal(active.getObjectByName('pulseFlash').visible, false)
    assert.equal(view.group.getObjectByName('fieldTerminal').visible, true)
    assert.equal(view.group.getObjectByName('linkProgress').scale.z, 0.63)
    pose({ gun, crouch: true, speed: 5.1, swayX: 0.12, swayY: -0.21 })
    assert.equal(view.group.getObjectByName('fieldTerminal').visible, false)
    view.group.traverse(item => assert.ok(item.matrixWorld.elements.every(Number.isFinite)))
  }
  view.dispose()
})

test('two first-person views can independently display charge and release their own geometry', () => {
  const first = playerView(), second = playerView()
  first.pose({ gun: 'pulse', ammo: 0 })
  second.pose({ gun: 'pulse', ammo: 14 })
  const meterA = first.view.group.getObjectByName('chargeMeter/light').geometry
  const meterB = second.view.group.getObjectByName('chargeMeter/light').geometry
  assert.notEqual(meterA, meterB)
  assert.equal(meterA.drawRange.count, 0)
  assert.ok(meterB.drawRange.count > 0)
  let disposed = 0
  meterA.addEventListener('dispose', () => { disposed++ })
  meterB.addEventListener('dispose', () => { disposed++ })
  first.view.dispose()
  assert.equal(disposed, 1)
  second.view.dispose()
  assert.equal(disposed, 2)
})

test('rain beads and dry finishes remain independent between views across swaps and map changes', () => {
  const left = playerView(), right = playerView()
  for (const gun of Object.keys(GEAR)) {
    left.pose({ gun, mapId: 'storm' }, 1)
    right.pose({ gun, mapId: 'ridge' }, 1)
    const shell = 'tagger/' + gun + '/shell'
    const wet = left.view.group.getObjectByName(shell)
    const dry = right.view.group.getObjectByName(shell)
    assert.equal(wet.geometry, dry.geometry)
    assert.notEqual(wet.material, dry.material)
    assert.ok(wet.material.normalMap.isDataTexture)
    assert.ok(wet.material.roughnessMap.isDataTexture)
    assert.ok(dry.material.normalMap.isDataTexture)
    for (const slot of ['map', 'normalMap', 'roughnessMap']) {
      assert.notEqual(dry.material[slot], wet.material[slot])
    }
    assert.ok(wet.material.clearcoat > 0.4)
    assert.ok(wet.geometry.attributes.uv)
  }
  left.pose({ gun: 'prism', mapId: 'cape' }, 1)
  const name = 'tagger/prism/shell'
  assert.equal(left.view.group.getObjectByName(name).material, right.view.group.getObjectByName(name).material)
  left.view.dispose()
  right.view.dispose()
})

test('instrument glass has a coated perimeter and a genuinely open viewing area', () => {
  const { view, pose } = playerView()
  const probe = new THREE.Raycaster()
  for (const gun of Object.keys(GEAR)) {
    pose({ gun, aim: true, mapId: 'storm' })
    const kit = view.group.getObjectByName('tagger/' + gun)
    const glass = kit.getObjectByName('instrumentGlass')
    assert.equal(glass.material.transparent, true)
    assert.equal(glass.material.depthWrite, false)
    assert.equal(glass.material.normalMap.isDataTexture, true)
    assert.equal(glass.geometry.getAttribute('color').itemSize, 4)
    const centre = new THREE.Box3().setFromObject(glass, true).getCenter(new THREE.Vector3())
    probe.set(new THREE.Vector3(), centre.normalize())
    assert.equal(probe.intersectObject(glass).length, 0)
    const edge = new THREE.Vector3().fromBufferAttribute(glass.geometry.attributes.position, 80)
    probe.set(new THREE.Vector3(), edge.multiplyScalar(0.96).applyMatrix4(glass.matrixWorld).normalize())
    assert.ok(probe.intersectObject(glass).length > 0)
  }
  view.dispose()
})

test('airborne inertia, landing recovery and lateral weight shifts settle without losing focus', () => {
  const { view, pose } = playerView()
  const carry = view.group.getObjectByName('Carry')
  const rest = { gun: 'vector', grounded: true, yaw: 0 }
  pose(rest)
  const home = carry.position.clone()
  pose({ ...rest, grounded: false, vy: 4 }, 8)
  assert.ok(carry.position.y < home.y - 0.009)
  pose({ ...rest, grounded: false, vy: -4 }, 12)
  assert.ok(carry.position.y > home.y + 0.007)
  pose(rest, 3)
  assert.ok(carry.position.y < home.y - 0.009)
  pose(rest)
  assert.ok(carry.position.distanceTo(home) < 0.001)
  pose({ ...rest, vx: -4 })
  const left = carry.position.x
  pose({ ...rest, vx: 4 })
  assert.ok(carry.position.x > left + 0.015)
  pose({ ...rest, vx: 4, aim: true })
  assert.ok(Math.abs(carry.position.x) < 0.001)
  view.dispose()
})

test('visual feedback advances between network snapshots and restarts for a new event', () => {
  const { view, pose } = playerView()
  const state = { gun: 'pulse', fireAge: 0, lastShot: 3 }
  const carry = view.group.getObjectByName('Carry')
  pose({ ...state, fireAge: 2 })
  const home = carry.position.z
  pose(state, 1)
  const start = carry.position.z
  pose(state, 1)
  assert.ok(carry.position.z > start + 0.01)
  pose({ ...state, fireAge: 0.18 }, 1)
  assert.ok(Math.abs(carry.position.z - home) < 0.003)
  pose({ ...state, lastShot: 4 }, 2)
  assert.ok(carry.position.z > home + 0.01)
  view.dispose()
})
