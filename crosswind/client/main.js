import { mapId, activateMap } from '../shared/arena.js'
import { GEAR } from '../shared/gear.js'
import { eyeHeight } from '../shared/physics.js'
import { predictMotion } from './prediction.js'
import { createUI } from './ui.js'
import { surfaceAt } from './footing.js'
import { createAudio } from './audio.js'
import { createInput } from './input.js'
import { createInfoReader } from './lobby-info.js'
import { createConnection } from './network.js'
import { createRadar } from './radar.js'
import { createRenderer, interpolate } from './render.js'
import { syncManifest } from './evacuation.js'
import { materialsReady, setScanQuality } from './materials.js'

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('game'))
const crosshair = document.getElementById('crosshair')
let lastGap
let audio = createAudio(mapId)
const radar = createRadar(document.getElementById('radar'))
const ui = createUI({
  onPlay: play, onBuy: id => connection.send({ type: 'buy', id }),
  onLeave: () => { connection.leave(); end() },
  onResume: resume, onSettings: settings, onSetup: setup,
  onMapChange: (_id, href) => location.assign(href)
})
let game, previous, myId, watched, player, renderer, predicted
let received = 0, lastSent = 0, lastFrame = performance.now(), lastRender = 0
let lastHUD = 0, connecting = false
const strides = new Map()
const input = createInput(canvas, ui, {
  pause, resume, spectate, pulse, hasMatch: () => !!game,
  call: site => {
    if (!player?.alive || game.device || !['buy','live'].includes(game.phase)) return
    if (game.call?.site === site) return
    if (game.call && !game.awaitPartner && game.time - game.call.at < 2) {
      ui.notify('Give your team a moment to respond.')
      return
    }
    connection.send({ type: 'call', round: game.round, site })
  },
  kit: () => {
    if (player?.alive && game?.phase === 'buy') connection.send({ type: 'buy', id: 'kit' })
  },
  fastForward: value => {
    if (game?.mode === 'solo' && game.phase === 'live' && !player?.alive) {
      connection.send({ type: 'fastForward', value })
    }
  },
  begin: () => {
    if (game?.awaitPartner || (game?.mode === 'solo' && game.phase === 'buy')) {
      connection.send({ type: 'begin', round: game.round })
    } else if (game?.phase === 'finished') connection.send({ type: 'rematch' })
  },
  changeMatch: () => { if (game?.phase === 'finished') setup() }
})
const connection = createConnection({
  onLobby({ team, level, host }) {
    end()
    ui.setup(team, level, host ? 'Choose your next arena, side and bot level.' : 'Host opened setup. Choose a side and join when the new match appears.', host)
  },
  onWelcome: welcome, onState: snapshot, onEnd: end, onStatus: text => ui.notify(text),
  onPurchase({ id, ok }) {
    ui.purchaseResult(id, ok)
    if (ok) {
      audio.play('buy')
      ui.notify(id === 'kit' ? 'Loadout equipped' : (GEAR[id]?.name || 'Armor') + ' equipped')
    } else ui.notify('Purchase unavailable. Check your credits and the round timer.')
  }
})

document.addEventListener('visibilitychange', () => {
  audio.setVolume(document.hidden ? 0 : ui.settings.volume)
})

function settings(s) {
  // Only the open settings slider can raise volume on this page.
  const volume = document.hidden ? 0 : s.volume
  audio.setVolume(volume)
  if (volume > 0) audio.unlock().catch(err => console.warn('Game audio unavailable.', err))
  input.sensitivity(s.sensitivity)
  if (mapId==='cape') setScanQuality(s.quality)
  renderer?.settings(s.quality)
}

const readInfo = createInfoReader(info => ui.setServer(info), err => {
  console.warn('Local server info unavailable.', err)
  if (!game) ui.notify('Game server offline. Start it again and refresh this page.')
})
function serverInfo() {
  // Hosts can join Wi-Fi while already in the waiting room or invite menu.
  const inviteOpen = game?.mode === 'lan' && (game.awaitPartner || ui.blocked)
  if ((game && !inviteOpen) || connecting) return
  return readInfo()
}

