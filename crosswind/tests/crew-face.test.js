import test from 'node:test'
import assert from 'node:assert/strict'
import { Ray, Triangle, Vector3 } from 'three'
import { createAthlete } from '../client/avatars.js'

// Use the first visible triangle, including the actual winding and overhang
// of the helmet. Looking at palette entries alone misses an occluded pupil.
function headSurface(body) {
  const { index, attributes: { position, color, skinIndex, uv1 } } = body.geometry
  const head = body.skeleton.getBoneByName('Helmet').userData.paletteIndex
  const faces = []
  for (let i = 0; i < index.count; i += 3) {
    if (skinIndex.getX(index.getX(i)) !== head) continue
    const ids = [0, 1, 2].map(offset => index.getX(i + offset))
    const triangle = new Triangle(...ids.map(j => new Vector3().fromBufferAttribute(position, j)))
    assert.ok(triangle.getArea() > 1e-10)
    faces.push({ triangle, ids })
  }
  function probe(x, y) {
    const ray = new Ray(new Vector3(x * 0.000763, 0.029 + y * 0.000814, -0.4), new Vector3(0, 0, 1))
    const p = new Vector3(), weights = new Vector3()
    let hit
    for (const { triangle, ids } of faces) {
      if (!ray.intersectTriangle(triangle.a, triangle.b, triangle.c, true, p)) continue
      if (hit && hit.z <= p.z) continue
      triangle.getBarycoord(p, weights)
      const rgb = new Vector3()
      ids.forEach((j, i) => rgb.addScaledVector(new Vector3().fromBufferAttribute(color, j), weights.getComponent(i)))
      hit = { z: p.z, light: rgb.dot(new Vector3(0.2126, 0.7152, 0.0722)), finish: Math.floor(uv1.getX(ids[0]) * 4) }
    }
    assert.ok(hit, 'open surface at ' + x + ', ' + y)
    return hit
  }
  return { count: faces.length, probe }
}

for (const team of ['a', 'b']) {
  test(team + ' keeps both eyes readable inside the curved visor in daylight and rain', t => {
    const actor = createAthlete(team)
    t.after(() => actor.dispose())
    for (const mapId of ['ridge', 'storm']) {
      actor.update({ mapId }, 0)
      const body = actor.group.getObjectByName('Athlete')
      const { count, probe } = headSurface(body)
      const previous = team === 'a' ? 1130 : 1134
      assert.ok(count <= previous + 260)
      assert.equal(body.geometry.groups.length, 0)
      for (const side of [-1, 1]) {
        const pupil = probe(side * 42, -10.8)
        const lid = probe(side * 42, -3.9)
        const glass = probe(side * 42, -25)
        assert.equal(glass.finish, 3)
        assert.ok(pupil.z < glass.z - 0.002, 'convex cornea must clear the tint')
        assert.ok(lid.light < 0.05 && pupil.light < 0.05)
        for (const x of [29, 55]) {
          const white = probe(side * x, -10.8)
          assert.ok(white.light > pupil.light + 0.1 && white.light < 0.42, 'shadowed eye white')
        }
      }
    }
  })
}
