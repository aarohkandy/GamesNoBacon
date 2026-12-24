import { createServer } from 'node:http'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { networkInterfaces } from 'node:os'
import { randomBytes } from 'node:crypto'
import { WebSocketServer, WebSocket } from 'ws'
import { activateMap } from '../shared/arena.js'
import { eyeHeight, visible } from '../shared/physics.js'
import { createGame, joinGame, leaveGame, resumeGame, buy, step } from '../shared/game.js'

const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
  '.woff': 'font/woff', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.json': 'application/json', '.ttf': 'font/ttf', '.wasm': 'application/wasm',
  '.m4a': 'audio/mp4',
  '.task': 'application/octet-stream', '.bin': 'application/octet-stream', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.txt': 'text/plain', '.mjs': 'text/javascript'
}
const FIXED = 1 / 60
const clamp = (n, min, max) => Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : 0
const localAddress = address =>
  /^(127\.|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(address)
function addresses(lan) {
  const ips = new Set()
  if (lan) {
    for (const nic of Object.values(networkInterfaces()).flat()) {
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

const taps = ['fire', 'jump', 'reload', 'slot']

// The client advances a snapshot's host timestamp by local elapsed time.
// This deadline can shorten a camera lease in transit, never extend it.
// Duration-only clients still get the original cap. Keyboard input omits both.
export function queueInput(inputs, player, msg, now) {
  const stamped = Object.hasOwn(msg, 'validUntilMs')
  let until = Infinity
  if (stamped || msg.validForMs !== undefined) {
    until = now + clamp(msg.validForMs, 0, 285)
    if (stamped) until = Number.isFinite(msg.validUntilMs) ? Math.min(until, msg.validUntilMs) : now
  }
  if (until <= now) {
    inputs.delete(player.id)
    return
  }
  const input = { ...cleanInput(msg, player), until, tapDeadlines: null }
  const prev = inputs.get(player.id)
  // A press and release can arrive between ticks. Carry taps only within
  // the same input mode, and never extend a prior observation's lifetime.
  if (prev && prev.seq > player.lastSeq && msg.focus !== false &&
      Number.isFinite(prev.until) === Number.isFinite(until)) {
    for (const key of taps) {
      const deadline = prev.tapDeadlines?.[key] ?? prev.until
      if (input[key] || !prev[key] || deadline <= now) continue
      input[key] = prev[key]
      if (Number.isFinite(deadline)) (input.tapDeadlines ??= {})[key] = deadline
    }
  }
  inputs.set(player.id, input)
}

// Read wall time for each simulation step, including steps run back-to-back
// after a stall. Keyboard commands retain the normal idle timeout in flush().
export function stepRoom(room, now = performance.now()) {
  for (const [id, input] of room.inputs) {
    if (input.until <= now) room.inputs.delete(id)
    else if (input.tapDeadlines) {
      // A released tap gets at most this one tick, even if the client stalls
      // right after release. Do not turn it into a sustained automatic burst.
      for (const key of Object.keys(input.tapDeadlines)) {
        if (input.tapDeadlines[key] <= now) {
          input[key] = key === 'slot' ? 0 : false
          delete input.tapDeadlines[key]
        } else input.tapDeadlines[key] = -Infinity
      }
    }
  }
  step(room.game, room.inputs, FIXED)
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
    kills: p.kills, deaths: p.deaths, assists: p.assists
  }
  if (hidden) return { ...score, x: null, y: null, z: null, yaw: null, pitch: null, vx: null, vy: null, vz: null }
  return {
    ...score, waiting: !!p.waiting, hp: p.hp, armor: p.armor, money: p.money,
    gun: p.gun, primary: p.primary, ammo: p.ammo, reserve: p.reserve, reload: p.reload,
    x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, vx: p.vx, vy: p.vy, vz: p.vz,
    crouch: p.crouch, walk: p.walk, aim: p.aim, grounded: p.grounded,
    interact: p.interact, action: p.action, lastShot: p.lastShot, lastSeq: p.lastSeq,
    killBy: p.killBy, eliminatedAt: p.eliminatedAt, bloom: p.bloom, jumpHeld: p.jumpHeld
  }
}

function audibleShot(event, listener) {
  const dx = listener.x - event.x, dz = listener.z - event.z
  const sector = Math.PI / 4
  return {
    type: 'distantShot', n: event.n, time: event.time, id: event.id, team: event.team, gun: event.gun,
    bearing: Math.round(Math.atan2(dx, dz) / sector) * sector,
    distance: Math.max(8, Math.round(Math.hypot(dx, dz) / 8) * 8),
    hit: event.hit, kill: event.kill, head: event.head
  }
}

export function snapshot(g, since, owner) {
  activateMap(g.map,g.power)
  const allies = g.players.filter(p => p.team === owner.team && p.alive)
  const hidden = new Set()
  if (g.mode === 'lan') {
    for (const p of g.players) {
      if (p.team !== owner.team && !allies.some(a => inSight(a, p))) hidden.add(p.id)
    }
  }
  const events = []
  for (const e of g.events) {
    if (e.n <= since) continue
    if (e.type === 'shot' && g.mode === 'lan' && e.team !== owner.team &&
        (hidden.has(e.id) || !allies.some(a => visible(a.x, a.z, e.x, e.z, a.y + eyeHeight(a), e.y)))) {
      events.push(audibleShot(e, owner.alive ? owner : allies[0] || owner))
    } else if (!hidden.has(e.id) || !['reload', 'swap'].includes(e.type)) events.push(e)
  }
  return {
    sentAt: performance.now(), time: g.time, mode: g.mode, map: g.map, phase: g.phase, round: g.round, score: g.score,
    remaining: g.remaining, level: g.level, winner: g.winner, reason: g.reason,
    device: g.device, power: g.power, feed: g.feed, events,
    waitingPlayer: owner.waiting ? playerState(owner) : undefined,
    players: g.players.map(p => playerState(p, hidden.has(p.id)))
  }
}

// A replacement can lose its welcome after the server has rotated the
// token. Only the same short-lived transaction may retry the previous token.
// The retry window is never extended by another lost reply.
export function resolveResume(seats, token, attempt, now) {
  const current = seats.get(token)
  const valid = typeof attempt === 'string' && /^[0-9a-f]{48}$/.test(attempt)
  if (current) {
    const recovery = valid ? { token, attempt, until: now + 18000 } : undefined
    return { seat: current, recovery }
  }
  if (!valid) return
  for (const seat of seats.values()) {
    const proof = seat.recovery
    if (proof && proof.token === token && proof.attempt === attempt && now < proof.until) {
      return { seat, recovery: proof }
    }
  }
}

// hands.html "Save my hand dots": tracked points and times, for tuning. This computer only,
// from our own page only, numbers only, and into a folder outside the repository.
async function saveHandDots(req, res, root) {
  const fail = code => { res.writeHead(code).end() }
  if (req.headers.origin !== 'http://' + req.headers.host?.toLowerCase() || !req.socket.remoteAddress?.startsWith('127.') ||
      !req.headers['content-type']?.startsWith('application/json')) return fail(403)
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 8e6) return fail(413)
    chunks.push(chunk)
  }
  let data
  try { data = JSON.parse(Buffer.concat(chunks).toString()) } catch { return fail(400) }
  if (!Array.isArray(data?.frames) || !Array.isArray(data.marks)) return fail(400)
  const dir = process.env.HAND_DOTS_DIR || join(root, '../../../try/hand-dots')
  try {
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, 'dots-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json'), JSON.stringify(data), { flag: 'wx' })
  } catch (error) {
    console.error('Could not save hand dots', error)
    return fail(500)
  }
  res.writeHead(204).end()
}

