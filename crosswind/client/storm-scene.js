import * as THREE from 'three'
import { fires, rooms, vehicles } from '../shared/storm.js'
import { buildCity } from './city.js'
import { buildFires, syncFireLight } from './fires.js'
import { buildWrecks } from './wrecks.js'
import { buildRainStreet, streetHeight } from './rainstreet.js'
import { buildSkyline, stormFlash } from './skyline.js'
import { buildStreetProps } from './streetprops.js'
import { buildRailControls } from './rail-controls.js'
import { buildLamps, avenueLit } from './lamps.js'
import { bakeGI } from './gi.js'
import { lampGrid } from './lamp-grid.js'
import { bulbTint, paneGlow, prepareWindows } from './city-glass.js'
import { visible } from '../shared/physics.js'
import { crateLanterns } from './debris.js'
import { applyBake, loadBake } from './baked.js'
import { buildWeather, sheltered } from './weather.js'
import { materialsReady, setScanQuality } from './materials.js'
import { createOptics } from './optics.js'
import { breathe, compileAll, drawInParts } from './loading.js'
import { LightProbeGridWebGL } from 'three/addons/lighting/LightProbeGridWebGL.js'

export async function stageStorm(renderer, scene, camera, overlay, key, _hemisphere, _fill, quality, progress = (_done, _doing) => {}) {
  renderer.toneMapping = THREE.AgXToneMapping
  renderer.toneMappingExposure = 1.45
  scene.background = new THREE.Color(0x141b28)
  scene.fog = new THREE.Fog(scene.background, 13, 110)
  camera.position.set(0, 1.55, 29)
  camera.updateMatrixWorld()
  key.position.set(-20, 50, -38)
  key.color.set(0xc8dbff)
  // No fill: every bright thing has a lamp, a window, a fire or the sky to thank for it. This is the
  // storm sky's own faint light, which only parts one roofline from the next.
  key.color.set(0x9fb4d8)
  setScanQuality(quality)
  // Baked contact shadow (kit/bake/README.md), fetched while the street is built. Off unless ?bake: p95 frame time on the Mac was worse with it.
  const bakeFiles = new URLSearchParams(location.search).has('bake') && loadBake('/light/blackwater/')
  const street = buildRainStreet(scene, quality)
  const skyline = buildSkyline(scene, quality)
  const city = buildCity(scene, quality)
  const props = buildStreetProps(scene, quality)
  const wrecks = buildWrecks(scene, quality)
  const controls = buildRailControls(scene, quality)
  const lamps = buildLamps(scene, quality)
  const fire = buildFires(scene, quality)
  const weather = buildWeather(scene, quality)
  const light = new THREE.PointLight(0xffa65c, 0, 15, 2)
  light.name = 'Fire on the hands'
  overlay.add(light)
  const optics = createOptics(renderer)
  const audio = { flash: 0, weatherTime: 0, fireDist: 100, firePan: 0, sheltered: false }
  function update(t, eye, tram = null) {
    wrecks.userData.setTram?.(tram?.shift || 0, !!tram?.moving, t)
    wrecks.userData.tick?.(t, eye)
    skyline(t, eye)
    city.userData.tick?.(t, eye)
    props?.(t)
    street(t, eye)
    controls(t, eye, tram)
    lamps(t, eye)
    fire(t, eye)
    // Lamp posts, windows and room lamps stand in the grid; a second light here would double them.
    interior.intensity = 0
    const flash = stormFlash(t)
    weather.update(t, flash)
    // Fusebox blackout: the avenue's lamps and windows die, and what is left is the sky between the
    // roofs, the fires, candles and the hurricane lamps people hang out.
    const lit = avenueLit()
    key.intensity = (lit ? .28 : 1.1) + flash * 3.4
    snuffLevel.value = lit ? 0 : 1
    snuffTime.value = t
    gi?.set(lit ? 'lit' : 'dark')
    darkAt = lit ? null : darkAt ?? t
    const since = darkAt === null ? 0 : t - darkAt
    snuffSince.value = since
    for (const [material, on, off] of boards) material?.color.setScalar(lit ? on : off)
    scene.environmentIntensity = overlay.environmentIntensity = lit ? .35 : .15
    for (const i of switched) lamps_.level(i, lit ? 1 : 0)
    lanterns.forEach((lantern, i) => {
      const burn = since > lantern.userData.after ? .85 + .15 * Math.sin(t * 9 + i * 2) * Math.sin(t * 5.3 + i) : 0
      lantern.visible = burn > 0
      lamps_.level(hung[i], burn)
    })
    const shift = tram?.shift || 0
    for (const [i, x, y, z] of carried) {
      lamps_.move(i, x + shift, y, z)
      lamps_.level(i, lit ? 1 : 0)
    }
    syncFireLight(light, eye, fire.lights)
    // The hands are drawn in the street's own space (light-rig.js), not the eye's.
    light.position.applyMatrix4(eye.matrixWorld)
    // Things the match builds later (boards, crates, what the city remembers) take the same lamps.
    if (t === 0 || (swept++ & 63) === 0) {
      // The hands had three little studio lamps of their own that followed them everywhere.
      const studio = []
      overlay.traverse((/** @type {any} */ o) => { if (o.isPointLight && !o.name && o.intensity > 0) studio.push(o) })
      for (const o of studio) o.removeFromParent()
      pools(scene)
      pools(overlay)
    }
    audio.weatherTime = t
    audio.flash = flash
    audio.sheltered = sheltered(eye.position)
    audio.fireDist = 100
    for (const source of fires) {
      const dx = source.x - eye.position.x, dz = source.z - eye.position.z
      const d = Math.hypot(dx, dz)
      if (d < audio.fireDist) {
        audio.fireDist = d
        audio.firePan = (dx * Math.cos(eye.rotation.y) - dz * Math.sin(eye.rotation.y)) / Math.max(.01, d)
      }
    }
    return flash
  }
  let gi, darkAt = null, swept = 1
  // The tram's tubes and destination board die with the fusebox.
  const boards = ['fluorescent', 'sign'].map((name, i) => {
    const material = /** @type {any} */ (scene.getObjectByName('Weathered transit / ' + name))?.material
    return [material, material?.color.r ?? 1, i ? .12 : .03]
  })
  // Hurricane lamps someone hangs out along the dark avenue, seconds apart.
  const lanterns = [[6.95, .5, 2.5], [-7.4, 6.4, 4], [6.2, -11.1, 5.5], [-6.7, 23.65, 7]].map(([x, z, after]) => {
    const lantern = new THREE.Group()
    const flame = new THREE.Mesh(new THREE.CylinderGeometry(.06, .075, .16, 10),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.9, .85) }))
    const cap = new THREE.Mesh(new THREE.ConeGeometry(.1, .09, 10), new THREE.MeshStandardMaterial({ color: 0x1b1a17, roughness: .5, metalness: .6 }))
    cap.position.y = .13
    lantern.add(flame, cap)
    lantern.position.set(x - Math.sign(x) * .32, 1.25, z)
    lantern.userData.after = after
    lantern.visible = false
    scene.add(lantern)
    return lantern
  })
  soak(/** @type {any} */ (scene.getObjectByName('Weathered transit / canvas'))?.material)
  for (const name of ['pane', 'sign']) snuff(/** @type {any} */ (city.getObjectByName('Blackwater / ' + name))?.material)
  // Shop boards are lit by the goosenecks over them (painted in, city-paint.js). Pictures and posters
  // do not shine at all.
  for (const [name, glow] of /** @type {const} */ ([['sign', .42], ['print', 0], ['bill', 0]])) {
    const material = /** @type {any} */ (city.getObjectByName('Blackwater / ' + name))?.material
    if (material) material.emissiveIntensity = glow
  }
  const interior = /** @type {THREE.PointLight} */ (city.getObjectByName('Blackwater / pooled interior light'))
  interior.removeFromParent()
  const windows = prepareWindows(/** @type {THREE.Mesh} */ (city.getObjectByName('Blackwater / pane')).geometry)
  const { list, switched, hung, carried } = sources(lamps.bulbs, windows, lanterns)
  const lamps_ = lampGrid(list, rooms, visible)
  street_.lampData = lamps_.uniforms.lampData
  grid = lamps_
  for (const i of hung) lamps_.level(i, 0)
  progress(.05, 'laying the streets')
  await materialsReady()
  await breathe()
  // Path-traced contact shadow on what never moves or burns: it only occludes indirect light. Applied before the
  // first render, so those materials compile once.
  if (bakeFiles) await applyBake({ group: scene, inPlace: true }, '/light/blackwater/', renderer, bakeFiles).catch(e => console.warn('no baked light', e))
  update(0, camera)
  progress(.08, 'mixing the paint')
  await breathe()
  // The city's own reflection, once, from beside the tram line: glass, wet stone and steel catch the
  // lit windows and flames. It gives no diffuse light (light-rig.js): that is the probes' work.
  const pmrem = new THREE.PMREMGenerator(renderer)
  const blank = pmrem.fromScene(new THREE.Scene(), 0, .12, 220, { size: 256 })
  scene.environment = overlay.environment = blank.texture
  scene.environmentIntensity = overlay.environmentIntensity = 0
  pools(scene)
  // The probe has to see the city before the bounce light comes, yet the bounce light changes the
  // shader. So stand-in grids are there from the start, giving nothing, and the city is compiled once
  // for the probe and the match alike. The same goes for the lamps built after the arena.
  const stand = Array.from({ length: rooms.length + 1 }, () => {
    const probes = new LightProbeGridWebGL(1, 1, 1, 2, 2, 2)
    ;/** @type {any} */ (probes)._ensureTextures()
    scene.add(probes)
    return probes
  })
  const unlit = Array.from({ length: 3 }, () => new THREE.PointLight(0, 0))
  scene.add(...unlit)
  // Half float and no multisampling: what the probe and the puddle mirror draw into.
  const half = new THREE.WebGLRenderTarget(64, 64, { type: THREE.HalfFloatType })
  await compileAll(renderer, scene, camera, half, part => progress(.08 + .1 * part, 'mixing the paint'))
  await drawInParts([scene], () => {
    renderer.setRenderTarget(half)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
  }, part => progress(.18 + .1 * part, 'mixing the paint'))
  half.dispose()
  const probe = pmrem.fromScene(scene, 0, .12, 220, { size: 256, position: new THREE.Vector3(0, 2.25, 22) })
  pmrem.dispose()
  for (const probes of stand) {
    scene.remove(probes)
    probes.dispose()
  }
  scene.remove(...unlit)
  scene.environment = overlay.environment = probe.texture
  blank.dispose()
  progress(.28, 'bouncing the lamplight')
  await breathe()
  paneGlow.value = 0
  gi = await bakeBlackwater(renderer, scene, lamps)
  paneGlow.value = 1
  // The blackout's probe textures go up now, not on the frame the fusebox dies.
  for (const texture of gi.textures) if (!texture.isRenderTargetTexture) renderer.initTexture(texture)
  console.info('Blackwater bounce light', gi.stats, lamps_.count, 'lamps,', lamps_.dropped, 'crowded out')
  // Hands and gun stand in the same bounce light as the street.
  gi.mirror(overlay)
  return {
    audio, update, streetHeight, rim,
    resize(preset) {
      setScanQuality(preset)
      city.userData.setQuality(preset)
      street.setQuality(preset)
      fire.setQuality(preset)
      weather.setQuality(preset)
      optics.resize(preset)
    },
    // True on the frames that drew the wet road's mirror, so the shadow map can wait a frame.
    // `fresh` draws the mirror whatever its clock says, for the draws behind the loading screen.
    reflect(fresh = false) {
      if (fresh) street.again()
      return street.reflect(renderer, scene, camera) === true
    },
    draw(time) { optics.draw(scene, camera, time, audio.flash) }
  }
}

