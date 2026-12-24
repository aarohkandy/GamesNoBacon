import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { networkInterfaces } from 'node:os'
import { randomBytes } from 'node:crypto'
import { WebSocketServer, WebSocket } from 'ws'
import { advanceRoom, setFastForward } from '../shared/fast-forward.js'
import { eyeHeight, visible } from '../shared/physics.js'
import { createGame, joinGame, leaveGame, resumeGame, buy, callSite, takeOver, step, activate, openingLeft, storesOpen } from '../shared/game.js'
import { DEEDS, deedView } from '../shared/night-rules.js'
import { flareLit } from '../shared/round-events.js'
import { GEAR } from '../shared/gear.js'
import { loudGround } from '../shared/bots.js'

const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
  '.woff': 'font/woff', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.json': 'application/json', '.ttf': 'font/ttf', '.m4a': 'audio/mp4',
  '.gltf': 'model/gltf+json', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream',
  '.wasm': 'application/wasm', '.md': 'text/markdown; charset=utf-8'
}
const FIXED = 1 / 60
const clamp = (n, min, max) => Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : 0
const localAddress = address =>
  /^(127\.|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(address)
function addresses(lan, listInterfaces) {
  const ips = new Set()
  if (lan) {
    for (const nic of Object.values(listInterfaces()).flat()) {
      if (nic.family === 'IPv4' && !nic.internal && localAddress(nic.address)) ips.add(nic.address)
    }
  }
  ips.add('127.0.0.1')
  return [...ips]
}

function cleanInput(msg, p) {
  const active = msg.focus !== false
  return {
    forward: active ? clamp(msg.forward, -1, 1) : 0,
    strafe: active ? clamp(msg.strafe, -1, 1) : 0,
    yaw: Number.isFinite(msg.yaw) ? msg.yaw % (Math.PI * 2) : p.yaw,
    pitch: Number.isFinite(msg.pitch) ? clamp(msg.pitch, -1.54, 1.54) : p.pitch,
    crouch: active && !!msg.crouch, walk: active && !!msg.walk,
    jump: active && !!msg.jump, interact: active && !!msg.interact,
    fire: active && !!msg.fire, reload: active && !!msg.reload,
    aim: active && !!msg.aim, slot: active && (msg.slot === 1 || msg.slot === 2) ? msg.slot : 0,
    seq: clamp(msg.seq, 0, 2147483647)
  }
}

// Campaign match settings sent with the first join. Absent fields keep the
// game's defaults; anything out of range is refused.
const whole = (n, min, max) => Number.isInteger(n) && n >= min && n <= max
const bool = v => typeof v === 'boolean'
const limits = {
  // A campaign night's own rules.
  lastTram: bool, escort: bool, lamps: bool, surrender: bool, short: bool, lean: bool, lone: bool, issue: v => typeof v === 'string' && Object.hasOwn(GEAR, v),
  floor: v => typeof v === 'string' && Object.hasOwn(GEAR, v),
  rule: v => DEEDS.includes(v),
  mate: v => typeof v === 'string' && /^[\p{L} .'-]{1,18}$/u.test(v),
  site: v => v === 'A' || v === 'B', horn: n => whole(n, 0, 120), fund: n => whole(n, 0, 12000),
  broadcast: v => Array.isArray(v) && v.length <= 3 && v.every(t => typeof t === 'string' && t.length <= 120),
  mask: n => whole(n, 0, 31), tram: v => typeof v === 'boolean', botWait: n => whole(n, 0, 30), wins: n => whole(n, 1, 13), money: n => whole(n, 0, 12000),
  live: n => whole(n, 30, 600), foeTeam: t => t === 'a' || t === 'b', foeLevel: n => Number.isFinite(n) && n >= 1 && n <= 10,
  remembers: v => typeof v === 'string' && /^[a-z]{3}_[a-z]{3,6}(_(cut|spared))?$/.test(v),
  // What earlier nights left standing on the street. The browser draws them; the match does not care.
  landmarks: list => Array.isArray(list) && list.length <= 8 && list.every(id => typeof id === 'string' && /^[a-z0-9:-]{1,32}$/i.test(id)),
  gear: list => Array.isArray(list) && list.length <= 8 && list.every(id => typeof id === 'string' && Object.hasOwn(GEAR, id))
}
export function matchOptions(msg) {
  const options = {}
  for (const [key, valid] of Object.entries(limits)) {
    if (msg[key] == null) continue
    if (!valid(msg[key])) return null
    options[key] = msg[key]
  }
  return options
}

export function queueInput(room, player, msg) {
  if (player.waiting || (msg.round != null && msg.round !== room.game.round) ||
      (msg.life != null && msg.life !== (player.life || 0))) return false
  const prev = room.inputs.get(player.id)
  const input = { ...cleanInput(msg, player), firePressed: false }
  // Preserve a press independently of the final button state. A full click
  // between ticks must fire once without leaving the trigger held down.
  input.firePressed = input.fire && !prev?.fire
  if (prev && prev.seq > player.lastSeq && msg.focus !== false) {
    input.firePressed ||= prev.firePressed
    input.jump ||= prev.jump
    input.reload ||= prev.reload
    input.slot ||= prev.slot
  }
  room.inputs.set(player.id, input)
  return true
}

export function requestRematch(room) {
  if (room.closing || room.game.phase !== 'finished' || room.game.remaining === 0) return false
  // Let the normal fixed tick reset equipment, seat queues and the score.
  room.game.remaining = 0
  return true
}

function controlsRoom(room, player) {
  if (room.game.mode === 'solo') return true
  // Reservations retain their creation ID across reconnects, even when the
  // socket and resume token change. A substitute bot never gains controls.
  for (const s of room.seats.values()) if (s.owner.id < player.id) return false
  return true
}

export function stepRoom(room, now, broadcast = true) {
  const previousPhase = room.game.phase
  step(room.game, room.inputs, FIXED)
  const spawning = previousPhase !== 'buy' && room.game.phase === 'buy'
  if (spawning) {
    // Remove held controls and broadcast the new orientation immediately,
    // before another fixed tick can apply the previous round's last input.
    room.inputs.clear()
    for (const client of room.clients) client.enterRound()
  }
  if (broadcast && (spawning || room.game.ticks % 2 === 0)) {
    for (const client of room.clients) client.flush(now)
  }
}

// Any living teammate can spot an opponent. Sample the outer edges too so a
// shoulder or helmet peeking around cover renders before the centre is clear.
function inSight(observer, target) {
  const { x, z } = target
  const eye = observer.y + eyeHeight(observer)
  const height = target.y + eyeHeight(target)
  const sees = (tx, tz, y) => visible(observer.x, observer.z, tx, tz, eye, y)
  if (sees(x, z, height) || sees(x, z, height + .24) || sees(x, z, target.y + .16)) return true
  const dx = x - observer.x, dz = z - observer.z
  const radius = .36 / (Math.hypot(dx, dz) || 1)
  for (const side of [-radius, radius]) {
    const tx = x - side * dz, tz = z + side * dx
    if (sees(tx, tz, height - .23) || sees(tx, tz, height + .17) ||
        sees(tx, tz, target.y + .3)) return true
  }
  return false
}

function playerState(p, hidden = false) {
  const score = {
    id: p.id, name: p.name, team: p.team, bot: p.bot, alive: p.alive, hidden,
    kills: p.kills, deaths: p.deaths, assists: p.assists, ...(p.taken && { taken: true })
  }
  if (hidden) return { ...score, x: null, y: null, z: null, yaw: null, pitch: null, vx: null, vy: null, vz: null }
  return {
    ...score, ...(p.as && { as: p.as }), ...(p.life && { life: p.life }), waiting: !!p.waiting, hp: p.hp, armor: p.armor, money: p.money,
    gun: p.gun, primary: p.primary, ammo: p.ammo, reserve: p.reserve, reload: p.reload,
    x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, vx: p.vx, vy: p.vy, vz: p.vz,
    crouch: p.crouch, walk: p.walk, aim: p.aim, grounded: p.grounded,
    interact: p.interact, action: p.action, lastShot: p.lastShot, lastSeq: p.lastSeq,
    killBy: p.killBy, eliminatedAt: p.eliminatedAt, bloom: p.bloom, burst: p.burst, jumpHeld: p.jumpHeld
  }
}

// Footfalls never enter global shot and objective history.
// All listeners in a room share the same stride timing for this simulation tick.
const strideCache = new WeakMap()
function runningSteps(g) {
  let cache = strideCache.get(g)
  if (!cache || cache.round !== g.round) {
    cache = { round: g.round, time: g.time, travel: new WeakMap(), steps: [] }
    strideCache.set(g, cache)
  }
  if (cache.time === g.time) return cache.steps
  const dt = Math.min(0.1, g.time - cache.time)
  cache.time = g.time
  cache.steps.length = 0
  for (const p of g.players) {
    if (!p.alive || !p.grounded || p.crouch || (p.walk && !loudGround(g, p))) {
      cache.travel.delete(p)
      continue
    }
    const travel = (cache.travel.get(p) || 0) + Math.hypot(p.vx, p.vz) * dt
    cache.travel.set(p, travel % 1.88)
    if (travel >= 1.88) cache.steps.push(p)
  }
  return cache.steps
}

function coarseSound(source, listener) {
  const dx = listener.x - source.x, dz = listener.z - source.z
  const sector = Math.PI / 4
  return {
    bearing: Math.round(Math.atan2(dx, dz) / sector) * sector,
    distance: Math.max(8, Math.round(Math.hypot(dx, dz) / 8) * 8)
  }
}

export function snapshot(g, since, owner, watched = undefined) {
  activate(g)
  const allies = g.players.filter(p => p.team === owner.team && p.alive)
  const listener = owner.alive ? owner : allies.find(p => p.id === watched) || allies[0] || owner
  const friendly = id => g.players.some(p => p.id === id && p.team === owner.team)
  const hidden = new Set()
  if (g.mode === 'lan') {
    for (const p of g.players) {
      if (p.team !== owner.team && !flareLit(g, p) && !allies.some(a => inSight(a, p))) hidden.add(p.id)
    }
  }
  const events = []
  for (const e of g.events) {
    if (e.n <= since) continue
    if (e.type === 'shot' && g.mode === 'lan' && e.team !== owner.team &&
        (hidden.has(e.id) || !allies.some(a => visible(a.x, a.z, e.x, e.z, a.y + eyeHeight(a), e.y)))) {
      events.push({
        type: 'distantShot', gun: e.gun, ...coarseSound(e, listener),
        ...(e.hit === owner.id ? { hit: owner.id, kill: e.kill } : {})
      })
    } else if (g.mode === 'lan' && ['tram', 'link', 'unlink'].includes(e.type) && !friendly(e.id)) {
      events.push({ type: e.type, site: e.site })
    } else if (e.type === 'say') {
      // His own side's calls, and the shout of a guard who is about to shoot at him.
      if (e.team === owner.team || e.shout) events.push(e)
    } else if (g.mode === 'lan' && e.type === 'hit' && e.team !== owner.team && hidden.has(e.id) && !friendly(e.by)) {
      continue
    } else if (g.mode === 'lan' && (e.type === 'hit' || e.type === 'death') && e.by != null && hidden.has(e.by) && !friendly(e.by)) {
      // An unseen shooter gives away no more than his shot did: one of eight directions, and no name.
      const sector = Math.PI / 4, a = Math.round(Math.atan2(e.dx, e.dz) / sector) * sector
      events.push({ ...e, by: null, dx: Math.sin(a), dz: Math.cos(a) })
    } else if (g.mode === 'lan' && (e.type === 'planting' || e.type === 'cutting') && e.team !== owner.team && hidden.has(e.id)) {
      // Heard, not seen: roughly where.
      events.push({ type: e.type, team: e.team, site: e.site, x: Math.round(e.x / 4) * 4, z: Math.round(e.z / 4) * 4, left: e.left })
    } else if (e.type === 'refused') {
      if (e.id === owner.id) events.push(e)
    } else if (g.mode === 'lan' && e.type === 'change' && e.team !== owner.team) {
      events.push({ type: e.type, id: e.id, team: e.team })
    } else if (!hidden.has(e.id) || !['reload', 'swap', 'target'].includes(e.type)) events.push(e)
  }
  if (g.mode === 'lan' && g.phase === 'live' && allies.length) {
    for (const p of runningSteps(g)) {
      if (hidden.has(p.id) && Math.hypot(listener.x - p.x, listener.z - p.z) < (loudGround(g, p) === 'flood' ? 46 : 23)) {
        events.push({ type: 'distantStep', ...coarseSound(p, listener) })
      }
    }
  }
  // A non-null sentinel keeps the used switches off the radar. An operator
  // becoming visible later must not retroactively disclose who used them.
  const tram = g.mode === 'lan' && g.tram?.activatedBy != null && !friendly(g.tram.activatedBy)
    ? { ...g.tram, activatedBy: 0 } : g.tram
  return {
    time: g.time, mode: g.mode, map: g.map, phase: g.phase, round: g.round, score: g.score,
    wins: g.wins, gear: g.gear, site: g.site, order: g.order?.team === owner.team && g.time < g.order.until ? g.order : null, night: g.night, landmarks: g.landmarks, remembers: g.remembers, boyGone: g.boyGone, boySpared: g.boySpared, city: g.city, deed: deedView(g, owner.team),
    // Who did it stays secret from the other side until the night is over.
    ledger: g.mode === 'lan' && g.phase !== 'finished'
      ? g.ledger.map(entry => entry.team === owner.team ? entry : { ...entry, name: null, crushed: undefined }) : g.ledger,
    call: g.calls?.[owner.team] ?? null, awaitPartner: !!g.awaitPartner, remaining: g.remaining, opening: openingLeft(g), shop: storesOpen(g, owner), level: g.level, winner: g.winner, reason: g.reason,
    device: g.device, tram, feed: g.feed, events,
    summary: !owner.waiting && (g.phase === 'end' || g.phase === 'finished') ? { ...owner.roundStats } : undefined,
    waitingPlayer: owner.waiting ? playerState(owner) : undefined,
    players: g.players.map(p => playerState(p, hidden.has(p.id)))
  }
}

export async function startHost({ port = 4781, lan = false, root = join(process.cwd(), 'dist'), resumeGraceMs = 20000, listInterfaces = networkInterfaces } = {}) {
  const rooms = new Set()
  let ips = []
  const info = { lan, urls: [] }
  function refreshAddresses() {
    ips = addresses(lan, listInterfaces)
    info.urls = ips.map(ip => 'http://' + ip + ':' + port)
  }
  let shared, stopping = false
  function allowed(req) {
    const host = req.headers.host?.toLowerCase()
    const origin = req.headers.origin
    // The Mac may join Wi-Fi after starting a LAN host. Refresh on invitations,
    // new connections and unfamiliar hosts, without re-scanning for every asset.
    if (lan && (req.url === '/api/info' || req.url === '/match' ||
        !ips.some(ip => host === ip + ':' + port))) refreshAddresses()
    return localAddress(req.socket.remoteAddress) &&
      (host === 'localhost:' + port || ips.some(ip => host === ip + ':' + port)) &&
      (!origin || origin === 'http://' + host)
  }
  const server = createServer(async (req, res) => {
    const fail = code => { res.writeHead(code).end() }
    if (!allowed(req)) return fail(403)
    if (req.method !== 'GET' && req.method !== 'HEAD') return fail(405)
    let path
    try {
      path = decodeURIComponent(req.url.split('?')[0])
    } catch (error) {
      if (error instanceof URIError) return fail(400)
      throw error
    }
    if (path === '/api/info') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      return res.end(JSON.stringify({ ...info, players: shared?.clients.size ?? 0, level: shared?.game.level, map: shared?.game.map }))
    }
    if (path === '/') path = '/index.html'
    if (!/^\/[a-z\d_./-]+$/i.test(path) || path.includes('..')) return fail(400)
    const mime = types[extname(path)]
    if (!mime) return fail(404)
    try {
      const file = join(root, path)
      const { size, mtimeMs } = await stat(file)
      // A reload or a change of arena asks for everything again; an unchanged file is answered
      // with its tag alone.
      const tag = '"' + size.toString(36) + '-' + Math.round(mtimeMs).toString(36) + '"'
      const headers = {
        'Content-Type': mime, 'ETag': tag, 'Last-Modified': new Date(mtimeMs).toUTCString(),
        'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
        'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache'
      }
      if (req.headers['if-none-match']?.includes(tag)) return res.writeHead(304, headers).end()
      const data = await readFile(file)
      res.writeHead(200, { ...headers, 'Content-Length': data.length })
      res.end(data)
    } catch (err) {
      const missing = ['ENOENT', 'EISDIR', 'ENOTDIR'].includes(err.code)
      if (!missing) console.error('Static file error', err)
      fail(missing ? 404 : 500)
    }
  })

  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false })
  server.on('upgrade', (req, socket, head) => {
    if (!allowed(req) || req.url !== '/match' || wss.clients.size >= 24) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
      return
    }
    wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws, req))
  })

  function releaseEmpty(room) {
    if (room.clients.size || room.seats.size) return
    rooms.delete(room)
    if (room === shared) shared = null
  }

  function returnToSetup(room, leader) {
    room.closing = true
    rooms.delete(room)
    if (room === shared) shared = null
    const clients = [...room.clients]
    for (const s of room.seats.values()) clearTimeout(s.expiry)
    room.seats.clear()
    room.inputs.clear()
    room.clients.clear()
    for (const c of clients) c.toLobby(c === leader)
  }

  wss.on('connection', (ws, req) => {
    const loopback = req.socket.remoteAddress.startsWith('127.')
    let room, player, seat, watched
    let lastEvent = 0, lastInput = 0, lastPong = performance.now()
    let credits = 240, creditTime = lastPong
    const send = msg => {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg))
    }
    function reject(message) {
      send({ type: 'error', message })
      ws.close(1008, 'Message rejected')
    }
    function disconnect(explicit) {
      if (!room || room.closing || !player) return
      room.clients.delete(client)
      room.inputs.delete(player.id)
      if (!player.waiting) leaveGame(room.game, player.id)
      player = null
      if (seat) {
        seat.client = null
        if (explicit || stopping) room.seats.delete(seat.token)
        else {
          // The bot plays the same slot while Wi-Fi is down. A reservation
          // belongs to the room, never to a display name or network address.
          seat.expiry = setTimeout(() => {
            room.seats.delete(seat.token)
            releaseEmpty(room)
          }, resumeGraceMs)
          seat.expiry.unref()
        }
      }
      releaseEmpty(room)
    }
    function state() {
      return { ...snapshot(room.game, lastEvent, player, watched),
        host: controlsRoom(room, player), fastForward: !!room.fastForward }
    }
    const client = {
      toLobby(host) {
        send({ type: 'lobby', team: player.team, level: room.game.level, host })
        ws.close(1000, 'Match setup')
      },
      replace() {
        // A half-open socket can linger after a Wi-Fi change. Retire it
        // before giving its authenticated replacement control of the seat.
        disconnect(false)
        reject('Your player reconnected in another tab.')
      },
      enterRound() {
        if (!player.waiting) return
        player = resumeGame(room.game, player)
        seat.owner = player
      },
      flush(now) {
        if (now - lastInput > 450) room.inputs.delete(player.id)
        if (ws.bufferedAmount > 192000) return
        if (player.alive) watched = undefined
        send({ type: 'state', game: state() })
        lastEvent = room.game.eventId
      }
    }
    const heartbeat = setInterval(() => {
      if (!room || performance.now() - lastPong > 16000) ws.terminate()
      else if (ws.readyState === WebSocket.OPEN) ws.ping()
    }, 6000)
    ws.on('pong', () => { lastPong = performance.now() })
    ws.on('error', error => {
      if (!('code' in error) || error.code !== 'ECONNRESET') console.warn('Player connection:', error.message)
    })
    ws.on('close', () => {
      clearInterval(heartbeat)
      disconnect(false)
    })
    ws.on('message', data => {
      if (room?.closing || ws.readyState !== WebSocket.OPEN) return
      // Allow short bursts while limiting sustained message processing to
      // twice a 60 Hz input stream plus headroom for control messages.
      const now = performance.now()
      credits = Math.min(240, credits + (now - creditTime) * .16)
      creditTime = now
      // A loaded machine delivers its own player's inputs in one lump. Only
      // LAN and not-yet-joined sockets need holding back.
      if (!(loopback && room?.game.mode === 'solo') && --credits < 0) return reject('Too many updates. Rejoin the match.')
      let msg
      try { msg = JSON.parse(data.toString()) } catch { return reject('Invalid game message.') }
      if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return reject('Invalid game message.')
      if (!room) {
        if (msg.type !== 'join') return reject('Choose a match first.')
        if (!['solo', 'lan'].includes(msg.mode)) return reject('Unknown match type.')
        if (msg.mode === 'lan' && !lan) return reject('LAN hosting is disabled. Start with npm run lan.')
        if ((msg.level != null && !Number.isFinite(msg.level)) ||
            (msg.name != null && typeof msg.name !== 'string') ||
            (msg.team != null && !['auto', 'a', 'b'].includes(msg.team))) return reject('Invalid player settings.')
        const map = msg.map ?? 'cape'
        if (!['storm', 'cape', 'ridge'].includes(map)) return reject('Unknown arena.')
        const options = matchOptions(msg)
        if (!options) return reject('Invalid match settings.')
        const attempt = typeof msg.resumeAttempt === 'string' &&
          /^[0-9a-f]{32}$/.test(msg.resumeAttempt) ? msg.resumeAttempt : null
        if (msg.resumeToken != null) {
          if (msg.mode === 'lan' && shared) {
            seat = shared.seats.get(msg.resumeToken)
            // A lost welcome leaves the browser holding the previous token.
            // Only the same pending attempt can replace that unconfirmed socket.
            if (!seat && attempt) seat = [...shared.seats.values()].find(s =>
              s.pending?.token === msg.resumeToken && s.pending.attempt === attempt)
          }
          if (!seat) return reject('Your reconnect slot expired. Join again to reserve a new place.')
        }
        if (msg.mode === 'lan' && shared && shared.game.map !== map) {
          return reject('Your host selected another arena. Switch maps and rejoin.')
        }
        if (msg.mode === 'lan' && shared) room = shared
        else {
          const game = createGame({ happenings: true, ...options, map, mode: msg.mode, level: msg.level, seed: randomBytes(4).readUInt32LE() })
          game.awaitPartner = msg.mode === 'lan' && msg.waitForPartner === true
          room = { game, lobbyFlush: 0, inputs: new Map(), clients: new Set(), seats: new Map(), paused: false }
          rooms.add(room)
          if (msg.mode === 'lan') shared = room
        }
        if (seat) {
          seat.client?.replace()
          clearTimeout(seat.expiry)
          player = resumeGame(room.game, seat.owner)
          if (!player) return reject('Your place has expired. Join again.')
          room.seats.delete(seat.token)
        } else {
          const reserved = [...room.seats.values()].map(s => s.owner)
          player = joinGame(room.game, msg, reserved)
          if (!player) return reject('That team is full. Choose Auto or the other side.')
        }
        if (msg.mode === 'lan') {
          const pending = seat && attempt ? { token: msg.resumeToken, attempt } : null
          seat = { owner: player, client, pending, token: randomBytes(24).toString('base64url') }
          room.seats.set(seat.token, seat)
        }
        room.clients.add(client)
        if (room.clients.size >= 2) room.game.awaitPartner = false
        lastEvent = room.game.eventId
        send({ type: 'welcome', id: player.id, resumeToken: seat?.token, game: state() })
        return
      }
      if (!player) return
      switch (msg.type) {
        case 'input':
          if (queueInput(room, player, msg)) lastInput = now
          break
        case 'resumeAck':
          if (seat) seat.pending = null
          break
        case 'call':
          if (msg.round === room.game.round) callSite(room.game,player,msg.site)
          break
        case 'spectate':
          // snapshot resolves only living teammates, including for late joiners.
          if (!player.alive && Number.isSafeInteger(msg.id)) watched = msg.id
          break
        case 'takeover':
          if (!room.paused && msg.round === room.game.round && takeOver(room.game, player, msg.id)) {
            room.inputs.delete(player.id)
            setFastForward(room, player, false)
            watched = undefined
          }
          break
        case 'buy':
          if (typeof msg.id === 'string') {
            send({ type: 'purchase', id: msg.id, ok: buy(room.game, player, msg.id) })
          }
          break
        case 'matchSetup':
          if (controlsRoom(room, player)) returnToSetup(room, client)
          break
        case 'rematch':
          requestRematch(room)
          break
        case 'begin':
          // A LAN host releases the waiting room into the full shared timer.
          // Solo players can finish shopping early without skipping a tick.
          if (room.game.awaitPartner) room.game.awaitPartner = false
          else if (room.game.mode === 'solo' && room.game.phase === 'buy' &&
              !room.paused && msg.round === room.game.round) room.game.remaining = 0
          break
        case 'fastForward':
          if (!room.paused) setFastForward(room, player, msg.value === true)
          break
        case 'pause':
          if (room.game.mode === 'solo') {
            room.paused = !!msg.value
            if (room.paused) setFastForward(room, player, false)
          }
          break
        case 'ping':
          send({ type: 'pong', t: Number.isFinite(msg.t) ? msg.t : 0 })
          break
        case 'leave':
          disconnect(true)
          ws.close(1000, 'Left match')
          break
        case 'join':
          reject('You already joined the match.')
          break
        default:
          reject('Unknown game message.')
      }
    })
  })
  let previous = performance.now(), accumulated = 0
  const timer = setInterval(() => {
    const now = performance.now()
    accumulated += Math.min(0.2, (now - previous) / 1000)
    previous = now
    while (accumulated >= FIXED) {
      accumulated -= FIXED
      for (const room of rooms) {
        if (room.paused || !room.clients.size) continue
        if (room.game.awaitPartner) {
          // Keep purchases, UI and the reconnect watchdog live before kickoff.
          if (now >= room.lobbyFlush) {
            room.lobbyFlush = now + 90
            for (const client of room.clients) client.flush(now)
          }
          continue
        }
        advanceRoom(room, now, stepRoom)
      }
    }
  }, 8)
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject)
      server.listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => resolve(undefined))
    })
  } catch (error) {
    clearInterval(timer)
    wss.close()
    throw error
  }
  const address = server.address()
  if (typeof address !== 'object' || !address) throw new Error('Could not determine listening port')
  port = address.port
  refreshAddresses()
  return {
    server, port, info,
    async close() {
      stopping = true
      clearInterval(timer)
      for (const room of rooms) {
        for (const seat of room.seats.values()) clearTimeout(seat.expiry)
        room.seats.clear()
      }
      for (const client of wss.clients) client.terminate()
      wss.close()
      await new Promise(resolve => server.close(resolve))
    }
  }
}
