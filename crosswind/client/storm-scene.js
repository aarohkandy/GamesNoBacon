import * as THREE from 'three'
import { boxes, fires, rooms, vehicles } from '../shared/storm.js'
import { PANELS } from '../shared/tram.js'
import { buildCity } from './city.js'
import { buildFires, syncFireLight } from './fires.js'
import { buildWrecks } from './wrecks.js'
import { buildRainStreet, streetHeight } from './rainstreet.js'
import { buildSkyline, stormFlash } from './skyline.js'
import { buildStreetProps } from './streetprops.js'
import { buildRailControls } from './rail-controls.js'
import { buildLamps, avenueLit, lampRank } from './lamps.js'
import { lampGrid, nearLamps } from './lamp-grid.js'
import { skyVolume, storedPicture, takePicture } from './sky-volume.js'
import { lightBeam } from './light-beam.js'
import { DOORS, KINDS, MAPS, PENDANTS, kelvin, lampsFor } from './light-table.js'
import { night } from './nights.js'
import { bulbTint, lightFronts, paneGlow, prepareWindows } from './city-glass.js'
import { visible } from '../shared/physics.js'
import { crateLanterns } from './debris.js'
import { fetchPlace, shadePlace } from './baked-places.js'
import { buildWeather, sheltered } from './weather.js'
import { materialsReady, setScanQuality } from './materials.js'
import { createOptics } from './optics.js'
import { breathe } from './loading.js'

// A hurricane lamp on the long gallery pillar, whose two pendants stand behind it.
const PILLAR = /** @type {[number, number, number]} */ ([26.55, 2.3, -12.3])

