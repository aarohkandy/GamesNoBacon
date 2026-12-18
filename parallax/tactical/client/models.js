import * as THREE from 'three'
import { GEAR } from '../shared/gear.js'
import { fingerPulse, strike, localShotAge } from './finger-pulse.js'
import { createAthlete } from './avatars.js'
import { createGauntlet, createTerminal } from './gloves.js'
import { createCoilGlow, createTagger, createWristFlash, createWristModule } from './taggers.js'

export { createTagger } from './taggers.js'

export function createAvatar(team, id = 0) {
  return createAthlete(team, createTagger, id)
}

const { clamp, damp, smoothstep } = THREE.MathUtils
const launch = { pulse: 1.06, gust: .67, vector: .91, prism: 1.57 }
const validHand = hand => Number.isFinite(hand?.x) && Number.isFinite(hand?.y) ? hand : null
// The instrument is built for a right palm. Mirror its entire local rig for
// left-handed play, including the horizontal components of each hand pose.
const reflected = hand => hand && {
  ...hand, x: 1 - hand.x,
  roll: hand.roll == null ? undefined : -hand.roll,
  yaw: hand.yaw == null ? undefined : -hand.yaw,
  elbow: hand.elbow && { lateral: -hand.elbow.lateral, lift: hand.elbow.lift },
}
const toggle = (x, a, b, c, d) => smoothstep(x, a, b) * (1 - smoothstep(x, c, d))

function makeInstrument(id) {
  const model = createWristModule(id)
  const flash = createWristFlash(id)
  const glow = createCoilGlow(id)
  // Keep each player's instrument brightness independent of remote weapons.
  const dial = model.getObjectByName('chargeMeter/light').material.clone()
  model.traverse(part => {
    if (part.material?.isMeshBasicMaterial) part.material = dial
  })
  model.add(flash, glow)
  const cell = model.getObjectByName('powerCell')
  const rotor = model.getObjectByName('inductionRotor')
  const meter = model.getObjectByName('chargeMeter/light')
  // Each view owns its draw range. The rest of the rigid kit stays cached.
  meter.geometry = meter.geometry.clone()
  return { model, flash, glow, dial, cell, rotor, meter, dock: cell.position.clone() }
}

