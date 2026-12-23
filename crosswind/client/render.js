import * as THREE from 'three'
import { mapId } from '../shared/arena.js'
import { eyeHeight, visible } from '../shared/physics.js'
import { GEAR, shotSpread, recoil } from '../shared/gear.js'
import { materialsReady, setScanQuality } from './materials.js'
import { createAvatar, createViewModel } from './models.js'
import { loadHumans } from './avatars.js'
import { createEffects } from './effects.js'
import { buildMemory } from './memory.js'
import { createCapSpin } from './hitfx.js'
import { stillShadows } from './still-shadows.js'
import { breathe, compileAll, drawInParts, uploadAll } from './loading.js'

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
function backlight(level) {
  const done = new WeakSet()
  return body => body.traverse(object => {
    for (const material of [object.material].flat()) {
      if (!material?.isMeshStandardMaterial || done.has(material)) continue
      done.add(material)
      const before = material.onBeforeCompile, key = material.customProgramCacheKey()
      material.onBeforeCompile = (shader, renderer) => {
        before.call(material, shader, renderer)
        shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
          float edgeAway = 1. - saturate(dot(normal, normalize(vViewPosition)));
          outgoingLight += vec3(.55, .66, .82) * ${level.toFixed(3)} * edgeAway * edgeAway * edgeAway * smoothstep(6., 18., length(vViewPosition));
          #include <opaque_fragment>`)
      }
      material.customProgramCacheKey = () => key + 'edge' + level
    }
  })
}

export function createAimFeedback(baseFov) {
  const base = Math.tan(baseFov * Math.PI / 360)
  const info = { gap: 5, sensitivity: 1, turn: 0 }
  let gap = info.gap, rise = 0
  function update(view, fov, height, dt, snap = false) {
    const scale = Math.tan(fov * Math.PI / 360)
    info.sensitivity = scale / base
    const radius = Math.tan(shotSpread(view)) * height / (2 * scale)
    const target = Math.max(3.5, Math.min(36, height * .032, radius))
    gap = snap ? target : damp(gap, target, target > gap ? 38 : 22, dt)
    info.gap = Math.round(gap * 2) / 2
    const kick = recoil(view)
    rise = snap ? kick.pitch : damp(rise, kick.pitch, 40, dt)
    info.turn = snap ? kick.yaw : damp(info.turn, kick.yaw, 40, dt)
    return rise
  }
  return { info, update }
}

