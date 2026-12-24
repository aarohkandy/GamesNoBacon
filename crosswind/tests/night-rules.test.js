import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, joinGame, step } from '../shared/game.js'
import { matchOptions, newSave } from '../shared/campaign.js'
import { BOY, STRANDS, LET_GO, HUSH, FLARE, WINCH, BOYS, CRATE, CLOCK, deedView, deedStart, deedIgnores } from '../shared/night-rules.js'

// A story night, live, with the man in the seat.
function night(match, seed = 3) {
  const options = matchOptions({ ...newSave(), match })
  const g = createGame({ ...options, seed })
  const man = joinGame(g, { team: options.team, name: 'Seat' })
  while (g.phase !== 'live') step(g, new Map(), 1 / 30)
  return { g, man }
}
// Run `seconds` with the man's hands as given; `calm` keeps everyone from dying meanwhile.
function run(g, man, seconds, input = {}, calm = true) {
  for (let t = 0; t < seconds && g.phase === 'live'; t += 1 / 30) {
    if (calm) for (const p of g.players) if (p.alive) p.hp = Math.max(p.hp, 60), p.trigger = false, p.cooldown = 1
    step(g, new Map([[man.id, { yaw: man.yaw, pitch: 0, forward: 0, strafe: 0, ...input }]]), 1 / 30)
  }
}

test('a quick match has no rule', () => {
  const g = createGame({ map: 'storm', seed: 1 })
  assert.equal(g.deed, null)
  assert.equal(deedView(g, 'a'), undefined)
})

test('a flare shoots the man who runs and leaves the man who stands, and never kills', () => {
  for (const [forward, hurt] of [[1, true], [0, false]]) {
    const { g, man } = night(3)
    // Alone in the open, the others nowhere near.
    for (const p of g.players) if (p !== man) p.alive = p.team !== man.team
    for (const p of g.players) if (p.team !== man.team) Object.assign(p, { x: 30, z: 30 })
    Object.assign(man, { x: 0, z: 28, yaw: 0 })
    const tick = () => {
      for (const p of g.players) if (p !== man) p.cooldown = 1
      man.z = 8
      man.x = 0
      step(g, new Map([[man.id, { yaw: 0, pitch: 0, forward, strafe: 0 }]]), 1 / 30)
    }
    while (g.time - g.liveAt < FLARE.first + FLARE.lit) tick()
    assert.equal(man.hp < 100, hurt, 'forward ' + forward)
    assert.ok(man.hp >= FLARE.floor && man.alive)
  }
})

test('our men stand still under the flare', () => {
  const { g, man } = night(3)
  run(g, man, FLARE.first + 1)
  assert.equal(g.deed.phase, 'lit')
  const moving = g.players.filter(p => p.team === man.team && p.alive && p.bot && Math.hypot(p.vx, p.vz) > FLARE.speed)
  assert.equal(moving.length, 0, moving.map(p => p.name).join())
})

// The balloon's night with the man in the seat standing at the winch. `seen` is every event since.
function winch() {
  const made = night(2)
  const { g, man } = made
  let last = g.eventId
  const seen = []
  const hold = (seconds, interact = true) => {
    for (let t = 0; t < seconds - 1e-6; t += 1 / 30) {
      run(g, man, 1 / 30, { interact })
      seen.push(...g.events.filter(e => e.n > last && ['strand', 'spared', 'cable'].includes(e.type)))
      last = g.eventId
    }
  }
  Object.assign(man, { x: WINCH.x, z: WINCH.z, y: 0 })
  return { g, man, seen, hold, types: () => seen.map(e => e.type + (e.part ?? '')).join() }
}
// End this round and stand at the winch in the next.
function again({ g, man }) {
  const round = g.round
  for (const p of g.players) if (p.team !== man.team) p.alive = false
  while (g.round === round || g.phase !== 'live') step(g, new Map(), 1 / 30)
  Object.assign(man, { x: WINCH.x, z: WINCH.z, y: 0 })
}

test('the balloon lights the avenue until its cable is cut, a strand at 1, 2 and 5 seconds', () => {
  assert.equal(BOY, true)
  const at = winch(), { g, man, hold } = at
  hold(.2, false)
  assert.equal(g.city.lamps.lit, true)
  assert.equal(man.action, 'Cut the balloon cable')
  assert.deepEqual([g.deed.boy, g.deed.strands, g.deed.strandAt, g.deed.spared, g.deed.cut], [true, 0, null, null, null])
  for (const [n, seconds] of STRANDS.entries()) {
    // .2 s with the hands still off, then up to .1 short of this strand and .1 past it.
    hold(seconds - (n ? STRANDS[n - 1] + .1 : 0) - .1)
    assert.equal(g.deed.strands, n)
    hold(.2)
    assert.equal(g.deed.strands, n + 1)
    assert.ok(Math.abs(g.deed.strandAt - g.liveAt - .2 - seconds) < .15)
    assert.equal(deedView(g, 'a').marks.length, 0)
    assert.equal(deedView(g, 'a').line, null, 'no words while he is there')
  }
  assert.equal(at.types(), 'strand1,strand2,strand3,cable')
  assert.equal(at.seen.at(-1).boy, true)
  assert.ok(at.seen.every((e, i) => !i || e.n > at.seen[i - 1].n), 'events stay numbered')
  assert.ok(g.deed.cut != null)
  assert.equal(g.boyGone, true)
  assert.equal(g.boySpared, undefined)
  assert.equal(g.city.lamps.lit, false)
  hold(WINCH.period, false)
  assert.equal(g.city.lamps.lit, false)
})

