// Blackwater first person: the period gun, gloved hands and sleeves, with
// recoil, bolt cycle, magazine change, flash, smoke and ejected brass.
import * as THREE from 'three'
import { GEAR } from '../shared/gear.js'
import { createFlashGate } from './flash.js'
import { Build, createPeriodGun, COACH_HINGE } from './weapon-guns.js'
import { createHands, createHandset, createSleeve } from './weapon-hands.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const window4 = (x, a, b, c, d) => smoothstep(x, a, b) * (1 - smoothstep(x, c, d))
const zAxis = new THREE.Vector3(0, 0, 1)

// hip: carried position. eye: rear sight distance when aiming. kick: metres
// back, radians up, decay. grip: firing hand [y, z]. fore: [z, underside,
// half width, finger top]. magHand: support hand travel to the magazine.
const poses = {
  pulse: { hip: [0.15, -0.135, -0.62], eye: 0.45, oneHand: true, kick: [0.035, 0.17, 15], travel: 0.034, grip: [-0.068, 0.103], magHand: [0.035, -0.07, 0.03] },
  gust: { hip: [0.19, -0.2, -0.63], eye: 0.33, kick: [0.022, 0.05, 20], travel: 0.045, grip: [-0.07, 0.115], fore: [-0.2, -0.042, 0.023, 0.006], magHand: [0, -0.15, 0.15] },
  vector: { hip: [0.2, -0.215, -0.63], eye: 0.37, kick: [0.036, 0.075, 17], travel: 0.048, grip: [-0.068, 0.118], fore: [-0.23, -0.022, 0.025, 0.026], magHand: [0, -0.15, 0.17] },
  prism: { hip: [0.2, -0.22, -0.64], eye: 0.2, kick: [0.085, 0.16, 8], travel: 0, grip: [-0.055, 0.14], fore: [-0.24, -0.03, 0.024, 0.02], magHand: [0, -0.055, 0.22] },
  coach: { hip: [0.2, -0.21, -0.63], eye: 0.3, kick: [0.1, 0.2, 8], travel: 0, grip: [-0.052, 0.138], fore: [-0.23, -0.024, 0.027, 0.012], magHand: [0, 0.02, 0.16] },
}

function alphaTexture(size, paint) {
  const pixels = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const [r, g, b, a] = paint((x + 0.5) / size * 2 - 1, (y + 0.5) / size * 2 - 1)
    pixels.set([r, g, b, clamp(a, 0, 1) * 255], (y * size + x) * 4)
  }
  const t = new THREE.DataTexture(pixels, size, size)
  t.magFilter = t.minFilter = THREE.LinearFilter
  t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
}

// Ragged star of burning gas seen down the barrel, and a tongue seen side on.
export function flashTextures() {
  const hot = k => [255, 160 + 95 * k, 60 + 180 * k * k]
  return {
    star: alphaTexture(128, (x, y) => {
      const a = Math.atan2(y, x), d = Math.hypot(x, y)
      const reach = 0.42 + 0.3 * Math.max(0, Math.sin(a * 3 + 1)) ** 4 + 0.22 * Math.max(0, Math.sin(a * 7)) ** 6
      const k = clamp(1 - d / reach, 0, 1)
      return [...hot(k), k * 1.7]
    }),
    tongue: alphaTexture(128, (x, y) => {
      const t = (x + 1) / 2
      const width = 0.55 * Math.sin(Math.PI * Math.min(1, t * 1.15) ** 0.6) * (1 - 0.6 * t) * (1 + 0.25 * Math.sin(t * 23))
      const k = clamp(1 - Math.abs(y) / Math.max(0.02, width), 0, 1) * (1 - t * t)
      return [...hot(k), k * 1.5]
    }),
  }
}

export function puffTexture() {
  return alphaTexture(64, (x, y) => {
    const d = Math.hypot(x, y)
    const churn = 0.75 + 0.25 * Math.sin(x * 9 + 3 * Math.sin(y * 7)) * Math.cos(y * 11 + x * 4)
    return [255, 255, 255, (1 - smoothstep(d, 0.1, 1)) * churn]
  })
}

