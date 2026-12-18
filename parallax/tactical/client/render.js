import { createFollow } from './explore/follow.js'
import { campusLighting, campusPreview } from './quad/light.js'
import * as THREE from 'three'
import { bearingToObjective } from './wrist-navigation.js'
import { mapId, spawns, sites } from '../shared/arena.js'
import { createRangeSession } from './practice.js'
import { eyeHeight } from '../shared/physics.js'
import { RULES } from '../shared/rules.js'
import { GEAR } from '../shared/gear.js'
import { createShelter } from './shelter.js'
import { bayLighting, bayPreview } from './bay-light.js'
import { createScenery } from './scenery.js'
import { createRangeTargets } from './range-targets.js'
import { createFilm } from './film.js'
import { buildAtmospherics } from './volumetrics.js'
import { buildRelayShutter } from './relay-shutter.js'
import { createPowerRig } from './power-rig.js'
import { createRelay } from './relay.js'
import { dockTern } from './tern.js'
import { launchKestrel } from './kestrel.js'
import { buildDeck } from './orbital-deck.js'
import { gloveLighting, imageLight, reactiveLight } from './lighting.js'
import { createAvatar } from './models.js'
import { createFieldView } from './field-view.js'
import { createEffects } from './effects.js'

const { damp, lerp } = THREE.MathUtils
const presets = {
  low: { density: .8, shadow: 1024, budget: 1280 * 800 },
  medium: { density: 1.15, shadow: 2048, budget: 1920 * 1080 },
  high: { density: 1.75, shadow: 4096, budget: 2560 * 1440 }
}
const campus = mapId === 'quad', bay = mapId === 'bay', city = mapId !== 'cape'
const angleDelta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))

