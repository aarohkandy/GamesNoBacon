// gi.js: baked bounce light (three r187 WebGLRenderer, LightProbeGridWebGL). Copy into your client/ folder.
// const gi = await bakeGI(renderer, scene, { volumes: [{ min:[x,y,z], max:[x,y,z], spacing:4 }], emitters, hide })
// volumes[0] = whole play space. Add one inset box per closed room AFTER it: rooms win, which stops leaks.
// spacing = number or [x,y,z] metres. Max ~4 volumes (one sampler each). Cost = probes x (bounces+1) x 6 renders.
// states: { dark: { box:[x0,z0,x1,z1], scale:.2 } } = extra copy with probes in that box scaled (GPU, instant).
// gi.set('dark') / gi.set('lit') swaps them free: no rebake, no recompile.
// emitters: [{x,y,z,color,power,radius}] stand in for lamps during the bake only (power ~ PointLight intensity).
// hide: skipped while baking (rain, props, dense meshes: cheaper probes). Lights listed there are zeroed.
// Afterwards delete flat hemisphere/ambient light and drop scene.environmentIntensity, or you light twice.
// gi.mirror(scene2) lights a second scene from the same probes.
// gi.stats = { probes, ms }. Bake is sliced (sliceMs) so the loading screen keeps painting.
// SAVED BAKES (needed without a GPU): pass file:'/light/<map>.json' (served from public/light/). The file is
// loaded in milliseconds; live bake only if missing. An out-of-date file is used anyway and logged.
// Make it once on a GPU: after a live bake window.__giSave() returns the file text (see crosswind/scripts/bake-gi.js,
// which also blocks the old file so it rebakes).
import * as THREE from 'three'
import { LightProbeGridWebGL } from 'three/addons/lighting/LightProbeGridWebGL.js'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// One scale and tint over all probe light, for a map baked by day that plays by night: every standard
// material shares this one array, so a change costs nothing. A night's row says `probe: [scale, hex]`;
// call tintProbes(...(row.probe ?? [])) each frame (arena-light.js does it for Cape).
const probeLight = new Float32Array([1, 1, 1]), probeColor = new THREE.Color()
for (const name of /** @type {const} */ (['lambert', 'phong', 'toon', 'standard', 'physical'])) {
  /** @type {any} */ (THREE.ShaderLib[name].uniforms).probeLight = { value: probeLight }
}
THREE.ShaderChunk.lightprobes_pars_fragment = THREE.ShaderChunk.lightprobes_pars_fragment.replace(
  'vec3 getLightProbeGridIrradiance(', 'uniform vec3 probeLight;\nvec3 getLightProbeGridIrradiance(')
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(
  'irradiance += getLightProbeGridIrradiance( probesSH[ i ], probesMin[ i ], probesMax[ i ], probesResolution[ i ], probeWorldPos, probeWorldNormal );',
  'irradiance += probeLight * getLightProbeGridIrradiance( probesSH[ i ], probesMin[ i ], probesMax[ i ], probesResolution[ i ], probeWorldPos, probeWorldNormal );')
export function tintProbes(scale = 1, hex = 0xffffff) {
  probeColor.setHex(hex).multiplyScalar(scale).toArray(probeLight)
}

