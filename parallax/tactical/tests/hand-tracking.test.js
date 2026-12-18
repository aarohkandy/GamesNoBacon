import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createViewModel } from '../client/models.js'

function palm(x, y, options = {}) {
  return { x, y, pinch: false, roll: 0, yaw: 0, pitch: 0, curls: [0, 0, 0, 0, 0], ...options }
}

function sample() {
  const camera = new THREE.PerspectiveCamera(68, 16 / 9, .01, 5)
  const view = createViewModel(camera)
  const motion = {
    webcam: true, left: palm(.27, .66), right: palm(.73, .66),
    aimX: .5, aimY: .5, firing: false,
  }
  function frames(count = 50) {
    for (let i = 0; i < count; i++) view.update({ motion, gun: 'pulse', time: 0 }, 1 / 60)
    camera.updateMatrixWorld(true)
  }
  const object = name => {
    const found = view.group.getObjectByName(name)
    assert.ok(found, 'missing articulation point ' + name)
    return found
  }
  const world = name => object(name).getWorldPosition(new THREE.Vector3())
  const screen = name => {
    const p = world(name).project(camera)
    return new THREE.Vector2(.5 + .5 * p.x, .5 - .5 * p.y)
  }
  return { camera, view, motion, frames, object, world, screen }
}

const fingers = ['thumb', 'index', 'middle', 'ring', 'little']
const ends = side => fingers.map(name => side === 'Right' && name === 'index' ? 'Tag emitter' : side + ' ' + name)

test('all ten curls independently drive their own finger chain and keep the live tip aligned', () => {
  const { view, motion, frames, world, screen } = sample()
  frames()
  const tips = [...ends('Left'), ...ends('Right')]
  const reference = tips.map(world)
  for (const [index, name] of tips.entries()) {
    const hand = index < 5 ? motion.left : motion.right
    hand.curls[index % 5] = 1
    frames()
    for (const [i, tip] of tips.entries()) {
      const delta = world(tip).distanceTo(reference[i])
      if (i === index) assert.ok(delta > .045, name + ' did not curl')
      else assert.ok(delta < .0002, name + ' also moved ' + tip)
    }
    assert.ok(view.tip.distanceTo(screen('Tag emitter')) < 1e-6)
    hand.curls[index % 5] = 0
  }
  view.dispose()
})

test('the same mirrored wrist input rotates both hands in the same screen direction', () => {
  const { motion, frames, world, view, object } = sample()
  for (const direction of [-1, 1]) {
    for (const hand of [motion.left, motion.right]) Object.assign(hand, { roll: .66 * direction, pitch: 0, yaw: 0 })
    frames()
    for (const side of ['Left', 'Right']) {
      const finger = world(side + ' middle').sub(world(side + ' wrist'))
      assert.ok(finger.x * direction > .075, side + ' roll reversed or ignored')
    }
    for (const hand of [motion.left, motion.right]) Object.assign(hand, { roll: 0, pitch: .51 * direction, yaw: .56 * direction })
    frames()
    for (const side of ['Left', 'Right']) {
      const finger = world(side + ' middle').sub(world(side + ' wrist'))
      assert.ok(finger.z * direction > .035, side + ' pitch reversed or ignored')
      const normal = new THREE.Vector3(0, 0, 1).transformDirection(object(side + ' palm').matrixWorld)
      assert.ok(normal.x * direction > .35, side + ' yaw reversed or ignored')
    }
  }
  view.dispose()
})

test('pinch contact takes precedence over curl estimates and clears immediately after loss', () => {
  const { motion, frames, view, world, screen, object } = sample()
  motion.right = palm(.69, .33, { curls: [1, 0, .85, .49, .37], pinch: true, yaw: .55, roll: -.49 })
  motion.left = palm(.27, .42, { pitch: -.23, curls: [0, .3, 1, .2, .5] })
  frames()
  assert.ok(world('Right thumb').distanceTo(world('Tag emitter')) < .015)
  const stable = world('Left middle')
  motion.firing = true
  frames(1)
  assert.ok(object('pulseFlash').visible)
  motion.right = null
  frames(1)
  assert.equal(object('pulseFlash').visible, false)
  const returning = screen('Right wrist')
  assert.ok(returning.y > .33 && returning.y < .77)
  frames(12)
  assert.ok(screen('Right wrist').y > .75)
  assert.ok(world('Right thumb').distanceTo(world('Tag emitter')) > .04)
  assert.ok(world('Left middle').distanceTo(stable) < .0001)
  view.dispose()
})

