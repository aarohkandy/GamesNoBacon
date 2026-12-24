// Iri and her mother on the Morrow's deck, and the neighbours who came aboard: the shared cast (kit/people),
// moved by its captured acting. Positions are the deck's own metres (lamp-set.js); what eyes and hands aim at
// is in the world. Needs a page: under the node tests the deck is simply empty.
//   const cast = await loadDeckCast()                  as the player reaches the lamp, not when she is needed
//   const scene = createReunion(cast, deck, { osei })  behind a black screen
//   scene.update(seconds since boarding, dt, camera position) · scene.dispose()
import * as THREE from 'three'
import { coatPia, loadBodies, nightLook } from './crew-body.js'

const UP = new THREE.Vector3(0, 1, 0)
const { clamp, smoothstep } = THREE.MathUtils
const ease = (t, a = 0, b = 1) => smoothstep(clamp((t - a) / (b - a), 0, 1), 0, 1)

// Where their hands meet, and the line from Iri to her mum: nearly across the view, mum a little nearer to us.
export const MEET = new THREE.Vector3(1.5, 1.1, -.1)
const ALONG = new THREE.Vector3(.62, 0, .78).normalize()
const IRI = MEET.clone().addScaledVector(ALONG, -.34).setY(0)
// Her turn to Mum carries her this far (acting.js): she starts that much back, or she ends with her hands in her coat.
const TURN = new THREE.Vector3(.085, 0, .155)
const MUM = MEET.clone().addScaledVector(ALONG, .37).setY(0)
const FROM = MUM.clone().add(new THREE.Vector3(1.15, 0, .5))
const OUT = Math.atan2(.75, -.66) // the way to the sunrise

// Those who came aboard: who, where they sit, which way, and how small.
const NEIGHBOURS = (osei) => [
  { who: 'old_man', x: -1.75, z: -1.6, face: 2.2, scale: .97 },
  { who: 'sil', pia: true, x: -2.5, z: -2.5, face: 2.05, scale: .76, head: 1.18 },
  { who: osei ? 'striker_2' : 'striker_1', x: -2.6, z: -.7, face: 2.1, scale: 1 }
]

export async function loadDeckCast() {
  await loadBodies()
  const kit = await import('../../../kit/people/people.js')
  await Promise.all([
    kit.preload(['mara', 'ines'], { lod: 'hero' }),
    kit.preload(['old_man', 'sil', 'striker_1', 'striker_2'], { lod: 'near' })
  ])
  return kit
}

// "Oh, love. Your hands are freezing." as mouth shapes, one bump a syllable.
const SYLLABLES = [[.12, .75, 1], [.62, .6, .1], [1.3, .45, .9], [1.55, .85, 0], [1.85, .4, 0], [2.08, .55, 0], [2.36, .5, .2]]
function line() {
  const fps = 30, dur = 2.8, open = new Uint8Array(fps * dur), round = new Uint8Array(fps * dur)
  for (let i = 0; i < open.length; i++) for (const [at, wide, pout] of SYLLABLES) {
    const bump = Math.max(0, 1 - Math.abs(i / fps - at) / .15)
    open[i] = Math.max(open[i], 120 * wide * bump)
    round[i] = Math.max(round[i], 150 * pout * bump)
  }
  return { fps, dur, ch: { jawOpen: open, mouthFunnel: round } }
}

export const LINE_AT = 4.6
const ELBOW = .65 // radians

// A soft puff of breath in the cold.
function puffTexture() {
  const size = 64, data = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const x = (i % size + .5) / size * 2 - 1, y = (Math.floor(i / size) + .5) / size * 2 - 1
    data.set([255, 255, 255, 255 * Math.max(0, 1 - Math.hypot(x, y)) ** 2], i * 4)
  }
  const map = new THREE.DataTexture(data, size, size)
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

/** `seat` puts something under a sitter.
 * @param {any} kit @param {THREE.Group} deck @param {{osei?: boolean, seat?: (x: number, z: number, face: number, top: number) => void}} [options] */
