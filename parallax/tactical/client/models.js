import * as THREE from 'three'
import { GEAR } from '../shared/gear.js'
import { mapId } from '../shared/arena.js'
import { createAthlete } from './avatars.js'
import { createHand } from './gloves.js'
import { createFlashgun, createViewFlashgun, LAMP } from './flashgun.js'
import { retro } from './flash.js'

export { createFlashgun as createTagger }

export function createAvatar(team, id = 0) {
  return createAthlete(team, createFlashgun, id)
}

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const launch = { pulse: 1.06, gust: .67, vector: .91, prism: 1.57 }
const validHand = hand => Number.isFinite(hand?.x) && Number.isFinite(hand?.y) ? hand : null
const toggle = (x, a, b, c, d) => smoothstep(x, a, b) * (1 - smoothstep(x, c, d))

// Light spilling round the back of the head when the tube fires.
function flareTexture() {
  const size = 64, data = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const d = Math.hypot((i % size + .5) / size - .5, (Math.floor(i / size) + .5) / size - .5) * 2
    data.set([255, 255, 255, 255 * Math.max(0, 1 - d) ** 2], i * 4)
  }
  const texture = new THREE.DataTexture(data, size, size)
  texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

export function createViewModel(camera) {
  const group = new THREE.Group()
  group.name = 'First person'
  const mount = new THREE.Group()
  mount.name = 'Carry'
  mount.rotation.order = 'YXZ'
  const support = createHand(true), grip = createHand(false)
  group.add(support.frame, grip.frame, mount)
  camera.add(group)
  const rack = new Map()
  const map = flareTexture()
  const offset = new THREE.Vector3()
  const tip = new THREE.Vector2()
  const contact = new THREE.Vector3()
  const inverse = new THREE.Quaternion()
  let time = 0, stride = 0, motion = 0, focus = 0, draw = 1
  let lean = 0, link = 0, horizontal = 0, vertical = 0, activeId, current
  let localAge = 10, wasFiring = false

  function equip(id) {
    if (current) current.model.visible = false
    if (!rack.has(id)) {
      const entry = createViewFlashgun(id)
      entry.flare = new THREE.Sprite(new THREE.SpriteMaterial({
        map, color: 0xf3f6ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false
      }))
      entry.flare.name = 'lensFlare'
      entry.flare.position.set(0, .108, entry.model.userData.front - .02)
      entry.model.add(entry.flare)
      rack.set(id, entry)
      mount.add(entry.model)
    }
    current = rack.get(id)
    draw = activeId ? 1 : 0
    activeId = id
    current.model.visible = true
  }

  function update(state, dt) {
    const step = clamp(dt, 0, .1)
    time = state.time ?? time + step
    const id = state.gun ?? 'pulse'
    if (id !== activeId) equip(id)
    const { cell, dock, flare, lamp, model } = current
    const fraction = clamp((state.ammo ?? GEAR[id].mag) / GEAR[id].mag, 0, 1)
    const speed = clamp(state.speed ?? 0, 0, 6)
    const timing = state.reloadTime || GEAR[id].reload
    const reload = state.reload > 0 ? clamp(1 - state.reload / timing, 0, 1) : 0
    const lift = toggle(reload, 0, .28, .76, 1)
    const grab = toggle(reload, .057, .244, .776, .966)
    const release = toggle(reload, .25, .462, .56, .752)
    const progress = clamp(state.interact ?? 0, 0, 1)
    const input = state.motion?.webcam ? state.motion : null
    const left = validHand(input?.left), right = validHand(input?.right)
    const firing = !!(right && input.firing && !reload && fraction > 0)
    localAge = !right ? 10 : firing && !wasFiring ? 0 : localAge + step
    wasFiring = firing
    const age = Math.min(localAge, Math.max(0, state.fireAge ?? 10))
    const impulse = age < .3 ? (1 - Math.exp(-90 * age)) * Math.exp(-16 * age) * launch[id] : 0
    const pulse = age < .09 ? 1 - age / .09 : 0
    draw = Math.max(0, draw - step * 3.2)
    link = damp(link, progress > 0 ? 1 : 0, 14, step)
    focus = damp(focus, state.aim && !progress && !reload ? 1 : 0, 15, step)
    motion = damp(motion, Math.min(1, speed / 5.4), 9, step)
    lean = damp(lean, state.crouch ? 1 : 0, 10, step)
    // The strobe is heavy: it trails the view and settles late.
    horizontal = damp(horizontal, clamp(state.swayX ?? 0, -.059, .059), 7, step)
    vertical = damp(vertical, clamp(state.swayY ?? 0, -.052, .052), 7, step)
    stride += step * (5.8 + speed * 1.3) * Math.min(1, speed * 2)

    const free = 1 - focus
    const roll = motion * Math.sin(stride) * free
    const bob = motion * Math.cos(stride * 2) * free
    const breath = (1 - .62 * motion) * Math.sin(time * 1.9) * free
    const lowering = smoothstep(draw, 0, 1)
    const recoil = impulse * (1 - focus * .45)
    const narrow = clamp(1.65 - camera.aspect, 0, .57)
    const common = {
      time,
      aimX: Number.isFinite(input?.aimX) ? input.aimX : .5,
      aimY: Number.isFinite(input?.aimY) ? input.aimY : .5,
      clench: motion + impulse + .7 * focus,
    }
    grip.update({
      ...common, hand: right, holding: true,
      x: .795 - .08 * focus + .074 * narrow + horizontal * .6 + .016 * roll - .1 * lift + .02 * link,
      y: .945 - .045 * focus + .018 * bob + .006 * breath + .5 * vertical + .012 * lean +
        .42 * lowering + .26 * link - .17 * lift - .016 * recoil,
      depth: .43 + .03 * focus + .012 * roll - .055 * recoil,
      roll: .35, pitch: -.6, twist: .17 - .36 * lift, kick: .2 * recoil,
    }, camera, step)

    // The strobe rides in the fist. A tracked hand steers it, within reason.
    const held = grip.reach
    mount.position.copy(grip.frame.position).add(grip.palm)
    mount.position.z += .014 * recoil
    mount.rotation.set(
      .06 + .24 * recoil + .22 * lift - .55 * lowering - .5 * link - vertical * 1.1 + .012 * bob +
        held * clamp(right?.pitch || 0, -1, 1) * .35,
      lerp(.34 - .14 * focus, .14 + clamp(right?.yaw || 0, -1, 1) * .35, held) + horizontal * 1.6 - .2 * lift,
      lerp(-.07, clamp(-(right?.roll || 0), -1.2, 1.2) * .55, held) + .045 * roll - .62 * lift + .4 * lowering,
    )

    // The spent cell drops from the butt; the other hand slaps a fresh one home.
    cell.position.copy(dock)
    cell.position.y -= .085 * release
    cell.position.x -= .11 * release
    cell.position.z += .02 * release
    cell.rotation.z = -.8 * release
    contact.copy(cell.position).applyQuaternion(model.quaternion).add(model.position)
      .applyQuaternion(mount.quaternion).add(mount.position)
    support.frame.visible = !!left || support.reach > .02 || reload > 0 || link > .03
    support.update({
      ...common, hand: left, contact, grab: input ? 0 : grab,
      x: .27 + horizontal * .27 + .008 * roll + .22 * lift + .14 * link,
      y: 1.3 - .25 * lift - .46 * link + .012 * bob + .25 * vertical,
      depth: .45 - .05 * grab,
      roll: .39 + .77 * grab - .42 * link,
      pitch: -.38 + .02 * grab + .24 * link,
      twist: .2 - .49 * grab - .19 * link, kick: 0,
    }, camera, step)

    if (input && release > 0) {
      contact.copy(support.tip).sub(mount.position).applyQuaternion(inverse.copy(mount.quaternion).invert())
      contact.sub(model.position).applyQuaternion(inverse.copy(model.quaternion).invert())
      cell.position.copy(dock).lerp(contact, release)
    }
    // The amber lamp goes dark on discharge and swells as the capacitor refills.
    const charge = fraction > 0 ? smoothstep(age / GEAR[id].interval, .15, 1) : 0
    lamp.material.color.setHex(LAMP).multiplyScalar(.08 + charge * (1.25 + .08 * Math.sin(time * 7)) * (1 - release))
    const level = mapId === 'ridge' ? retro.retroPower.value : pulse * .6
    flare.visible = pulse > 0
    flare.material.opacity = .8 * level
    flare.scale.setScalar(.13 + .07 * pulse)

    offset.copy(grip.tip).applyMatrix4(camera.projectionMatrix)
    tip.set(.5 + offset.x * .5, .5 - offset.y * .5)
  }

  function dispose() {
    group.removeFromParent()
    support.dispose()
    grip.dispose()
    map.dispose()
    for (const { flare, lamp } of rack.values()) {
      flare.material.dispose()
      lamp.material.dispose()
      lamp.geometry.dispose()
    }
  }

  update({ gun: 'pulse' }, 0)
  return { group, tip, update, dispose }
}