export async function stageStorm(renderer, scene, camera, overlay, key, _hemisphere, _fill, quality, progress = (_done, _doing) => {}) {
  renderer.toneMapping = THREE.AgXToneMapping
  renderer.toneMappingExposure = MAPS.storm.exposure.out
  scene.background = new THREE.Color(0x141b28)
  scene.fog = new THREE.Fog(scene.background, 13, 110)
  camera.position.set(0, 1.55, 29)
  camera.updateMatrixWorld()
  // No fill: every bright thing has a lamp, a window, a fire or the sky to thank for it. The key is
  // the moon behind the storm, or what a night's row puts in its place.
  key.position.fromArray(MAPS.storm.keys[0])
  key.color.set(0x9fb4d8)
  setScanQuality(quality)
  // Baked contact shade (baked-places.js), fetched while the street is built.
  const bakeFiles = fetchPlace('storm')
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
  const beams = [1, 2].map(n => lightBeam(scene, 'Night beam ' + n))
  const audio = { flash: 0, weatherTime: 0, fireDist: 100, firePan: 0, sheltered: false }
  function update(t, eye, tram = null) {
    const dt = Math.min(.1, Math.max(0, t - last))
    last = t
    wrecks.userData.setTram?.(tram?.shift || 0, !!tram?.moving, t)
    wrecks.userData.tick?.(t, eye)
    skyline(t, eye)
    city.userData.tick?.(t, eye)
    props?.(t)
    street(t, eye)
    controls(t, eye, tram)
    lamps(t)
    fire(t, eye)
    for (const source of fire.lights) {
      source.color.setRGB(.95 + .05 * Math.sin(t * 7), .34, .06)
      source.distance = KINDS.fire.radius
    }
    // Lamp posts, windows and room lamps stand in the grid; a second light here would double them.
    interior.intensity = 0
    const flash = stormFlash(t)
    weather.update(t, flash)
    // Fusebox blackout: the avenue's lamps and windows die, and what is left is the sky between the
    // roofs, the fires, candles and the hurricane lamps people hang out.
    const lit = avenueLit()
    snuffLevel.value = lit ? 0 : 1
    snuffTime.value = t
    darkAt = lit ? null : darkAt ?? t
    const since = darkAt === null ? 0 : t - darkAt
    snuffSince.value = since
    // The four pairs of standards come back one after another from the south.
    if (lit && !wasLit) litAt = t
    wasLit = lit
    for (let r = 0; r < 4; r++) pairs[r] = lit ? THREE.MathUtils.clamp((t - litAt - .25 * r) / .12, 0, 1) : 0

    // The night's row is the base of every frame: nothing is made, added or hidden.
    const row = night.row ?? {}
    const level = row.lampLevel ?? 1
    scene.fog.color.setHex(row.fog?.[0] ?? 0x141b28)
    scene.fog.near = row.fog?.[1] ?? 13
    scene.fog.far = row.fog?.[2] ?? 110
    scene.background.copy(scene.fog.color)
    const table = MAPS.storm
    if (row.sky) {
      skyZenith.setHex(row.sky[0])
      skyHorizon.setHex(row.sky[1])
      dome.skyZenith.value.copy(skyZenith)
      dome.skyHorizon.value.copy(skyHorizon)
    } else {
      skyZenith.fromArray(table.sky.zenith)
      skyHorizon.fromArray(table.sky.horizon)
      dome.skyZenith.value.setRGB(.006, .010, .020)
      dome.skyHorizon.value.setRGB(.037, .049, .075)
    }
    dome.overcast.value = row.rain === 0 ? .2 : 1
    key.color.setHex(row.key?.[0] ?? 0x9fb4d8)
    key.position.fromArray(row.key?.[2] ?? table.keys[0])
    key.intensity = (row.key?.[1] ?? table.moon.intensity) + (lit ? 0 : .55) + flash * 3.4
    scene.environmentIntensity = overlay.environmentIntensity = lit ? .35 : .15

    for (const [material, on, off] of boards) material?.color.setScalar(lit ? on * level : off)
    paneGlow.value = level
    lamps.glow(Math.sqrt(level), pairs.map(v => v * Math.sqrt(level)), tintOf(row.lampTint))
    if (night.lamps.length !== extra) {
      extra = night.lamps.length
      lamps_.fill([...list, ...night.lamps])
    }
    night.lamps.forEach((l, i) => lamps_.level(list.length + i,
      l.night && l.night !== night.key ? 0 : night.levels[l.mark] ?? 1))
    for (const i of switched) lamps_.level(i, level * pairs[lampRank(list[i].z)])
    for (const i of steady) lamps_.level(i, level)
    for (const [i, base] of standards) {
      if (row.lampTint == null) lamps_.color(i, ...base)
      else {
        tinted.setHex(row.lampTint)
        const k = Math.max(...base) / Math.max(.01, tinted.r, tinted.g, tinted.b)
        lamps_.color(i, tinted.r * k, tinted.g * k, tinted.b * k)
      }
    }
    let burning = 0
    lanterns.forEach((lantern, i) => {
      const burn = since > lantern.userData.after ? .85 + .15 * Math.sin(t * 9 + i * 2) * Math.sin(t * 5.3 + i) : 0
      lantern.visible = burn > 0
      lamps_.level(hung[i], burn)
      burning += burn / lanterns.length
    })
    const shift = tram?.shift || 0
    for (const [i, x, y, z] of carried) {
      lamps_.move(i, x + shift, y, z)
      lamps_.level(i, level * pairs[lampRank(z)])
    }

    // Sky and bounce, each layer of the bake in its colour tonight.
    const gain = table.sky.gain * (1 + flash * 5)
    weights.zenith.copy(skyZenith).multiplyScalar(gain)
    weights.horizon.copy(skyHorizon).multiplyScalar(gain)
    const toward = table.keys.map(at => key.position.dot(aim.fromArray(at).normalize()))
    const nearest = toward.indexOf(Math.max(...toward))
    table.keys.forEach((_, k) => weights['key' + k].copy(key.color).multiplyScalar(k === nearest ? key.intensity : 0))
    const up = (pairs[0] + pairs[1] + pairs[2] + pairs[3]) / 4
    weights.avenue.setScalar(level * up)
    if (row.lampTint != null) {
      tinted.setHex(row.lampTint)
      const top = Math.max(.01, tinted.r, tinted.g, tinted.b)
      weights.avenue.multiply(tinted.setRGB(tinted.r / top / sodium[0], tinted.g / top / sodium[1], tinted.b / top / sodium[2]))
    }
    weights.steady.setScalar(level)
    weights.lantern.setScalar(burning)
    weights.fire.setScalar(row.fires && !row.fires.some(Boolean) ? 0 : 1)
    if (row.probe) {
      tinted.setHex(row.probe[1] ?? 0xffffff).multiplyScalar(row.probe[0])
      for (const weight of Object.values(weights)) weight.multiply(tinted)
    }
    sky.set(layers)

    // The camera opens up indoors and closes again outside, slowly.
    const inside = rooms.find(r => Math.abs(eye.position.x - r.x) < r.w / 2 && Math.abs(eye.position.z - r.z) < r.d / 2 && eye.position.y < r.h)
    const wanted = (table.exposure[inside?.id] ?? table.exposure.out) * (row.exposure ?? 1)
    exposure = t === 0 || exposure === 0 ? wanted : exposure + (wanted - exposure) * (1 - Math.exp(-dt * 1.3))
    renderer.toneMappingExposure = exposure

    // The night's first spot casts shadows. Set while loading, so that nothing compiles in a match.
    const spot1 = night.pool?.spot1
    if (spot1) {
      if (!spot1.castShadow) {
        spot1.castShadow = true
        spot1.shadow.mapSize.set(1024, 1024)
        spot1.shadow.autoUpdate = false
        spot1.shadow.bias = -.0002
        spot1.shadow.normalBias = .03
        spot1.shadow.camera.near = 2
        spot1.shadow.needsUpdate = true
      }
      if (spot1.intensity > 0) spot1.shadow.needsUpdate = true
    }

    beams[0](spot1, eye.position, t, row.rain ?? 1)
    beams[1](night.pool?.spot2, eye.position, t, row.rain ?? 1)

    syncFireLight(light, eye, fire.lights)
    // The hands are drawn in the street's own space (light-rig.js), not the eye's.
    light.position.applyMatrix4(eye.matrixWorld)
    // The hands had three little studio lamps of their own that followed them everywhere. Taken out
    // while loading only: removing a light in a match recompiles every material.
    if (t === 0) {
      const studio = []
      overlay.traverse((/** @type {any} */ o) => { if (o.isPointLight && !o.name && o.intensity > 0) studio.push(o) })
      for (const o of studio) o.removeFromParent()
    }
    // Things the match builds later (boards, crates, what the city remembers) take the same lamps.
    if (t === 0 || (swept++ & 63) === 0) {
      for (const group of people) pools(group, true)
      pools(scene)
      pools(overlay, true)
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
  let darkAt = null, swept = 1, last = 0, wasLit = true, litAt = -9, exposure = 0, extra = 0
  const pairs = [1, 1, 1, 1], aim = new THREE.Vector3(), tinted = new THREE.Color()
  const skyZenith = new THREE.Color(), skyHorizon = new THREE.Color()
  const sky = skyVolume(renderer, 'storm', rooms)
  const skyReady = sky.load()
  const layers = Object.fromEntries(sky.names.map(name => [name, new THREE.Color()]))
  const weights = /** @type {Record<string, THREE.Color>} */ (layers)
  street_.sky = sky
  // A night's tint as a factor on the standards' own sodium.
  const sodium = kelvin(2300)
  function tintOf(hex) {
    if (hex == null) return [1, 1, 1]
    const c = tinted.setHex(hex), top = Math.max(.01, c.r, c.g, c.b)
    return [c.r / top / sodium[0], c.g / top / sodium[1], c.b / top / sodium[2]]
  }
  const dome = skyColours(/** @type {any} */ (scene.getObjectByName('Blackwater / approaching storm')).material)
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
  // The lantern the sources() table lights as 'pillar-1': a flame, its cap and the bracket.
  {
    const flame = new THREE.Mesh(new THREE.CylinderGeometry(.05, .062, .13, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.9, .85) }))
    const iron = new THREE.MeshStandardMaterial({ color: 0x1b1a17, roughness: .5, metalness: .6 })
    const cap = new THREE.Mesh(new THREE.ConeGeometry(.085, .08, 10), iron)
    const arm = new THREE.Mesh(new THREE.BoxGeometry(.36, .025, .025), iron)
    cap.position.y = .11
    arm.position.set(-.18, .16, 0)
    flame.add(cap, arm)
    flame.position.set(...PILLAR)
    scene.add(flame)
  }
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
  const panes = /** @type {THREE.Mesh} */ (city.getObjectByName('Blackwater / pane')).geometry
  const windows = prepareWindows(panes)
  const fronts = lightFronts(panes)
  console.info('fronts', JSON.stringify(fronts.map(f => [f.panes, +f.x.toFixed(1), +f.z.toFixed(1)])))
  const { list, switched, hung, carried } = sources(lamps.bulbs, windows, lanterns, fronts)
  const moving = new Set([...switched, ...hung, ...carried.map(c => c[0])])
  const steady = list.map((_, i) => i).filter(i => !moving.has(i))
  const standards = switched.filter(i => /^(post|sconce|hanging)/.test(list[i].id)).map(i => [i, list[i].color])
  const lamps_ = lampGrid(list, rooms, visible)
  street_.lampData = lamps_.uniforms.lampData
  street_.lampDetail = lamps_.uniforms.lampDetail
  grid = lamps_
  for (const i of hung) lamps_.level(i, 0)
  progress(.05, 'laying the streets')
  await materialsReady()
  await breathe()
  // Path-traced contact shadow on what never moves or burns: it only occludes indirect light. Applied before the
  // first render, so those materials compile once.
  await shadePlace(scene, 'storm', bakeFiles)
  await skyReady
  update(0, camera)
  progress(.08, 'mixing the paint')
  await breathe()
  // The city's own reflection, taken once by the baker from beside the tram line: glass, wet stone and
  // steel catch the lit windows and flames. It gives no diffuse light (light-rig.js): that is the probes'
  // work. Drawn here instead, it made every material link twice over, seconds of the loading screen.
  scene.environment = overlay.environment = await storedPicture('/light/storm-probe.bin')
  console.info('Blackwater lamps', lamps_.count, 'in the grid,', lamps_.dropped, 'crowded out')
  // The baker (scripts/bake-gi.js) reads the street and its lamps from here.
  if (new URLSearchParams(location.search).has('lights')) {
    /** @type {any} */ (globalThis).__lights = {
      map: 'storm', scene, rooms,
      picture: takePicture(renderer, scene, new THREE.Vector3(0, 2.25, 22)),
      lamps: [...list.map((l, i) => ({ ...l, group: hung.includes(i) ? 'lantern' : moving.has(i) ? 'avenue' : 'steady' })),
        ...lampsFor('storm', fires.map((f, i) => ({ id: 'fire-' + (i + 1), kind: 'fire', at: [f.x, f.y + .98, f.z], scale: f.size * f.size, group: 'fire' })))]
    }
  }
  return {
    audio, update, streetHeight, rim,
    resize(preset, scale) {
      setScanQuality(preset)
      city.userData.setQuality(preset)
      street.setQuality(preset)
      fire.setQuality(preset)
      weather.setQuality(preset)
      optics.resize(preset, scale)
    },
    // True on the frames that drew the wet road's mirror, so the shadow map can wait a frame.
    // `fresh` draws the mirror whatever its clock says, for the draws behind the loading screen.
    reflect(fresh = false) {
      if (fresh) street.again()
      // The mirror shows the light the lamps cast, not their glints on every surface.
      grid.uniforms.lampDetail.value = 0
      const drawn = street.reflect(renderer, scene, camera) === true
      grid.uniforms.lampDetail.value = 1
      return drawn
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
  if (!(material?.isMeshStandardMaterial || material?.isMeshLambertMaterial || material?.isMeshPhongMaterial) || done.has(material)) return
  done.add(material)
  apply(material)
})
// World position of the pixel, from what every lit material already carries.
const spot = 'vec3 spot = ((vec4(-vViewPosition, 1.) - viewMatrix[3]) * viewMatrix).xyz;\n'

// Every lamp, window and lantern as real light, from the grid (lamp-grid.js), through the same BRDF as
// the engine's own lights; and the sky and bounce light (sky-volume.js).
const street_ = { lampData: { value: /** @type {any} */ (null) }, lampDetail: { value: 1 }, sky: /** @type {any} */ (null) }
let grid
const pooled = new WeakSet()
// `person`: hands, bodies and what they carry (lamp-grid.js lampWrap).
function pools(root, person = false) {
  const uniforms = { lampData: street_.lampData, lampDetail: street_.lampDetail, nearLamps, ...street_.sky.uniforms, lampWrap: { value: person ? 1 : 0 } }
  standard(root, pooled, material => {
    patch(material, 'pool', uniforms, street_.sky.header + grid.header, '#include <lights_fragment_maps>', `{
      ${spot}
      ${street_.sky.code}
      ${grid.code}
    }
    `)
  })
}
// Every body and dropped thing, kept: what one of them puts on later must take a person's light too,
// so they are swept before the street is.
const people = new Set()
const rim = group => { people.add(group); pools(group, true) }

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

// The storm dome's two colours and cloud cover, so that a night can have its own sky.
function skyColours(material) {
  const uniforms = { skyZenith: { value: new THREE.Color(.006, .010, .020) }, skyHorizon: { value: new THREE.Color(.037, .049, .075) }, overcast: { value: 1 } }
  Object.assign(material.uniforms, uniforms)
  material.fragmentShader = 'uniform vec3 skyZenith;\nuniform vec3 skyHorizon;\nuniform float overcast;\n' + material.fragmentShader
    .replace('vec3 zenith = vec3(.006, .010, .020);', 'vec3 zenith = skyZenith;')
    .replace('vec3 horizon = mix(haze * 1.16, vec3(.060, .078, .115), .56);', 'vec3 horizon = skyHorizon;')
    .replace('sky = mix(sky, thunder, cover * .95);', 'cover *= overcast;\n    sky = mix(sky, thunder, cover * .95);')
    .replace('scud * .67);', 'scud * .67 * overcast);')
  material.needsUpdate = true
  return uniforms
}

// Everything that gives light and does not flicker like a fire, and what it stands for. Colour, power
// and hood come from the table (light-table.js).
function sources(bulbs, windows, lanterns, fronts) {
  const sites = [], switched = new Set()
  // Street standards and wall sconces: enamel shades, so the light goes down and the wall above is dark.
  for (const b of bulbs) {
    if (b.avenue) switched.add(b.id)
    sites.push({ id: b.id, kind: b.id.startsWith('sconce') ? 'sconce' : 'post', at: [b.at.x, b.at.y - .06, b.at.z], scale: b.strength * b.scale * b.scale })
  }
  // Lit windows. Neighbours on one wall count as one, so a shop front is not five lamps.
  const panels = []
  for (const w of windows) {
    if (w.y > 6.5) continue
    const power = w.strength * Math.min(4, w.w * w.h)
    const near = panels.find(p => p.nx === w.nx && p.nz === w.nz && Math.abs(p.y - w.y) < .7 && Math.hypot(p.x - w.x, p.z - w.z) < 2.6)
    if (!near) {
      panels.push({ ...w, power, tint: bulbTint(w.seed).map(v => v * power) })
      continue
    }
    const share = power / (near.power + power)
    near.x += (w.x - near.x) * share
    near.z += (w.z - near.z) * share
    near.tint = near.tint.map((v, k) => v + bulbTint(w.seed)[k] * power)
    near.power += power
  }
  panels.forEach((p, n) => {
    const id = 'window-' + (n + 1)
    if (Math.abs(p.x) < 12.5 && p.z > -28 && p.z < 26) switched.add(id)
    sites.push({ id, kind: 'window', at: [p.x + p.nx * .3, p.y, p.z + p.nz * .3], dir: [p.nx, -.45, p.nz], color: p.tint.map(v => v / p.power), scale: p.power })
  })
  // What the burning shop fronts throw on the wet pavement, behind whoever stands before them.
  fronts.forEach((f, n) => {
    const id = 'front-' + (n + 1)
    if (Math.abs(f.x) < 12.5 && f.z > -28 && f.z < 26) switched.add(id)
    sites.push({ id, kind: 'window', at: [f.x, f.y, f.z], dir: [f.nx, -.8, f.nz], color: f.cold ? [.68, .86, 1] : [1, .66, .36], scale: 2.5 })
  })
  DOORS.forEach(([x, z, nx, nz], i) => sites.push({ id: 'door-' + (i + 1), kind: 'door', at: [x, 2.5, z], dir: [nx, -.6, nz] }))
  for (const [kind, places] of Object.entries(PENDANTS)) places.forEach(([x, z], i) => sites.push({ id: kind + '-' + (i + 1), kind, at: [x, 2.98, z] }))
  // The hurricane lamps: two on the strike walls, four hung out along the avenue when the fusebox dies.
  crateLanterns.forEach(([x, y, z], i) => sites.push({ id: 'crate-' + (i + 1), kind: 'hurricane', at: [x, y + .12, z] }))
  lanterns.forEach((l, i) => sites.push({ id: 'hurricane-' + (i + 1), kind: 'hurricane', at: [l.position.x, l.position.y, l.position.z], scale: .9 }))
  // The stalled tram's own windows, which go with it when it is switched.
  const tram = vehicles.find(v => v.kind === 'tram')
  let n = 0
  for (const side of [-1, 1]) for (const dx of [-2, 2]) {
    sites.push({ id: 'tram-' + ++n, kind: 'tramWindow', at: [tram.x + dx, 2, tram.z + side * (tram.d / 2 + .3)], dir: [0, -.5, side], sweep: 12 })
  }
  // The signal boxes (rail-controls.js): a thing to walk to and use, so it shows its own beams.
  PANELS.forEach(({ x, z, side }, i) => {
    const barrier = boxes.find(b => b.kind === 'barrier' && Math.abs(b.x - x) < b.w / 2 && Math.abs(b.z - z) < b.d / 2 + .1)
    if (barrier) sites.push({ id: 'relay-' + (i + 1), kind: 'relay', at: [x - .285 * side, barrier.h + .6, z - .155 * side] })
  })
  // The gallery's two east-aisle lamps stand behind the long pillar: a hurricane lamp on its face.
  sites.push({ id: 'pillar-1', kind: 'hurricane', at: PILLAR, scale: .35 })
  const list = lampsFor('storm', sites)
  const carried = list.flatMap((l, i) => l.kind === 'tramWindow' ? [[i, l.x, l.y, l.z]] : [])
  const hung = lanterns.map((_, i) => list.findIndex(l => l.id === 'hurricane-' + (i + 1)))
  const windows_ = list.flatMap((l, i) => l.kind !== 'tramWindow' && (switched.has(l.id) || l.group === 'avenue') ? [i] : [])
  return { list, carried, hung, switched: windows_ }
}
