// Lit storm lanterns: the hand-held model and the ones the crew throws.
// createLamps(scene) -> { launch(from, to, seconds, tag), update(dt) -> arrived[], hold(position, power), catch(eye, dir, window), reset() }
// Three flying lamps and their lights exist from the start, so nothing recompiles mid-fight.
import * as THREE from 'three'

const ARC = .9, CATCH_ANGLE = 12 * Math.PI / 180
const iron = new THREE.MeshStandardMaterial({ color: 0x2b2a27, roughness: .5, metalness: .8 })
const brass = new THREE.MeshStandardMaterial({ color: 0x7d5a24, roughness: .38, metalness: .9 })
const glass = new THREE.MeshStandardMaterial({ color: 0x5a3a18, emissive: 0xff9a3c, emissiveIntensity: 2.2, roughness: .08, transparent: true, opacity: .85 })
const wick = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 5, 1.6) })
const lathe = points => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 16)
// Origin = the top of the bail handle, where a fist holds it.
/** @type {[THREE.BufferGeometry, THREE.Material][]} */
const parts = [
  [lathe([[0, -.33], [.082, -.33], [.088, -.315], [.088, -.29], [.05, -.27], [.045, -.255]]), brass],
  [lathe([[.043, -.258], [.064, -.215], [.066, -.17], [.042, -.125]]), glass],
  [lathe([[.047, -.13], [.062, -.118], [.03, -.095], [.034, -.075], [.006, -.068], [0, -.068]]), iron],
  [new THREE.SphereGeometry(.014, 8, 6).scale(1, 2, 1).translate(0, -.2, 0), wick],
  [new THREE.TorusGeometry(.07, .0045, 5, 20, Math.PI).translate(0, -.07, 0), iron],
  [new THREE.TorusGeometry(.076, .004, 5, 24).rotateX(Math.PI / 2).translate(0, -.19, 0), iron],
  ...[0, 1, 2, 3].map(i => /** @type {[THREE.BufferGeometry, THREE.Material]} */ ([new THREE.TorusGeometry(.076, .004, 5, 12, Math.PI * .72).rotateZ(-Math.PI * .36).scale(1, 1.05, 1)
    .translate(0, -.19, 0).rotateY(i * Math.PI / 2 + Math.PI / 4), iron]))
]

export function makeLantern() {
  const lamp = new THREE.Group()
  lamp.name = 'Lantern'
  for (const [geometry, material] of parts) lamp.add(new THREE.Mesh(geometry, material))
  return lamp
}

export function createLamps(scene) {
  const to = new THREE.Vector3(), aim = new THREE.Vector3()
  const pool = [0, 1, 2].map(() => {
    const group = makeLantern()
    const light = new THREE.PointLight(0xff9440, 0, 7, 1.8)
    group.visible = false
    scene.add(group, light)
    return { group, light, from: new THREE.Vector3(), to: new THREE.Vector3(), t: 0, seconds: 1.4, live: false, tag: /** @type {string | undefined} */ (undefined) }
  })
  const drop = lamp => { lamp.live = lamp.group.visible = false; lamp.light.intensity = 0 }
  function place(lamp) {
    const u = lamp.t / lamp.seconds
    lamp.group.position.lerpVectors(lamp.from, lamp.to, u)
    lamp.group.position.y += ARC * 4 * u * Math.max(0, 1 - u)
    lamp.group.rotation.set(u * 2.5, 0, Math.sin(u * 7) * .5)
    lamp.light.position.copy(lamp.group.position)
  }
  return {
    launch(from, target, seconds = 1.4, tag = undefined) {
      const lamp = pool.find(l => !l.live)
      if (!lamp) return false
      lamp.from.copy(from); lamp.to.copy(target)
      lamp.tag = tag
      lamp.seconds = seconds; lamp.t = 0
      lamp.live = lamp.group.visible = true
      lamp.light.intensity = 3
      place(lamp)
      return true
    },
    // Lamps that reached the player this frame, each with the point it was thrown from.
    update(dt) {
      const arrived = []
      for (const lamp of pool) {
        if (!lamp.live) { lamp.light.intensity = 0; continue }
        lamp.t += dt
        if (lamp.t >= lamp.seconds) { arrived.push({ from: lamp.from.clone(), at: lamp.group.position.clone(), tag: lamp.tag }); drop(lamp) } else place(lamp)
      }
      return arrived
    },
    // A fist closing: true if a lamp is within `window` seconds and 12 degrees of the hand's aim. It is gone from the air.
    catch(eye, dir, window = .3) {
      for (const lamp of pool) {
        if (!lamp.live || lamp.seconds - lamp.t > window + .02) continue
        to.subVectors(lamp.group.position, eye)
        if (to.angleTo(aim.copy(dir)) > CATCH_ANGLE) continue
        drop(lamp)
        return lamp
      }
      return null
    },
    // Lend an idle light to a lamp that is in someone's hand or lying in the street. Call after update().
    hold(position, power) {
      const lamp = pool.find(l => !l.live && !l.light.intensity)
      if (!lamp) return
      lamp.light.intensity = power
      lamp.light.position.copy(position)
    },
    flying: () => pool.filter(l => l.live),
    reset() { pool.forEach(drop) }
  }
}
