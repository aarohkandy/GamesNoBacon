import * as THREE from 'three'
import { GEAR } from '../shared/gear.js'
import { fieldClearance } from './field-clearance.js'
import { fieldGrip } from './field-grip.js'
import { createViewModel } from './models.js'
import { fieldCloth, dressGrip, ocular } from './field-finish.js'
import { createFlash, createTagger, equipment } from './taggers.js'

const { clamp, damp, smoothstep } = THREE.MathUtils

function fit(id, cloth) {
  const gun = createTagger(id)
  const hands = fieldGrip(id)
  // The field lens shades in eye space. Avoid sharing its shader transform
  // with an operator out in the world, even when the geometry is identical.
  hands.traverse(part => {
    if (part.isMesh) dressGrip(part, cloth)
  })
  const flash = createFlash(id)
  const ring = flash.children[0]
  ring.visible = false
  if (ring instanceof THREE.Mesh) ring.material.color.setHex(0xffcd8b)
  const support = hands.getObjectByName('support')
  const magazine = gun.getObjectByName('powerCell')
  const gauge = gun.getObjectByName('chargeMeter/light')
  gauge.geometry = gauge.geometry.clone()
  gun.add(hands, flash)
  return { gun, flash, support, magazine, dock: magazine.position.clone(), gauge }
}

// A single firing event drives the shoulder, the projected muzzle and the
// tracer. Camera control uses the tracked palms directly, in the same lens.
export function createFieldView(camera) {
  const tracked = createViewModel(camera)
  const group = new THREE.Group()
  const carry = new THREE.Group()
  const flashLight = new THREE.PointLight(0xffbe79, 0, .48, 2)
  const clearance = fieldClearance(carry)
  carry.name = 'Field carry'
  carry.add(flashLight)
  group.add(carry, tracked.group)
  camera.add(group)
  const cloth = fieldCloth()
  const lens = ocular()
  carry.add(lens)
  const rack = new Map()
  let current, active
  let focus = 0, walk = 0, stride = 0, time = 0, lower = 0, swap = 0, pan = 0, tilt = 0
  const muzzle = new THREE.Vector3()
  const tip = new THREE.Vector2()

  function update(state, dt) {
    const step = clamp(dt, 0, .1)
    const id = state.gun ?? 'pulse'
    // A neutral sample during tracking loss still belongs to the camera
    // session. Only the explicit keyboard switch removes its motion state.
    tracked.group.visible = state.motion != null
    carry.visible = !tracked.group.visible
    if (tracked.group.visible) {
      clearance.reset()
      tracked.update(state, dt)
      tip.copy(tracked.tip)
      return
    }
    if (id !== active) {
      if (current) current.gun.visible = false
      if (!rack.has(id)) {
        const entry = fit(id, cloth)
        carry.add(entry.gun)
        rack.set(id, entry)
      }
      current = rack.get(id)
      current.gun.visible = true
      swap = active ? 1 : 0
      active = id
      lens.visible = id === 'vector' || id === 'prism'
      lens.position.set(0, equipment[id].lens, id === 'prism' ? .155 : .0715)
      lens.scale.setScalar(id === 'prism' ? .048 : .036)
    }
    const { flash, support, magazine, dock, gauge } = current
    const sidearm = id === 'pulse'
    const spec = GEAR[id]
    const speed = clamp(state.speed ?? 0, 0, 6)
    const progress = state.reload > 0 ? clamp(1 - state.reload / (state.reloadTime || spec.reload), 0, 1) : 0
    const lift = smoothstep(progress, 0, .24) * (1 - smoothstep(progress, .74, 1))
    const reach = smoothstep(progress, .05, .28) * (1 - smoothstep(progress, .75, .96))
    const pull = smoothstep(progress, .27, .48) * (1 - smoothstep(progress, .54, .75))
    time = state.time ?? time + step
    stride += speed * step * 1.92
    swap = Math.max(0, swap - step * 4.1)
    lower = damp(lower, state.interact > 0 ? 1 : 0, 13, step)
    focus = damp(focus, state.aim && !progress && !state.interact ? 1 : 0, 17, step)
    walk = damp(walk, Math.min(1, speed / 5.4), 11, step)
    pan = damp(pan, clamp(state.swayX ?? 0, -.052, .052), 13, step)
    tilt = damp(tilt, clamp(state.swayY ?? 0, -.052, .052), 13, step)
    const swing = walk * (1 - .78 * focus)
    const rock = swing * Math.sin(stride)
    const age = Math.max(0, state.fireAge ?? 10)
    const kick = (1 - Math.exp(-155 * age)) * Math.exp(-21 * age) * spec.kick * 60
    const pulse = clamp(1 - age / .083, 0, 1)
    const drop = lower * .91 + swap
    const hip = 1 - focus
    lens.material.opacity = .17 + .29 * hip
    carry.position.set(
      (sidearm ? .174 : .198) * hip + .011 * rock + .31 * pan * hip - .044 * lift,
      (sidearm ? -.146 : -.205) * hip - equipment[id].lens * focus + .007 * swing * Math.cos(stride * 2) +
        .002 * Math.sin(time * 2.3) * hip - .125 * drop + .027 * lift + .011 * kick + .25 * tilt * hip,
      (sidearm ? -.614 : -.51) + .043 * kick + .016 * lift + .047 * focus)
    carry.rotation.set(
      .106 * hip + (sidearm ? .17 : .065) * kick - .29 * drop + .17 * lift + .4 * tilt * hip,
      .204 * hip + .02 * rock - .28 * lift + .52 * pan * hip,
      -.048 * hip - .031 * rock + .62 * lift + .014 * kick, 'YXZ')
    const ready = smoothstep(age, .13, .43) * (1 - smoothstep(focus, 0, .45)) *
      (1 - smoothstep(drop + lift, 0, .63))
    // The support palm follows the old magazine down, then seats its replacement.
    support.position.set(-.014 * reach, -.048 * reach - .175 * pull,
      (sidearm ? -.103 : id === 'gust' ? .142 : id === 'vector' ? .201 : .26) * reach)
    const scale = clearance.fit(state.worldCamera, flash.position.z, support.position, ready, step)
    magazine.position.copy(dock)
    magazine.position.y -= .175 * pull
    gauge.geometry.setDrawRange(0, Math.ceil(clamp((state.ammo ?? spec.mag) / spec.mag, 0, 1) * 5) * 36)
    flash.visible = pulse > 0
    flash.scale.setScalar(.86 + .63 * pulse)
    flash.children[0].material.opacity = .77 * pulse
    flashLight.position.copy(flash.position)
    flashLight.position.z += .042
    flashLight.distance = .48 * scale
    flashLight.intensity = .075 * pulse * pulse * scale * scale
    muzzle.copy(flash.position).multiplyScalar(scale).applyQuaternion(carry.quaternion).add(carry.position)
    muzzle.applyMatrix4(camera.projectionMatrix)
    tip.set(.5 + .5 * muzzle.x, .5 - .5 * muzzle.y)
  }

  function dispose() {
    tracked.dispose()
    group.removeFromParent()
    cloth.map.dispose()
    cloth.dispose()
    lens.geometry.dispose()
    lens.material.dispose()
    for (const { flash, gauge } of rack.values()) {
      gauge.geometry.dispose()
      flash.children[0].material.dispose()
      for (const part of flash.children) part.geometry.dispose()
    }
  }
  update({ gun: 'pulse' }, 0)
  return { group, tip, update, dispose }
}
