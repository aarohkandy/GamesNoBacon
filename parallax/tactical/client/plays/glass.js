// Orchid Row, stop 1: two men sling lit lamps at Mrs Han's glasshouse, eight in all, each at a pane of its own.
// Your palm, turned toward the man who throws, stops his lamp (catching it does too) and that pane fills with warm
// light and stays whole; a lamp that gets through breaks it, for as long as you are in the street. The tins are
// empty inside 20 s; then one throw sits each of them down.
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
const pane = (column, row) => ({ column, row, z: 16 + (column + .5) * WIDE, y: 1.15 + (row + .5) * TALL })
const PANES = [[pane(10, 1), pane(12, 1), pane(9, 0), pane(11, 0)], [pane(3, 1), pane(1, 1), pane(4, 0), pane(2, 2)]]
// When each man starts his swing, and which man. The first is the far one: the near one is still walking up.
const THROWS = [[1, 1], [3.1, 0], [4.9, 1], [6.7, 0], [8.5, 1], [10.2, 0], [11.9, 1], [13.4, 0]]
const EMPTY_BY = 18.5 // whatever held them up, the line on screen changes by now

export function create(ctx) {
  const { crew, beacon, sound, flash, camera, stage } = ctx
  const tone = beacon?.color.clone()
  // The glass itself shows what happens to it (places-art/orchid-row.js `panes`).
  // Each pane's `how`: unset while nothing has happened to it, then 'kept' or 'lost' for good.
  const holes = PANES.map((side, s) => side.map((p, i) => {
    const at = (s * 4 + i) * 4
    panes.set([p.column, p.row, 0, 0], at)
    return { ...p, at, how: '' }
  }))
  const warn = (h, level) => { if (!h.how) panes[h.at + 2] = level }
  const shards = Array.from({ length: 18 }, (_, i) => {
    // slivers, not tiles
    const m = new Mesh(new CircleGeometry(.09 + (i % 4) * .045, 3).scale(1, .4, 1), new MeshBasicMaterial({ color: i % 4 ? 0x4f8a76 : 0xbfffe0 }))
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
  let broken = 0, saved = 0, pleaded = false, told = false, emptied = 0, done = 0, hurtAt = -9, savedAt = -9
  let hurt = null, lit = null
  // The glass counts from here: age above zero is broken, below zero is saved (the shader tells them apart).
  const settle = (h, how) => {
    h.how = how
    panes[h.at + 2] = 0
    panes[h.at + 3] = how === 'lost' ? .001 : -.001
  }
  const save = h => {
    saved++
    sound.ting?.(Math.min(1, saved / 6))
    if (!h || h.how) return
    settle(h, 'kept')
    savedAt = t
    lit = h
  }
  const smash = h => {
    if (!h || h.how) return
    settle(h, 'lost')
    broken++
    hurtAt = t
    hurt = h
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
    get saved() { return saved },
    update(dt, { events, crewEvents }) {
      t += dt
      if (t > .3 && t - dt <= .3) ctx.say(LINES.o2)
      // Turns.
      if (!emptied && next < THROWS.length && t >= THROWS[next][0] && !swings[THROWS[next][1]]) {
        const s = THROWS[next++][1], m = find(ids[s]), h = holes[s][used[s]++]
        if (m && h) {
          crew.tune(m.id, { aim: [WALL - .05, h.y, h.z] })
          m.cool = 0
          swings[s] = { h, wound: false }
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
            flying.push({ side: s, h: swing.h })
            swings[s] = null
            wait(m)
          } else m.cool = 0
        } else if (m.state !== 'recover') wait(m)
      })
      // The pane he means to break warms as he swings, and burns while his lamp is in the air.
      swings.forEach(x => x?.wound && warn(x.h, .6))
      flying.forEach(f => warn(f.h, 1))
      for (const e of crewEvents) {
        const glass = e.type === 'glass', kept = (e.type === 'blocked' || e.type === 'catch') && e.tag === 'glass'
        if (!glass && !kept) continue
        // `glass` and `blocked` say where it was going; a lamp caught is the oldest one in the air.
        const i = e.type === 'catch' ? 0 : Math.max(0, flying.findIndex(f => Math.abs(f.h.z - e.z) < .5))
        const [f] = flying.splice(i, 1)
        if (glass) smash(f?.h)
        else save(f?.h)
      }
      for (const e of events) if (e.type === 'burst' && !emptied && !told) { told = true; ctx.say(LINES.o2) }

      // Their tins are empty: now the light is for them.
      if (!emptied && (next === THROWS.length && !flying.length && !swings[0] && !swings[1] || t > EMPTY_BY)) {
        swings = [null, null]
        ids.map(find).forEach(m => m && wait(m))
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

      // One warm light under whoever is swinging, so you see which side it comes from; a cold one at a break,
      // and a warm one up the pane you saved.
      if (beacon) {
        const m = winding || flying[0] && find(ids[flying[0].side])
        if (t - hurtAt < .5 && hurtAt > savedAt) {
          beacon.color.set(0xbfffe0)
          beacon.position.set(WALL + 1, 2.6, hurt.z)
          beacon.intensity = 40 * (1 - (t - hurtAt) * 2)
        } else if (t - savedAt < .9) {
          beacon.color.set(0xffc070)
          beacon.position.set(WALL + 1, lit.y, lit.z)
          beacon.intensity = 36 * (1 - (t - savedAt) / .9)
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

      api.ghost = !emptied ? saved ? undefined : 'palm' : !done && t - emptied > 4 ? 'open' : undefined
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