test('both sides hold their fire while he goes up', () => {
  const { g, man, hold } = winch()
  hold(STRANDS.at(-1) + .1)
  const foe = g.players.find(p => p.team !== man.team && p.alive)
  assert.ok(deedIgnores(g, man, foe) && deedIgnores(g, foe, man))
  const shots = () => g.events.filter(e => e.type === 'shot' && e.id !== man.id && e.time > g.deed.cut + .1).length
  for (let t = 0; t < HUSH - .5; t += 1 / 30) step(g, new Map(), 1 / 30)
  assert.equal(shots(), 0)
  for (let t = 0; t < 1; t += 1 / 30) step(g, new Map(), 1 / 30)
  assert.ok(!deedIgnores(g, man, foe))
})

test('cut once, and later rounds fly an empty basket', () => {
  const at = winch(), { g, hold } = at
  hold(STRANDS.at(-1) + .1)
  again(at)
  assert.deepEqual([g.deed.boy, g.deed.strands, g.deed.cut, g.boyGone], [false, 0, null, true])
  at.seen.length = 0
  hold(WINCH.seconds + .1)
  assert.equal(at.types(), 'cable')
  assert.equal(at.seen[0].boy, false)
  assert.ok(!deedIgnores(g, at.man, g.players.find(p => p.team !== at.man.team)))
  assert.equal(deedView(g, 'a').line, 'THE BALLOON IS AWAY. THE AVENUE IS DARK')
})

test('let go and he stays: spared once, the strands stay parted, and he is there next round', () => {
  const at = winch(), { g, hold } = at
  hold(3)
  hold(LET_GO.asked - .2, false)
  assert.equal(g.deed.spared, null, 'a slip of the thumb')
  hold(.4, false)
  assert.ok(g.deed.spared != null)
  assert.equal(g.boySpared, true)
  assert.equal(g.deed.strands, 2)
  assert.equal(deedView(g, 'a').hand, undefined)
  // Back on it: the last strand takes its full three seconds.
  hold(STRANDS[2] - STRANDS[1] - .2)
  assert.equal(g.deed.cut, null)
  hold(.3)
  assert.ok(g.deed.cut != null)
  assert.equal(at.types(), 'strand1,strand2,spared,strand3,cable')
  assert.deepEqual([g.boyGone, g.boySpared], [true, undefined])
})

test('a spared boy is aboard again, and a tap on the cable spares nobody', () => {
  const at = winch(), { g, hold } = at
  hold(2.5)
  hold(1, false)
  again(at)
  assert.deepEqual([g.deed.boy, g.deed.strands, g.deed.spared, g.boySpared], [true, 0, null, true])
  at.seen.length = 0
  hold(.5)
  hold(LET_GO.early + .5, false)
  assert.equal(at.types(), '')
  hold(1.2)
  hold(LET_GO.early - .5, false)
  assert.equal(g.deed.spared, null, 'he has not asked yet')
  hold(1, false)
  assert.ok(g.deed.spared != null, 'walked away from him')
})

test('a man shot off the cable chose nothing', () => {
  const at = winch(), { g, man, hold } = at
  hold(2.5)
  man.alive = false
  for (let t = 0; t < 1; t += 1 / 30) step(g, new Map(), 1 / 30)
  assert.equal(g.deed.spared, null)
  assert.equal(g.boySpared, undefined)
  assert.equal(g.deed.strands, 2)
})

test('no bot of ours cuts him loose for the man in the seat', () => {
  const { g, man } = night(2)
  Object.assign(man, { x: 30, z: 30 })
  run(g, man, 45)
  assert.equal(g.deed.cut, null)
  assert.equal(g.deed.strands, 0)
})

test('the balance script, who is the man in the seat, does cut', () => {
  const { g, man } = night(2)
  Object.assign(man, { bot: true, level: 4, x: WINCH.x, z: WINCH.z, y: 0 })
  run(g, man, 60)
  assert.equal(g.boyGone, true)
})

