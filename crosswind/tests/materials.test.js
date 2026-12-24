import assert from 'node:assert/strict'
import { readFile, readdir, stat } from 'node:fs/promises'
import test from 'node:test'
import * as THREE from 'three'
import { SCAN_METRES, materialsReady, scanMaps, scannedMaterial } from '../client/materials.js'

const ids = ['asphalt', 'brick', 'cobbles', 'concrete', 'masonry', 'plaster', 'rust', 'slate', 'stone', 'timber']

// Read the frame header directly so Node tests need no browser or native JPEG library.
function jpegFrame(bytes) {
  assert.equal(bytes.readUInt16BE(0), 0xffd8, 'missing JPEG start')
  assert.equal(bytes.readUInt16BE(bytes.length - 2), 0xffd9, 'truncated JPEG')
  for (let i = 2; i < bytes.length - 10;) {
    const marker = bytes.readUInt16BE(i)
    if (marker === 0xffc0 || marker === 0xffc2) {
      return [bytes.readUInt16BE(i + 7), bytes.readUInt16BE(i + 5), bytes[i + 9]]
    }
    const size = bytes.readUInt16BE(i + 2)
    assert.ok(size >= 2 && marker !== 0xffda, 'invalid JPEG frame header')
    i += 2 + size
  }
  assert.fail('missing JPEG frame header')
}

// The same surfaces by their Poly Haven names (RECIPE.md): own files, or those of an older id.
const named = {
  brick_wall_10: 'brick_wall_10', large_sandstone_blocks: 'large_sandstone_blocks', painted_plaster_wall: 'painted_plaster_wall',
  concrete_pavement: 'concrete_pavement', brown_planks_03: 'brown_planks_03', distressed_painted_planks: 'distressed_painted_planks',
  roof_slates_02: 'slate', rusty_metal_02: 'rust', green_metal_rust: 'green_metal_rust', hessian_230: 'hessian_230',
  cobblestone_floor_08: 'cobbles', brick_pale: 'brick_wall_10'
}

test('the named scans load, carry their roughness range and stay within the transfer budget', async () => {
  assert.deepEqual(Object.keys(SCAN_METRES).sort(), [...ids, ...Object.keys(named)].sort())
  for (const [id, file] of Object.entries(named)) {
    const maps = scanMaps(id)
    for (const [key, suffix] of [['map', 'color'], ['normalMap', 'normal'], ['roughnessMap', 'orm']]) {
      // brick_pale keeps its own colour map.
      assert.equal(maps[key].name, '/materials/' + (id === 'brick_pale' && suffix === 'color' ? id : file) + '-' + suffix + '.jpg')
      const [width, height, channels] = jpegFrame(await readFile(new URL('../public' + maps[key].name, import.meta.url)))
      assert.equal(width, height)
      assert.ok(width === 1024 || (suffix === 'orm' && width === 512), maps[key].name + ' ' + width)
      assert.equal(channels, 3)
    }
    assert.equal(maps.roughnessMap.userData.roughRange.length, 2)
    assert.equal(scannedMaterial(id).map, maps.map)
  }
  assert.equal(scanMaps('cobblestone_floor_08').map, scanMaps('cobbles').map)
  assert.equal(scanMaps('cobbles').roughnessMap.userData.heightInBlue, true)
  const red = scannedMaterial('green_metal_rust', { color: 0x800000 })
  assert.ok(red.color.r > .4 && red.color.g === 0, 'a painted scan takes the colour, made up for its grey')
  assert.ok(scannedMaterial('green_metal_rust').color.g > scannedMaterial('green_metal_rust').color.r)
  let total = 0
  for (const file of await readdir(new URL('../public/materials/', import.meta.url))) {
    total += (await stat(new URL('../public/materials/' + file, import.meta.url))).size
  }
  assert.ok(total < 12 * 1024 * 1024, 'public/materials stays under 12 MiB')
})

test('every storm surface has three offline RGB 1k scans within the transfer budget', async () => {
  let total = 0
  const files = new Set()
  for (const id of ids) {
    assert.ok(SCAN_METRES[id] > 0)
    const maps = scanMaps(id)
    for (const [key, suffix] of [['map', 'color'], ['normalMap', 'normal'], ['roughnessMap', 'orm']]) {
      const texture = maps[key]
      assert.equal(texture.name, '/materials/' + id + '-' + suffix + '.jpg')
      const source = new URL('../public' + texture.name, import.meta.url)
      const info = await stat(source)
      total += info.size
      files.add(source.href)
      assert.deepEqual(jpegFrame(await readFile(source)), [1024, 1024, 3], source.pathname)
    }
  }
  assert.equal(files.size, 30)
  assert.ok(total < 8 * 1024 * 1024, 'all 30 local texture maps should fit within 8 MiB')
  await materialsReady()
})

test('materials share color-correct samplers and use packed ORM on UV0', () => {
  for (const id of ids) {
    const maps = scanMaps(id)
    const first = scannedMaterial(id, { vertexColors: true, roughness: .59 })
    const second = scannedMaterial(id)
    assert.notEqual(first, second)
    assert.equal(first.vertexColors, true)
    assert.equal(first.roughness, .59)
    assert.equal(first.aoMap, first.roughnessMap)
    assert.equal(first.metalnessMap, id === 'rust' ? first.aoMap : null)
    for (const [property, texture] of Object.entries(maps)) {
      assert.equal(first[property], texture)
      assert.equal(second[property], texture)
      assert.equal(texture.wrapS, THREE.RepeatWrapping)
      assert.equal(texture.wrapT, THREE.RepeatWrapping)
      assert.equal(texture.channel, 0)
      assert.equal(texture.colorSpace, property === 'map' ? THREE.SRGBColorSpace : THREE.NoColorSpace)
    }
  }
  assert.throws(() => scanMaps('toString'), RangeError)
  assert.throws(() => scannedMaterial('missing'), RangeError)
})

