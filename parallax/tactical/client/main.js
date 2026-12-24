import './lamp-loop.js' // first: every shader in the game is written from what it changes
import { createMotionBudget } from './frame-budget.js'
import { createPractice } from './practice.js'
import { createQuickKit } from './quick-kit.js'
import { Motion } from './motion.ts'
import { activateMap, mapId } from '../shared/arena.js'
import { GEAR } from '../shared/gear.js'
import { jumpBoost, powerSites } from '../shared/power.js'
import { movePlayer, eyeHeight } from '../shared/physics.js'
import { createUI } from './ui.js'
import { createAudio } from './audio.js'
import { createInput } from './input.js'
import { createConnection } from './network.js'
import { createRadar } from './radar.js'
import { createRenderer, interpolate } from './render.js'
import { setReducedFlashes } from './flash.js'
import { createCampaign, loadSave, aimDir, SAVE_KEY } from './campaign.js'
import { createPerson, PEOPLE } from './lamp-set.js'
import { createMouseSource } from './mouse-light.js'
import { createSound } from './sound.js'
import { createSoundscape } from './soundscape.js'
import { createVoice } from './voice.js'
import { PLACES } from './places.js'
import { BEATS } from './intro.js'
import { idleHand } from './light-events.js'
import { setLampMask, lamps } from './blackout-light.js'
import { titleWindows, lightWindows, earnedWindows } from './lamp-set.js'
import { loadBodies } from './crew-body.js'
import { retryByReload, loadedFine } from './boot-guard.js'
import * as THREE from 'three'

// Built by other hands; the glob keeps the build whole until a file lands.
const optional = /** @type {Record<string, () => Promise<any>>} */ (import.meta.glob(['./crew.js']))
const noCrew = { spawn() {}, update: () => [], burst() {}, alive: () => 0, reset() {} }
/** @type {any} */
let story = null
let crew = null, sound = null

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('game'))
const audio = createAudio()
const soundscape = createSoundscape()
// The story's human voices. A line with no take is only read, with the radio's squelch for Iri.
const voice = createVoice({ fallback: (text, who) => sound?.radio(text, who), duck: seconds => sound?.hush(seconds) })
const motion = new Motion(()=>pulse(true),()=>{
  if(practice.active)practice.cancel()
  else if(game){ui.closeBuy();pause()}
  else{connection.leave();end()}
},()=>{
  if(!game)return
  input.clear()
  pulse()
  if(!ui.blocked&&!connection.reconnecting)input.lock()
})
const practice = createPractice(motion,audio)
const motionBudget = createMotionBudget()
const radar = createRadar(document.getElementById('radar'))
const ui = createUI({
  onPlay: play, onBuy: id => connection.send({ type: 'buy', id }),
  onLeave: () => { connection.leave(); end() },
  onResume: resume, onSettings: settings, onSwapControls: swapControls,
  onStory: startStory, onStoryCancel: () => { attempt++; connecting = false },
  onStoryResume: () => pauseStory(false), onStoryMouse: useMouse, onStoryLeave: endStory,
  onMapChange: id => {
    const url = new URL(location.href)
    url.searchParams.set('arena', id)
    location.assign(url)
  }
})
let game, previous, myId, watched, player, renderer, predicted
let received = 0, lastSent = 0, lastFrame = performance.now(), lastRender = 0
let lastHUD = 0, previousInfo = '', connecting = false
const strides = new Map()
const input = createInput(canvas, ui, { pause, spectate, pulse, hasMatch: () => !!game && !connection.reconnecting, motion, current:()=>player })
const connection = createConnection({
  onReconnecting(active){
    document.getElementById('reconnecting').hidden=!active
    if(active){
      input.clear()
      ui.closeBuy()
    }
  },
  onWelcome: welcome, onState: snapshot, onEnd: end, onStatus: text => ui.notify(text),
  onPurchase({ id, ok }) {
    if (ok) {
      audio.play('buy')
      ui.notify((GEAR[id]?.name || 'Armor') + ' equipped')
    } else ui.notify('Purchase unavailable. Check your credits and the round timer.')
  }
})

const quickKit=createQuickKit(id=>connection.send({type:'buy',id}))
const offer=document.getElementById('kit-offer')
const kitName=document.getElementById('kit-name')
const kitMeter=document.getElementById('kit-meter')
function paintKit(kit){
  offer.hidden=!kit
  if(!kit)return
  if(kitName.textContent!==kit.label)kitName.textContent=kit.label
  kitMeter.style.transform='scaleX('+kit.progress+')'
}
function settings(s) {
  audio.setVolume(s.volume)
  input.sensitivity(s.sensitivity)
  setReducedFlashes(s.reduceFlashes)
  renderer?.settings(s.quality)
  sound?.setVolume(s.volume)
  voice.setVolume(s.volume)
  voice.setMix(s)
  soundscape.setVolume(s.volume)
  audio.setMix(s)
  soundscape.setMix(s)
  if (story) audio.setVolume(0)
}

const calmMotion = matchMedia('(prefers-reduced-motion: reduce)')
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const pageDark = () => document.getElementById('veil').classList.contains('on')
let attempt = 0

