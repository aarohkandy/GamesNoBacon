import * as T from 'three'

// One repeating 16 cm swatch. Stronger warp yarn every 8 mm gives the
// uniform its small ripstop grid. The glove palm uses the reverse face.
function ripstop() {
  const n = 320, data = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const k = 4 * (x + y * n)
      const warp = (x >> 1) + (y >> 1) & 1
      const strand = (warp ? x : y) & 1
      const repeat = Math.min(x % 16, y % 16)
      const cord = repeat === 1 ? 37 : repeat === 0 ? -71 : 0
      const nap = 186 + 31 * strand + 13 * warp + cord
      data[k] = data[k+1] = data[k+2] = Math.min(255, nap)
      data[k+3] = 255
    }
  }
  const texture = new T.DataTexture(data, n, n)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.magFilter = T.LinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

export function fieldCloth() {
  return new T.MeshStandardMaterial({ vertexColors: true, roughness: .83, map: ripstop() })
}

// Keep the yarn direction stable on the folded sleeve as the arm rolls.
export function dressGrip(mesh, material) {
  mesh.material = material
  const geometry = mesh.geometry
  if (geometry.hasAttribute('uv')) return
  const { position, color } = geometry.attributes
  const uv = new T.BufferAttribute(new Float32Array(position.count * 2), 2)
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
    const fabric = color.getY(i) > color.getZ(i) * 1.32
    const frequency = fabric ? 6.25 : 13
    uv.setXY(i, (x + .54 * z) * frequency, (.87 * z - .74 * y) * frequency)
    const gain = fabric ? 1.18 : 1.66
    color.setXYZ(i, color.getX(i) * gain, color.getY(i) * gain, color.getZ(i) * gain)
  }
  geometry.setAttribute('uv', uv)
}

// The same outside lights as the barrel are reflected by the shallow
// convex rear glass. Keep the centre clear when looking through the sight.
export function ocular() {
  const points = [new T.Vector2(0, .095)]
  for (let i=1; i<=5; i++) {
    const r = i/5
    points.push(new T.Vector2(r, .095 * (1 - r*r)))
  }
  const g = new T.LatheGeometry(points.reverse(), 32)
  g.rotateX(Math.PI/2)
  const glass = new T.MeshStandardMaterial({
    color: 0x375660, transparent: true, roughness: .155, metalness: .59,
    depthWrite: false, opacity: .39, envMapIntensity: 2.15,
  })
  const lens = new T.Mesh(g, glass)
  lens.name = 'Sight glass'
  return lens
}