test('wrist-only fallback and malformed optional estimates never propagate NaNs', () => {
  const { motion, frames, view, screen } = sample()
  motion.left = { x: .29, y: .45, pinch: false }
  motion.right = palm(.72, .43, { yaw: NaN, roll: Infinity, pitch: NaN, curls: [0, 1, NaN, -.2, 4] })
  frames()
  assert.ok(Math.abs(screen('Left wrist').x - .29) < 1e-4)
  assert.ok(Math.abs(screen('Right wrist').x - .72) < 1e-4)
  motion.right.x = NaN
  frames()
  assert.ok(screen('Right wrist').y > .75)
  view.group.traverse(part => assert.ok(part.matrixWorld.elements.every(Number.isFinite)))
  view.dispose()
})

test('reaching into the top corners and across the reticle keeps the emitter visible', () => {
  const { motion, frames, view, camera } = sample()
  for (const aspect of [4 / 3, 16 / 9, 9 / 16, 21 / 9]) {
    camera.aspect = aspect
    camera.updateProjectionMatrix()
    for (const [x, y, roll] of [[.035, .092, -1.42], [.5, .092, 0], [.965, .092, 1.42],
      [.12, .57, -1.55], [.5, .98, -1.55], [.85, .82, 1.55], [.28, .25, 0]]) {
      motion.right = palm(x, y, { roll, pitch: 1.15, yaw: .63 })
      motion.left = palm(1 - x, y, { roll: -roll, pitch: 1.15, yaw: -.63 })
      frames()
      for (const name of [...ends('Right'), ...ends('Left')]) {
        const p = view.group.getObjectByName(name).getWorldPosition(new THREE.Vector3()).project(camera)
        assert.ok(Math.max(Math.abs(p.x), Math.abs(p.y)) < 1, name + ' clipped at ' + [aspect, x, y, roll])
      }
    }
    motion.left = palm(.5, .5)
    motion.right = palm(.5, .5)
    frames()
    const ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2(0, 0), camera)
    const visible = []
    view.group.traverseVisible(object => { if (object.isMesh) visible.push(object) })
    assert.equal(ray.intersectObjects(visible, false).length, 0)
  }
  view.dispose()
})

test('left trigger mirrors the rig, joint rotations, lighting and muzzle in camera space', () => {
  const { view, motion, frames, world, screen, object } = sample()
  motion.leftHanded = true
  motion.left = palm(.27, .37, { roll: .43, yaw: .34, pitch: .38 })
  motion.right = null
  frames()
  assert.ok(Math.abs(screen('Right wrist').x - .27) < .0002)
  assert.ok(world('Right middle').x > world('Right wrist').x)
  assert.ok(world('Right middle').z > world('Right wrist').z)
  assert.ok(view.tip.distanceTo(screen('Tag emitter')) < 1e-6)
  assert.ok(view.tip.x < .5)
  const lighting = []
  motion.firing = true
  view.update({
    motion, gun: 'pulse', time: 0,
    lightAt: position => { lighting.push(position.x); return 1 },
  }, 1/60)
  assert.equal(lighting.length, 2)
  assert.ok(lighting[0] < 0 && lighting[1] > 0)
  assert.ok(object('pulseFlash').visible)
  motion.left = null
  frames(1)
  assert.equal(object('pulseFlash').visible, false)
  motion.webcam = false
  frames()
  assert.ok(view.tip.x < .5, 'a lost left hand rests on the same side')
  motion.leftHanded = false
  frames()
  assert.ok(view.tip.x > .5)
  view.dispose()
})