// Replaying a finished place must not lose how far the night has got.
const replay = place => ({
  getItem: () => JSON.stringify({ ...loadSave(localStorage), place, seenIntro: true }),
  setItem(key, value) {
    const data = JSON.parse(value)
    data.place = Math.max(data.place, loadSave(localStorage).place)
    localStorage.setItem(key, JSON.stringify(data))
  }
})

async function startStory(opts) {
  if (!renderer) throw new Error('WebGL 2 is unavailable. Enable hardware acceleration and reload.')
  if (story || connecting) return
  connecting = true
  const mine = ++attempt
  let source = null
  try {
    settings(opts)
    if (!sound) {
      sound = soundscape.wrap(createSound())
      // The half beat of silence before both fists takes the voice too.
      const cut = sound.cut
      sound.cut = seconds => { voice.stop(); cut(seconds) }
    }
    sound.setVolume(opts.volume)
    sound.unlock()
    voice.unlock()
    const { flash } = renderer.world
    await createNightCrew()
    source = opts.camera ? await cameraSource() : createMouseSource()
    if (mine !== attempt) return source.dispose()
    // The title hands throw their light, then the district goes black.
    if (!pageDark()) {
      if (mapId === 'ridge') {
        const dir = aimDir(TITLE, { yaw: .25, pitch: -.02 })
        flash.burst({ origin: { x: TITLE.x, y: 1.4, z: TITLE.z }, dir, cone: 45, range: 30, big: true })
        thrown = true
        await wait(300)
      }
      ui.veil('21:14')
      await wait(250)
      if (mine !== attempt) { thrown = false; ui.veil(''); return source.dispose() }
    }
    flash.reset()
    dropStill()
    titleLight(false)
    audio.setVolume(0)
    ui.storyStart()
    hint('')
    let live = source
    story = { source, camera: opts.camera, paused: false, frames: 0, swap(next) { live.dispose(); live = story.source = next } }
    const replaying = Number.isInteger(opts.place) && opts.place < loadSave(localStorage).place
    story.run = createCampaign({
      places: PLACES, storage: replaying ? replay(opts.place) : localStorage, crew, flash, sound,
      source: {
        update: (dt, now) => live.update(dt, now), fill: hand => live.fill?.(hand), join: on => live.join?.(on),
        get calibration() { return live.calibration }
      },
      camera: opts.camera, say: ui.say,
      // Reduced motion (or reduced flashes): no kick, no hit-stop, no held breath.
      still: () => calmMotion.matches || !!ui.settings.reduceFlashes,
      onReload(place) {
        const url = new URL(location.href)
        url.searchParams.set('arena', place.map)
        url.searchParams.set('carry', story?.camera === false || !opts.camera ? 'mouse' : 'camera')
        if (replaying) url.searchParams.set('place', String(PLACES.indexOf(place)))
        ui.veil(place.card || place.name)
        location.assign(url)
      },
      // The credits lie over the last picture; the way home starts when they are closed.
      // The ending's set stays up, still, behind the photographs: the town coming back there would build
      // itself again for nobody to see. Then the page starts afresh at the title.
      onDone: closed => {
        story.paused = true
        Promise.resolve(closed).then(() => { story = null; goHome(true) })
      }
    })
    sound.scene(PLACES.find(p => p.id === story.run.state.id)?.map === 'cape' ? 'ship' : 'rain')
    keepLampCount()
  } catch (err) {
    source?.dispose()
    thrown = false
    ui.veil('')
    if (mine === attempt) throw err
  } finally {
    if (mine === attempt) connecting = false
  }
}

// How many lamps are in the scene is part of every shader: one more than the title was built with, and the whole
// street is built again in the middle of play, a freeze of seconds. Dark spares keep the places of the lamps the
// story adds (campaign.js: a candle and a beacon) and step out one for one as they arrive.
const spares = [0, 1].map(() => new THREE.PointLight(0xffffff, 0, 1))
let lampCount = 0
function keepLampCount() {
  const { scene } = renderer.world
  scene.remove(...spares)
  let own = 0
  scene.traverseVisible(o => { if (/** @type {any} */ (o).isPointLight) own++ })
  lampCount ||= own + spares.length
  if (own > lampCount) console.error(`Parallax: ${own} lamps, but the shaders were built for ${lampCount}. Add spares in main.js.`)
  for (const lamp of spares.slice(0, Math.max(0, lampCount - own))) scene.add(lamp)
}

async function createNightCrew() {
  const { scene, flash } = renderer.world
  crew ??= (await optional['./crew.js']?.())?.createCrew(scene, flash) ?? noCrew
  await crew.ready
}

