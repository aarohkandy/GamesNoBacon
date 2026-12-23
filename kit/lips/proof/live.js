// The game's own actor (head, skin, hair, lips) speaking takes under the b-7 close-up light, one frame at a time.
import * as T from 'three'
import { createActor } from '/GamesNoBacon/afterlight/src/film/cast.js'
import { createSet } from '/GamesNoBacon/afterlight/src/film/sets/index.js'
import { createLens } from '/GamesNoBacon/afterlight/src/film/kit/lens.js'
import { createLookLight } from '/GamesNoBacon/afterlight/src/film/kit/skin.js'
import { loadTrack } from '/GamesNoBacon/afterlight/src/film/kit/lips.js'

const W = 900, H = 822, FPS = 30 // one half of b-7
const renderer = new T.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true })
renderer.autoClear = false; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap
renderer.setSize(W, H)
document.body.append(renderer.domElement)
const lens = createLens(renderer, { tonemap: 'aces', ao: { intensity: 0, radius: .035 }, bloom: { strength: .02, threshold: 1.2 }, grain: .03, vignette: .32, grade: { saturation: .86 } })
lens.setQuality('high')
const camera = new T.PerspectiveCamera(13.3, W / H, .05, 600)
let scene, set, actor, balls, skin, track, t = 0, clock = 1, head, mouthLocal, home, held
const follow = new T.Vector3(), now = new T.Vector3()
const draw = () => { set.update(clock, 1 / FPS, camera); lens.render(scene, camera, null, null, 1 / FPS) }
const lid = () => skin ? skin.morphTargetInfluences[skin.morphTargetDictionary.eyeBlinkLeft] : 0

window.open_ = async (who, mood) => {
  scene = new T.Scene()
  set = await createSet('wheelhouse', { renderer, quality: 'medium' })
  set.group.position.set(0, 0, .1); scene.add(set.group)
  scene.background = set.background; scene.fog = set.fog; scene.environment = set.environment; scene.environmentIntensity = .4
  set.update(clock, 1 / FPS, camera); set.group.traverse(o => { if (o.isLight) o.intensity *= .45 })
  actor = await createActor(who)
  scene.add(actor.root); actor.place(new T.Vector3(), 0); scene.updateMatrixWorld(true)
  camera.position.set(0, 1.62, 1.1)
  for (let i = 0; i < 60; i++) actor.update(1 / FPS, { look: camera.position, mood, still: true })
  scene.updateMatrixWorld(true)
  const eyes = [], mid = new T.Vector3()
  actor.root.traverse(o => { if (o.isBone && /^eye_?[lr]$/i.test(o.name)) eyes.push(o.getWorldPosition(new T.Vector3())) })
  eyes.forEach(p => mid.add(p)); mid.divideScalar(eyes.length); mid.z += .012
  const target = mid.clone().add(new T.Vector3(0, -.026, -.02)), dist = .238 / 2 / Math.tan(T.MathUtils.degToRad(6.65))
  camera.position.set(Math.sin(.06) * dist, .03, Math.cos(.06) * dist).add(target); camera.lookAt(target); camera.updateProjectionMatrix()
  const look = createLookLight(scene, { head: mid, intensity: .9, color: 0xd4deee })
  actor.lamp(look.lamp)
  lens.set({ dof: { focus: camera.position.distanceTo(mid) - .008, aperture: 5 } })
  renderer.toneMappingExposure = .8
  balls = []; skin = null
  actor.root.traverse(o => {
    if (o.material?.customProgramCacheKey?.() === 'face-eye-2') balls.push(o)
    if (o.morphTargetDictionary && 'eyeBlinkLeft' in o.morphTargetDictionary) skin ??= o
    if (o.isSkinnedMesh && /^teeth_/.test(o.material.name)) {   // where the mouth is, fixed to the head bone
      o.geometry.computeBoundingBox()
      const i = o.skeleton.bones.findIndex(b => b.name === 'head')
      head = o.skeleton.bones[i]
      mouthLocal = o.geometry.boundingBox.getCenter(new T.Vector3()).applyMatrix4(o.bindMatrix).applyMatrix4(o.skeleton.boneInverses[i])
    }
  })
  home = head.getWorldPosition(new T.Vector3()); held = camera.position.clone()
  draw()
}

