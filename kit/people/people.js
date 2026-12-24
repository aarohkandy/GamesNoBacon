// The shared cast: preload(), createPerson(). Contract: round2/PEOPLE-API.md; people and casting: cast.json.
// Plain ES module; imports only `three` and `three/addons`, resolved to the game's own copy.
//
//   setAssetBase(url)            where assets/ was copied. Default: '/people/' in a vite build (kit/people/vite.js
//                                serves and copies it), else the assets/ folder beside this file.
//   setRenderer(renderer)        optional, before preload: picks the GPU texture format from the game's renderer
//   await preload(names, {lod})  'hero' | 'near' | 'far'. Also loads acting.js and whatever it needs.
//   createPerson(name, {lod})    -> person, synchronous after preload
//   setWet(0..1)                 rain on everyone's skin and cloth
//
// person.root (metres, feet at the origin, faces +Z), person.bones['Bip01 L Hand'] (by Rocketbox name),
// person.morphs (skinned meshes carrying AK_* and AA_VI_* shapes), person.spec (cast.json entry), person.lod.
//
// Movement lives in acting.js, which exports createActing(person) -> { update(dt, camera), play, act, feel, look,
// say, reach, hold, hit, fall, dispose } and may export preload(names, {lod, base}). person.* forwards to it.
// Bone nodes keep Rocketbox's own local axes and centimetres under the node 'Bip01' (scale .01).
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js'
import { dress } from './materials.js'
import { fitFace, liveFace } from './eyes.js'
import { loadMouth, fitMouth, liveMouth } from './mouth.js'

/* global __PEOPLE_BASE__ */
let base = typeof __PEOPLE_BASE__ === 'string' ? __PEOPLE_BASE__ : new URL(/* @vite-ignore */ 'assets/', import.meta.url).href
export const assetBase = () => base
export const setAssetBase = url => { base = url.endsWith('/') ? url : url + '/' }

export const wetness = { value: 0 }
export const setWet = v => { wetness.value = v }

let cast, loader, ktx2, renderer, acting
const loaded = new Map(), loading = new Map()

export function setRenderer(r) { renderer = r }

function support() { // KTX2Loader only asks a renderer which compressed formats exist
  if (renderer) return { target: renderer, free() {} }
  const gl = document.createElement('canvas').getContext('webgl2')
  return {
    target: { extensions: { has: n => !!gl.getExtension(n), get: n => gl.getExtension(n) } },
    free: () => gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}

async function setup() {
  ktx2 = new KTX2Loader().setTranscoderPath(base + 'basis/')
  const s = support()
  ktx2.detectSupport(s.target)
  s.free()
  loader = new GLTFLoader().setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder)
  const [data, module] = await Promise.all([
    fetch(base + 'cast.json').then(r => { if (!r.ok) throw new Error(`people: ${r.url} ${r.status}`); return r.json() }),
    import('./acting.js').catch(error => { console.warn('people: acting.js did not load', error); return null }),
    // without its maps the heads simply keep the mouth they came with
    loadMouth(base + 'mouth/').catch(error => console.warn('people: mouth did not load', error))
  ])
  cast = data.people
  acting = module
}

let ready
export async function preload(names, { lod = 'near' } = {}) {
  await (ready ??= setup())
  await Promise.all([acting?.preload?.(names, { lod, base }), ...names.map(name => {
    if (!cast[name]) throw new Error(`people: no one called "${name}" in cast.json`)
    const key = `${name}_${lod}`
    if (!loading.has(key)) loading.set(key, loader.loadAsync(`${base}people/${key}.glb`).then(gltf => {
      gltf.scene.updateMatrixWorld(true)
      const materials = dress(gltf.scene, wetness, cast[name].age, !!cast[name].hair, !!cast[name].softTemple)
      fitFace(gltf.scene, cast[name], lod)
      fitMouth(gltf.scene, cast[name], lod)
      for (const m of materials) for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) renderer?.initTexture(t)
      loaded.set(key, { scene: gltf.scene, materials })
    }))
    return loading.get(key)
  })])
}

