import * as THREE from 'three'
import { fires } from '../shared/storm.js'
import { buildCity } from './city.js'
import { buildFires, syncFireLight } from './fires.js'
import { buildWrecks } from './wrecks.js'
import { buildRainStreet, streetHeight } from './rainstreet.js'
import { buildSkyline, stormFlash } from './skyline.js'
import { buildStreetProps } from './streetprops.js'
import { buildRailControls } from './rail-controls.js'
import { buildLamps } from './lamps.js'
import { buildWeather, sheltered } from './weather.js'
import { materialsReady, setScanQuality } from './materials.js'
import { createOptics } from './optics.js'

export async function stageStorm(renderer, scene, camera, overlay, key, hemisphere, fill, quality) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  scene.background = new THREE.Color(0x56647a)
  scene.fog = new THREE.Fog(scene.background, 13, 110)
  camera.position.set(0, 1.55, 29)
  camera.updateMatrixWorld()
  key.position.set(-20, 50, -38)
  key.color.set(0xc8dbff)
  key.intensity = 1.2
  hemisphere.color.set(0xc3daff)
  hemisphere.groundColor.set(0x635f61)
  hemisphere.intensity = 1.1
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
  const light = new THREE.PointLight(0xff8329, 0, 15, 2)
  overlay.add(light)
  const optics = createOptics(renderer)
  const audio = { flash: 0, weatherTime: 0, fireDist: 100, firePan: 0, sheltered: false }
  function update(t, eye, tram = null, sky = 1) {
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
    key.intensity = 1.2 + flash * 3.4
    hemisphere.intensity = 1.10 + flash * .84
    syncFireLight(light, eye, fire.lights)
    light.intensity *= sky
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
  await materialsReady()
  update(0, camera)
  // Bake the actual avenue once, from beside the tram line, so glass and wet
  // fabric catch the same windows, flames and cold sky as the visible scene.
  const pmrem = new THREE.PMREMGenerator(renderer)
  const probe = pmrem.fromScene(scene, 0, .12, 220, { size: 256, position: new THREE.Vector3(0, 2.25, 22) })
  pmrem.dispose()
  scene.environment = overlay.environment = probe.texture
  scene.environmentIntensity = .48
  overlay.environmentIntensity = .77
  return {
    audio, update, streetHeight, city, street:street.group,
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
