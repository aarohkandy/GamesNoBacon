// The campaign's night rules. Every one is off unless a match asks for it.
import test from 'node:test'
import assert from 'node:assert/strict'
import { callSite, createGame, joinGame, step } from '../shared/game.js'
import { changed } from '../shared/changes.js'
import { sites } from '../shared/arena.js'
import { eyeHeight } from '../shared/physics.js'
import { STARTS, TURNS, AT } from '../shared/starts.js'
import {
  MATCHES, newSave, matchOptions, finishMatch, replayOptions, nightRecord, letter, briefing, broadcastFor
} from '../shared/campaign.js'
import { LOOKS, NIGHT_MAPS, knownLandmark, lookFor } from '../shared/landmarks.js'

const still = { forward: 0, strafe: 0, yaw: 0, pitch: 0 }
// A match gone live with nobody acting: every man stands where he is put.
function live(options) {
  const g = createGame({ seed: 3, ...options })
  while (g.phase === 'buy') step(g, new Map(), 1 / 30)
  for (const p of g.players) p.bot = false
  return g
}
function run(g, seconds, inputs = new Map(), seen = []) {
  let at = g.eventId
  for (let i = 0; i < seconds * 30 && g.phase === 'live'; i++) {
    step(g, inputs, 1 / 30)
    for (const e of g.events) if (e.n > at) { seen.push(e); at = e.n }
  }
  return seen
}
const team = (g, id) => g.players.filter(p => p.team === id)
const hold = (p, more) => new Map([[p.id, { ...still, yaw: p.yaw, ...more }]])
function shoot(g, p, x, y, z, seconds, seen = []) {
  const yaw = Math.atan2(p.x - x, p.z - z), pitch = Math.atan2(y - p.y - eyeHeight(p), Math.hypot(x - p.x, z - p.z))
  for (let i = 0; i < seconds * 30 && g.phase === 'live'; i++) {
    run(g, 1 / 30, new Map([[p.id, { ...still, yaw, pitch, fire: i % 10 === 0, firePressed: i % 10 === 0, seq: g.ticks + 1 }]]), seen)
  }
  return seen
}

test('a quick match has none of the night rules', () => {
  const g = createGame({ map: 'storm' })
  for (const key of ['lastTram', 'escort', 'lamps', 'surrender', 'short']) assert.equal(g[key], false, key)
  assert.equal(g.fund + g.horn, 0)
  assert.equal(g.site, null)
  assert.equal(g.broadcast, null)
})

test('the last tram leaves at twenty seconds once either side needs one more', () => {
  const g = live({ map: 'storm', lastTram: true, wins: 3, foeTeam: 'b' })
  run(g, 25)
  assert.equal(g.tram.moving, false, 'not while nobody can win the night yet')
  g.score.a = 2
  const seen = run(g, 1)
  assert.ok(seen.some(e => e.type === 'tram' && e.scripted))
  assert.equal(g.tram.aboard, true)
  run(g, 7)
  assert.equal(g.tram.shift, 12)
})

test('the avenue lamps come up for six seconds after twenty four, with Abel calling first', () => {
  const g = live({ map: 'storm', lamps: true, mask: 8, foeTeam: 'b' })
  const dark = () => changed(g.city.mask, 'storm', 'fusebox')
  const seen = run(g, 21)
  assert.ok(dark() && !seen.some(e => e.name === 'Abel'))
  run(g, 1.5, new Map(), seen)
  assert.ok(dark() && seen.some(e => e.name === 'Abel'), 'warned while still dark')
  run(g, 3, new Map(), seen)
  assert.ok(!dark() && g.city.lamps.lit)
  run(g, 6, new Map(), seen)
  assert.ok(dark())
  assert.equal(seen.filter(e => e.name === 'Abel').length, 1)
})

test('the jetty night has one site and a horn', () => {
  const g = live({ map: 'cape', site: 'A', horn: 20, live: 60, foeTeam: 'a' })
  const man = team(g, 'a')[0], home = team(g, 'b')[0]
  Object.assign(man, { x: 24, z: -12 })
  run(g, 4, hold(man, { interact: true }))
  assert.equal(g.device, null, 'nothing goes up at B')
  home.bot = false
  assert.equal(callSite({ ...g, phase: 'live' }, home, 'B'), false)
  const seen = run(g, 37)
  assert.equal(seen.filter(e => e.type === 'horn').length, 1)
})

test('on the bond night nobody is paid and the open door pays every striker once', () => {
  const g = live({ map: 'cape', fund: 1500, money: 2400, foeTeam: 'b' })
  const man = team(g, 'a')[0], before = team(g, 'a').map(p => p.money), them = team(g, 'b')[0].money
  Object.assign(man, { x: -22.2, z: 9 })
  const seen = shoot(g, man, -22.2, .7, 5.1, 2)
  assert.ok(changed(g.city.mask, 'cape', 'bond'))
  assert.deepEqual(team(g, 'a').map(p => p.money), before.map(m => m + 1500))
  assert.equal(team(g, 'b')[0].money, them)
  assert.equal(seen.filter(e => e.type === 'fund').length, 1)
  for (const p of team(g, 'b')) p.alive = false
  const money = man.money
  run(g, 1)
  assert.equal(man.money, money, 'no pay for the round')
})

