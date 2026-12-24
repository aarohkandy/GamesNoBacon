// The portrait light on close-ups: a soft key from the side the face is turned to, a shadow side and a
// light for hair and shoulders. (People themselves are the shared cast, kit/people.)
import * as THREE from 'three'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)

// `head` is the point between the eyes. lite: three lights and one 512 shadow, for faces that are not the close-up.
// Use with renderer exposure 1.15, scene.environmentIntensity .45, lens bloom { strength: .02, threshold: 1.2 }.
// Inside a warm lit set (the wheelhouse): intensity .9, color 0xd4deee, exposure .75, and dim the set's lamps to half
// for the close-up, or its tungsten paints the whole face orange.
export function createLookLight(parent, { head = V(0, 1.6, 0), facing = V(0, 0, 1), side = 1, intensity = 1, lite = false, shadows = true, color = 0xf0e4d4 } = {}) {
  const group = new THREE.Group(), spots = [], lamp = V()
  parent.add(group)
  const spot = (color, power, azimuth, distance, height, angle = .5, shadow = false) => {
    const l = new THREE.SpotLight(color, 0, 6, angle, 1, 2)
    if (shadow && shadows) {
      l.castShadow = true
      l.shadow.mapSize.setScalar(lite ? 512 : 1024)
      l.shadow.radius = lite ? 3 : 5
      l.shadow.bias = -.0002; l.shadow.normalBias = .004
      l.shadow.camera.near = .4; l.shadow.camera.far = 2.6
    }
    group.add(l, l.target)
    spots.push({ l, power, azimuth, distance, height })
    return l
  }
  const key = spot(color, lite ? 4.6 : 2.7, .98, 1.15, .4, .45, true)
  if (!lite) { spot(color, 1, .7, 1.15, .58); spot(color, 1, 1.25, 1.15, .2) } // widen the source
  spot(0xb4bac4, 1.15, -.75, 1.25, .02, .6) // shadow side
  spot(0xc6c4c0, 1.1, 2.55, 1.0, .6, .45) // hair and shoulders, from above, not an outline
  const sky = lite ? null : new THREE.HemisphereLight(0x8d94a0, 0x2a221c, 0)
  if (sky) group.add(sky)
  // Move the light to another face, or switch it off with intensity 0. Never add or remove it on a cut:
  // a change in the number of lights recompiles every material in the scene.
  const aim = (at, toCamera, power = intensity, s = side) => {
    const yaw = Math.atan2(toCamera.x, toCamera.z)
    for (const p of spots) {
      const a = yaw + p.azimuth * s
      p.l.position.set(at.x + Math.sin(a) * p.distance, at.y + p.height, at.z + Math.cos(a) * p.distance)
      p.l.target.position.copy(at)
      p.l.intensity = p.power * power
    }
    if (sky) sky.intensity = .3 * power
    key.shadow.autoUpdate = power > 0 // dark lights need no shadow pass
    key.shadow.needsUpdate = true
    group.updateMatrixWorld(true)
    key.getWorldPosition(lamp)
  }
  aim(head, facing)
  return { group, key, lamp, aim, update() { key.getWorldPosition(lamp) },
    dispose() { group.removeFromParent(); spots.forEach(p => p.l.dispose()) } }
}
