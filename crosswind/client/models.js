import * as THREE from 'three'
import { GEAR } from '../shared/gear.js'
import { createAthlete } from './avatars.js'
import { setWeatherFinish } from './equipment-surfaces.js'
import { alignSleeve, anchor, createGlove, createSleeve, createTerminal } from './gloves.js'
import { createTagger, createFlash, equipment, kitScale } from './taggers.js'
import { mapId } from '../shared/arena.js'
import { createPeriodGun } from './weapon-guns.js'
import { createPeriodView } from './weapon-view.js'

export { createTagger } from './taggers.js'

export function createAvatar(team) {
  // Blackwater athletes carry the 1947 arms; other maps keep the sport kit.
  const athlete = createAthlete(team, (id, compact) =>
    mapId === 'storm' ? createPeriodGun(id, true).model : createTagger(id, compact))
  let gun, storm
  return {
    ...athlete,
    clipsCamera(camera, viewerTeam, eyeHeight) {
      if (team !== viewerTeam) return false
      const feet = athlete.group.position
      const y = camera.position.y - feet.y
      // Include the helmet and near plane, but not teammates above or below.
      if (y < -camera.near || y > eyeHeight + 0.27 + camera.near) return false
      const x = camera.position.x - feet.x, z = camera.position.z - feet.z
      return x * x + z * z < (0.5 + camera.near) ** 2
    },
    update(state, dt) {
      athlete.update(state, dt)
      const wet = state.mapId === 'storm'
      if (gun !== state.gun || storm !== wet) {
        storm = wet
        gun = state.gun
        setWeatherFinish(athlete.group, storm)
        if (mapId === 'storm') periodFlash(athlete.group, gun)
      }
    },
  }
}

// The athlete rig hangs a sport burst on each gun: warm it and seat it on the
// real muzzle.
function periodFlash(root, id) {
  const gun = root.getObjectByName('period/' + id)
  const flash = gun?.getObjectByName('pulseFlash')
  if (!flash) return
  flash.position.z = createPeriodGun(id, true).muzzle[2] - 0.02
  flash.children[0].material.color.setHex(0xffb35a)
}

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const up = new THREE.Vector3(0, 0, 1)
const launch = { pulse: 1.06, gust: 0.67, vector: 0.91, prism: 1.57 }
const toggle = (x, a, b, c, d) => smoothstep(x, a, b) * (1 - smoothstep(x, c, d))

function makeInstrument(id) {
  const model = createTagger(id)
  const flash = createFlash(id)
  model.add(flash)
  const cell = model.getObjectByName('powerCell')
  const meter = model.getObjectByName('chargeMeter/light')
  // The draw range belongs to this instrument alone, never an avatar or a clone.
  meter.geometry = meter.geometry.clone()
  return { model, flash, cell, meter, dock: cell.position.clone() }
}

function makeArms(group, wet) {
  const forearms = {}
  for (const team of ['a', 'b']) {
    const left = createSleeve(team, wet)
    const right = createSleeve(team, wet)
    forearms[team] = { left, right }
    group.add(left, right)
    left.visible = right.visible = team === 'a'
  }
  return forearms
}

