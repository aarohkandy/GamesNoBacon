import * as THREE from 'three'
import { shelterLight } from './shelter-light.js'
import { mapId, boxes } from '../shared/arena.js'
import { eyeHeight, visible } from '../shared/physics.js'
import { GEAR, shotSpread, shotRise } from '../shared/gear.js'
import { materialsReady, setScanQuality } from './materials.js'
import { createAvatar, createViewModel } from './models.js'
import { createEffects } from './effects.js'

const { damp, lerp } = THREE.MathUtils
const presets = {
  low: { density: .8, shadow: 1024, budget: 1280 * 800 },
  medium: { density: 1.15, shadow: 2048, budget: 1920 * 1080 },
  high: { density: 1.75, shadow: 3072, budget: 2560 * 1440 }
}
const alpine = mapId === 'ridge'
const storm = mapId === 'storm'
const angleDelta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))

// Keep mouse travel consistent in screen space throughout the focus
// transition. The dot stays fixed while the four arms show the spread.
export function createAimFeedback(baseFov) {
  const base = Math.tan(baseFov * Math.PI / 360)
  const info = { gap: 5, sensitivity: 1 }
  let gap = info.gap, rise = 0
  function update(view, fov, height, dt, snap = false) {
    const scale = Math.tan(fov * Math.PI / 360)
    info.sensitivity = scale / base
    const radius = Math.tan(shotSpread(view)) * height / (2 * scale)
    const target = Math.max(3.5, Math.min(36, height * .032, radius))
    gap = snap ? target : damp(gap, target, target > gap ? 38 : 22, dt)
    info.gap = Math.round(gap * 2) / 2
    const offset = shotRise(view.bloom)
    rise = snap ? offset : damp(rise, offset, 40, dt)
    return rise
  }
  return { info, update }
}