test('measured finger spread opens both hands while the index remains the exact shot origin', () => {
  const { view, motion, frames, world, screen } = sample()
  motion.left.spread = motion.right.spread = [.7,0,0,0,0]
  frames()
  const gap = side => world(ends(side)[1]).distanceTo(world(ends(side)[4]))
  const before = [gap('Left'), gap('Right')]
  motion.left.spread = motion.right.spread = [.94,.36,.08,-.21,-.54]
  frames()
  assert.ok(gap('Left') - before[0] > .04)
  assert.ok(gap('Right') - before[1] > .04)
  assert.ok(view.tip.distanceTo(screen('Tag emitter')) < 1e-6)
  motion.right.pinch = true
  frames()
  assert.ok(world('Right thumb').distanceTo(world('Tag emitter')) < .015)
  view.dispose()
})

test('a lifting elbow guides the bracer without dragging the palm or moving the shot', () => {
  const { view, motion, frames, world, object, screen } = sample()
  frames()
  const cuff = object('gripGlove').getObjectByName('Locking cuff/shell')
  const hem = () => cuff.localToWorld(new THREE.Vector3(0,-.21,0))
  const initial = hem(), wrist = world('gripGlove'), shot = screen('Tag emitter')
  motion.right.elbow = { lateral: .98, lift: .96 }
  frames(1)
  assert.ok(initial.distanceTo(hem()) < .018)
  frames()
  assert.ok(hem().x > initial.x + .018)
  assert.ok(hem().y > initial.y + .018)
  assert.ok(wrist.distanceTo(world('gripGlove')) < 1e-5)
  assert.ok(shot.distanceTo(screen('Tag emitter')) < 1e-5)
  motion.right.elbow = { lateral: NaN, lift: Infinity }
  frames()
  assert.ok(initial.distanceTo(hem()) < 1e-4)
  view.dispose()
})

test('while steering, neither the crossed sleeve nor the wrist housing can cover a target', () => {
  const { view, motion, frames, camera, screen } = sample()
  const ray = new THREE.Raycaster()
  motion.sighting = true
  for (const aspect of [16 / 9, 4 / 3, 9 / 16, 21 / 9]) {
    camera.aspect = aspect
    camera.updateProjectionMatrix()
    for (const mirror of [false, true]) {
      motion.leftHanded = mirror
      for (const [x,y] of [[.31,.25],[.4,.32],[.45,.42],[.49,.47],[.5,.51],[.56,.58],[.61,.36]]) {
        const p = palm(mirror ? 1-x : x, y, {
          pinch: y > .39, spread: [.8,.31,.02,-.12,-.39], elbow: { lateral: -.8, lift: .7 }
        })
        motion.left = mirror ? p : null
        motion.right = mirror ? null : p
        frames()
        ray.setFromCamera(new THREE.Vector2(0,0), camera)
        const visible = []
        view.group.traverseVisible(node => { if (node.isMesh) visible.push(node) })
        const hits = ray.intersectObjects(visible, false)
        assert.equal(hits.length,0,'covered at '+[aspect,mirror,x,y]+' by '+hits[0]?.object.name)
        assert.ok(view.tip.distanceTo(screen('Tag emitter')) < 1e-6)
        assert.ok(Math.abs(screen('Right wrist').y-y) < .03)
      }
    }
  }
  view.dispose()
})

test('one missed wrist sample eases the visible glove without moving the opposite hand or retaining a trigger', t=>{
  const {view,motion,frames,world,screen,object}=sample()
  t.after(view.dispose)
  for(const leftHanded of [false,true]){
    motion.leftHanded=leftHanded
    const side=leftHanded?'left':'right'
    const reach=palm(leftHanded?.28:.72,.26,{pitch:.38,roll:.72,yaw:.51,curls:[.48,.93,.85,.16,.77]})
    motion[side]=reach
    frames()
    const start=screen('Right wrist'), stable=world('Left middle')
    const angle=object('Right palm').quaternion.clone()
    motion[side]=null
    frames(3)
    assert.ok(start.distanceTo(screen('Right wrist'))<.025,'large wrist snap on one missing observation')
    assert.ok(angle.angleTo(object('Right palm').quaternion)<.07,'palm spun during brief hand loss')
    assert.ok(stable.distanceTo(world('Left middle'))<.001)
    motion[side]=reach
    frames(4)
    assert.ok(start.distanceTo(screen('Right wrist'))<.008)
    motion[side]=null
    frames(14)
    assert.ok(screen('Right wrist').y>.75)
  }
})