export function createRenderer(canvas, quality, notify = _message => {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.autoClear = false
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.info.autoReset = false
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(72, 1, .055, 1100)
  camera.rotation.order = 'YXZ'
  scene.background = new THREE.Color(city ? 0x40516c : 0x12253b)
  scene.fog = new THREE.FogExp2(city ? 0x626965 : 0x394555, city ? .0107 : .0084)
  scene.environment = imageLight(renderer, city)
  scene.environmentIntensity = city ? .63 : .69
  const key = new THREE.DirectionalLight(city ? 0xf0eee6 : 0xffe6c8, city ? 2.63 : 3.77)
  if (city) key.position.set(-47, 78, 33)
  else key.position.set(-64,45,-78)
  key.castShadow = true
  Object.assign(key.shadow.camera, { left: -51, right: 51, top: 56, bottom: -56, near: 1, far: 202 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias = -.00016
  key.shadow.normalBias = .028
  key.shadow.radius = 1.55
  const hemi=new THREE.HemisphereLight(city ? 0xd9e2e6 : 0xd6e0eb, city ? 0x887b70 : 0x837566, city ? 1.01 : .86)
  const rim=new THREE.DirectionalLight(city ? 0xbac7d1 : 0xadc6de,city?.14:.32)
  rim.position.set(36,17,38)
  if (campus) campusLighting(scene,key,hemi,rim)
  else if (bay) bayLighting(scene,key,hemi,rim)
  scene.add(key, key.target, hemi, rim)
  const shelter=createShelter(mapId)
  const scenery=createScenery(scene,mapId,quality)
  const film=createFilm(renderer,city,camera)
  // Include the two local ships in both the eye and mirror shader batches.
  // A slow optional asset must still be able to arrive after the title.
  const fleet = city ? null : new THREE.LoadingManager()
  const flightReady = fleet && new Promise(resolve => {
    const timeout = setTimeout(resolve, 1200)
    fleet.onLoad = () => { clearTimeout(timeout); resolve(undefined) }
  })
  const carrier=city?null:launchKestrel(scene,fleet)
  const recovery=city?null:dockTern(scene,quality,fleet)
  const relay=createRelay(scene,mapId,notify)
  const powerRig=createPowerRig(scene,mapId)
  const relayGate=mapId==='ridge'?buildRelayShutter(scene,quality):null
  const pods=createRangeTargets(scene)
  let deck=buildDeck(scene,quality,mapId)
  const vapor=bay||campus?null:buildAtmospherics(scene,quality,mapId)
  const overlay = new THREE.Scene()
  const light=reactiveLight(scene,city,overlay)
  overlay.environment=scene.environment
  const shadeGloves = gloveLighting(overlay, city, key)
  const hands = new THREE.PerspectiveCamera(68, 1, .01, 5)
  overlay.add(hands)
  const rig = createFieldView(hands)
  shelter.shade(rig.group, camera)
  let handGear = 'pulse', trackedHands = false
  const wrist = new THREE.Vector3()
  const lightAt = position => shelter.exposure(wrist.copy(position).applyMatrix4(camera.matrixWorld))
  const squad = new THREE.Group()
  scene.add(squad)
  const avatars = [], equipped = []
  const effects = createEffects(squad)
  const muzzle = id => avatars.find(a => a.group.visible && a.playerId === id)?.muzzle
  const frustum = new THREE.Frustum()
  const matrix = new THREE.Matrix4()
  const body = new THREE.Sphere(new THREE.Vector3(), 1.5)
  const state = { time: 0, viewId: -1, height: 1.55, footY: 0, kick: 0, roll: 0, stride: 0, bob: 0, zoom: 0 }
  let currentQuality=quality, reduced=false
  let preset
  function resize() {
    const w = window.innerWidth, h = window.innerHeight
    const pixelRatio = Math.min(devicePixelRatio, preset.density, Math.sqrt((reduced ? 650000 : preset.budget) / (w * h)))
    renderer.setDrawingBufferSize(w,h,pixelRatio)
    camera.aspect = hands.aspect = w / h
    camera.updateProjectionMatrix()
    hands.updateProjectionMatrix()
  }
  function settings(newQuality) {
    const next = presets[newQuality]
    if (next === preset) return
    scenery.setQuality(newQuality)
    if ((newQuality==='low') !== (currentQuality==='low')) {
      const nextDeck=buildDeck(scene,newQuality,mapId)
      deck.dispose()
      deck=nextDeck
    }
    shelter.shade(scene.getObjectByName('Arena structures'))
    shelter.shade(scene.getObjectByName(campus ? 'UW / plaza' : bay ? 'San Francisco / waterfront' : city ? 'Rain District / asphalt' : 'Aphelion / launch deck'))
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
  const follow=createFollow()
  let ride, riding=false, following=false
  function setRide(callback) { ride = callback }
  function project(x, y, z) {
    return new THREE.Vector3(x, y, z).project(camera)
  }
  function aimCamera(view, dt, look, age, motion, game) {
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
    const trail=game.mode==='explore'&&!game.riding
    const solo=game.mode==='solo'&&game.phase==='live'&&view.alive
    following=follow(camera,(trail||solo) && game.follow ? view : null,dt,game.focusDistance,motion?.leftHanded)
    riding = !!ride?.({ camera, time: state.time, scene })
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    rig.update({
      ...view, motion, speed, lightAt, objectiveBearing: bearingToObjective(game,view,sites), fireAge: age, reloadTime: GEAR[view.gun].reload,
      worldCamera: following || riding ? null : camera, time: state.time, swayX: look.x, swayY: look.y
    }, dt)
    // Keep world aim and simulation unchanged while the local arm settles.
    // On a new trigger or focus command, restore it on that very frame.
    const lower=game.mode==='explore' ? game.lookout || 0 : 0
    rig.group.position.y=-.81*lower
    rig.group.rotation.x=-.32*lower
    if (handGear !== view.gun || trackedHands !== (motion != null)) {
      trackedHands = motion != null
      shelter.shade(rig.group, camera)
      handGear = view.gun
    }
  }
  function drawPlayers(game, view, dt, motion) {
    for(let i=game.players.length;i<avatars.length;i++)avatars[i].group.visible=false
    for (const [i, actor] of game.players.entries()) {
      // Keep the following camera and its actor on one predicted timeline.
      const p=following && actor.id===view.id ? view : actor
      const avatar = avatars[i] ??= createAvatar(p.team,p.id)
      avatar.playerId = p.id
      const group = avatar.group
      if (!group.parent) {
        squad.add(group)
        deck.refreshOmissions()
      }
      body.center.set(p.x, p.y + .9, p.z)
      // Team movement can overlap. Never draw a squadmate around the
      // spectator's eyes while crossing paths at arm's length.
      const overlapping = p.team === view.team && Math.abs(p.y - view.y) < .95 &&
        (p.x - view.x) ** 2 + (p.z - view.z) ** 2 < .62 ** 2
      const self = p.id === view.id && following
      group.visible = (self || (p.id !== view.id && !overlapping)) && !p.hidden && !p.waiting && frustum.intersectsSphere(body) &&
        (p.alive || game.time - p.eliminatedAt < 4)
      if (!group.visible) continue
      const speed = Math.hypot(p.vx, p.vz)
      group.position.set(p.x, p.y, p.z)
      group.rotation.y = p.yaw
      // The server sends gear and poses only. Match local presentation
      // without transmitting anyone's camera choice to other players.
      const wrist = trackedHands && p.bot === false
      avatar.update({
        ...p, wrist, motion:self ? motion : null, speed, exposure: shelter.exposure(body.center), fireAge: game.time - p.lastShot, reloadTime: GEAR[p.gun].reload,
        time: state.time, forward: -(Math.sin(p.yaw) * p.vx + Math.cos(p.yaw) * p.vz) / (speed || 1),
        strafe: (Math.cos(p.yaw) * p.vx - Math.sin(p.yaw) * p.vz) / (speed || 1)
      }, dt)
      const loadout = wrist ? p.gun + '/wrist' : p.gun
      if (equipped[i] !== loadout) {
        shelter.shade(group, null, true)
        equipped[i] = loadout
      }
    }
  }
  function draw(game, view, dt, look, motion = null, interact = false, controlling = false) {
    state.time += dt
    renderer.info.reset()
    squad.visible = !!game
    if (!game) {
      if(state.viewId!==-1)effects.reset()
      riding = following = false
      state.viewId = -1
      const drift = Math.sin(state.time * .068)
      if (campus) campusPreview(camera,state.time)
      else if (bay) bayPreview(camera,state.time)
      else if (city) {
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
      aimCamera(view, dt, look, game.time - view.lastShot, motion, game)
      drawPlayers(game, view, dt, motion)
      effects.update(game, view, dt, camera, rig.tip, muzzle)
    }
    camera.updateMatrixWorld()
    // Match the far hull while the observation port is above the deck.
    if (!city && scene.fog instanceof THREE.FogExp2) scene.fog.density = riding ? .0016 : .0084
    scenery.update(state.time,camera,reduced)
    relay(state.time,dt,view,camera,interact,controlling && game?.phase==='live',!!motion?.webcam,
      game?.phase==='finished' ? game.winner : null)
    powerRig(state.time,game?.power)
    relayGate?.(state.time,game?.power)
    const flypast=carrier?.(state.time,game,camera)
    recovery?.(state.time)
    // Silence the exterior model only for the duration of this draw. Scene
    // updates retain control of visibility even on a late asset arrival.
    const hidden = riding ? (city ? [0,1,2].map(i => scene.getObjectByName('Rainline / carriage ' + i))
      : [scene.getObjectByName('Kestrel / relief flight')]).filter(node => node?.visible) : []
    for (const node of hidden) node.visible = false
    light.update(state.time,dt,camera)
    const effectsQuality=reduced?'low':currentQuality
    vapor?.(state.time,camera,effectsQuality)
    deck(state.time,camera,renderer,effectsQuality)
    film.begin(currentQuality,reduced)
    renderer.clear()
    renderer.render(scene, camera)
    film.finish()
    for (const node of hidden) node.visible = true
    if (game && view.alive && !riding && !following) {
      shadeGloves(camera)
      renderer.clearDepth()
      renderer.render(overlay, hands)
    }
    return flypast
  }
  function shot(e, local) {
    effects.shot(e, local && !following)
    light.tag(e, local)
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
  // The menu omits skinned uniforms, the wrist lens, nameplates and their
  // reflection variants. Exercise them before opening a socket. The preview
  // uses only the existing slot and range pose. It never ticks a game.
  function prepareMatch() {
    const { player } = createRangeSession(spawns.a[0])
    // At five metres the tagger clears the reflected eye's upper clip edge.
    const teammate = { ...player, id: 1, name: '', hp: RULES.maxHealth, z: player.z - 5 }
    const preview = { time: 0, round: 0, phase: 'buy', remaining: 9, players: [teammate] }
    const avatar = avatars[0] ??= createAvatar(teammate.team, teammate.id)
    avatar.update(teammate, 0)
    shelter.shade(avatar.group, null, true)
    renderer.compile(overlay, hands)
    renderer.compile(avatar.group, camera, scene)
    const pending = renderer.shadowMap.needsUpdate
    // Never leave a soldier baked into the static shadow map. Limit writes
    // to one pixel of the canvas until the real menu view replaces it.
    renderer.shadowMap.needsUpdate = false
    renderer.setScissor(0, 0, 1, 1)
    renderer.setScissorTest(true)
    try {
      draw(preview, player, .05, { x: 0, y: 0 })
    } finally {
      renderer.setScissorTest(false)
      renderer.shadowMap.needsUpdate = pending
    }
  }
  // First-use shader compilation can outlast the camera watchdog. Start
  // while the local models load, before the player has a lock to lose.
  function prepareCamera(range){
    void renderer.compileAsync(overlay,hands)
    if(range)void renderer.compileAsync(pods.prepare(),camera,scene)
  }
  return { draw, setRide, project, get following(){return following}, shot, settings, conserve, practice, prepareCamera, prepareMatch, flightReady, stats:()=>({calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,
    width:canvas.width,height:canvas.height,quality:currentQuality,conserving:reduced,following}) }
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