export async function bakeGI(renderer, scene, {
  volumes, states = /** @type {Record<string, { box: number[], scale: number }>} */ ({}),
  emitters = /** @type {any[]} */ ([]), hide = /** @type {any[]} */ ([]), bounces = 1,
  cubemapSize = 16, far = 70, sliceMs = 60, file = ''
}) {
  const began = performance.now()
  const key = hash(JSON.stringify([volumes, states, emitters, bounces]))
  if (file) {
    const saved = await fetch(file).then(r => r.ok ? r.json() : null).catch(() => null)
    if (saved?.v === 1) {
      if (saved.key !== key) console.warn(`gi: ${file} (baked ${saved.made}) is older than this setup; using it anyway`)
      return load(scene, saved, began)
    }
    console.warn(`gi: no saved bake at ${file}, baking live`)
  }
  const grids = volumes.map((v, i) => {
    const size = [0, 1, 2].map(k => v.max[k] - v.min[k])
    const grid = new LightProbeGridWebGL(size[0], size[1], size[2], ...resolution(v))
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
  const targets = { lit: grids.map(g => /** @type {any} */ (g)._renderTarget) }
  for (const [name, state] of Object.entries(states)) targets[name] = grids.map(g => scaled(renderer, g, state))
  const textures = Object.fromEntries(Object.entries(targets).map(([name, list]) => [name, list.map(t => t.texture)]))
  const extra = Object.keys(states).flatMap(name => targets[name])
  const gi = handle(scene, grids, textures, extra, { probes, ms: Math.round(performance.now() - began) })
  if (file) /** @type {any} */ (globalThis).__giSave = () => save(renderer, key, grids, targets)
  return gi
}

// Saved probes for a map that cannot wait to be told: the grids stand at once (their number is compiled
// into every material) and give nothing until the file has arrived.
export function probeBounce(scene, overlay, volumes, file) {
  const stand = (other) => volumes.map((v, i) => {
    const size = [0, 1, 2].map(k => v.max[k] - v.min[k])
    const grid = new LightProbeGridWebGL(size[0], size[1], size[2], ...resolution(v))
    grid.position.fromArray(v.min).add(new THREE.Vector3().fromArray(v.max)).multiplyScalar(.5)
    grid.priority = i
    grid.updateBoundingBox()
    ;/** @type {any} */ (grid)._ensureTextures()
    other.add(grid)
    return grid
  })
  const here = [stand(scene), stand(overlay)]
  return fetch(file).then(r => r.ok ? r.json() : null).then(saved => {
    if (saved?.v !== 1) return console.warn(`gi: no saved bake at ${file}`)
    saved.states.lit.forEach((b64, i) => {
      const texture = decode(b64, saved.volumes[i].res)
      for (const grids of here) grids[i].texture = texture
    })
  }).catch(e => console.warn('gi:', e.message))
}

function resolution(v) {
  const step = [].concat(v.spacing ?? 4)
  return [0, 1, 2].map(k => Math.max(2, Math.round((v.max[k] - v.min[k]) / (step[k] ?? step[0]))))
}

function decode(b64, [x, y, z]) {
  const data = new Uint16Array(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer)
  const texture = new THREE.Data3DTexture(data, x, y, 7 * (z + 2))
  texture.type = THREE.HalfFloatType
  texture.minFilter = texture.magFilter = THREE.LinearFilter
  texture.unpackAlignment = 1
  texture.needsUpdate = true
  return texture
}

function handle(scene, grids, textures, extra, stats) {
  let state = 'lit'
  const copies = []
  return {
    grids,
    stats,
    textures: Object.values(textures).flat(),
    get state() { return state },
    set(name) {
      if (name === state || !textures[name]) return
      state = name
      grids.forEach((g, i) => { g.texture = textures[name][i] })
      for (const [copy, i] of copies) copy.texture = textures[name][i]
    },
    // The same probes in a second scene (the first-person hands, drawn in the street's own space).
    mirror(other) {
      grids.forEach((g, i) => {
        const copy = new LightProbeGridWebGL(g.width, g.height, g.depth, g.resolution.x, g.resolution.y, g.resolution.z)
        copy.position.copy(g.position)
        copy.priority = g.priority
        copy.updateBoundingBox()
        copy.texture = textures[state][i]
        other.add(copy)
        copies.push([copy, i])
      })
    },
    dispose() {
      for (const g of grids) { scene.remove(g); g.dispose() }
      for (const t of extra) t.dispose()
    }
  }
}

function hash(text) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return (h >>> 0).toString(36)
}

// File: grid layout plus each state's SH atlases as base64 half floats.
function save(renderer, key, grids, targets) {
  const before = renderer.getRenderTarget()
  const states = Object.fromEntries(Object.entries(targets).map(([name, list]) => [name, list.map(rt => {
    const layer = new Float32Array(rt.width * rt.height * 4)
    const half = new Uint16Array(layer.length * rt.depth)
    for (let z = 0; z < rt.depth; z++) {
      renderer.setRenderTarget(rt, z)
      renderer.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, layer)
      for (let i = 0; i < layer.length; i++) half[z * layer.length + i] = THREE.DataUtils.toHalfFloat(layer[i])
    }
    let text = ''
    for (const byte of new Uint8Array(half.buffer)) text += String.fromCharCode(byte)
    return btoa(text)
  })]))
  renderer.setRenderTarget(before)
  return JSON.stringify({
    v: 1, key, made: new Date().toISOString(),
    volumes: grids.map(g => ({ size: [g.width, g.height, g.depth], at: g.position.toArray(), res: g.resolution.toArray() })),
    states
  })
}

function load(scene, saved, began) {
  const grids = saved.volumes.map((v, i) => {
    const grid = new LightProbeGridWebGL(v.size[0], v.size[1], v.size[2], ...v.res)
    grid.position.fromArray(v.at)
    grid.priority = i
    grid.updateBoundingBox()
    return grid
  })
  const textures = Object.fromEntries(Object.entries(saved.states).map(([name, list]) =>
    [name, list.map((b64, i) => decode(b64, saved.volumes[i].res))]))
  grids.forEach((g, i) => { g.texture = textures.lit[i]; scene.add(g) })
  return handle(scene, grids, textures, Object.values(textures).flat(),
    { probes: 0, ms: Math.round(performance.now() - began), made: saved.made })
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
