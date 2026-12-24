import * as THREE from 'three'
import { createAutoSize, createGpuTimer } from './auto-size.js'
import { mapId } from '../shared/arena.js'
import { eyeHeight } from '../shared/physics.js'
import { GEAR } from '../shared/gear.js'
import { createScenery } from './scenery.js'
import { createRangeTargets } from './range-targets.js'
import { buildAtmospherics } from './volumetrics.js'
import { buildRelayShutter } from './relay-shutter.js'
import { createPowerRig } from './power-rig.js'
import { createRelay } from './relay.js'
import { dockTern } from './tern.js'
import { launchKestrel } from './kestrel.js'
import { buildDeck } from './orbital-deck.js'
import { reactiveLight } from './lighting.js'
import { setNight } from './night.js'
import { createLens } from './lens.js'
import { createFrame } from './frame.js'
import { createFlash } from './flash.js'
import { createHandLight } from './hand-light.js'
import { createAvatar, createViewModel } from './models.js'
import { createEffects } from './effects.js'

const { damp, lerp } = THREE.MathUtils
// budget: pixels the street is drawn with. screen: pixels shown, filled in from the last few frames (frame.js).
const presets = {
  low: { density: .8, shadow: 1024, budget: 1280 * 800, screen: 1600 * 900 },
  medium: { density: 1.15, shadow: 2048, budget: 1440 * 810, screen: 1920 * 1200 },
  high: { density: 1.75, shadow: 4096, budget: 2560 * 1440, screen: 2560 * 1600 }
}
const city = mapId === 'ridge'
const angleDelta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))

