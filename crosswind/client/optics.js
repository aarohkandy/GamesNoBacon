import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { fires } from '../shared/storm.js'
import { STEPS, createGovernor, sharpenGLSL } from './render-scale.js'

const fullscreen = /* glsl */ `
  varying vec2 st;
  void main() {
    st = uv;
    gl_Position = vec4(position.xy,0.,1.);
  }
`
const glare = /* glsl */ `
  uniform sampler2D image;
  uniform vec2 axis;
  uniform float extractLight;
  varying vec2 st;
  vec3 readLight(vec2 position) {
    vec3 sampled = texture2D(image,position).rgb;
    float peak = max(sampled.r,max(sampled.g,sampled.b));
    float threshold = smoothstep(1.,2.6,peak);
    return min(sampled, vec3(8.)) * mix(1.,threshold,extractLight);
  }
  void main() {
    vec3 c = readLight(st) * .227027;
    c += (readLight(st - axis * 1.384615) + readLight(st + axis * 1.384615)) * .316216;
    c += (readLight(st - axis * 3.230769) + readLight(st + axis * 3.230769)) * .070270;
    gl_FragColor = vec4(c,1.);
  }
`

const develop = /* glsl */ `
  uniform sampler2D image;
  uniform sampler2D depthField;
  uniform sampler2D soft;
  uniform sampler2D broad;
  uniform mat4 clipToWorld;
  uniform mat4 eyeToWorld;
  uniform vec2 pixel;
  uniform vec2 clipRange;
  uniform vec3 embers[3];
  uniform float clockTime;
  uniform float lightning;
  uniform float quality;
  uniform vec3 balance; // camera white balance, scaled to keep exposure (same setting as kit/lens.js)
  uniform float sharpen; // 1 when the street was drawn smaller than the screen
  varying vec2 st;
  ${sharpenGLSL}
  // The street's own light, sharpened where it is stretched. In the 0 to 1 that an eye would grade.
  vec3 eased(vec2 at) { vec3 c = max(texture2D(image, at).rgb, vec3(0.)); return sqrt(c / (1. + c)); }
  vec3 street() {
    if (sharpen < .5) return texture2D(image,st).rgb;
    vec3 v = firm(eased(st), eased(st + vec2(0., pixel.y)), eased(st - vec2(0., pixel.y)),
      eased(st + vec2(pixel.x, 0.)), eased(st - vec2(pixel.x, 0.)));
    v = min(v * v, vec3(.998));
    return v / (1. - v);
  }
  float hash(vec2 p) {
    vec3 q = fract(p.xyx * vec3(.1031,.11369,.13787));
    q += dot(q,q.yzx + 19.19);
    return fract((q.x + q.y)*q.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
               mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
  float linearDepth(vec2 uv) {
    float d = texture2D(depthField,uv).x;
    return clipRange.x * clipRange.y / max(.001,clipRange.y - d * (clipRange.y - clipRange.x));
  }
  // Short-range depth discontinuities darken floor seams, sills and contacts.
  float contact(vec2 pos, float z) {
    vec2 stepUV = pixel * clamp(70. / (z + 1.),2.,13.);
    float occlusion = 0.;
    vec2 dir = vec2(.91,.414608);
    for (int i=0;i<8;i++) {
      float separation = z - linearDepth(pos + stepUV * dir * (.22 + float(i) * .098));
      float bias = .018 + .0032 * z;
      occlusion += smoothstep(bias,bias+.085,separation) * (1. - smoothstep(.12,.94,separation));
      dir = mat2(-.73737,-.67549,.67549,-.73737) * dir;
    }
    return 1. - occlusion * .095;
  }
  vec3 spray(vec3 origin, vec3 ray, float reach) {
    // Approximate scattering along the viewing ray, stopping on scene depth.
    // Low-lying vapour is denser than the air over the roofs.
    float run = min(reach,72.);
    vec3 plane = origin + ray * run * .55;
    float t = clockTime;
    vec2 drift = plane.xz * .18 - vec2(.085,-.017)*t;
    float mist = noise(drift) * .62 + noise(drift*2.3 + plane.y*.3)*.38;
    float ground = exp(-max(plane.y-.2,0.)*.44);
    float sheet = smoothstep(1.,44.,run) * (.28 + .72 * mist) * ground;
    vec3 scatter = vec3(.23,.31,.435) * (.32 + .42 * lightning) * sheet;
    for (int i=0; i<3; ++i) {
      vec3 toFire = embers[i] - origin;
      float proj = clamp(dot(ray,toFire),0.,run);
      vec3 sep = toFire - ray*proj;
      float lamp = exp(-dot(sep,sep)*.9) * (.8 + .2*sin(clockTime*11.+float(i)*2.1)*sin(clockTime*6.3));
      float attenuation = smoothstep(0.,4.,proj) * (1.-smoothstep(16.,55.,proj));
      scatter += vec3(.09,.042,.014) * attenuation * lamp * (.63 + mist*.64);
    }
    return scatter;
  }
  void main() {
    float z = linearDepth(st);
    vec4 v = clipToWorld * vec4(st * 2. - 1.,1.,1.);
    vec3 ray = mat3(eyeToWorld) * (v.xyz / max(-v.z,.0001));
    vec3 origin = eyeToWorld[3].xyz;
    vec3 color = street();
    if (quality > .5 && z < 42.) color *= contact(st, z);
    vec3 shine = texture2D(soft,st).rgb * .045 + texture2D(broad,st).rgb * .035;
    float run = length(ray) * z;
    color += spray(origin, normalize(ray), run);
    color += shine;
    // A quiet cool shadow grade keeps incandescent light warm.
    float luma = dot(color,vec3(.2126,.7152,.0722));
    color = mix(vec3(luma),color,1.075);
    color *= mix(vec3(.89,.962,1.075),vec3(1.03,1.,.98),smoothstep(.055,.62,luma));
    vec2 edge = st - .5;
    color *= 1. - .42*dot(edge,edge);
    color = max(color*balance,vec3(0.));
    // The film's toe. ACES sends anything darker than a wall between two lamps to plain black, brick
    // and all. This multiplies only the darkest values, so nothing is filled in: black stays black,
    // and lamp light and mid tones are untouched.
    color *= 1. + .7 * (1. - smoothstep(0., .045, dot(color,vec3(.2126,.7152,.0722)) * toneMappingExposure / .6));
    gl_FragColor = vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb += (hash(gl_FragCoord.xy + fract(clockTime)*123.) - .5) * .009;
  }
`