export async function startHost({ port = 4783, lan = false, root = join(process.cwd(), 'dist'), resumeGraceMs = 20000 } = {}) {
  const rooms = new Set()
  // DHCP can change the host address while the match stays open. Use the
  // current private interfaces for both invitations and request validation.
  const info = {
    lan,
    get urls() { return addresses(lan).map(ip => 'http://' + ip + ':' + port) }
  }
  let shared, stopping = false
  function allowed(req) {
    const host = req.headers.host?.toLowerCase()
    const origin = req.headers.origin
    const peer = req.socket.remoteAddress
    if (!localAddress(peer) || (origin && origin !== 'http://' + host)) return false
    if (host === 'localhost:' + port || host === '127.0.0.1:' + port) return peer.startsWith('127.')
    return lan && addresses(lan).some(ip => host === ip + ':' + port)
  }
  const server = createServer(async (req, res) => {
    const fail = code => { res.writeHead(code).end() }
    if (!allowed(req)) return fail(403)
    if (req.method === 'POST' && req.url === '/api/hand-dots') return saveHandDots(req, res, root)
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
      const data = await readFile(join(root, path))
      res.writeHead(200, {
        'Content-Type': mime, 'Content-Length': data.length,
        'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy': "default-src 'self'; connect-src 'self' blob: ws://" + req.headers.host + "; script-src 'self' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; object-src 'none'; base-uri 'none'",
        'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
        'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache'
      })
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

  wss.on('connection', ws => {
    let room, player, seat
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
      if (!room || !player) return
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
    const client = {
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
        send({ type: 'state', game: snapshot(room.game, lastEvent, player) })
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
      if (ws.readyState !== WebSocket.OPEN) return
      // Allow short bursts while limiting sustained message processing to
      // twice a 60 Hz input stream plus headroom for control messages.
      const now = performance.now()
      credits = Math.min(240, credits + (now - creditTime) * .16)
      creditTime = now
      if (--credits < 0) return reject('Too many updates. Rejoin the match.')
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
        if (!['cape', 'ridge'].includes(map)) return reject('Unknown arena.')
        let recovery
        if (msg.resumeToken != null) {
          const match = msg.mode === 'lan' && shared &&
            resolveResume(shared.seats, msg.resumeToken, msg.resumeAttempt, now)
          if (!match) return reject('Your reconnect slot expired. Join again to reserve a new place.')
          seat = match.seat
          recovery = match.recovery
        }
        if (msg.mode === 'lan' && shared && shared.game.map !== map) {
          return reject('Your host selected another arena. Switch maps and rejoin.')
        }
        if (msg.mode === 'lan' && shared) room = shared
        else {
          const game = createGame({ map, mode: msg.mode, level: msg.level, seed: randomBytes(4).readUInt32LE() })
          room = { game, inputs: new Map(), clients: new Set(), seats: new Map(), paused: false }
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
          seat = { owner: player, client, token: randomBytes(24).toString('base64url'), recovery }
          room.seats.set(seat.token, seat)
        }
        room.clients.add(client)
        lastEvent = room.game.eventId
        send({ type: 'welcome', id: player.id, resumeToken: seat?.token, game: snapshot(room.game, lastEvent, player) })
        return
      }
      if (!player) return
      // The browser sends match commands only after accepting welcome.
      if (seat?.recovery) seat.recovery = undefined
      switch (msg.type) {
        case 'input': {
          if (player.waiting) break
          queueInput(room.inputs, player, msg, now)
          lastInput = now
          break
        }
        case 'buy':
          if (typeof msg.id === 'string') {
            send({ type: 'purchase', id: msg.id, ok: buy(room.game, player, msg.id) })
          }
          break
        case 'pause':
          if (room.game.mode === 'solo') room.paused = !!msg.value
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
        const previousPhase = room.game.phase
        stepRoom(room)
        if (previousPhase !== 'buy' && room.game.phase === 'buy') {
          // Resolve every queued seat before anyone receives the new roster.
          for (const client of room.clients) client.enterRound()
        }
        if (room.game.ticks % 2 === 0) {
          for (const client of room.clients) client.flush(now)
        }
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