export async function createRenderer(canvas, quality, progress = (_done, _doing) => {}) {
  // Ask for the players now, so their files arrive while the arena is being built.
  const humans = loadHumans()
  progress(.04, 'reading the city')
  await breathe()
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
  let weather, district
  if (storm) {
    const { stageStorm } = await import('./storm-scene.js')
    district = await stageStorm(renderer, scene, camera, overlay, key, hemi, fill, quality, progress)
  } else if (alpine) {
    const [{ buildRidge, configureRidgeLighting }, { buildAlpine }] = await Promise.all([
      import('./ridge.js'), import('./alpine.js')
    ])
    setScanQuality(quality)
    buildRidge(scene, quality)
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
    buildArena(scene, quality)
    weather = buildScenery(scene, quality)
    configureCapeLighting(scene, overlay, key, hemi, renderer)
  }
  progress(.3, 'calling the squads')
  await humans
  const rim = new THREE.DirectionalLight(storm ? 0xafcdf9 : 0xc4e1ff, .68)
  if (storm) rim.position.set(2, 5, 3)
  else rim.position.set(-4, 2.8, -3.6)
  overlay.add(rim)
  const daylight = { key: alpine ? fill.intensity : 2.74, ambient: alpine ? 1.43 : 1.38 }
  const rig = createViewModel(hands)
  const squad = new THREE.Group()
  scene.add(squad)
  const shoves = new Map(), blow = { t: 1, from: 0, size: 0 }
  // Blackwater brings its own back light. In open daylight a thin line of sky on the
  // shoulders keeps a man from melting into the street behind him.
  const edged = district ? null : backlight(alpine ? .3 : .2)
  if (storm) stillShadows(renderer, key, [squad, scene.getObjectByName('Blackwater tram')])
  // Layer 2 holds what only the puddle mirror draws: the players' stand-ins.
  scene.onBeforeRender = (_, __, view) => { if (view.name === 'Blackwater reflected view') view.layers.enable(2) }
  // Layer 3 holds the players' shadow meshes: the camera takes it up for the shadow
  // map only, after the main view has already listed what it will draw.
  const castShadows = renderer.shadowMap.render
  renderer.shadowMap.render = function (lights, scene, view) {
    view.layers.enable(3)
    castShadows.call(this, lights, scene, view)
    view.layers.disable(3)
  }
  const avatars = []
  const effects = createEffects(squad)
  // The city remembers: caps of the dead, and what each map lets you change.
  const memory = buildMemory(scene, district?.streetHeight)
  const lamps = storm ? await import('./lamps.js') : null
  const changes = (await import('./city-changes.js')).buildCityChanges(scene, mapId)
  const caps = createCapSpin(squad)
  let capRound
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
  // Everything a match can show is built, compiled and sent to the GPU behind the loading
  // screen: one frame with nothing hidden or culled. Otherwise each arrives mid-fight as a hitch.
  async function warm() {
    // Stands for any render target: what is drawn into one needs a different shader from the screen's.
    const linear = new THREE.WebGLRenderTarget(1, 1)
    const painting = (from, share) => part => progress(from + share * part, 'mixing the paint')
    // The ice's reflection, taken once while everything is as it stands at kick-off.
    if (alpine) {
      await compileAll(renderer, scene, camera, linear, painting(.45, .08))
      // The reflection is drawn into half float: its pipelines, a few at a time.
      const half = new THREE.WebGLRenderTarget(64, 64, { type: THREE.HalfFloatType })
      await drawInParts([scene], () => {
        renderer.setRenderTarget(half)
        renderer.render(scene, camera)
        renderer.setRenderTarget(null)
      }, painting(.53, .07))
      half.dispose()
    }
    changes.capture?.(renderer, camera)
    for (let i = 0; i < 10; i++) {
      const avatar = avatars[i] = createAvatar(i < 5 ? 'a' : 'b')
      squad.add(avatar.group)
      for (const gun in GEAR) avatar.update({ id: i + 1, gun, alive: true }, .016)
      // After the update: the body and its guns only exist from the first one.
      district?.rim?.(avatar.group)
      edged?.(avatar.group)
      // Ten bodies in one go would hold the page for a second.
      await breathe()
    }
    for (const gun in GEAR) rig.update({ id: 0, gun, mapId }, .016)
    effects.warm()
    caps.spin({ x: 0, y: 0, z: 0, tx: 0, ty: 2, tz: 1 })
    camera.updateMatrixWorld()
    district?.update(0, camera)
    const was = [], empty = [], casters = []
    for (const root of [scene, overlay]) root.traverse((/** @type {any} */ o) => {
      // Lights keep their state: their number is compiled into every material.
      if ("isLight" in o) return
      // The renderer skips an empty batch, shader and all, so each holds one for this frame.
      if (o.isInstancedMesh && !o.count) empty.push(o), o.count = 1
      if (o.isMesh && o.castShadow && root === scene) casters.push(o)
      was.push([o, o.visible, o.frustumCulled])
      o.visible = true
      o.frustumCulled = false
    })
    await uploadAll(renderer, [scene, overlay], part => progress(.35 + .1 * part, 'hanging the signs'))
    await compileAll(renderer, scene, camera, district ? linear : null, painting(.6, .25))
    await compileAll(renderer, overlay, hands, null, painting(.85, .05))
    linear.dispose()
    progress(.9, 'lighting the lamps')
    await breathe()
    const frame = () => {
      renderer.shadowMap.needsUpdate = true
      if (district) {
        district.reflect()
        district.draw(0)
      } else {
        renderer.clear()
        renderer.render(scene, camera)
      }
    }
    // The mirror only draws for a camera standing above the road.
    if (camera.position.y < 1) {
      camera.position.set(0, 1.65, 22)
      camera.updateMatrixWorld()
    }
    const lighting = (from, share) => part => progress(from + share * part, 'lighting the lamps')
    await drawInParts([scene, overlay], () => {
      renderer.shadowMap.needsUpdate = true
      if (district) district.draw(0)
      else {
        renderer.clear()
        renderer.render(scene, camera)
      }
      renderer.clearDepth()
      renderer.render(overlay, hands)
    }, lighting(.9, .05))
    // The mirror last, the same way.
    if (district) await drawInParts([scene], () => district.reflect(true), lighting(.95, .03))
    frame()
    // All casters share one shadow shader, chosen by whichever mesh is in hand when the kind
    // changes (skinned body to wall and back). So each kind takes a turn beside a body.
    const kinds = new Map(casters.map(o => {
      const m = [o.material].flat()[0]
      return [[m.side, !!m.map, !!o.isInstancedMesh, !!o.isSkinnedMesh].join(), o]
    }))
    const body = casters.find(o => o.isSkinnedMesh)
    for (const o of casters) o.castShadow = false
    let turn = 0
    for (const one of kinds.values()) {
      one.castShadow = true
      if (body) body.castShadow = true
      frame()
      one.castShadow = false
      progress(.98 + .01 * ++turn / kinds.size, 'lighting the lamps')
      await breathe()
    }
    for (const o of casters) o.castShadow = true
    renderer.shadowMap.needsUpdate = true
    renderer.clearDepth()
    renderer.render(overlay, hands)
    for (const [o, visible, culled] of was) {
      o.visible = visible
      o.frustumCulled = culled
    }
    for (const o of empty) o.count = 0
    caps.clear()
  }
  await warm()
  progress(1, 'ready')
  function aimCamera(view, dt, look, age) {
    const direct = state.viewId !== view.id
    if (direct) {
      state.kick = state.roll = 0
      blow.t = 1
      state.height = eyeHeight(view)
      state.viewId = view.id
    }
    const speed = Math.hypot(view.vx, view.vz)
    const side = Math.cos(view.yaw) * view.vx - Math.sin(view.yaw) * view.vz
    state.stride += speed * dt * 1.92
    state.bob = damp(state.bob, view.grounded ? speed * .0028 : 0, 14, dt)
    state.height = damp(state.height, eyeHeight(view), 18, dt)
    state.kick = damp(state.kick, 0, 30, dt)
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
    // Being hit moves the eye toward the blow and back again; it never moves the aim.
    blow.t += dt
    const jolt = blow.t < .05 ? blow.t / .05 : Math.max(0, 1 - (blow.t - .05) / .17) ** 2
    const reach = jolt * blow.size
    camera.rotation.set(view.pitch + rise + state.kick * aim.info.sensitivity + Math.cos(blow.from) * reach * .6,
      view.yaw + aim.info.turn + Math.sin(blow.from) * reach, state.roll + Math.sin(blow.from) * reach * .7 + (view.roll || 0), 'YXZ')
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    // Falling, the arms drop out of the frame before the head reaches the road.
    const fall = view.fall || 0
    rig.group.position.y = -1.1 * fall * fall
    rig.group.rotation.x = -.9 * fall
    rig.update({
      ...view, ...(fall ? { alive: true, reload: 0 } : null), mapId, speed, fireAge: age, reloadTime: GEAR[view.gun].reload,
      time: state.time, swayX: look.x, swayY: look.y
    }, dt)
  }
  function drawPlayers(game, view, dt) {
    for (const [i, p] of game.players.entries()) {
      const avatar = avatars[i] ??= createAvatar(p.team)
      const group = avatar.group
      if (!group.parent) {
        squad.add(group)
        district?.rim?.(group)
        edged?.(group)
      }
      const shove = shoves.get(p.id)
      body.center.set(p.x, p.y + .9, p.z)
      group.visible = p.id !== view.id && !p.hidden && !p.waiting && (frustum.intersectsSphere(body) || camera.position.distanceToSquared(body.center) < 64) &&
        (p.alive || game.time - p.eliminatedAt < 4)
      if (!group.visible) continue
      const speed = Math.hypot(p.vx, p.vz)
      group.position.set(p.x, p.y <= .001 && district ? district.streetHeight(p.x,p.z) : p.y, p.z)
      group.rotation.y = p.yaw
      avatar.update({
        ...p, mapId, speed, fireAge: game.time - p.lastShot, reloadTime: GEAR[p.gun].reload,
        // Through a scope a far player is a near one.
        range: camera.position.distanceTo(group.position) * camera.fov / baseFov,
        time: state.time, forward: -(Math.sin(p.yaw) * p.vx + Math.cos(p.yaw) * p.vz) / (speed || 1),
        strafe: (Math.cos(p.yaw) * p.vx - Math.sin(p.yaw) * p.vz) / (speed || 1)
      }, dt)
      stagger(group, p, shove)
      // Keep posing through overlaps so stepping apart resumes the current gait.
      if (avatar.clipsCamera(camera, view.team, eyeHeight(p))) group.visible = false
    }
  }
  // A hit man rocks away from the round and catches himself: 150 ms, seen across a street.
  function stagger(group, p, shove) {
    const t = shove ? (state.time - shove.at) / .15 : 1
    const lean = p.alive && t < 1 ? Math.sin(Math.PI * t) * shove.size : 0
    if (!lean && !group.userData.leaning) return
    group.userData.leaning = !!lean
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw)
    group.rotation.order = 'YXZ'
    group.rotation.x = lean ? (s * shove.dx + c * shove.dz) * lean : 0
    group.rotation.z = lean ? -(c * shove.dx - s * shove.dz) * lean : 0
  }
  function draw(game, view, dt, look) {
    state.time += dt
    weather?.(state.time)
    squad.visible = !!game
    if (!game) {
      state.viewId = -1
      const drift = Math.sin(state.time * .068)
      if (storm) {
        camera.position.set(1.72 + drift * .7, 1.83 + .11 * Math.sin(state.time * .14), 21.4 + drift * .83)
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
      effects.update(game, view, dt)
      if (game.round !== capRound) caps.clear()
      capRound = game.round
      caps.update(dt)
    }
    camera.updateMatrixWorld()
    memory(game, view)
    const dark = changes(game, state.time, camera)
    lamps?.setAvenueLamps(!dark)
    const flash = district?.update(state.time, camera, game?.tram) ?? 0
    // The mirror and the shadow map never share a frame unless the shadow is long overdue.
    const mirrored = district?.reflect()
    if (game && state.time >= shadowAt && (!mirrored || state.time >= shadowAt + .05)) {
      renderer.shadowMap.needsUpdate = true
      shadowAt = state.time + (currentQuality === 'low' ? .095 : currentQuality === 'medium' ? .045 : .018)
    }
    if (district) district.draw(state.time)
    else {
      renderer.clear()
      renderer.render(scene, camera)
    }
    if (game && (view.alive || view.fall < 1)) {
      // Move the world-space key into the camera-local first-person rig.
      fill.position.copy(key.position).transformDirection(camera.matrixWorldInverse)
      const pos = camera.position
      const lit = visible(pos.x, pos.z, pos.x + key.position.x, pos.z + key.position.z, pos.y, pos.y + key.position.y)
      openSky = damp(openSky, lit ? 1 : .22, 9, dt)
      fill.intensity = (storm ? 1.7 + flash * 2.8 : daylight.key) * openSky
      ambient.intensity = storm ? 1.45 + flash * .9 : daylight.ambient * (.78 + openSky * .22)
      if (!storm) rim.intensity = .36 + .55 * openSky
      overlay.environmentRotation.setFromRotationMatrix(camera.matrixWorldInverse)
      renderer.clearDepth()
      renderer.render(overlay, hands)
    }

  }
  function shot(e, local) {
    effects.shot(e, local)
    if (e.head && e.hit) caps.spin(e, camera.position)
    // About a degree and a half for a carbine, gone again in a tenth of a second.
    if (local) state.kick = Math.min(.036, state.kick + Math.min(.032, Math.max(.017, GEAR[e.gun].kick * .9)))
  }
  // from: where the attacker stands, as an angle to the left of where I look.
  function hurt(from, strength) {
    Object.assign(blow, { t: 0, from, size: .035 + .018 * Math.min(1, strength * 2) })
  }
  function shove(id, dx, dz, strength) {
    shoves.set(id, { at: state.time, dx, dz, size: .1 + .16 * Math.min(1, strength * 2) })
  }
  // Where a spot in the street falls on the glass, for the objective markers.
  const spot = new THREE.Vector3()
  function project(x, y, z, out) {
    spot.set(x, y, z).applyMatrix4(camera.matrixWorldInverse)
    out.behind = spot.z > -.6
    out.range = spot.length()
    spot.applyMatrix4(camera.projectionMatrix)
    out.x = spot.x * .5 + .5
    out.y = .5 - spot.y * .5
    return out
  }
  return {
    draw, shot, hurt, shove, project, settings, weather: district?.audio,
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