export function createOptics(renderer) {
  // Draw opaque things program by program: each switch re-sends every light, and three's own
  // order is by material. Halves the switches in Blackwater's wide views.
  const program = m => /** @type {any} */ (renderer.properties.get(m)).currentProgram?.id ?? 0
  renderer.setOpaqueSort?.((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder ||
    program(a.material) - program(b.material) || a.material.id - b.material.id || a.z - b.z || a.id - b.id)
  const buffer = () => new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, depthBuffer: false, stencilBuffer: false
  })
  // One whole set of pictures for each size the street may be drawn at (render-scale.js), so that a
  // change in play only picks another one. Nothing in them is carried from one frame to the next.
  const set = () => ({
    share: 1,
    hdr: new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType)
    }),
    a: buffer(), b: buffer(), c: buffer(), d: buffer()
  })
  const rungs = [set()]
  let rung = 0, govern = createGovernor(1)
  const uniforms = {
    image: { value: null }, depthField: { value: null },
    soft: { value: null }, broad: { value: null },
    axis: { value: new THREE.Vector2() }, extractLight: { value: 0 },
    quality: { value: 1 }, pixel: { value: new THREE.Vector2() }, sharpen: { value: 0 },
    clipRange: { value: new THREE.Vector2() },
    clipToWorld: { value: new THREE.Matrix4() }, eyeToWorld: { value: new THREE.Matrix4() },
    clockTime: { value: 0 }, lightning: { value: 0 },
    balance: { value: new THREE.Vector3(.94, 1, 1.07) }, // small: the warm lamps are already corrected at source
    embers: { value: fires.map(f => new THREE.Vector3(f.x, f.y + 1.2, f.z)) }
  }
  const quad = (fragmentShader, toneMapped) => new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms, vertexShader: fullscreen, fragmentShader, toneMapped,
    depthWrite: false, depthTest: false, blending: THREE.NoBlending
  }))
  const blur = quad(glare, false), output = quad(develop, true)
  function use(next) {
    rung = next
    const { share, hdr, b, d } = rungs[rung]
    uniforms.depthField.value = hdr.depthTexture
    uniforms.soft.value = b.texture
    uniforms.broad.value = d.texture
    uniforms.sharpen.value = share < 1 ? 1 : 0
    uniforms.pixel.value.set(1 / hdr.width, 1 / hdr.height)
    // For test scripts: the share of the screen the street is drawn at.
    Object.assign(globalThis, { __rung: share })
  }
  // share: how much of the screen's width the street is drawn at on a machine that keeps up.
  function resize(quality, share = 1) {
    // At 1× pixel density two presets can have the same dimensions. Changing
    // only the MSAA count still requires fresh framebuffer attachments.
    const samples = quality === 'high' ? 4 : quality === 'medium' ? 2 : 0
    // High's sets are large (four samples a pixel, some 120 MB each): it keeps one step down, not three.
    const shares = [share, ...STEPS.slice(0, 3).filter(s => s < share - .05 && (samples < 4 || s === .72))]
    while (rungs.length < shares.length) rungs.push(set())
    for (const r of rungs.splice(shares.length)) for (const rt of [r.hdr, r.a, r.b, r.c, r.d]) rt.dispose()
    uniforms.quality.value = quality === 'low' ? 0 : 1
    const shrink = quality === 'low' ? 5 : 3
    for (const [i, r] of rungs.entries()) {
      r.share = shares[i]
      const width = Math.round(renderer.domElement.width * r.share), height = Math.round(renderer.domElement.height * r.share)
      const { hdr, a, b, c, d } = r
      if (hdr.samples !== samples && width === hdr.width && height === hdr.height) hdr.dispose()
      hdr.samples = samples
      hdr.setSize(width, height)
      for (const rt of [a,b]) rt.setSize(Math.ceil(width / shrink), Math.ceil(height / shrink))
      for (const rt of [c,d]) rt.setSize(Math.ceil(width / 10), Math.ceil(height / 10))
      // Now, so that a window resized in play does not allocate at the next step.
      for (const rt of [hdr,a,b,c,d]) renderer.initRenderTarget?.(rt)
    }
    govern = createGovernor(rungs.length)
    use(0)
  }
  // The time since the frame before, while a match is on.
  function pace(gap) {
    const next = govern(gap)
    if (next !== rung) use(next)
  }
  // Behind the loading screen: each size is drawn once, so none is new to the GPU in play.
  function warm(scene, camera) {
    for (let i = rungs.length - 1; i >= 0; i--) use(i), draw(scene, camera, 0, 0)
  }
  function glow(source, dest, x, y, threshold = 0) {
    uniforms.image.value = source.texture
    uniforms.extractLight.value = threshold
    uniforms.axis.value.set(x / dest.width, y / dest.height)
    renderer.setRenderTarget(dest)
    blur.render(renderer)
  }
  function draw(scene, camera, time, flash) {
    const { hdr, a, b, c, d } = rungs[rung]
    renderer.setRenderTarget(hdr)
    renderer.clear()
    renderer.render(scene, camera)
    glow(hdr, a, 1, 0, 1)
    glow(a, b, 0, 1)
    glow(b, c, 1.4, 0)
    glow(c, d, 0, 1.4)
    uniforms.image.value = hdr.texture
    uniforms.clockTime.value = time
    uniforms.lightning.value = flash
    uniforms.clipRange.value.set(camera.near, camera.far)
    uniforms.clipToWorld.value.copy(camera.projectionMatrixInverse)
    uniforms.eyeToWorld.value.copy(camera.matrixWorld)
    renderer.setRenderTarget(null)
    renderer.clear()
    output.render(renderer)
  }
  return { resize, warm, pace, draw }
}