// The camera drifts with the head, slowly, as an operator would: the idle sway must not walk her out of frame.
function reframe() {
  head.getWorldPosition(now).sub(home)
  follow.lerp(now, 1 - Math.exp(-2.5 / FPS))
  camera.position.copy(held).add(follow)
}

// The frame again with only the actor, on bright green: any green pixel around the mouth is a hole through the head.
let worst = { holes: 0, url: null }
window.worstHole = () => worst.url
function holes() {
  const { background, fog } = scene, tone = renderer.toneMapping
  set.group.visible = false; scene.background = new T.Color(0, 1, 0); scene.fog = null; renderer.toneMapping = T.NoToneMapping
  renderer.setRenderTarget(null); renderer.clear(); renderer.render(scene, camera)
  const at = head.localToWorld(mouthLocal.clone()), right = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), up = new T.Vector3(0, 1, 0)
  const px = v => [Math.round((v.x + 1) / 2 * W), Math.round((v.y + 1) / 2 * H)]
  const [x0, y0] = px(at.clone().addScaledVector(right, -.028).addScaledVector(up, -.022).project(camera))
  const [x1, y1] = px(at.clone().addScaledVector(right, .028).addScaledVector(up, .012).project(camera))
  const gl = renderer.getContext(), data = new Uint8Array((x1 - x0) * (y1 - y0) * 4)
  gl.readPixels(x0, y0, x1 - x0, y1 - y0, gl.RGBA, gl.UNSIGNED_BYTE, data)
  let count = 0
  for (let i = 0; i < data.length; i += 4) if (data[i + 1] > 90 && data[i] < .6 * data[i + 1] && data[i + 2] < .6 * data[i + 1]) count++
  if (count > worst.holes) worst = { holes: count, url: renderer.domElement.toDataURL('image/jpeg', .95) }
  set.group.visible = true; scene.background = background; scene.fog = fog; renderer.toneMapping = tone
  return count
}

// How bright the white of the darker eye is on the frame just drawn (0..255), for the black-eye check.
function eyeWhite() {
  renderer.setRenderTarget(null)
  const gl = renderer.getContext(), px = new Uint8Array(36), at = new T.Vector3(), to = new T.Vector3(), side = new T.Vector3()
  return Math.min(...balls.map(ball => {
    ball.geometry.computeBoundingSphere()
    const r = ball.geometry.boundingSphere.radius
    return Math.max(...[-1, 1].map(s => {
      ball.getWorldPosition(at)
      to.copy(camera.position).sub(at).normalize()
      side.setFromMatrixColumn(camera.matrixWorld, 0)
      at.addScaledVector(side, s * r * .6).addScaledVector(to, r * .8).project(camera)
      gl.readPixels(Math.round((at.x + 1) / 2 * W) - 1, Math.round((at.y + 1) / 2 * H) - 1, 3, 3, gl.RGBA, gl.UNSIGNED_BYTE, px)
      let sum = 0
      for (let i = 0; i < 36; i += 4) sum += .2126 * px[i] + .7152 * px[i + 1] + .0722 * px[i + 2]
      return sum / 9
    }))
  }))
}

// a still with the lids set by hand, to see whether they meet
window.lids = (blink, squint) => {
  actor.update(1 / FPS, { look: camera.position, mood: 'neutral', still: true })
  actor.root.traverse(o => {
    for (const [name, v] of [['eyeBlinkLeft', blink], ['eyeBlinkRight', blink], ['eyeSquintLeft', squint], ['eyeSquintRight', squint]]) {
      const i = o.morphTargetDictionary?.[name]
      if (i !== undefined) o.morphTargetInfluences[i] = v
    }
  })
  draw()
  return renderer.domElement.toDataURL('image/jpeg', .95)
}
window.take = async id => {
  track = await loadTrack(new URL(`/GamesNoBacon/afterlight/assets/lips/${id}.json`, location.href))
  t = 0
  return Math.ceil((track.dur + .35) * FPS)
}
window.frame = mood => {
  const speech = t <= track.dur ? { track, time: t } : null
  actor.update(1 / FPS, { look: camera.position, mood, speech })
  reframe()
  const hole = holes()
  draw()
  t += 1 / FPS; clock += 1 / FPS
  return { jpg: renderer.domElement.toDataURL('image/jpeg', .94), white: eyeWhite(), open: 1 - lid(), hole }
}
window.ready = true