// Behind the loading screen: everyone, a burst and a shield are drawn once, so nothing is left to compile
// after Start.
async function warmUp(pose) {
  const ahead = [-Math.sin(pose.yaw), -Math.cos(pose.yaw)]
  const { flash, scene } = renderer.world
  if (crew.alive?.()) return
  // Height, coat and head are dealt round the crew in turn, and each new outfit takes 20 to 60 ms to make:
  // three of every kind deals every coat and head to every kind.
  const kinds = ['prybar', 'visor', 'thrower', 'stripped', 'frightened', 'snuffer', 'line', 'torch']
  ;[...kinds, ...kinds, ...kinds].forEach((kind, i) =>
    crew.spawn(kind, pose.x + ahead[0] * (6 + Math.floor(i / 8)) + (i % 8 - 4) * .6 * ahead[1], pose.z + ahead[1] * (6 + Math.floor(i / 8)) - (i % 8 - 4) * .6 * ahead[0], true))
  crew.update(.016, { player: pose, slow: 1 })
  lap('outfits')
  await renderer.precompile()
  lap('compile')
  flash.burst({ origin: { x: pose.x, y: 1.4, z: pose.z }, dir: { x: ahead[0], y: 0, z: ahead[1] }, cone: 45, range: 30, big: true })
  // The people met at the end of a place wear kits the crew does not: build each of them once too.
  const people = Object.values(PEOPLE).map((look, i) => createPerson(scene, look, { x: pose.x + ahead[0] * 8 + (i - 4) * .5 * ahead[1], z: pose.z + ahead[1] * 8 - (i - 4) * .5 * ahead[0] }))
  const draw = () => renderer.warm(pose, { left: { ...idleHand(), present: true, charge: 1 }, right: { ...idleHand(), present: true, shield: true }, lean: 0, lostMs: 0 })
  // A few things at a time, so the page never stands still for the seconds the driver needs.
  await renderer.settle(pose, { all: true, told: part => document.getElementById('arena-load').style.setProperty('--part', part.toFixed(3)) })
  lap('eachDraw')
  draw()
  lap('firstDraw')
  for (const person of people) person.dispose()
  // Again without them: how many lamps are lit is part of every shader, the shadow ones too, and this is
  // the set the night starts with. Otherwise the first burst compiles them.
  draw()
  crew.reset()
  flash.reset()
}

function useMouse() {
  if (!story?.camera) return
  story.camera = false
  story.swap(createMouseSource())
  pauseStory(false)
}

async function cameraSource() {
  const fist = /** @type {any} */ (await import('./fist.ts'))
  if (!fist.createCameraSource) throw new Error('Camera play is not ready yet. Choose Play with the mouse.')
  const { F, O } = loadSave(localStorage)
  const source = await fist.createCameraSource({
    profile: F === null ? null : { F, O },
    receiver: aim => !!story?.run.receiver(aim),
    targets: () => story?.run.targets() ?? []
  })
  // The camera check goes here, before the night gets the source: showCheck(source, { profile }) from
  // camera-view.js. createMirror(source) starts here too, and is disposed with the source.
  return source
}

function pauseStory(paused, note = '') {
  if (!story || story.paused === paused) return
  story.paused = paused
  if (!paused) story.source.reset?.()
  sound.setVolume(paused ? 0 : ui.settings.volume)
  voice.pause(paused)
  ui.storyPause(paused, { camera: story.camera, note })
}

// The title is the town, with every window this night has lit. A story that ends on the other map goes back there.
function goHome(always = false) {
  if (story || (mapId === 'ridge' && !always)) return
  const url = new URL(location.href)
  url.searchParams.set('arena', 'ridge')
  ui.veil('South Quay')
  location.assign(url)
}

function endStory(home = true) {
  if (!story) return
  story.run?.dispose()
  keepLampCount()
  story.source.dispose()
  story = null
  thrown = false
  hint('')
  goalLine('')
  crew.reset()
  renderer.world.flash.reset()
  voice.stop()
  sound.scene('off')
  audio.setVolume(ui.settings.volume)
  ui.showMenu()
  if (home) goHome()
}