function lastSoldier() {
  const g = live({ map: 'ridge', surrender: true, short: true, foeTeam: 'a', wins: 4 })
  const [man, ...rest] = team(g, 'a')
  for (const p of rest) p.alive = false
  man.bot = true
  // Out at the first site: a man still at the train has nowhere to walk.
  Object.assign(man, { x: sites[0].x, z: sites[0].z })
  return { g, man }
}

test('the last soldier walks home if nobody shoots him', () => {
  const { g, man } = lastSoldier()
  assert.equal(man.reserve, man.ammo, 'one spare magazine')
  const seen = run(g, 1)
  assert.equal(g.leaving.id, man.id)
  assert.ok(seen.some(e => e.type === 'say' && e.id === man.id && e.team === 'b' && e.text === "Don't shoot. I'm going."))
  assert.equal(man.action, 'Going home')
  run(g, 21, new Map(), seen)
  assert.equal(g.reason, 'They went home')
  assert.equal(g.winner, 'b')
  assert.equal(g.night.home, 1)
  assert.equal(g.night.shot, 0)
  assert.ok(!seen.some(e => e.type === 'shot' && e.id === man.id))
})

test('shooting the soldier who asked to go wins the round too, and is counted', () => {
  const { g, man } = lastSoldier()
  run(g, .5)
  man.hp = 1
  const me = team(g, 'b')[0]
  Object.assign(me, { x: man.x, z: man.z - 3, y: man.y })
  shoot(g, me, man.x, man.y + 1, man.z, 2)
  assert.equal(g.winner, 'b')
  assert.equal(g.night.shot, 1)
  assert.equal(g.night.home, 0)
})

test('on Monday the others never set the wire while the man in the seat is alive', () => {
  const g = live({ map: 'storm', escort: true, foeTeam: 'b' })
  const [me, mate] = team(g, 'a')
  Object.assign(mate, { x: -23, z: -10, bot: true })
  for (const p of team(g, 'b').slice(1)) p.alive = false
  run(g, 5)
  assert.ok(me.alive)
  assert.equal(g.device, null)
})

test('the broadcast goes out in parts with the signal, and a cut stops it', () => {
  const g = live({ map: 'storm', broadcast: ['ONE.', 'TWO.', 'THREE.'], foeTeam: 'b' })
  const man = team(g, 'a')[0], cutter = team(g, 'b')[0]
  Object.assign(man, { x: -23, z: -10 })
  const seen = run(g, 3.5, hold(man, { interact: true }))
  assert.ok(g.device)
  Object.assign(man, { x: 0, z: 30 })
  Object.assign(cutter, { x: g.device.x + 1, z: g.device.z })
  run(g, 10, hold(cutter, { interact: true }), seen)
  assert.equal(g.reason, 'Signal unlinked')
  const air = seen.filter(e => e.type === 'broadcast')
  assert.deepEqual(air.map(e => e.cut ? 'cut' : e.part), [1, 2, 'cut'])
  assert.equal(g.night.air, 2)
})

// A finished night as the browser sees it.
const state = (options, winner, more = {}) => ({
  winner, city: { mask: options.mask }, tram: { activatedBy: null }, ledger: [], players: [], reason: 'Time expired',
  night: { wire: 0, cut: 0, cleared: 2, time: 1, home: 0, shot: 0, air: 0 }, ...more
})

test('a letter never reports a wire that did not go up', () => {
  for (let i = 0; i < MATCHES.length; i++) {
    const options = matchOptions({ ...newSave(), match: i })
    const night = nightRecord(options, state(options, options.team, { night: { wire: 0, cut: 0, cleared: 3 } }))
    const text = letter(i, night).join(' ')
    assert.doesNotMatch(text, /WIRE HELD|WIRE SENT|WIRE UP|WIRE WENT UP|HEARD IT/, MATCHES[i].day)
  }
})

test('a lost night leaves its last mark, and the scripted twists are not marks', () => {
  const save = { ...newSave(), match: 2 }
  const options = matchOptions(save)
  const ledger = [{ round: 1, name: 'Kite', change: 'crane' }, { round: 2, name: 'Osei', change: 'chandlery' }]
  const lost = finishMatch(save, state(options, options.foeTeam, { ledger, city: { mask: options.mask | 4 | 2 } }))
  assert.deepEqual(lost.changes.map(c => c.id), ['chandlery'])
  assert.equal(matchOptions(lost).mask & 6, 2)
  const won = finishMatch(save, state(options, options.team, { ledger: [], city: { mask: options.mask } }))
  assert.deepEqual(won.changes, [], 'the pulled fuses are the story, not a mark')
})

