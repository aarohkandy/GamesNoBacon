import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, step } from '../shared/game.js'
import { GEAR } from '../shared/gear.js'
import { eyeHeight, traceShot, visible } from '../shared/physics.js'

const dt = 1 / 30
const positions = [
  { map: 'ridge', x: -7.5, z: 23.7, enemyZ: 12 },
  { map: 'storm', x: 13, z: 30.5, enemyZ: 24.7 },
  { map: 'cape', x: -21, z: -15.5, enemyZ: -9.5 }
]

function setup({ map, x, z, enemyZ }, team) {
  const game = createGame({ map, level: 10, seed: 5 })
  const bot = game.players.find(p => p.team === team)
  const enemy = game.players.find(p => p.team !== team)
  for (const p of game.players) p.alive = p === bot || p === enemy
  Object.assign(game, { phase: 'live', remaining: 90 })
  Object.assign(bot, { x, z, yaw: z > enemyZ ? 0 : Math.PI, ammo: 0 })
  Object.assign(enemy, { x, z: enemyZ, yaw: z > enemyZ ? Math.PI : 0, bot: false })
  return { game, bot, enemy }
}

function headRay(enemy, bot) {
  const dx = enemy.x - bot.x, dz = enemy.z - bot.z
  const pitch = Math.atan2(eyeHeight(bot) - eyeHeight(enemy), Math.hypot(dx, dz))
  return traceShot(enemy, [bot], Math.atan2(dx, dz), pitch)
}

for (const position of positions) {
  for (const team of ['a', 'b']) {
    test(`${position.map} ${team} uses the low wall through a full reload and stands back up`, () => {
      const { game, bot, enemy } = setup(position, team)
      assert.ok(headRay(enemy, bot).head, 'standing helmet must start exposed')
      let exposed = 0, loading = 0
      do {
        step(game, new Map(), dt)
        if (!bot.reload) break
        loading++
        if (headRay(enemy, bot).hit) exposed++
      } while (loading < 90)
      assert.equal(loading, Math.ceil(GEAR[bot.gun].reload / dt), 'server completed the Pulse reload')
      assert.equal(exposed, 0, 'the wall must block every ray aimed at the reloading bot')
      assert.ok(bot.ammo > 0)
      step(game, new Map(), dt)
      assert.equal(bot.crouch, false, 'the bot must be free to peek again')
      assert.ok(headRay(enemy, bot).head)
    })
  }
}

test('a hidden opponent moving to either side of the barrier cannot steer a reloading bot', () => {
  function replay(side) {
    const { game, bot, enemy } = setup(positions[1], 'a')
    step(game, new Map(), dt)
    const states = []
    const inputs = new Map([[enemy.id, { walk: true, strafe: side * .4 }]])
    for (let tick = 0; tick < 30; tick++) {
      step(game, inputs, dt)
      assert.ok(!visible(bot.x, bot.z, enemy.x, enemy.z, eyeHeight(bot), eyeHeight(enemy)))
      states.push([bot.x, bot.z, bot.yaw, bot.pitch, bot.crouch, bot.reload])
    }
    assert.ok(Math.abs(enemy.x - bot.x) > 1)
    return states
  }
  assert.deepEqual(replay(-1), replay(1))
})