// The mouse needs to be told its buttons once; a hand is told by Iri.
const HINTS = {
  release: 'Click. Let it go', prybars: 'Point at them. Hold, then let go',
  lamp: 'Hold the right mouse button', pia: 'Point at her and press E. Your hand opens slowly'
}
const HANDS = { call: 'Hands up, beside your shoulders', fist: 'Close your hand', release: 'Now throw it open, toward the screen' }
// A hand that has been stuck a while is told what the camera needs to see.
const CAMERA_HELP = {
  raise: 'The camera cannot see your hands yet. Hold them up beside your shoulders, in a lit room',
  fist: 'Close your whole hand, all four fingers in', open: 'Close it first, then open wide, all at once',
  palm: 'Palm flat toward the camera, fingers up, and hold still', give: 'Close it, then open it slowly toward her'
}
const hintLine = document.getElementById('mouse-hint')
const reticle = document.getElementById('reticle')
const goalText = document.getElementById('goal')
function goalLine(text) {
  if (goalText.textContent !== text) goalText.textContent = text
  goalText.hidden = !text
}
function hint(text) {
  hintLine.textContent = text
  hintLine.hidden = !text
}
addEventListener('mousemove', e => { reticle.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)' })
for (const type of ['mousedown', 'mouseup']) addEventListener(type, e => reticle.classList.toggle('held', /** @type {MouseEvent} */ (e).buttons > 0))

// Stuck in a lesson: your own hands, while they rest, make the move once and again. They carry no light.
let showing = 0
function acting(kind, dt, light) {
  const busy = h => h.charge || h.shield || h.joined || h.fired
  if (!kind || busy(light.left) || busy(light.right)) {
    showing = 0
    return light
  }
  showing += dt
  const k = (showing % 3.2) / 3.2, ease = x => Math.max(0, Math.min(1, x))
  const hand = { ...light.right, present: true, landmarks: undefined }
  if (kind === 'fist') hand.open = 1 - ease((k - .25) / .25)
  else if (kind === 'open') hand.open = ease((k - .55) / .1)
  else if (kind === 'palm') hand.shield = k > .3
  else if (kind === 'give') hand.open = ease((k - .3) / .6)
  else if (kind === 'join') hand.open = k < .3 ? 1 - k / .3 : ease((k - .6) / .1) // both fists, held, thrown open
  return { ...light, right: hand, left: kind === 'join' ? { ...light.left, present: true, landmarks: undefined, open: hand.open } : light.left }
}

function storyFrame(dt, now) {
  if (story.paused || story.settling) return
  if (story.source.stats?.error) return pauseStory(true, story.source.stats.error.replaceAll('the keyboard', 'the mouse'))
  const view = story.run.update(dt, now)
  // The run may have finished and put the title back up.
  if (!story) return
  const ask = view.ask || null
  if (ask !== story.ask) {
    const answered = BEATS.find(b => b.id === story.ask)
    ui.hush(answered?.line)
    ui.hush(answered?.mouse)
    voice.cut(answered?.line)
    voice.cut(answered?.mouse)
    story.ask = ask
  }
  // The ending brings on a whole new set twice, each time behind a black screen: the night waits there until it
  // is ready to draw, and the page never stands still for it.
  const stage = story.run.state.phase, arrived = stage !== story.stage && (stage === 'lamp-arrive' || stage === 'lamp-deck')
  story.stage = stage
  if (arrived) {
    const mine = story
    mine.settling = true
    speak(ui.paintStory(0, { ...view, dim: 1 }))
    renderer.settle(view.pose).catch(error => console.warn('Parallax: a set came on before it was ready.', error))
      .finally(() => { mine.settling = false })
    return
  }
  // The held breath: the rain stands where it is. (Exactly zero would mean "warm up" to flash.js.)
  renderer.walk(view.pose, view.still ? 1e-5 : dt, acting(view.ghost, dt, view.light))
  goalLine(view.goal || '')
  sound.listen(view.pose, view.pose.yaw)
  sound.frame(view.light, dt)
  soundscape.update(renderer.world.camera, dt, crew, story.run.state, view.light)
  voice.listen(view.pose, view.pose.yaw)
  speak(ui.paintStory(voice.clock(dt), view))
  if (story.run.state.phase === 'intro') hint(ask && (story.camera ? HANDS : HINTS)[ask] || '')
  if (story.camera && view.ghost) hint(CAMERA_HELP[view.ghost] || '')
  if (story.run.state.phase !== 'intro' && !hintLine.hidden) hint('')
  if (view.teach) hint(story.camera ? 'Close both fists together, hold, then open' : 'Hold the left button and Space together, then let go')
  reticle.hidden = story.camera
  if (++story.frames === 2) ui.veil('')
}

// A subtitle that came up is spoken. Window notices have no speaker and are only read.
function speak(line) { if (line) voice.play(line.who, line.text) }

// The title is the first street of the night, seen from where the story starts,
// with your two hands held out. Choosing to play closes one and lights it.
const TITLE = { x: -3, y: 1.55, z: 29, yaw: -.54, pitch: .03, roll: 0 }
const OUT = { yaw: .75, pitch: .06 }
// The right fist is never quite empty: the light in it is what the street has to see by.
const REST = .3
let titleTime = 0, held = 0, thrown = false
// Until the live street has drawn, a picture of it (public/title.jpg, made from this build) is on screen.
let still = document.getElementById('title-still'), titleDrawn = 0
function dropStill(softly = false) {
  const picture = still
  still = null
  if (!picture) return
  if (!softly) return picture.remove()
  picture.classList.add('gone')
  setTimeout(() => picture.remove(), 900)
}
// ?qa=1&still=1 holds the street where the title starts, for taking that picture again.
const holdStill = new URLSearchParams(location.search).has('still')

// The title's own weather: a low cool sky with one moon, the near lamps burning and the light in your fist.
// Nothing is filled in from everywhere. The night has its own values, so everything is put back on leaving.
const LOOK = {
  sky: 0x222f45, fog: 0x202a3c, density: .015, hemi: .02, env: .12, key: .7, rim: .2, spill: 45,
  lamps: [0, 1, 2, 3, 4, 7, 8, 22, 23, 25]
}
// The fist's light, thrown onto the cobbles just ahead of it. Added once, so no shader rebuild later.
const spill = new THREE.PointLight(0xffac60, 0, 17, 1.2)
let daylight = null, litFor, tram

// A far train crosses the empty sky top left, so that corner is never just black.
function farTram(scene) {
  const car = new THREE.Group(), glass = new THREE.MeshBasicMaterial({ color: new THREE.Color(.5, .27, .09) })
  const pane = new THREE.PlaneGeometry(.42, .3)
  for (let i = 0; i < 9; i++) {
    const window = new THREE.Mesh(pane, glass)
    window.position.x = i * .8 + Math.floor(i / 3) * .7
    car.add(window)
  }
  const at = aimDir(TITLE, { yaw: -.72, pitch: .36 })
  car.position.set(TITLE.x + at.x * 42, TITLE.y + at.y * 42, TITLE.z + at.z * 42)
  car.lookAt(TITLE.x, car.position.y, TITLE.z)
  car.userData.home = car.position.clone()
  scene.add(car)
  return car
}
function titleLight(on) {
  const { scene } = renderer.world
  const lights = scene.children.filter(l => /** @type {any} */ (l).isHemisphereLight || /** @type {any} */ (l).isDirectionalLight)
  const fog = /** @type {THREE.FogExp2} */ (scene.fog), sky = /** @type {THREE.Color} */ (scene.background)
  if (!on) {
    spill.intensity = 0
    if (!daylight) return
    lights.forEach((l, i) => { /** @type {any} */ (l).intensity = daylight.lights[i] })
    scene.environmentIntensity = daylight.env
    sky.copy(daylight.sky)
    fog.color.copy(daylight.fog)
    fog.density = daylight.density
    daylight = null
    setLampMask()
    return
  }
  if (!daylight) {
    daylight = {
      lights: lights.map(l => /** @type {any} */ (l).intensity), env: scene.environmentIntensity,
      sky: sky.clone(), fog: fog.color.clone(), density: fog.density
    }
    setLampMask(LOOK.lamps.filter(i => i < lamps.length))
  }
  // The windows the night has earned, picked for where this camera looks.
  const night = localStorage.getItem(SAVE_KEY)
  if (night !== litFor) {
    litFor = night
    titleWindows(scene, [])
    lightWindows(scene, TITLE, TITLE.yaw, earnedWindows(loadSave(localStorage).windows), .95)
  }
  tram ??= farTram(scene)
  tram.visible = on
  for (const l of /** @type {any[]} */ (lights)) l.intensity = l.isHemisphereLight ? LOOK.hemi : l.castShadow ? LOOK.key : LOOK.rim
  scene.environmentIntensity = LOOK.env
  sky.set(LOOK.sky)
  fog.color.set(LOOK.fog)
  fog.density = LOOK.density
  spill.intensity = thrown ? LOOK.spill : LOOK.spill * (REST + held) / (REST + .7)
}

function titleFrame(dt) {
  // The sway waits for the picture to be gone, so the live street takes over exactly where it was taken.
  if (!still && !holdStill) titleTime += dt
  const reaching = !thrown && document.querySelector('#title-menu:not([hidden]) :is(#carry, #carry-mouse):is(:hover, :focus-visible), #camera-ask:not([hidden]) button:is(:hover, :focus-visible)')
  held = reaching ? Math.min(.7, held + dt * .8) : Math.max(0, held - dt * 2.5)
  const hand = { ...idleHand(), present: true, open: thrown ? 1 : .6, aim: OUT }
  renderer.walk({
    ...TITLE, yaw: TITLE.yaw + Math.sin(titleTime * .09) * .02, pitch: TITLE.pitch + Math.sin(titleTime * .14) * .007
  }, dt, { left: hand, right: thrown ? hand : { ...hand, open: 0, charge: REST + held }, lean: 0, lostMs: 0 })
  // After the walk: the district darkens its sky on the very first frame it draws.
  titleLight(true)
  if (still && ++titleDrawn === 2) dropStill(true)
  // fourteen metres either side of its mark, every eleven seconds
  tram.position.copy(tram.userData.home).addScaledVector(new THREE.Vector3(1, 0, 0).applyQuaternion(tram.quaternion), (titleTime + 4) % 11 * 2.6 - 17)
}

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && story && !e.repeat) pauseStory(!story.paused)
})
window.addEventListener('blur', () => pauseStory(true))

