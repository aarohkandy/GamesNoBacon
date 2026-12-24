import {
  Color, DataTexture, HalfFloatType, LinearFilter, LinearMipmapLinearFilter,
  Matrix4, Mesh, PerspectiveCamera, Plane, PlaneGeometry, RepeatWrapping,
  ShaderMaterial, UnsignedByteType, Vector3, Vector4, WebGLRenderTarget,
} from 'three';
import { channel } from './route.js'

// A seamless Fourier tile. RG store the derivative of a field of crossing
// wavelets, B the elevation, A the short ripples that break a crest into foam.
// Integer frequencies and phase indices make every edge periodic.
function rippleTile() {
  const size = 256
  const mask = size - 1
  const sine = Float32Array.from({ length: size }, (_, i) => Math.sin(i * Math.PI * 2 / size))
  const field = new Float32Array(size * size * 4)
  let seed = 872341
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }

  for (let mode = 0; mode < 64; mode++) {
    const k = 3 * Math.pow(24, mode / 64)
    const theta = random() * Math.PI
    const u = Math.round(k * Math.cos(theta))
    const v = Math.round(k * Math.sin(theta) * .76)
    const phase = Math.floor(random() * size)
    const amplitude = 1 / Math.pow(k, 1.22)
    const dx = amplitude * u
    const dz = amplitude * v
    for (let y = 0, i = 0; y < size; y++) {
      let t = y * v + phase
      for (let x = 0; x < size; x++, i += 4, t += u) {
        const c = sine[(t + 64) & mask]
        field[i] += c * dx
        field[i + 1] += c * dz
        field[i + 2] += sine[t & mask] * amplitude
        if (mode > 34) field[i + 3] += sine[t & mask]
      }
    }
  }
  const scale = [0, 0, 0, 0]
  for (let i = 0; i < field.length; i++) scale[i & 3] += field[i] * field[i]
  const gain = scale.map(v => 49 * size / Math.sqrt(v))
  const pixels = new Uint8Array(field.length)
  for (let i = 0; i < pixels.length; i++) {
    pixels[i] = Math.max(0, Math.min(255, Math.round(127.5 + field[i] * gain[i & 3])))
  }

  const texture = new DataTexture(pixels, size, size)
  texture.name = 'Bellweather · capillary waves'
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

// The bow is ten metres in front of the helm. The near shell pushes up a
// short wave, followed by a train of progressively wider divergent crests.
const common = /* glsl */ `
  uniform float tideTime;
  uniform vec3 vessel;
  varying vec3 seaPoint;
  varying vec2 slopes;
  varying vec2 froth;
  #ifdef PLANAR
    uniform mat4 mirrorVP;
    varying vec4 mirrorPoint;
  #endif
`

const vertexShader = common + /* glsl */ `
  void swell(vec2 direction, float frequency, float amplitude, float speed,
             inout float h, inout vec2 gradient) {
    float phase = dot(position.xz, direction) * frequency + tideTime * speed;
    h += sin(phase) * amplitude;
    gradient += direction * (frequency * amplitude * cos(phase));
  }
  void main() {
    float h = 0.;
    vec2 gradient = vec2(0.);
    swell(vec2( .38, .925), .64, .134, 2.32, h, gradient);
    swell(vec2(-.84, .543), 1.08, .075, 3.08, h, gradient);
    swell(vec2( .91,-.415), 1.67, .037, 3.7, h, gradient);
    swell(vec2(-.18, .984), 2.19, .020, 4.15, h, gradient);
    vec2 p = position.xz - vessel.xy;
    float aft = p.y + 10.;
    float running = smoothstep(-1.2, 1.3, aft) * (1. - smoothstep(8., 39., aft)) * vessel.z;
    float wake = abs(p.x) - 1.32 - .48 * aft;
    float side = sign(p.x);
    float phase = wake * 3.65 + .6 * sin(aft * .8 + tideTime * 2.);
    float ridge = exp(-wake * wake * .62);
    float trail = sin(phase) * exp(-abs(wake) * .45);
    h += running * (.21 * ridge + .08 * trail);
    gradient += running * vec2(side, -.48) *
       (.25 * cos(phase) * exp(-abs(wake) * .45) - .26 * wake * ridge);
    slopes = gradient;
    froth = vec2(running * (ridge + .32 * abs(trail)), h);
    seaPoint = position + vec3(0., h, 0.);
    #ifdef PLANAR
      mirrorPoint = mirrorVP * vec4(position, 1.);
    #endif
    gl_Position = projectionMatrix * viewMatrix * vec4(seaPoint, 1.);
  }
`