export async function createRenderer(canvas, quality) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !storm || quality !== 'low', powerPreference: 'high-performance' })
  renderer.autoClear = false
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(70, 1, .05, 400)
  camera.rotation.order = 'YXZ'
  camera.layers.enable(1)
  scene.background = new THREE.Color(alpine ? 0xc5d2e4 : 0xc0d9e3)
  scene.fog = new THREE.Fog(scene.background, 50, alpine ? 255 : 210)
  const key = new THREE.DirectionalLight(alpine ? 0xffddb4 : 0xfff1d6, alpine ? 2.48 : 2.15)
  if (alpine) key.position.set(-37, 39, 24)
  else key.position.set(40, 64, 26)
  key.castShadow = true
  Object.assign(key.shadow.camera, { left: -51, right: 51, top: 51, bottom: -51, near: 1, far: 165 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias = -.00016
  key.shadow.normalBias = .028
  key.shadow.radius = 1.55
  const hemi = new THREE.HemisphereLight(alpine ? 0xc4d9ff : 0xe2f2ff, alpine ? 0x9ea9bb : 0xdec1a6, 1.75)
  scene.add(key, key.target, hemi)

  const overlay = new THREE.Scene()
  const hands = new THREE.PerspectiveCamera(68, 1, .01, 5)
  const fill = new THREE.DirectionalLight(0xfff5de, 2)
  fill.position.set(-3, 6, 3)
  const ambient = new THREE.HemisphereLight(storm ? 0xa8c3ec : 0xe5f4ff, storm ? 0x655751 : 0xe5c5aa, storm ? 1.16 : 1.75)
  overlay.add(hands, fill, ambient)
  let weather, district, building
  if (storm) {
    const { stageStorm } = await import('./storm-scene.js')
    district = await stageStorm(renderer, scene, camera, overlay, key, hemi, fill, quality)
    building = district.city
  } else if (alpine) {
    const [{ buildRidge, configureRidgeLighting }, { buildAlpine }] = await Promise.all([
      import('./ridge.js'), import('./alpine.js')
    ])
    setScanQuality(quality)
    building = buildRidge(scene, quality)
    weather = buildAlpine(scene, quality)
    configureRidgeLighting(scene, overlay, key, hemi, renderer)
    await materialsReady()
    // Catch the actual warm window bands and blue snow in the visor and
    // anodized equipment. One small probe at load, never a per-frame pass.
    const probe = new THREE.PMREMGenerator(renderer)
    try {
      const radiance = probe.fromScene(scene, 0, .18, 310, {
        size: quality === 'low' ? 64 : 128, position: new THREE.Vector3(-3, 1.65, 25)
      })
      scene.environment = overlay.environment = radiance.texture
      scene.environmentIntensity = .18
      overlay.environmentIntensity = .72
    } finally {
      probe.dispose()
    }
  } else {
    const [{ buildArena, configureCapeLighting }, { buildScenery }] = await Promise.all([
      import('./arena.js'), import('./scenery.js')
    ])
    building = buildArena(scene, quality)
    weather = buildScenery(scene, quality)
    configureCapeLighting(scene, overlay, key, hemi)
  }
  const shelter = shelterLight(boxes, building.userData.lamps)
  shelter.install(building)
  if (district) shelter.install(district.street)
  const outside = overlay.environmentIntensity
  const skyColor = ambient.color.clone()
  const lampColor = new THREE.Color(0xffb271)
  const tubeColor = new THREE.Color(0xbadfff)
  const rim = new THREE.DirectionalLight(storm ? 0xafcdf9 : 0xc4e1ff, .68)
  if (storm) rim.position.set(2, 5, 3)
  else rim.position.set(-4, 2.8, -3.6)
  const skyRim = rim.position.clone().normalize()
  const skyTint = rim.color.clone()
  const lampDirection = new THREE.Vector3()
  const shoulder = new THREE.Vector3()
  overlay.add(rim)
  const daylight = { key: alpine ? fill.intensity : 2.74, ambient: alpine ? 1.43 : 1.38 }
  const rig = createViewModel(hands)
  const squad = new THREE.Group()
  scene.add(squad)
  const avatars = []
  const effects = createEffects(squad)
  const frustum = new THREE.Frustum()
  const matrix = new THREE.Matrix4()
  const body = new THREE.Sphere(new THREE.Vector3(), 1.5)
  const baseFov = storm ? 65 : 72
  const aim = createAimFeedback(baseFov)
  const state = { time: 0, viewId: -1, height: 1.55, kick: 0, roll: 0, stride: 0, bob: 0 }
  let preset, currentQuality, shadowAt = -1, openSky = 1, viewportHeight = 1
  function resize() {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight)
    const pixelRatio = Math.min(devicePixelRatio, preset.density, Math.sqrt(preset.budget / (w * h)))
    viewportHeight = h
    renderer.setDrawingBufferSize(w, h, pixelRatio)
    camera.aspect = hands.aspect = w / h
    camera.updateProjectionMatrix()
    hands.updateProjectionMatrix()
    district?.resize(currentQuality)
    if (storm) shelter.install(building)
  }
  function settings(newQuality) {
    const next = presets[newQuality]
    if (next === preset) return
    preset = next
    currentQuality = newQuality
    if (alpine) setScanQuality(newQuality)
    key.shadow.mapSize.set(preset.shadow, preset.shadow)
    if (key.shadow.map) {
      key.shadow.map.dispose()
      key.shadow.map = null
    }
    renderer.shadowMap.needsUpdate = true
    resize()
  }
  settings(quality)
  window.addEventListener('resize', resize)
  function aimCamera(view, dt, look, age) {
    const direct = state.viewId !== view.id
    if (direct) {
      state.kick = state.roll = 0
      state.height = eyeHeight(view)
      state.viewId = view.id
    }
    const speed = Math.hypot(view.vx, view.vz)
    const side = Math.cos(view.yaw) * view.vx - Math.sin(view.yaw) * view.vz
    state.stride += speed * dt * 1.92
    state.bob = damp(state.bob, view.grounded ? speed * .0028 : 0, 14, dt)
    state.height = damp(state.height, eyeHeight(view), 18, dt)
    state.kick = damp(state.kick, 0, 20, dt)
    state.roll = damp(state.roll, -side * .00165, 13, dt)
    const focused = view.aim && !view.reload && !view.interact
    const target = focused ? (view.gun === 'prism' ? 33 : 58) : baseFov
    const fov = direct || Math.abs(camera.fov - target) < .001 ? target : damp(camera.fov, target, 20, dt)
    const rise = aim.update(view, fov, viewportHeight, dt, direct)
    if (camera.fov !== fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    camera.position.set(view.x, view.y + state.height + Math.cos(state.stride * 2) * state.bob, view.z)
    camera.rotation.set(view.pitch + rise + state.kick * aim.info.sensitivity, view.yaw, state.roll, 'YXZ')
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    rig.update({
      ...view, mapId, speed, fireAge: age, reloadTime: GEAR[view.gun].reload,
      time: state.time, swayX: look.x, swayY: look.y
    }, dt)
  }
  function drawPlayers(game, view, dt) {
    for (const [i, p] of game.players.entries()) {
      const avatar = avatars[i] ??= createAvatar(p.team)
      const group = avatar.group
      if (!group.parent) squad.add(group)
      body.center.set(p.x, p.y + .9, p.z)
      group.visible = p.id !== view.id && !p.hidden && !p.waiting && (frustum.intersectsSphere(body) || camera.position.distanceToSquared(body.center) < 64) &&
        (p.alive || game.time - p.eliminatedAt < 4)
      if (!group.visible) continue
      const speed = Math.hypot(p.vx, p.vz)
      group.position.set(p.x, p.y <= .001 && district ? district.streetHeight(p.x,p.z) : p.y, p.z)
      group.rotation.y = p.yaw
      avatar.update({
        ...p, mapId, speed, fireAge: game.time - p.lastShot, reloadTime: GEAR[p.gun].reload,
        time: state.time, forward: -(Math.sin(p.yaw) * p.vx + Math.cos(p.yaw) * p.vz) / (speed || 1),
        strafe: (Math.cos(p.yaw) * p.vx - Math.sin(p.yaw) * p.vz) / (speed || 1)
      }, dt)
      if (group.userData.litWeapon !== p.gun) {
        shelter.install(group)
        group.userData.litWeapon = p.gun
      }
      // Keep posing through overlaps so stepping apart resumes the current gait.
      if (avatar.clipsCamera(camera, view.team, eyeHeight(p))) group.visible = false
    }
  }
  let openingShot = false
  function draw(game, view, dt, look) {
    state.time += dt
    weather?.(state.time, game?.phase, game?.round, openingShot)
    openingShot = false
    squad.visible = !!game
    if (!game) {
      state.viewId = -1
      const drift = Math.sin(state.time * .068)
      if (storm) {
        camera.position.set(1.72 + drift * .7, 1.83 + .11 * Math.sin(state.time * .14), 26.9 + drift * .83)
        camera.lookAt(-4.1 + drift * .4, 3.08, 12)
      } else if (alpine) {
        camera.position.set(4 + drift * 2.4, 11.5 + Math.sin(state.time * .17) * .42, 24 - drift * 1.8)
        camera.lookAt(-27, 7, -16)
      } else {
        camera.position.set(-8 + drift * 2.8, 11.2 + Math.sin(state.time * .17) * .37, 10 - drift * 1.9)
        camera.lookAt(-35, 5.4, -2)
      }
      camera.fov = storm ? 58 : 53
      camera.updateProjectionMatrix()
    } else {
      aimCamera(view, dt, look, game.time - view.lastShot)
      drawPlayers(game, view, dt)
      effects.update(game, view, dt, camera)
    }
    camera.updateMatrixWorld()
    const pos = camera.position
    // The hands cross the lintel just ahead of the eye. Keep the sample
    // inside the player's collision radius even when pressing into cover.
    camera.getWorldDirection(shoulder).multiplyScalar(.3).add(pos)
    const {sky,lamp,warm,cool} = shelter.at(shoulder.x,shoulder.y-.18,shoulder.z,lampDirection)
    const flash = district?.update(state.time, camera, game?.tram, sky) ?? 0
    if (game && state.time >= shadowAt) {
      renderer.shadowMap.needsUpdate = true
      shadowAt = state.time + (currentQuality === 'low' ? .095 : currentQuality === 'medium' ? .045 : .018)
    }
    if (district) district.draw(state.time)
    else {
      renderer.clear()
      renderer.render(scene, camera)
    }
    if (game && view.alive) {
      // Move the world-space key into the camera-local first-person rig.
      fill.position.copy(key.position).transformDirection(camera.matrixWorldInverse)
      const lit = visible(pos.x, pos.z, pos.x + key.position.x, pos.z + key.position.z, pos.y, pos.y + key.position.y)
      const bounce = .105 + .895 * sky
      openSky = damp(openSky, lit ? 1 : .12, 9, dt)
      fill.intensity = (storm ? 1.7 + flash * 2.8 : daylight.key) * openSky * bounce
      ambient.color.copy(skyColor).lerp(lampColor, .78 * warm).lerp(tubeColor, .76 * cool)
      ambient.intensity = (storm ? 1.45 + flash * .9 : daylight.ambient * (.78 + openSky * .22)) * bounce + lamp * .36
      const weight = Math.min(1,lamp*2)
      rim.position.copy(skyRim).lerp(lampDirection.transformDirection(camera.matrixWorldInverse),weight)
      rim.color.copy(skyTint).lerp(lampColor,weight).lerp(tubeColor,Math.min(1,cool*2))
      rim.intensity = (storm ? .68 : .36 + .55 * openSky) * bounce + lamp * .86
      overlay.environmentIntensity = outside * bounce + .036 * lamp
      overlay.environmentRotation.setFromRotationMatrix(camera.matrixWorldInverse)
      renderer.clearDepth()
      renderer.render(overlay, hands)
    }

  }
  function shot(e, local) {
    // The renderer only receives revealed shots. Distant sounds stay private.
    openingShot ||= e.type === 'shot'
    effects.shot(e, local)
    if (local) state.kick = Math.min(.018, state.kick + GEAR[e.gun].kick * .42)
  }
  return {
    draw, shot, settings, weather: district?.audio,
    get aimInfo() { return aim.info }
  }
}

// Smooth remote motion between 30 Hz snapshots without delaying local look.
export function interpolate(previous, game, amount, myId) {
  if (!previous || previous.round !== game.round || amount >= 1) return game
  const players = game.players.map((p, i) => {
    const q = previous.players[i]
    if (p.hidden || q?.hidden || p.id === myId || q?.id !== p.id || q.alive !== p.alive) return p
    return {
      ...p, x: lerp(q.x, p.x, amount), y: lerp(q.y, p.y, amount), z: lerp(q.z, p.z, amount),
      yaw: q.yaw + angleDelta(q.yaw, p.yaw) * amount, pitch: lerp(q.pitch, p.pitch, amount)
    }
  })
  return { ...game, players }
}
