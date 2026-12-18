import * as T from 'three'

// Scans are local even when the host is offline. Use centimetre-scale
// surface relief, keeping long stains and road markings in the site atlas.
export function scan(name, repeat, low, relief) {
  const loader = new T.TextureLoader()
  function texture(channel) {
    const t = loader.load('/bay/' + name + '_' + channel + '_1k.jpg')
    if (channel === 'diff') t.colorSpace = T.SRGBColorSpace
    t.anisotropy = low ? 2 : 6
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.repeat.set(repeat,repeat)
    return t
  }
  const detail = texture('arm')
  return {
    map: texture('diff'), normalMap: texture('nor_gl'),
    normalScale: new T.Vector2(relief,relief),
    aoMap:detail, roughnessMap:detail
  }
}

export function seeded(seed) {
  return () => (seed = Math.imul(seed,1664525)+1013904223>>>0)/4294967296
}
