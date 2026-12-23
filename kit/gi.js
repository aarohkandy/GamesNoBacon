// gi.js: baked bounce light (three r187 WebGLRenderer, LightProbeGridWebGL). Copy into your client/ folder.
// const gi = await bakeGI(renderer, scene, { volumes: [{ min:[x,y,z], max:[x,y,z], spacing:4 }], emitters, hide })
// volumes[0] = whole play space. Add one inset box per closed room AFTER it: rooms win, which stops leaks.
// spacing = number or [x,y,z] metres. Max ~4 volumes (one sampler each). Cost = probes x (bounces+1) x 6 renders.
// states: { dark: { box:[x0,z0,x1,z1], scale:.2 } } = extra copy with probes in that box scaled (GPU, instant).
// gi.set('dark') / gi.set('lit') swaps them free: no rebake, no recompile.
// emitters: [{x,y,z,color,power,radius}] stand in for lamps during the bake only (power ~ PointLight intensity).
// hide: skipped while baking (rain, props, dense meshes: cheaper probes). Lights listed there are zeroed.
// Afterwards delete flat hemisphere/ambient light and drop scene.environmentIntensity, or you light twice.
// gi.stats = { probes, ms }. Bake is sliced (sliceMs) so the loading screen keeps painting.
import * as THREE from 'three'
import { LightProbeGridWebGL } from 'three/addons/lighting/LightProbeGridWebGL.js'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

export async function bakeGI(renderer, scene, {
  volumes, states = /** @type {Record<string, { box: number[], scale: number }>} */ ({}),
  emitters = /** @type {any[]} */ ([]), hide = /** @type {any[]} */ ([]), bounces = 1,
  cubemapSize = 16, far = 70, sliceMs = 60
}) {
  const began = performance.now()
  const grids = volumes.map((v, i) => {
    const size = [0, 1, 2].map(k => v.max[k] - v.min[k])
    const step = [].concat(v.spacing ?? 4)
    const res = size.map((s, k) => Math.max(2, Math.round(s / (step[k] ?? step[0]))))
    const grid = new LightProbeGridWebGL(size[0], size[1], size[2], ...res)
    grid.position.fromArray(v.min).add(new THREE.Vector3().fromArray(v.max)).multiplyScalar(.5)
    grid.priority = i
    grid.updateBoundingBox()
    // Allocate now so the grid count (a shader define) never changes: one compile.
    ;/** @type {any} */ (grid)._ensureTextures()
    return grid
  })
  const ball = new THREE.SphereGeometry(1, 8, 6)
  const rig = new THREE.Group()
  // No lights: probes see each ball directly, and the bounce pass lights surfaces from the probes.
  // So the shaders never change. Radiance gives a point light's inverse-square irradiance.
  for (const e of emitters) {
    const radius = e.radius ?? .32
    const glow = new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ color: e.color, toneMapped: false, fog: false }))
    glow.material.color.multiplyScalar((e.power ?? 12) / (Math.PI * radius * radius))
    glow.scale.setScalar(radius)
    glow.position.set(e.x, e.y, e.z)
    rig.add(glow)
  }
  // Lights are zeroed rather than hidden: hiding one changes a shader define.
  const lamps = hide.filter(o => o?.isLight).map(o => [o, o.intensity])
  const hidden = hide.filter(o => o && !o.isLight && o.visible)
  const env = scene.environmentIntensity
  let probes = 0
  try {
    for (const g of grids) scene.add(g)
    for (let pass = 0; pass <= bounces; pass++) {
      for (const grid of grids) {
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
  } finally {
    scene.remove(rig)
    for (const o of hidden) o.visible = true
    scene.environmentIntensity = env
    ball.dispose()
    for (const m of rig.children) /** @type {any} */ (m).material.dispose()
  }
  const textures = { lit: grids.map(g => g.texture) }
  const extra = Object.entries(states).map(([name, state]) => {
    const targets = grids.map(g => scaled(renderer, g, state))
    textures[name] = targets.map(t => t.texture)
    return targets
  }).flat()
  let state = 'lit'
  return {
    grids,
    stats: { probes, ms: Math.round(performance.now() - began) },
    get state() { return state },
    set(name) {
      if (name === state || !textures[name]) return
      state = name
      grids.forEach((g, i) => { g.texture = textures[name][i] })
    },
    dispose() {
      for (const g of grids) { scene.remove(g); g.dispose() }
      for (const t of extra) t.dispose()
    }
  }
}

// Copy a baked SH atlas, multiplying the probes inside box (world x/z). SH is linear, so this is
// exactly that much less light there. Atlas z = 7 slabs of (depth probes + 2 padding slices).
function scaled(renderer, grid, { box, scale }) {
  const source = /** @type {any} */ (grid)._renderTarget
  const target = source.clone()
  const material = new THREE.ShaderMaterial({
    uniforms: {
      atlas: { value: source.texture }, slice: { value: 0 }, scale: { value: scale },
      box: { value: new THREE.Vector4().fromArray(box) }, res: { value: grid.resolution },
      low: { value: grid.boundingBox.min }, high: { value: grid.boundingBox.max }
    },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `
      uniform highp sampler3D atlas; uniform int slice; uniform float scale;
      uniform vec4 box; uniform vec3 res, low, high;
      void main() {
        int iz = int(mod(float(slice), res.z + 2.)) - 1;
        float z = low.z + (clamp(float(iz), 0., res.z - 1.) + .5) * (high.z - low.z) / res.z;
        float x = low.x + gl_FragCoord.x * (high.x - low.x) / res.x;
        bool inside = x > box.x && z > box.y && x < box.z && z < box.w;
        gl_FragColor = texelFetch(atlas, ivec3(gl_FragCoord.xy, slice), 0) * (inside ? scale : 1.);
      }`,
    blending: THREE.NoBlending, depthTest: false, depthWrite: false
  })
  const quad = new FullScreenQuad(material)
  const before = renderer.getRenderTarget()
  for (let slice = 0; slice < source.depth; slice++) {
    material.uniforms.slice.value = slice
    renderer.setRenderTarget(target, slice)
    quad.render(renderer)
  }
  renderer.setRenderTarget(before)
  material.dispose()
  quad.dispose()
  return target
}
