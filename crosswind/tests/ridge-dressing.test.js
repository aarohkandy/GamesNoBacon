import test from 'node:test'
import assert from 'node:assert/strict'
import { boxes } from '../shared/ridge.js'
import { lampField, indoors, rooms } from '../client/ridge-light.js'
import { bootSheet, lanes, rutSheet, tracks } from '../client/ridge-snow.js'

const inside = (b, x, z, margin) => Math.abs(x - b.x) < b.w / 2 + margin && Math.abs(z - b.z) < b.d / 2 + margin
// The stoves have boxes of their own, so that nobody walks through them.
const solid = boxes.filter(b => b.y === 0 && b.kind !== 'curb' && b.kind !== 'stove')

test('Every lamp hangs or stands in its own room, clear of the cargo', () => {
  assert.equal(rooms.length, boxes.filter(b => b.kind === 'canopy').length)
  for (const room of rooms) {
    assert.ok(room.lamps.some(l => l.kind === 'pendant'))
    for (const lamp of room.lamps) {
      assert.ok(indoors(lamp.x, lamp.y, lamp.z), lamp.kind + ' outside its room at ' + [lamp.x, lamp.z])
      if (lamp.kind === 'stove') assert.ok(!solid.some(b => inside(b, lamp.x, lamp.z, .28)), 'stove inside cover')
      if (lamp.kind === 'pendant') assert.ok(lamp.y > 2.9, 'shade at head height')
    }
  }
  assert.ok(!indoors(0, 1, 20) && !indoors(-23, 1, -10), 'the open yard and cableway stay under the sky')
  const { tables, field } = lampField(true)
  assert.ok(!(tables + field).includes('NaN') && !(tables + field).includes('undefined'))
  // One copy of the lighting model however many lamps there are: a copy per lamp
  // made shaders so large that the graphics context was lost.
  assert.equal(field.match(/RE_Direct\(/g).length, 1)
  const total = rooms.reduce((n, r) => n + r.lamps.length, 0)
  assert.ok(tables.includes(`vec4 frostLampAt[${total}]`))
  assert.ok(tables.includes('frostBlock(') && field.includes('frostBlock('))
  // Outdoors a lamp is listed only in the ground cells it can reach.
  const lamp = { kind: 'lantern', x: -30, y: 4, z: -30, power: 1, range: 5 }
  const [, listed] = /int frostList\[\d+\] = int\[\d+\]\(([^)]*)\)/.exec(lampField(false, [lamp]).tables)
  const outdoor = listed.split(', ').filter(i => i === '0').length
  assert.ok(outdoor > 0 && outdoor <= 4, 'listed in ' + outdoor + ' cells')
  const flat = lampField(false)
  assert.ok(!(flat.tables + flat.field).includes('frostBlock('))
})

test('Trodden lanes and vehicle tracks keep out of the walls', () => {
  assert.ok(lanes().length > 25)
  for (const [kind, lines] of Object.entries(tracks)) {
    for (const line of lines) {
      for (let i = 1; i < line.length; i++) {
        for (let k = 0; k <= 20; k++) {
          const x = line[i - 1][0] + (line[i][0] - line[i - 1][0]) * k / 20
          const z = line[i - 1][1] + (line[i][1] - line[i - 1][1]) * k / 20
          const hit = solid.find(b => inside(b, x, z, kind === 'lorry' ? .75 : .34))
          assert.ok(!hit, kind + ' track meets ' + hit?.kind + ' at ' + [x.toFixed(1), z.toFixed(1)])
        }
      }
    }
  }
})

test('Snow sheets are sized by quality and wrap without a seam in height', () => {
  assert.equal(bootSheet(true).image.width, 256)
  assert.equal(bootSheet(false).image.width, 512)
  for (const kind of ['lorry', 'sledge']) {
    const { map, normalMap } = rutSheet(kind, true)
    assert.equal(map.image.width, normalMap.image.width)
    const { data, width, height } = map.image
    let covered = 0
    for (let i = 3; i < data.length; i += 4) if (data[i] > 200) covered++
    assert.ok(covered > height * 8 && covered < width * height * .4, kind + ' ' + covered)
    // The verges are clear, so a ribbon has no hard edge.
    for (let y = 0; y < height; y += 17) assert.ok(data[y * width * 4 + 3] < 20)
  }
})
