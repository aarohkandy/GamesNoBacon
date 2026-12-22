// gi.js: baked bounce light (three r187 WebGLRenderer, LightProbeGridWebGL). Copy into your client/ folder.
// const gi = await bakeGI(renderer, scene, { volumes: [{ min:[x,y,z], max:[x,y,z], spacing:4 }], states: { lit:null, dark:prep } })
// volumes[0] = whole play space. Add one inset box per room AFTER it: rooms win, which stops street/room leaks.
// Each room must be closed by its walls; spacing = number or [x,y,z] metres. Max ~4 volumes (one sampler each).
// states: first one is shown. A prep(on) function runs with true before its bake, false after. gi.set('dark') swaps free.
// A volume with states:['lit'] is not rebaked for the others (cheap: give the blacked-out area its own volume).
// emitters: [{x,y,z,color,power,radius,only}] stand in for lamps during the bake only (power ~ PointLight intensity).
// hide: skipped while baking (rain, particles). Lights listed there are zeroed (moving lamp pools).
// Afterwards delete flat hemisphere/ambient light and drop scene.environmentIntensity, or you light twice.
// gi.stats = { probes, ms }. Bake is sliced (sliceMs) so the loading screen keeps painting.
import * as THREE from 'three'
import { LightProbeGridWebGL } from 'three/addons/lighting/LightProbeGridWebGL.js'

export async function bakeGI(renderer, scene, {
  volumes, states = { lit: null }, emitters = [], hide = [], bounces = 1,
  cubemapSize = 16, far = 90, sliceMs = 60
}) {
  const began = performance.now()
  const names = Object.keys(states)
  const grids = volumes.map((v, i) => Object.fromEntries(names.map(name => {
    const size = [0, 1, 2].map(k => v.max[k] - v.min[k])
    const step = [].concat(v.spacing ?? 4)
    const res = size.map((s, k) => Math.max(2, Math.round(s / (step[k] ?? step[0]))))
    const grid = new LightProbeGridWebGL(size[0], size[1], size[2], ...res)
    grid.position.set(...[0, 1, 2].map(k => (v.min[k] + v.max[k]) / 2))
    grid.priority = i
    grid.updateBoundingBox()
    // Allocate now so the grid count (a shader define) never changes: one compile.
    grid._ensureTextures()
    return [name, grid]
  })))
  const ball = new THREE.SphereGeometry(1, 8, 6)
  const rig = new THREE.Group()
  function load(name) {
    for (const o of rig.children) o.material.dispose()
    rig.clear()
    for (const e of emitters) {
      if (e.only && e.only !== name) continue
      // No lights: probes see the ball directly, and the bounce pass lights surfaces from the probes.
      // So the shaders never change. Radiance gives a point light's inverse-square irradiance.
      const radius = e.radius ?? .32
      const glow = new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ color: e.color, toneMapped: false, fog: false }))
      glow.material.color.multiplyScalar((e.power ?? 12) / (Math.PI * radius * radius))
      glow.scale.setScalar(radius)
      glow.position.set(e.x, e.y, e.z)
      rig.add(glow)
    }
  }
  // Lights are zeroed rather than hidden: hiding one changes a shader define.
  const lamps = hide.filter(o => o?.isLight).map(o => [o, o.intensity])
  const hidden = hide.filter(o => o && !o.isLight && o.visible)
  const env = scene.environmentIntensity
  let probes = 0
  try {
    for (const name of names) {
      const live = grids.map(g => g[name])
      for (const g of live) scene.add(g)
      states[name]?.(true)
      load(name)
      for (let pass = 0; pass <= bounces; pass++) {
        for (const [i, grid] of live.entries()) {
          if (volumes[i].states && !volumes[i].states.includes(name)) continue
          const total = grid.resolution.x * grid.resolution.y * grid.resolution.z
          let count = 8
          for (let start = 0; start < total;) {
            // Re-applied each slice: the game may draw a frame between slices.
            scene.add(rig)
            for (const o of hidden) o.visible = false
            for (const l of lamps) { l[1] = l[0].intensity; l[0].intensity = 0 }
            scene.environmentIntensity = 0
            const n = Math.min(count, total - start), t = performance.now()
            grid.bake(renderer, scene, { cubemapSize, far, start, count: n, pass })
            renderer.getContext().finish()
            count = Math.max(4, Math.round(n * sliceMs / Math.max(1, performance.now() - t)))
            start += n
            probes += n
            scene.remove(rig)
            for (const o of hidden) o.visible = true
            for (const [light, was] of lamps) light.intensity = was
            scene.environmentIntensity = env
            await new Promise(resolve => setTimeout(resolve))
          }
        }
      }
      states[name]?.(false)
      for (const g of live) scene.remove(g)
    }
  } finally {
    scene.remove(rig)
    for (const o of hidden) o.visible = true
    scene.environmentIntensity = env
    ball.dispose()
    for (const o of rig.children) o.material.dispose()
  }
  const shown = grids.map(g => g[names[0]])
  const textures = Object.fromEntries(names.map(name => [name, grids.map((g, i) =>
    g[volumes[i].states && !volumes[i].states.includes(name) ? names[0] : name].texture)]))
  for (const g of shown) scene.add(g)
  let state = names[0]
  return {
    grids: shown,
    stats: { probes, ms: Math.round(performance.now() - began) },
    get state() { return state },
    set(name) {
      if (name === state || !textures[name]) return
      state = name
      shown.forEach((g, i) => { g.texture = textures[name][i] })
    },
    dispose() {
      for (const g of shown) scene.remove(g)
      for (const volume of grids) for (const g of Object.values(volume)) g.dispose()
    }
  }
}
