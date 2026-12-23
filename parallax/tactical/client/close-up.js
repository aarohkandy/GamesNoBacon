// Faces that hold at arm's length, for the dawn ending: Iri and her mother.
//   const iri = await createCloseUp('iri'), mum = await createCloseUp('mum')
//   scene.add(iri.group)                       feet at the group's origin, faces +Z
//   iri.apply({ look: camera.position, mouth: 0..1, mood: 'dawn'|'grief'|'warm'|'hush'|'neutral', clip: 'idle'|'hold'|'bowed'|'rail' }, dt)
//   iri.head(vector3)  where her head is · iri.lamp(vector3)  where her eyes catch the light · iri.dispose()
// Blinks, eye darts and breathing are built in. Light her from one side with a shadow-casting light.
// Loading takes a moment (the face is built on the CPU): call it behind a black screen, never mid-fight.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createFace } from './crew-face.js'

/** Parallax name -> the kit cast member whose skin, age and eyes she wears. */
const CAST = { iri: { who: 'mara' }, mum: { who: 'ines', age: .55, old: .35, spots: .25 } }

// The cut fringe reads as a row of dark teeth at 1 m: lift it into the hairline and push it to one side.
function sweepFringe(hair) {
  const p = hair?.geometry.attributes.position
  if (!p) return
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    if (z < .095 || Math.abs(x) > .068 || y < 1.555 || y > 1.64) continue
    const up = 1.64 - (1.64 - y) * .22
    // The forehead falls away as it rises; keep the lifted hair on it.
    p.setXYZ(i, x + (1.64 - y) * .22, up, Math.min(z, .148 - Math.max(0, up - 1.6) * .55))
  }
  p.needsUpdate = true
}

/** @param {'iri'|'mum'} name */
export async function createCloseUp(name, base = '/people/') {
  const gltf = await new GLTFLoader().loadAsync(base + name + '.glb')
  const model = gltf.scene
  model.traverse((/** @type {any} */ o) => {
    if (!o.isMesh) return
    o.frustumCulled = false
    o.castShadow = o.receiveShadow = true
    if (o.material.map) o.material.map.anisotropy = 8
  })
  if (name === 'iri') sweepFringe(model.getObjectByName('head_hair'))
  const face = createFace(model, CAST[name])
  const catchlight = new THREE.Vector3()
  face.lamp(catchlight)
  const mixer = new THREE.AnimationMixer(model)
  let head = null
  model.traverse(o => { if (/** @type {any} */ (o).isBone && o.name === 'head') head = o })
  let playing = null
  function play(clip) {
    const found = THREE.AnimationClip.findByName(gltf.animations, clip)
    if (!found || playing?.getClip() === found) return
    const next = mixer.clipAction(found).reset().play()
    if (playing) next.crossFadeFrom(playing, .6, false)
    playing = next
  }
  play('idle')
  return {
    group: model,
    apply({ look = undefined, mouth = 0, mood = 'dawn', clip = 'idle' } = {}, dt = 0) {
      play(clip)
      mixer.update(dt)
      model.updateMatrixWorld(true)
      face.update(dt, { mood, mouth, look })
    },
    head: out => head.getWorldPosition(out),
    lamp: at => { catchlight.copy(at) },
    dispose() {
      model.removeFromParent()
      mixer.stopAllAction()
      face.dispose()
    }
  }
}
