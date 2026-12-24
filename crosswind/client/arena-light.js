import * as THREE from 'three'
import { SCAN_METRES, scanMaps } from './materials.js'
import { bakeGI, probeBounce } from './gi.js'

// The sky disc, cast shadows and polished metal all face the same sun.
export const capeSun = new THREE.Vector3(-46, 17, 22)

// A low-resolution radiance field for the white quayside, Gulf and high sky.
// The two scenes share one GPU prefilter, with no scene renders or image loads.
function harbourLight() {
  const width = 128, height = 64
  const data = new Uint16Array(width * height * 4)
  const sun = capeSun.clone().normalize()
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

// Sky and bounce light come from probes, baked in the quay itself (scripts/bake-gi.js cape), so arches
// and alleys are shaded by their own stone and the open quay takes the whole sky.
const probes = [{ min: [-38, -.1, -38], max: [38, 9.9, 38], spacing: [2.6, 2.5, 2.6] }]

// A low sun over the harbour as the one main light, cool blue shade, and
// the far end of each street softened into warm haze. No pasted light pools.
export function configureCapeLighting(scene, overlay, key, _hemi, renderer) {
  if (renderer) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.12
  }
  const pasted = scene.getObjectByName('Solis / lightPool')
  if (pasted) pasted.visible = false
  key.position.copy(capeSun)
  key.color.set(0xffc492)
  key.intensity = 3.1
  if (scene.fog?.isFog) {
    // Harbour fog at first light: a street away is soft, the ships are shapes.
    scene.fog.near = 1
    scene.fog.far = 96
    scene.fog.color.set(0xa2a6a6)
    if (scene.background?.isColor) scene.background.copy(scene.fog.color)
  }
  for (const light of overlay.children) {
    if (light.isDirectionalLight) light.color.set(0xffdcbc)
  }
  // Tests stand this map up without a renderer.
  if (renderer) {
    if (globalThis.__bakeCape) {
      globalThis.__bakeCape = () => bakeGI(renderer, scene, { file: '/light/cape.json', bounces: 2, volumes: probes })
    } else probeBounce(scene, overlay, probes, '/light/cape.json')
  }
  scene.environment = overlay.environment = harbourLight()
  scene.environmentIntensity = .34
  overlay.environmentIntensity = .59
  const paving = scene.getObjectByName('Solis / paving')
  if (paving) {
    paving.material.envMap = scene.environment
    paving.material.envMapIntensity = .55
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
        float puddle = smoothstep(.55, .63, pool);
        float damp = smoothstep(.34, .56, pool);
        diffuseColor.rgb *= mix(1., .66, damp) * mix(1., .5, puddle);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor * mix(.85, .55, damp), .045, puddle);`)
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
    if (kind === 'metal') {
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
