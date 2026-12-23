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
import { buildWeather, sheltered } from './weather.js'
import { materialsReady, setScanQuality } from './materials.js'
import { createOptics } from './optics.js'

export async function stageStorm(renderer, scene, camera, overlay, key, hemisphere, fill, quality) {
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
    key.intensity = (lit ? 1.15 : 2.4) + flash * 3.4
    hemisphere.intensity = (lit ? .36 : .9) + flash * .8
    gi?.set(lit ? 'lit' : 'dark')
    scene.environmentIntensity = lit ? .24 : .3
    rimLevel.value = lit ? .25 : .5
    lamps.bulbs.forEach((b, i) => rimLamps.value[i]?.set(b.at.x, b.at.y, b.at.z, b.avenue && !lit ? 0 : b.strength * b.scale))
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
  let gi
  const pool = /** @type {THREE.PointLight} */ (city.getObjectByName('Blackwater / pooled interior light'))
  await materialsReady()
  update(0, camera)
  // Bake the actual avenue once, from beside the tram line, so glass and wet
  // fabric catch the same windows, flames and cold sky as the visible scene.
  const pmrem = new THREE.PMREMGenerator(renderer)
  const probe = pmrem.fromScene(scene, 0, .12, 220, { size: 256, position: new THREE.Vector3(0, 2.25, 22) })
  pmrem.dispose()
  scene.environment = overlay.environment = probe.texture
  scene.environmentIntensity = .24
  overlay.environmentIntensity = .6
  gi = await bakeBlackwater(renderer, scene, lamps)
  console.info('Blackwater bounce light', gi.stats)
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
    draw(time) { optics.draw(scene, camera, time, audio.flash) }
  }
}

// Backlight on people from the lamps near them plus a cold sky edge, only from a few
// metres out, so a dark coat still parts from a dark wall at 20 m. Chained onto
// whatever shader the body already has.
const rimLevel = { value: .25 }, rimmed = new WeakSet()
const rimLamps = { value: Array.from({ length: 32 }, () => new THREE.Vector4()) }
function rim(body) {
  body.traverse(node => {
    const material = /** @type {any} */ (node).material
    if (!material?.isMeshStandardMaterial || rimmed.has(material)) return
    rimmed.add(material)
    const compile = material.onBeforeCompile, key = material.customProgramCacheKey()
    material.onBeforeCompile = (shader, renderer) => {
      compile.call(material, shader, renderer)
      shader.uniforms.rimLevel = rimLevel
      shader.uniforms.rimLamps = rimLamps
      shader.fragmentShader = 'uniform float rimLevel;\nuniform vec4 rimLamps[32];\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
        float away = 1. - saturate(dot(normal, normalize(vViewPosition)));
        vec3 at = ((vec4(-vViewPosition, 1.) - viewMatrix[3]) * viewMatrix).xyz;
        vec3 facing = transformNormalByInverseViewMatrix(normal, viewMatrix);
        float warm = 0.;
        for (int i = 0; i < 32; i++) {
          vec3 to = rimLamps[i].xyz - at;
          float far = dot(to, to) + .01;
          warm += rimLamps[i].w * max(dot(facing, to * inversesqrt(far)), 0.) / (1. + far * .12);
        }
        outgoingLight += (vec3(1., .66, .34) * min(warm, 1.) * .55 + vec3(.22, .34, .62) * rimLevel)
          * away * away * smoothstep(4., 14., length(vViewPosition));
        #include <opaque_fragment>`)
    }
    material.customProgramCacheKey = () => 'rim|' + key
    material.needsUpdate = true
  })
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
    states: { dark: { box: [-9, -27, 9, 24], scale: .22 } },
    emitters: [...pendants, ...lamps.bulbs.map(b => ({
      x: b.at.x, y: b.at.y - .34, z: b.at.z, color: 0xffc486,
      power: 66 * b.strength * b.scale
    }))],
    hide
  })
}
