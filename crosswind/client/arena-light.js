import * as THREE from 'three'
import { finishMasonry } from './cape-masonry.js'
import { finishTimber } from './cape-wood.js'
import { finishPaving } from './cape-paving.js'

// The sky disc, cast shadows and polished metal all face the same sun.
export const capeSun = new THREE.Vector3(45, 49, 24)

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
        const side = Math.cos(angle * 17) > .18 ? .48 : .12
        r = side * 1.12
        g = side
        b = side * .86
      } else if (h < 0) {
        r = .39 - .34 * horizon
        g = .30 - .05 * horizon
        b = .21 + .13 * horizon
      } else {
        r = .14 + .65 * horizon
        g = .39 + .45 * horizon
        b = .74 + .24 * horizon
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

export function configureCapeLighting(scene, overlay, key, hemi) {
  key.position.copy(capeSun)
  key.color.set(0xffe8c6)
  key.intensity = 2.56
  hemi.color.set(0xc2ddff)
  hemi.groundColor.set(0xd3a985)
  hemi.intensity = 1.18
  if (scene.fog?.isFog) {
    scene.fog.near = 36
    scene.fog.far = 188
  }
  for (const light of overlay.children) {
    if (light.isDirectionalLight) light.color.set(0xffe8c4)
    if (light.isHemisphereLight) {
      light.color.set(0xc3ddff)
      light.groundColor.set(0xce9e77)
    }
  }
  scene.environment = overlay.environment = harbourLight()
  scene.environmentIntensity = .22
  overlay.environmentIntensity = .59
}

// Keep the original material batches, UV1 ground shadows and route colours.
export function finishCapeMaterials(group, low) {
  for (const mesh of group.children) {
    const kind = mesh.name.slice('Solis / '.length)
    const mat = mesh.material
    if (kind === 'stone' || kind === 'plaster') finishMasonry(mesh,kind,low)
    if (kind === 'timber') finishTimber(mesh,low)
    if (kind === 'metal') {
      mat.roughness = .42
      mat.metalness = .32
    }
    if (kind === 'paving') finishPaving(mesh,low)
  }
}
