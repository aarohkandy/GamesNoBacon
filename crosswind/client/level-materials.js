// three builds one program for every different set of switches a material has, and the census of 23 December
// found 151 on Blackwater, none alike, 101 of them the same code with other switches: a colour map or none,
// vertex colours or none. Here every plain opaque standard material that lacks a map takes a blank one, which
// changes no pixel, so that it can share a program with one that has it. Call once, on the finished scenes,
// before anything is compiled or uploaded.
import * as THREE from 'three'

const texel = (r, g, b) => {
  const texture = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1)
  texture.name = 'Level / blank'
  texture.needsUpdate = true
  return texture
}

// See-through and cut-out things stay as they are (their maps reach the shadows), and so does anything with bones.
const plain = m => m.type === 'MeshStandardMaterial' && !m.transparent && m.opacity === 1 && !m.alphaTest && !m.alphaMap && !m.alphaToCoverage

const whiten = geometry => geometry.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(geometry.attributes.position.count * 3).fill(255), 3, true))

export function levelMaterials(...roots) {
  const white = texel(255, 255, 255), flat = texel(128, 128, 255)
  const users = new Map() // material -> everything drawn with it
  for (const root of roots) root.traverse(o => {
    for (const m of [o.material].flat()) if (m) (users.get(m) ?? users.set(m, []).get(m)).push(o)
  })
  // Shapes some material already reads colour from: white must not be written under those.
  const read = new Set(), ours = new Set()
  for (const [m, list] of users) if (m.vertexColors) for (const o of list) read.add(o.geometry)
  let levelled = 0
  for (const [m, list] of users) {
    if (!plain(m) || !list.every(o => o.isMesh && !o.isSkinnedMesh && !o.isBatchedMesh)) continue
    levelled++
    for (const slot of ['map', 'roughnessMap', 'metalnessMap', 'aoMap']) m[slot] ||= white
    if (!m.normalMap && !m.bumpMap) {
      // 128 is a hair off upright; at no strength it is exactly upright.
      m.normalMap = flat
      m.normalScale.set(0, 0)
    }
    if (!m.vertexColors && list.every(o => ours.has(o.geometry) || (!o.geometry.attributes.color && !read.has(o.geometry)))) {
      for (const { geometry } of list) if (!ours.has(geometry)) whiten(geometry), ours.add(geometry)
      m.vertexColors = true
      // A mesh made later that takes this material has no colours yet, and would draw black without them.
      const before = m.onBeforeRender
      m.onBeforeRender = function (...args) {
        if (!args[3].attributes.color) whiten(args[3])
        before.apply(this, args)
      }
    }
    m.needsUpdate = true
  }
  return levelled
}
