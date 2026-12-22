// Poly Haven 1k scans (CC0, see ATTRIBUTION.md), shared by walls and street.
import * as T from 'three'

const cache = new Map()
export function textured(name) {
  let set = cache.get(name)
  if (set) return set
  const load = (suffix, srgb) => {
    // Node tests have no image loader; an empty texture stands in.
    const map = typeof document === 'undefined' || !document.createElementNS
      ? new T.Texture() : new T.TextureLoader().load(`/textures/${name}_${suffix}.jpg`)
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.anisotropy = 8
    if (srgb) map.colorSpace = T.SRGBColorSpace
    map.name = name + '_' + suffix
    return map
  }
  set = { map: load('d', true), normalMap: load('n'), roughnessMap: load('r') }
  cache.set(name, set)
  return set
}
