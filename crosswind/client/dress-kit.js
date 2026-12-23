// Poly Haven CC0 scans and models used to dress Blackwater. Everything is local
// under public/dress and joins materialsReady(), so the first frame is complete.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { alsoWait } from './materials.js'

// Headless geometry tests have no images; they only need names and UVs.
const live = typeof window !== 'undefined' && typeof Image !== 'undefined'
const textures = new Map(), models = new Map()
// The bar's scanned chair is painted white; the house ones are stained dark.
const stains = { painted_wooden_chair_01: 0x5e3f2b, painted_wooden_bench: 0x6d4c36 }

function texture(name, colour) {
  const url = '/dress/tex/' + name + '.jpg'
  if (!textures.has(url)) {
    let map = new THREE.Texture()
    if (live) alsoWait(new Promise((ok, fail) => { map = new THREE.TextureLoader().load(url, ok, undefined, fail) }))
    map.name = url
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.anisotropy = 4
    if (colour) map.colorSpace = THREE.SRGBColorSpace
    textures.set(url, map)
  }
  return textures.get(url)
}

/** @param {string} id @param {Record<string, any>} [options] */
export function dressMaterial(id, { orm = false, bump = 1, gain = 1, ...overrides } = {}) {
  const material = new THREE.MeshStandardMaterial({
    name: 'Dress / ' + id, vertexColors: true,
    map: texture(id + '-color', true), normalMap: texture(id + '-normal'),
    normalScale: new THREE.Vector2(bump, bump), ...overrides
  })
  if (orm) material.roughnessMap = material.aoMap = texture(id + '-orm')
  material.color.multiplyScalar(gain)
  return material
}

function load(id) {
  if (!models.has(id)) models.set(id, new GLTFLoader().loadAsync('/dress/' + id + '/' + id + '.gltf'))
  return models.get(id)
}

// list: [id, x, y, z, yaw, scale, tilt]; tilt tips a prop about its own X axis. One instanced draw per model primitive per call,
// so callers pass one room or street section at a time and culling stays useful.
export function placeProps(scene, zone, list, { layer = 1, shadow = false } = {}) {
  if (!live) return
  const byId = new Map()
  for (const item of list) byId.set(item[0], [...byId.get(item[0]) || [], item])
  for (const [id, items] of byId) {
    alsoWait(load(id).then(gltf => {
      gltf.scene.updateMatrixWorld(true)
      const at = new THREE.Matrix4(), turn = new THREE.Quaternion()
      gltf.scene.traverse(part => {
        if (!(part instanceof THREE.Mesh)) return
        let material = part.material
        if (stains[id]) {
          material = material.clone()
          material.color.set(stains[id])
        }
        const mesh = new THREE.InstancedMesh(part.geometry, material, items.length)
        items.forEach(([, x, y, z, yaw = 0, s = 1, tilt = 0], i) => {
          at.compose(new THREE.Vector3(x, y, z), turn.setFromEuler(new THREE.Euler(tilt, yaw, 0, 'YXZ')), new THREE.Vector3(s, s, s))
          mesh.setMatrixAt(i, at.multiply(part.matrixWorld))
        })
        mesh.computeBoundingSphere()
        mesh.layers.set(layer)
        mesh.castShadow = shadow
        mesh.receiveShadow = true
        mesh.name = 'Dress / ' + zone + ' / ' + id
        scene.add(mesh)
      })
    }))
  }
}