function muzzleFlash() {
  const { star, tongue } = flashTextures()
  const additive = map => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false })
  const group = new THREE.Group()
  group.name = 'muzzleFlash'
  const front = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), additive(star))
  const side = additive(tongue)
  for (const roll of [0, Math.PI / 2]) {
    const geometry = new THREE.PlaneGeometry(0.4, 0.17)
    geometry.translate(0.2, 0, 0)
    geometry.rotateY(Math.PI / 2)
    geometry.rotateZ(roll)
    group.add(new THREE.Mesh(geometry, side))
  }
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.75), additive(puffTexture()))
  halo.material.color.setRGB(1, 0.42, 0.12)
  halo.material.opacity = 0.35
  group.add(front, halo)
  group.visible = false
  return group
}

// Looking through the brass telescope: black surround, soft rim, post reticle.
function scopeView() {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: { opacity: { value: 0 } },
    vertexShader: 'varying vec2 p; void main(){ p = position.xy / .0697; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform float opacity; varying vec2 p;
      void main(){
        float d = length(p);
        float dark = smoothstep(.8, 1.0, d);
        vec3 c = vec3(.012,.01,.009);
        float post = (1. - smoothstep(.009,.014,abs(p.x))) * step(p.y,-.07);
        float bars = (1. - smoothstep(.006,.01,abs(p.y))) * step(.16,abs(p.x));
        float rim = smoothstep(1.015,1.03,d) * (1. - smoothstep(1.045,1.09,d));
        c += vec3(.16,.11,.05) * rim;
        c += vec3(.02,.045,.06) * smoothstep(.6,.98,d) * (1. - smoothstep(.98,1.,d));
        gl_FragColor = vec4(c, max(dark, max(post,bars)*.92) * opacity);
      }`,
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.2), material)
  mesh.position.z = -0.1
  mesh.renderOrder = 10
  mesh.frustumCulled = false
  mesh.visible = false
  return mesh
}

export function casingGeometry(length = 0.028, radius = 0.0056) {
  const b = new Build()
  b.turn('brass', [[0, 0], [0, radius * 1.1], [0.002, radius * 1.1], [0.0025, radius], [length * 0.7, radius], [length * 0.8, radius * 0.78], [length, radius * 0.78], [length, 0.001]], 0, 0, 10)
  return /** @type {THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>} */ (b.build('casing').children[0])
}

export function createPeriodView(camera) {
  const group = new THREE.Group()
  group.name = 'First person'
  camera.add(group)
  const mount = new THREE.Group()
  mount.name = 'Carry'
  group.add(mount)
  const rightHand = new THREE.Group(), leftHand = new THREE.Group()
  group.add(rightHand, leftHand)
  const rightArm = createSleeve(), leftArm = createSleeve()
  group.add(rightArm, leftArm)
  const flash = muzzleFlash()
  const front = flash.children.at(-2)
  const gate = createFlashGate()
  let glaring = false, clock = 0
  const glare = new THREE.PointLight(0xffa451, 0, 2.2, 2)
  group.add(glare)
  // Cold sky from above left and fire bounce from below keep the steel legible.
  const edge = new THREE.PointLight(0xa9c4ff, 0.8, 3, 2)
  edge.position.set(-0.45, 0.25, -0.55)
  const bounce = new THREE.PointLight(0xffc486, 0.2, 3, 2)
  bounce.position.set(0.55, -0.05, -0.75)
  // A soft key over the shoulder models the knuckles and the receiver flats.
  const key = new THREE.PointLight(0xd6dcf5, 0.6, 2, 2)
  key.position.set(-0.12, 0.2, -0.08)
  group.add(edge, bounce, key)
  const scope = scopeView()
  group.add(scope)
  const signal = createHandset()
  group.add(signal.panel)
  const rack = new Map()

  const casingSource = casingGeometry()
  const hot = casingSource.material.clone()
  hot.emissive.setHex(0x4a2e0a)
  const casings = new THREE.InstancedMesh(casingSource.geometry, hot, 12)
  casings.frustumCulled = false
  group.add(casings)
  const shells = Array.from({ length: 12 }, () => ({ age: 9, position: new THREE.Vector3(), velocity: new THREE.Vector3(), spin: new THREE.Euler(), rate: 0 }))
  let nextShell = 0

  const haze = puffTexture()
  const wisps = Array.from({ length: 14 }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: haze, color: 0x9a9690, transparent: true, depthWrite: false, opacity: 0 }))
    sprite.visible = false
    group.add(sprite)
    return { sprite, age: 9, velocity: new THREE.Vector3(), strength: 0 }
  })
  let nextWisp = 0

  const dummy = new THREE.Object3D()
  const temp = new THREE.Vector3(), port = new THREE.Vector3(), elbow = new THREE.Vector3()
  const linkTurn = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, 0.35, 0.1))
  let time = 0, stride = 0, motion = 0, focus = 0, draw = 1, link = 0
  let horizontal = 0, vertical = 0, lateral = 0, drift = 0, falling = 0, airborne = false, landing = 1, strength = 0
  let warm = 4, activeId, current, lastOwner, lastShot, previousAge = 10, age = 10, ejected = true, heat = 0

  function equip(id) {
    if (current) {
      current.gun.model.visible = false
      rightHand.remove(current.hands.right.mesh)
      leftHand.remove(current.hands.left.mesh)
    }
    if (!rack.has(id)) {
      const gun = createPeriodGun(id)
      mount.add(gun.model)
      rack.set(id, { gun, hands: createHands(id, poses[id]), pose: poses[id] })
    }
    current = rack.get(id)
    current.gun.model.visible = true
    current.gun.model.add(flash)
    flash.position.fromArray(current.gun.muzzle)
    rightHand.add(current.hands.right.mesh)
    leftHand.add(current.hands.left.mesh)
    draw = activeId ? 1 : 0
    activeId = id
  }

  function eject(gun) {
    const shell = shells[nextShell++ % shells.length]
    shell.age = 0
    shell.position.fromArray(gun.port).applyQuaternion(mount.quaternion).add(mount.position)
    shell.velocity.set(0.75 + Math.random() * 0.35, 0.55 + Math.random() * 0.3, 0.05 + Math.random() * 0.25)
    shell.spin.set(Math.PI / 2, Math.random(), 0)
    shell.rate = 14 + Math.random() * 16
  }

  function smoke(gun, amount) {
    const wisp = wisps[nextWisp++ % wisps.length]
    wisp.age = 0
    wisp.strength = amount
    wisp.sprite.position.fromArray(gun.muzzle).applyQuaternion(mount.quaternion).add(mount.position)
    wisp.velocity.set((Math.random() - 0.5) * 0.05, 0.07 + Math.random() * 0.05, -0.12 - Math.random() * 0.08)
    wisp.sprite.material.rotation = Math.random() * 6
  }

  // Wrist rides on the gun; the elbow stays with the body.
  // With `from` the three numbers are the way to the elbow; without, where it is.
  function dress(arm, hand, wrist, ex, ey, ez, from) {
    arm.position.copy(wrist).applyQuaternion(hand.quaternion).add(hand.position)
    elbow.set(ex, ey, ez)
    if (!from) elbow.sub(arm.position)
    elbow.normalize()
    arm.quaternion.setFromUnitVectors(zAxis, elbow)
  }

  function place(hand, x, y, z) {
    hand.quaternion.copy(mount.quaternion)
    hand.position.set(x, y, z).applyQuaternion(mount.quaternion).add(mount.position)
  }

  // Barrels and shells tip about the hinge pin; spent shells fly, fresh ones slide in.
  function breakOpen(gun, open, out) {
    const angle = -0.62 * open, [hy, hz] = COACH_HINGE
    const y = hy - (hy * Math.cos(angle) - hz * Math.sin(angle))
    const z = hz - (hy * Math.sin(angle) + hz * Math.cos(angle))
    for (const part of [gun.moving, gun.mag]) {
      part.rotation.set(angle, 0, 0)
      part.position.set(0, y, z)
    }
    // Slide along the tipped barrel axis, out of the breech and back.
    gun.mag.position.y -= Math.sin(angle) * 0.11 * out
    gun.mag.position.z += Math.cos(angle) * 0.11 * out
    if (open > 0.8 && !ejected) { eject(gun); eject(gun); ejected = true }
    if (!open) ejected = false
  }

  function update(state, dt) {
    const step = clamp(dt, 0, 0.1)
    clock += step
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
    const { gun, hands, pose } = current
    const team = state.team === 'b' ? 'b' : 'a'
    rightArm.userData.team(team)
    leftArm.userData.team(team)

    const speed = clamp(state.speed ?? 0, 0, 6)
    const timing = state.reloadTime || GEAR[id].reload
    const reload = state.reload > 0 ? clamp(1 - state.reload / timing, 0, 1) : 0
    const progress = clamp(state.interact ?? 0, 0, 1)
    const snapshotAge = Math.max(0, state.fireAge ?? 10)
    const restarted = newOwner || changed || state.lastShot !== lastShot || snapshotAge < previousAge
    const before = age
    age = restarted ? snapshotAge : Math.max(snapshotAge, age + step)
    const fired = restarted && age < 0.12 && !changed
    lastShot = state.lastShot
    previousAge = snapshotAge
    heat = Math.max(0, heat - step * 2.2)

    draw = Math.max(0, draw - step * 3.2)
    link = damp(link, progress > 0 ? 1 : 0, 12, step)
    focus = damp(focus, state.aim && !progress && !reload ? 1 : 0, 16, step)
    motion = damp(motion, Math.min(1, speed / 5.4), 9, step)
    horizontal = damp(horizontal, clamp(state.swayX ?? 0, -0.06, 0.06), 9, step)
    vertical = damp(vertical, clamp(state.swayY ?? 0, -0.052, 0.052), 9, step)
    stride += step * (5.8 + speed * 1.2) * Math.min(1, speed * 2)
    const airborneNow = state.grounded === false
    if (airborne && !airborneNow) {
      strength = clamp(-falling * 0.0065, 0, 0.04)
      landing = drift = 0
    }
    airborne = airborneNow
    falling = airborne ? clamp(state.vy ?? 0, -8, 8) : 0
    drift = damp(drift, -0.0045 * falling, 14, step)
    landing += step
    const settle = landing < 0.65 ? strength * Math.sin(landing * 22) * Math.exp(-9 * landing) : 0
    const yaw = state.yaw ?? 0
    lateral = damp(lateral, clamp((state.vx ?? 0) * Math.cos(yaw) - (state.vz ?? 0) * Math.sin(yaw), -6, 6), 8, step)

    const free = 1 - focus
    const roll = motion * Math.sin(stride) * free
    const bob = motion * Math.cos(stride * 2) * free
    const breath = (1 - 0.6 * motion) * Math.sin(time * 1.9) * free
    const lowering = smoothstep(draw, 0, 1)

    const [back, rise, decay] = pose.kick
    const punch = age < 0.6 ? (1 - Math.exp(-90 * age)) * Math.exp(-decay * age) * 1.25 : 0
    const twist = punch * Math.sin((state.lastShot ?? 0) * 91.7)
    const bolted = id === 'prism' && !reload
    const cycle = bolted ? 0 : age < 0.085 ? Math.sin(Math.PI * age / 0.085) : 0

    // Magazine change: tilt in, strip, fetch, seat, charge.
    const tilt = window4(reload, 0, 0.18, 0.82, 1)
    const reach = window4(reload, 0.06, 0.22, 0.68, 0.82)
    const out = window4(reload, 0.22, 0.4, 0.48, 0.66)
    const seat = window4(reload, 0.66, 0.7, 0.71, 0.8)
    const charge = window4(reload, 0.8, 0.86, 0.9, 0.96)

    const span = clamp(camera.aspect / (16 / 9), 0.6, 1.08)
    const [hx, hy, hz] = pose.hip
    mount.position.set(
      free * (hx * span + horizontal * 0.3 + 0.012 * roll + 0.002 * lateral) - 0.07 * tilt - 0.05 * link,
      lerp(hy, -gun.sight, focus) + 0.0026 * breath + 0.007 * bob + vertical * 0.3 * free + (drift - settle) * free
        + punch * back * 0.12 * free - 0.3 * lowering - 0.2 * link + 0.045 * tilt + 0.014 * seat,
      lerp(hz, -pose.eye - gun.rear, focus) + punch * back * (1 - focus * 0.35) + 0.07 * lowering + 0.012 * motion * free + 0.035 * tilt
    )
    mount.rotation.set(
      punch * rise * (1 - focus * 0.62) + free * (0.03 + vertical * 0.7 + 0.006 * breath) + 0.009 * bob
        + 0.3 * tilt - 0.6 * lowering - 0.55 * link + seat * 0.05,
      free * (0.085 * span + horizontal * 0.9) + 0.012 * roll + twist * 0.035 + 0.2 * tilt - 0.15 * lowering,
      free * -0.035 - 0.004 * lateral * free - 0.026 * roll + twist * 0.11 - 0.55 * tilt + 0.3 * lowering,
      'YXZ'
    )

    // Moving bolt or slide, and the bolt-action stroke on the long rifle.
    let lift = 0, draw2 = 0, handOn = 0
    if (bolted && age < 0.72) {
      handOn = window4(age, 0.14, 0.25, 0.57, 0.71)
      lift = window4(age, 0.24, 0.31, 0.52, 0.58)
      draw2 = window4(age, 0.3, 0.4, 0.43, 0.52)
      if (!ejected && age >= 0.38) { eject(gun); ejected = true }
    }
    if (id === 'prism' && reload) {
      lift = window4(reload, 0.02, 0.1, 0.86, 0.94)
      draw2 = window4(reload, 0.08, 0.18, 0.8, 0.9)
    }
    const dry = id === 'pulse' && state.ammo === 0 && !reload
    const stroke = id === 'prism' ? 0.075 * draw2
      : id === 'pulse' && reload ? pose.travel * (1 - smoothstep(reload, 0.83, 0.88))
      : dry ? pose.travel : pose.travel * Math.max(cycle, charge)
    const spin = 1.05 * lift
    gun.moving.rotation.z = spin
    gun.moving.position.set(0.038 * Math.sin(spin), 0.038 * (1 - Math.cos(spin)), stroke)

    gun.mag.position.set(-0.05 * out, -0.34 * out, 0.06 * out)
    gun.mag.rotation.set(-0.25 * out, 0, 0.5 * out)
    if (id === 'coach') breakOpen(gun, window4(reload, 0.05, 0.2, 0.76, 0.9), out)

    // Hands: the trigger hand works the bolt; the support hand swaps boxes.
    place(rightHand, 0.032 * handOn + 0.012 * lift, 0.072 * handOn + 0.024 * lift, -0.035 * handOn + stroke * handOn)
    const [mx, my, mz] = pose.magHand
    // A one-handed hold keeps the free hand low until it has work to do.
    const away = pose.oneHand ? 1 - reach : 0
    place(leftHand, mx * reach - 0.05 * out - 0.1 * away, my * reach - 0.34 * out - 0.32 * away, mz * reach + 0.06 * out + 0.08 * away)
    if (link > 0.001) {
      temp.set(-0.085, -0.105 + Math.sin(time * 4) * 0.003, -0.34)
      signal.panel.position.copy(temp)
      signal.panel.position.y -= 0.25 * (1 - link)
      signal.panel.quaternion.copy(linkTurn)
      temp.copy(signal.panel.position)
      temp.x -= 0.005
      temp.y -= 0.06
      if (pose.fore) temp.sub(port.set(0, pose.fore[1], pose.fore[0]).applyQuaternion(linkTurn))
      else temp.sub(port.set(-0.02, pose.grip[0], pose.grip[1]).applyQuaternion(linkTurn))
      leftHand.position.lerp(temp, link)
      leftHand.quaternion.slerp(linkTurn, link)
      signal.needle.rotation.z = lerp(0.9, -0.9, progress) + 0.03 * Math.sin(time * 23)
    }
    signal.panel.visible = link > 0.03
    // The lone firing arm reaches out far enough to show its armband.
    if (pose.oneHand) dress(rightArm, rightHand, hands.right.wrist, 0.37, -0.31, -0.2)
    else dress(rightArm, rightHand, hands.right.wrist, 0.36, -0.52, 0.02)
    // Support elbow down and out, so the forearm leaves the bottom of the view at once.
    dress(leftArm, leftHand, hands.left.wrist, -0.6 - 0.05 * reach, -0.65 - 0.15 * out, 0.45, true)

    const scoped = id === 'prism' ? smoothstep(focus, 0.82, 0.97) : 0
    scope.visible = scoped > 0.01
    scope.material.uniforms.opacity.value = scoped
    mount.visible = rightHand.visible = rightArm.visible = scoped < 0.6
    leftHand.visible = leftArm.visible = scoped < 0.6 && (!pose.oneHand || reload > 0.03 || link > 0.03)

    if (fired) {
      ejected = false
      heat = Math.min(1, heat + 0.3)
      smoke(gun, 0.14 + heat * 0.1)
      if (id !== 'prism' && id !== 'coach') eject(gun)
      flash.userData.roll = Math.random() * 6.28
      glaring = gate(clock)
      flash.userData.size = (id === 'coach' ? 1.8 : id === 'prism' ? 1.5 : id === 'pulse' ? 0.8 : 1) * (0.8 + Math.random() * 0.45)
    }
    flash.visible = age < 0.05 && before !== undefined && !scope.visible
    glare.intensity = 0
    if (age < 0.09) {
      const fade = 1 - age / 0.09
      flash.scale.setScalar(flash.userData.size ?? 1)
      // No two shots burn alike.
      flash.rotation.z = flash.userData.roll ?? 0
      front.scale.setScalar(0.75 + 0.5 * Math.abs(Math.sin((flash.userData.roll ?? 0) * 7)))
      glare.intensity = (glaring ? 3.4 : 0) * fade * (flash.userData.size ?? 1)
      glare.position.fromArray(gun.muzzle).applyQuaternion(mount.quaternion).add(mount.position)
      glare.position.y += 0.07
      glare.position.z += 0.1
    }
    // A thin thread keeps curling from a hot muzzle after a burst.
    if (heat > 0.45 && age > 0.12 && Math.floor(time * 14) !== Math.floor((time - step) * 14)) smoke(gun, 0.07 * heat)

    let live = 0
    for (const shell of shells) {
      shell.age += step
      if (shell.age > 0.75) continue
      shell.velocity.y -= 4.2 * step
      shell.position.addScaledVector(shell.velocity, step)
      shell.spin.x += shell.rate * step
      shell.spin.z += shell.rate * 0.4 * step
      dummy.position.copy(shell.position)
      dummy.rotation.copy(shell.spin)
      dummy.scale.setScalar(id === 'pulse' ? 0.72 : 1)
      dummy.updateMatrix()
      casings.setMatrixAt(live++, dummy.matrix)
    }
    casings.count = live
    casings.instanceMatrix.needsUpdate = true
    for (const wisp of wisps) {
      wisp.age += step
      wisp.sprite.visible = wisp.age < 1.1 && scoped < 0.5
      if (!wisp.sprite.visible) continue
      wisp.sprite.position.addScaledVector(wisp.velocity, step)
      wisp.velocity.multiplyScalar(Math.exp(-2.2 * step))
      wisp.velocity.y += 0.09 * step
      wisp.sprite.scale.setScalar(0.035 + wisp.age * 0.13)
      wisp.sprite.material.opacity = wisp.strength * (1 - wisp.age / 1.1) ** 2
    }
    // Draw every effect once, invisibly small, so the first shot of a match
    // does not stop to compile its shaders.
    if (warm > 0 && state.id !== undefined) {
      warm--
      flash.visible = scope.visible = signal.panel.visible = wisps[0].sprite.visible = true
      flash.scale.setScalar(1e-4)
      signal.panel.scale.setScalar(1e-4)
      wisps[0].sprite.material.opacity = 0
      dummy.scale.setScalar(0)
      dummy.updateMatrix()
      casings.setMatrixAt(live, dummy.matrix)
      casings.count = live + 1
      casings.instanceMatrix.needsUpdate = true
    } else signal.panel.scale.setScalar(1)
  }

  function dispose() {
    group.removeFromParent()
    casings.dispose()
    casingSource.geometry.dispose()
    hot.dispose()
    haze.dispose()
    for (const wisp of wisps) wisp.sprite.material.dispose()
    scope.geometry.dispose()
    scope.material.dispose()
    for (const part of /** @type {THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[]} */ (flash.children)) {
      part.geometry.dispose()
      part.material.map.dispose()
      part.material.dispose()
    }
  }

  update({ gun: 'pulse' }, 0)
  return { group, update, dispose }
}
