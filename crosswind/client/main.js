import { mapId, activateMap } from '../shared/arena.js'
import { GEAR } from '../shared/gear.js'
import { eyeHeight, visible, clearPath } from '../shared/physics.js'
import { radioLine } from '../shared/bots.js'
import { CHANGES } from '../shared/changes.js'
import { predictMotion } from './prediction.js'
import { canTake } from '../shared/game.js'
import { bestMate, watchEye } from './watch.js'
import { canShop, createUI, sideName, objectiveMarks, locationName, DOWNED } from './ui.js'
import { gearName } from './ui-gear.js'
import { surfaceAt } from './footing.js'
import { createAudio } from './audio.js'
import { boyHands, CABLE } from './boy-sound.js'
import { createInput } from './input.js'
import { createInfoReader } from './lobby-info.js'
import { createConnection } from './network.js'
import { createRadar } from './radar.js'
import { createRenderer, interpolate } from './render.js'
import { heard } from './effects.js'
import { createHitFX, bearingTo, killNotes, lastStanding, inChange, fallPose, FALL } from './hitfx.js'
import { createCampaign } from './campaign-ui.js'
import { story as shots } from './story.js'
import { remark } from './remembers.js'
import { createAirtime } from './airtime.js'
import { night } from './nights.js'
import { getReady, lookRound } from './prepare.js'
import { retryLoad, loaded } from './retry-load.js'

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('game'))
const crosshair = document.getElementById('crosshair')
let lastGap
const audio = createAudio(mapId)
// Spent brass rings where it is seen to land (shot-debris.js).
heard.shell = s => audio.play('shellLand', { at: [s.x, s.y, s.z], surface: s.surface, speed: s.speed, again: s.hit > 0 })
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
let trigger = false
let lastHUD = 0, connecting = false
const strides = new Map()
// Who has hit the player, and until when their edge stays at full strength (avatars.js).
const struck = new Map()
const input = createInput(canvas, ui, {
  pause, resume, spectate, pulse, hasMatch: () => !!game,
  takeOver: () => {
    if (!player || player.alive || game.phase !== 'live' || dyingStill()) return false
    const mate = game.players.find(p => p.id === watched)
    if (!canTake(player, mate)) return false
    connection.send({ type: 'takeover', id: mate.id, round: game.round })
    return true
  },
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
    if (player?.alive && game && canShop(game)) connection.send({ type: 'buy', id: ui.quickId })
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

shots.connect({ hold: value => connection.send({ type: 'pause', value }), cue: (name, data) => audio.play(name, data) })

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
  // A control shows only once something obeys it.
  if (renderer) {
    renderer.fov(s.fov)
    document.documentElement.dataset.fov = '1'
  }
  if (audio.setMusic) {
    audio.setMusic(s.music)
    document.documentElement.dataset.music = '1'
  }
  if (audio.setVoice) {
    audio.setVoice(s.voice)
    document.documentElement.dataset.voice = '1'
  }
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
  if (!renderer) throw new Error('The street did not load, so no match can start. Press Try again.')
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
  // One AudioContext for the life of the page: a new one decodes every sound again.
  audio.duck(false)
  audio.muffle?.(0)
  hitfx.clear()
  bodies.length = 0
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

function watch(id) {
  if (id == null || id === watched) return
  watched = id
  if (game.mode === 'lan') connection.send({ type: 'spectate', id })
}
// A click: the next team-mate.
function spectate() {
  if (!player || player.alive) return false
  const team = game.players.filter(p => p.team === player.team && p.alive)
  if (team.length) watch(team[(team.findIndex(p => p.id === watched) + 1) % team.length].id)
  return true
}

// The death beat: you go down where you stood, turned to the man who did it.
let death = null
const dyingStill = () => !!death && performance.now() - death.at < FALL + DOWNED
// Where the dying man's eyes come to rest, and which way they look from there.
function startDeath(at, body, by, away) {
  const yaw = by?.x != null ? bearingTo(body, by) : by?.bearing ?? body.yaw
  const chest = by?.x != null ? (by.y ?? 1.45) - .25 : null
  // Low on the road if he can still be seen from there, else propped high enough to see him.
  const low = chest == null ? .34 : [.34, .68, 1.05, 1.38].find(h => visible(body.x, body.z, by.x, by.z, body.y + h, chest)) ?? .68
  const rest = chest == null ? -.08 :
    Math.max(-.14, Math.min(.2, Math.atan2(chest - body.y - low, Math.hypot(by.x - body.x, by.z - body.z)))) - .05
  return {
    at, body, by, low, rest, turn: Math.atan2(Math.sin(yaw - body.yaw), Math.cos(yaw - body.yaw)),
    // Carried to his right, the head goes over to the right.
    side: away > .3 ? -1 : 1
  }
}
function deathView(t, state) {
  // He is followed while he is on his feet: a man walks a long way in two seconds.
  const man = state.players.find(p => p.id === death.by?.id)
  if (man?.alive && man.x != null) death.turn = Math.atan2(Math.sin(bearingTo(death.body, man) - death.body.yaw), Math.cos(bearingTo(death.body, man) - death.body.yaw))
  const { body, low, side, turn, rest } = death
  const height = eyeHeight(body)
  const pose = fallPose(t, { height, low, side, turn, rest, pitch: body.pitch })
  return {
    ...body, y: body.y - height + pose.eye, yaw: body.yaw + pose.yaw, pitch: pose.pitch, roll: pose.roll,
    zoom: pose.zoom, fall: Math.min(1, t / 360), fallen: t, vx: 0, vz: 0, aim: false, bloom: 0, burst: 0
  }
}
// The sounds of going down, each once, on the frame it happens.
function dying(now) {
  const own = death && !player.alive && now - death.at < FALL + DOWNED
  const t = own ? now - death.at : 0
  // Sight and hearing close over the first second and a half.
  const gone = own ? Math.min(1, t / 1600) : 0
  hitfx.dying(gone)
  audio.muffle?.(gone)
  if (own) {
    const surface = inChange(game, death.body, 'flood') ? 'puddle' : surfaceAt(mapId, death.body.x, death.body.z)
    if (t >= 480 && !death.fell) death.fell = true, audio.play('fall', { surface })
    if (t >= 640 && !death.dropped) death.dropped = true, audio.play('gunDrop', { gun: death.body.gun, surface })
  }
  while (bodies[0]?.at <= now) audio.play('bodyFall', bodies.shift().sound)
}
// Other men still on their way to the ground, and when each gets there.
const bodies = []
function fell(id, view) {
  const p = game.players.find(q => q.id === id)
  if (!p || p.hidden || p.x == null) return
  const where = spatial(view, p)
  if (where.distance > 30) return
  bodies.push({ at: performance.now() + 650, sound: {
    ...where, at: [p.x, p.y, p.z], wall: visible(view.x, view.z, p.x, p.z) ? 0 : 1,
    surface: inChange(game, p, 'flood') ? 'puddle' : surfaceAt(mapId, p.x, p.z)
  } })
}

function listener(state) {
  const since = death ? performance.now() - death.at : Infinity
  if (!player.alive && since < FALL + DOWNED) return deathView(since, state)
  // Use the camera's current yaw even between look updates from the server.
  if (player.alive) return { ...player, yaw: input.sample().yaw }
  // As the death card goes, whoever can see the most of the fight.
  if (death && !death.chosen && !dyingStill()) {
    death.chosen = true
    watch(bestMate(player, state.players)?.id)
  }
  const mate = state.players.find(p => p.id === watched && p.alive && p.team === player.team)
  if (mate) return watchEye(mate, performance.now())
  // Nobody left to stand behind: the round is decided at the wire, so look at that.
  const device = state.device ?? (state.phase === 'end' ? post?.device : null)
  return device && !state.players.some(p => p.team === player.team && p.alive) ? wireWatch(device) : player
}

// Where the eye stands to watch a wire: raised, a few paces off, on the side he fell if it can be.
let post = null
function wireWatch(device) {
  if (post?.device.x !== device.x || post.device.z !== device.z) {
    const y = device.y ?? 0, from = Math.atan2(player.x - device.x, player.z - device.z)
    const spot = [5, 3.5, 2.2].flatMap(far => [0, .8, -.8, 1.6, -1.6, 2.4, -2.4, Math.PI].map(turn =>
      ({ x: device.x + Math.sin(from + turn) * far, z: device.z + Math.cos(from + turn) * far })))
      .find(s => clearPath(s.x, s.z, s.x, s.z, .3) && visible(s.x, s.z, device.x, device.z, y + 2.3, y + .6))
      ?? { x: device.x, z: device.z + 2.2 }
    post = { device, eye: {
      id: -1, alive: false, crouch: false, grounded: true, x: spot.x, y: y + .75, z: spot.z,
      yaw: Math.atan2(spot.x - device.x, spot.z - device.z),
      pitch: -Math.atan2(1.7, Math.hypot(spot.x - device.x, spot.z - device.z)),
      vx: 0, vz: 0, aim: false, bloom: 0, burst: 0
    } }
  }
  return { ...player, ...post.eye }
}

function pulse() {
  if (!game) return
  connection.send({ ...input.sample(true), round: game.round, life: player?.life ?? 0 })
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

// The round as it will be told afterwards: who raised the wire, who cut it, how I went.
let story = { round: 0 }
// What has been said, and by whom: one ledger for every spoken or written call (airtime.js).
const airtime = createAirtime()
const tonight = () => campaign.active ? night.key : game.seed
function remember(e) {
  if (story.round !== game.round) story = { round: game.round }
  const who = id => id === myId ? 'You' : game.players.find(p => p.id === id)?.name
  if (e.type === 'link') story.set = `${who(e.id) ?? 'The strikers'} set the wire at Site ${e.site}`
  else if (e.type === 'unlink') story.end = `${who(e.id) ?? 'The Company'} cut it at Site ${e.site}`
  else if (e.type === 'death') {
    const victim = game.players.find(p => p.id === e.id), killer = who(e.by)
    if (e.id === myId) story.me = `${killer ? killer + ' shot you' : 'You were shot'} at ${locationName(player)}`
    else if (victim?.x != null) story.last = `${victim.name} fell${killer ? ' to ' + (killer === 'You' ? 'you' : killer) : ''} at ${locationName(victim)}`
  } else if (e.type === 'result' && e.reason === 'Uplink complete' && story.set) story.end = 'The wire got through'
  ui.recap([story.set, story.me ?? (story.set ? null : story.last), story.end].filter(Boolean))
}

// Where the city is heard to change: at the thing that moves, which is not always its switch.
const MOVES = { shutter: { x: 20.7, y: 1.5, z: 0 }, drift: { x: -31.65, y: 1, z: -8.3 } }
function changeAt(id) {
  if (MOVES[id]) return MOVES[id]
  const change = CHANGES[mapId]?.find(c => c.id === id)
  if (!change) return null
  const { zone, trigger } = change
  // What falls or floods is heard where it lands.
  if (id === 'crane' || id === 'sluice') return { x: (zone.minX + zone.maxX) / 2, y: 0, z: (zone.minZ + zone.maxZ) / 2 }
  const spot = trigger.shoot ?? trigger.hold
  return { x: spot.x, y: spot.y ?? 1, z: spot.z }
}
function cue(e, view) {
  const local = e.id === view.id
  if (e.type === 'hit' && e.id === myId && e.by != null) struck.set(e.by, performance.now() + 1500)
  if (['link', 'unlink', 'death', 'result'].includes(e.type)) remember(e)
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
    // Walls muffle a report; a round that hit nobody is heard striking where it went.
    const where = distant ? { wall: 1 } : {
      at: local ? undefined : [e.x, e.y, e.z], to: e.tx == null ? undefined : [e.tx, e.ty, e.tz], hit: !!e.hit,
      wall: local || visible(view.x, view.z, e.x, e.z) ? 0 : 1, shells: true
    }
    audio.play('fire', { gun: e.gun, ...sound, ...where })
    if (e.hit === myId) {
      const blow = game.events.find(h => h.type === 'hit' && h.id === myId && h.by === e.id)
      hitfx.hurt(distant ? e.bearing : bearingTo(view, e), view.yaw, blow?.strength)
      const taken = { head: e.head, pan: sound.pan, strength: blow?.strength }
      audio.play(e.kill ? 'eliminated' : 'hurt', taken)
    } else if (e.id === myId && e.hit) {
      landed(e, view)
    } else if (!distant) {
      // Another man's hit is heard where he stands.
      const other = e.hit && { head: e.head, kill: e.kill, ...spatial(view, { x: e.tx, z: e.tz }) }
      if (other) audio.play('struck', other)
      else if (!local && passesNear(view, e)) audio.play('pass', { pan: sound.pan })
    }
  } else if (e.type === 'crush') {
    if (e.hit === myId) audio.play('eliminated')
    else if (e.id === myId && e.hit) landed({ ...e, kill: true }, view)
  } else if (e.type === 'hit') {
    if (e.id === myId) renderer.hurt(Math.atan2(e.dx, e.dz) - view.yaw, e.strength)
    else renderer.shove(e.id, e.dx, e.dz)
    // A marksman's round under a flare has no shot of its own to be heard.
    if (e.flare && e.id === myId) audio.play('hurt', { strength: e.strength })
  } else if (e.type === 'takeover') {
    if (local) audio.play('swap', { gun: view.gun }), ui.notify('You are ' + e.name + ' now')
  } else if (e.type === 'flare') {
    if (e.phase !== 'dark') audio.play(e.phase === 'warn' ? 'lastBell' : 'lamps', { lit: true, wall: 0 })
  } else if (e.type === 'cable') {
    // With him in the basket the cable says it all itself: no bell.
    audio.play(e.boy ? 'boyCut' : 'tramBell')
  } else if (e.type === 'strand' || e.type === 'spared') {
    audio.play(e.type, e)
  } else if (e.type === 'whistle') {
    audio.play('whistle')
  } else if (e.type === 'clock') {
    audio.play('lastBell')
  } else if (e.type === 'crate') {
    audio.play('buy')
  } else if (e.type === 'death') {
    if (e.id !== myId) {
      renderer.shove(e.id, e.dx, e.dz)
      fell(e.id, view)
    }
  } else if (e.type === 'planting' || e.type === 'cutting') {
    ui.wireWork(e.type, e.left, e.site)
    if (e.id !== myId) audio.play(e.type, spatial(view, e))
    else audio.play(e.type)
  } else if (e.type === 'say') {
    // Not every voice on the wire is a player's: Abel calls the lamps.
    const p = game.players.find(q => q.id === e.id), name = p?.name ?? e.name
    if (e.id !== myId) {
      const words = airtime.call(e.text, name ?? 'Radio', tonight(), fresh => audio.play('say', { id: e.id, line: e.line, name, side: sideName(e.team, player.team), any: true, fresh, shout: e.shout, at: p && [p.x, p.y, p.z], wall: p && !visible(view.x, view.z, p.x, p.z) ? 1 : 0 }))
      // A guard's shout is written up with the side it comes from, for whoever has the sound off.
      if (name && words) ui.radio(e.shout && p?.x != null ? name + ', ' + sideFrom(view, p) : name, words)
    }
  } else if (e.type === 'broadcast') {
    // A sentence already heard goes by; ui.js, painting after this, then has nothing to write up.
    if (e.cut || airtime.use(e.text, 'wireless', tonight())) audio.play('broadcast', e)
    else e.type = 'hushed'
  } else if (e.type === 'horn') {
    ui.notify('Their horn. They are all coming at once.')
    audio.play('horn')
  } else if (e.type === 'lamps') {
    // His cable going takes the lamps with it: one crack, not a fuse box on top.
    if (!e.lit && game.events.some(h => h.type === 'cable' && h.boy)) return
    const fuses = { lit: e.lit, wall: 0 }
    audio.play('lamps', fuses)
  } else if (e.type === 'refused') ui.notify('The city has had enough from you tonight')
  else if (e.type === 'result') audio.play(e.winner === player.team ? 'win' : 'loss', { match: game.phase === 'finished' })
  else if (e.type === 'swap' || e.type === 'reload') {
    if (local) audio.play(e.type, { gun: e.gun })
  } else if (e.type === 'link' || e.type === 'unlink' || e.type === 'start') audio.play(e.type)
  else if (e.type === 'change' || e.type === 'tram') {
    if (e.scripted) audio.play('tramBell')
    const at = e.type === 'change' && changeAt(e.id)
    if (at) {
      const change = { id: e.id, at: [at.x, at.y, at.z], wall: visible(view.x, view.z, at.x, at.z) ? 0 : 1, ...spatial(view, at) }
      audio.play('change', change)
    }
    const call = radioLine(game, e, player.team), colon = call.indexOf(': ')
    if (call && airtime.use(call.slice(colon + 2), call.slice(0, colon), tonight())) ui.notify(call)
  } else if (e.type === 'happening') {
    // The round's own event (shared/round-events.js): its one line, and the sound of the thing.
    const at = e.change && changeAt(e.change)
    if (at) audio.play('change', { id: e.change, at: [at.x, at.y, at.z], wall: visible(view.x, view.z, at.x, at.z) ? 0 : 1, ...spatial(view, at) })
    ui.notify(e.text, 4500)
  } else if (e.type === 'join' || e.type === 'leave') ui.notify(e.name + (e.type === 'join' ? ' joined the match.' : ' left the match.'))
}

// Which side of me a man stands on, in the words the orders use.
function sideFrom(view, p) {
  const turn = bearingTo(view, p) - view.yaw, at = Math.atan2(Math.sin(turn), Math.cos(turn))
  return Math.abs(at) < .8 ? 'ahead of you' : Math.abs(at) > 2.35 ? 'behind you' : at > 0 ? 'on your left' : 'on your right'
}

// Going down: the man who did it, pinned on the street by name, over his head.
function killerMark(state) {
  const by = death?.by
  if (by?.x == null) return []
  const man = state.players.find(p => p.id === by.id), here = man?.alive && man.x != null
  return [{ x: here ? man.x : by.x, y: here ? man.y + eyeHeight(man) + .3 : by.y + .3, z: here ? man.z : by.z,
    tag: '!', label: man?.name ?? 'He', kind: 'killer' }]
}

// My shot (or falling load) found someone.
function landed(e, view) {
  hitfx.hit(e.head, e.kill)
  audio.play(e.kill ? 'kill' : 'hit', { head: e.head, distance: e.tx == null ? undefined : spatial(view, { x: e.tx, z: e.tz }).distance })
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
  activateMap(game.map, game.tram?.shift, mask, game.remembers)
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
    ui.recap([])
    audio.duck(false)
    death = null
    post = null
  }
  if (oldMe?.alive && !player.alive) {
    const { yaw, pitch } = input.sample()
    const blow = game.events.find(e => e.type === 'death' && e.id === myId)
    // Positive: the blow carried him to his right.
    death = startDeath(received, { ...player, yaw, pitch }, game.events.find(e => e.hit === myId && e.kill && e.type !== 'crush'),
      blow ? Math.cos(yaw) * blow.dx - Math.sin(yaw) * blow.dz : 0)
    ui.downed(game.feed.findLast(f => f.victim === player.name), death.by, death.body, FALL)
  }
  if (player.alive && oldMe && !oldMe.grounded && player.grounded && !reset) audio.play('land', { surface: inChange(game, player, 'flood') ? 'puddle' : surfaceAt(mapId,player.x,player.z) })
  if (!player.alive && !game.players.some(p => p.id === watched && p.team === player.team && p.alive)) watch(bestMate(player, game.players)?.id)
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
  // The man beside you says what hangs over the street, and who put it there.
  const word = remark(game, player, campaign.active && night.key, shots.running, received)
  if (word && airtime.use(word.text, word.name, tonight())) {
    audio.play('remember', word)
    ui.radio(word.name, word.text)
  }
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
  const minFrame = shots.running ? 0 : !game || ui.buyOpen ? 1000 / 30 : ui.blocked ? 1000 / 15 : 0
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
  // A trigger pulled on nothing: no round in the gun and none to load.
  if (sample.fire && !trigger && player.alive && game.phase === 'live' && player.ammo === 0 && player.reload <= 0) audio.play('empty', { gun: player.gun })
  trigger = sample.fire
  if (now - lastSent >= 15 && (!ui.blocked || ui.buyOpen)) pulse()
  const view = player.alive ? predict(player, sample, dt, age) : listener(state)
  // The warm edge: living enemies only, never mates; 2 for whoever has just hit the player.
  for (const p of state.players) p.foe = ui.prefs.edge && p.alive && p.team !== view.team ? (struck.get(p.id) > now ? 2 : 1) : 0
  boyHands.boy = !!state.deed?.boy
  boyHands.strands = state.deed?.strands ?? 0
  boyHands.cut = state.deed?.cut != null && boyHands.strands === 3
  const tap = renderer.draw(state, view, dt, look)
  if (tap) {
    const key = { at: [tap.x, tap.y, tap.z], urgent: tap.urgent, wall: visible(view.x, view.z, tap.x, tap.z) ? 0 : 1, ...spatial(view, tap) }
    audio.play('wireKey', key)
  }
  hitfx.update(view.yaw)
  hitfx.health(player.alive && game.phase === 'live' ? player.hp : 100)
  dying(now)
  if (marked !== game) {
    marked = game
    pins = objectiveMarks(game)
  }
  ui.marks(ui.blocked ? [] : view.fall != null ? killerMark(state) : pins, renderer.project)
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
    hp: player.alive && state.phase === 'live' ? player.hp : 100,
    alive: view.alive, grounded: view.grounded, device, time: state.time, remaining: state.remaining, round: state.round, deed: state.deed,
    holding: player.alive && player.action === CABLE && player.interact > 0
  }, dt)
  if (state.phase === 'live' && !paused) footsteps(state, view, dt)
}

async function boot() {
  settings(ui.settings)
  serverInfo()
  setInterval(serverInfo, 3500)
  let ready
  try {
    ready = await getReady(audio)   // the first start of a build: every place, once
    await ui.loading(true)
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    renderer = await createRenderer(canvas, ui.settings.quality, ready.progress(ui.loadProgress))
    settings(ui.settings)
    renderer.draw(null, null, 0, {x: 0, y: 0})
    loaded()
    if (await ready.done(lookRound(renderer))) return   // a preparation frame goes no further
    ui.loading(false)
    requestAnimationFrame(frame)
    campaign.resume()
  } catch (err) {
    if (await retryLoad(err)) return   // quietly, with the loading page still up
    console.error(err)
    ready?.fail(err)
    ui.showMenu('Could not load the arena. ' + err.message)
  }
}
boot()
