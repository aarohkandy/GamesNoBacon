import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createPeriodView } from '../client/weapon-view.js'
import { GEAR } from '../shared/gear.js'
import { firstPerson } from './load-fp.js'

await firstPerson()

test('period guns keep the reticle clear, flash on fire and drop the magazine on reload', () => {
  const camera = new THREE.PerspectiveCamera(68, 16 / 9, 0.01, 5)
  const view = createPeriodView(camera)
  const ray = new THREE.Raycaster()
  let time = 0
  const pose = (state, frames = 80) => {
    for (let i = 0; i < frames; i++) view.update({ time: time += 1 / 60, ...state }, 1 / 60)
    camera.updateMatrixWorld(true)
  }
  const shown = () => {
    const list = []
    view.group.traverseVisible(object => { if (object instanceof THREE.Mesh) list.push(object) })
    return list
  }
  for (const [gun, gear] of Object.entries(GEAR)) {
    for (const aim of [false, true]) {
      pose({ gun, aim })
      // Just above the aim point; the front sight tip sits exactly on it.
      ray.setFromCamera(new THREE.Vector2(0, 0.004), camera)
      const solid = shown().filter(mesh => !(mesh.material instanceof THREE.ShaderMaterial))
      const h = ray.intersectObjects(solid, false); assert.equal(h.length, 0, gun + ' covers ' + aim + ' ' + h.map(i => i.object.name + ' ' + i.object.parent.name + ' ' + i.point.toArray().map(v => v.toFixed(3))))
    }
    pose({ gun })
    // A bad bone pose throws fingers far from the wrist.
    const team = view.group.getObjectByName('arms/striker')
    for (const side of ['R', 'L']) {
      const hand = team.getObjectByName('Bip01_' + side + '_Hand')
      const tip = team.getObjectByName('Bip01_' + side + '_Finger22')
      const reach = hand.getWorldPosition(new THREE.Vector3()).distanceTo(tip.getWorldPosition(new THREE.Vector3()))
      assert.ok(reach > 0.03 && reach < 0.17, `${gun} ${side} hand reaches ${reach}`)
    }
    const model = view.group.getObjectByName('period/' + gun)
    const mag = model.getObjectByName('magazine')
    pose({ gun, fireAge: 0.012, lastShot: time }, 1)
    assert.equal(view.group.getObjectByName('muzzleFlash').visible, true)
    pose({ gun, reload: gear.reload * 0.55, reloadTime: gear.reload }, 1)
    // The coach gun breaks open; it has no magazine to drop.
    if (gun !== 'coach') assert.ok(mag.position.y < -0.2, gun + ' magazine stays seated')
    assert.ok(shown().length <= 24, shown().length + ' draws')
    view.group.traverse(object => assert.ok(object.matrixWorld.elements.every(Number.isFinite)))
  }
  view.dispose()
  assert.equal(camera.children.length, 0)
})
