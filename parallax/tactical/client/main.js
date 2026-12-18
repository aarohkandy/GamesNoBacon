import { cameraEntry } from './camera-entry.js'
import { createSoloView, canSwitch } from './solo-view.js'
import { createPrecisionCue } from './precision.js'
import { startExplore, prepareExplore } from './explore/mode.js'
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
const precision = createPrecisionCue(document.getElementById('crosshair'))
const perspective=createSoloView(document.getElementById('crosshair'),document.getElementById('hitmark'))
const practice = createPractice(motion,audio)
const motionBudget = createMotionBudget()
const radar = createRadar(document.getElementById('radar'))
const ui = createUI({
  linkCommand:()=>motion.linkCommand,
  onPlay: play, onBuy: id => connection.send({ type: 'buy', id }),
  onLeave: () => { connection.leave(); end() },
  onResume: resume, onSettings: settings, onSwapControls: swapControls,
  onMapChange: (id,mode) => {
    const url = new URL(location.href)
    url.searchParams.set('arena', id)
    url.searchParams.set('mode', mode)
    location.assign(url)
  }
})
const dismissCameraEntry=cameraEntry(motion)
let expedition, staging
let game, previous, myId, watched, player, renderer, predicted
let soloPaused = false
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
// A cold WebKit draw can block longer than the host's handshake window.
// Keep every launch route unavailable until a real frame has been submitted.
// No requestAnimationFrame dependency: a hidden native host can throttle it.
function warmArena() {
  renderer.prepareMatch()
  // Refresh the deck after the preview, beyond its 25 Hz capture interval.
  renderer.draw(null, null, .05, { x: 0, y: 0 })
  lastFrame = lastRender = performance.now()
  ui.arenaReady(true)
}

function settings(s, changed = '') {
  if (changed === 'volume') {
    audio.setVolume(s.volume)
    if (s.volume > 0) audio.unlock().catch(err => console.warn('Game audio unavailable.', err))
  }
  input.sensitivity(s.sensitivity)
  if (renderer && changed === 'quality' && !game && !connecting) {
    ui.arenaReady(false)
    renderer.settings(s.quality)
    warmArena()
  } else renderer?.settings(s.quality)
}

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
  if (opts.camera) {
    renderer.prepareCamera(opts.practice)
    if(opts.mode==='explore' && !opts.practice)staging=prepareExplore(renderer,opts.together)
    const result=await motion.start()
    if(result==='cancel'){
      staging?.cancel()
      staging=undefined
      connecting=false
      ui.cancelPlay()
      return
    }
    if(opts.practice){
      const deploy=await practice.open(renderer)
      if(!deploy){end();return}
    }
  }
  if(!motion.enabled)input.lock()
  if (opts.mode==='explore') {
    connecting=false
    expedition=startExplore({renderer,input,motion,ui,audio,radar,together:opts.together,onEnd:end,prepared:staging})
    staging=undefined
    game=expedition.game
    player=expedition.player
    return
  }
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
  else if (!input.locked() && !motion.enabled) ui.notify(input.mouseHint())
}

function end(error = '') {
  perspective.reset()
  staging?.cancel()
  staging=undefined
  expedition?.close()
  expedition=undefined
  game = previous = player = predicted = null
  activateMap(mapId)
  connecting = soloPaused = false
  input.release()
  motion.stop()
  quickKit(0,null,null,false,false)
  paintKit(null)
  ui.showMenu(error)
  serverInfo()
}

// Only the solo player owns the room clock. A manual pause can overlap
// camera recovery. Neither reason should dismiss the other.
function syncSoloPause() {
  if(game?.mode!=='solo')return
  const hold=(ui.blocked && !ui.buyOpen) || motion.recovering
  if(hold===soloPaused)return
  soloPaused=hold
  connection.send({type:'pause',value:hold})
}