test('without the boy it is the night as it was: 3 seconds, bots that cut, nothing new', () => {
  const at = winch(), { g, man, hold } = at
  g.boy = false
  deedStart(g)
  assert.deepEqual(Object.keys(g.deed), ['rule', 'line', 'marks', 'cut'])
  hold(.2, false)
  hold(WINCH.seconds - .2)
  assert.equal(g.deed.cut, null)
  hold(.4)
  assert.equal(at.types(), 'cable')
  assert.equal('boy' in at.seen[0], false)
  assert.deepEqual([g.boyGone, g.boySpared], [undefined, undefined])
  assert.equal(deedView(g, 'a').line, 'THE BALLOON IS AWAY. THE AVENUE IS DARK')
  assert.equal(deedView(g, 'a').strands, undefined)
  assert.ok(!deedIgnores(g, man, g.players.find(p => p.team !== man.team)))
  // One of ours is sent to it because the man in the seat leaves it standing. Not with him aboard.
  for (const boy of [false, true]) {
    const bots = night(2)
    bots.g.boy = boy
    deedStart(bots.g)
    Object.assign(bots.man, { x: 30, z: 30 })
    for (let t = 0; t < 20; t += 1 / 30) {
      for (const p of bots.g.players) if (p.bot && p.team === bots.man.team) Object.assign(p, { x: WINCH.x, z: WINCH.z - 1, y: 0 })
      run(bots.g, bots.man, 1 / 30)
    }
    assert.equal(bots.g.deed.cut != null, !boy, 'boy ' + boy)
  }
})

test('a boy sent home walks, is out of the round and is not dead', () => {
  const { g, man } = night(5)
  const boy = g.players.find(p => p.id === g.deed.boys[0].id)
  run(g, man, 1)
  assert.deepEqual([boy.x, boy.z], BOYS.at[0], 'he waits')
  Object.assign(man, { x: boy.x, z: boy.z - 2, y: 0 })
  run(g, man, .1)
  assert.equal(man.action, 'Tell him to go home')
  run(g, man, BOYS.seconds + .2, { interact: true })
  assert.equal(g.deed.boys[0].state, 'going')
  run(g, man, BOYS.walk + .5)
  assert.equal(boy.alive, false)
  assert.equal(boy.deaths, 0)
  assert.equal(g.night.home, 1)
})

test('the whistle turns the boys nobody went to', () => {
  const { g, man } = night(5)
  // Nobody of ours goes either.
  for (const p of g.players) if (p.team === man.team && p !== man) p.alive = false
  run(g, man, BOYS.patience + 1)
  assert.ok(g.deed.boys.every(b => b.state === 'turned'))
  assert.equal(deedView(g, man.team).marks.length, 0)
})

test('running through the water rings and is heard; walking is not', () => {
  for (const walk of [false, true]) {
    const { g, man } = night(1)
    for (const p of g.players) if (p !== man) p.alive = false
    g.players.find(p => p.team !== man.team).alive = true
    // Up Clock Avenue, where nothing is in the way for a second and more.
    Object.assign(man, { x: 0, z: 14, yaw: 0 })
    for (let i = 0; i < 45; i++) {
      for (const p of g.players) if (p !== man) p.x = 30, p.z = 30, p.cooldown = 1
      step(g, new Map([[man.id, { yaw: 0, pitch: 0, forward: 1, strafe: 0, walk }]]), 1 / 60)
    }
    assert.equal(!!g.deed.heard[man.id], !walk)
    assert.equal(deedView(g, man.team).rings.some(r => r.mine), !walk)
    assert.equal(deedView(g, man.team).heard, undefined, 'who heard whom stays with the server')
  }
})

test('the crate lands, and the side that opens it takes long guns', () => {
  const { g, man } = night(4)
  run(g, man, .2)
  for (const p of g.players) if (p !== man) p.alive = p.team === man.team
  g.players.find(p => p.team !== man.team).alive = true
  Object.assign(man, { x: CRATE.x + 1, z: CRATE.z, y: 0 })
  for (const p of g.players) if (p !== man) Object.assign(p, { x: 30, z: p.team === man.team ? 30 : -30 })
  assert.ok(g.deed.height > 0)
  run(g, man, CRATE.lands)
  assert.equal(man.action, 'Break open the crate')
  run(g, man, CRATE.seconds + .2, { interact: true })
  assert.equal(g.deed.taken.team, man.team)
  // Better than the Relief Carbine everyone already carries tonight; the mates keep theirs.
  assert.equal(man.gun, 'prism')
  assert.equal(man.armor, 100)
  const mate = g.players.find(p => p !== man && p.team === man.team && p.alive)
  assert.deepEqual([mate.gun, mate.armor], ['vector', 100])
})

test('the clock moves the only set that can send', () => {
  const { g, man } = night(6)
  const first = g.site
  assert.ok(['A', 'B'].includes(first))
  run(g, man, CLOCK.every + .2)
  assert.notEqual(g.site, first)
})