// Add to a material's fragment shader, on top of whatever already rewrites it.
function patch(material, tag, uniforms, header, include, code) {
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer)
    Object.assign(shader.uniforms, uniforms)
    shader.fragmentShader = header + shader.fragmentShader.replace(include, code + include)
  }
  material.customProgramCacheKey = () => tag + '|' + key
  material.needsUpdate = true
}
const standard = (root, done, apply) => root.traverse(node => {
  const material = /** @type {any} */ (node).material
  if (!material?.isMeshStandardMaterial || done.has(material)) return
  done.add(material)
  apply(material)
})
// World position of the pixel, from what every lit material already carries.
const spot = 'vec3 spot = ((vec4(-vViewPosition, 1.) - viewMatrix[3]) * viewMatrix).xyz;\n'

// Every lamp, window and lantern as real light, from the grid (lamp-grid.js), through the same BRDF as
// the engine's own lights.
const street_ = { lampData: { value: /** @type {any} */ (null) } }
let grid
const pooled = new WeakSet()
function pools(root) {
  standard(root, pooled, material => {
    patch(material, 'pool', street_, grid.header, '#include <lights_fragment_maps>', `{
      ${spot}
      ${grid.code}
    }
    `)
  })
}
const rim = pools

// The fusebox takes the avenue's windows and signs with it: most go black and a
// few keep a candle. Smooth in space, so no window is cut in half by a hard edge.
const snuffLevel = { value: 0 }, snuffTime = { value: 0 }, snuffSince = { value: 0 }
function snuff(material) {
  if (material) patch(material, 'snuff', { snuffLevel, snuffTime, snuffSince }, 'uniform float snuffLevel;\nuniform float snuffTime;\nuniform float snuffSince;\n',
    '#include <aomap_fragment>', `{
      ${spot}
      float avenue = (1. - smoothstep(11.5, 13., abs(spot.x))) * step(-28., spot.z) * step(spot.z, 26.);
      float patchy = sin(spot.z * 1.13 + spot.x * .7) * sin(spot.y * 1.71 + spot.z * .37);
      float lights = smoothstep(0., .8, snuffSince - 2. - 6. * fract(sin(floor(spot.z / 3.) * 12.99) * 43758.5));
      float candle = lights * smoothstep(.45, .85, patchy) * (.34 + .07 * sin(snuffTime * 9. + spot.z * 3.) + .04 * sin(snuffTime * 23.));
      totalEmissiveRadiance *= mix(vec3(1.), vec3(.05) + vec3(1., .7, .4) * candle, snuffLevel * avenue);
    }
    `)
}