function pause() {
  if (!game || ui.blocked) return
  ui.pause(motion.enabled)
  input.release()
  pulse()
  syncSoloPause()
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
  syncSoloPause()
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
  if (!game || game.mode==='explore') return
  const sample = input.sample(true)
  if(sample.wave && canSwitch(game,player,!release && sample.focus && document.hasFocus() && (!motion.enabled||motion.controlsReady))){
    ui.notify(perspective.toggle()?'Follow view · Focus for first person':'First person')
  }
  if(sample.wave && (game.phase!=='buy'||!player?.alive||release))delete sample.wave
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
    const advantage=e.effect==='lift'?'Jump from the lit pad':mapId!=='ridge'?'Double reload speed in the field':'Arcade shortcut open. Double reload speed in the field'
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
  if(player.wave>0 && !oldMe?.wave)ui.notify('You waved to your squad.')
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
  if(previous?.phase==='buy' && game.round===1 && canSwitch(game,player,motion.enabled)){
    ui.notify('Wave your '+motion.supportSide+' hand above your eyes for follow view.')
  }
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
  const cap = motion.limitRendering ? (game || practice.active ? 30 : 15) : game ? (motion.enabled ? 60 : 120) : practice.active ? 60 : 30
  if(now-lastRender < 1000/cap-1)return
  const slowView = motionBudget(now-lastFrame,motion.enabled && (!!game || practice.active))
  renderer.conserve(motion.underLoad || slowView)
  const elapsed = (now - lastFrame) / 1000
  const dt = Math.max(.0001, Math.min(.067, elapsed))
  lastFrame = lastRender = now
  const controlling = !!game && !connection.reconnecting && !ui.blocked && !!player?.alive
  const steering = motion.step(dt, controlling || practice.active)
  syncSoloPause()
  const steady = controlling && motion.enabled && motion.steady && !expedition &&
    game.mode === 'solo' && now-received < 150 && motion.controlsReady
  const me = steady ? {...player,x:predicted?.x ?? player.x,y:predicted?.y ?? player.y,
    z:predicted?.z ?? player.z,...input.angles} : null
  const look = input.step(dt,precision(game,me,steady ? motion.hands : null,steering,dt))
  frames++
  if(now-reportAt>1000){fps=Math.round(frames*1000/(now-reportAt));reportAt=now;frames=0}
  if(practice.active){
    practice.frame(dt,steering)
    return
  }
  if (!game) {
    if(staging)staging.draw(dt,motion.hands)
    else renderer.draw(null, null, dt, look)
    audio.update({ phase: 'menu' }, dt)
    return
  }
  if(expedition){expedition.frame(dt,look,controlling);return}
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
  const local=perspective.state(state,view,myId)
  const flypast=renderer.draw(local, view, dt, look, motion.enabled ? motion.hands : null, sample.interact, controlling)
  perspective.afterDraw(renderer,local,view)
  if (now - lastHUD > 32) {
    radar(state, view)
    lastHUD = now
  }
  const device = state.device && { ...state.device, ...spatial(view, state.device) }
  const paused = soloPaused
  audio.update({
    phase: paused ? 'menu' : state.phase, speed: Math.hypot(view.vx, view.vz), walk: view.walk || view.crouch,
    listener:view, alive: view.alive, grounded: view.grounded, device, flypast, time: state.time, remaining: state.remaining
  }, dt)
  if (state.phase === 'live' && !paused) footsteps(state, view, dt)
}

let frames=0, fps=0, reportAt=performance.now()
function publishDiagnostics(){
  if(!['localhost','127.0.0.1'].includes(location.hostname)||new URLSearchParams(location.search).get('qa')!=='1')return
  const probe=Object.freeze({
    snapshot:()=>motion.snapshot(),
    game:()=>({
      ...renderer?.stats(),fps,cameraUnderLoad:motion.underLoad,renderedAt:lastRender,reload:player?.reload,arena:mapId,practiceTags:practice.hits,screen:practice.active?'practice':game?(ui.buyOpen?'buy':ui.blocked?'pause':'play'):'title',
      exploration:expedition?.snapshot(),reconnecting:connection.reconnecting,phase:game?.phase, score:game?.score, roster:game?.players.length,round:game?.round,mode:game?.mode,
      shoulder:perspective.enabled,level:game?.level, x:player?.x, y:player?.y, z:player?.z, yaw:player?.yaw, pitch:player?.pitch,
      wave:player?.wave,otherWaves:game?.players.filter(p=>p.id!==myId&&p.wave>0).length,
      alive:player?.alive,energy:player?.ammo, credits:player?.money,team:player?.team,
      item:player?.gun,armor:player?.armor, remaining:game?.remaining,link:game?.device?.site,power:game?.power,action:player?.action,
    })
  })
  Object.defineProperty(window,'__PARALLAX_TEST__',{value:probe})
  Object.defineProperty(window,'render_game_to_text',{value:()=>JSON.stringify({
    axes:'metres, +x right, +y up, -z forward at yaw 0, angles in radians',...probe.game()
  })})
}
async function boot() {
  settings(ui.settings)
  serverInfo()
  setInterval(serverInfo, 3500)
  try {
    // Let the HTML shell and the arena status reach the screen before generating the mesh batches.
    await new Promise(resolve=>setTimeout(resolve,20))
    const arena = createRenderer(canvas, ui.settings.quality, ui.notify)
    // Settings can change during asset decode. Publish the renderer only
    // after that wait, so a quality change cannot open the launch routes.
    if (arena.flightReady) await arena.flightReady
    renderer = arena
    renderer.settings(ui.settings.quality)
    warmArena()
    publishDiagnostics()
    requestAnimationFrame(frame)
  } catch (err) {
    console.error(err)
    dismissCameraEntry()
    ui.showMenu('Could not load the arena. ' + err.message)
  } finally {
    document.getElementById('arena-load').hidden=true
  }
}
boot()