function play(opts) {
  if (!renderer) throw new Error('WebGL 2 is unavailable. Enable hardware acceleration and reload.')
  connecting = true
  settings(opts)
  input.lock()
  connection.join(opts)
}

function welcome(state, id, resumed) {
  connecting = false
  previous = game = predicted = null
  myId = watched = id
  ui.enterGame()
  snapshot(state)
  audio.play('click')
  if (resumed) ui.notify('Reconnected to your match.')
  else input.mouseHint()
}

function end(error = '') {
  syncManifest(null,game)
  audio.dispose().catch(err => console.warn('Could not close match audio.', err))
  audio = createAudio(mapId)
  game = previous = player = predicted = null
  connecting = false
  input.release()
  ui.showMenu(error)
  readInfo(true)
}

function setup() {
  if (game?.host) connection.send({ type: 'matchSetup' })
  else if (game) {
    connection.leave()
    end()
  }
}

function pause() {
  if (!game || ui.blocked) return
  ui.pause()
  input.release()
  pulse()
  connection.send({ type: 'pause', value: true })
}

function resume() {
  if (!game) return
  ui.resume()
  input.clear()
  input.lock()
  connection.send({ type: 'pause', value: false })
  pulse()
}

function spectate() {
  if (!player || player.alive) return false
  const team = game.players.filter(p => p.team === player.team && p.alive)
  if (team.length) {
    watched = team[(team.findIndex(p => p.id === watched) + 1) % team.length].id
    if (game.mode === 'lan') connection.send({ type: 'spectate', id: watched })
  }
  return true
}

function listener(state) {
  // Use the camera's current yaw even between look updates from the server.
  if (player.alive) return { ...player, yaw: input.sample().yaw }
  return state.players.find(p => p.id === watched && p.alive && p.team === player.team) || player
}

