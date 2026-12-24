// The street is drawn a little smaller than the screen and sharpened back up to it: at .85 that is
// 28% fewer pixels to light. The hands and the HUD stay at full size. Sizes are set while loading
// (and on a window resize), never in play.
import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// Share of the screen's width and height, per map, on medium.
export const PLACE_SCALE = { storm: .85, cape: 1, ridge: .85 }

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
  let picture = null, quad = null
  const size = new THREE.Vector2()
  const uniforms = { image: { value: null }, pixel: { value: new THREE.Vector2() } }
  function resize(scale) {
    picture?.dispose()
    picture = null
    if (scale >= 1) return
    renderer.getDrawingBufferSize(size)
    picture = new THREE.FramebufferTexture(Math.round(size.x * scale), Math.round(size.y * scale))
    picture.minFilter = picture.magFilter = THREE.LinearFilter
    uniforms.image.value = picture
    uniforms.pixel.value.set(1 / picture.image.width, 1 / picture.image.height)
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
  return { resize, draw }
}
