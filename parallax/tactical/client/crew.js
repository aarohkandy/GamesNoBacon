// The night crew. Nobody is killed: the right light makes them drop the tool, turn away, sit and fade.
// createCrew(scene, flash) -> {
//   spawn(type, x, z) -> id        'prybar'|'visor'|'thrower'|'stripped'|'frightened'|'snuffer'|'line'|'torch'
//   update(dt, {player:{x,y,z}, slow, lampScale}) -> events[]   y = eye height; slow: true (camera) or a factor
//   burst({origin, dir, cone /*deg*/, range, tier}) -> number stopped or scared
//   tryCatch(dir, window=.3) -> boolean      a fist CLOSING with this world aim (camera: .4)
//   shield(on, dir)                          flat palm up, facing dir
//   receiver(origin, dir) -> boolean         someone to GIVE to within 10 degrees
//   give({origin, dir}, open /*0..1*/) -> boolean
//   alive()  hostiles still up or queued · reset() · ready (bodies loaded) · members() }
// Events: {type:'hit'|'lamp-hit'|'stopped'|'scared'|'lit'|'catch'|'blocked'|'sound', id?, kind?, name?, x, z}
// Flashes (and their 3-per-second gate) belong to the caller; nothing here strobes.
import * as THREE from 'three'
import { clearPath, visible } from '../shared/physics.js'
import { createBody, holdTool, loadBodies } from './crew-body.js'
import { createLamps } from './lamps.js'

const WINDUP = 1.2, GAP = .8, MAX = 4, SIT = 4, FADE = 1
const RANK = { spark: 1, lance: 2, full: 3, big: 4 }
// speed m/s, reach = where the attack starts, needs = weakest tier that stops them.
export const CREW = {
  prybar: { speed: 1.1, reach: 1.5, needs: 'spark' },
  visor: { speed: .8, reach: 1.5, needs: 'lance' },
  thrower: { speed: 1.1, reach: 12.5, needs: 'spark', every: 3.5 },
  stripped: { speed: 1.6, reach: 1.5, needs: 'spark' },
  snuffer: { speed: .9, reach: 1.5, needs: 'lance' },
  line: { speed: .7, reach: 1.5, needs: 'big' },
  torch: { speed: 0, reach: 40, needs: 'spark' },
  frightened: { speed: 0, reach: 0, needs: 'spark' }
}
const FRIGHTENED = ['child', 'oldman', 'nurse']

// Poses, body space: +x left, +z forward; the right arm is on -x.
const mirror = (/** @type {number[][]} */ [a, b]) => [[-a[0], a[1], a[2]], [-b[0], b[1], b[2]]]
const cover = [[-.25, -.1, 1], [.75, .72, -.05]]
const POSES = {
  prybar: { carry: { armR: [[-.2, -1, .05], [.2, -.2, 1]], tool: [.25, .8, .55] },
    windup: { armR: [[-.3, .85, -.1], [.2, .55, -.8]], armL: [[.3, .85, .15], [-.55, .75, -.3]], tool: [0, .15, -1], spine: [0, 1, -.22] },
    strike: { armR: [[-.2, -.15, 1], [.15, -.55, .85]], armL: [[.2, -.15, 1], [-.35, -.55, .75]], tool: [0, -.45, .9], spine: [0, .8, .6] } },
  visor: { carry: { armR: [[-.4, -1, 0], [-.1, -.85, .45]], tool: [-.1, -1, .25] },
    windup: { armR: [[-1, .3, -.15], [-.15, 1, -.25]], armL: [[.55, -.5, .65], [-.2, .1, 1]], tool: [-.45, .85, -.3], spine: [.15, 1, -.05] },
    strike: { armR: [[-.2, 0, 1], [.4, -.35, .85]], tool: [.45, -.3, .85], spine: [-.1, .85, .5] } },
  thrower: { carry: { armR: [[-.3, -1, .15], [-.15, -.35, .95]], tool: [0, 1, 0] },
    windup: { armR: [[-.45, .85, -.3], [.05, 1, .05]], armL: [[.2, .05, 1], [.05, .2, 1]], tool: [.25, .95, .2], spine: [-.1, 1, -.2], legs: null },
    strike: { armR: [[-.2, .1, 1], [0, -.3, 1]], armL: [[.6, -.8, 0], [.3, -.9, .2]], tool: [0, .6, .8], spine: [0, .85, .5] } },
  stripped: { carry: { armR: [[-.55, -.75, .3], [-.15, -.25, 1]], armL: [[.55, -.75, .3], [.15, -.2, 1]], tool: [-.35, .1, .95], spine: [0, .72, .7], head: [0, .85, .5], drop: .2, legs: [[.22, -.78, .58], [.05, -.82, -.57]] },
    windup: { armR: [[-.9, .15, -.45], [-.45, .85, .25]], armL: [[.9, -.1, .4], [.2, .2, 1]], tool: [-.3, .9, -.3], spine: [0, .78, .62], head: [0, .9, .4], drop: .34, legs: [[.35, -.6, .72], [.05, -.75, -.66]] },
    strike: { armR: [[-.1, -.1, 1], [.3, -.2, .95]], tool: [.4, 0, .9], spine: [0, .6, .8], drop: .2, legs: [[.22, -.78, .58], [.05, -.82, -.57]] } },
  sit: { armR: cover, armL: mirror(cover), spine: [0, .92, .4], head: [.2, .82, .55], drop: .84, legs: [[.22, .5, .84], [-.06, -.86, .5]] },
  huddle: { armR: [[-.2, -.9, .35], [.85, .25, .5]], armL: [[.2, -.9, .35], [-.85, .1, .55]], spine: [0, .93, .35], head: [0, .8, .6] },
  hide: { armR: [[-.35, .25, .9], [.55, .83, -.1]], armL: [[.35, .25, .9], [-.55, .83, -.1]], spine: [0, .6, .8], head: [0, .55, .85], drop: .58, legs: [[.12, -.15, 1], [0, -.95, -.3]] },
  lit: { armR: [[-.2, -.85, .5], [.5, .05, .85]], armL: [[.2, -.85, .5], [-.5, .05, .85]], spine: [0, 1, 0], head: [0, 1, -.12] }
}

