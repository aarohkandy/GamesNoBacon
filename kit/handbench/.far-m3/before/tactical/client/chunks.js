// A merged batch is one draw however little of it is in view, and every pass (picture, reflection, shadow) then
// moves every corner of the whole town. Cut into chunks that share the batch's own buffers, what is behind the
// player costs nothing. The batch stays as it is for whoever repaints its lamps or its glass; only its chunks draw.
import * as T from 'three'

const ENOUGH = 9000 // triangles: smaller than this, one more draw costs more than it saves
const APART = 8 // metres: nor is there anything to gain inside one house

/**
 * mesh: unindexed. places: runs of vertices only there at one place, [{ start, end, place }].
 * Returns show(place): '' shows all of them.
 */
export function chunk(mesh, places = []) {
  const { attributes } = mesh.geometry, at = attributes.position.array, all = Object.values(attributes)
  const whose = new Map([[null, []]])
  const runs = [...places].sort((a, b) => a.start - b.start)
  for (let t = 0, r = 0; t < at.length / 9; t++) {
    while (r < runs.length && t * 3 >= runs[r].end) r++
    const place = r < runs.length && t * 3 >= runs[r].start ? runs[r].place : null
    if (!whose.has(place)) whose.set(place, [])
    whose.get(place).push(t)
  }
  const own = []
  for (const [place, triangles] of whose) for (const part of split(triangles, at)) {
    const geometry = new T.BufferGeometry()
    for (const [name, attribute] of Object.entries(attributes)) geometry.setAttribute(name, attribute)
    geometry.setIndex(new T.BufferAttribute(corners(part, all), 1))
    geometry.boundingSphere = around(part, at)
    const piece = new T.Mesh(geometry, mesh.material)
    piece.name = mesh.name + ' chunk'
    piece.castShadow = mesh.castShadow
    piece.receiveShadow = mesh.receiveShadow
    piece.matrixAutoUpdate = false
    Object.assign(piece.userData, mesh.userData)
    mesh.add(piece)
    if (place !== null) { piece.userData.place = place; own.push([piece, place]) }
  }
  mesh.layers.disableAll()
  return here => { for (const [piece, place] of own) piece.visible = !here || here === place }
}

function split(list, at) {
  if (!list.length) return []
  let axis = 0, middle = 0, far = 0
  for (const k of [0, 2, 1]) {
    let lo = Infinity, hi = -Infinity
    for (const t of list) { const v = at[t * 9 + k]; if (v < lo) lo = v; if (v > hi) hi = v }
    if (hi - lo > far) { far = hi - lo; axis = k; middle = (lo + hi) / 2 }
  }
  if (list.length <= ENOUGH || far < APART) return [list]
  const near = [], beyond = []
  for (const t of list) (at[t * 9 + axis] < middle ? near : beyond).push(t)
  return [...split(near, at), ...split(beyond, at)]
}

// The two triangles of a square share two corners: found among the last six, they are moved once, not twice.
function corners(list, all) {
  const index = new Uint32Array(list.length * 3)
  const same = (a, b) => all.every(({ array, itemSize: n }) => { for (let i = 0; i < n; i++) if (array[a * n + i] !== array[b * n + i]) return false; return true })
  let n = 0
  for (const t of list) for (let c = 0; c < 3; c++) {
    let v = t * 3 + c
    for (let k = n - 1; k >= 0 && k >= n - 6; k--) if (same(index[k], v)) { v = index[k]; break }
    index[n++] = v
  }
  return index
}

function around(list, at) {
  const box = new T.Box3(), p = new T.Vector3(), sphere = new T.Sphere()
  for (const t of list) for (let c = 0; c < 9; c += 3) box.expandByPoint(p.fromArray(at, t * 9 + c))
  return box.getBoundingSphere(sphere)
}