test('Davy Rue gives his place to Nan Rue for a night after three falls', () => {
  const save = { ...newSave(), match: 2 }
  const options = matchOptions(save)
  assert.equal(options.mate, 'Davy Rue')
  const after = finishMatch(save, state(options, options.team, { players: [{ name: 'Davy Rue', deaths: 3, kills: 1 }] }))
  assert.equal(matchOptions(after).mate, 'Nan Rue')
  assert.ok(briefing(after).some(line => line.includes('NAN RUE')))
  const game = createGame(matchOptions(after))
  assert.equal(game.players.filter(p => p.name === 'Nan Rue').length, 1)
})

test('after Sunday a night replays in the city as it stands and leaves the week alone', () => {
  const save = { ...newSave(), match: MATCHES.length, maskByMap: { storm: 4 }, won: Array(7).fill(true), nights: [{ tram: true }] }
  const options = replayOptions(save, 2)
  assert.equal(options.mask, 4 | 8 | 16)
  assert.equal(finishMatch(save, state(options, options.team)), save)
  assert.equal(broadcastFor(save).length, 3)
})

test('each night has its own landmark, and a quick match a fixed set', () => {
  assert.deepEqual(NIGHT_MAPS, MATCHES.map(m => m.map))
  assert.deepEqual(createGame({ map: 'storm' }).landmarks, ['big-banner'])
  assert.deepEqual(createGame({ map: 'cape' }).landmarks, ['red-eight'])
  assert.deepEqual(createGame({ map: 'ridge' }).landmarks, ['mail-plane'])
  const save = newSave()
  for (let i = 0; i < MATCHES.length; i++) {
    const options = matchOptions({ ...save, match: i })
    assert.ok(options.landmarks.length && options.landmarks.every(knownLandmark), MATCHES[i].day)
    assert.deepEqual(createGame(options).landmarks, options.landmarks)
    assert.deepEqual(replayOptions({ ...save, match: 7 }, i).landmarks, options.landmarks)
  }
  assert.deepEqual(matchOptions(save).landmarks, ['searchlight'])
  assert.ok(!knownLandmark('crane') && !knownLandmark(3))
})

test('a person starts each round looking at the night\'s landmark, from his own side', () => {
  const nights = MATCHES.map((_, i) => matchOptions({ ...newSave(), match: i }))
  const quick = ['storm', 'cape', 'ridge'].flatMap(map => ['a', 'b'].map(team => ({ map, team })))
  for (const { team, ...options } of [...nights, ...quick]) {
    const g = createGame(options)
    const man = joinGame(g, { team })
    const squad = g.players.filter(p => p.team === team)
    const looked = () => {
      const turn = g.turn % TURNS
      if (!turn) {
        const [yaw, pitch] = lookFor(g.landmarks, team, g.round)
        assert.equal(man.yaw, yaw, g.landmarks[0])
        assert.equal(man.pitch, pitch)
      } else {
        // A later start (starts.js) looks from where it stands; only when no place on it sees the
        // thing (starts.test.js) does a man face the start's own way.
        const [x, z] = AT[g.landmarks[0]]
        const toward = man.yaw === Math.atan2(man.x - x, man.z - z) && man.pitch === .09
        assert.ok(toward || (man.yaw === STARTS[g.map][team][turn].seats[0].yaw && man.pitch === 0), g.landmarks[0])
      }
      assert.equal(new Set(squad.map(p => p.x + ',' + p.z)).size, 5, 'no two on one spot, ' + g.landmarks[0])
    }
    looked()
    man.yaw = 1
    man.alive = false
    g.phase = 'end'
    g.remaining = .01
    step(g, new Map(), 1 / 60)
    assert.equal(g.round, 2)
    looked()
  }
})

test('only the look that opens a night may lift the eyes far, and it is gone by round two', () => {
  for (const [id, row] of Object.entries(LOOKS)) {
    for (const team of ['a', 'b']) {
      if (row[team]) assert.ok(row[team][1] > 0 && row[team][1] <= .09, id)
      if (row.first?.[team]) assert.ok(row.first[team][1] > 0 && row.first[team][1] <= .45, id)
    }
  }
  const friday = matchOptions({ ...newSave(), match: 4 })
  assert.deepEqual(lookFor(friday.landmarks, 'a', 1), [0, .42])
  assert.deepEqual(lookFor(friday.landmarks, 'a', 2), [0, .09])
  // A page reloaded in mid-night starts the night again; a seat taken back later does not.
  for (const [round, pitch] of [[1, .42], [3, .09]]) {
    const g = createGame(friday)
    g.round = round
    assert.equal(joinGame(g, { team: 'a' }).pitch, pitch)
  }
})