async function serverInfo() {
  if (game || connecting) return
  try {
    const response = await fetch('/api/info', { cache: 'no-store' })
    if (!response.ok) throw new Error('HTTP ' + response.status)
    const info = await response.json()
    info.urls = info.urls.filter(url => !url.includes('127.0.0.1'))
    const key = JSON.stringify(info)
    if (previousInfo !== key) {
      previousInfo = key
      ui.setServer(info)
    }
  } catch (err) {
    console.warn('Local server info unavailable.', err)
    if (!game) ui.notify('Game server offline. Start it again and refresh this page.')
  }
}

async function play(opts) {
  if (!renderer) throw new Error('WebGL 2 is unavailable. Enable hardware acceleration and reload.')
  connecting = true
  dropStill()
  settings(opts)
  soundscape.stop()
  if (mapId === 'ridge') titleLight(false)
  audio.unlock().catch(err => console.warn('Game audio unavailable.', err))
  if (opts.camera) {
    const result=await motion.start()
    if(result==='cancel'){connecting=false;ui.cancelPlay();soundscape.title();return}
    if(opts.practice){
      const deploy=await practice.open(renderer)
      if(!deploy){end();return}
    }
  }
  if(!motion.enabled)input.lock()
  connection.join(opts)
}

function welcome(state, id, resumed) {
  connecting = false
  previous = game = predicted = null
  myId = watched = id
  ui.enterGame(motion.enabled)
  snapshot(state)
  audio.play('click')
  if (resumed) ui.notify('Reconnected to your match.')
  else if (!input.locked() && !motion.enabled) ui.notify('Click the arena to capture your mouse.')
}