// The lorry tilt: dirty khaki, rain standing darker in the folds, mud-dark hem.
function soak(material) {
  if (material) patch(material, 'soak', {}, '', '#include <lights_physical_fragment>', `{
      ${spot}
      float fold = smoothstep(-.6, .5, sin((spot.z + spot.x) * 7. + sin(spot.y * 4.3) * 1.6));
      float grey = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
      diffuseColor.rgb = mix(diffuseColor.rgb, grey * vec3(.93, 1., .76), .8)
        * (.7 + .32 * fold) * mix(.66, 1.08, smoothstep(1.35, 2.5, spot.y));
      roughnessFactor *= .6 + .4 * fold;
    }
    `)
}

// Pendants under the room ceilings (city-rooms.js): [x, z] and the colour of the bulb.
const pendants = [
  ...[-17.55, -11.95].flatMap(x => [12.6, 19.1].map(z => ({ x, z, color: [1, .6, .3], power: 26 }))),
  ...[18.86, 25.14].flatMap(x => [-17, -11, -5].map(z => ({ x, z, color: [1, .75, .5], power: 30 }))),
  ...[11.95, 17.55].flatMap(x => [8, 11, 14].map(z => ({ x, z, color: [.75, .85, .68], power: 18 })))
]
// Light spilling out of the doors of the lit rooms onto the pavement: [x, z, outward x, outward z].
const doors = [[-16, 10.9, 0, -1], [-8.4, 15.95, 1, 0], [-12.35, 24.1, 0, 1], [13.7, 4.9, 0, -1], [8.4, 11, -1, 0], [21.1, 10, 1, 0], [16.7, 17.1, 0, 1]]

