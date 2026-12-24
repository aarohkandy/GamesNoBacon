// The weapon models: five real period guns, the same five thinned for other players' hands,
// two pairs of Rocketbox arms and the wire set. They load with the scans (materialsReady),
// so they are compiled behind the loading screen.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { alsoWait } from './materials.js'

const files = { guns: '/fp/guns.glb', world: '/fp/guns-world.glb', striker: '/fp/arms-striker.glb', company: '/fp/arms-company.glb', wire: '/fp/wire.glb' }
export const assets = { guns: null, world: null, striker: null, company: null, wire: null }
const waiting = []
let loading

// `parse(url)` returns a loaded glTF; the headless tests pass their own, which reads from disk.
export function loadWeaponAssets(parse) {
  loading ??= Promise.all(Object.entries(files).map(async ([name, url]) => {
    assets[name] = (await parse(url)).scene
    assets[name].updateMatrixWorld(true)
  })).then(() => { for (const fill of waiting.splice(0)) fill() })
  return loading
}

// Runs `fill` once the files are in: at once if they already are.
export function whenLoaded(fill) {
  if (Object.values(assets).every(Boolean)) fill()
  else waiting.push(fill)
}

if (typeof window !== 'undefined' && typeof Image !== 'undefined') {
  const loader = new GLTFLoader()
  // A file that fails once is asked for again; one that keeps failing stops the load with an error.
  const load = async url => {
    for (let attempt = 1; ; attempt++) {
      try {
        return await loader.loadAsync(url)
      } catch (error) {
        if (attempt >= 4) throw error
        await new Promise(done => setTimeout(done, 300 * attempt * attempt))
      }
    }
  }
  alsoWait(loadWeaponAssets(load))
}

const HINGE = [-0.012, -0.035]
export const COACH_HINGE = HINGE

// Blued steel. The pistol's and the carbine's scans are bare grey metal, which mirrors a white street
// like chrome; the other guns' steel is already dark. Only the brightest worn spots stay bright.
function blue(material) {
  if (material.userData.blued) return material
  material.userData.blued = true
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
float worn = smoothstep(.24, .4, dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)));
diffuseColor.rgb *= mix(vec3(1.), mix(vec3(.36, .39, .47), vec3(.85), worn), metalnessFactor);`)
  }
  material.customProgramCacheKey = function () { return key.call(this) + '|blued' }
  return material
}
// Third-person guns share one atlas: the two pale ones get one blued copy of its material.
let bluedWorld

// A fresh instance laid out as the view expects: model / bolt, magazine, hammer.
export function createRealGun(id, info) {
  const model = new THREE.Group()
  model.name = 'period/' + id
  const moving = new THREE.Group(), mag = new THREE.Group(), hammer = new THREE.Group()
  moving.name = 'bolt'
  mag.name = 'magazine'
  hammer.name = 'hammer'
  model.add(moving, mag, hammer)
  whenLoaded(() => {
    const parts = { body: model, bolt: moving, mag, hammer }
    for (const [part, home] of Object.entries(parts)) {
      const source = assets.guns.getObjectByName(id + '_' + part)
      if (!source) continue
      const copy = source.clone()
      copy.traverse(o => {
        if (o instanceof THREE.Mesh) {
          o.frustumCulled = false
          o.material.envMapIntensity = 1.4
          if (id === 'pulse' || id === 'vector') blue(o.material)
        }
      })
      home.add(copy)
    }
    if (id === 'coach') {
      // The scan has no shells; two brass cartridges sit in the breech.
      const brass = new THREE.MeshStandardMaterial({ color: 0xb8894a, metalness: 0.9, roughness: 0.34 })
      const shell = new THREE.CylinderGeometry(0.0095, 0.0095, 0.062, 14).rotateX(Math.PI / 2)
      for (const side of [-1, 1]) {
        const cartridge = new THREE.Mesh(shell, brass)
        cartridge.position.set(side * 0.0125, info.muzzle[1], 0.004)
        mag.add(cartridge)
      }
    }
  })
  return { model, moving, mag, hammer, ...info }
}

// Another player's gun: one draw near, a lighter one far off, both off one shared atlas.
// The far one is also what casts the shadow and shows in the puddles, as with the bodies.
// Muzzles are those of the first-person guns, which these are cut from.
export const muzzles = {
  pulse: [0, .003, -.078], gust: [0, .0245, -.39], vector: [0, .0045, -.514],
  prism: [0, .0065, -.758], coach: [0, .02, -.534],
}
export function createWorldGun(id) {
  if (!Object.hasOwn(muzzles, id)) throw new RangeError('Unknown weapon ' + id)
  const model = new THREE.Group()
  model.name = 'period/' + id
  const near = new THREE.Mesh(), far = new THREE.Mesh()
  near.name = id + ' near'
  far.name = id + ' far'
  near.layers.set(1)
  near.receiveShadow = far.receiveShadow = true
  far.castShadow = true
  model.add(near, far)
  // The layers are the athletes': 1 the camera only, 2 the puddle mirror, 3 the shadow map.
  model.userData.range = (distance, farRange) => {
    const away = distance > farRange
    near.visible = !away
    far.layers.set(away ? 0 : 3)
    // A gun past 10 m is not missed in a puddle.
    if (!away && distance <= 10) far.layers.enable(2)
  }
  model.userData.range(0, 1)
  whenLoaded(() => {
    const fill = (mesh, level) => {
      const source = /** @type {THREE.Mesh} */ (assets.world.getObjectByName(id + level))
      mesh.geometry = source.geometry
      mesh.material = id === 'pulse' || id === 'vector' ? (bluedWorld ??= blue(/** @type {THREE.Material} */ (source.material).clone())) : source.material
    }
    fill(near, '_near')
    fill(far, '_far')
  })
  return model
}
