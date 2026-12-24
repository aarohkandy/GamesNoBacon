// What the player's own hands take from the place they are in: a thin rim in the place's colour from where
// its light comes, one weak fill, the nearest real lamp, and very little from everywhere. The ember they hold
// (hand-skin.js) is the key. Lights live in the hands' own scene; their number never changes.
import * as THREE from 'three'
import { lamps, lampColor, lampState } from './blackout-light.js'
import { MOODS } from './blackout-moods.js'
import { ember } from './flash.js'

// rimDir points from the hand toward the light, as seen: x right, y up, z toward the eye.
// A place's own `mood.hands` replaces these.
const HANDS = {
  'south-quay': { rim: 0xaab8d8, rimDir: [-1, .7, -.5], fill: 0x45506e, fillLevel: .22 },
  'orchid-row': { rim: 0x7fe0b0, rimDir: [-1, .3, -.25], fill: 0x1f5c48, fillLevel: .3 },
  // (the lane's white lamp off the wet stone: a raised hand shows its back, not a black cut-out)
  'needle-lane': { rim: 0xff7a33, rimDir: [.2, -.5, -1], fill: 0xc4b4ac, fillLevel: .6 },
  'north-quay': { rim: 0xcfe2e6, rimDir: [-.6, .6, -.6], fill: 0x8fb0b4, fillLevel: .55 },
  concourse: { rim: 0x8c93d8, rimDir: [1, .6, -.4], fill: 0x3f416a, fillLevel: .3 },
  'relay-club': { rim: 0xff7a1e, rimDir: [-1, .5, -.3], fill: 0x5a7ad0, fillLevel: .28 },
  turbine: { rim: 0xff6a20, rimDir: [.4, .3, -1], fill: 0x2f6a5c, fillLevel: .35 },
  'flight-deck': { rim: 0xb8ccff, rimDir: [-.2, 1, -.6], fill: 0x34446e, fillLevel: .25 },
  'port-meridian': { rim: 0xff2a1a, rimDir: [1, .25, -.5], fill: 0x4a6080, fillLevel: .3 },
}
// a thin edge, not a second key
const RIM = 1.9
const DEFAULT = { rim: 0x9db6e8, rimDir: [-1, .8, -.4], fill: 0x3a4460, fillLevel: .22 }

const WHITE = new THREE.Color(0xffffff)

export function createHandLight(overlay) {
  const sky = new THREE.HemisphereLight(0x8fa0c4, 0x2a1c14, .25)
  const rim = new THREE.DirectionalLight(DEFAULT.rim, RIM)
  const fill = new THREE.DirectionalLight(DEFAULT.fill, DEFAULT.fillLevel)
  const near = new THREE.DirectionalLight(0xffc084, 0)
  near.position.set(.3, .6, -1)
  fill.position.set(.2, .5, 1) // from beside your own face, so the backs are never black
  overlay.add(sky, rim, fill, near)
  const want = { rim: new THREE.Color(), fill: new THREE.Color(), rimDir: new THREE.Vector3(), fillLevel: 0 }
  const lampDir = new THREE.Vector3(), lampTint = new THREE.Color(), toLamp = new THREE.Vector3()
  let version = -1, given = null, first = true

  function show(mood, { woken = false } = {}) {
    const hands = { ...DEFAULT, ...(HANDS[lampState.place] || {}), ...(mood?.hands || {}) }
    want.rim.set(hands.rim).lerp(WHITE, .25)
    // skin stays skin: the place's colour is mostly in the rim
    want.fill.set(hands.fill).lerp(WHITE, .3)
    want.rimDir.fromArray(hands.rimDir).normalize()
    // Its own lamp lit, the place gives a little more back.
    want.fillLevel = hands.fillLevel * (woken ? 3.2 : 2.4)
    given = mood
  }

  function frame(dt, eye) {
    if (version !== lampState.version) {
      version = lampState.version
      const mood = MOODS[lampState.place]
      show(mood || given, { woken: lampState.woken })
    }
    const k = first ? 1 : 1 - Math.exp(-3 * Math.max(0, dt))
    first = false
    rim.color.lerp(want.rim, k)
    fill.color.lerp(want.fill, k)
    rim.position.lerp(want.rimDir, k)
    // the lamp you are standing near, from where it really is
    let best = 0
    if (eye) for (const lamp of lamps) {
      if (!lamp.lit) continue
      toLamp.set(lamp.x, lamp.y, lamp.z).sub(eye.position)
      const d = toLamp.length(), worth = d < lamp.range ? lamp.power * (1 - d / lamp.range) / (1 + d * d * .03) : 0
      if (worth <= best) continue
      best = worth
      lampDir.copy(toLamp).normalize()
      lampTint.copy(lampColor(lamp))
    }
    if (best) {
      lampDir.applyQuaternion(eye.quaternion.clone().invert())
      near.position.lerp(lampDir, k).normalize()
      near.color.lerp(lampTint, k)
    }
    near.intensity += (Math.min(1.5, .15 + best * 1.1) - near.intensity) * k
    // In a burst the hands go to silhouette against their own light.
    const burst = Math.max(ember.boost || 0, ember.flash || 0)
    rim.intensity = RIM * (1 - .5 * burst)
    fill.intensity += (want.fillLevel * (1 + 1.6 * (ember.flash || 0)) - fill.intensity) * Math.min(1, k * 8)
    overlay.environmentIntensity = .14
  }

  show()
  return { show, frame }
}
