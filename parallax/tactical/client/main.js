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
import { createCampaign, loadSave } from './campaign.js'
import { createMouseSource } from './mouse-light.js'
import { createSound } from './sound.js'
import { PLACES } from './places.js'

// Built by other hands; the glob keeps the build whole until a file lands.
const optional = /** @type {Record<string, () => Promise<any>>} */ (import.meta.glob(['./crew.js']))
const noCrew = { spawn() {}, update: () => [], burst() {}, alive: () => 0, reset() {} }
/** @type {any} */
let story = null
let crew = null, sound = null

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('game'))
const audio = createAudio()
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
  onStory: startStory, onStoryResume: () => pauseStory(false), onStoryLeave: endStory,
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
  if (story) audio.setVolume(0)
}

async function startStory(opts) {
  if (!renderer) throw new Error('WebGL 2 is unavailable. Enable hardware acceleration and reload.')
  if (story || connecting) return
  connecting = true
  try {
    settings(opts)
    sound ??= createSound()
    sound.setVolume(opts.volume)
    sound.unlock()
    const { scene, flash } = renderer.world
    crew ??= (await optional['./crew.js']?.())?.createCrew(scene, flash) ?? noCrew
    await crew.ready
    const source = opts.camera ? await cameraSource() : createMouseSource()
    audio.setVolume(0)
    ui.storyStart()
    story = { source, paused: false }
    story.run = createCampaign({
      places: PLACES, storage: localStorage, source, crew, flash, sound,
      camera: opts.camera, say: ui.say,
      onReload(place) {
        const url = new URL(location.href)
        url.searchParams.set('arena', place.map)
        url.searchParams.set('carry', opts.camera ? 'camera' : 'mouse')
        location.assign(url)
      },
      onDone: () => endStory()
    })
    sound.scene(PLACES.find(p => p.id === story.run.state.id)?.map === 'cape' ? 'ship' : 'rain')
  } finally {
    connecting = false
  }
}

async function cameraSource() {
  const fist = /** @type {any} */ (await import('./fist.ts'))
  if (!fist.createCameraSource) throw new Error('Camera play is not ready yet. Choose Play with mouse.')
  const { F, O } = loadSave(localStorage)
  return fist.createCameraSource({
    profile: F === null ? null : { F, O },
    receiver: aim => !!story?.run.receiver(aim),
    targets: () => story?.run.targets() ?? []
  })
}

function pauseStory(paused) {
  if (!story || story.paused === paused) return
  story.paused = paused
  if (!paused) story.source.reset?.()
  sound.setVolume(paused ? 0 : ui.settings.volume)
  ui.storyPause(paused)
}

function endStory() {
  if (!story) return
  story.source.dispose()
  story = null
  crew.reset()
  renderer.world.flash.reset()
  sound.scene('off')
  audio.setVolume(ui.settings.volume)
  ui.showMenu()
}

function storyFrame(dt, now) {
  if (story.paused) return
  const view = story.run.update(dt, now)
  // The run may have finished and put the title back up.
  if (!story) return
  renderer.walk(view.pose, dt, view.light)
  sound.listen(view.pose, view.pose.yaw)
  sound.frame(view.light, dt)
  const line = ui.paintStory(dt, view)
  if (line) sound.radio(line.text, line.who)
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
  settings(opts)
  audio.unlock().catch(err => console.warn('Game audio unavailable.', err))
  if (opts.camera) {
    const result=await motion.start()
    if(result==='cancel'){connecting=false;ui.cancelPlay();return}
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
  quickKit(0,null,null,false,false)
  paintKit(null)
  ui.showMenu(error)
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
  const cap = story ? 60 : motion.limitRendering ? (game || practice.active ? 30 : 15) : game ? (motion.enabled ? 60 : 120) : practice.active ? 60 : 30
  if(now-lastRender < 1000/cap-1)return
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
    renderer.draw(null, null, dt, look)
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
async function boot() {
  settings(ui.settings)
  serverInfo()
  setInterval(serverInfo, 3500)
  try {
    // Let the HTML shell and the arena status reach the screen before generating the mesh batches.
    await new Promise(resolve=>setTimeout(resolve,20))
    renderer = createRenderer(canvas, ui.settings.quality, ui.notify)
    document.getElementById('match-form').inert = false
    for (const id of ['carry', 'carry-mouse']) document.getElementById(id).removeAttribute('disabled')
    publishDiagnostics()
    requestAnimationFrame(frame)
    // A place on the other map reloads the page and carries straight on.
    const url = new URL(location.href)
    const carry = url.searchParams.get('carry')
    if (carry) {
      url.searchParams.delete('carry')
      history.replaceState(null, '', url)
      startStory({ ...ui.settings, camera: carry === 'camera' }).catch(err => ui.showMenu(err.message))
    }
  } catch (err) {
    console.error(err)
    ui.showMenu('Could not load the arena. ' + err.message)
  } finally {
    document.getElementById('arena-load').hidden=true
  }
}
boot()