const fragmentShader = common + /* glsl */ `
  uniform sampler2D rippleMap;
  uniform vec3 hazeColor;
  uniform float hazeDensity;
  uniform vec3 gatePost[6];
  #ifdef PLANAR
    uniform sampler2D mirrorMap;
  #endif

  // Approximate the reflection of a small luminous glass globe using the
  // distribution of subpixel facet slopes. Long glints emerge at low angles.
  float glint(vec3 lightPos, vec3 view, vec2 slope) {
    vec3 l = lightPos - seaPoint;
    float d2 = dot(l, l);
    vec3 halfSum = view + l * inversesqrt(d2);
    vec2 delta = halfSum.xz / max(.04, halfSum.y) + slope;
    float spread = dot(delta, delta);
    float core = .0044 / (.0044 + spread);
    float halo = .046 / (.046 + spread);
    return (core * core * 2.7 + halo * halo * .23) * (115. / (115. + d2));
  }

  // The drowned street: houses stand under the water either side of the channel,
  // and some still have a lamp on. The view ray is bent into the water and met
  // with a plane just below, so the windows lie under the surface and waver.
  float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  vec3 drowned(vec3 view, vec2 slope) {
    vec3 ray = refract(-view, normalize(vec3(-slope.x * .32, 1., -slope.y * .32)), .75);
    float run = (seaPoint.y + 1.15) / max(.2, -ray.y);
    vec2 q = seaPoint.xz + ray.xz * run;
    float side = step(0., q.x), across = abs(q.x);
    if (across < 2.6 || across > 19. || q.y < -212. || q.y > 14.) return vec3(0.);
    float k = floor((q.y + side * 4.3) / 9.);
    vec2 id = vec2(k, side * 17. + 3.);
    float near = 3.0 + hash21(id) * 3.;
    float wide = 4.2 + hash21(id + 1.3) * 3.;
    // local: x across the street from the house front, y along it
    vec2 h = vec2(across - near - wide * .5, mod(q.y + side * 4.3, 9.) - 4.2);
    vec2 half_ = vec2(wide * .5, 3.4);
    vec2 outside = abs(h) - half_;
    float roof = max(outside.x, outside.y);
    vec3 eave = vec3(.02, .075, .078) * (1. - smoothstep(0., .22, abs(roof)));
    // a gable on the far side of each front, so it is a house and not a floor tile
    float peak = h.x - half_.x, gable = max(-peak, abs(h.y) - half_.y * (1. - peak / 2.6));
    eave += vec3(.02, .075, .078) * (1. - smoothstep(0., .24, abs(gable))) * step(0., peak);
    if (roof > 0.) return (eave + vec3(.003, .016, .019) * step(gable, 0.)) * exp(-run * .12);
    eave += vec3(.006, .022, .025);
    vec2 cell = floor((h + half_) / vec2(1.7, 2.25));
    vec2 w = mod(h + half_, vec2(1.7, 2.25)) - vec2(.85, 1.125);
    float lit = step(.56, hash21(id * 7.1 + cell)) * step(.2, hash21(id + 9.7));
    float soft = .05 + length(fwidth(q)) * .6;
    vec2 d = abs(w) - vec2(.36, .66);
    float pane = 1. - smoothstep(-soft, soft, max(d.x, d.y));
    float bars = smoothstep(.02, .06 + soft * .5, abs(w.x)) * smoothstep(.02, .06 + soft * .5, abs(w.y - .08));
    float halo = exp(-3.2 * length(max(d, 0.)));
    float flicker = .85 + .15 * sin(tideTime * (1.1 + hash21(cell + id)) + k);
    float warm = .55 + .75 * hash21(cell * 3.3 + id);
    vec3 glow = vec3(1., .43, .075) * lit * warm * flicker * (pane * mix(.25, 1., bars) * 1.35 + halo * .13);
    return (glow + eave) * exp(-run * .14);
  }

  // Estimate which lamp could reflect here on flat water. Bound the local
  // search to three posts so shading cost doesn't grow with the city.
  float lamps(vec3 view, vec2 slope) {
    vec2 ray = (seaPoint.xz - cameraPosition.xz) / max(cameraPosition.y, .5);
    float mirrorZ = seaPoint.z + 6.1 * ray.y;
    float row = clamp(floor((6. - mirrorZ) / 22. + .5), 1., 9.);
    float pier = ray.x < 0. ? -17.8 : 17.8;
    float gold = 0.;
    for (int i = -1; i <= 1; ++i) {
      gold += glint(vec3(pier, 6.1, 6. - 22. * (row + float(i))), view, slope);
    }
    if (seaPoint.z > -105. && seaPoint.z < -22.) {
      gold += 1.25 * glint(vec3(sign(pier) * 13., 10., -100.), view, slope);
    }
    if (seaPoint.z < -114.) {
      float shop = clamp(floor((seaPoint.x + ray.x * 5.3) / 8. + .5), -2., 2.);
      gold += 1.25 * glint(vec3(shop * 8., 5.3, -221.8), view, slope);
    }
    return gold;
  }

  void main() {
    vec3 eye = cameraPosition - seaPoint;
    float range = length(eye);
    vec3 V = eye / range;
    vec2 uv = seaPoint.xz;
    mat2 turn = mat2(.76, -.65, .65, .76);
    vec4 a = texture2D(rippleMap, uv * vec2(.074, .107) + tideTime * vec2(.012, .043));
    vec4 b = texture2D(rippleMap, turn * uv * .172 + tideTime * vec2(-.053, .024));
    vec2 detail = (a.rg - .5) * .36 + (b.rg - .5) * turn * .29;
    #ifdef PLANAR
      vec4 c = texture2D(rippleMap, uv.yx * vec2(.32, .48) + tideTime * vec2(-.019, .078));
      detail += (c.gr - .5) * .17;
    #endif
    vec2 slope = slopes + detail;
    vec3 N = normalize(vec3(-slope.x, 1., -slope.y));
    float grazing = 1. - clamp(dot(N, V), 0., 1.);
    float fresnel = .038 + .88 * grazing * grazing * grazing * grazing * grazing;
    vec3 R = reflect(-V, N);
    vec3 sky = mix(vec3(.011, .03, .036), vec3(.028, .066, .078), smoothstep(-.08, .61, R.y));
    vec3 reflected = sky * .74;

    #ifdef PLANAR
      vec2 flatUV = .5 + .5 * mirrorPoint.xy / max(.001, mirrorPoint.w);
      vec2 jitter = vec2(dot(slope, vec2(.14, .034)), dot(slope, vec2(-.047, .28)));
      vec2 sampleUV = flatUV + jitter * (.42 + 10. / (range + 8.));
      vec2 edge = min(sampleUV, 1. - sampleUV);
      float mask = smoothstep(.0, .06, min(edge.x, edge.y));
      vec3 lit = texture2D(mirrorMap, clamp(sampleUV, .001, .999)).rgb;
      reflected = mix(reflected, lit * .62 + sky * .095, mask);
    #endif

    vec3 deep = vec3(.0028, .012, .0165);
    vec3 color = mix(deep, reflected, fresnel);
    color += drowned(V, slope) * (1. - fresnel);
    // the channel's own lamp posts, low over the water
    float posts = 0.;
    for (int i = 0; i < 6; i++) posts += glint(gatePost[i], V, slope);
    color += vec3(1., .42, .09) * posts * .9;
    float gloss = lamps(V, slope);
    color += vec3(1., .354, .077) * gloss;
    // A soft, cool path through the cloud deck grazes exposed windward faces.
    vec3 moon = normalize(vec3(-.45, .54, -1.));
    float silver = max(0., dot(normalize(moon + V), N));
    color += vec3(.066, .122, .16) * pow(silver, 110.);

    float wall = smoothstep(17.9, 20.2, abs(uv.x));
    float crest = smoothstep(.188, .32, froth.y + .083 * (a.b - .5));
    vec2 flow = vec2(abs(uv.x - vessel.x), uv.y);
    vec4 churn = texture2D(rippleMap, flow * vec2(.075, .044) - tideTime * vec2(.024, .034));
    float lace = .29 * a.a + .28 * b.a + .18 * b.b + .25 * churn.b;
    float wash = max(.49 * crest, .54 * wall) + .87 * froth.x;
    float bubbles = smoothstep(.735, 1.125, lace + wash * .35) * min(1., wash * 1.8);
    vec3 spray = vec3(.148, .239, .268) * (.4 + lace) + gloss * vec3(.44, .186, .063);
    color = mix(color, spray, bubbles * .93);
    float falloff = range * hazeDensity;
    color = mix(color, hazeColor, 1. - exp(-falloff * falloff));
    gl_FragColor = vec4(color, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

// Only the channel needs fine geometry. Fan the outer strips toward the
// horizon, keeping the mesh fixed in world space so it cannot swim or pop.
function seaFloor(high) {
  const plane = new PlaneGeometry(2, 430, high ? 192 : 100, high ? 600 : 340)
  plane.rotateX(-Math.PI / 2)
  const points = plane.attributes.position
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i)
    points.setXYZ(i, 33 * x + 59 * x ** 7, 0, points.getZ(i) - 120)
  }
  plane.computeBoundingSphere()
  return plane
}

function reflection(scene, renderer, camera, water, uniforms) {
  const lens = new PerspectiveCamera()
  lens.name = 'Tide mirror'
  const direction = new Vector3()
  const sea = new Plane(new Vector3(0, 1, 0), .07)
  const near = new Plane()
  const clip = new Vector4()
  const corner = new Vector4()
  const hdr = renderer.extensions.has('EXT_color_buffer_float')
  const buffer = new WebGLRenderTarget(768, 432, {
    type: hdr ? HalfFloatType : UnsignedByteType,
    depthBuffer: true, stencilBuffer: false,
  })
  buffer.texture.name = 'Bellweather · planar reflection'
  uniforms.mirrorMap.value = buffer.texture
  let last = -Infinity
  let rendering = false

  function draw(seconds) {
    // Reproject the previous camera until a fresh reflection is available.
    // The high-frequency distortion and wake still animate every frame.
    if (rendering || (seconds >= last && seconds - last < 1 / 30)) return
    camera.updateWorldMatrix(true, false)
    lens.position.setFromMatrixPosition(camera.matrixWorld)
    lens.position.y *= -1
    lens.up.setFromMatrixColumn(camera.matrixWorld, 1).normalize()
    lens.up.y *= -1
    direction.setFromMatrixColumn(camera.matrixWorld, 2).negate()
    direction.y *= -1
    lens.lookAt(direction.add(lens.position))
    lens.layers.mask = camera.layers.mask
    lens.near = camera.near
    lens.far = camera.far
    lens.updateMatrixWorld()
    lens.projectionMatrix.copy(camera.projectionMatrix)
    uniforms.mirrorVP.value.multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse)

    // Set the virtual camera's near plane to sea level. This clips submerged
    // pylons and the underside of the boat without material clipping variants.
    near.copy(sea).applyMatrix4(lens.matrixWorldInverse)
    clip.set(near.normal.x, near.normal.y, near.normal.z, near.constant)
    corner.set(Math.sign(clip.x), Math.sign(clip.y), 1, 1).applyMatrix4(camera.projectionMatrixInverse)
    const scale = clip.dot(corner)
    if (Math.abs(scale) < 1e-6) return
    clip.multiplyScalar(2 / scale)
    const p = lens.projectionMatrix.elements
    p[2] = clip.x - p[3]
    p[6] = clip.y - p[7]
    p[10] = clip.z - p[11]
    p[14] = clip.w - p[15]
    lens.projectionMatrixInverse.copy(lens.projectionMatrix).invert()

    const oldBuffer = renderer.getRenderTarget()
    const face = renderer.getActiveCubeFace()
    const level = renderer.getActiveMipmapLevel()
    const xr = renderer.xr.enabled
    const shadows = renderer.shadowMap.autoUpdate
    const visible = water.visible
    rendering = true
    try {
      water.visible = false
      renderer.xr.enabled = false
      renderer.shadowMap.autoUpdate = false
      renderer.setRenderTarget(buffer)
      renderer.state.buffers.depth.setMask(true)
      if (!renderer.autoClear) renderer.clear()
      renderer.render(scene, lens)
      last = seconds
    } finally {
      water.visible = visible
      renderer.shadowMap.autoUpdate = shadows
      renderer.xr.enabled = xr
      renderer.setRenderTarget(oldBuffer, face, level)
      rendering = false
    }
  }

  return { draw, dispose: () => buffer.dispose() }
}

export function createWater(scene, { quality, renderer, camera, motion = true }) {
  const high = quality === 'high'
  const ripples = rippleTile()
  const uniforms = {
    tideTime: { value: 0 },
    vessel: { value: new Vector3() },
    rippleMap: { value: ripples },
    mirrorMap: { value: null },
    mirrorVP: { value: new Matrix4() },
    hazeColor: { value: scene.fog?.color ?? new Color(0x314d56) },
    hazeDensity: { value: scene.fog?.density ?? .0098 },
    gatePost: { value: channel.flatMap(g => [-1, 1].map(side => new Vector3(g.x + side * g.width / 2, 1.85, g.z))) },
  }
  const material = new ShaderMaterial({
    name: 'Breakwater',
    uniforms,
    defines: high ? { PLANAR: 1 } : {},
    vertexShader,
    fragmentShader,
  })
  const water = new Mesh(seaFloor(high), material)
  water.name = 'South channel · water'
  scene.add(water)
  const mirror = high ? reflection(scene, renderer, camera, water, uniforms) : null

  return {
    update(seconds, boatZ, boatX, speed) {
      // Freeze decorative waves independently of the moving camera's mirror.
      uniforms.tideTime.value = motion ? seconds : 0
      uniforms.vessel.value.set(boatX, boatZ, Math.min(1.2, Math.abs(speed) / 5))
      mirror?.draw(seconds)
    },
    dispose() {
      water.removeFromParent()
      mirror?.dispose()
      ripples.dispose()
      water.geometry.dispose()
      water.material.dispose()
    },
  }
}
