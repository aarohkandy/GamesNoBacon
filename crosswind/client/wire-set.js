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
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { loadWireParts } from './wire-set-parts.js'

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