function end(error = '') {
  game = previous = player = predicted = null
  activateMap(mapId)
  connecting = false
  input.release()
  motion.stop()
  renderer?.world.flash.reset()
  quickKit(0,null,null,false,false)
  paintKit(null)
  ui.showMenu(error)
  soundscape.title()
  serverInfo()
}

function pause() {
  if (!game || ui.blocked) return
  ui.pause(motion.enabled)
  input.release()
  pulse()
  connection.send({ type: 'pause', value: true })
}

async function swapControls() {
  if(!game||connection.reconnecting||!ui.blocked)return
  input.release()
  if(motion.enabled)motion.useKeyboard()
  else{
    const result=await motion.start()
    if(!game||connection.reconnecting)return
    if(result==='cancel'){ui.pause(false);return}
  }
  resume()
}

function resume() {
  if (!game) return
  ui.resume()
  input.clear()
  if(!motion.enabled)input.lock()
  audio.unlock().catch(err => console.warn('Could not resume audio.', err))
  connection.send({ type: 'pause', value: false })
  pulse()
}

function spectate() {
  if (!player || player.alive) return false
  const team = game.players.filter(p => p.team === player.team && p.alive)
  if (team.length) watched = team[(team.findIndex(p => p.id === watched) + 1) % team.length].id
  return true
}

function listener(state) {
  if (player.alive) return player
  return state.players.find(p => p.id === watched && p.alive && p.team === player.team) || player
}

function pulse(release = false) {
  if (!game) return
  const sample = input.sample(true)
  if (motion.enabled || release) {
    const validForMs = release ? 0 : Math.floor(motion.validForMs)
    // The snapshot is a conservative clock anchor. Outbound queueing cannot
    // extend a gesture past its intended lifetime on the authoritative host.
    const validUntilMs = Number.isFinite(game.sentAt)
      ? game.sentAt + Math.max(0,performance.now()-received) + validForMs : undefined
    connection.send({ ...sample, focus:sample.focus && validForMs > 0, validForMs, validUntilMs })
  } else connection.send(sample)
  lastSent = performance.now()
}

function spatial(view, source) {
  const x = source.x - view.x, z = source.z - view.z
  const distance = Math.hypot(x, z)
  return { distance, pan: (x * Math.cos(view.yaw) - z * Math.sin(view.yaw)) / (distance || 1) }
}

function passesNear(p, e) {
  const dx = e.tx - e.x, dy = e.ty - e.y, dz = e.tz - e.z
  const x = p.x - e.x, y = p.y + eyeHeight(p) - e.y, z = p.z - e.z
  const u = (x * dx + y * dy + z * dz) / (dx * dx + dy * dy + dz * dz)
  return u > 0 && u < 1 && Math.hypot(x - u * dx, y - u * dy, z - u * dz) < 1.3
}

function cue(e, view) {
  const local = e.id === view.id
  if (e.type === 'shot' || e.type === 'distantShot') {
    const distant = e.type === 'distantShot'
    const sound = distant
      ? { distance: e.distance, pan: Math.sin(view.yaw - e.bearing) }
      : local ? { distance: 0, pan: 0 } : spatial(view, e)
    if (!distant) renderer.shot(e, local)
    audio.play('fire', { gun: e.gun, ...sound })
    if (e.hit === myId) {
      ui.damage()
      audio.play(e.kill ? 'eliminated' : 'hurt')
    } else if (e.id === myId && e.hit) {
      ui.hit(e.kill)
      audio.play(e.kill ? 'kill' : 'hit', { head: e.head })
    } else if (!local && !distant && passesNear(view, e)) audio.play('pass', { pan: sound.pan })
  } else if(e.type==='power'){
    audio.play(e.effect==='lift'?'lift':'charge')
    const advantage=e.effect==='lift'?'Jump from the lit pad':'Arcade shortcut open. Double reload speed in the field'
    ui.notify(powerSites[mapId].name+' active. '+advantage+'.')
  } else if (e.type === 'result') audio.play(e.winner === player.team ? 'win' : 'loss')
  else if (e.type === 'swap' || e.type === 'reload') {
    if (local) audio.play(e.type, { gun: e.gun })
  } else if (e.type === 'link' || e.type === 'unlink' || e.type === 'start') audio.play(e.type)
  else if (e.type === 'join' || e.type === 'leave') ui.notify(e.name + (e.type === 'join' ? ' joined the match.' : ' left the match.'))
}