export function createRenderer(canvas, quality, notify = _message => {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }) // lens.js does the anti-aliasing
  renderer.autoClear = false
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.info.autoReset = false
  // Asking for a shader's error log waits for the driver to finish compiling it, on the main thread.
  renderer.debug.checkShaderErrors = false
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  // The people's textures ask this card which formats it reads; without it the kit opens a second context to ask.
  if (typeof document !== 'undefined') import('../../../kit/people/people.js').then(m => m.setRenderer(renderer), () => {})
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(72, 1, .055, 1100)
  camera.rotation.order = 'YXZ'
  const frame = createFrame(renderer, { scale: 1 }) // before any material: it sharpens the textures' own shaders
  const { key } = setNight(scene, renderer, city)
  const scenery=createScenery(scene,mapId,quality)
  const lens=createLens(renderer,{tonemap:'aces', balance:[.96,1.1,1.25]})
  lens.use(frame)
  const carrier=city?null:launchKestrel(scene)
  const recovery=city?null:dockTern(scene,quality)
  const relay=createRelay(scene,mapId,notify)
  const powerRig=createPowerRig(scene,mapId)
  const relayGate=city?buildRelayShutter(scene,quality):null
  const pods=createRangeTargets(scene)
  let deck=buildDeck(scene,quality,mapId)
  const vapor=buildAtmospherics(scene,quality,mapId)
  const light=reactiveLight(scene)
  const overlay = new THREE.Scene()
  overlay.environment=scene.environment
  overlay.environmentIntensity=.67
  const hands = new THREE.PerspectiveCamera(68, 1, .01, 5)
  overlay.add(hands)
  const rig = createViewModel(hands)
  const squad = new THREE.Group()
  scene.add(squad)
  const avatars = []
  const effects = createEffects(squad)
  const flash = createFlash(scene, overlay)
  // After flash.js, which would take the first lights it finds here for its own.
  const handLight = createHandLight(overlay)
  const frustum = new THREE.Frustum()
  const matrix = new THREE.Matrix4()
  const body = new THREE.Sphere(new THREE.Vector3(), 1.5)
  const state = { time: 0, viewId: -1, height: 1.55, footY: 0, kick: 0, roll: 0, stride: 0, bob: 0, zoom: 0 }
  let currentQuality=quality, reduced=false, pixelLimit=0
  // A machine that likely has no fan (a base Apple chip as in a MacBook Air, or Intel graphics) shows a smaller
  // picture from the start: 1690 x 954 on a 13 inch Air instead of 2020 x 1140.
  const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info')
  const card = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''
  const fanless = /Apple M\d+(?!\d| Pro| Max| Ultra)|Intel/.test(card) || (/Apple GPU/.test(card) && navigator.hardwareConcurrency <= 10)
  // A big window always came down a step half a second into play (164 ms on an M3 Pro): start there.
  const autoSize = createAutoSize((globalThis.innerWidth || 0) * (globalThis.innerHeight || 0) >= 1.5e6 ? 1 : 0), timer = createGpuTimer(renderer.getContext())
  let fps = 60
  // ?size=.85 holds the render size still and &sharp=0 leaves it soft, for measuring.
  const asked = new URLSearchParams(globalThis.location?.search)
  const held = Number(asked.get('size')) || 0, plain = asked.get('sharp') === '0'
  const pace = rate => { fps = rate }
  let preset
  function resize() {
    const w = window.innerWidth, h = window.innerHeight
    const fit = pixels => Math.sqrt(pixels / (w * h))
    const shown = Math.min(devicePixelRatio, fit(preset.screen), fanless && currentQuality !== 'high' ? Math.min(1.15, fit(1690 * 955)) : Infinity)
    const drawn = Math.min(shown, preset.density, fit(Math.min(reduced ? 650000 : preset.budget, pixelLimit || Infinity))) * (held || autoSize.scale)
    frame.setScale(Math.max(.5, drawn / shown)) // under half, there is not enough to fill the picture from
    frame.sharpness = plain ? 0 : .75
    // Setting a canvas its own size still throws its buffer away: only when the picture shown really changes.
    if (renderer.getPixelRatio() !== shown || canvas.width !== Math.floor(w * shown) || canvas.height !== Math.floor(h * shown)) {
      renderer.setPixelRatio(shown)
      renderer.setSize(w, h, false)
    }
    camera.aspect = hands.aspect = w / h
    camera.updateProjectionMatrix()
    hands.updateProjectionMatrix()
  }
  // CAMERA QUALITY HOOK (webcam seat): most pixels to draw while the camera drives the hands, 0 for no extra limit.
  function limit(pixels) {
    if (pixels === pixelLimit) return
    pixelLimit = pixels
    resize()
  }
  function settings(newQuality) {
    const next = presets[newQuality]
    if (next === preset) return
    scenery.setQuality(newQuality)
    lens?.setQuality(newQuality)
    if ((newQuality==='low') !== (currentQuality==='low')) {
      const nextDeck=buildDeck(scene,newQuality,mapId)
      deck.dispose()
      deck=nextDeck
    }
    preset = next
    currentQuality=newQuality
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
  function aimCamera(view, dt, look, age, motion) {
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
    state.zoom = damp(state.zoom, view.aim && !view.reload && !view.interact ? 1 : 0, 20, dt)
    state.kick = damp(state.kick, 0, 16, dt)
    state.roll = damp(state.roll, -side * .00165, 13, dt)
    const fov = lerp(72, view.gun === 'prism' ? 33 : 58, state.zoom)
    if (camera.fov !== fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    // Smooth each riser underfoot. Airborne arcs, respawns and spectator cuts are exact.
    state.footY = direct || !view.grounded || Math.abs(state.footY-view.y) > .62
      ? view.y : damp(state.footY,view.y,19,dt)
    camera.position.set(view.x, state.footY + state.height + Math.cos(state.stride * 2) * state.bob, view.z)
    camera.rotation.set(view.pitch + state.kick, view.yaw, state.roll, 'YXZ')
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    rig.update({
      ...view, motion, speed, fireAge: age, reloadTime: GEAR[view.gun].reload,
      time: state.time, swayX: look.x, swayY: look.y
    }, dt)
  }
  function drawPlayers(game, view, dt) {
    for(let i=game.players.length;i<avatars.length;i++)avatars[i].group.visible=false
    for (const [i, p] of game.players.entries()) {
      const avatar = avatars[i] ??= createAvatar(p.team,p.id)
      const group = avatar.group
      if (!group.parent) squad.add(group)
      body.center.set(p.x, p.y + .9, p.z)
      group.visible = p.id !== view.id && !p.hidden && !p.waiting && frustum.intersectsSphere(body) &&
        (p.alive || game.time - p.eliminatedAt < 4)
      if (!group.visible) continue
      const speed = Math.hypot(p.vx, p.vz)
      group.position.set(p.x, p.y, p.z)
      group.rotation.y = p.yaw
      avatar.update({
        ...p, speed, fireAge: game.time - p.lastShot, reloadTime: GEAR[p.gun].reload,
        time: state.time, forward: -(Math.sin(p.yaw) * p.vx + Math.cos(p.yaw) * p.vz) / (speed || 1),
        strafe: (Math.cos(p.yaw) * p.vx - Math.sin(p.yaw) * p.vz) / (speed || 1)
      }, dt)
    }
  }
  function draw(game, view, dt, look, motion = null, interact = false, controlling = false) {
    state.time += dt
    renderer.info.reset()
    squad.visible = !!game
    if (!game) {
      if(state.viewId!==-1){effects.reset();flash?.reset()}
      state.viewId = -1
      const drift = Math.sin(state.time * .068)
      if (city) {
        camera.position.set(2.5 + drift * 2, 3.1 + Math.sin(state.time * .17) * .24, 32.8 - drift * 1.5)
        camera.lookAt(-7, 5.5, 14)
      } else {
        camera.position.set(5.3 + drift * 1.56, 2.42 + Math.sin(state.time * .19) * .15, 33.68 - drift * .83)
        const approach=Math.exp(-Math.pow(((state.time+35)%80-40)/8.2,2))
        camera.lookAt(-2, 5.16 + approach*4.14, 19.5)
      }
      camera.fov = 59
      camera.updateProjectionMatrix()
    } else {
      aimCamera(view, dt, look, game.time - view.lastShot, motion)
      drawPlayers(game, view, dt)
      effects.update(game, view, dt)
    }
    camera.updateMatrixWorld()
    scenery.update(state.time,camera,reduced)
    relay(state.time,dt,view,camera,interact,controlling && game?.phase==='live',!!motion?.webcam)
    powerRig(state.time,game?.power)
    relayGate?.(state.time,game?.power)
    const flypast=carrier?.(state.time,game,camera)
    recovery?.(state.time)
    light.update(state.time,dt)
    const effectsQuality=reduced?'low':currentQuality
    vapor(state.time,camera,effectsQuality)
    deck(state.time,camera,renderer,effectsQuality)
    present(game && view.alive, dt)
    return flypast
  }
  function present(holding, dt) {
    if (autoSize.update(dt, timer.ms, { burst: flash.busy, frame: 1 / fps })) resize()
    timer.begin()
    flash.update(dt, camera, renderer)
    handLight.frame(dt, camera)
    const burn = flash.imprint()
    if (burn) lens.imprint(burn)
    lens.render(scene, camera, holding ? overlay : null, hands, dt)
    timer.end()
  }
  function place(pose) {
    camera.position.set(pose.x, pose.y, pose.z)
    camera.rotation.set(pose.pitch || 0, pose.yaw || 0, pose.roll || 0, 'YXZ')
    if (camera.fov !== 72) { camera.fov = 72; camera.updateProjectionMatrix() }
    camera.updateMatrixWorld()
  }
  // Campaign and practice: no match. pose = {x,y,z,yaw,pitch,roll}; y is eye height. light = LightState.
  function walk(pose, dt, light) {
    state.time += dt
    state.viewId = -1
    renderer.info.reset()
    squad.visible = false
    place(pose)
    scenery.update(state.time, camera, reduced)
    const effectsQuality = reduced ? 'low' : currentQuality
    vapor(state.time, camera, effectsQuality)
    deck(state.time, camera, renderer, effectsQuality)
    rig.update({ light, time: state.time, alive: true }, dt)
    present(!!light, dt)
  }
  // Everything play can show, drawn once while the screen is still covered, so no shader or
  // texture waits for its first throw. Lights are never toggled: their count is part of every shader.
  function warm(pose, light) {
    const culled = [], hidden = []
    scene.traverse(o => {
      if (o.frustumCulled) { o.frustumCulled = false; culled.push(o) }
      if (o.visible || /** @type {any} */ (o).isLight) return
      let lit = false
      o.traverse(c => { lit ||= !!/** @type {any} */ (c).isLight })
      if (!lit) { o.visible = true; hidden.push(o) }
    })
    // Shadow shaders are only built when a shadow map is actually drawn.
    scene.traverse(o => { const shadow = /** @type {any} */ (o).shadow; if (shadow && /** @type {any} */ (o).castShadow) shadow.needsUpdate = true })
    renderer.shadowMap.needsUpdate = true
    camera.userData.still = true // these pictures are not part of what the next frame is made from
    walk(pose, 0, light)
    camera.userData.still = false
    for (const o of culled) o.frustumCulled = true
    for (const o of hidden) o.visible = false
  }
  // A see-through sheet seen from both sides is drawn twice by three, its shader looked up again each time, in
  // every frame. Where it writes no depth, one pass looks the same.
  const onePass = root => root.traverse(o => {
    for (const m of [/** @type {any} */ (o).material ?? []].flat()) if (m.transparent && m.side === THREE.DoubleSide && !m.depthWrite) m.forceSinglePass = true
  })
  // Hand every material to the driver at once and wait without blocking: it builds them side by side.
  // Shaders drawn into a target differ from shaders drawn to the screen, and the night draws into the lens.
  function precompile() {
    onePass(scene)
    onePass(overlay)
    const target = new THREE.WebGLRenderTarget(1, 1)
    renderer.setRenderTarget(target)
    const done = renderer.compileAsync(scene, camera)
    renderer.setRenderTarget(null)
    // The hands too, so that warm() draws them: the harbour's title shows none, and their first draw after Start
    // held the page for 0.6 s.
    return Promise.all([done, rig.ready.catch(() => {})]).finally(() => target.dispose())
  }
  // A set that comes on in the middle of the night (the great lamp, the ferry's deck), made ready behind a black
  // screen without ever holding the page: the driver builds its shaders side by side, then a few objects a frame
  // go up with their textures and shadows. Nothing else may draw the scene until the promise is kept.
  // all: what is hidden too, but for hidden lamps, in the bigger bites a loading bar can take. told(0..1): how
  // far it is. A slow machine needs its time for every draw however little is in it, so a bite is never tiny.
  async function settle(pose, { all = false, told = _part => {} } = {}) {
    const dark = o => { let lit = false; o.traverse(c => { lit ||= !!/** @type {any} */ (c).isLight }); return !lit }
    // A place builds what is its own when it is first asked to move.
    place(pose)
    scenery.update(state.time, camera, reduced)
    vapor(state.time, camera, reduced ? 'low' : currentQuality)
    onePass(scene)
    onePass(overlay)
    const roots = scene.children.filter(o => o.visible || all && dark(o)), parts = [], unhide = [], uncull = []
    for (const root of roots) root.traverse(o => { if (/** @type {any} */ (o).isMesh || /** @type {any} */ (o).isPoints || /** @type {any} */ (o).isLine || /** @type {any} */ (o).isSprite) parts.push(o) })
    const masks = parts.map(o => o.layers.mask), target = lens.double()
    // Lamps that redraw their shadow only when told to must be told here, or their shadow shaders are built in play.
    const casters = []
    for (const root of roots) root.traverse(o => { if (/** @type {any} */ (o).shadow && o.castShadow) casters.push(/** @type {any} */ (o)) })
    const shadows = () => { for (const o of casters) o.shadow.needsUpdate = true; renderer.shadowMap.needsUpdate = true }
    const draw = work => { renderer.setRenderTarget(target); try { return work() } finally { renderer.setRenderTarget(null) } }
    // Lights come from the scene as it stands; the materials only from what is on show, not the hidden street.
    const shown = /** @type {any} */ ({ traverse: f => roots.forEach(o => o.traverse(f)), traverseVisible() {} })
    try {
      await draw(() => renderer.compileAsync(shown, camera, scene))
      for (const root of roots) root.traverse(o => {
        if (o.frustumCulled) { o.frustumCulled = false; uncull.push(o) }
        if (!o.visible && dark(o)) { o.visible = true; unhide.push(o) }
      })
      for (const o of parts) o.layers.mask = 0
      // Behind a loading bar only the whole wait counts. In the night no single frame may be long, and one new
      // material can take 40 ms, so there a bite may be a single object.
      const [least, long, short] = all ? [24, 90, 45] : [1, 34, 21]
      let t = performance.now()
      for (let i = 0, step = least; i < parts.length;) {
        const batch = parts.slice(i, i + step)
        if (all) t = performance.now()
        batch.forEach((o, k) => { o.layers.mask = masks[i + k] })
        shadows()
        draw(() => renderer.render(scene, camera))
        for (const o of batch) o.layers.mask = 0
        i += batch.length
        if (all) step = next(performance.now() - t)
        told(i / parts.length)
        await new Promise(resolve => requestAnimationFrame(resolve))
        // From frame to frame, for much of the work is done by the graphics process after the call is back.
        if (!all) { step = next(performance.now() - t); t = performance.now() }
        function next(ms) { return ms > long ? Math.max(least, step >> 1) : ms < short ? Math.min(256, step * 2) : step }
      }
    } finally {
      parts.forEach((o, i) => { o.layers.mask = masks[i] })
      for (const o of unhide) o.visible = false
      for (const o of uncull) o.frustumCulled = true
      shadows()
      target.dispose()
    }
  }
  function shot(e, local) {
    effects.shot(e, local)
    flash.fire(e, local)
    if (local) state.kick = Math.min(.043, state.kick + GEAR[e.gun].kick)
  }
  function conserve(value){
    if(value===reduced)return
    reduced=value
    resize()
  }
  function practice(origin){
    effects.reset()
    pods.show(origin)
    return pods
  }
  return { draw, walk, warm, precompile, settle, pace, world: { scene, camera, overlay, flash }, shot, settings, limit, conserve, practice, stats:()=>({calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,
    width:canvas.width,height:canvas.height,scale:frame.scale,gpu:timer.ms,quality:currentQuality,conserving:reduced}) }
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
