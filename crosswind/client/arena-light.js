import * as THREE from 'three'

// The sky disc, cast shadows and polished metal all face the same sun.
export const capeSun = new THREE.Vector3(46, 29, 30)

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
      const flare = 8 * Math.pow(facing, 620) + .9 * Math.pow(facing, 23)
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
        r = .34 + .3 * horizon
        g = .38 + .24 * horizon
        b = .46 + .16 * horizon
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

// A warm late sun over the harbour as the one main light, cool blue shade, and
// the far end of each street softened into warm haze. No pasted light pools.
export function configureCapeLighting(scene, overlay, key, hemi, renderer) {
  if (renderer) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.18
  }
  const pasted = scene.getObjectByName('Solis / lightPool')
  if (pasted) pasted.visible = false
  key.position.copy(capeSun)
  key.color.set(0xffac63)
  key.intensity = 5.2
  hemi.color.set(0x7ea2e0)
  hemi.groundColor.set(0x9a7458)
  hemi.intensity = 1.35
  if (scene.fog?.isFog) {
    scene.fog.near = 22
    scene.fog.far = 165
    scene.fog.color.set(0xc4a08c)
    if (scene.background?.isColor) scene.background.copy(scene.fog.color)
  }
  for (const light of overlay.children) {
    if (light.isDirectionalLight) light.color.set(0xffd0a6)
    if (light.isHemisphereLight) {
      light.color.set(0xaabccd)
      light.groundColor.set(0x5a5048)
    }
  }
  scene.environment = overlay.environment = harbourLight()
  scene.environmentIntensity = .3
  overlay.environmentIntensity = .59
}

// Preserve the existing batches and reuse their hand-laid courses as relief.
// The low setting skips the derivative samples and uses the same colour maps.
export function finishCapeMaterials(group, low) {
  const relief = { plaster: .24, paving: .42, stone: .37, timber: .32 }
  for (const mesh of group.children) {
    const kind = mesh.name.slice('Solis / '.length)
    const mat = mesh.material
    if (!low && relief[kind]) {
      mat.bumpMap = mat.map
      mat.bumpScale = relief[kind]
    }
    if (kind === 'metal') {
      mat.roughness = .42
      mat.metalness = .32
    }
    if (kind === 'paving') mat.roughness = .81
  }
}
