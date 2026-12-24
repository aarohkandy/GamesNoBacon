// Orchid Row, stop 1: two men sling lit lamps at Mrs Han's glasshouse. Your palm, turned toward the man who
// throws, stops his lamp; catching it does too. Every lamp that gets through breaks a pane of her glass,
// for as long as you are in the street. When their tins are empty one throw sits each of them down.
import { words } from '../hand-help.js'
import { CircleGeometry, Mesh, MeshBasicMaterial } from 'three'
import { panes } from '../places-art/orchid-row.js'
import { LINES } from '../places.js'

export const at = { place: 'orchid-row', stop: 0, deed: false }

// The first stands 5 m off against the lit glasshouse, then walks up to UP, close enough to see his eyes, left of
// the panes he breaks, and slings from there, looking at you between throws.
const MEN = [[-32.02, 23.08], [-34.8, 19.3]], UP = [-29.6, 24.5]
// The street wall of the glasshouse (places-art/orchid-row.js): panes .7333 wide from z 16, 1.1 tall from y 1.15.
const WALL = -37.11, WIDE = 11 / 15, TALL = 1.1
const pane = (column, row) => ({ z: 16 + (column + .5) * WIDE, y: 1.15 + (row + .5) * TALL })
const PANES = [[pane(10, 1), pane(12, 0), pane(9, 0), pane(11, 2)], [pane(3, 1), pane(1, 0), pane(4, 0), pane(2, 2)]]
// When each man starts his swing, and which man: apart at first, then both sides close together.
const THROWS = [[3.4, 0], [6.5, 1], [11, 0], [15.5, 1], [20, 1], [21.8, 0], [26.5, 0], [28.3, 1], [33, 1], [34.4, 0], [38.5, 0], [39.5, 1]]

