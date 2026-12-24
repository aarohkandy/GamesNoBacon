// Sky light and bounced light for Frostline, held in probes (gi.js) and baked
// from the finished scene: the blue of the sky reaches only what can see it, and
// warm snow and boards throw the lamps back into the shadows beside them.
import { bakeGI } from './gi.js'
import { alsoWait, materialsReady } from './materials.js'
import { rooms } from './ridge-light.js'

// The saved probes are stale after any change to the lamps or the geometry. To bake
// again, load the map with this file absent and save what window.__giSave() returns.
const file = '/ridge/bounce.json'
// The eye at dusk opens up to the sky; the probes are given the same allowance.
const skyGain = 3

export const volumes = [
  { min: [-37, -.1, -37], max: [37, 13.9, 37], spacing: [5.3, 2.8, 5.3] },
  // Each big room has its own box, so daylight does not leak through its walls.
  ...rooms.filter(r => r.box.w > 10).map(r => ({
    min: [r.min[0] + .1, -.05, r.min[2] + .1], max: [r.max[0] - .1, r.box.y + .05, r.max[2] - .1], spacing: [2.4, 1.4, 2.4]
  }))
]

export function bounceLight(renderer, scene, hemi, overlay) {
  // Geometry tests run without a graphics context.
  if (typeof window === 'undefined' || !renderer.capabilities) return
  const bake = async () => {
    // Far or tiny things cost a lot in every probe and change the light very little.
    const skip = /Village|Far tree|Spruces at|Pass gondola|chimney|Cableway|tracks/
    const hide = []
    scene.traverse(o => {
      if (o.isPoints || o.isMesh && skip.test(o.name)) hide.push(o)
    })
    const sky = /** @type {any} */ (scene.getObjectByName('Alpine afternoon'))?.material.uniforms.skyLight
    if (sky) sky.value = skyGain
    try {
      const gi = await bakeGI(renderer, scene, { file, volumes, bounces: 2, hide, far: 420 })
      // The hands stand in the street (light-rig.js), so they take the same sky.
      gi.mirror(overlay)
      console.info('Frostline bounce light', gi.stats)
    } finally {
      if (sky) sky.value = 1
    }
  }
  alsoWait(fetch(file, { method: 'HEAD' }).then(found => {
    if (found.ok) return bake()
    // No saved bake: play under a dim sky until one has been made live, after the textures are in.
    hemi.intensity = .9
    materialsReady().then(bake).then(() => { hemi.intensity = 0 })
  }))
}