function snapshot(state) {
  const oldMe = player
  previous = game
  game = state
  activateMap(mapId,game.power)
  received = performance.now()
  player = game.players.find(p => p.id === myId) || game.waitingPlayer
  if (!player) {
    connection.leave()
    end('Your roster slot expired. Join the match again.')
    return
  }
  const reset = !previous || game.round !== previous.round || (!oldMe?.alive && player.alive)
  if (reset) {
    input.clear()
    input.orient(player)
    watched = myId
    strides.clear()
    predicted = { ...player }
  }
  if (player.alive && oldMe && !oldMe.grounded && player.grounded && !reset) audio.play('land')
  if (!player.alive && !game.players.some(p => p.id === watched && p.team === player.team && p.alive)) spectate()
  const view = listener(game)
  for (const e of game.events) cue(e, view)
  ui.update(game, player, view, motion.enabled)
}

// Integrate between snapshots and gently remove error from the authoritative
// position. A full teleport, respawn or phase change always takes precedence.
function predict(me, control, dt, age) {
  if (!predicted || game.phase !== 'live' || !me.alive || ui.blocked ||
      Math.hypot(me.x - predicted.x, me.z - predicted.z) > 1.25) {
    predicted = { ...me }
  } else {
    movePlayer(predicted, control, dt, jumpBoost(game.power,mapId,predicted))
    const correction = 1 - Math.exp(-18 * dt)
    const ahead = Math.min(.06, age + .012)
    predicted.x += (me.x + me.vx * ahead - predicted.x) * correction
    predicted.z += (me.z + me.vz * ahead - predicted.z) * correction
    predicted.y += (me.y + me.vy * ahead - predicted.y) * correction
    if (me.grounded && Math.abs(predicted.y - me.y) < .015 && predicted.vy <= 0) {
      predicted.y = me.y
      predicted.grounded = true
      predicted.vy = 0
    }
  }
  return {
    ...me, x: predicted.x, y: predicted.y, z: predicted.z,
    yaw: control.yaw, pitch: control.pitch, aim: control.aim && !ui.blocked
  }
}

function footsteps(state, view, dt) {
  for (const p of state.players) {
    if (!p.alive || p.hidden || p.id === view.id || !p.grounded || p.crouch || p.walk) continue
    const travel = (strides.get(p.id) || 0) + Math.hypot(p.vx, p.vz) * dt
    strides.set(p.id, travel % 1.88)
    if (travel < 1.88) continue
    const sound = spatial(view, p)
    if (sound.distance < 23) audio.play('step', sound)
  }
}

function frame(now) {
  requestAnimationFrame(frame)
  if (document.hidden) return
  // Camera play draws at 30: the hand model waits for the GPU behind every frame, and at 60 it gets
  // about half as many looks at the hands.
  const cap = story ? (story.camera ? 30 : 60) : motion.limitRendering ? (game || practice.active ? 30 : 15) : game ? (motion.enabled ? 60 : 120) : practice.active ? 60 : 30
  if(now-lastRender < 1000/cap-1)return
  renderer.pace(Math.min(60, cap))
  const slowView = motionBudget(now-lastFrame,motion.enabled && (!!game || practice.active))
  renderer.conserve(motion.underLoad || slowView)
  const elapsed = (now - lastFrame) / 1000
  const dt = Math.max(.0001, Math.min(.067, elapsed))
  lastFrame = lastRender = now
  if (story) {
    frames++
    storyFrame(dt, now)
    return
  }
  const controlling = !!game && !connection.reconnecting && !ui.blocked && !!player?.alive
  const steering = motion.step(dt, controlling || practice.active)
  const look = input.step(dt,steering)
  frames++
  if(now-reportAt>1000){fps=Math.round(frames*1000/(now-reportAt));reportAt=now;frames=0}
  if(practice.active){
    practice.frame(dt,steering)
    return
  }
  if (!game) {
    if (mapId === 'ridge') titleFrame(dt)
    else renderer.draw(null, null, dt, look)
    audio.update({ phase: 'menu' }, dt)
    return
  }
  if(connection.reconnecting) {
    paintKit(quickKit(dt,game,player,false,false))
    audio.update({phase:'menu'},dt)
    renderer.draw(game,listener(game),dt,look)
    return
  }
  const age = Math.max(0, (now - received) / 1000)
  const state = interpolate(previous, game, Math.min(1, age * 30), myId)
  const sample = input.sample()
  const canBuy = controlling && motion.enabled && motion.controlsReady
  paintKit(quickKit(elapsed,game,player,!!sample.interact,canBuy))
  if (performance.now() - lastSent >= 15 && (!ui.blocked || ui.buyOpen)) pulse()
  const view = player.alive ? predict(player, sample, dt, age) : listener(state)
  const flypast=renderer.draw(state, view, dt, look, motion.enabled ? motion.hands : null, sample.interact, controlling)
  if (now - lastHUD > 32) {
    radar(state, view)
    lastHUD = now
  }
  const device = state.device && { ...state.device, ...spatial(view, state.device) }
  const paused = ui.blocked && !ui.buyOpen && state.mode === 'solo'
  audio.update({
    phase: paused ? 'menu' : state.phase, speed: Math.hypot(view.vx, view.vz), walk: view.walk || view.crouch,
    alive: view.alive, grounded: view.grounded, device, flypast, time: state.time, remaining: state.remaining
  }, dt)
  if (state.phase === 'live' && !paused) footsteps(state, view, dt)
}

