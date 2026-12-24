import * as THREE from 'three'
import { SCAN_METRES, scanMaps } from './materials.js'
import { skyVolume } from './sky-volume.js'
import { MAPS, lampsFor } from './light-table.js'
import { lampGrid } from './lamp-grid.js'
import { visible } from '../shared/physics.js'
import { night } from './nights.js'

// The sky disc, cast shadows and polished metal all face the same sun.
export const capeSun = new THREE.Vector3(-46, 17, 22)

// A low-resolution radiance field for the white quayside, Gulf and high sky.
// The two scenes share one GPU prefilter, with no scene renders or image loads.
function harbourLight() {
  const width = 128, height = 64
  const data = new Uint16Array(width * height * 4)
  // The disc stands where the day's key does: it is by day that it shows in steel and wet stone.
  const sun = new THREE.Vector3(...MAPS.cape.day.sun).normalize()
  const half = THREE.DataUtils.toHalfFloat
  let i = 0
  for (let y = 0; y < height; y++) {
    const elevation = Math.PI * ((y + .5) / height - .5)
    const h = Math.sin(elevation), radius = Math.cos(elevation)
    for (let x = 0; x < width; x++) {
      const angle = 2 * Math.PI * ((x + .5) / width - .5)
      const dx = radius * Math.cos(angle), dz = radius * Math.sin(angle)
      const facing = Math.max(0, dx * sun.x + h * sun.y + dz * sun.z)
      const flare = 5 * Math.pow(facing, 420) + .8 * Math.pow(facing, 12)
      const horizon = Math.exp(-32 * h * h)
      const facade = dx > -.42 && h < .09 + .035 * Math.sin(9 * angle) && h >= -.18
      let r, g, b
      if (facade) {
        const side = Math.cos(angle * 17) > .18 ? .16 : .05
        r = side
        g = side
        b = side * 1.06
      } else if (h < 0) {
        r = .12
        g = .12
        b = .125
      } else {
        r = .36 + .2 * horizon
        g = .43 + .17 * horizon
        b = .55 + .09 * horizon
      }
      data[i++] = half(r + flare)
      data[i++] = half(g + .84 * flare)
      data[i++] = half(b + .56 * flare)
      data[i++] = half(1)
    }
  }
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.HalfFloatType)
  texture.name = 'Cape Solis / harbour daylight'
  texture.mapping = THREE.EquirectangularReflectionMapping
  texture.colorSpace = THREE.LinearSRGBColorSpace
  texture.magFilter = texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

// A low sun over the harbour as the one main light, cool blue shade, and
// the far end of each street softened into warm haze. No pasted light pools.
export function configureCapeLighting(scene, overlay, key, _hemi, renderer) {
  const pasted = scene.getObjectByName('Solis / lightPool')
  if (pasted) pasted.visible = false
  for (const light of overlay.children) {
    if (light.isDirectionalLight) light.color.set(0xffdcbc)
  }
  scene.environment = overlay.environment = harbourLight()
  const paving = scene.getObjectByName('Solis / paving')
  if (paving) {
    paving.material.envMap = scene.environment
    paving.material.envMapIntensity = .55
  }
  // Sky and bounce light, traced in the quay itself (scripts/bake-gi.js cape), so arches and alleys
  // are shaded by their own stone and the open quay takes the whole sky. Tests stand this map up
  // without a renderer.
  const table = MAPS.cape
  const sky = renderer ? skyVolume(renderer, 'cape') : null
  sky?.load()
  if (renderer) renderer.toneMapping = THREE.ACESFilmicToneMapping
  // The quay's own lanterns: out by day, lit when a night's row scales the daylight down.
  const hung = scene.getObjectByName('Cape Solis / built environment')?.userData.lamps ?? []
  const lanterns = lampsFor('cape', hung.map((p, i) => ({
    id: 'lantern-' + (i + 1), kind: 'lantern', at: Array.isArray(p) ? p : [p.x, p.y, p.z]
  })))
  const grid = sky ? lampGrid(lanterns, [], visible) : null
  // The lit places (arena-lit.js) come on with the quay's lanterns.
  const lit = scene.getObjectByName('Cape Solis / lit places')?.userData
  const lantern = () => (night.row?.lampLevel ?? (night.row?.probe ? 1 : 0))
  let extra = 0
  const weights = Object.fromEntries(sky?.names.map(name => [name, new THREE.Color()]) ?? [])
  const tint = new THREE.Color()
  const bright = new THREE.Color(), low = new THREE.Color(), aim = new THREE.Vector3()
  const toward = table.keys.map(at => new THREE.Vector3(...at).normalize())

  // The night's row (nights.js) is the base of every frame: nothing is made or compiled.
  function apply() {
    const row = night.row ?? {}
    // The bake is by daylight: a night scales and tints it, and the reflections with it.
    const [scale, hex] = row.probe ?? [1, 0xffffff]
    const day = night.key === 'quick' ? table.day : null, shade = table.shade[night.key]
    const air = day?.sky ?? table.sky
    tint.setHex(hex)
    if (shade) tint.multiplyScalar(shade / Math.max(.01, .2126 * tint.r + .7152 * tint.g + .0722 * tint.b))
    else tint.multiplyScalar(scale)
    key.color.setHex(day?.color ?? row.key?.[0] ?? 0xffc492)
    key.intensity = (row.key?.[1] ?? table.moon.intensity) * (day?.power ?? 1)
    if (row.key?.[2] ?? day?.sun) key.position.fromArray(row.key?.[2] ?? day.sun)
    else key.position.copy(capeSun)
    if (scene.fog?.isFog) {
      // Harbour fog at first light: a street away is soft, the ships are shapes.
      scene.fog.color.setHex(row.fog?.[0] ?? 0xa2a6a6)
      scene.fog.near = row.fog?.[1] ?? 1
      scene.fog.far = row.fog?.[2] ?? 96
      if (scene.background?.isColor) scene.background.copy(scene.fog.color)
    }
    if (renderer) renderer.toneMappingExposure = table.exposure.out * (day?.exposure ?? 1) * (row.exposure ?? 1)
    scene.environmentIntensity = .34 * scale
    overlay.environmentIntensity = .59 * scale
    lit?.level(lantern())
    if (!sky) return
    weights.zenith.copy(bright.fromArray(air.zenith)).multiplyScalar(air.gain).multiply(tint)
    weights.horizon.copy(low.fromArray(air.horizon)).multiplyScalar(air.gain).multiply(tint)
    // What bounces off the walls from the key is the key as it now is, from the baked direction nearest it.
    aim.copy(key.position).normalize()
    const nearest = toward[1].dot(aim) > toward[0].dot(aim) ? 1 : 0
    weights.key0.copy(key.color).multiplyScalar(nearest === 0 ? key.intensity : 0)
    weights.key1.copy(key.color).multiplyScalar(nearest === 1 ? key.intensity : 0)
    const level = lantern()
    weights.steady.setScalar(level)
    weights.avenue.setScalar(level)
    sky.set(weights)
    if (night.lamps.length !== extra) {
      extra = night.lamps.length
      grid.fill([...lanterns, ...night.lamps])
    }
    // The north arch's own lamp burns low at night: it lit the faces of the men under it to the
    // brightness of the open doors behind them (arena-lit.js).
    for (let i = 0; i < lanterns.length; i++) grid.level(i, Math.abs(lanterns[i].x + .25) < 1 && Math.abs(lanterns[i].z + 13.2) < 1 ? level * .2 : level)
    night.lamps.forEach((l, i) => grid.level(lanterns.length + i,
      l.night && l.night !== night.key ? 0 : night.levels[l.mark] ?? 1))
  }
  apply()

  let swept = 0
  const patch = () => {
    sky?.light(scene, grid)
    sky?.light(overlay, grid, true)
    // The baker (scripts/bake-gi.js) reads the quay from here.
    if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('lights')) {
      Object.assign(globalThis, { __lights: { map: 'cape', scene, rooms: [], lamps: lanterns.map(l => ({ ...l, group: 'steady' })) } })
    }
  }
  return {
    // Bodies and things made later take the same sky.
    light: group => sky?.light(group, grid, true),
    // Once everything the match will draw has been built.
    patch,
    frame() {
      apply()
      if ((++swept & 63) === 0) patch()
    }
  }
}

