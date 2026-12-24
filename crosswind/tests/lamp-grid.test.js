import test from 'node:test'
import assert from 'node:assert/strict'
import { assignCells, lampGrid, roomAt } from '../client/lamp-grid.js'
import { rooms } from '../shared/storm.js'
import { visible } from '../shared/physics.js'

const lamp = (x, z, extra = {}) => ({ x, y: 3, z, color: [10, 5, 2], ...extra })
const cellAt = (x, z) => Math.floor((z + 37.5) / 3) * 25 + Math.floor((x + 37.5) / 3)

test('a lamp reaches the ground round it and no further', () => {
  const { cells } = assignCells([lamp(0, 29)], rooms, visible)
  assert.deepEqual(cells[cellAt(0, 29)], [0])
  assert.deepEqual(cells[cellAt(0, -29)], [])
})

test('a room lamp stays in its room and a street lamp stays out of it', () => {
  const bar = rooms[0]
  const inside = lamp(bar.x + 2, bar.z), outside = lamp(-6.65, bar.z)
  assert.equal(roomAt(rooms, inside.x, inside.z), 1)
  assert.equal(roomAt(rooms, outside.x, outside.z), 0)
  const { homes } = assignCells([inside, outside], rooms, visible)
  assert.deepEqual(homes, [1, 0])
})

test('the strongest lamps keep a crowded cell', () => {
  const many = Array.from({ length: 16 }, (_, i) => lamp(0, 29, { color: [i + 1, 0, 0] }))
  const { cells, dropped } = assignCells(many, rooms, () => true)
  assert.equal(cells[cellAt(0, 29)].length, 12)
  assert.ok(cells[cellAt(0, 29)].includes(15))
  assert.ok(dropped > 0)
})

test('the strip along a room wall gets the room lamp', () => {
  const bar = rooms[0]
  // Just inside the wall, in a cell whose own middle points are all outside the room.
  const x = bar.x + bar.w / 2 - .2, z = bar.z
  const { cells } = assignCells([lamp(bar.x + bar.w / 2 - 1.5, bar.z)], rooms, () => true)
  assert.equal(roomAt(rooms, x, z), 1)
  assert.deepEqual(cells[cellAt(x, z)], [0])
})

test('lamps can be put out and moved after the grid is made', () => {
  const grid = lampGrid([lamp(0, 29)], rooms, visible)
  const texture = grid.uniforms.lampData.value
  const before = texture.version
  grid.level(0, 1)
  assert.equal(texture.version, before)
  grid.level(0, 0)
  grid.move(0, 2, 3, 29)
  assert.ok(texture.version > before)
})
