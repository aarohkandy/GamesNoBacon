import * as THREE from 'three'

// Physical tile sizes from the scan metadata, rounded to the nearest centimetre.
// UVs are projected in the mesh builders, so all users can share one set of maps.
export const SCAN_METRES = Object.freeze({
  asphalt: 2, plaster: 1.8, stone: 2.5, rust: 2, cobbles: 2,
  brick: 2, concrete: 2.23, masonry: 1.5, timber: 1.8, slate: 3
})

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
  try {
    if (map.image?.width === scanSize) return map
    // Reuse the resident original when switching down. On upgrade, keep the
    // current low texture usable while the original JPEG loads again.
    const source = scanSize === lowSize && map.image ? map.image : await loader.loadAsync(map.name)
    // Quality can change several times during one decode. Only the latest size
    // may reach WebGL, even if the original request began on a different preset.
    if (map.image?.width === scanSize) return map
    const next = scanSize === lowSize ? shrink(source) : source
    if (map.image) map.dispose() // WebGL texture storage has immutable dimensions.
    map.image = next
    map.needsUpdate = true
    return map
  } catch (cause) {
    if (map.image?.width === scanSize) return map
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
  const size = quality === 'low' ? lowSize : 1024
  if (size === scanSize) return
  scanSize = size
  for (const scan of scans) prepare(scan)
}

function texture(id, kind) {
  const url = '/materials/' + id + '-' + kind + '.jpg'
  // The headless arena tests build geometry without a DOM or WebGL context.
  // Keep the source path on the texture so the test can inspect it offline.
  const map = new THREE.Texture()
  map.name = url
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.anisotropy = kind === 'orm' ? 2 : 4
  if (kind === 'color') map.colorSpace = THREE.SRGBColorSpace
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
    const orm = texture(id, 'orm')
    cache.set(id, Object.freeze({
      map: texture(id, 'color'), normalMap: texture(id, 'normal'),
      roughnessMap: orm, aoMap: orm
    }))
  }
  return cache.get(id)
}

export function scannedMaterial(id, overrides = {}) {
  const maps = scanMaps(id)
  const normal = id === 'asphalt' ? .52 : id === 'slate' || id === 'masonry' ? .74 : .9
  return new THREE.MeshStandardMaterial({
    name: 'Scan / ' + id, ...maps, normalScale: new THREE.Vector2(normal, normal),
    aoMapIntensity: .86, roughness: id === 'slate' ? .7 : .94,
    ...(id === 'rust' ? { metalnessMap: maps.aoMap, metalness: .86 } : {}),
    ...overrides
  })
}

// Call after scene construction when a fully textured first frame is required.
export function materialsReady() {
  return Promise.all([...scans.map(scan => scan.ready), ...extras])
}
const extras = []
// Set dressing (dress-kit.js) joins the same first-frame gate.
export function alsoWait(promise) { extras.push(promise) }
