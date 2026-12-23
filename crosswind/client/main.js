import { mapId, activateMap } from '../shared/arena.js'
import { GEAR } from '../shared/gear.js'
import { eyeHeight, visible } from '../shared/physics.js'
import { radioLine } from '../shared/bots.js'
import { predictMotion } from './prediction.js'
import { createUI, sideName, objectiveMarks, DOWNED } from './ui.js'
import { gearName } from './ui-gear.js'
import { surfaceAt } from './footing.js'
import { createAudio } from './audio.js'
import { createInput } from './input.js'
import { createInfoReader } from './lobby-info.js'
import { createConnection } from './network.js'
import { createRadar } from './radar.js'
import { createRenderer, interpolate } from './render.js'
import { createHitFX, bearingTo, killNotes, lastStanding, inChange } from './hitfx.js'
import { createCampaign } from './campaign-ui.js'

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('game'))
const crosshair = document.getElementById('crosshair')
let lastGap
let audio = createAudio(mapId)
const radar = createRadar(document.getElementById('radar'))
const hitfx = createHitFX()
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
    } else if (game?.phase === 'finished' && !campaign.active) connection.send({ type: 'rematch' })
  },
  changeMatch: () => { if (game?.phase === 'finished' && !campaign.active) setup() }
})
const campaign = createCampaign({
  start: opts => play({ ...ui.settings, ...opts, mode: 'solo' }),
  leave: () => { connection.leave(); end() }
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
      ui.notify(id === 'kit' ? 'Kit taken' : gearName(id, GEAR[id]?.name) + ' taken')
    } else ui.notify('Not sold. Check your money and the round timer.')
  }
})

// Browsers allow sound only after a gesture: the first one starts the menu song.
for (const type of ['pointerdown', 'keydown']) {
  document.addEventListener(type, () => { audio.unlock().catch(err => console.warn('Game audio unavailable.', err)) }, true)
}

document.addEventListener('visibilitychange', () => {
  audio.setVolume(document.hidden ? 0 : ui.settings.volume)
})

function settings(s) {
  audio.setVolume(document.hidden ? 0 : s.volume)
  input.sensitivity(s.sensitivity)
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
  audio.unlock().catch(err => console.warn('Game audio unavailable.', err))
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
  else if (!input.locked()) ui.notify('Click the arena to capture your mouse.')
}

function end(error = '') {
  audio.dispose().catch(err => console.warn('Could not close match audio.', err))
  audio = createAudio(mapId)
  audio.setVolume(ui.settings.volume)
  hitfx.clear()
  game = previous = player = predicted = death = null
  connecting = false
  campaign.stop()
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
  audio.unlock().catch(err => console.warn('Could not resume audio.', err))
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

// The death beat: you stay where you fell and turn to the man who did it.
let death = null
function deathView(t) {
  const { body, by, away } = death
  const yaw = by?.x != null ? bearingTo(body, by) : by?.bearing ?? body.yaw
  // The knees go, then the head drops: slow off the mark, hard into the road, down in 600 ms.
  const k = Math.min(1, t / 600)
  const drop = k * k * (1.6 - .6 * k)
  const turn = Math.atan2(Math.sin(yaw - body.yaw), Math.cos(yaw - body.yaw)) * Math.min(1, t / 500) * .6
  // Shoved sideways he rolls with it; shot from dead ahead or behind he still goes to one side.
  const side = away && Math.abs(away) > .3 ? Math.sign(away) : 1
  return {
    ...body, y: body.y - (eyeHeight(body) - .28) * drop, yaw: body.yaw + turn,
    pitch: body.pitch * (1 - drop) + .12 * drop, roll: side * .95 * drop, fall: k,
    vx: 0, vz: 0, aim: false, bloom: 0, burst: 0
  }
}

function listener(state) {
  const since = death ? performance.now() - death.at : Infinity
  if (!player.alive && since < DOWNED) return deathView(since)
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
    if (e.type === 'distantStep') {
      // Only a rough bearing is known: place it there, behind a wall.
      const at = [view.x - Math.sin(e.bearing) * e.distance, view.y, view.z - Math.cos(e.bearing) * e.distance]
      return audio.play('step', { ...sound, at, wall: 1 })
    }
    if (!distant) renderer.shot(e, local)
    audio.play('fire', { gun: e.gun, ...sound })
    if (e.hit === myId) {
      hitfx.hurt(distant ? e.bearing : bearingTo(view, e), view.yaw)
      audio.play(e.kill ? 'eliminated' : 'hurt', { head: e.head })
    } else if (e.id === myId && e.hit) {
      landed(e)
    } else if (!distant) {
      // Another man's hit is heard where he stands.
      if (e.hit) audio.play('struck', { head: e.head, ...spatial(view, { x: e.tx, z: e.tz }) })
      else if (!local && passesNear(view, e)) audio.play('pass', { pan: sound.pan })
    }
  } else if (e.type === 'crush') {
    if (e.hit === myId) audio.play('eliminated')
    else if (e.id === myId && e.hit) landed({ ...e, kill: true })
  } else if (e.type === 'hit') {
    if (e.id === myId) renderer.hurt(Math.atan2(e.dx, e.dz) - view.yaw, e.strength)
    else renderer.shove(e.id, e.dx, e.dz, e.strength)
  } else if (e.type === 'planting' || e.type === 'cutting') {
    if (e.id !== myId) audio.play(e.type, spatial(view, e))
    else audio.play(e.type)
  } else if (e.type === 'say') {
    const who = game.players.find(p => p.id === e.id)
    if (who && e.id !== myId) ui.radio(who.name, e.text)
  } else if (e.type === 'refused') ui.notify('The city has had enough from you tonight')
  else if (e.type === 'result') audio.play(e.winner === player.team ? 'win' : 'loss', { match: game.phase === 'finished' })
  else if (e.type === 'swap' || e.type === 'reload') {
    if (local) audio.play(e.type, { gun: e.gun })
  } else if (e.type === 'link' || e.type === 'unlink' || e.type === 'start') audio.play(e.type)
  else if (e.type === 'change' || e.type === 'tram') {
    const call = radioLine(game, e, player.team)
    if (call) ui.notify(call)
  } else if (e.type === 'join' || e.type === 'leave') ui.notify(e.name + (e.type === 'join' ? ' joined the match.' : ' left the match.'))
}

