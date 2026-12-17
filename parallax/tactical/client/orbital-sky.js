import { buildTraffic } from './void-traffic.js'
import { buildYard } from './void-yard.js'
import { hullPaint, lightPaint } from './void-hull.js'
import { createFirmament } from './void-sky.js'

/** The space beyond the pressure hull is fixed in world space except for the sky. */
export function buildOrbitalSky(scene, quality = 'medium') {
  const sky = createFirmament(quality)
  scene.add(sky)
  const paint = hullPaint(sky.material.uniforms)
  const lights = lightPaint(sky.material.uniforms)
  buildYard(scene,paint,lights,quality)
  const traffic = buildTraffic(scene,paint,lights,quality)
  return function update(time, _camera) {
    traffic(time)
    sky.material.uniforms.uTime.value = time
  }
}