function pulse() {
  if (!game) return
  connection.send({ ...input.sample(true), round: game.round })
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
  if (e.type === 'shot' || e.type === 'distantShot' || e.type === 'distantStep') {
    const distant = e.type !== 'shot'
    const sound = distant
      ? { distance: e.distance, pan: Math.sin(view.yaw - e.bearing) }
      : local ? { distance: 0, pan: 0 } : spatial(view, e)
    if (e.type === 'distantStep') return audio.play('step', sound)
    if (!distant) renderer.shot(e, local)
    audio.play('fire', { gun: e.gun, ...sound })
    if (e.hit === myId) {
      ui.damage()
      audio.play(e.kill ? 'eliminated' : 'hurt')
    } else if (e.id === myId && e.hit) {
      ui.hit(e.kill)
      audio.play(e.kill ? 'kill' : 'hit', { head: e.head })
    } else if (!local && !distant && passesNear(view, e)) audio.play('pass', { pan: sound.pan })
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
  activateMap(game.map, game.tram?.shift)
  received = performance.now()
  player = game.players.find(p => p.id === myId) || game.waitingPlayer
  if (!player) {
    connection.leave()
    end('Your roster slot expired. Join the match again.')
    return
  }
  const reset = !previous || game.round !== previous.round || (!oldMe?.alive && player.alive)
  syncManifest(game,previous)
  if (reset) {
    input.clear()
    input.orient(player)
    watched = myId
    strides.clear()
    predicted = null
  }
  if (player.alive && oldMe && !oldMe.grounded && player.grounded && !reset) audio.play('land', { surface: surfaceAt(mapId,player.x,player.z) })
  if (!player.alive && !game.players.some(p => p.id === watched && p.team === player.team && p.alive)) spectate()
  const view = listener(game)
  for (const e of game.events) cue(e, view)
  if (game.call) {
    if (game.call.site !== previous?.call?.site || game.call.at !== previous?.call?.at) audio.play('siteCall', { site: game.call.site })
    else if (game.call.ack && !previous?.call?.ack) audio.play('siteAck', { site: game.call.site })
  }
  ui.update(game, player, view)
}

function predict(me, control, dt, age) {
  predicted = predictMotion(predicted, me, control, dt, age, game.phase === 'live' && !ui.blocked, game.tram?.shift)
  return {
    ...me, x: predicted.x, y: predicted.y, z: predicted.z,
    yaw: control.yaw, pitch: control.pitch, aim: control.aim && !ui.blocked
  }
}

function footsteps(state, view, dt) {
  for (const p of state.players) {
    if (!p.alive || p.hidden || p.id === view.id || !p.grounded || p.crouch || p.walk) {
      strides.delete(p.id)
      continue
    }
    const travel = (strides.get(p.id) || 0) + Math.hypot(p.vx, p.vz) * dt
    strides.set(p.id, travel % 1.88)
    if (travel < 1.88) continue
    const sound = spatial(view, p)
    if (sound.distance < 23) audio.play('step', { ...sound, surface:surfaceAt(mapId,p.x,p.z) })
  }
}

function frame(now) {
  requestAnimationFrame(frame)
  // Don't run the full HDR pass at display rate behind a modal or launcher.
  // Network delivery and DOM updates are independent of this render cadence.
  const minFrame = !game || ui.buyOpen ? 1000 / 30 : ui.blocked ? 1000 / 15 : 0
  if (document.hidden || now - lastRender < minFrame - 1) return
  const dt = Math.max(.0001, Math.min(.067, (now - lastFrame) / 1000))
  lastFrame = lastRender = now
  const look = input.step(dt)
  if (!game) {
    renderer.draw(null, null, dt, look)
    audio.update({ ...renderer.weather, phase: 'menu' }, dt)
    return
  }
  const age = Math.max(0, (now - received) / 1000)
  const state = interpolate(previous, game, Math.min(1, age * 30), myId)
  const sample = input.sample()
  if (now - lastSent >= 15 && (!ui.blocked || ui.buyOpen)) pulse()
  const view = player.alive ? predict(player, sample, dt, age) : listener(state)
  renderer.draw(state, view, dt, look)
  const { sensitivity, gap } = renderer.aimInfo
  input.focusScale(sensitivity)
  if (gap !== lastGap) {
    lastGap = gap
    crosshair.style.setProperty('--gap', gap + 'px')
  }
  if (now - lastHUD > 32) {
    radar(state, view)
    lastHUD = now
  }
  const device = state.device && { ...state.device, ...spatial(view, state.device) }
  const tramSound = state.tram && spatial(view, { x: .1 + state.tram.shift, z: .5 })
  const paused = ui.blocked && !ui.buyOpen && state.mode === 'solo'
  audio.update({
    ...renderer.weather, surface:surfaceAt(mapId,view.x,view.z), tram: state.tram, tramPan: tramSound?.pan, tramDist: tramSound?.distance, phase: paused ? 'menu' : state.phase, speed: Math.hypot(view.vx, view.vz), walk: view.walk || view.crouch,
    alive: view.alive, grounded: view.grounded, device, time: state.time, remaining: state.remaining
  }, dt)
  if (state.phase === 'live' && !paused) footsteps(state, view, dt)
}

async function boot() {
  settings(ui.settings)
  serverInfo()
  setInterval(serverInfo, 3500)
  try {
    ui.loading(true)
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    renderer = await createRenderer(canvas, ui.settings.quality)
    if (mapId==='cape') await materialsReady()
    renderer.draw(null, null, 0, {x: 0, y: 0})
    ui.loading(false)
    requestAnimationFrame(frame)
  } catch (err) {
    console.error(err)
    ui.showMenu('Could not load the arena. ' + err.message)
  }
}
boot()
