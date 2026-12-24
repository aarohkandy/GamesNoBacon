import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { standingWater, weather } from '../client/weathering.js'

// What the renderer does with a material: three's own shader, then the material's patch.
function compiled(material) {
  const shader = {
    uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader
  }
  material.onBeforeCompile(shader, null)
  return shader
}
const standard = () => new THREE.MeshStandardMaterial()

test('a call keeps an earlier onBeforeCompile and its cache key', () => {
  const material = standard()
  material.onBeforeCompile = shader => { shader.fragmentShader = '// earlier\n' + shader.fragmentShader }
  material.customProgramCacheKey = () => 'earlier-key'
  assert.equal(weather(material), material)
  assert.match(compiled(material).fragmentShader, /\/\/ earlier/)
  assert.match(material.customProgramCacheKey(), /^earlier-key\|/)
})

test('materials share one program whatever the numbers are, and keep their own amounts', () => {
  const a = weather(standard(), { splash: .2, base: [0, 3.2] }), b = weather(standard(), { splash: 1, soot: .5, wet: 1 })
  assert.equal(a.customProgramCacheKey(), b.customProgramCacheKey())
  const first = compiled(a), second = compiled(b)
  assert.equal(first.fragmentShader, second.fragmentShader)
  assert.equal(first.uniforms.wxAmount.value.x, .2)
  assert.equal(second.uniforms.wxAmount.value.x, 1)
  assert.deepEqual(first.uniforms.wxBase.value.toArray(), [0, 3.2, 1e5, 1e5])
  assert.equal(first.uniforms.wxNoise.value, second.uniforms.wxNoise.value)
  const road = standingWater(standard(), { cover: .2 }), yard = standingWater(standard(), { cover: .4, ruts: [1.55, 3.1] })
  assert.equal(road.customProgramCacheKey(), yard.customProgramCacheKey())
  assert.notEqual(road.customProgramCacheKey(), a.customProgramCacheKey())
  const low = compiled(road).uniforms.wxPool.value.x, high = compiled(yard).uniforms.wxPool.value.x
  assert.ok(high > low - .01, 'more cover means a higher water level')
})

test('a second call changes amounts without wrapping twice; unknown options and other materials are left alone', () => {
  const material = weather(standard(), { nonsense: 3 })
  const once = material.onBeforeCompile
  weather(material, { streak: 0 })
  assert.equal(material.onBeforeCompile, once)
  const shader = compiled(material)
  assert.equal(shader.uniforms.wxAmount.value.y, 0)
  assert.equal(shader.uniforms.wxAmount.value.x, 1)
  assert.equal(shader.fragmentShader.match(/uniform sampler2D wxNoise/g).length, 1)
  standingWater(material)
  assert.equal(compiled(material).fragmentShader.match(/uniform sampler2D wxNoise/g).length, 1)
  const flat = new THREE.MeshBasicMaterial(), before = flat.onBeforeCompile
  assert.equal(weather(flat, { splash: 1 }), flat)
  assert.equal(standingWater(flat), flat)
  assert.equal(flat.onBeforeCompile, before)
  assert.equal(weather(undefined), undefined)
})

test('a map builder can set every amount, colour and height', () => {
  const material = weather(standard(), { splashHeight: 1.2, splashColor: [.1, .2, .3], sootFrom: 3, tint: 0, broken: .8 })
  standingWater(material, { glassy: .03, mud: [.02, .01, .01], relief: .01, sag: 2, damp: .2, ruts: [1.55, { z: 2, depth: .02 }] })
  const u = compiled(material).uniforms
  assert.equal(u.wxShape.value.x, 1.2)
  assert.deepEqual(u.wxSplashColor.value.toArray(), [.1, .2, .3])
  assert.equal(u.wxShape.value.z, 3)
  assert.equal(u.wxTint.value, 0)
  assert.equal(u.wxMore.value.w, .8)
  assert.equal(u.wxSheet.value.x, .03)
  assert.equal(u.wxPool.value.w, .01)
  assert.equal(u.wxSag.value, 2)
  assert.deepEqual(u.wxRuts.value[1].toArray(), [1, 2, .4, .02])
  // Sunken corners: always four slots, so every road keeps one program.
  standingWater(material, { dips: [[3, -8, 1.4]], mirror: .1 })
  assert.deepEqual(u.wxDips.value.map(v => v.toArray()), [[3, -8, 1.4, .022], [0, 0, 1, 0], [0, 0, 1, 0], [0, 0, 1, 0]])
  assert.equal(u.wxMirror.value, .1)
})

test('water takes over an older puddle mask so its mirror lies in the same water', () => {
  const material = standard()
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float outside = 1.; float dry = 0.;
      float puddle = outside * smoothstep(.492, .514, .5) * (1. - dry);
      float damp = smoothstep(.4, .5, .5);`)
  }
  material.customProgramCacheKey = () => 'street'
  standingWater(material)
  const code = compiled(material).fragmentShader
  assert.match(code, /float puddle = wxWater;/)
  assert.match(code, /float damp = wxDamp;/)
  assert.doesNotMatch(code, /float puddle = outside/)
  assert.match(code, /#define WX_OWN/)
})

test('a bake on top gives real crevices', () => {
  const material = weather(standard())
  const under = material.onBeforeCompile, key = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => under.call(material, shader, renderer)
  material.customProgramCacheKey = () => key + '|occ'
  assert.match(compiled(material).fragmentShader, /#define WX_BAKE_OCC/)
})