// Everything that gives light and does not flicker like a fire, and what it stands for.
function sources(bulbs, windows, lanterns) {
  const list = [], switched = [], carried = []
  const add = lamp => list.push(lamp) - 1
  const amber = [1, .53, .23], times = (c, k) => c.map(v => v * k)
  // Street standards and wall sconces: enamel shades, so the light goes down and the wall above is dark.
  for (const b of bulbs) {
    const i = add({ x: b.at.x, y: b.at.y - .06, z: b.at.z, color: times(amber, 330 * b.strength * b.scale * b.scale),
      inner: .62, outer: .12, radius: 9.5, soft: 1.5 })
    if (b.avenue) switched.push(i)
  }
  // Lit windows. Neighbours on one wall count as one, so a shop front is not five lamps.
  const panels = []
  for (const w of windows) {
    if (w.y > 6.5) continue
    const power = 11 * w.strength * Math.min(4, w.w * w.h)
    const near = panels.find(p => p.nx === w.nx && p.nz === w.nz && Math.abs(p.y - w.y) < .7 && Math.hypot(p.x - w.x, p.z - w.z) < 2.6)
    if (!near) {
      panels.push({ ...w, power, tint: times(bulbTint(w.seed), power) })
      continue
    }
    const share = power / (near.power + power)
    near.x += (w.x - near.x) * share
    near.z += (w.z - near.z) * share
    near.tint = near.tint.map((v, k) => v + bulbTint(w.seed)[k] * power)
    near.power += power
  }
  for (const p of panels) {
    const i = add({ x: p.x + p.nx * .3, y: p.y, z: p.z + p.nz * .3, color: p.tint, dir: [p.nx, -.45, p.nz], inner: 1, outer: -.12, radius: 7, soft: 1.6 })
    if (Math.abs(p.x) < 12.5 && p.z > -28 && p.z < 26) switched.push(i)
  }
  for (const [x, z, nx, nz] of doors) add({ x, y: 2.5, z, color: [34, 21, 11], dir: [nx, -.6, nz], inner: .9, outer: -.1, radius: 7, soft: 1.2 })
  for (const p of pendants) add({ x: p.x, y: 2.98, z: p.z, color: times(p.color, p.power), inner: .5, outer: -.25, radius: 8, soft: .5 })
  // The hurricane lamps: two on the strike walls, four hung out along the avenue when the fusebox dies.
  for (const [x, y, z] of crateLanterns) add({ x, y: y + .12, z, color: [34, 17, 6], radius: 7, soft: .4 })
  const hung = lanterns.map(l => add({ x: l.position.x, y: l.position.y, z: l.position.z, color: [30, 15, 6], radius: 7, soft: .4 }))
  // The stalled tram's own windows, which go with it when it is switched.
  const tram = vehicles.find(v => v.kind === 'tram')
  for (const side of [-1, 1]) for (const dx of [-2, 2]) {
    const at = [tram.x + dx, 2, tram.z + side * (tram.d / 2 + .3)]
    carried.push([add({ x: at[0], y: at[1], z: at[2], color: [16, 12, 7], dir: [0, -.5, side], inner: 1, outer: -.1, radius: 6, soft: 1, sweep: 12 }), ...at])
  }
  return { list, switched, hung, carried }
}

