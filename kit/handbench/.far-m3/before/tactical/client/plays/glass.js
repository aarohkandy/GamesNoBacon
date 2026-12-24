// Orchid Row, stop 1: two men sling lit lamps at Mrs Han's glasshouse. Your palm, turned toward the man who
// throws, stops his lamp; catching it does too. Every lamp that gets through leaves a black hole in her glass,
// for as long as you are in the street. When their tins are empty one throw sits each of them down.
import { CircleGeometry, Group, Mesh, MeshBasicMaterial } from 'three'
import { LINES } from '../places.js'

export const at = { place: 'orchid-row', stop: 0, deed: false }

const MEN = [[-35, 23.8], [-34.8, 19.3]]
// The street wall of the glasshouse (places-art/orchid-row.js): panes .7333 wide from z 16, 1.1 tall from y 1.15.
const WALL = -37.11, WIDE = 11 / 15, TALL = 1.1
const pane = (column, row) => ({ z: 16 + (column + .5) * WIDE, y: 1.15 + (row + .5) * TALL })
const PANES = [[pane(10, 1), pane(12, 0), pane(9, 0), pane(11, 2)], [pane(3, 1), pane(1, 0), pane(4, 0), pane(2, 2)]]
// When each man starts his swing, and which man: apart at first, then both sides close together.
const THROWS = [[2, 0], [6.5, 1], [11, 0], [15.5, 1], [20, 1], [21.8, 0], [26.5, 0], [28.3, 1], [33, 1], [34.4, 0], [38.5, 0], [39.5, 1]]

// A pane with its middle gone: black, ringed with the broken edge, cracks running to the frame.
function hole(seed) {
  let n = seed * 48271
  const r = () => (n = n * 16807 % 2147483647) / 2147483647
  const group = new Group(), dark = new MeshBasicMaterial({ color: 0x010403 })
  const edge = new MeshBasicMaterial({ color: 0x9fe8c4 }), crack = new MeshBasicMaterial({ color: 0x6fbf9c })
  const points = 13
  const ragged = (grow, material, depth) => {
    const g = new CircleGeometry(1, points), p = g.attributes.position
    let m = seed * 7919
    const rr = () => (m = m * 16807 % 2147483647) / 2147483647
    const reach = Array.from({ length: points }, (_, i) => (i % 2 ? .55 : .82) + rr() * .25)
    for (let i = 1; i <= points + 1; i++) {
      const k = reach[(i - 1) % points] + grow
      p.setXY(i, p.getX(i) * k * WIDE * .46, p.getY(i) * k * TALL * .45)
    }
    const mesh = new Mesh(g, material)
    mesh.position.z = depth
    group.add(mesh)
  }
  ragged(.07, edge, 0)
  ragged(0, dark, .004)
  for (let i = 0; i < 5; i++) {
    const g = new CircleGeometry(1, 3).scale(.34 + r() * .2, .008, 1).translate(.3, 0, 0).rotateZ(i * 1.26 + r())
    group.add(new Mesh(g, crack))
  }
  group.rotation.y = Math.PI / 2
  group.visible = false
  return group
}

export function create(ctx) {
  const { crew, beacon, sound, flash, camera, stage } = ctx
  const tone = beacon?.color.clone()
  const holes = PANES.flatMap((side, s) => side.map((p, i) => {
    const h = hole(s * 4 + i + 3)
    h.position.set(WALL, p.y, p.z)
    stage?.add(h)
    return { ...p, mesh: h, side: s }
  }))
  const shards = Array.from({ length: 14 }, (_, i) => {
    const m = new Mesh(new CircleGeometry(.05 + (i % 4) * .025, 3), new MeshBasicMaterial({ color: 0xbfffe0 }))
    m.visible = false
    stage?.add(m)
    return { mesh: m, vx: 0, vy: 0, vz: 0 }
  })
  const ids = MEN.map(([x, z], s) => ctx.spawn('thrower', x, z, { aim: [WALL - .05, PANES[s][0].y, PANES[s][0].z], tag: 'glass', untouchable: true }))
  const find = id => crew.members().find(m => m.id === id)
  const up = m => m && m.state !== 'stopped' && m.state !== 'lit'
  // A man throws only on his turn (crew.js swings when `cool` runs out).
  const wait = m => { m.cool = 9 }
  ids.map(find).forEach(m => m && wait(m))

  let t = 0, next = 0, flying = [], swings = [null, null], used = [0, 0]
  let broken = 0, saved = 0, pleaded = false, told = false, emptied = 0, done = 0, hurtAt = -9, hurtZ = 0, firstSave = false
  const smash = z => {
    const h = holes.filter(x => !x.mesh.visible).sort((a, b) => Math.abs(a.z - z) - Math.abs(b.z - z))[0]
    if (!h) return
    h.mesh.visible = true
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
          const p = PANES[s][used[s]++ % 4]
          crew.tune(m.id, { aim: [WALL - .05, p.y, p.z] })
          m.cool = 0
          swings[s] = { pane: p, wound: false }
        }
      }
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
        if (!broken) ctx.earn('Window earned. Not one pane broke.')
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

      api.ghost = !emptied ? firstSave ? undefined : 'palm' : !done && t - emptied > 4 ? 'fist' : undefined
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
      if (emptied) return camera ? 'Now throw. Sit them down.' : 'Now click. Sit them down.'
      return camera ? 'Palm toward that lamp.' : 'Right button, on the lamp.'
    },
    // The holes stay until you leave the place.
    dispose() {
      finish()
      for (const x of [...holes, ...shards]) {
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