// Control image completion order without allocating pixels or opening a browser.
function mockScans(t, offscreen = true) {
  const pending = []
  t.mock.method(THREE.ImageLoader.prototype, 'loadAsync', url => new Promise((resolve, reject) => {
    pending.push({ load: () => resolve({ width: 1024, height: 1024, url }), reject })
  }))
  class Canvas {
    constructor(width = 300, height = 150) {
      this.width = width
      this.height = height
    }
    getContext(type) {
      assert.equal(type, '2d')
      return { drawImage: (image, ...rect) => {
        assert.deepEqual([image.width, image.height], [1024, 1024])
        assert.deepEqual(rect, [0, 0, 512, 512])
        this.url = image.url
      } }
    }
  }
  for (const key of ['document', 'OffscreenCanvas']) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original)
      else delete globalThis[key]
    })
  }
  globalThis.document = { createElement: () => new Canvas() }
  globalThis.OffscreenCanvas = offscreen ? Canvas : undefined
  return pending
}

test('Low preloads only 512px scans and restores shared 1k maps on live upgrade', async t => {
  const pending = mockScans(t)
  const scans = await import('../client/materials.js?quality')
  scans.setScanQuality('low')
  const maps = scans.scanMaps('asphalt')
  const material = scans.scannedMaterial('asphalt')
  const textures = [...new Set(Object.values(maps))]
  assert.equal(pending.length, 3)
  let disposed = 0
  for (const texture of textures) texture.addEventListener('dispose', () => disposed++)
  const check = size => {
    for (const texture of textures) {
      assert.equal(texture.image.url, texture.name)
      assert.deepEqual([texture.image.width, texture.image.height], [size, size])
      assert.equal(texture.flipY, true)
    }
    assert.equal(material.map, maps.map)
    assert.equal(material.normalMap, maps.normalMap)
    assert.equal(material.aoMap, maps.roughnessMap)
  }
  let ready = false
  const initial = scans.materialsReady().then(() => { ready = true })
  pending.shift().load()
  await Promise.resolve()
  assert.equal(ready, false)
  assert.equal(maps.aoMap.image.width, 512)
  pending.splice(0).forEach(request => request.load())
  await initial
  check(512)
  assert.equal(disposed, 0)

  scans.setScanQuality('medium')
  scans.setScanQuality('high')
  assert.equal(pending.length, 3)
  check(512)
  pending.splice(0).forEach(request => request.load())
  await scans.materialsReady()
  check(1024)
  assert.equal(disposed, 3)

  scans.setScanQuality('low')
  await scans.materialsReady()
  assert.equal(pending.length, 0)
  check(512)
  assert.equal(disposed, 6)
  scans.setScanQuality('high')
  scans.setScanQuality('low')
  pending.splice(0).forEach(request => request.load())
  await scans.materialsReady()
  check(512)
  assert.equal(disposed, 6, 'cancelled upgrades must leave the resident textures intact')
})

test('pending decodes follow the latest preset and a failed upgrade preserves the prior image', async t => {
  const pending = mockScans(t, false)
  const scans = await import('../client/materials.js?race')
  const maps = scans.scanMaps('brick')
  const initial = scans.materialsReady()
  scans.setScanQuality('low')
  assert.equal(pending.length, 3)
  pending.splice(0).forEach(request => request.load())
  await initial
  const previous = maps.aoMap.image
  assert.equal(previous.width, 512)
  const log = t.mock.method(console, 'error', () => {})
  scans.setScanQuality('medium')
  scans.setScanQuality('low')
  scans.setScanQuality('high')
  assert.equal(pending.length, 3)
  pending.shift().reject(new Error('image unavailable'))
  pending.splice(0).forEach(request => request.load())
  await assert.rejects(scans.materialsReady(), /brick-orm\.jpg/)
  assert.equal(log.mock.callCount(), 1)
  assert.equal(maps.aoMap.image, previous)
  assert.equal(maps.map.image.width, 1024)
  scans.setScanQuality('low')
  scans.setScanQuality('medium')
  pending.splice(0).forEach(request => request.load())
  await scans.materialsReady()
  assert.equal(maps.aoMap.image.width, 1024)
})

test('a missing initial JPEG fails the preload barrier before the light probe is baked', async t => {
  const pending = mockScans(t)
  const scans = await import('../client/materials.js?missing')
  const log = t.mock.method(console, 'error', () => {})
  scans.setScanQuality('low')
  const maps = scans.scanMaps('slate')
  const initial = scans.materialsReady()
  pending.pop().reject(new Error('missing JPEG'))
  pending.forEach(request => request.load())
  await assert.rejects(initial, /slate-normal\.jpg/)
  assert.equal(log.mock.callCount(), 1)
  assert.equal(maps.normalMap.version, 0)
  assert.equal(maps.map.image.width, 512)
})
