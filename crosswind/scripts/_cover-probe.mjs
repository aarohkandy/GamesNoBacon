// Do the drawn cover pieces still match the collision boxes? Sight rays and tops.
import * as THREE from 'three'
import { boxes } from '../shared/storm.js'
import { buildStreetProps } from '../client/streetprops.js'

const scene = new THREE.Scene()
buildStreetProps(scene, 'medium')
scene.updateMatrixWorld(true)
const meshes = []
scene.traverse(o => { if (o.isMesh && !/paint/.test(o.name)) meshes.push(o) })
for (const m of meshes) { m.material.side = THREE.DoubleSide; m.geometry.computeBoundingSphere(); if (m.isInstancedMesh) m.computeBoundingSphere() }
const ray = new THREE.Raycaster()
const cover = boxes.filter(b => ['rubble', 'crate', 'barrier'].includes(b.kind))
// vertices above knee height that sit outside every collision box
let stray = 0, strayMax = 0
const who = {}
const v = new THREE.Vector3(), at = new THREE.Matrix4()
const gap = (b, p) => Math.hypot(Math.max(Math.abs(p.x - b.x) - b.w / 2, 0), Math.max(Math.abs(p.z - b.z) - b.d / 2, 0))
const tops = cover.map(() => 0)
for (const m of meshes) {
  const p = m.geometry.getAttribute('position'), count = m.isInstancedMesh ? m.count : 1
  for (let n = 0; n < count; n++) {
    if (m.isInstancedMesh) m.getMatrixAt(n, at); else at.identity()
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(at)
      cover.forEach((b, k) => { if (gap(b, v) < .25) tops[k] = Math.max(tops[k], v.y) })
      if (v.y > .45) {
        const out = Math.min(...boxes.filter(b => !b.y || b.y < v.y).map(b => gap(b, v)))
        if (out > .1) { stray++; strayMax = Math.max(strayMax, out); const near = boxes.filter(b => !b.y || b.y < v.y).reduce((a, b) => gap(b, v) < gap(a, v) ? b : a); const key = m.name.split("/").pop() + " " + near.kind + " " + near.x + "," + near.z; const r = who[key] ??= [0, 0, 0]; r[0]++; if (out > r[1]) { r[1] = out; r[2] = +v.y.toFixed(2) } }
      }
    }
  }
}
console.log(Object.entries(who).sort((a, b) => b[1][1] - a[1][1]).slice(0, 14).map(([k, r]) => k + " n" + r[0] + " out" + r[1].toFixed(2) + " y" + r[2]).join("\n"))
const rows = []
cover.forEach((b, k) => {
  let hit = 0, total = 0
  for (const along of ['x', 'z']) {
    const span = along === 'x' ? b.d : b.w, thick = along === 'x' ? b.w : b.d
    for (let s = .08; s < span - .05; s += .16) {
      for (let y = .14; y < b.h - .06; y += .14) {
        const origin = along === 'x' ? new THREE.Vector3(b.x - b.w / 2 - .06, y, b.z - b.d / 2 + s) : new THREE.Vector3(b.x - b.w / 2 + s, y, b.z - b.d / 2 - .06)
        ray.set(origin, along === 'x' ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1))
        ray.far = thick + .12
        total++
        if (ray.intersectObjects(meshes, false).length) hit++
      }
    }
  }
  rows.push([b.kind, +b.x.toFixed(1), +b.z.toFixed(1), b.h, +tops[k].toFixed(2), Math.round(100 * hit / total)])
})
console.log('kind x z h top blocked%'); for (const r of rows) console.log(r.join(' '))
console.log('mean blocked', (rows.reduce((a, r) => a + r[5], 0) / rows.length).toFixed(1), 'stray verts', stray, 'max', strayMax.toFixed(2))
let tris = 0; for (const m of meshes) tris += (m.geometry.index?.count || m.geometry.attributes.position.count) / 3 * (m.isInstancedMesh ? m.count : 1)
console.log('meshes', meshes.length, 'tris', Math.round(tris))
