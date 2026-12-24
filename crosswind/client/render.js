import * as THREE from 'three'
import { mapId } from '../shared/arena.js'
import { eyeHeight } from '../shared/physics.js'
import { GEAR, shotSpread, recoil } from '../shared/gear.js'
import { materialsReady, setScanQuality } from './materials.js'
import { shadePlace } from './baked-places.js'
import { createAvatar, createViewModel } from './models.js'
import { loadHumans, sideOf } from './avatars.js'
import { createEffects } from './effects.js'
import { buildMemory } from './memory.js'
import { createCapSpin } from './hitfx.js'
import { createKick } from './shot-kick.js'
import { sideName } from './ui.js'
import { buildNights } from './nights.js'
import { story } from './story.js'
import { createLightRig } from './light-rig.js'
import { PLACE_SCALE, createScaled } from './render-scale.js'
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
// Where the trigger hand sits before the eye, and where it comes to rest when he is down.
const GRIP = new THREE.Vector3(.12, -.2, -.45), FALLEN_GRIP = new THREE.Vector3(-.04, -.23, -.45)
const held = new THREE.Vector3()
// What one round does to the view, in radians, and how fast it comes back (higher is sooner). The
// pistol snaps, the automatics chatter, the bolt rifle and the shotgun shove and take their time.
const PUNCH = { pulse: [.02, 26], gust: [.012, 32], vector: [.02, 24], prism: [.05, 10], coach: [.062, 9] }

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
    // Up at once; back down more slowly, so that the climb is seen to come home.
    rise = snap ? kick.pitch : damp(rise, kick.pitch, kick.pitch < rise ? 16 : 40, dt)
    if (Math.abs(rise - kick.pitch) < 5e-4) rise = kick.pitch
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
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(70, 1, .05, 400)
  camera.rotation.order = 'YXZ'
  camera.layers.enable(1)
  scene.background = new THREE.Color(alpine ? 0xc5d2e4 : 0xc0d9e3)
  scene.fog = new THREE.Fog(scene.background, 50, alpine ? 255 : 210)
  const overlay = new THREE.Scene()
  const hands = new THREE.PerspectiveCamera(68, 1, .01, 5)
  overlay.add(hands)
  const lights = createLightRig({ renderer, scene, overlay, storm, alpine })
  let weather, district
  if (storm) {
    const { stageStorm } = await import('./storm-scene.js')
    district = await stageStorm(renderer, scene, camera, overlay, lights.key, lights.hemi, lights.fill, quality, progress)
  } else if (alpine) {
    const [{ buildRidge, configureRidgeLighting }, { buildAlpine }] = await Promise.all([
      import('./ridge.js'), import('./alpine.js')
    ])
    setScanQuality(quality)
    buildRidge(scene, quality)
    weather = buildAlpine(scene, quality)
    lights.configure(configureRidgeLighting)
    await materialsReady()
    lights.probe()
  } else {
    const [{ buildArena, configureCapeLighting }, { buildScenery }] = await Promise.all([
      import('./arena.js'), import('./scenery.js')
    ])
    buildArena(scene, quality)
    weather = buildScenery(scene, quality)
    lights.configure(configureCapeLighting)
    await materialsReady()
  }
  if (!storm) await shadePlace(scene, mapId) // Blackwater shades itself (storm-scene.js)
  progress(.3, 'calling the squads')
  await humans
  lights.complete(district)
  const rig = createViewModel(hands)
  const squad = new THREE.Group()
  scene.add(squad)
  const shoves = new Map(), blow = { t: 1, from: 0, size: 0 }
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
  const nights = buildNights(scene, mapId, quality)   // before warm(): every night is compiled at load
  const caps = createCapSpin(squad)
  // Who has had his cap shot off (true once seen down), and whose clothes each man wears.
  const bared = new Map(), wears = new Map()
  lights.street(effects.wire)
  // Whatever comes and goes in a match is a mover from the start, or its first showing redraws the city.
  lights.still([squad, scene.getObjectByName('Blackwater tram'), effects.wire, scene.getObjectByName('Memory / caps')])
  let capRound, tap = null
  const frustum = new THREE.Frustum()
  const matrix = new THREE.Matrix4()
  const body = new THREE.Sphere(new THREE.Vector3(), 1.5)
  const baseFov = storm ? 65 : 72
  const aim = createAimFeedback(baseFov)
  // The player's own field of view, about the map's: 70 on the slider is the map as built.
  let wide = baseFov
  const state = { time: 0, viewId: -1, height: 1.55, roll: 0, stride: 0, bob: 0 }
  // The eye is thrown by each round and comes back past rest (shot-kick.js).
  const punched = createKick()
  const scaled = createScaled(renderer)
  let preset, currentQuality, viewportHeight = 1
  function resize() {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight)
    const pixelRatio = Math.min(devicePixelRatio, preset.density, Math.sqrt(preset.budget / (w * h)))
    viewportHeight = h
    renderer.setDrawingBufferSize(w, h, pixelRatio)
    camera.aspect = hands.aspect = w / h
    camera.updateProjectionMatrix()
    hands.updateProjectionMatrix()
    const scale = currentQuality === 'medium' ? PLACE_SCALE[mapId] : 1
    if (district) district.resize(currentQuality, scale)
    else scaled.resize(scale)
  }
  function settings(newQuality) {
    const next = presets[newQuality]
    if (next === preset) return
    preset = next
    currentQuality = newQuality
    if (alpine) setScanQuality(newQuality)
    lights.shadowSize(preset.shadow)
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
    for (let i = 0; i < 10; i++) {
      const avatar = avatars[i] = createAvatar(i < 5 ? 'a' : 'b')
      squad.add(avatar.group)
      // The map is part of the state: without it the first man seen in rain makes the wet finish.
      for (const gun in GEAR) avatar.update({ id: i + 1, gun, alive: true, mapId }, .016)
      // After the update: the body and its guns only exist from the first one.
      lights.person(avatar.group)
      // Ten bodies in one go would hold the page for a second.
      await breathe()
    }
    for (const gun in GEAR) rig.update({ id: 0, gun, mapId }, .016)
    effects.warm()
    for (const company of [false, true]) caps.spin({ x: 0, y: 0, z: 0, tx: 0, ty: 2, tz: 1 }, null, company)
    camera.updateMatrixWorld()
    district?.update(0, camera)
    // Far bodies and far guns sit on the mirror's and shadow's layers: draw them here too, or their
    // first drawing is the first distant man of the match.
    camera.layers.enable(2)
    const was = [], empty = [], dry = [], casters = []
    for (const root of [scene, overlay]) root.traverse((/** @type {any} */ o) => {
      // Lights keep their state: their number is compiled into every material.
      if ("isLight" in o) return
      // The renderer skips an empty batch, shader and all, so each holds one for this frame.
      if (o.isInstancedMesh && !o.count) empty.push(o), o.count = 1
      // The same for tracers, dust and rain, or their pipeline is made at the first shot of the match.
      if (o.geometry?.isInstancedBufferGeometry && !o.geometry.instanceCount) dry.push(o.geometry), o.geometry.instanceCount = 1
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
      } else scaled.draw(scene, camera)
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
    if (district) district.warm()
    else scaled.warm(scene, camera)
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
    for (const g of dry) g.instanceCount = 0
    caps.clear(), bared.clear()
    // Once more as a match shows it, so the kept shadow picture settles behind the loading screen.
    camera.layers.disable(2)
    frame()
  }
  await materialsReady()   // the nights' late models, the hung lorry among them
  await warm()
  progress(1, 'ready')
  function aimCamera(view, dt, look, age) {
    const direct = state.viewId !== view.id
    if (direct) {
      state.roll = 0
      punched.reset()
      blow.t = 1
      state.height = eyeHeight(view)
      state.viewId = view.id
    }
    const speed = Math.hypot(view.vx, view.vz)
    const side = Math.cos(view.yaw) * view.vx - Math.sin(view.yaw) * view.vz
    state.stride += speed * dt * 1.92
    state.bob = damp(state.bob, view.grounded ? speed * .0028 : 0, 14, dt)
    state.height = damp(state.height, eyeHeight(view), 18, dt)
    const jar = punched.step(dt)
    state.roll = damp(state.roll, -side * .00165, 13, dt)
    const focused = view.aim && !view.reload && !view.interact
    // Going under, the eye narrows onto the man who did it.
    const target = focused ? (view.gun === 'prism' ? 33 : 58) : wide * (1 - .22 * (view.zoom || 0))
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
    camera.rotation.set(view.pitch + rise + jar.rise * aim.info.sensitivity + Math.cos(blow.from) * reach * .6,
      view.yaw + aim.info.turn + jar.side * .5 * aim.info.sensitivity + Math.sin(blow.from) * reach,
      state.roll + jar.roll * .6 * aim.info.sensitivity + Math.sin(blow.from) * reach * .7 + (view.roll || 0), 'YXZ')
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    // Falling, his own arm and gun go down with him and lie across the bottom of the frame,
    // level with the road however the head has come to rest.
    const fall = view.fall || 0, down = fall * fall
    rig.group.rotation.set(-.1 * down, .5 * down, (.55 - (view.roll || 0)) * down)
    rig.group.position.copy(GRIP).lerp(FALLEN_GRIP, down).sub(held.copy(GRIP).applyEuler(rig.group.rotation))
    rig.update({
      ...view, ...(fall ? { alive: true, reload: 0 } : null), mapId, speed, fireAge: age, reloadTime: GEAR[view.gun].reload,
      // Whose coat is on the arm: the same rule that names the sides.
      side: sideName(view.team, view.team),
      time: state.time, swayX: look.x, swayY: look.y
    }, dt)
  }
  // When the stores last stood open: for a few seconds after, mates still have their guns down.
  let boughtAt = -Infinity
  function drawPlayers(game, view, dt) {
    if (game.phase === 'buy') boughtAt = game.time
    for (const [i, p] of game.players.entries()) {
      const avatar = avatars[i] ??= createAvatar(p.team)
      const group = avatar.group
      if (!group.parent) {
        squad.add(group)
        lights.person(group)
      }
      // Clothes go by side, not spawn letter: on a hold night the strikers are team b.
      const side = sideName(p.team, view.team)
      wears.set(p.id, sideOf(p.team, side))
      if (bared.has(p.id)) {
        if (!p.alive) bared.set(p.id, true)
        else if (bared.get(p.id)) bared.delete(p.id)
      }
      const shove = shoves.get(p.id)
      body.center.set(p.x, p.y + .9, p.z)
      group.visible = p.id !== view.id && !p.hidden && !p.waiting && (frustum.intersectsSphere(body) || camera.position.distanceToSquared(body.center) < 64) &&
        (p.alive || game.time - p.eliminatedAt < 4)
      if (!group.visible) continue
      const speed = Math.hypot(p.vx, p.vz)
      group.position.set(p.x, p.y <= .001 && district ? district.streetHeight(p.x,p.z) : p.y, p.z)
      group.rotation.y = p.yaw
      // A mate who is not firing also lowers a gun that would be laid on you. Looks only.
      const dx = view.x - p.x, dz = view.z - p.z
      const low = p.team === view.team && !(game.time - p.lastShot < 1) &&
        (game.time - boughtAt < 6 || -Math.sin(p.yaw) * dx - Math.cos(p.yaw) * dz > .82 * Math.hypot(dx, dz))
      avatar.update({
        ...p, low, blow: shove, mapId, speed, fireAge: game.time - p.lastShot, reloadTime: GEAR[p.gun].reload,
        side, bared: bared.has(p.id), phase: game.phase,
        // The soldier walking home carries his gun at the ground.
        pitch: p.action === 'Going home' ? -.9 : p.pitch,
        // Through a scope a far player is a near one.
        range: camera.position.distanceTo(group.position) * camera.fov / baseFov,
        time: state.time, forward: -(Math.sin(p.yaw) * p.vx + Math.cos(p.yaw) * p.vz) / (speed || 1),
        strafe: (Math.cos(p.yaw) * p.vx - Math.sin(p.yaw) * p.vz) / (speed || 1)
      }, dt)
      // Keep posing through overlaps so stepping apart resumes the current gait.
      if (avatar.clipsCamera(camera, view.team, eyeHeight(p))) group.visible = false
    }
  }
  // The screen's frames since the last drawing. main.js leaves some out on purpose (30 a second
  // behind the buy screen, 15 behind a menu): those gaps say nothing about the size of the picture.
  let drawnAt = 0, ticks = 0
  const tick = () => { ticks++; requestAnimationFrame(tick) }
  requestAnimationFrame(tick)
  function draw(game, view, dt, look) {
    state.time += dt
    // A match only: the title may be slow while things arrive.
    // The frame's own time, not the clock's: how much the game did before drawing is not lateness.
    const now = Number(document.timeline.currentTime) || performance.now()
    if (game && ticks < 2) (district || scaled).pace(now - drawnAt)
    drawnAt = game ? now : 0
    ticks = 0
    weather?.(state.time)
    const morning = !game && story.stage(dt)   // Monday after the week, as a made-up moment of a match
    if (morning) ({ game, view } = morning)
    squad.visible = !!game
    if (!game) {
      state.viewId = -1
      const drift = Math.sin(state.time * .068)
      if (storm) {
        // Up the avenue to the station clock, where each night's landmark stands (PLACES.md, Title).
        // High and back enough to see over the barricade (2.1 to 2.6 m, ends at z 23.9), and over its
        // low crate, so that the street and not the tall one fills the right of the frame.
        camera.position.set(-.6 + drift * .25, 3.5 + .05 * Math.sin(state.time * .14), 26.6 + drift * .3)
        camera.lookAt(-2 + drift * .2, 11, -38)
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
      if (!morning) aimCamera(view, dt, look, game.time - view.lastShot)
      if (story.frame(camera, dt, game)) frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      drawPlayers(game, view, dt)
      story.after(avatars)
      tap = effects.update(game, story.running ? { ...view, team: null } : view, dt)
      if (game.round !== capRound) caps.clear(), bared.clear()
      capRound = game.round
      caps.update(dt)
    }
    camera.updateMatrixWorld()
    memory(game, view)
    const dark = changes(game, state.time, camera)
    lamps?.setAvenueLamps(!dark)
    const flash = district?.update(state.time, camera, game?.tram) ?? 0
    nights(state.time, game)
    const mirrored = district?.reflect()
    if (game) lights.shadows(state.time, currentQuality, mirrored)
    if (district) district.draw(state.time)
    else scaled.draw(scene, camera)
    if (game && !story.running && (view.alive || view.fall != null)) {
      lights.update(camera, dt, flash)
      renderer.clearDepth()
      renderer.render(overlay, hands)
    }
    return game ? tap : null
  }
  function shot(e, local) {
    effects.shot(e, local)
    if (e.head && e.kill && e.hit && caps.spin(e, camera.position, wears.get(e.hit) === 'company')) bared.set(e.hit, false)
    if (local) {
      const [punch, recover] = PUNCH[e.gun] ?? PUNCH.pulse
      punched.fire([0, punch, recover])
    }
  }
  // from: where the attacker stands, as an angle to the left of where I look.
  function hurt(from, strength) {
    // Two degrees for a scratch, four and a half for a round that nearly finishes you.
    Object.assign(blow, { t: 0, from, size: .03 + .08 * Math.min(.6, strength) })
  }
  // Which way the last round pushed each player: the people flinch, stagger and fall along it.
  function shove(id, dx, dz) {
    shoves.set(id, { dx, dz })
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
    fov(degrees) { wide = baseFov + (degrees || 70) - 70 },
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
