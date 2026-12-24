import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createAthlete } from '../client/avatars.js'
import './load-humans.js'
import { createTagger } from '../client/taggers.js'

const posed = (mesh, i) => mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld)

// The Company's dye is on its armband and nowhere else, so every dyed vertex is the armband's.
test('the armband lies tight on the sleeve', () => {
  for (const id of [0, 1, 2, 3]) for (const state of [{}, { aim: true }, { crouch: true }]) {
    const man = createAthlete('b', createTagger)
    for (let i = 0; i < 45; i++) man.update({ gun: 'vector', time: 0, id, range: 4, ...state }, 1 / 60)
    man.group.updateMatrixWorld(true)
    let kit
    const body = []
    man.group.traverseVisible(node => {
      if (node.name === 'worker-kit') kit = node
      else if (node instanceof THREE.SkinnedMesh && [node.material].flat()[0].name === 'body') body.push(node)
    })
    const lit = kit.geometry.getAttribute('lit')
    const band = []
    for (let i = 0; i < lit.count; i++) if (lit.getY(i) < -2.5) band.push(posed(kit, i))
    assert.ok(band.length > 30, 'no armband ' + band.length)
    // the sleeve is his own body: its triangles round the armband
    const around = new THREE.Box3().setFromPoints(band).expandByScalar(0.05), box = new THREE.Box3()
    const sleeve = []
    for (const mesh of body) {
      const cut = mesh.geometry.index, count = cut ? cut.count : mesh.geometry.getAttribute('position').count
      for (let i = 0; i < count; i += 3) {
        const [a, b, c] = [0, 1, 2].map(k => posed(mesh, cut ? cut.getX(i + k) : i + k))
        if (box.setFromPoints([a, b, c]).intersectsBox(around)) sleeve.push(new THREE.Triangle(a, b, c))
      }
    }
    const near = new THREE.Vector3()
    let far = 0
    for (const p of band) far = Math.max(far, Math.min(...sleeve.map(t => t.closestPointToPoint(p, near).distanceTo(p))))
    // laid 7 mm off the cloth; a centimetre is the most before it reads as standing off
    assert.ok(far < 0.01, 'armband stands off the sleeve ' + far)
    man.dispose()
  }
})