function bakeBlackwater(renderer, scene, lamps) {
  // Dense or tiny dressing costs most of each probe render and barely changes the bounce. The small
  // glowing fittings stay out too: their light is in the lamp grid already.
  const skip = /cover \/|forged iron|Weathered transit|Vesper|terminus|rails|flanges|kerbs|rust|fittings|opaline|fixture/
  const hide = []
  scene.traverse(o => {
    if (o.isMesh && skip.test(o.name) || o.isPoints || o.geometry?.isInstancedBufferGeometry && !o.name.startsWith('Fire /')) hide.push(o)
  })
  // One box for the street and an inset box per room, so lamplight stays on its side of the wall.
  const inside = rooms.map(r => ({
    min: [r.x - r.w / 2 + .4, -.1, r.z - r.d / 2 + .4], max: [r.x + r.w / 2 - .4, 4.2, r.z + r.d / 2 - .4],
    spacing: [2.4, 2.1, 2.4]
  }))
  // The surfaces are lit by the lamps themselves while this runs, so the probes hold only what comes
  // back off them: the lamps light the game directly, and nothing is counted twice.
  return bakeGI(renderer, scene, {
    file: '/light/storm.json',
    bounces: 2,
    volumes: [{ min: [-36, -.1, -36], max: [36, 8, 36], spacing: [4, 2.7, 4] }, ...inside],
    // Fusebox blackout: the same bake with the avenue's probes turned right down.
    states: { dark: { box: [-9, -27, 9, 24], scale: .12 } },
    hide
  })
}
