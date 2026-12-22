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

test('each flashgun has an independent transform, cached mesh and compact athlete model', () => {
  const lengths = new Set()
  for (const id of Object.keys(GEAR)) {
    const a = createTagger(id, true), b = createTagger(id, true)
    const box = new THREE.Box3().setFromObject(a, true)
    lengths.add(box.getSize(new THREE.Vector3()).toArray().map(n => n.toFixed(2)).join())
    assert.notEqual(a, b)
    assert.equal(a.children[0].geometry, b.children[0].geometry)
    let draws = 0, triangles = 0
    a.traverseVisible(object => {
      if (!object.isMesh) return
      draws++
      triangles += object.geometry.index.count / 3
      assert.ok(object.geometry.attributes.position.array.every(Number.isFinite))
    })
    assert.ok(draws <= 2)
    assert.ok(triangles < 800)
  }
  assert.equal(lengths.size, Object.keys(GEAR).length)
  assert.throws(() => createTagger('invalid'), /Unknown flashgun/)
})

test('first-person leather and enamel maps have finite texture coordinates and local pixels', () => {
  const { view, pose } = playerView()
  const textures = new Set()
  pose({ gun: 'vector' })
  view.group.traverseVisible(mesh => {
    if (!mesh.isMesh || !mesh.material.map) return
    const { uv, position } = mesh.geometry.attributes
    assert.equal(uv.count, position.count)
    assert.ok(uv.array.every(Number.isFinite))
    const image = mesh.material.map.image
    assert.equal(image.data.length, image.width * image.height * 4)
    textures.add(mesh.material.map)
  })
  assert.ok(textures.size >= 3)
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

test('fire, recharge, reload and objective animation track live match state', () => {
  const { view, pose } = playerView()
  const carry = view.group.getObjectByName('Carry')
  for (const [gun, gear] of Object.entries(GEAR)) {
    pose({ gun, ammo: gear.mag })
    const active = view.group.getObjectByName('flashgun/' + gun)
    assert.equal(active.visible, true)
    assert.equal(carry.children.filter(item => item.visible).length, 1)
    const lamp = active.getObjectByName('chargeLamp').material.color
    const cell = active.getObjectByName('powerCell')
    const rest = cell.position.clone()
    const home = carry.position.clone()
    const charged = lamp.r
    pose({ gun, fireAge: 0.024, ammo: gear.mag - 1 }, 1)
    assert.equal(active.getObjectByName('lensFlare').visible, true)
    assert.ok(carry.position.distanceTo(home) > 0.005)
    assert.ok(lamp.r < charged / 3, 'the capacitor lamp should go dark on discharge')
    pose({ gun, reload: gear.reload / 2, ammo: 0 }, 1)
    assert.ok(cell.position.distanceTo(rest) > 0.1)
    assert.equal(view.group.getObjectByName('supportGlove').visible, true)
    pose({ gun, interact: 0.63 })
    assert.ok(cell.position.distanceTo(rest) < 1e-6)
    assert.equal(active.getObjectByName('lensFlare').visible, false)
    assert.ok(carry.position.y < home.y - .08, 'the strobe should drop out of the way')
    pose({ gun })
    assert.equal(view.group.getObjectByName('supportGlove').visible, false)
    pose({ gun, crouch: true, speed: 5.1, swayX: 0.12, swayY: -0.21 })
    view.group.traverse(item => assert.ok(item.matrixWorld.elements.every(Number.isFinite)))
  }
  view.dispose()
})

test('two first-person views show their own charge and release their own lamp', () => {
  const first = playerView(), second = playerView()
  first.pose({ gun: 'pulse', ammo: 0 })
  second.pose({ gun: 'pulse', ammo: 14 })
  const lampA = first.view.group.getObjectByName('chargeLamp')
  const lampB = second.view.group.getObjectByName('chargeLamp')
  assert.ok(lampA.material.color.r < lampB.material.color.r / 3)
  let disposed = 0
  lampA.geometry.addEventListener('dispose', () => { disposed++ })
  lampB.geometry.addEventListener('dispose', () => { disposed++ })
  first.view.dispose()
  assert.equal(disposed, 1)
  second.view.dispose()
  assert.equal(disposed, 2)
})

function point(view, name) {
  return view.group.getObjectByName(name).getWorldPosition(new THREE.Vector3())
}

function viewport(camera, view, name) {
  const p = point(view, name).project(camera)
  return new THREE.Vector2(.5 + p.x / 2, .5 - p.y / 2)
}

test('camera wrists follow mirrored landmarks with no second flip or aspect drift', () => {
  const { camera, view, pose } = playerView()
  const motion = {
    webcam: true, aimX: .4, aimY: .32,
    left: { x: .258, y: .39, pinch: false },
    right: { x: .701, y: .52, pinch: false },
  }
  for (const aspect of [16 / 9, 16 / 10, 4 / 3, 21 / 9]) {
    camera.aspect = aspect
    camera.updateProjectionMatrix()
    pose({ motion, gun: 'prism', speed: 4 })
    for (const [name, hand] of [['Left wrist', motion.left], ['Right wrist', motion.right]]) {
      const actual = viewport(camera, view, name)
      assert.ok(Math.abs(actual.x - hand.x) < 1e-5)
      assert.ok(Math.abs(actual.y - hand.y) < 1e-5)
    }
    assert.ok(viewport(camera, view, 'Left index').x > motion.left.x)
    assert.ok(viewport(camera, view, 'Tag emitter').x < motion.right.x)
    assert.ok(viewport(camera, view, 'Tag emitter').distanceTo(view.tip) < 1e-6)
  }
  view.dispose()
})

test('one-hand pinches articulate independently and an absent wrist eases back to idle', () => {
  const { camera, view, pose } = playerView()
  const motion = {
    webcam: true, aimX: .43, aimY: .32,
    left: { x: .26, y: .4, pinch: false },
    right: { x: .63, y: .32, pinch: false },
  }
  const gap = left => point(view, left ? 'Left index' : 'Tag emitter')
    .distanceTo(point(view, left ? 'Left thumb' : 'Right thumb'))
  pose({ motion })
  assert.ok(gap(true) > .04 && gap(false) > .04)
  motion.right.pinch = true
  pose({ motion })
  assert.ok(gap(false) < .016 && gap(true) > .04)
  motion.right.pinch = false
  motion.left.pinch = true
  pose({ motion })
  assert.ok(gap(true) < .016 && gap(false) > .04)
  motion.right = null
  pose({ motion }, 1)
  const returning = viewport(camera, view, 'Right wrist')
  assert.ok(returning.y > .32 && returning.y < .7)
  pose({ motion })
  assert.ok(viewport(camera, view, 'Right wrist').y > .73)
  assert.ok(Math.abs(viewport(camera, view, 'Left wrist').y - motion.left.y) < 1e-5)
  motion.webcam = false
  pose({ motion })
  assert.ok(viewport(camera, view, 'Left wrist').y > .78)
  assert.ok(gap(true) > .04)
  view.dispose()
})

test('gear has distinct head profiles that follow the right hand', () => {
  const { camera, view, pose } = playerView()
  const profiles = new Set()
  const motion = {
    webcam: true, aimX: .5, aimY: .5, firing: false,
    right: { x: .73, y: .56, pinch: false },
  }
  for (const gun of Object.keys(GEAR)) {
    pose({ motion, gun })
    const geo = view.group.getObjectByName('flashgun/' + gun + '/shell').geometry
    geo.computeBoundingBox()
    profiles.add(geo.boundingBox.getSize(new THREE.Vector3()).toArray().map(n => n.toFixed(3)).join(','))
    const start = viewport(camera, view, 'Carry')
    motion.right.x -= .25
    motion.firing = true
    pose({ motion, gun }, 1)
    assert.equal(view.group.getObjectByName('flashgun/' + gun).getObjectByName('lensFlare').visible, true)
    motion.firing = false
    pose({ motion, gun })
    assert.ok(start.x - viewport(camera, view, 'Carry').x > .17)
    motion.right.x += .25
  }
  assert.equal(profiles.size, Object.keys(GEAR).length)
  view.dispose()
})

test('the support hand holds the cell throughout its exchange path', () => {
  const { view, pose } = playerView()
  for (const [gun, spec] of Object.entries(GEAR)) {
    pose({ gun })
    const cell = view.group.getObjectByName('flashgun/' + gun).getObjectByName('powerCell')
    for (const t of [.25, .32, .44, .5, .65, .75]) {
      pose({ gun, reload: spec.reload * (1 - t) }, 1)
      const center = cell.getWorldPosition(new THREE.Vector3())
      assert.ok(point(view, 'Left index').distanceTo(center) < .012, gun + ' lost the cell at ' + t)
      assert.ok(point(view, 'Left thumb').distanceTo(center) < .018)
    }
  }
  view.dispose()
})
