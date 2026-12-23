// THE WIRE SET: the walnut signal-corps set the Strikers plant at A or B.
// For crosswind-fight (effects.js / render.js). This replaces createSensor() and
// its ring, halo sprite and floating countdown. Nothing here shows a number.
//
//   import { createWireSet, WIRE_POLE_HEIGHT } from './wire-set.js'
//   const wire = createWireSet(root)                  // once at load, so it compiles with the scene
//   const out = wire.update(game.device, dt, extra)   // every frame; game.device may be null
//
// device: { x, z, y?, site, remaining } exactly as shared/game.js has it (null hides the set).
// extra, all optional:
//   yaw      which way the key faces (radians). Default: kept from the first frame it appears.
//   total    seconds on a fresh set (RULES.signal), for how hurried the key gets. Default 40.
//   planting 0..1 while a Striker is still setting it down. Pass device = {x, z, site} then.
//   cutting  0..1 while a Company player is cutting the wire.
//   outcome  'sent' (the wire got through) or 'cut' (severed). Pass it, with the last device, after it ends.
//   floor    height of the ground under it; default device.y or 0.
//   ceiling  height above the floor that the mast must stay under; default 3.0 (indoors is fine).
// out: { tap, urgent, lamp: Vector3 }. tap is true on the frame the Morse key strikes, for a click
// sound; lamp is the world position of the valve, if you want a light or a sound source there.
import * as THREE from 'three'
import { assets, whenLoaded } from './weapon-assets.js'

export const WIRE_POLE_HEIGHT = 3

export function createWireSet(parent) {
  const group = new THREE.Group()
  group.name = 'Wire set'
  group.visible = false
  parent.add(group)
  const parts = loadWireParts(group)
  const lamp = new THREE.Vector3()
  const out = { tap: false, urgent: false, lamp }
  let shown = false, clock = 0, wait = 0, press = 1, fade = 1, heading = 0

  function update(device, dt, extra = {}) {
    out.tap = false
    out.urgent = false
    if (!device) {
      group.visible = shown = false
      return out
    }
    const step = Math.min(0.1, Math.max(0, dt))
    clock += step
    const floor = extra.floor ?? device.y ?? 0
    if (!shown) {
      shown = true
      group.visible = true
      heading = extra.yaw ?? 0
      wait = 0.4
      fade = 1
    }
    group.position.set(device.x, floor, device.z)
    group.rotation.y = extra.yaw ?? heading

    const planting = extra.planting
    const cutting = extra.cutting ?? 0
    const outcome = extra.outcome
    const total = extra.total ?? 40
    const left = Math.max(0, device.remaining ?? total)
    const hurry = 1 - Math.min(1, left / total)
    out.urgent = !outcome && planting === undefined && left <= 8

    // The mast goes up and the wire is run out while the set is being planted.
    const raised = planting === undefined ? 1 : THREE.MathUtils.smoothstep(planting, 0.15, 0.95)
    parts.raise(raised, extra.ceiling ?? WIRE_POLE_HEIGHT)
    parts.open(planting === undefined ? 1 : THREE.MathUtils.smoothstep(planting, 0, 0.35))
    parts.sever(outcome === 'cut' ? 1 : 0, cutting, clock)

    // The key: an uneven hand sending, faster as time runs out.
    const sending = planting === undefined && !outcome
    if (sending) {
      wait -= step
      if (wait <= 0) {
        press = 0
        out.tap = true
        const gap = THREE.MathUtils.lerp(0.62, 0.17, hurry)
        // Dots, dashes and letter spaces, from a fixed pattern so it never sounds random.
        const rhythm = [1, 1, 2.2, 1, 3, 1.4, 1, 1, 2.6]
        wait = gap * rhythm[Math.floor(clock * 7) % rhythm.length]
      }
    }
    press += step
    parts.key(press < 0.09 ? Math.sin(Math.PI * press / 0.09) : 0)

    // One valve: a filament that answers every stroke, and dies with the wire.
    fade = THREE.MathUtils.damp(fade, outcome === 'cut' ? 0 : 1, 5, step)
    const flicker = 0.9 + 0.07 * Math.sin(clock * 31) * Math.sin(clock * 13.7)
    const beat = Math.exp(-press * 14)
    const warmth = planting === undefined ? 1 : THREE.MathUtils.smoothstep(planting, 0.5, 1)
    parts.valve(fade * warmth * flicker * (0.55 + 0.6 * beat + (out.urgent ? 0.35 * Math.max(0, Math.sin(clock * 12)) : 0))
      + (outcome === 'sent' ? 0.5 : 0))
    parts.lampWorld(lamp)
    return out
  }

  function dispose() {
    group.removeFromParent()
    parts.dispose()
  }

  return { group, update, dispose }
}

// Where things stand, in metres from the middle of the crate. The set's face is +Z.
const FOOT = new THREE.Vector3(-0.8, 0, -0.42)
const TERMINAL = new THREE.Vector3(-0.3, 0.5, -0.06)
const PEG = new THREE.Vector3(-1.45, 0.02, -0.8)
const BULB = new THREE.Vector3(0.07, 0.53, -0.06)
const LINKS = 28