// My shot (or falling load) found someone.
function landed(e) {
  hitfx.hit(e.head, e.kill)
  audio.play(e.kill ? 'kill' : 'hit', { head: e.head })
  if (!e.kill) return
  const name = game.players.find(p => p.id === e.hit)?.name ?? 'Unknown'
  hitfx.kill(name, killNotes(game, e))
  audio.play('ticket')
}

function snapshot(state) {
  const oldMe = player
  previous = game
  game = state
  // The city remembers: collision follows the server's change mask.
  const mask = game.city?.mask & ~game.city?.pending
  activateMap(game.map, game.tram?.shift, mask)
  if (previous && mask !== (previous.city?.mask & ~previous.city?.pending)) predicted = null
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
    predicted = null
    hitfx.clear()
    audio.duck(false)
    death = null
  }
  if (oldMe?.alive && !player.alive) {
    const { yaw, pitch } = input.sample()
    const blow = game.events.find(e => e.type === 'death' && e.id === myId)
    death = {
      at: received, body: { ...player, yaw, pitch }, by: game.events.find(e => e.hit === myId && e.kill && e.type !== 'crush'),
      // Positive: the blow carried him to his right.
      away: blow ? Math.cos(yaw) * blow.dx - Math.sin(yaw) * blow.dz : 0
    }
    // The ticket comes once he is down.
    const fallen = death, entry = game.feed.findLast(f => f.victim === player.name)
    setTimeout(() => { if (death === fallen) ui.downed(entry, fallen.by, fallen.body) }, 600)
  }
  if (player.alive && oldMe && !oldMe.grounded && player.grounded && !reset) audio.play('land', { surface: inChange(game, player, 'flood') ? 'puddle' : surfaceAt(mapId,player.x,player.z) })
  if (!player.alive && !game.players.some(p => p.id === watched && p.team === player.team && p.alive)) spectate()
  const view = listener(game)
  for (const e of game.events) cue(e, view)
  for (const team of lastStanding(previous, game)) {
    hitfx.last(team, sideName(team, player.team))
    audio.duck(true)
    audio.play('lastBell')
  }
  if (game.call) {
    if (game.call.site !== previous?.call?.site || game.call.at !== previous?.call?.at) audio.play('siteCall', { site: game.call.site })
    else if (game.call.ack && !previous?.call?.ack) audio.play('siteAck', { site: game.call.site })
  }
  ui.update(game, player, view)
  campaign.update(game, player)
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
    // Walking is quiet, except through standing water or over ice.
    const wet = inChange(state, p, 'flood'), loud = wet || inChange(state, p, 'ice')
    if (!p.alive || p.hidden || p.id === view.id || !p.grounded || p.crouch || (p.walk && !loud)) {
      strides.delete(p.id)
      continue
    }
    const travel = (strides.get(p.id) || 0) + Math.hypot(p.vx, p.vz) * dt
    strides.set(p.id, travel % 1.88)
    if (travel < 1.88) continue
    const sound = spatial(view, p)
    if (sound.distance < (wet ? 46 : 23)) {
      const wall = visible(view.x, view.z, p.x, p.z, view.y + eyeHeight(view), p.y + eyeHeight(p)) ? 0 : 1
      audio.play('step', { ...sound, at: [p.x, p.y + .1, p.z], wall, surface: wet ? 'puddle' : surfaceAt(mapId,p.x,p.z) })
    }
  }
}

let marked, pins = []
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
  hitfx.update(view.yaw)
  if (marked !== game) {
    marked = game
    pins = objectiveMarks(game)
  }
  ui.marks(ui.blocked || view.fall != null ? [] : pins, renderer.project)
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
  const allies = state.players.filter(p => p.team === view.team)
  audio.update({
    ...renderer.weather, surface: inChange(state, view, 'flood') ? 'puddle' : surfaceAt(mapId,view.x,view.z), tram: state.tram, tramPan: tramSound?.pan, tramDist: tramSound?.distance, phase: paused ? 'menu' : state.phase, speed: Math.hypot(view.vx, view.vz), walk: view.walk || view.crouch,
    ear: view, last: allies.length > 1 && allies.filter(p => p.alive).length === 1,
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
    renderer = await createRenderer(canvas, ui.settings.quality, ui.loadProgress)
    renderer.draw(null, null, 0, {x: 0, y: 0})
    ui.loading(false)
    requestAnimationFrame(frame)
    campaign.resume()
  } catch (err) {
    console.error(err)
    ui.showMenu('Could not load the arena. ' + err.message)
  }
}
boot()