// Night rain has left the setts wet and water standing in the low places.
function wet(material) {
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 quay;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nquay = (modelMatrix * vec4(position, 1.)).xz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 quay;
        float quayHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 4371.7); }
        float quayNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3. - 2. * f);
          return mix(mix(quayHash(i), quayHash(i + vec2(1, 0)), f.x), mix(quayHash(i + vec2(0, 1)), quayHash(i + 1.), f.x), f.y);
        }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float pool = quayNoise(quay * .27) * .62 + quayNoise(quay * .93) * .28 + quayNoise(quay * 3.1) * .1;
        float puddle = smoothstep(.64, .69, pool);
        float damp = smoothstep(.34, .56, pool);
        diffuseColor.rgb *= mix(1., .66, damp) * mix(1., .5, puddle);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        // Along the sea wall the setts never dry: the low sun and the sky glint off them.
        float shore = smoothstep(-17., -25., quay.x);
        roughnessFactor = mix(roughnessFactor * mix(.95, .8, damp), .045, puddle);
        roughnessFactor *= mix(1., .45, shore * smoothstep(.2, .5, pool));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(mix(normal, nonPerturbedNormal, puddle * .94));`)
  }
  material.customProgramCacheKey = () => 'solis-wet'
}

// Preserve the existing batches and reuse their hand-laid courses as relief.
// The low setting skips the derivative samples and uses the same colour maps.
export function finishCapeMaterials(group, low) {
  const relief = { plaster: .24, paving: .1, stone: .37, timber: .32 }
  // Walls, dressed stone and the quay carry scans; the palette stays in the vertex colours.
  // Each entry: scan, normal strength, gain over the painted tone it replaces.
  const scans = {
    plaster: ['concrete', .55, [7.4, 8.6, 10.2]], stone: ['stone', .8, [8, 9.6, 12]],
    brick: ['brick', 1, [3.4, 3.5, 3.7]], rubble: ['masonry', .9, [3.6, 4, 4.6]],
    paving: ['cobbles', 1.25, [.8, .9, 1.06]]
  }
  for (const mesh of group.children) {
    const kind = mesh.name.slice('Solis / '.length)
    const mat = mesh.material
    if (kind === 'metal' || kind === 'fitting') {
      mat.roughness = .42
      mat.metalness = .32
    }
    if (scans[kind]) {
      const [id, bump, gain] = scans[kind]
      const scan = scanMaps(id)
      mat.map = scan.map
      mat.normalMap = scan.normalMap
      mat.roughnessMap = scan.roughnessMap
      mat.normalScale.setScalar(bump)
      mat.color.setRGB(...gain)
      mat.roughness = .92
      const uv = mesh.geometry.getAttribute('uv')
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4 / SCAN_METRES[id], uv.getY(i) * 4 / SCAN_METRES[id])
    }
    if (!low && relief[kind]) {
      mat.bumpMap = mat.map
      mat.bumpScale = scans[kind] ? Math.min(.15, relief[kind]) : relief[kind]
    }
    if (kind === 'paving') wet(mat)
  }
}
