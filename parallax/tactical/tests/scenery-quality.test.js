import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { createScenery } from '../client/scenery.js'
import { setGlassShader } from '../client/metro-rooms.js'

// Tiny layers exercise real Three disposal events without building a second city.
function fixture(mapId) {
  const scene = new T.Scene()
  const exterior = new T.Group()
  const target = new T.WebGLRenderTarget(1, 1)
  scene.add(exterior)
  let touched = false, fail = false
  for (const object of [exterior, target.texture]) object.addEventListener('dispose', () => { touched = true })
  const built = []
  function build(name) {
    return (group, level) => {
      const geometry = new T.PlaneGeometry()
      const atlas = new T.Texture()
      const weather = new T.Texture()
      const surface = new T.MeshStandardMaterial({ map: atlas, roughnessMap: atlas })
      const sky = new T.ShaderMaterial({ uniforms: {
        field: { value: weather }, series: { value: [weather, atlas] }, external: { value: target.texture }
      } })
      const instances = new T.InstancedMesh(geometry, surface, 1)
      group.add(instances, new T.Mesh(geometry, [surface, sky]))
      const resources = [geometry, atlas, weather, surface, sky, instances, instances.instanceMatrix]
      const record = { name, level, ticks: 0, released: resources.map(() => 0) }
      built.push(record)
      resources.forEach((item, i) => item.addEventListener('dispose', () => record.released[i]++))
      if (fail && name === 'sky') throw new Error('sky failed')
      return () => record.ticks++
    }
  }
  const scenery = createScenery(scene, mapId, 'medium', { structures: build('structures'), sky: build('sky') })
  return {
    scenery, built, failSky: () => { fail = true },
    finish() {
      scenery.dispose()
      scenery.dispose()
      assert.deepEqual(scene.children, [exterior])
      assert.equal(touched, false)
      for (const layer of built) assert.ok(layer.released.every(count => count === 1))
      target.dispose()
    }
  }
}

test('Low swaps both layers and releases shared textures, uniforms and instance buffers once', () => {
  const { scenery, built, finish } = fixture('cape')
  scenery.setQuality('high')
  scenery.setQuality('medium')
  assert.equal(built.length, 2)
  scenery.update(1, new T.PerspectiveCamera())
  scenery.setQuality('low')
  scenery.setQuality('low')
  scenery.update(2, new T.PerspectiveCamera())
  assert.deepEqual(built.map(layer => layer.level), ['medium', 'medium', 'low', 'low'])
  assert.deepEqual(built.map(layer => layer.ticks), [1, 1, 1, 1])
  for (const layer of built.slice(0,2)) assert.ok(layer.released.every(count => count === 1))
  for (const layer of built.slice(2)) assert.ok(layer.released.every(count => count === 0))
  scenery.setQuality('high')
  assert.equal(built.length, 6)
  finish()
  assert.throws(() => scenery.setQuality('low'), /disposed/)
})

test('High changes city rain without regenerating streets and rejects invalid presets', () => {
  const { scenery, built, finish } = fixture('ridge')
  scenery.setQuality('high')
  assert.throws(() => scenery.setQuality('bad'), RangeError)
  scenery.update(3, new T.PerspectiveCamera())
  assert.deepEqual(built.map(layer => layer.name), ['structures', 'sky', 'sky'])
  assert.equal(built[2].level, 'high')
  assert.deepEqual(built.map(layer => layer.ticks), [1, 0, 1])
  finish()
})

test('a failed rebuild frees the staging groups and leaves the old scene animated', () => {
  const { scenery, built, finish, failSky } = fixture('ridge')
  failSky()
  assert.throws(() => scenery.setQuality('low'), /sky failed/)
  scenery.update(4, new T.PerspectiveCamera())
  assert.deepEqual(built.map(layer => layer.ticks), [1, 1, 0, 0])
  for (const layer of built.slice(2)) assert.ok(layer.released.every(count => count === 1))
  finish()
})

test('retiring street windows releases the reflection strip held in the material compile hook', () => {
  const previous = globalThis.document
  const context = { createLinearGradient: () => ({ addColorStop() {} }), fillRect() {} }
  globalThis.document = { createElement: () => ({ getContext: () => context }) }
  try {
    const glass = new T.MeshBasicMaterial()
    setGlassShader(glass, () => .5)
    const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' }
    glass.onBeforeCompile(shader)
    let count = 0
    shader.uniforms.streetStrip.value.addEventListener('dispose', () => count++)
    glass.dispose()
    assert.equal(count, 1)
  } finally {
    if (previous === undefined) delete globalThis.document
    else globalThis.document = previous
  }
})

test('runtime pressure reaches both city layers without a quality rebuild',()=>{
  const recorded=[]
  let builds=0
  const build=()=>{builds++;return (time,camera,reduced)=>recorded.push([time,camera,reduced])}
  const camera=new T.PerspectiveCamera()
  const scenery=createScenery(new T.Scene(),'ridge','medium',{structures:build,sky:build})
  scenery.update(1,camera,true)
  scenery.update(2,camera)
  assert.equal(builds,2)
  assert.deepEqual(recorded,[[1,camera,true],[1,camera,true],[2,camera,false],[2,camera,false]])
  scenery.dispose()
})