export function createViewModel(camera) {
  // Each page renders one arena, so the kit is chosen when it is built.
  if (mapId === 'storm') return createPeriodView(camera)
  const group = new THREE.Group()
  group.name = 'First person'
  const mount = new THREE.Group()
  mount.name = 'Carry'
  group.add(mount)
  camera.add(group)
  const support = createGlove(true)
  const grip = createGlove(false)
  group.add(support)
  mount.scale.copy(kitScale)
  support.scale.copy(kitScale)
  mount.add(grip)
  grip.position.set(0, -0.114, 0.116)
  const terminal = createTerminal()
  support.add(terminal.panel)
  terminal.panel.position.set(-0.13, 0.052, -0.024)
  let storm = false
  const arms = new Map([[false, makeArms(group, false)]])
  let sleeves = arms.get(false)
  const rack = new Map()
  const leftWrist = anchor(0, 0, 0), rightWrist = anchor(0, 0, 0)
  const leftElbow = anchor(-0.425, -0.427, -0.145), rightElbow = anchor(0.388, -0.43, -0.164)
  const terminalPosition = anchor(-0.114, -0.089, -0.609)
  const terminalRotation = new THREE.Quaternion()
  const temp = anchor(0, 0, 0)
  const angles = new THREE.Euler(0, 0, 0, 'YXZ')
  let time = 0, stride = 0, motion = 0, focus = 0, draw = 1
  let lean = 0, link = 0, horizontal = 0, vertical = 0, activeId, current
  let lateral = 0, drift = 0, falling = 0, airborne = false, landing = 0, strength = 0
  let lastOwner, lastShot, previousAge = 10, age = 10

  function equip(id) {
    if (current) current.model.visible = false
    if (!rack.has(id)) {
      const entry = makeInstrument(id)
      if (storm) setWeatherFinish(entry.model, storm)
      rack.set(id, entry)
      mount.add(entry.model)
    }
    current = rack.get(id)
    draw = activeId ? 1 : 0
    activeId = id
    current.model.visible = true
  }

  function update(state, dt) {
    const step = clamp(dt, 0, 0.1)
    time = state.time ?? time + step
    const id = state.gun ?? 'pulse'
    const changed = id !== activeId
    if (changed) equip(id)
    const newOwner = state.id !== lastOwner
    if (newOwner) {
      lastOwner = state.id
      lateral = drift = falling = strength = horizontal = vertical = 0
      airborne = false
      focus = state.aim ? 1 : 0
      draw = 0
    }
    const wet = state.mapId === 'storm'
    if (wet !== storm) {
      storm = wet
      for (const pair of Object.values(sleeves)) {
        pair.left.visible = pair.right.visible = false
      }
      if (!arms.has(wet)) arms.set(wet, makeArms(group, wet))
      sleeves = arms.get(wet)
      setWeatherFinish(group, storm)
    }
    const spec = equipment[id]
    const { cell, dock, flash, meter } = current
    const fraction = clamp((state.ammo ?? GEAR[id].mag) / GEAR[id].mag, 0, 1)
    meter.geometry.setDrawRange(0, Math.ceil(fraction * 5) * (meter.geometry.index.count / 5))
    const speed = clamp(state.speed ?? 0, 0, 6)
    const timing = state.reloadTime || GEAR[id].reload
    const reload = state.reload > 0 ? clamp(1 - state.reload / timing, 0, 1) : 0
    const lift = toggle(reload, 0, 0.28, 0.76, 1)
    const grab = toggle(reload, 0.057, 0.244, 0.776, 0.966)
    const release = toggle(reload, 0.25, 0.462, 0.56, 0.752)
    const progress = clamp(state.interact ?? 0, 0, 1)
    // A 30 Hz snapshot can be shown several times between packets. Advance
    // feedback on the display clock without retriggering the same event.
    const snapshotAge = Math.max(0, state.fireAge ?? 10)
    if (newOwner || changed || state.lastShot !== lastShot || snapshotAge < previousAge) {
      age = snapshotAge
    } else {
      age = Math.max(snapshotAge, age + step)
    }
    lastShot = state.lastShot
    previousAge = snapshotAge
    const impulse = age < 0.27 ? (1 - Math.exp(-125 * age)) * Math.exp(-20 * age) * launch[id] : 0
    const pulse = age < 0.09 ? 1 - age / 0.09 : 0
    const small = id === 'pulse'
    const team = state.team === 'b' ? 'b' : 'a'
    const arm = sleeves[team]
    sleeves.a.left.visible = sleeves.a.right.visible = team === 'a'
    sleeves.b.left.visible = sleeves.b.right.visible = team === 'b'
    draw = Math.max(0, draw - step * 3.6)
    link = damp(link, progress > 0 ? 1 : 0, 14, step)
    focus = damp(focus, state.aim && !progress && !reload ? 1 : 0, 17, step)
    motion = damp(motion, Math.min(1, speed / 5.4), 11, step)
    lean = damp(lean, state.crouch ? 1 : 0, 10, step)
    horizontal = damp(horizontal, clamp(state.swayX ?? 0, -0.059, 0.059), 12, step)
    vertical = damp(vertical, clamp(state.swayY ?? 0, -0.052, 0.052), 12, step)
    stride += step * (5.8 + speed * 1.3) * Math.min(1, speed * 2)

    // Hands lag the body across a jump. On landing the impulse depends on
    // the actual downward velocity and relaxes independently of camera bob.
    const airborneNow = state.grounded === false
    if (airborne && !airborneNow) {
      strength = clamp(-falling * 0.006, 0, 0.035)
      landing = drift = 0
    }
    airborne = airborneNow
    falling = airborne ? clamp(state.vy ?? 0, -8, 8) : 0
    drift = damp(drift, -0.0043 * falling, 15, step)
    landing += step
    const settle = landing < 0.65 ? strength * Math.sin(landing * 25) * Math.exp(-10.3 * landing) : 0
    const yaw = state.yaw ?? 0
    const sideSpeed = (state.vx ?? 0) * Math.cos(yaw) - (state.vz ?? 0) * Math.sin(yaw)
    lateral = damp(lateral, clamp(sideSpeed, -6, 6), 10, step)
    const free = 1 - focus
    const suspension = (drift - settle) * free
    const shift = lateral * free
    const lockIn = toggle(reload, 0.71, 0.752, 0.758, 0.815)
    const roll = motion * Math.sin(stride) * free
    const bob = motion * Math.cos(stride * 2) * free
    const breath = (1 - 0.62 * motion) * Math.sin(time * 2.63) * free
    const lowering = smoothstep(draw, 0, 1)
    const recoil = impulse * (1 - focus * 0.53)
    const span = clamp(camera.aspect / (16 / 9), 0.58, 1.06)
    const side = (small ? 0.164 : 0.201) * span

    mount.position.set(
      free * (side + horizontal * 0.37 + lean * 0.006) + 0.0028 * shift + 0.013 * roll - 0.081 * lift + 0.125 * link,
      lerp(small ? -0.187 : -0.234, -spec.lens * kitScale.y, focus) + 0.0027 * breath + 0.008 * bob +
        0.014 * recoil + suspension + 0.009 * lockIn + vertical * 0.3 * free + 0.009 * lean * free - 0.286 * lowering - 0.308 * link + 0.042 * lift,
      lerp(small ? -0.506 : -0.571, small ? -0.475 : -0.57, focus) +
        0.057 * recoil + 0.044 * lift + 0.067 * lowering + 0.013 * motion * free + 0.015 * link
    )
    mount.rotation.set(
      free * ((small ? 0.072 : 0.105) + vertical * 0.58 + 0.005 * breath) + 0.008 * bob +
        0.098 * recoil + suspension * 0.75 - lockIn * 0.021 - 0.341 * lowering - 0.46 * link + 0.22 * lift,
      free * (0.19 * span + horizontal * 0.81) + 0.011 * roll + 0.01 * recoil + 0.33 * lift - 0.17 * lowering,
      -0.024 * free - 0.0041 * shift - 0.024 * roll - 0.024 * recoil - lift * 0.83 + 0.39 * lowering - 0.28 * link,
      'YXZ'
    )

    flash.visible = pulse > 0
    if (flash.visible) {
      flash.scale.setScalar(0.98 + (1 - pulse) * 0.88)
      flash.rotation.z = time * 23
      flash.children[0].material.opacity = pulse * 0.85
    }
    meter.visible = release < 0.2
    cell.position.copy(dock)
    cell.position.y -= 0.255 * release
    cell.position.x -= 0.043 * release
    cell.position.z += 0.113 * release
    cell.rotation.x = -0.32 * release

    // The support hand follows the cell through the complete exchange, then
    // rotates palm-out to expose the linking terminal during objective play.
    support.position.set(small ? -0.006 : -0.002, small ? -0.074 : -0.048, small ? -0.023 : -0.227)
    temp.copy(cell.position)
    temp.y -= 0.023
    support.position.lerp(temp, grab).multiply(kitScale).applyQuaternion(mount.quaternion).add(mount.position)
    support.quaternion.copy(mount.quaternion)
    support.rotateX(-0.32 * release)
    if (link > 0.001) {
      terminalPosition.y = -0.145 + Math.sin(time * 4.2) * 0.005
      terminalRotation.setFromEuler(angles.set(0.02, 1.37, -0.129 + Math.sin(time * 1.8) * 0.047, 'YXZ'))
      support.position.lerp(terminalPosition, link)
      support.quaternion.slerp(terminalRotation, link)
    }
    terminal.panel.visible = link > 0.03
    if (terminal.panel.visible) {
      terminal.panel.scale.setScalar(Math.max(0.01, link))
      terminal.fill.scale.z = Math.max(0.001, progress)
    }

    leftWrist.set(-0.102, -0.036, 0.066).multiply(support.scale).applyQuaternion(support.quaternion).add(support.position)
    rightWrist.set(0.056, -0.026, 0.1).add(grip.position).multiply(mount.scale).applyQuaternion(mount.quaternion).add(mount.position)
    leftElbow.set(-0.244 - 0.054 * link, -0.446, small ? -0.225 : -0.337)
    alignSleeve(arm.left, leftWrist, leftElbow, up, temp)
    alignSleeve(arm.right, rightWrist, rightElbow, up, temp)
  }

  function dispose() {
    group.removeFromParent()
    // Rigid kit is cached and shared across all players. Only the animated
    // flashes and the personally owned terminal have unique GPU geometry.
    for (const { flash, meter } of rack.values()) {
      meter.geometry.dispose()
      flash.children[0].material.dispose()
      for (const child of flash.children) child.geometry.dispose()
    }
    terminal.panel.traverse(child => {
      if (child instanceof THREE.Mesh) child.geometry.dispose()
    })
  }

  update({ gun: 'pulse' }, 0)
  return { group, update, dispose }
}