let frames=0, fps=0, reportAt=performance.now()
function publishDiagnostics(){
  if(!['localhost','127.0.0.1'].includes(location.hostname)||new URLSearchParams(location.search).get('qa')!=='1')return
  Object.defineProperty(window,'__PARALLAX_TEST__',{value:Object.freeze({
    snapshot:()=>motion.snapshot(),
    game:()=>({
      ...renderer?.stats(),fps,cameraUnderLoad:motion.underLoad,renderedAt:lastRender,reload:player?.reload,arena:mapId,practiceTags:practice.hits,screen:practice.active?'practice':game?(ui.buyOpen?'buy':ui.blocked?'pause':'play'):'title',
      reconnecting:connection.reconnecting,phase:game?.phase, score:game?.score, roster:game?.players.length,round:game?.round,mode:game?.mode,
      level:game?.level, x:player?.x, y:player?.y, z:player?.z, yaw:player?.yaw, pitch:player?.pitch,
      alive:player?.alive,energy:player?.ammo, credits:player?.money,team:player?.team,
      item:player?.gun,armor:player?.armor, remaining:game?.remaining,link:game?.device?.site,power:game?.power,action:player?.action,
    })
  })})
}
// Said on the loading line, and on screen before the long step that follows holds the page.
function loading(text) {
  document.getElementById('load-text').textContent = text
  return wait(50)
}
const loadTimes = {}
let lapAt = 0
// Where the wait before the title goes, in seconds from the page's first moment.
function lap(part) {
  const now = performance.now()
  loadTimes[part] = Number(((now - lapAt) / 1000).toFixed(2))
  const trace = /** @type {any} */ (window).__lap // round2/leads/parallax/sweep/load.mjs
  trace?.(part)
  lapAt = now
}
async function boot() {
  lap('page')
  settings(ui.settings)
  serverInfo()
  setInterval(serverInfo, 3500)
  if (mapId !== 'ridge') dropStill()
  let retrying = false
  try {
    if (new URL(location.href).searchParams.has('carry')) ui.veil('21:14')
    // The people start downloading now, while the street is being built. A failure is met below, at crew.ready.
    loadBodies().catch(() => {})
    await loading('Building the street…')
    renderer = createRenderer(canvas, ui.settings.quality, ui.notify)
    if (mapId === 'ridge') {
      // Ahead of the right hand, below eye height.
      const at = aimDir(TITLE, { yaw: .25, pitch: -.2 })
      spill.position.set(TITLE.x + at.x * 3, TITLE.y + at.y * 3, TITLE.z + at.z * 3)
      renderer.world.scene.add(spill)
    }
    document.getElementById('match-form').inert = false
    lap('street')
    await loading('Waking the people who are out tonight…')
    await createNightCrew()
    lap('people')
    keepLampCount()
    await loading('Lighting the street. This is the longest part.')
    await warmUp(TITLE)
    lap('secondDraw')
    // Opening the sound takes a tenth of a second: not in the moment somebody presses start.
    sound ??= soundscape.wrap(createSound())
    sound.prepare?.()
    lap('sound')
    console.info('Parallax loaded in ' + (performance.now() / 1000).toFixed(1) + ' s ' + JSON.stringify(loadTimes))
    loadedFine(window)
    for (const id of ['carry', 'carry-mouse']) document.getElementById(id).removeAttribute('disabled')
    publishDiagnostics()
    requestAnimationFrame(frame)
    // The voices come down behind the title, the saved place's first. Nothing waits for them.
    const night = loadSave(localStorage)
    voice.load([night.seenIntro ? null : BEATS, PLACES[night.place]])
    // A place on the other map reloads the page and carries straight on.
    const url = new URL(location.href)
    const carry = url.searchParams.get('carry')
    if (carry) {
      const place = url.searchParams.has('place') ? Number(url.searchParams.get('place')) : undefined
      url.searchParams.delete('carry')
      url.searchParams.delete('place')
      history.replaceState(null, '', url)
      startStory({ ...ui.settings, camera: carry === 'camera', place }).catch(err => ui.showMenu(err.message))
    }
  } catch (err) {
    console.error('Parallax did not load.', err)
    retrying = retryByReload(window)
    if (!retrying) {
      ui.veil('')
      ui.loadFailed(renderer
        ? 'The street did not finish loading. Check your connection, then try again. If it keeps happening, restart the browser.'
        : 'This browser could not draw the street. Turn on graphics acceleration in its settings, then try again.')
    }
  } finally {
    if (!retrying) document.getElementById('arena-load').hidden=true
  }
}
boot()
