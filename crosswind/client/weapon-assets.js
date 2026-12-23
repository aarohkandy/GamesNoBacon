// The first-person models: five real period guns, two pairs of Rocketbox arms and the
// wire set. They load
// with the scans (materialsReady), so they are compiled behind the loading screen.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { alsoWait } from './materials.js'

const files = { guns: '/fp/guns.glb', striker: '/fp/arms-striker.glb', company: '/fp/arms-company.glb', wire: '/fp/wire.glb' }
export const assets = { guns: null, striker: null, company: null, wire: null }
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
  alsoWait(loadWeaponAssets(url => loader.loadAsync(url)))
}

const HINGE = [-0.012, -0.035]
export const COACH_HINGE = HINGE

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
