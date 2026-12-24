// The street is drawn a little smaller than the screen and sharpened back up to it: at .85 that is
// 28% fewer pixels to light. The hands and the HUD stay at full size. A machine that misses frames
// gets a smaller share while it plays (createGovernor). Every size is made while loading (and on a
// window resize), so a change in play only picks another one.
import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// Share of the screen's width and height, per map, on medium.
export const PLACE_SCALE = { storm: .85, cape: 1, ridge: .85 }

// The smaller shares a slow machine steps down through, below the map's own.
export const STEPS = [.85, .72, .62, .54]

// Watches the time between frames and says which rung of the ladder to draw on: 0 is the map's own
// share. The first two seconds of a match are not counted: things are still arriving. Then four late
// frames in forty (under 50 a second) is a step down, two when half are late. Ten clean seconds is a
// step back up; a rung that is left again soon after is not tried a second time.
// A step down is then judged over forty frames. If they are no less late, the processor is short and
// not the graphics card: a smaller picture gains nothing, so the picture goes back, and the next try
// waits 15 s, then twice as long each time, up to four minutes.
export function createGovernor(rungs) {
  let rung = 0, best = 0, seen = 0, late = 0, sum = 0, clean = 0, rest = 0, climbed = 0, time = 0
  let before = null, hold = 0, patience = 15000
  return gap => {
    // A stall or a hidden tab says nothing about the size of the picture.
    if (!(gap > 0 && gap < 100)) return rung
    time += gap
    if (time < 2000) return rung
    if (rest) { rest--; return rung }
    seen++
    sum += gap
    if (gap > 20) late++
    const bad = late >= 4
    if ((before || !bad) && seen < 40) return rung
    const share = late / seen, mean = sum / seen
    if (before && bad && share > before.share * .75 && mean > before.mean * .93) {
      rung = before.rung
      best = Math.min(best, rung)
      hold = time + patience
      patience = Math.min(patience * 2, 240000)
      before = null
      clean = climbed = 0
      rest = 20
    } else {
      if (before) patience = 15000
      before = null
      clean = late <= 1 ? clean + 1 : 0
      // Late straight after a climb: that rung was too much. Back one, and stay there.
      const failed = bad && climbed > 0 && time - climbed < 8000
      const down = time < hold ? rung : Math.min(rungs - 1, rung + (late * 2 >= seen && !failed ? 2 : 1))
      const to = bad ? down : clean >= 15 ? Math.max(best, rung - 1) : rung
      if (to !== rung) {
        if (failed) best = rung + 1
        if (to > rung) before = { rung, share, mean }
        climbed = to < rung ? time : 0
        rung = to
        clean = 0
        rest = 20
      }
    }
    seen = late = sum = 0
    return rung
  }
}

// Contrast-adaptive sharpening (after AMD's CAS): the four neighbours are taken away in proportion to
// the room left before black or white, so an edge firms up without a halo. Takes values 0 to 1.
export const sharpenGLSL = /* glsl */ `
  vec3 firm(vec3 c, vec3 n, vec3 s, vec3 e, vec3 w) {
    vec3 low = min(c, min(min(n, s), min(e, w))), high = max(c, max(max(n, s), max(e, w)));
    vec3 room = sqrt(clamp(min(low, 1. - high) / max(high, vec3(1e-4)), 0., 1.));
    vec3 take = room * -.14;
    return clamp((c + (n + s + e + w) * take) / (1. + 4. * take), 0., 1.);
  }
`

// For a map drawn straight to the screen (Frostline, Cape Solis): into a corner of the screen, out as a
// texture, and back over the whole of it. The materials compile and blend as they always have.
export function createScaled(renderer) {
  let rungs = [], picture = null, quad = null, govern = null, rung = 0
  const size = new THREE.Vector2()
  const uniforms = { image: { value: null }, pixel: { value: new THREE.Vector2() } }
  function use(next) {
    rung = next
    picture = rungs[rung].picture
    // For test scripts: the share of the screen the street is drawn at.
    Object.assign(globalThis, { __rung: rungs[rung].share })
    if (!picture) return
    uniforms.image.value = picture
    uniforms.pixel.value.set(1 / picture.image.width, 1 / picture.image.height)
  }
  function resize(scale) {
    for (const r of rungs) r.picture?.dispose()
    renderer.getDrawingBufferSize(size)
    rungs = [scale, ...STEPS.filter(s => s < scale - .05)].map(share => {
      if (share >= 1) return { share, picture: null }
      const made = new THREE.FramebufferTexture(Math.round(size.x * share), Math.round(size.y * share))
      made.minFilter = made.magFilter = THREE.LinearFilter
      renderer.initTexture(made)
      return { share, picture: made }
    })
    govern = createGovernor(rungs.length)
    use(0)
    quad ??= new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms, depthWrite: false, depthTest: false, blending: THREE.NoBlending,
      vertexShader: 'varying vec2 st; void main() { st = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `
        uniform sampler2D image;
        uniform vec2 pixel;
        varying vec2 st;
        ${sharpenGLSL}
        void main() {
          gl_FragColor = vec4(firm(texture2D(image, st).rgb,
            texture2D(image, st + vec2(0., pixel.y)).rgb, texture2D(image, st - vec2(0., pixel.y)).rgb,
            texture2D(image, st + vec2(pixel.x, 0.)).rgb, texture2D(image, st - vec2(pixel.x, 0.)).rgb), 1.);
        }`
    }))
  }
  // Behind the loading screen: each size is drawn once, so none is new to the GPU in play.
  function warm(scene, camera) {
    for (let i = rungs.length - 1; i >= 0; i--) use(i), draw(scene, camera)
  }
  // The time since the frame before, while a match is on.
  function pace(gap) {
    const next = govern(gap)
    if (next !== rung) use(next)
  }
  function draw(scene, camera) {
    if (!picture) {
      renderer.clear()
      renderer.render(scene, camera)
      return
    }
    const ratio = renderer.getPixelRatio()
    renderer.getDrawingBufferSize(size)
    renderer.setViewport(0, 0, picture.image.width / ratio, picture.image.height / ratio)
    renderer.setScissor(0, 0, picture.image.width / ratio, picture.image.height / ratio)
    renderer.setScissorTest(true)
    renderer.clear()
    renderer.render(scene, camera)
    renderer.copyFramebufferToTexture(picture)
    renderer.setScissorTest(false)
    renderer.setViewport(0, 0, size.x / ratio, size.y / ratio)
    quad.render(renderer)
  }
  return { resize, warm, pace, draw, get share() { return rungs[rung].share } }
}
