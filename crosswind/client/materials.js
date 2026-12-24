import * as THREE from 'three'
import { setWeatherQuality } from './weathering.js'

// Physical tile sizes from the scan metadata, rounded to the nearest centimetre.
// UVs are projected in the mesh builders, so all users can share one set of maps.
export const SCAN_METRES = Object.freeze({
  asphalt: 2, plaster: 1.8, stone: 2.5, rust: 2, cobbles: 2,
  brick: 2, concrete: 2.23, masonry: 1.5, timber: 1.8, slate: 3,
  // Surfaces by their Poly Haven names, at the scans' true size.
  brick_wall_10: 1.9, large_sandstone_blocks: 3, painted_plaster_wall: 2, concrete_pavement: 1.8,
  brown_planks_03: 1, distressed_painted_planks: 1.6, roof_slates_02: 3, rusty_metal_02: 2,
  brick_pale: 1.9,
  green_metal_rust: 1, hessian_230: .27, cobblestone_floor_08: 2
})

// These names share the files of a scan the game already had: it is the same asset, or looked
// more like the thing than the new one (real slates rather than wooden shingles, dark heavy rust).
const same = { roof_slates_02: 'slate', rusty_metal_02: 'rust', cobblestone_floor_08: 'cobbles', brick_pale: 'brick_wall_10' }
// brick_pale is brick_wall_10 with its own colour map: washed to grey, for a caller who paints the brick.
const ownColor = new Set(['brick_pale'])
// Roughness from and to for weather() and standingWater().
const ranges = {
  brick_wall_10: [.45, .90], brick_pale: [.45, .90], large_sandstone_blocks: [.40, .85], painted_plaster_wall: [.55, .95],
  concrete_pavement: [.20, .70], brown_planks_03: [.35, .80], distressed_painted_planks: [.45, .85],
  roof_slates_02: [.20, .60], rusty_metal_02: [.22, .65], green_metal_rust: [.48, .80],
  hessian_230: [.65, 1], cobblestone_floor_08: [.27, .56]
}
// The colour maps of the painted scans are grey wear at this brightness: the paint is the caller's
// colour. Without one, the paint is what was scanned.
/** @type {Record<string, [number, number, number]>} */
const painted = { distressed_painted_planks: [.221, .197, .141], green_metal_rust: [.05, .074, .034] }
const paintLevel = .4

const cache = new Map()
const scans = []
const loader = new THREE.ImageLoader()
const lowSize = 512
let scanSize = 1024

// Drawing unflipped into a canvas preserves Texture.flipY for both image types.
// Ask for a CPU backing store to avoid a second GPU surface for each scan.
function shrink(image) {
  const tile = typeof OffscreenCanvas === 'function'
    ? new OffscreenCanvas(lowSize, lowSize)
    : Object.assign(document.createElement('canvas'), { width: lowSize, height: lowSize })
  const context = tile.getContext('2d', { alpha: false, willReadFrequently: true })
  if (!context) throw new Error('Cannot allocate a 512px surface canvas')
  context.drawImage(image, 0, 0, lowSize, lowSize)
  return tile
}

async function refresh(scan) {
  const { map } = scan
  scan.loading = true
  // Some maps are only 512 wide to begin with: that is all they need on any quality.
  const wanted = () => Math.min(scanSize, scan.native ?? scanSize)
  try {
    if (map.image?.width === wanted()) return map
    // Reuse the resident original when switching down. On upgrade, keep the
    // current low texture usable while the original JPEG loads again.
    const held = scanSize === lowSize && map.image
    const source = held ? map.image : await loader.loadAsync(map.name)
    if (!held) {
      scan.native = source.width
      // Decode off the main thread, so that the upload does not stall a frame.
      if (source.decode) await source.decode().catch(() => {})
    }
    // Quality can change several times during one decode. Only the latest size
    // may reach WebGL, even if the original request began on a different preset.
    if (map.image?.width === wanted()) return map
    const next = scanSize === lowSize && source.width > lowSize ? shrink(source) : source
    if (map.image) map.dispose() // WebGL texture storage has immutable dimensions.
    map.image = next
    map.needsUpdate = true
    return map
  } catch (cause) {
    if (map.image?.width === wanted()) return map
    throw new Error('Cannot prepare material texture ' + map.name, { cause })
  } finally {
    scan.loading = false
  }
}

function prepare(scan) {
  if (scan.loading) return
  scan.ready = refresh(scan)
  scan.ready.catch(error => console.error(error))
}

export function setScanQuality(quality) {
  setWeatherQuality(quality)
  const size = quality === 'low' ? lowSize : 1024
  if (size === scanSize) return
  scanSize = size
  for (const scan of scans) prepare(scan)
}

const textures = new Map()
function texture(id, kind) {
  const url = '/materials/' + id + '-' + kind + '.jpg'
  if (textures.has(url)) return textures.get(url)
  // The headless arena tests build geometry without a DOM or WebGL context.
  // Keep the source path on the texture so the test can inspect it offline.
  const map = new THREE.Texture()
  map.name = url
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.anisotropy = kind === 'orm' ? 2 : 4
  if (kind === 'color') map.colorSpace = THREE.SRGBColorSpace
  textures.set(url, map)
  if (typeof document !== 'undefined') {
    const scan = { map, loading: false, ready: null }
    scans.push(scan)
    prepare(scan)
  }
  return map
}

// Packed occlusion (R), roughness (G), metalness (B). Data and normals
// are linear. All use channel 0, including AO on the merged city geometry.
export function scanMaps(id) {
  if (!Object.hasOwn(SCAN_METRES, id)) throw new RangeError('Unknown scanned material ' + id)
  if (!cache.has(id)) {
    const file = same[id] ?? id
    const orm = texture(file, 'orm')
    if (ranges[id]) orm.userData.roughRange = ranges[id]
    if (file === 'cobbles') orm.userData.heightInBlue = true // the setts' height, for standingWater
    cache.set(id, Object.freeze({
      map: texture(ownColor.has(id) ? id : file, 'color'), normalMap: texture(file, 'normal'),
      roughnessMap: orm, aoMap: orm
    }))
  }
  return cache.get(id)
}

export function scannedMaterial(id, overrides = {}) {
  const maps = scanMaps(id)
  const file = same[id] ?? id
  const normal = file === 'asphalt' ? .52 : file === 'slate' || file === 'masonry' ? .74 : .9
  const material = new THREE.MeshStandardMaterial({
    name: 'Scan / ' + id, ...maps, normalScale: new THREE.Vector2(normal, normal),
    aoMapIntensity: .86, roughness: file === 'slate' ? .7 : .94,
    ...(file === 'rust' ? { metalnessMap: maps.aoMap, metalness: .86 } : {}),
    ...overrides
  })
  if (painted[id]) {
    if (overrides.color === undefined) material.color.setRGB(...painted[id])
    material.color.multiplyScalar(1 / paintLevel)
    material.userData.painted = true
  }
  return material
}

// Call after scene construction when a fully textured first frame is required.
export function materialsReady() {
  return Promise.all([...scans.map(scan => scan.ready), ...extras])
}
const extras = []
// Set dressing (dress-kit.js) joins the same first-frame gate.
export function alsoWait(promise) { extras.push(promise) }