const heading = (x, z) => Math.atan2(x, z)
const turnTo = (a, b, step) => a + Math.max(-step, Math.min(step, Math.atan2(Math.sin(b - a), Math.cos(b - a))))

export function createCrew(scene, _flash) {
  const lamps = createLamps(scene)
  const root = new THREE.Group()
  root.name = 'night crew'
  scene.add(root)
  let members = [], queue = [], events = [], falling = []
  let nextId = 1, clock = 0, lastWindup = -GAP, frightened = 0, guard = null
  const eye = new THREE.Vector3(), target = new THREE.Vector3(), chest = new THREE.Vector3(), aim = new THREE.Vector3(), hand = new THREE.Vector3()

  // Cue names match sound.crew(): windup, step, throw, break (plus ring, glance, drop, cry).
  const sound = (name, m, more) => events.push({ type: 'sound', name, kind: m.look, id: m.id, x: m.x, z: m.z, ...more })
  const hostile = m => m.kind !== 'frightened' && m.state !== 'stopped'
  const set = (m, state) => { m.state = state; m.t = 0 }
  const chestOf = m => chest.set(m.x, (m.look === 'child' ? .7 : m.state === 'hidden' ? .6 : 1.2), m.z)

  function enter({ id, type, x, z }) {
    const look = type === 'frightened' ? FRIGHTENED[frightened++ % 3] : type
    const body = createBody(look)
    const m = { id, kind: type, look, x, z, state: 'walk', t: 0, cool: 0, speed: 0, step: 0, yaw: heading(eye.x - x, eye.z - z), turned: 0, body, pose: {} }
    body.group.position.set(x, 0, z)
    body.group.rotation.y = m.yaw
    root.add(body.group)
    members.push(m)
    animate(m, 0)
  }
  function remove(m) {
    root.remove(m.body.group)
    m.body.dispose()
  }

  // The tool leaves the hand and falls.
  function dropTool(m) {
    const tool = m.body.tool
    if (!tool) return
    root.attach(tool)
    falling.push({ tool, owner: m.id, vy: .6, spin: 3 + m.id % 3 })
    m.body.tool = null
    sound('drop', m)
  }
  function stop(m) {
    set(m, 'stopped')
    dropTool(m)
    events.push({ type: 'stopped', id: m.id, kind: m.kind, x: m.x, z: m.z })
  }

  // Ease every joint toward the pose this state asks for.
  function animate(m, dt) {
    const poses = POSES[m.kind] || (m.kind === 'torch' ? POSES.thrower : POSES.prybar)
    let want, rate = 7
    if (m.state === 'stopped') { want = m.t < .25 ? { ...POSES.huddle, armR: cover, armL: mirror(cover) } : POSES.sit; rate = 5 }
    else if (m.state === 'hidden') want = POSES.hide
    else if (m.state === 'lit') { want = POSES.lit; rate = 3 }
    else if (m.kind === 'frightened') want = POSES.huddle
    else if (m.state === 'windup') { want = poses.windup; rate = 9 }
    else if (m.state === 'recover' && m.t < .45) { want = poses.strike; rate = 18 }
    else want = poses.carry
    const k = dt ? 1 - Math.exp(-rate * dt) : 1
    const pose = m.pose
    const ease = (from, to) => from ? from.map((v, i) => v + (to[i] - v) * k) : [...to]
    for (const [arm, w] of [['armR', 'wR'], ['armL', 'wL']]) {
      if (want[arm]) pose[arm] = pose[arm] ? pose[arm].map((v, i) => ease(v, want[arm][i])) : want[arm].map(v => [...v])
      pose[w] = (pose[w] || 0) + ((want[arm] ? 1 : 0) - (pose[w] || 0)) * k
    }
    const lower = want.spine || want.legs
    for (const part of ['spine', 'head']) if (want[part]) pose[part] = ease(pose[part], want[part])
    if (want.legs) pose.legs = pose.legs ? pose.legs.map((v, i) => ease(v, want.legs[i])) : want.legs.map(v => [...v])
    pose.body = (pose.body || 0) + ((lower ? 1 : 0) - (pose.body || 0)) * k
    pose.drop = (pose.drop || 0) + ((want.drop || 0) - (pose.drop || 0)) * k
    pose.toolDir = ease(pose.toolDir, want.tool || [0, 1, 0])
    pose.speed = m.speed
    m.body.apply(pose, dt)
    holdTool(m.body, pose.toolDir, dt ? k : 1)
  }

  // Straight for the player, sliding along walls.
  function walk(m, dx, dz, far, dt, k) {
    const speed = CREW[m.kind].speed / k
    const s = Math.min(speed * dt, far) / Math.hypot(dx, dz)
    let nx = m.x + dx * s, nz = m.z + dz * s
    for (const o of members) {
      const gap = Math.hypot(nx - o.x, nz - o.z)
      if (o !== m && gap < .8 && gap > 1e-3) { nx += (nx - o.x) / gap * (.8 - gap) * .5; nz += (nz - o.z) / gap * (.8 - gap) * .5 }
    }
    const ok = (x, z) => clearPath(m.x, m.z, x, z, .3)
    if (ok(nx, nz)) { m.x = nx; m.z = nz }
    else if (ok(nx, m.z)) m.x = nx
    else if (ok(m.x, nz)) m.z = nz
    m.speed = speed
    m.step -= dt
    if (m.kind === 'stripped' && m.step <= 0) { m.step = .42 * k; sound('step', m) }
  }

  function think(m, dt, k) {
    const def = CREW[m.kind]
    const dx = eye.x - m.x, dz = eye.z - m.z, far = Math.hypot(dx, dz)
    m.t += dt
    m.cool -= dt
    m.speed = 0
    if (m.state === 'stopped' || m.state === 'hidden') {
      m.turned = Math.min(1, m.turned + dt * 2.5)
      if (m.t > SIT) m.body.fade(Math.max(0, 1 - (m.t - SIT) / FADE))
      return
    }
    if (m.state !== 'windup' || m.t < WINDUP * k * .8) m.yaw = turnTo(m.yaw, heading(dx, dz), dt * 3)
    if (m.kind === 'frightened') return
    if (m.state === 'windup') {
      if (m.t < WINDUP * k) return
      set(m, 'recover')
      if (def.every) {
        m.cool = (def.every - WINDUP) * k
        m.body.hand(hand)
        target.set(eye.x - dx / far * .6, eye.y - .1, eye.z - dz / far * .6) // .6 m in front of the face
        if (lamps.launch(hand, target)) sound('throw', m)
      } else {
        m.cool = .9 * k
        if (far <= def.reach + .5) events.push({ type: 'hit', id: m.id, kind: m.kind, x: m.x, z: m.z })
      }
      return
    }
    if (m.state === 'recover') {
      if (m.cool > (def.every ? def.every - WINDUP - .6 : .3) * k) return
      m.state = 'walk'
    }
    if (far > def.reach) return walk(m, dx, dz, far - def.reach + .01, dt, k)
    if (m.cool > 0 || clock - lastWindup < GAP * k || members.filter(o => o.state === 'windup').length >= 2) return
    set(m, 'windup')
    lastWindup = clock
    sound('windup', m, { duration: WINDUP * k })
  }

  // Is this member inside the cone, in range and not behind a wall?
  function lit(m, origin, dir, cone, range) {
    const to = chestOf(m).clone().sub(origin)
    const far = to.length()
    return far <= range + .5 && to.angleTo(aim.copy(dir)) <= cone * Math.PI / 180 + Math.atan(.4 / Math.max(far, .5)) &&
      visible(origin.x, origin.z, m.x, m.z, origin.y, chest.y)
  }
  const receivers = (origin, dir) => members.filter(m => m.kind === 'frightened' && m.state !== 'lit' && lit(m, origin, dir, 10, 14))

  return {
    ready: loadBodies(),
    spawn(type, x, z) {
      const entry = { id: nextId++, type: CREW[type] ? type : 'prybar', x, z }
      if (entry.type !== 'frightened' && members.filter(hostile).length >= MAX) queue.push(entry)
      else enter(entry)
      return entry.id
    },
    update(dt, { player, slow = false, lampScale = 1 }) {
      const k = typeof slow === 'number' ? slow : slow ? 1.25 : 1
      eye.set(player.x, player.y > 1 ? player.y : 1.55, player.z)
      clock += dt
      while (queue.length && members.filter(hostile).length < MAX) enter(queue.shift())
      for (const m of members) {
        think(m, dt, k)
        const away = m.turned * (m.kind === 'frightened' ? 2.4 : 1.9)
        m.body.group.position.set(m.x, 0, m.z)
        m.body.group.rotation.y = m.yaw + away
        animate(m, dt)
      }
      for (const lamp of lamps.update(dt * lampScale / k)) {
        const source = lamp.from.sub(eye)
        if (guard && source.angleTo(guard) < 40 * Math.PI / 180) events.push({ type: 'blocked', x: eye.x, z: eye.z })
        else events.push({ type: 'lamp-hit', x: eye.x, z: eye.z })
        events.push({ type: 'sound', name: 'break', x: eye.x, z: eye.z })
      }
      for (const f of falling) {
        if (f.tool.position.y <= .04) continue
        f.vy -= 9.8 * dt
        f.tool.position.y = Math.max(.04, f.tool.position.y + f.vy * dt)
        f.tool.rotation.x += f.spin * dt
        if (f.tool.position.y <= .04) { f.tool.rotation.set(Math.PI / 2, 0, f.spin); if (f.tool.name === 'Lantern') f.tool.position.y = .075 }
      }
      for (const m of members.filter(m => (m.state === 'stopped' || m.state === 'hidden') && m.t > SIT + FADE)) {
        remove(m)
        for (const f of falling.filter(f => f.owner === m.id)) root.remove(f.tool)
        falling = falling.filter(f => f.owner !== m.id)
        members.splice(members.indexOf(m), 1)
      }
      const out = events
      events = []
      return out
    },
    burst({ origin, dir, cone, range, tier = 'spark' }) {
      let count = 0
      for (const m of members) {
        if (m.state === 'stopped' || m.state === 'hidden' || m.state === 'lit' || !lit(m, origin, dir, cone, range)) continue
        if (m.kind === 'frightened') {
          set(m, 'hidden'); dropTool(m); count++
          events.push({ type: 'scared', id: m.id, kind: m.look, x: m.x, z: m.z })
          sound('cry', m)
        } else if (RANK[tier] >= RANK[CREW[m.kind].needs]) { stop(m); count++ }
        else sound(m.kind === 'visor' ? 'ring' : 'glance', m)
      }
      return count
    },
    tryCatch(dir, window = .3) {
      if (!lamps.catch(eye, dir, Number.isFinite(window) ? window : .3)) return false
      events.push({ type: 'catch', x: eye.x, z: eye.z })
      return true
    },
    shield(on, dir) { guard = on && dir ? new THREE.Vector3().copy(dir) : null },
    receiver: (origin, dir) => receivers(origin, dir).length > 0,
    give({ origin, dir }, open) {
      const m = receivers(origin, dir)[0]
      if (!m) return false
      if (open >= .95) {
        dropTool(m)
        set(m, 'lit')
        m.turned = 0
        events.push({ type: 'lit', id: m.id, kind: m.look, x: m.x, z: m.z })
      }
      return true
    },
    alive: () => members.filter(hostile).length + queue.length,
    members: () => members,
    lamps,
    reset() {
      members.forEach(remove)
      for (const f of falling) root.remove(f.tool)
      members = []; queue = []; events = []; falling = []
      guard = null; frightened = 0; lastWindup = -GAP; clock = 0
      lamps.reset()
    }
  }
}
