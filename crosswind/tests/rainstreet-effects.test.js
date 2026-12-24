import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { activateMap, mapId } from '../shared/arena.js'
import { createEffects } from '../client/effects.js'
import { streetHeight } from '../client/rainstreet-height.js'

test('ground tags and the wire set honor raised thresholds only in Blackwater', () => {
  const saved = globalThis.document, initial = mapId
  globalThis.document = {
    createElement() {
      const canvas = {}
      canvas.getContext = () => new Proxy({
        canvas,
        createRadialGradient: () => ({ addColorStop() {} }),
        measureText: () => ({ width: 55 })
      }, { get: (target, key) => target[key] ?? (() => {}) })
      return canvas
    }
  }
  try {
    for (const [map,x,z] of [['storm',23,-10],['storm',-23,-10],['storm',1,12],['cape',0,27],['ridge',-3,27]]) {
      activateMap(map)
      const raised = map === 'storm' ? streetHeight(x,z) : 0
      const scene = new THREE.Scene(), fx = createEffects(scene)
      const view = { id:1, team:'a', alive:true, x, y:0, z:z+1 }
      const player = { id:2, name:'Tagger', team:'a', alive:true, x, y:0, z }
      const state = { round:1, players:[view,player], device:{ x,z,remaining:33,site:'B' }, time:12 }
      fx.shot({ id:1, team:'a', gun:'pulse', x, y:1.55, z:z+1, tx:x, ty:0, tz:z, hit:null },true)
      for (let i=0; i<4; i++) fx.update(state,view,.03)
      assert.equal(scene.getObjectByName('Wire set').position.y,raised)
      const group = scene.getObjectByName('Match effects')
      const mesh = group.children.find(p => p.geometry?.isInstancedBufferGeometry)
      const kinds = mesh.geometry.getAttribute('endKind')
      const starts = mesh.geometry.getAttribute('originWidth')
      const count = mesh.geometry.instanceCount
      let marks = 0
      for (let i=0; i<count; i++) {
        if (kinds.getW(i) < 2.5 || kinds.getW(i) > 3.5) continue   // a mark, whatever it is in
        marks++
        assert.ok(Math.abs(starts.getY(i) - (raised + .014)) < 1e-5)
      }
      assert.equal(marks,1)
      const label = scene.getObjectByName('Teammate label')
      assert.equal(label.layers.mask,2)
      assert.equal(label.position.y,1.94 + raised)
      fx.dispose()
      assert.equal(scene.children.length,0)
    }
  } finally {
    globalThis.document = saved
    activateMap(initial)
  }
})