export function createViewModel(camera) {
  const group = new THREE.Group()
  group.name = 'First person'
  const mount = new THREE.Group()
  mount.name = 'Carry'
  const support = createGauntlet(true), grip = createGauntlet(false)
  const terminal = createTerminal()
  // Isolate the local panel from the remote weapons' world-space shader.
  terminal.panel.traverse(part => {
    if (part instanceof THREE.Mesh && part.material.isMeshBasicMaterial) part.material = part.material.clone()
  })
  const sparkle = fingerPulse('a')
  const discharge = new THREE.PointLight(0xffffff, 0, .32, 2)
  discharge.name = 'Emitter spill'
  group.add(support.frame, grip.frame, mount, terminal.panel, discharge, sparkle)
  camera.add(group)
  const rack = new Map()
  const offset = new THREE.Vector3()
  const tip = new THREE.Vector2()
  const lightProbe = new THREE.Vector3()
  const contact = new THREE.Vector3()
  const shotAge = localShotAge()
  const inverse = new THREE.Quaternion()
  let time = 0, stride = 0, motion = 0, focus = 0, draw = 1
  let lean = 0, link = 0, horizontal = 0, vertical = 0, activeId, current
  let localAge = 10, wasFiring = false, landing = 0, descent = 0

  function equip(id) {
    if (current) current.model.visible = false
    if (!rack.has(id)) {
      const entry = makeInstrument(id)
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
    const { cell, dock, flash, glow, rotor, meter, model } = current
    const fraction = clamp((state.ammo ?? GEAR[id].mag) / GEAR[id].mag, 0, 1)
    meter.geometry.setDrawRange(0, Math.ceil(fraction * 5) * (meter.geometry.index.count / 5))
    const speed = clamp(state.speed ?? 0, 0, 6)
    const timing = state.reloadTime || GEAR[id].reload
    const reload = state.reload > 0 ? clamp(1 - state.reload / timing, 0, 1) : 0
    const lift = toggle(reload, 0, .28, .76, 1)
    const grab = toggle(reload, .057, .244, .776, .966)
    const release = toggle(reload, .25, .462, .56, .752)
    const progress = clamp(state.interact ?? 0, 0, 1)
    const input = state.motion?.webcam ? state.motion : null
    const mirror = !!state.motion?.leftHanded
    group.scale.x = mirror ? -1 : 1
    const left = mirror ? reflected(validHand(input?.right)) : validHand(input?.left)
    const right = mirror ? reflected(validHand(input?.left)) : validHand(input?.right)
    const firing = !!(right && input.firing && !reload && fraction > 0)
    localAge = !right ? 10 : firing && !wasFiring ? 0 : localAge + step
    wasFiring = firing
    const age = shotAge(state.motion, Math.min(localAge, Math.max(0, state.fireAge ?? 10)), step)
    const impulse = age < .27 ? (1 - Math.exp(-125 * age)) * Math.exp(-20 * age) * launch[id] : 0
    const pulse = age < .13 ? 1 - age / .13 : 0
    const team = state.team === 'b' ? 'b' : 'a'
    draw = Math.max(0, draw - step * 3.6)
    link = damp(link, progress > 0 ? 1 : 0, 14, step)
    focus = damp(focus, state.aim && !progress && !reload ? 1 : 0, 17, step)
    motion = damp(motion, Math.min(1, speed / 5.4), 11, step)
    lean = damp(lean, state.crouch ? 1 : 0, 10, step)
    horizontal = damp(horizontal, clamp(state.swayX ?? 0, -.059, .059), 12, step)
    vertical = damp(vertical, clamp(state.swayY ?? 0, -.052, .052), 12, step)
    stride += step * speed * 1.92
    if (state.grounded && descent > 0) landing = Math.min(1, descent / 6)
    descent = state.grounded === false ? Math.max(0, -state.vy || 0) : 0
    landing = damp(landing, 0, 13, step)

    const free = 1 - focus
    const swing = motion * free * (1 - grab) * (1 - link)
    const roll = swing * Math.sin(stride)
    const bob = swing * Math.cos(stride * 2)
    const follow = swing * Math.sin(stride - .51)
    const breath = (1 - .62 * motion) * Math.sin(time * 2.63) * free
    const lowering = smoothstep(draw, 0, 1)
    const recoil = impulse * (1 - focus * .53)
    const narrow = clamp(1.65 - camera.aspect, 0, .57)
    const common = {
      time, team, live: !!input, sighting: input?.sighting, exposure: state.exposure ?? 1,
      lightAt: mirror && state.lightAt
        ? p => state.lightAt(lightProbe.set(-p.x, p.y, p.z)) : state.lightAt,
      aimX: Number.isFinite(input?.aimX) ? (mirror ? 1 - input.aimX : input.aimX) : .5,
      aimY: Number.isFinite(input?.aimY) ? input.aimY : .5,
      clench: motion + impulse + .7 * focus,
    }
    const exposure = grip.update({
      ...common, hand: right, charge: release > .2 ? 0 : fraction,
      triggerReady: !progress && !reload && !!right && (firing || input.triggerReady !== false),
      x: .73 - .05 * focus + .018 * narrow + horizontal * .38 + .012 * roll - .075 * lift + .05 * link,
      y: .797 - .055 * focus + .009 * bob + .005 * breath + .33 * vertical + .009 * lean + .042 * landing +
        .34 * lowering + .21 * link + .034 * lift,
      depth: .394 + .035 * focus + .012 * roll - .045 * recoil - .011 * lift,
      roll: .52 - .13 * focus + .065 * roll - .6 * lift + .39 * lowering,
      pitch: -.56 - .27 * focus + .035 * breath + .13 * lift - .45 * lowering,
      twist: .17 - .36 * lift, kick: .21 * recoil, flash: pulse,
    }, camera, step)
    // The instrument is keyed to the rigid dorsal plate, not to the moving
    // fingertip. The hand remains free to close a pinch beneath the field.
    mount.quaternion.copy(grip.hand.quaternion)
    mount.position.set(0, .041, .0325).applyQuaternion(mount.quaternion).add(grip.frame.position)
    model.position.z = .012 * lowering + .006 * impulse
    model.rotation.y = .28 * lowering

    // Build the exchange path in module space. A free support hand follows
    // the cell, while an actual tracked hand always owns its wrist position.
    cell.position.copy(dock)
    cell.position.z += .044 * release
    cell.position.y += .014 * release
    cell.position.x -= .208 * release
    cell.rotation.y = -.94 * release
    cell.rotation.z = .36 * release
    contact.copy(cell.position).applyQuaternion(model.quaternion).add(model.position)
      .applyQuaternion(mount.quaternion).add(mount.position)
    support.update({
      ...common, hand: left, contact, grab: input ? 0 : grab,
      mirror, heading: state.yaw, objectiveBearing: state.objectiveBearing,
      x: .284 + .09 * focus - .018 * narrow + horizontal * .27 - .032 * follow + .271 * grab + .141 * link,
      y: .871 - .077 * focus + .059 * swing + .045 * follow + .007 * breath + .25 * vertical + .009 * lean + .073 * landing +
        .088 * lowering - .018 * grab - .184 * link,
      depth: .444 + .045 * focus - .039 * roll - .075 * grab + .016 * link,
      roll: .73 - .12 * roll + .43 * grab - .76 * link,
      pitch: -.33 - .21 * focus + .029 * breath - .03 * grab + .19 * link,
      twist: .46 - .75 * grab - .45 * link, kick: 0, flash: 0,
    }, camera, step)

    if (input && release > 0) {
      contact.copy(support.tip).sub(mount.position).applyQuaternion(inverse.copy(mount.quaternion).invert())
      contact.sub(model.position).applyQuaternion(inverse.copy(model.quaternion).invert())
      cell.position.copy(dock).lerp(contact, release)
    }
    rotor.rotation.z += step * model.userData.rpm * (1 + 8 * pulse + 4 * release)
    rotor.scale.setScalar(.93 + .07 * fraction + .055 * Math.sin(time * 2.4) + .12 * pulse)
    rotor.visible = fraction > 0 || release > .3
    glow.visible = rotor.visible || pulse > 0
    glow.scale.setScalar(glow.userData.radius * (3.65 + 2.6 * pulse))
    current.dial.color.setScalar(.117 + .255 * exposure + .29 * pulse)
    glow.material.opacity = .033 + .056 * fraction * exposure + .012 * Math.sin(time * 3.2) + .27 * pulse
    strike(sparkle, team, right ? age : 10, grip.tip)
    discharge.position.copy(grip.tip)
    discharge.position.z += .058
    discharge.color.copy(glow.material.color)
    discharge.intensity = .032 * pulse * pulse
    flash.visible = pulse > 0
    if (flash.visible) {
      flash.scale.setScalar(.92 + (1 - pulse) * .84)
      flash.rotation.z = time * 23
      flash.children[0].material.opacity = pulse * .33
    }
    meter.visible = release < .2
    terminal.panel.visible = link > .03
    if (terminal.panel.visible) {
      offset.set(.001, .053, .058).applyQuaternion(support.hand.quaternion)
      terminal.panel.position.copy(support.frame.position).add(offset)
      terminal.panel.rotation.set(-.19, .15, -.1 + .025 * Math.sin(time * 2.2))
      terminal.panel.scale.setScalar(Math.max(.01, link))
      terminal.fill.scale.x = terminal.fill.scale.z = Math.max(.001, progress)
    }

    offset.copy(grip.tip).multiply(group.scale).applyMatrix4(camera.projectionMatrix)
    tip.set(.5 + offset.x * .5, .5 - offset.y * .5)
  }

  function dispose() {
    group.removeFromParent()
    sparkle.material.dispose()
    support.dispose()
    grip.dispose()
    for (const { flash, glow, meter, dial } of rack.values()) {
      dial.dispose()
      glow.material.dispose()
      meter.geometry.dispose()
      flash.children[0].material.dispose()
      for (const child of flash.children) child.geometry.dispose()
    }
    terminal.panel.traverse(child => {
      if (!(child instanceof THREE.Mesh)) return
      child.geometry.dispose()
      if (child.material.isMeshBasicMaterial) child.material.dispose()
    })
  }

  update({ gun: 'pulse' }, 0)
  return { group, tip, update, dispose }
}