// The scanned set, key, crate and aerial foot (public/fp/wire.glb), plus the sectional mast,
// the wire and the one valve. Everything exists from the start so it compiles at load.
function loadWireParts(group) {
  const made = []
  const keep = thing => (made.push(thing), thing)
  const steel = keep(new THREE.MeshStandardMaterial({ color: 0x2c2f2c, metalness: 0.75, roughness: 0.48 }))
  const brass = keep(new THREE.MeshStandardMaterial({ color: 0x9a7438, metalness: 0.9, roughness: 0.36 }))
  const china = keep(new THREE.MeshStandardMaterial({ color: 0xd8d2bd, roughness: 0.22 }))
  const rubber = keep(new THREE.MeshStandardMaterial({ color: 0x171512, roughness: 0.62 }))
  const glass = keep(new THREE.MeshStandardMaterial({ color: 0xbfa987, roughness: 0.08, transparent: true, opacity: 0.22, depthWrite: false }))
  const filament = keep(new THREE.MeshStandardMaterial({ color: 0x120804, emissive: 0xff8a2a, emissiveIntensity: 2 }))
  const add = (geometry, material, parent = group) => {
    const mesh = new THREE.Mesh(keep(geometry), material)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  // The mast: a tube that telescopes up out of the foot, with a brass collar at each joint.
  const mast = add(new THREE.CylinderGeometry(0.011, 0.017, 1, 10).translate(0, 0.5, 0), steel)
  mast.position.copy(FOOT).setY(0.5)
  const collarShape = new THREE.CylinderGeometry(0.022, 0.022, 0.05, 12)
  const collars = [0.25, 0.5, 0.75].map(at => ({ at, mesh: add(collarShape, brass) }))
  const insulator = add(new THREE.LatheGeometry([[0, 0], [0.026, 0.004], [0.017, 0.022], [0.032, 0.04], [0.019, 0.058], [0.03, 0.074], [0.008, 0.1], [0, 0.1]].map(p => new THREE.Vector2(...p)), 14), china)

  // Wire: short straight links laid along a hanging curve, so it can sag, shake and part.
  const link = keep(new THREE.CylinderGeometry(0.0055, 0.0055, 1, 5).translate(0, 0.5, 0))
  const wire = new THREE.InstancedMesh(link, rubber, LINKS * 2)
  wire.frustumCulled = false
  wire.castShadow = true
  group.add(wire)

  const bulb = new THREE.Group()
  bulb.position.copy(BULB)
  group.add(bulb)
  add(new THREE.CylinderGeometry(0.026, 0.028, 0.022, 16).translate(0, 0.011, 0), brass, bulb)
  add(new THREE.CapsuleGeometry(0.019, 0.04, 4, 14).translate(0, 0.055, 0), glass, bulb).castShadow = false
  add(new THREE.CapsuleGeometry(0.0045, 0.026, 3, 8).translate(0, 0.05, 0), filament, bulb).castShadow = false

  const model = new THREE.Group()
  group.add(model)
  let set, arm
  whenLoaded(() => {
    const part = name => {
      const copy = assets.wire.getObjectByName(name).clone()
      copy.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true })
      model.add(copy)
      return copy
    }
    part('crate')
    part('keybase')
    set = part('set')
    arm = part('keyarm')
    part('foot').position.copy(FOOT)
  })

  const top = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), point = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0), along = new THREE.Vector3(), turn = new THREE.Quaternion()
  const size = new THREE.Vector3(1, 1, 1), matrix = new THREE.Matrix4()
  let parted = 0, shake = 0, time = 0

  // A point on a hanging span from `from` to `to`.
  const hang = (out, from, to, t, sag) => {
    out.lerpVectors(from, to, t)
    out.y = Math.max(0.01, out.y - sag * 4 * t * (1 - t))
    return out
  }
  function span(first, from, to, sag, jitter) {
    for (let i = 0; i < LINKS; i++) {
      hang(a, from, to, i / LINKS, sag)
      hang(b, from, to, (i + 1) / LINKS, sag)
      if (jitter) {
        a.x += jitter * Math.sin(i * 2.1 + time * 47) * Math.sin(Math.PI * i / LINKS)
        b.x += jitter * Math.sin((i + 1) * 2.1 + time * 47) * Math.sin(Math.PI * (i + 1) / LINKS)
      }
      along.subVectors(b, a)
      size.y = along.length()
      turn.setFromUnitVectors(up, along.normalize())
      wire.setMatrixAt(first + i, matrix.compose(a, turn, size))
    }
  }
  const loose = new THREE.Vector3()
  function lay() {
    if (parted) {
      // Cut near the middle: one end drops from the set, the other swings down the mast.
      span(0, TERMINAL, loose.set(-0.62, 0.01, 0.28), 0.04, 0)
      span(LINKS, top, loose.set(FOOT.x + 0.1, Math.max(0.3, top.y - 1.9), FOOT.z + 0.16), -0.08, 0)
    } else {
      span(0, TERMINAL, top, 0.16, shake)
      span(LINKS, top, PEG, 0.05, 0)
    }
    wire.instanceMatrix.needsUpdate = true
  }

  return {
    raise(raised, ceiling) {
      const height = THREE.MathUtils.lerp(0.75, Math.max(0.9, Math.min(WIRE_POLE_HEIGHT, ceiling)), raised)
      mast.scale.y = height - mast.position.y
      for (const c of collars) c.mesh.position.set(FOOT.x, mast.position.y + mast.scale.y * c.at, FOOT.z)
      top.set(FOOT.x, height, FOOT.z)
      insulator.position.copy(top)
      top.y += 0.06
    },
    // The set is lowered onto its crate as the planting starts.
    open(k) {
      if (set) set.position.y = (1 - k) * 0.22
      bulb.position.y = BULB.y + (1 - k) * 0.22
    },
    sever(done, cutting, clock) {
      time = clock
      parted = done
      shake = cutting > 0 && cutting < 1 ? 0.012 + 0.02 * cutting : 0
      lay()
    },
    key(press) { if (arm) arm.rotation.x = press * 0.11 },
    valve(intensity) { filament.emissiveIntensity = intensity * 7 },
    lampWorld(out) { return bulb.localToWorld(out.copy(point.set(0, 0.05, 0))) },
    dispose() {
      wire.dispose()
      for (const thing of made) thing.dispose()
    }
  }
}
