import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { chunk } from '../client/chunks.js'

// A street of crates 200 m long, the last hundred of them only there at the market.
const crates = Array.from({ length: 2000 }, (_, i) => new T.BoxGeometry(.4, .4, .4, 2, 2, 2).translate(i / 10 - 100, 0, 0).toNonIndexed())
const mesh = new T.Mesh(mergeGeometries(crates), new T.MeshBasicMaterial())
const count = mesh.geometry.attributes.position.count, each = count / 2000
const show = chunk(mesh, [{ start: 1900 * each, end: count, place: 'market' }])
const pieces = /** @type {T.Mesh[]} */ (mesh.children)

test('chunks draw every triangle of the batch once, in its place', () => {
  const at = mesh.geometry.attributes.position, seen = new Set()
  let triangles = 0
  for (const { geometry: g } of pieces) {
    triangles += g.index.count / 3
    assert.equal(g.attributes.position, at)
    for (let i = 0; i < g.index.count; i++) {
      const p = new T.Vector3().fromBufferAttribute(at, g.index.getX(i))
      assert.ok(p.distanceTo(g.boundingSphere.center) <= g.boundingSphere.radius + 1e-6)
      seen.add(p.toArray().map(v => v.toFixed(4)).join())
    }
  }
  assert.equal(triangles, count / 3)
  const whole = new Set()
  for (let i = 0; i < count; i++) whole.add(new T.Vector3().fromBufferAttribute(at, i).toArray().map(v => v.toFixed(4)).join())
  assert.equal(seen.size, whole.size)
})

test('a square is four corners, and most of the street is out of sight', () => {
  const used = new Set(pieces.flatMap(p => [...p.geometry.index.array])).size
  assert.ok(used <= count * .67, used + ' of ' + count)
  const eye = new T.PerspectiveCamera(72, 1.8, .1, 500)
  eye.position.set(80, 0, 3); eye.lookAt(80, 0, 0); eye.updateMatrixWorld()
  const sight = new T.Frustum().setFromProjectionMatrix(eye.projectionMatrix.clone().multiply(eye.matrixWorldInverse))
  const drawn = pieces.filter(p => sight.intersectsObject(p)).reduce((n, p) => n + p.geometry.index.count, 0)
  assert.ok(drawn < count / 2, drawn + ' of ' + count)
  assert.equal(mesh.layers.mask, 0)
})

test('what belongs to one place is only drawn there', () => {
  const hidden = () => pieces.filter(p => !p.visible).reduce((n, p) => n + p.geometry.index.count, 0)
  show('quay'); assert.equal(hidden(), 100 * each)
  show('market'); assert.equal(hidden(), 0)
  show(''); assert.equal(hidden(), 0)
})
