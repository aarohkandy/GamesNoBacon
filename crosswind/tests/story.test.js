import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { OPENINGS, LENGTH, MORNING, CAST, flight, tramAt, story } from '../client/story.js'
import * as Morning from '../client/nights/Morning.js'
import { TRAM } from '../client/nights/Tuesday.js'
import { FALL } from '../client/nights/Sunday.js'
import { MATCHES, VERDICTS, newSave } from '../shared/campaign.js'
import { NIGHTS, QUICK_LANDMARKS, lookFor } from '../shared/landmarks.js'
import * as storm from '../shared/storm.js'
import * as cape from '../shared/cape.js'
import * as ridge from '../shared/ridge.js'

const MAPS = { storm, cape, ridge }
const pose = () => ({ position: new THREE.Vector3(), yaw: 0, pitch: 0, fov: 0 })
const inside = (boxes, p, margin) => boxes.find(b => Math.abs(p.x - b.x) < b.w / 2 + margin && Math.abs(p.z - b.z) < b.d / 2 + margin &&
  p.y > (b.y ?? 0) - margin && p.y < (b.y ?? 0) + b.h + margin)

// Every start a player can open a night on: the side's first place, or the one LOOKS moves him to.
function starts(map, ids, team) {
  // Round 1's look: where the server has turned him as the shot comes down.
  const look = lookFor(ids, team, 1), spawn = MAPS[map].spawns[team][look?.[2] ?? 0]
  return { x: spawn.x, z: spawn.z, yaw: look?.[0] ?? spawn.yaw, pitch: look?.[1] ?? 0 }
}
const openings = () => [
  ...MATCHES.map((m, i) => ({ name: m.day, map: m.map, shot: OPENINGS[m.day], length: LENGTH.night, at: starts(m.map, NIGHTS[i], m.side === 'attack' ? 'a' : 'b') })),
  ...Object.entries(QUICK_LANDMARKS).flatMap(([map, ids]) => ['a', 'b'].map(team =>
    ({ name: 'quick ' + map + ' ' + team, map, shot: OPENINGS.quick[map][team], length: LENGTH.quick, at: starts(map, ids, team) })))
]

test('every night and every quick map has an opening that ends exactly in the player\'s eyes', () => {
  for (const { name, shot, length, at } of openings()) {
    assert.ok(shot, name)
    const eye = { position: new THREE.Vector3(at.x, 1.55, at.z), yaw: at.yaw, pitch: at.pitch, fov: 70 }
    const out = flight(shot, eye, length[0], length, pose())
    assert.deepEqual([...out.position.toArray(), out.yaw, out.pitch, out.fov], [at.x, 1.55, at.z, at.yaw, at.pitch, 70], name)
    // And it arrives there without a jump.
    const before = flight(shot, eye, length[0] - 1 / 60, length, pose())
    assert.ok(before.position.distanceTo(eye.position) < .05, name + ' jumps at the end')
    assert.ok(Math.abs(before.fov - 70) < .2, name)
  }
})

test('no opening flies through a wall, a crate or the ground', () => {
  for (const { name, map, shot, length, at } of openings()) {
    const eye = { position: new THREE.Vector3(at.x, 1.55, at.z), yaw: at.yaw, pitch: at.pitch, fov: 70 }
    let last
    for (let k = 0; k <= length[0]; k += 1 / 60) {
      const { position } = flight(shot, eye, k, length, pose())
      assert.ok(position.y > .6, `${name} at ${k.toFixed(2)} s is under the ground`)
      const hit = inside(MAPS[map].boxes.filter(b => b.kind !== 'edge'), position, .12)
      assert.ok(!hit, `${name} at ${k.toFixed(2)} s is inside a ${hit?.kind} at ${position.toArray().map(n => n.toFixed(1))}`)
      if (last) assert.ok(position.distanceTo(last) < .9, `${name} moves ${position.distanceTo(last).toFixed(1)} m in one frame`)
      last = position.clone()
    }
  }
})