export function createReunion(kit, deck, { osei = false, seat = undefined } = {}) {
  const people = []
  function person(who, lod, at, face) {
    const p = kit.createPerson(who, { lod })
    for (const mesh of p.meshes) {
      mesh.frustumCulled = false
      mesh.castShadow = mesh.receiveShadow = true
    }
    p.root.position.copy(at)
    p.root.rotation.y = face
    deck.add(p.root)
    people.push(p)
    return p
  }

  const iri = person('mara', 'hero', IRI.clone().sub(TURN), OUT)
  const mum = person('ines', 'hero', FROM, Math.atan2(MUM.x - FROM.x, MUM.z - FROM.z))
  iri.play('idle_breathe', { fade: 0 })
  iri.feel('worry', .9, .1)
  mum.feel('worry', .9, .1)

  const sitters = NEIGHBOURS(osei).map(({ who, pia, x, z, face, scale, head }) => {
    const p = person(who, 'near', new THREE.Vector3(x, 0, z), face)
    if (pia) coatPia(p)
    p.root.scale.setScalar(scale)
    if (head) p.bones['Bip01 Head'].scale.multiplyScalar(head)
    p.play('sit', { fade: 0 })
    p.feel(who === 'old_man' ? 'tired' : 'warm', .6, .1)
    p.update(.05)
    p.root.updateMatrixWorld(true)
    const hips = deck.worldToLocal(p.bones['Bip01 Pelvis'].getWorldPosition(new THREE.Vector3()))
    seat?.(hips.x, hips.z, face, (hips.y - .13 * scale))
    return p
  })

  const world = (local, out) => deck.localToWorld(out.copy(local))
  const headOf = (p, out) => p.bones['Bip01 Head'].getWorldPosition(out)
  const sunPoint = new THREE.Vector3(), gaze = new THREE.Vector3(), mouth = new THREE.Vector3()
  const meet = MEET.clone(), side = new THREE.Vector3().crossVectors(UP, ALONG)
  // What each hand is asked to do: [who, hand, outward offset toward Iri's left, hand target]
  const hands = [[iri, 'left', .026], [iri, 'right', -.026], [mum, 'left', -.062], [mum, 'right', .062]].map(([who, hand, out]) =>
    ({ who, hand, out, goal: { position: new THREE.Vector3(), along: new THREE.Vector3(), palm: new THREE.Vector3(), curl: who === iri ? .22 : .42 } }))

  // Breath: one puff each, and the long warm one her mum gives their hands.
  const puff = puffTexture()
  const breaths = [iri, mum, ...sitters].map((p, i) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: 0xffd9b8, transparent: true, depthWrite: false, opacity: 0 }))
    deck.add(sprite)
    return { p, sprite, phase: i * .43 }
  })
  const forward = new THREE.Vector3()
  function breathe(t, warming) {
    for (const { p, sprite, phase } of breaths) {
      const blow = warming && p === mum ? warming : 0
      const k = blow ? ((t * .55) % 1) / .8 : ((t / 3.4 + phase) % 1) / .55
      sprite.material.opacity = k < 1 ? (blow ? .3 * blow : .13) * Math.sin(Math.PI * k) : 0
      deck.worldToLocal(headOf(p, mouth))
      forward.set(0, 0, 1).applyQuaternion(p.root.quaternion)
      mouth.addScaledVector(forward, .12)
      mouth.y -= .02
      const run = Math.min(1, k)
      if (blow) sprite.position.copy(mouth).lerp(meet, run * .8)
      else sprite.position.copy(mouth).addScaledVector(forward, run * .14).setY(mouth.y + run * .05)
      sprite.scale.setScalar(.035 + run * (blow ? .2 : .13))
    }
  }

  // Lean a bone about a world axis, after the clip has posed it.
  const parentTurn = new THREE.Quaternion(), tip = new THREE.Quaternion()
  function lean(p, name, axis, angle) {
    const bone = p.bones['Bip01 ' + name]
    bone.parent.getWorldQuaternion(parentTurn)
    tip.setFromAxisAngle(axis, angle).multiply(parentTurn)
    bone.quaternion.premultiply(parentTurn.invert().multiply(tip))
    bone.updateWorldMatrix(false, true)
  }
  const toMum = new THREE.Vector3().crossVectors(UP, ALONG), toIri = toMum.clone().negate()

  // The rig's elbows hang close, so hands held before her chest put a forearm inside her coat and the sleeve ended at
  // the elbow. Each elbow is swung out about the line from shoulder to wrist: the hand stays where it was.
  const shoulder = new THREE.Vector3(), elbow = new THREE.Vector3(), wrist = new THREE.Vector3(), axis = new THREE.Vector3()
  const outward = new THREE.Vector3(), held_ = new THREE.Quaternion()
  function elbowOut(p, side_, angle) {
    const s = side_ === 'left' ? 'L ' : 'R ', fore = p.bones['Bip01 ' + s + 'Forearm'], palm = p.bones['Bip01 ' + s + 'Hand']
    p.bones['Bip01 ' + s + 'UpperArm'].getWorldPosition(shoulder)
    fore.getWorldPosition(elbow)
    palm.getWorldPosition(wrist)
    palm.getWorldQuaternion(held_)
    axis.subVectors(wrist, shoulder).normalize()
    outward.copy(side).multiplyScalar(side_ === 'left' ? 1 : -1)
    elbow.sub(shoulder)
    lean(p, s + 'UpperArm', axis, angle * Math.sign(outward.dot(wrist.crossVectors(axis, elbow))))
    palm.parent.getWorldQuaternion(parentTurn)
    palm.quaternion.copy(parentTurn.invert().multiply(held_))
    palm.updateWorldMatrix(false, true)
  }

  let clock = 0, done = new Set()
  const once = (name, when, fn) => { if (clock >= when && !done.has(name)) { done.add(name); fn() } }

  /** @param {number} t @param {number} dt @param {THREE.Vector3} eye the camera, world */
  function update(t, dt, eye) {
    clock = t
    nightLook.value = 0
    deck.updateWorldMatrix(true, false)
    world(sunPoint.set(IRI.x + Math.sin(OUT) * 30, 2.4, IRI.z + Math.cos(OUT) * 30), sunPoint)
    once('arrive', .5, () => mum.walkTo(MUM.clone(), { speed: .95, face: IRI.clone() }))
    once('sees', 1.6, () => iri.feel('fear', .35, .5))
    once('turn', 2.1, () => iri.face(MUM.clone()))
    once('knows', 2.9, () => { mum.feel('grief', .55, .8); iri.feel('grief', .45, 1.2) })
    once('say', LINE_AT, () => {
      let from = 0
      mum.say(line(), () => (from ||= clock, clock - from))
      mum.act('talk-sad')
      iri.act('listen-sad')
    })
    once('soften', 6.6, () => { mum.feel('warm', .75, 1.6); iri.feel('warm', .6, 2) })
    once('cold', 7.4, () => mum.stop())
    once('up', 11, () => iri.feel('warm', 1, .9))
    // Eyes: her on the sunrise until she hears a step, then on each other; her mum on their hands while she
    // warms them; and one look from Iri to you, who carried it.
    iri.look(t < 1.6 ? sunPoint : t > 11 && t < 13.6 ? eye : mum.bones['Bip01 Head'], t < 1.6 ? .8 : 1)
    mum.look(t > 7.4 && t < 11 ? world(meet, gaze) : iri.bones['Bip01 Head'], t < 2.4 ? .4 : 1)

    const up = ease(t, 7, 9) * (1 - ease(t, 13, 14.5) * .5)
    meet.copy(MEET).setY(MEET.y + up * .19)
    const held = ease(t, 3.5, 4.6)
    for (const { who, hand, out, goal } of hands) {
      const theirs = who === mum ? -1 : 1
      world(meet, goal.position)
      goal.position.addScaledVector(side, out)
      goal.position.y += (who === mum ? -.012 : 0) + (hand === 'left' ? .006 : -.006)
      goal.along.copy(ALONG).multiplyScalar(theirs).addScaledVector(UP, .3 + up * .7)
      goal.palm.copy(side).multiplyScalar(out > 0 ? -1 : 1).addScaledVector(UP, who === mum ? .25 : 0)
      // Hands go out as each is near enough: mum only once she has stopped walking.
      who.reach(hand, held > 0 ? goal : null, who === mum ? held : ease(t, 3.2, 4.2))
    }

    for (const p of people) p.update(dt)
    for (const hand of ['left', 'right']) elbowOut(iri, hand, ELBOW * ease(t, 3.2, 4.2))
    // Foreheads nearly touching over their hands.
    const close = ease(t, 12.6, 15.2)
    const bow = ease(t, 7.4, 9) * (1 - ease(t, 10.4, 11.2)) * .13
    for (const [p, axis, down] of /** @type {[any, THREE.Vector3, number][]} */ ([[mum, toIri, bow], [iri, toMum, 0]])) {
      if (close > 0 || down > 0) {
        lean(p, 'Spine1', axis, close * .09 + down * .5)
        lean(p, 'Neck', axis, close * .13 + down * .7)
        lean(p, 'Head', axis, close * .09)
      }
    }
    breathe(t, ease(t, 8, 8.6) * (1 - ease(t, 10.4, 11)))
  }

  return {
    meet, update,
    dispose() {
      nightLook.value = 1
      for (const p of people) p.dispose()
      for (const { sprite } of breaths) { sprite.material.dispose(); sprite.removeFromParent() }
      puff.dispose()
      people.length = 0
    }
  }
}
