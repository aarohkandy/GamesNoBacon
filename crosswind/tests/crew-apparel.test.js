import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Color, Ray, Vector3 } from 'three'
import { createAthlete } from '../client/avatars.js'

// Measure the rendered triangles, including the wet palette. Weighting by
// area keeps a handful of tiny reflective stitches from passing this test.
function sample(body, name, select = () => true) {
  const { index, attributes } = body.geometry
  const { skinIndex, position, color } = attributes
  const bone = body.skeleton.getBoneByName(name).userData.paletteIndex
  const bounds = new Box3(), pigment = new Color(0), vertex = new Color()
  const a = new Vector3(), b = new Vector3(), c = new Vector3()
  let area = 0
  for (let i = 0; i < index.count; i += 3) {
    const start = index.getX(i)
    if (skinIndex.getX(start) !== bone) continue
    a.fromBufferAttribute(position, start)
    b.fromBufferAttribute(position, index.getX(i + 1))
    c.fromBufferAttribute(position, index.getX(i + 2))
    if (!select((a.y + b.y + c.y) / 3)) continue
    bounds.expandByPoint(a).expandByPoint(b).expandByPoint(c)
    const weight = b.sub(a).cross(c.sub(a)).length() / 2
    for (let j = i; j < i + 3; j++) {
      pigment.add(vertex.fromBufferAttribute(color, index.getX(j)).multiplyScalar(weight / 3))
    }
    area += weight
  }
  assert.ok(area > 0)
  pigment.multiplyScalar(1 / area)
  const luma = 0.2126 * pigment.r + 0.7152 * pigment.g + 0.0722 * pigment.b
  return { bounds, pigment, luma }
}

test('Tide carries a projecting rescue brim and wider rear load than Ember', t => {
  const [ember, tide] = ['a', 'b'].map(team => {
    const actor = createAthlete(team)
    t.after(() => actor.dispose())
    const body = actor.group.getObjectByName('Athlete')
    return {
      brow: sample(body, 'Helmet').bounds.min.z,
      pack: sample(body, 'Telemetry pack').bounds.getSize(new Vector3()).x
    }
  })
  assert.ok(tide.brow < ember.brow - 0.032, 'helmet profile')
  assert.ok(tide.pack > ember.pack + 0.05, 'throw bag')
})

for (const mapId of ['ridge', 'storm']) {
  test(mapId + ' preserves contrasting helmets and warm or cool shoulder cloth on both arms', t => {
    const [ember, tide] = ['a', 'b'].map(team => {
      const actor = createAthlete(team)
      t.after(() => actor.dispose())
      actor.update({ mapId }, 0)
      const body = actor.group.getObjectByName('Athlete')
      assert.equal(body.geometry.groups.length, 0)
      assert.ok(body.geometry.index.count / 3 < 8500)
      for (const side of ['L', 'R']) {
        const sleeve = 'Sleeve.' + side
        const band = y => y > -0.194 && y < -0.121
        const { pigment, luma } = sample(body, sleeve, y => !band(y))
        assert.ok(team === 'a' ? pigment.r > 1.6 * pigment.b : pigment.b > 1.4 * pigment.r)
        assert.ok(sample(body, sleeve, band).luma > 1.1 * luma, 'arm marking must stand out against the cloth')
      }
      return sample(body, 'Helmet', y => y > 0.14).luma
    })
    assert.ok(tide > 2.4 * ember, 'light rescue helmet must read in grayscale')
  })
}

test('open cuffs and collar seams leave the following panel free of reversed cap faces', t => {
  for (const team of ['a', 'b']) {
    const actor = createAthlete(team)
    t.after(() => actor.dispose())
    const { index } = actor.group.getObjectByName('Athlete').geometry
    const faces = new Set()
    for (let i = 0; i < index.count; i += 3) {
      const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]
      const key = corners.sort((a, b) => a - b).join(',')
      assert.ok(!faces.has(key), team + ' repeated triangle at ' + i / 3)
      faces.add(key)
    }
  }
})

test('the shoulder crown is a continuous single layer without exposed lining', t => {
  // Trace from inside the upper arm above all deliberate patches and seams.
  // The old lining crossed the yoke here and poked out through the back.
  const ray = new Ray(new Vector3(0, 0.04, 0)), hit = new Vector3()
  const samples = 48
  for (const team of ['a', 'b']) {
    const actor = createAthlete(team)
    t.after(() => actor.dispose())
    const body = actor.group.getObjectByName('Athlete')
    const { index, attributes: { skinIndex, position } } = body.geometry
    for (const side of ['L', 'R']) {
      const bone = body.skeleton.getBoneByName('Sleeve.' + side).userData.paletteIndex
      const hits = new Array(samples).fill(0)
      for (let i = 0; i < index.count; i += 3) {
        if (skinIndex.getX(index.getX(i)) !== bone) continue
        const [a, b, c] = [0, 1, 2].map(j => new Vector3().fromBufferAttribute(position, index.getX(i + j)))
        if (Math.max(a.y, b.y, c.y) < ray.origin.y || Math.min(a.y, b.y, c.y) > ray.origin.y) continue
        for (let j = 0; j < samples; j++) {
          const angle = (j + 0.37) * Math.PI * 2 / samples
          ray.direction.set(Math.sin(angle), 0, Math.cos(angle))
          if (ray.intersectTriangle(a, b, c, false, hit)) hits[j]++
        }
      }
      assert.deepEqual(hits, new Array(samples).fill(1), team + ' sleeve ' + side)
    }
  }
})
