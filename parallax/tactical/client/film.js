import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

const vertexShader = `
  varying vec2 coord;
  void main() {
    coord = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }`

function pass(fragmentShader, uniforms, toneMapped = false) {
  return new T.ShaderMaterial({
    vertexShader, fragmentShader: 'varying vec2 coord;\n' + fragmentShader,
    uniforms, toneMapped, depthTest: false, depthWrite: false, blending: T.NoBlending
  })
}

// Four bilinear reads cover a 4 × 4 footprint. Threshold before averaging so a
// thin strip still illuminates its surroundings as it moves across a pixel.
const extract = `
  uniform sampler2D source;
  uniform vec2 pixel;
  vec3 light(vec2 v) {
    vec3 c = max(texture2D(source, v).rgb, vec3(0.));
    float peak = max(max(c.r, c.g), c.b);
    return c * smoothstep(.53, 1.46, peak) * (4. / (4. + peak));
  }
  void main() {
    vec2 d = vec2(pixel.x, -pixel.y);
    vec3 bloom = light(coord+pixel) + light(coord-pixel) + light(coord+d) + light(coord-d);
    gl_FragColor = vec4(.25 * bloom, 1.);
  }`

// The off-center offsets place each bilinear read at the weighted average of
// two adjacent texels. A separable nine-tap Gaussian costs five reads per axis.
const diffuse = `
  uniform sampler2D source;
  uniform vec2 axis;
  void main() {
    vec2 d = axis * 1.384615;
    vec2 e = axis * 3.230769;
    vec3 c = texture2D(source, coord).rgb * .227027;
    c += (texture2D(source, coord+d).rgb + texture2D(source, coord-d).rgb) * .316216;
    c += (texture2D(source, coord+e).rgb + texture2D(source, coord-e).rgb) * .070270;
    gl_FragColor = vec4(c, 1.);
  }`

const grade = `
  uniform sampler2D source, glow;
  uniform float scatter;
  void main() {
    vec3 c = max(texture2D(source, coord).rgb, vec3(0.));
    float luma = dot(c, vec3(.2126, .7152, .0722));
    float lit = smoothstep(.025, .53, luma);
    c = mix(vec3(luma), c, mix(.944, 1.01, lit));
    c *= mix(vec3(.967, .993, 1.02), vec3(1.028, 1.005, .969), lit);
    c += texture2D(glow, coord).rgb * scatter * vec3(1.06, 1., .93);
    vec2 p = coord * 2. - 1.;
    c *= 1. - .135 * smoothstep(.15, 2., dot(p, p));
    gl_FragColor = vec4(c, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    float noise = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
    gl_FragColor.rgb += (noise - .5) * (.85 / 255.);
  }`

function supportedSamples(renderer) {
  if (!renderer.extensions.has('EXT_color_buffer_float') &&
      !renderer.extensions.has('EXT_color_buffer_half_float')) return 0
  const gl = renderer.getContext()
  const counts = format => gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES) || []
  const color = counts(gl.RGBA16F), depth = counts(gl.DEPTH_COMPONENT24)
  return [2, 4].find(n => color.includes(n) && depth.includes(n)) || 0
}

function buffers(samples, city) {
  const target = (name, depthBuffer) => {
    const rt = new T.WebGLRenderTarget(1, 1, {
      type: T.HalfFloatType, depthBuffer, resolveDepthBuffer: false,
      samples: depthBuffer ? samples : 0, colorSpace: T.LinearSRGBColorSpace
    })
    rt.texture.name = 'Lens / ' + name
    return rt
  }
  const frame = target('radiance', true), a = target('bloom', false), b = target('spread', false)
  const source = { value: frame.texture }
  const gather = pass(extract, { source, pixel: { value: new T.Vector2() } })
  const blur = pass(diffuse, { source: { value: a.texture }, axis: { value: new T.Vector2() } })
  const output = pass(grade, { source, glow: { value: a.texture }, scatter: { value: city ? .088 : .077 } }, true)
  const quad = new FullScreenQuad(gather)
  return {
    frame,
    resize(w, h) {
      frame.setSize(w, h)
      a.setSize(Math.ceil(w / 4), Math.ceil(h / 4))
      b.setSize(a.width, a.height)
      gather.uniforms.pixel.value.set(1 / w, 1 / h)
    },
    resolve(renderer) {
      // Three keeps non-XR targets linear. The sole tone map and output-space
      // conversion happen on the final draw to the screen.
      renderer.setRenderTarget(a)
      quad.material = gather
      quad.render(renderer)
      renderer.setRenderTarget(b)
      quad.material = blur
      blur.uniforms.source.value = a.texture
      blur.uniforms.axis.value.set(1 / a.width, 0)
      quad.render(renderer)
      renderer.setRenderTarget(a)
      blur.uniforms.source.value = b.texture
      blur.uniforms.axis.value.set(0, 1 / a.height)
      quad.render(renderer)
      renderer.setRenderTarget(null)
      quad.material = output
      quad.render(renderer)
    },
    dispose() {
      for (const resource of [frame, a, b, gather, blur, output, quad]) resource.dispose()
    }
  }
}

// Wrap the arena draw only, after reflections and before the hand camera.
export function createFilm(renderer, city) {
  const size = new T.Vector2()
  let lens, samples, active = false
  function dispose() {
    if (active) renderer.setRenderTarget(null)
    active = false
    lens?.dispose()
    lens = null
  }
  return {
    begin(quality) {
      if (quality !== 'high') {
        if (lens) dispose()
        return
      }
      if (renderer.getRenderTarget() || renderer.xr.isPresenting) return
      samples ??= supportedSamples(renderer)
      if (!samples) return
      renderer.getDrawingBufferSize(size)
      if (!(size.x > 0 && size.y > 0)) return
      lens ??= buffers(samples, city)
      lens.resize(size.x, size.y)
      renderer.setRenderTarget(lens.frame)
      active = true
    },
    finish() {
      if (!active) return
      active = false
      try { lens.resolve(renderer) }
      finally { if (renderer.getRenderTarget()) renderer.setRenderTarget(null) }
    },
    dispose
  }
}
