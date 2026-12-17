import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { buildAlpine } from '../client/alpine.js'
import { ground } from '../client/alpine-terrain.js'
import { boxes, spruceBeds } from '../shared/ridge.js'

test('The outer snow shelf rolls below the tree line without a straight lip above the village', () => {
  const crest = []
  for (let z = -45; z <= 45; z += 3) {
    crest.push(ground(-126, z))
    assert.ok(ground(-159, z) < ground(-126, z) - 6, 'shelf edge must be hidden behind the crest')
  }
  assert.ok(Math.max(...crest) - Math.min(...crest) > 6, 'the upper tree line follows the rolling slope')
})

function checkCableClearance(scene, tick) {
  // Sample both directions across the valley. Bin the snow, roofs and
  // crowns by metre so each cabin only checks obstacles under its footprint.
  const columns = new Map()
  for (const name of ['Snow shelf', 'Village on the opposite slope', 'Far tree line',
    'Spruces at the edge of the pass', 'Glacier and north face']) {
    const { position } = scene.getObjectByName(name).geometry.attributes
    for (let i = 0; i < position.count; i++) {
      const x = Math.round(position.getX(i))
      if (x > 148 || x < -140) continue
      if (!columns.has(x)) columns.set(x, [])
      columns.get(x).push({ y: position.getY(i), z: position.getZ(i), name })
    }
  }
  const cars = scene.children.filter(o => o.name === 'Pass gondola')
  for (let t = 0; t < 34; t += .25) {
    tick(t)
    for (const car of cars) {
      const { x, z } = car.position
      const floor = new THREE.Box3().setFromObject(car).min.y
      for (let i = Math.round(x) - 2; i <= Math.round(x) + 2; i++) {
        for (const point of columns.get(i) ?? []) {
          if (Math.abs(point.z - z) < 1.45) assert.ok(floor > point.y, 'Gondola clips ' + point.name)
        }
      }
    }
  }
}

test('Frostline scenery scales with the preset, uses finite surfaces and stays inside its draw budget', () => {
  let previousFaces = 0, previousSnow = 0
  for (const quality of ['low', 'medium', 'high']) {
    const scene = new THREE.Scene()
    const tick = buildAlpine(scene, quality)
    tick(17.3)
    const sky = scene.getObjectByName('Alpine afternoon')
    const mountain = scene.getObjectByName('Glacier and north face')
    const snow = scene.getObjectByName('Windblown snow')
    assert.equal(sky.material.uniforms.time.value, 17.3)
    assert.equal(sky.material.uniforms.weather.value, mountain.material.uniforms.weather.value)
    const shade = mountain.material.uniforms.shadeMap.value.image.data
    assert.ok(shade.some(value => value > 110) && shade.some(value => value === 0))
    // A fold in the radial grid previously produced a row of near-vertical
    // fins. Every triangle must face upward, including both skyline seams.
    const pos = mountain.geometry.attributes.position, index = mountain.geometry.index.array
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
    let shallowest = 1
    for (let i = 0; i < index.length; i += 3) {
      a.fromBufferAttribute(pos, index[i])
      b.fromBufferAttribute(pos, index[i + 1])
      c.fromBufferAttribute(pos, index[i + 2])
      const normal = b.sub(a).cross(c.sub(a)).normalize()
      shallowest = Math.min(shallowest, normal.y)
    }
    assert.ok(shallowest > .18, 'Mountain surface folded over or formed vertical fins')
    assert.ok(snow.geometry.attributes.position.count > previousSnow)
    previousSnow = snow.geometry.attributes.position.count
    let faces = 0
    for (const object of scene.children) {
      const geometry = object.geometry
      geometry.computeBoundingSphere()
      const radius = geometry.boundingSphere.radius
      assert.ok(Number.isFinite(radius) && radius > 0, object.name)
      assert.ok(geometry.attributes.position.array.every(Number.isFinite), object.name)
      if (object.isMesh) faces += (geometry.index?.count ?? geometry.attributes.position.count) / 3
    }
    assert.ok(faces > previousFaces && faces < 65000, quality)
    assert.ok(scene.children.length < 24)
    checkCableClearance(scene, tick)
    previousFaces = faces
  }
})

test('Gondolas move both ways, clear the roofline and stay on shared geometry', () => {
  const scene = new THREE.Scene()
  const tick = buildAlpine(scene, 'low')
  const cars = scene.children.filter(object => object.name === 'Pass gondola')
  const peak = Math.max(...boxes.map(b => b.h + b.y))
  assert.equal(cars.length, 8)
  const { position, normal } = cars[0].geometry.attributes
  let bevels = 0
  for (let i = 0; i < position.count; ++i) {
    if (position.getY(i) < -1.7 && Math.abs(normal.getX(i)) > .4 && Math.abs(normal.getZ(i)) > .4) bevels++
  }
  assert.ok(bevels > 20, 'windscreen corners wrap into the sides of the cabin')
  const first = cars.map(car => car.position.clone())
  tick(.25)
  assert.ok(cars[0].position.x > first[0].x && cars[1].position.x < first[1].x)
  for (let t = 0; t < 115; t += .5) {
    tick(t)
    for (const car of cars) {
      assert.equal(car.geometry, cars[0].geometry)
      assert.ok(car.position.toArray().every(Number.isFinite))
      if (Math.abs(car.position.x) < 38) {
        const floor = new THREE.Box3().setFromObject(car).min.y
        assert.ok(floor > peak + 3)
      }
    }
  }
})

test('Spruce crowns stay in planter footprints and falling flakes stop above roofs', () => {
  const scene = new THREE.Scene()
  buildAlpine(scene, 'medium')
  const trees = scene.getObjectByName('Frostline spruce planters').geometry.attributes.position
  for (let i = 0; i < trees.count; i++) {
    assert.ok(spruceBeds.some(([x, z, w, d]) =>
      Math.abs(trees.getX(i) - x) <= w * .5 && Math.abs(trees.getZ(i) - z) <= d * .5))
  }
  const { position, floorY } = scene.getObjectByName('Windblown snow').geometry.attributes
  const roofs = boxes.filter(b => b.y > 0)
  let sheltered = 0
  for (let i = 0; i < position.count; i++) {
    for (const b of roofs) {
      if (Math.abs(position.getX(i) - b.x) > b.w * .5 + .78 ||
          Math.abs(position.getZ(i) - b.z) > b.d * .5 + .44) continue
      assert.ok(floorY.getX(i) > b.h + b.y)
      sheltered++
    }
  }
  assert.ok(sheltered > 0)
})