export function create(ctx) {
  const { crew, beacon, sound, flash, camera, stage } = ctx
  const tone = beacon?.color.clone()
  // The glass itself shows what happens to it (places-art/orchid-row.js `panes`).
  const holes = PANES.flat().map((p, i) => {
    panes.set([Math.floor((p.z - 16) / WIDE), Math.floor((p.y - 1.15) / TALL), 0, 0], i * 4)
    return { ...p, at: i * 4, lost: false }
  })
  const warn = (p, level) => { const h = holes.find(x => x.z === p.z && x.y === p.y); if (h && !h.lost) panes[h.at + 2] = level }
  const shards = Array.from({ length: 14 }, (_, i) => {
    // slivers, not tiles
    const m = new Mesh(new CircleGeometry(.05 + (i % 4) * .025, 3).scale(1, .28, 1), new MeshBasicMaterial({ color: i % 4 ? 0x4f8a76 : 0xbfffe0 }))
    m.visible = false
    stage?.add(m)
    return { mesh: m, vx: 0, vy: 0, vz: 0 }
  })
  const ids = MEN.map(([x, z], s) => ctx.spawn('thrower', x, z, { aim: [WALL - .05, PANES[s][0].y, PANES[s][0].z], tag: 'glass', untouchable: true, face: true }))
  const find = id => crew.members().find(m => m.id === id)
  const up = m => m && m.state !== 'stopped' && m.state !== 'lit'
  // A man throws only on his turn (crew.js swings when `cool` runs out).
  const wait = m => { m.cool = 9 }
  ids.map(find).forEach(m => m && wait(m))

  let t = 0, next = 0, flying = [], swings = [null, null], used = [0, 0]
  let broken = 0, saved = 0, pleaded = false, told = false, emptied = 0, done = 0, hurtAt = -9, hurtZ = 0, firstSave = false
  const smash = z => {
    const h = holes.filter(x => !x.lost).sort((a, b) => Math.abs(a.z - z) - Math.abs(b.z - z))[0]
    if (!h) return
    h.lost = true
    panes[h.at + 2] = 0
    panes[h.at + 3] = .001
    broken++
    hurtAt = t
    hurtZ = h.z
    for (const [i, s] of shards.entries()) {
      s.mesh.visible = true
      s.mesh.position.set(WALL + .1, h.y + (i % 5 - 2) * .12, h.z + (i % 7 - 3) * .09)
      s.mesh.rotation.set(0, Math.PI / 2, i)
      s.vx = .3 + (i % 3) * .5
      s.vy = (i % 4) * .6 - .4
      s.vz = (i % 7 - 3) * .35
    }
    // It hurts: your own light gutters and your ears ring.
    flash.gutter?.(.55)
    sound.muffle?.(.6)
    sound.crew?.([{ type: 'sound', name: 'cry', kind: 'nurse', x: WALL, z: h.z }])
    if (!pleaded) { pleaded = true; ctx.say(LINES.o1) }
  }

  const api = {
    ghost: /** @type {string | undefined} */ ('palm'),
    // For the headless player: the man to hold a palm toward, or to throw at.
    get threat() {
      const s = flying[0]?.side ?? swings.findIndex(x => x)
      return s >= 0 && !emptied ? find(ids[s]) : null
    },
    get men() { return emptied ? ids.map(find).filter(up) : [] },
    get broken() { return broken },
    update(dt, { events, crewEvents }) {
      t += dt
      if (t > .3 && t - dt <= .3) ctx.say(LINES.o2)
      // Turns.
      if (next < THROWS.length && t >= THROWS[next][0]) {
        const s = THROWS[next++][1], m = find(ids[s])
        if (m) {
          // a whole pane, while he has one left to aim at
          const whole = PANES[s].filter(q => !holes.find(x => x.z === q.z && x.y === q.y).lost)
          const p = (whole.length ? whole : PANES[s])[used[s]++ % (whole.length || 4)]
          crew.tune(m.id, { aim: [WALL - .05, p.y, p.z] })
          m.cool = 0
          swings[s] = { pane: p, wound: false }
        }
      }
      const first = find(ids[0])
      if (up(first) && !swings[0] && !emptied && t > .5 && Math.hypot(first.x - UP[0], first.z - UP[1]) > .1) crew.lure(ids[0], UP[0], UP[1], 1.2)
      let winding = null
      ids.forEach((id, s) => {
        const m = find(id)
        if (!up(m)) return
        const swing = swings[s]
        if (swing) {
          if (m.state === 'windup') { swing.wound = true; winding = m }
          else if (swing.wound) {
            flying.push({ side: s, ...swing.pane })
            swings[s] = null
            wait(m)
          } else m.cool = 0
        } else if (m.state !== 'recover') wait(m)
      })
      // The pane he means to break warms as he swings, and burns while his lamp is in the air.
      swings.forEach(x => x?.wound && warn(x.pane, .6))
      flying.forEach(f => warn(f, 1))
      for (const e of crewEvents) {
        const glass = e.type === 'glass', kept = (e.type === 'blocked' || e.type === 'catch') && e.tag === 'glass'
        if (!glass && !kept) continue
        // `glass` says where it landed; a lamp stopped or caught is the oldest one in the air.
        const i = glass ? Math.max(0, flying.findIndex(f => Math.abs(f.z - e.z) < .5)) : 0
        const [f] = flying.splice(i, 1)
        if (glass) smash(f?.z ?? e.z)
        else {
          saved++
          firstSave = true
          sound.ting?.(Math.min(1, saved / 6))
        }
      }
      for (const e of events) if (e.type === 'burst' && !emptied && !told) { told = true; ctx.say(LINES.o2) }

      // Their tins are empty: now the light is for them.
      if (!emptied && next === THROWS.length && !flying.length && !swings[0] && !swings[1]) {
        emptied = t
        ctx.say(LINES.o3)
        for (const id of ids) crew.tune(id, { untouchable: false })
      }
      if (emptied && !done && !ids.map(find).some(up)) {
        done = t
        ctx.say(broken > 2 ? LINES.o5 : LINES.o4)
        if (broken <= 2) { ctx.keep('aurel'); sound.wake?.() }
        if (!broken) ctx.earn('No glass broke: a window wakes.')
        ctx.windows(Math.max(1, 5 - broken))
      }

      // One warm light under whoever is swinging, so you see which side it comes from; a cold one at a break.
      if (beacon) {
        const m = winding || flying[0] && find(ids[flying[0].side])
        if (t - hurtAt < .5) {
          beacon.color.set(0xbfffe0)
          beacon.position.set(WALL + 1, 2.6, hurtZ)
          beacon.intensity = 40 * (1 - (t - hurtAt) * 2)
        } else if (m && !emptied) {
          beacon.color.set(0xffa050)
          beacon.position.set(m.x + .9, 2.2, m.z + .2)
          beacon.intensity = winding ? 9 : 5
        } else beacon.intensity = 0
      }
      for (const s of shards) {
        if (!s.mesh.visible || s.mesh.position.y <= .04) continue
        s.vy -= 6 * dt
        s.mesh.position.x += s.vx * dt
        s.mesh.position.y = Math.max(.04, s.mesh.position.y + s.vy * dt)
        s.mesh.position.z += s.vz * dt
        s.mesh.rotation.x += 7 * dt
        if (s.mesh.position.y <= .04) s.mesh.rotation.x = -Math.PI / 2
      }

      api.ghost = !emptied ? firstSave ? undefined : 'palm' : !done && t - emptied > 4 ? 'open' : undefined
      if (done && t - done > 4) { finish(); return true }
      // Sixteen seconds and they are still standing: they turn on you, and it is an ordinary fight.
      if (emptied && !done && t - emptied > 16 || t > 76) {
        for (const m of ids.map(find).filter(up)) { m.aim = null; m.tag = undefined; m.untouchable = false; m.cool = 1.5 }
        finish()
        return true
      }
      return false
    },
    goal() {
      if (done) return ''
      return words(emptied ? 'atThem' : 'glass', camera)
    },
    // The broken panes stay until you leave the place.
    dispose() {
      finish()
      panes.fill(0)
      for (const x of shards) {
        x.mesh.removeFromParent()
        x.mesh.traverse(o => { const m = /** @type {any} */ (o); m.geometry?.dispose(); m.material?.dispose() })
      }
    }
  }
  function finish() {
    if (beacon) { beacon.intensity = 0; beacon.color.copy(tone) }
  }
  return api
}
