import * as THREE from 'three'
import { fires, rooms } from '../shared/storm.js'
import { buildCity } from './city.js'
import { buildFires, syncFireLight } from './fires.js'
import { buildWrecks } from './wrecks.js'
import { buildRainStreet, streetHeight } from './rainstreet.js'
import { buildSkyline, stormFlash } from './skyline.js'
import { buildStreetProps } from './streetprops.js'
import { buildRailControls } from './rail-controls.js'
import { buildLamps, avenueLit } from './lamps.js'
import { bakeGI } from './gi.js'
import { crateFill, crateLanterns } from './debris.js'
import { applyBake, loadBake } from './baked.js'
import { buildWeather, sheltered } from './weather.js'
import { materialsReady, setScanQuality } from './materials.js'
import { createOptics } from './optics.js'
import { breathe, compileAll, drawInParts } from './loading.js'
import { LightProbeGridWebGL } from 'three/addons/lighting/LightProbeGridWebGL.js'

export async function stageStorm(renderer, scene, camera, overlay, key, hemisphere, fill, quality, progress = (_done, _doing) => {}) {
  renderer.toneMapping = THREE.AgXToneMapping
  renderer.toneMappingExposure = 1.2
  scene.background = new THREE.Color(0x141b28)
  scene.fog = new THREE.Fog(scene.background, 13, 110)
  camera.position.set(0, 1.55, 29)
  camera.updateMatrixWorld()
  key.position.set(-20, 50, -38)
  key.color.set(0xc8dbff)
  // Moonlight only separates rooflines. The baked probes carry the fill, so the
  // hemisphere is a floor that keeps enemies from going to pure black.
  key.intensity = 1.15
  hemisphere.color.set(0x9db8e6)
  hemisphere.groundColor.set(0x4a4038)
  hemisphere.intensity = .36
  fill.color.set(0xc2d9ff)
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
    const flash = stormFlash(t)
    weather.update(t, flash)
    // Fusebox blackout: the amber goes and cold moonlight takes the avenue, so it
    // reads as a different night while bodies still cut against road and windows.
    const lit = avenueLit()
    key.intensity = (lit ? 1. : 2.2) + flash * 3.4
    hemisphere.intensity = (lit ? .28 : .56) + flash * .8
    snuffLevel.value = lit ? 0 : 1
    snuffTime.value = t
    gi?.set(lit ? 'lit' : 'dark')
    darkAt = lit ? null : darkAt ?? t
    const since = darkAt === null ? 0 : t - darkAt
    snuffSince.value = since
    for (const [material, on, off] of boards) material?.color.setScalar(lit ? on : off)
    lanterns.forEach((lantern, i) => {
      const burn = since > lantern.userData.after ? .85 + .15 * Math.sin(t * 9 + i * 2) * Math.sin(t * 5.3 + i) : 0
      lantern.visible = burn > 0
      poolLamps.value[standards.length + i]?.set(lantern.position.x, lantern.position.y, lantern.position.z, 16 * burn)
    })
    scene.environmentIntensity = lit ? .18 : .14
    rimLevel.value = lit ? .25 : .9
    standards.forEach((b, i) => poolLamps.value[i]?.set(b.at.x, b.at.y - .16, b.at.z, lit ? 190 * b.strength * b.scale : 0))
    // The hurricane lamps on the two strike walls burn whatever the fusebox does.
    crateLanterns.forEach(([x, y, z], i) => poolLamps.value[standards.length + lanterns.length + i]?.set(x, y, z, 70))
    crateFill.forEach(([x, y, z, strength], i) => poolLamps.value[standards.length + lanterns.length + crateLanterns.length + i]?.set(x, y, z, strength))
    // The pools already carry the avenue lamps; a runtime light there would double them.
    for (const l of lamps.lights) if (standards.some(b => b.at.x === l.position.x && b.at.z === l.position.z)) l.intensity = 0
    // Indoors the one real lamp has to pool over the baked fill.
    if (pool) pool.intensity *= 1.6
    syncFireLight(light, eye, fire.lights)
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
  let gi, darkAt = null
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
  const standards = lamps.bulbs.filter(b => b.avenue)
  soak(/** @type {any} */ (scene.getObjectByName('Weathered transit / canvas'))?.material)
  for (const name of ['pane', 'sign']) snuff(/** @type {any} */ (city.getObjectByName('Blackwater / ' + name))?.material)
  const pool = /** @type {THREE.PointLight} */ (city.getObjectByName('Blackwater / pooled interior light'))
  progress(.05, 'laying the streets')
  await materialsReady()
  await breathe()
  // Path-traced contact shadow on what never moves or burns: it only occludes indirect light. Applied before the
  // first render, so those materials compile once.
  if (bakeFiles) await applyBake({ group: scene, inPlace: true }, '/light/blackwater/', renderer, bakeFiles).catch(e => console.warn('no baked light', e))
  update(0, camera)
  progress(.08, 'mixing the paint')
  await breathe()
  // Bake the actual avenue once, from beside the tram line, so glass and wet
  // fabric catch the same windows, flames and cold sky as the visible scene.
  // The probe has to see the city without the environment, lamp pools and bounce light that come
  // after it, yet each of the three changes the shader. So all three are there from the start, giving
  // nothing, and the city is compiled once for the probe and the match alike. The same goes for the
  // lamps built after the arena (gunfire, two for the city's changes): their number is in the shader.
  const pmrem = new THREE.PMREMGenerator(renderer)
  const blank = pmrem.fromScene(new THREE.Scene(), 0, .12, 220, { size: 256 })
  scene.environment = overlay.environment = blank.texture
  scene.environmentIntensity = overlay.environmentIntensity = 0
  const lampPower = poolLamps.value.map(lamp => lamp.w)
  for (const lamp of poolLamps.value) lamp.w = 0
  pools(scene)
  const stand = Array.from({ length: rooms.length + 1 }, () => {
    const grid = new LightProbeGridWebGL(1, 1, 1, 2, 2, 2)
    ;/** @type {any} */ (grid)._ensureTextures()
    scene.add(grid)
    return grid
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
  for (const grid of stand) {
    scene.remove(grid)
    grid.dispose()
  }
  scene.remove(...unlit)
  scene.environment = overlay.environment = probe.texture
  blank.dispose()
  scene.environmentIntensity = .24
  overlay.environmentIntensity = .6
  progress(.28, 'bouncing the lamplight')
  await breathe()
  gi = await bakeBlackwater(renderer, scene, lamps)
  // The blackout's probe textures go up now, not on the frame the fusebox dies.
  for (const texture of gi.textures) if (!texture.isRenderTargetTexture) renderer.initTexture(texture)
  console.info('Blackwater bounce light', gi.stats)
  // Only now: the bake already counts these lamps as emitters.
  lampPower.forEach((power, i) => { poolLamps.value[i].w = power })
  pools(scene)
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

// The avenue standards as real light: a pool on the wet road and the wall behind,
// dark between them, all gone when the fusebox dies. Only two runtime lights
// exist, so these run through the same BRDF from a short uniform list.
const poolLamps = { value: Array.from({ length: 20 }, () => new THREE.Vector4()) }, pooled = new WeakSet()
function pools(root) {
  standard(root, pooled, material => patch(material, 'pool', { poolLamps, moon: snuffLevel }, 'uniform vec4 poolLamps[20];\nuniform float moon;\n',
    '#include <lights_fragment_maps>', `{
      ${spot}
      if (abs(spot.x) < 10.8) for (int i = 0; i < 20; i++) {
        vec3 to = poolLamps[i].xyz - spot;
        float d2 = dot(to, to);
        if (poolLamps[i].w <= 0. || d2 > 56.) continue;
        float window = 1. - d2 * d2 / 3136.;
        // A shaded lantern throws a cone down: a bright disc with dark road between
        // lamps. Wet asphalt is nearly black, so upward faces get extra to show it.
        float cone = mix(.1, 1., smoothstep(.55, .93, to.y * inversesqrt(d2)));
        float up = max(0., dot(geometryNormal, (viewMatrix * vec4(0., 1., 0., 0.)).xyz));
        IncidentLight lamp;
        lamp.direction = normalize((viewMatrix * vec4(to, 0.)).xyz);
        lamp.color = vec3(1., .53, .23) * poolLamps[i].w * window * window / (d2 + 1.5) * cone * (1. + 1.8 * up);
        lamp.visible = true;
        RE_Direct(lamp, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
      }
      // Blackout: moonlight catches the tops of cover and the kerb line.
      float above = max(0., dot(geometryNormal, (viewMatrix * vec4(0., 1., 0., 0.)).xyz));
      if (abs(spot.x) < 10.8) reflectedLight.indirectDiffuse += (diffuseColor.rgb * vec3(.2, .34, .62) + vec3(.004, .007, .015))
        * moon * above * above * smoothstep(.05, .08, spot.y);
    }
    `))
}

// Backlight on people: a cold sky edge from a few metres out, so a dark coat still
// parts from a dark wall at 20 m. The lamps light them too.
const rimLevel = { value: .25 }, rimmed = new WeakSet()
function rim(body) {
  pools(body)
  standard(body, rimmed, material => patch(material, 'rim', { rimLevel }, 'uniform float rimLevel;\n',
    '#include <opaque_fragment>', `
    float away = 1. - saturate(dot(normal, normalize(vViewPosition)));
    outgoingLight += vec3(.22, .34, .62) * rimLevel * away * away * away * smoothstep(4., 14., length(vViewPosition));
    `))
}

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

// Practical lamps the runtime cannot all afford as real lights.
const pendants = [
  ...[-17.55, -11.95].flatMap(x => [12.6, 19.1].map(z => ({ x, y: 2.72, z, color: 0xffc98e, power: 18 }))),
  ...[18.86, 25.14].flatMap(x => [-17, -11, -5].map(z => ({ x, y: 2.72, z, color: 0xffdfb0, power: 18 }))),
  ...[11.95, 17.55].flatMap(x => [8, 11, 14].map(z => ({ x, y: 2.86, z, color: 0xc4d4c0, power: 11 })))
]

function bakeBlackwater(renderer, scene, lamps) {
  const hide = [...lamps.lights]
  // Dense or tiny dressing costs most of each probe render and barely changes the bounce.
  const skip = /cover \/|forged iron|Weathered transit|Vesper|terminus|rails|flanges|kerbs|rust|fittings|opaline/
  scene.traverse(o => {
    if (o.isMesh && skip.test(o.name) || o.isPoints || o.geometry?.isInstancedBufferGeometry && !o.name.startsWith('Fire /') ||
        o.name === 'Blackwater / pooled interior light') hide.push(o)
  })
  // One box for the street and an inset box per room, so lamplight stays on its side of the wall.
  const inside = rooms.map(r => ({
    min: [r.x - r.w / 2 + .4, -.1, r.z - r.d / 2 + .4], max: [r.x + r.w / 2 - .4, 4.2, r.z + r.d / 2 - .4],
    spacing: [3, 2.1, 3]
  }))
  return bakeGI(renderer, scene, {
    file: '/light/storm.json',
    bounces: 2,
    volumes: [{ min: [-36, -.1, -36], max: [36, 8, 36], spacing: [5.6, 2.7, 5.6] }, ...inside],
    // Fusebox blackout: the same bake with the avenue's probes turned right down.
    states: { dark: { box: [-9, -27, 9, 24], scale: .14 } },
    emitters: [...pendants, ...lamps.bulbs.map(b => ({
      x: b.at.x, y: b.at.y - .34, z: b.at.z, color: 0xffc486,
      power: 105 * b.strength * b.scale
    }))],
    hide
  })
}