/** Free the GPU memory of people no longer in any scene. */
export function unload(name, lod) {
  const key = `${name}_${lod}`, entry = loaded.get(key)
  if (!entry) return
  entry.scene.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); if (o.userData.eyeKit || o.userData.mouth) o.material.dispose() })
  for (const m of entry.materials) { for (const t of [m.map, m.normalMap, m.roughnessMap]) t?.dispose(); m.dispose() }
  loaded.delete(key)
  loading.delete(key)
}

const forwarded = ['play', 'act', 'stop', 'feel', 'look', 'say', 'reach', 'hold', 'hit', 'fall', 'getUp', 'walkTo', 'face', 'aim', 'fire', 'reload', 'shield', 'cup', 'joint']

export function createPerson(name, { lod = 'near' } = {}) {
  const entry = loaded.get(`${name}_${lod}`)
  if (!entry) throw new Error(`people: preload(['${name}'], {lod: '${lod}'}) first`)
  const spec = cast[name]
  const model = SkeletonUtils.clone(entry.scene)
  const root = new THREE.Group()
  root.name = name
  root.add(model)
  if (spec.height) model.scale.multiplyScalar(spec.height)
  const bones = {}, morphs = [], meshes = []
  model.traverse(o => {
    if (o.isBone) bones[o.userData.name ?? o.name.replaceAll('_', ' ')] = o
    else if (o.isMesh) { meshes.push(o); if (o.morphTargetDictionary) morphs.push(o) }
  })
  meshes.sort((a, b) => !!a.userData.eyeKit - !!b.userData.eyeKit)
  root.updateMatrixWorld(true)
  const person = { name, lod, spec, root, model, bones, morphs, meshes }
  const act = acting?.createActing?.(person) ?? standing(person)
  person.acting = act
  const face = liveFace(model)
  face.tears(0)
  person.eyes = face
  const mouth = liveMouth(model)
  person.mouth = mouth
  for (const key of forwarded) person[key] = (...args) => act[key]?.(...args)
  person.update = (dt, camera) => act.update(dt, camera)
  Object.defineProperties(person, { dead: { get: () => act.dead ?? false }, state: { get: () => act.state ?? {} } })
  person.dispose = () => {
    act.dispose?.()
    face.dispose()
    mouth.dispose()
    root.removeFromParent()
    for (const m of meshes) m.skeleton?.dispose()
  }
  return person
}

// Without acting.js a person still stands with their arms by their sides and blinks.
function standing(person) {
  const { bones, morphs, root } = person
  const a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion(), p = new THREE.Quaternion()
  for (const [side, x] of [['L', .13], ['R', -.13]]) for (const [from, to, lean] of [['UpperArm', 'Forearm', 1], ['Forearm', 'Hand', .6]]) {
    const bone = bones[`Bip01 ${side} ${from}`], child = bones[`Bip01 ${side} ${to}`]
    if (!bone || !child) continue
    root.updateMatrixWorld(true)
    const have = child.getWorldPosition(b).sub(bone.getWorldPosition(a)).normalize()
    q.setFromUnitVectors(have, new THREE.Vector3(x * lean, -1, from === 'Forearm' ? .1 : .02).normalize())
    bone.parent.getWorldQuaternion(p)
    bone.quaternion.premultiply(p.clone().invert().multiply(q).multiply(p))
  }
  let t = 1 + Math.random() * 3
  return {
    update(dt) {
      t -= dt
      if (t < -.16) t = 2 + Math.random() * 4
      const shut = t < 0 ? Math.sin(Math.PI * -t / .16) : 0
      for (const m of morphs) for (const k of ['AK_09_EyeBlinkLeft', 'AK_10_EyeBlinkRight']) {
        const i = m.morphTargetDictionary[k]
        if (i !== undefined) m.morphTargetInfluences[i] = shut
      }
    }
  }
}