// The shared data says which way the player is turned to see the night's thing (LOOKS), and two
// night files say where theirs stands. A moved landmark fails here by the night's name.
test('every opening is aimed at its night\'s landmark', () => {
  const turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))
  const bearing = (from, x, z) => Math.atan2(from.x - x, from.z - z)
  for (const { name, shot, at } of openings()) {
    const off = turn(bearing(at, shot.at[0], shot.at[2]), at.yaw)
    assert.ok(off < .6, `${name}: the shot looks ${off.toFixed(2)} rad away from where the player is turned. Has its landmark moved?`)
  }
  for (const [name, mark] of [['Tuesday', TRAM], ['Sunday', FALL]]) {
    assert.ok(mark, name + ': its night file no longer says where the landmark is')
    for (const [x, y, z] of [OPENINGS[name].from, OPENINGS[name].to]) {
      const camera = new THREE.PerspectiveCamera(OPENINGS[name].fov, 16 / 9)
      camera.position.set(x, y, z)
      camera.lookAt(...OPENINGS[name].at)
      camera.updateMatrixWorld()
      const seen = new THREE.Vector3(mark.x, mark.y, mark.z).project(camera)
      assert.ok(Math.abs(seen.x) < .9 && Math.abs(seen.y) < .9 && seen.z < 1,
        `${name}: its landmark at ${[mark.x, mark.y, mark.z]} is out of the frame (${seen.x.toFixed(2)}, ${seen.y.toFixed(2)}). Aim OPENINGS.${name} again.`)
    }
  }
})

test('the morning is 20 to 30 seconds, can be skipped after 2, and the letter fits in it', () => {
  assert.ok(MORNING.length >= 20 && MORNING.length <= 30 && MORNING.skip === 2)
  const lines = Math.max(...Object.values(VERDICTS).map(v => v.lines.length))
  const times = MORNING.letter, first = times[0]
  assert.equal(times.length, lines + 1, 'one time for each line and one for the name')
  assert.ok(times.at(-1) + 1.5 <= MORNING.length, 'the signature is not left up long enough')
  // Room for each recorded line (the longest of the two endings) before the next one starts.
  for (const [i, long] of [3.3, 2.1, 2.5].entries()) assert.ok(times[i + 1] - times[i] >= Math.min(long, 2.4), 'line ' + (i + 1) + ' is cut off')
  for (const shots of [MORNING.won, MORNING.settled, MORNING.lost]) {
    assert.ok(shots.length >= 3 && shots.length <= 4)
    for (const [i, shot] of shots.entries()) {
      const long = (shots[i + 1]?.t ?? MORNING.length) - shot.t
      assert.ok(long >= 4.5 && long <= 11, 'shot ' + i + ' is ' + long + ' s')
    }
    // The letter is typed over the last one.
    assert.ok(first >= shots.at(-1).t)
  }
})

test('tram 17 and the people of the morning keep clear of the walls', () => {
  const solid = storm.boxes.filter(b => b.kind !== 'tram')
  for (let t = 0; t <= MORNING.length; t += .25) {
    const z = tramAt(t)
    for (const x of [-1.63, -.3, 1.03]) for (const along of [-5.3, 0, 5.3]) assert.ok(!inside(solid, { x, y: 1, z: z + along }, 0), `tram at ${t} s`)
  }
  for (const list of Object.values(CAST)) for (const c of list.filter(c => !c.ride)) {
    const [tx, tz] = c.walk ?? c.at
    for (let k = 0; k <= 1; k += .05) {
      const spot = { x: c.at[0] + (tx - c.at[0]) * k, y: 1, z: c.at[1] + (tz - c.at[1]) * k }
      assert.ok(!inside(storm.boxes, spot, .15), 'a man at ' + c.at + ' walks into something at ' + [spot.x.toFixed(1), spot.z.toFixed(1)])
    }
  }
})

test('there is no morning away from Blackwater, and only one a week', () => {
  let done = 0
  story.morning(newSave(), () => done++)   // a test's map is not the storm map
  story.morning({ ...newSave(), morning: true }, () => done++)
  assert.equal(done, 2)
  assert.equal(story.running, false)
})

test('the morning\'s own scenery stays within 40,000 triangles and 10 draws', () => {
  const card = () => new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial())
  const { group, update, shown } = Morning.build({ b: { find: () => null }, card })
  let triangles = 0, draws = 0
  group.traverse(o => {
    if (!o.isMesh) return
    draws++
    triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1)
  })
  assert.ok(draws <= 10 && triangles <= 40000, draws + ' draws, ' + triangles + ' triangles')
  console.log('morning scenery:', draws, 'draws,', triangles, 'triangles')
  shown(true)
  update(1, { morning: { t: 1, won: false, tram: null } })
  update(1, null)
  shown(false)
})
