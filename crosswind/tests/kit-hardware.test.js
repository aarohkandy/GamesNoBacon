import assert from 'node:assert/strict'
import test from 'node:test'
import { Raycaster, Vector3 } from 'three'
import { createTagger, equipment } from '../client/taggers.js'
import { createSleeve } from '../client/gloves.js'
import { finishes } from '../client/equipment-surfaces.js'

test('only the nose and working charge indicators emit light on a resting tagger', () => {
  for (const [gun, spec] of Object.entries(equipment)) {
    for (const compact of [false, true]) {
      let lights = 0
      createTagger(gun, compact).traverseVisible(mesh => {
        if (!mesh.isMesh || mesh.material !== finishes.light) return
        lights++
        const { position } = mesh.geometry.attributes
        if (mesh.name === 'chargeMeter/light') {
          assert.equal(compact, false)
          assert.equal(mesh.geometry.index.count % 5, 0)
          for (let i = 0; i < position.count; i++) assert.ok(position.getZ(i) > 0)
        } else {
          for (let i = 0; i < position.count; i++) {
            const depth = position.getZ(i) - spec.nose
            assert.ok(depth > 0 && depth < 0.01, gun + ' has a stray light')
            assert.ok(Math.hypot(position.getX(i), position.getY(i)) < 0.008)
          }
        }
      })
      assert.equal(lights, compact ? 1 : 2)
    }
  }
})

test('matte receivers and worn edge metal share the existing close-up mesh budget', () => {
  const roughness = material => {
    const pixels = material.roughnessMap.image.data
    let total = 0
    for (let i = 1; i < pixels.length; i += 4) total += pixels[i]
    return total * 4 * material.roughness / (pixels.length * 255)
  }
  assert.ok(roughness(finishes.shell) >= 0.58)
  assert.ok(roughness(finishes.alloy) < roughness(finishes.shell))
  for (const gun of Object.keys(equipment)) {
    let triangles = 0, draws = 0
    createTagger(gun).traverseVisible(mesh => {
      if (!mesh.isMesh) return
      triangles += mesh.geometry.index.count / 3
      draws++
    })
    assert.ok(triangles < 15000, gun + ' close-up geometry')
    assert.ok(draws <= 7, gun + ' close-up draws')
  }
})

test('team markings survive both weather variants without changing sleeve geometry', () => {
  for (const wet of [true, false]) {
    const cloth = team => createSleeve(team, wet).getObjectByName('racingSleeve/soft').geometry.attributes
    const ember = cloth('a'), tide = cloth('b')
    assert.deepEqual(ember.position.array, tide.position.array)
    assert.notDeepEqual(ember.color.array, tide.color.array)
  }
})

test('emitter rims occlude the recessed pin from the side, in both model scales', () => {
  for (const [gun, spec] of Object.entries(equipment)) {
    for (const compact of [false, true]) {
      const model = createTagger(gun, compact)
      model.scale.setScalar(1)
      model.updateMatrixWorld(true)
      const hit = (x, dx) => {
        const origin = new Vector3(x, 0, spec.nose - 0.08)
        const direction = new Vector3(dx, 0, 0.0875).normalize()
        return new Raycaster(origin, direction).intersectObject(model, true)[0]
      }
      const pin = hit(0, 0), lip = hit(0.028, 0), oblique = hit(-0.5, 0.5)
      assert.equal(pin.object.material, finishes.light)
      assert.notEqual(lip.object.material, finishes.light)
      assert.notEqual(oblique.object.material, finishes.light)
      assert.ok(lip.point.z < pin.point.z - 0.005)
    }
  }
})
