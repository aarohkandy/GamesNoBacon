// What a throw of light does to the world (flash.js owns one and drives it):
//   (the front itself is flash.js's spot; here is the rain it passes through: SHELL and shellUniforms)
//   throwTo(ends)                         the thrown light itself: from the palm, along a curve, to what it was thrown at
//   struck(x, z, from, big)               hot rim on the person, embers off the coat, tape blazing
//   glint(x, y, z)                        the flat of a raised tool catching a lamp, the warning before a blow
//   ring(origin)                          the big one: every window edge lights as it passes
//   caught(at)                            a thrown lamp's flame sliding into the fist
//   blocked(at, dir)                      a lamp broken on the raised palm: embers thrown off sideways, falling
//   update(dt, camera, palm, hang, still) the hand in camera space; hang 0..1 = how still the rain stands.
//                                         still: held by the raised hand (ember.still): stopped drops hang lit round it
// Everything exists from the start (lights at zero, meshes drawn once), so nothing compiles mid-play.
import * as THREE from 'three'
import { ember } from './flash.js'

const EMBERS = 210, FLAME = 6, RAIN = 900, HELD = 16000

/** Metres a second a thrown light runs: slow enough that the eye follows it out of the hand. */
export const THROW_SPEED = 18
/** Seconds a throw takes to reach somebody `far` metres off (crew.js answers when it lands). */
export const flightTime = far => Math.min(.75, Math.max(.3, far / THROW_SPEED))

// How strongly the thrown light holds something `d` metres from the hand when its front has run `front` metres.
// Ahead of the front, the flash itself: the whole cone at once for a tenth of a second. The front brings the rest,
// near things first, and behind it the light stays a moment and dies over half a second. Spark (short reach) dies faster.
export const SHELL = `
float burstShell( const in float d, const in float front, const in float reach ) {
	float age = front / ${THROW_SPEED.toFixed(1)};
	float passed = ( front - d ) / ${THROW_SPEED.toFixed(1)};
	float tau = reach < 14.0 ? 0.09 : 0.14;
	// the whole throw burns down too, so what the front reaches late gets less (a lance keeps it to the end)
	float left = exp( - max( age - 0.15, 0.0 ) / ( reach > 44.0 ? 1.4 : 0.8 ) );
	float band = passed < 0.0
		? max( 0.1 * exp( - max( age - 0.05, 0.0 ) / 0.1 ), left * exp( - passed * passed / 0.0016 ) )
		: left * exp( - max( passed - 0.08, 0.0 ) / tau );
	// held back close to the hand, or the stones at your feet go white before the street is lit at all
	float near = smoothstep( 0.3, 2.0, d ) * mix( 0.4, 1.0, smoothstep( 1.5, 10.0, d ) );
	return band * near * ( 1.0 - smoothstep( reach * 0.75, reach, d ) ) / ( 1.0 + 4.0 * d * d / ( reach * reach ) );
}
`
export const shellUniforms = {
  shellAt: { value: new THREE.Vector3() }, shellDir: { value: new THREE.Vector3(0, 0, -1) },
  shell: { value: new THREE.Vector4(0, 1, 0, 0) }, // front, reach, cos of half-angle, strength
  handAt: { value: new THREE.Vector3() }, handK: { value: 0 }
}
const LIT = SHELL + `
uniform vec3 shellAt, shellDir, handAt; uniform vec4 shell; uniform float handK;
float flashed( const in vec3 p ) {
	vec3 v = p - shellAt; float d = length( v ), h = distance( p, handAt );
	float cone = smoothstep( shell.z - 0.06, shell.z + 0.04, dot( v / max( d, 0.01 ), shellDir ) );
	float lit = shell.w * burstShell( d, shell.x, shell.y ) * cone * 1.3 + handK * handK / ( 1.0 + h * h * 9.0 ) * ( 1.0 - smoothstep( 0.8, 1.6, h ) );
	// not on what is close to the eye: a lit drop there is a thick white bar across the picture
	return lit * smoothstep( 1.2, 3.0, distance( p, cameraPosition ) );
}
`

// Additive drops and sparks share one tiny program: instanced quads stretched along their travel.
function sparks(count, colour) {
  const geometry = new THREE.InstancedBufferGeometry()
  const quad = new THREE.PlaneGeometry(1, 1)
  geometry.setIndex(quad.index)
  geometry.setAttribute('position', quad.getAttribute('position'))
  const at = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4) // xyz, brightness
  const tail = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4) // streak vector, width
  at.setUsage(THREE.DynamicDrawUsage)
  tail.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('at', at)
  geometry.setAttribute('tail', tail)
  geometry.instanceCount = count
  const material = new THREE.ShaderMaterial({
    uniforms: { tone: { value: new THREE.Color(colour) } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 at, tail; varying float shine; varying vec2 q;
      void main() {
        q = position.xy * 2.;
        vec4 a = viewMatrix * vec4(at.xyz, 1.), b = viewMatrix * vec4(at.xyz + tail.xyz, 1.);
        vec2 along = b.xy - a.xy; float l = length(along);
        vec2 u = l > 1e-5 ? along / l : vec2(0., 1.);
        vec4 p = mix(a, b, position.y + .5);
        p.xy += vec2(-u.y, u.x) * position.x * tail.w + u * position.y * tail.w;
        shine = at.w * smoothstep(.15, .6, -p.z);
        gl_Position = at.w > .001 ? projectionMatrix * p : vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: `uniform vec3 tone; varying float shine; varying vec2 q;
      void main() { gl_FragColor = vec4(tone * shine * max(0., 1. - q.x * q.x) * max(0., 1. - q.y * q.y), 1.); }`
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.userData.skipDeckReflection = true
  return { mesh, at, tail }
}

// Heavy rain close by that nothing shows until a flash or the fist finds it: a box of streaks round the eye.
function nearRain(fallen, stilled, surge) {
  const geometry = new THREE.InstancedBufferGeometry()
  const quad = new THREE.PlaneGeometry(1, 1)
  geometry.setIndex(quad.index)
  geometry.setAttribute('position', quad.getAttribute('position'))
  let seed = 977
  const rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  geometry.setAttribute('drop', new THREE.InstancedBufferAttribute(Float32Array.from({ length: RAIN * 4 }, rand), 4))
  geometry.instanceCount = RAIN
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: { ...shellUniforms, fallen, stilled, surge }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: LIT + `attribute vec4 drop; uniform float fallen, stilled, surge; varying float shine; varying vec2 q;
      void main() {
        vec3 box = vec3(16., 6., 16.);
        vec3 p = drop.xyz * box + vec3(1.95, -9. - drop.w * 4., -.83) * fallen;
        p = mod(p - cameraPosition + box * .5, box) - box * .5 + cameraPosition;
        float dist = distance(p, cameraPosition);
        shine = p.y < 0. ? 0. : (flashed(p) * (.2 + 1.3 * drop.w * drop.w * drop.w) * (1. - .75 * stilled)
          + .2 * surge * drop.w * (1. - smoothstep(4., 8., dist))) * smoothstep(.3, .9, dist);
        vec3 along = vec3(1.95, -12., -.83) * (.009 + .006 * drop.w) * (1. + 1.6 * min(shine, 1.) * smoothstep(2., 5., dist)) * (1. - .65 * stilled) * (1. + 2.5 * surge);
        vec3 across = normalize(cross(along, cameraPosition - p)) * clamp(.0006 * dist, .0005, .006);
        q = position.xy * 2.;
        gl_Position = shine > .01 ? projectionMatrix * viewMatrix * vec4(p + across * q.x + along * position.y, 1.) : vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: `varying float shine; varying vec2 q;
      void main() { gl_FragColor = vec4(vec3(1., .82, .6) * min(shine, 1.4) * max(0., 1. - q.x * q.x) * (1. - q.y * q.y), 1.); }`
  }))
  mesh.name = 'Flashed rain'
  mesh.frustumCulled = false
  mesh.userData.skipDeckReflection = true
  return mesh
}

// The rain that stopped, caught as by a camera flash: thousands of short streaks of water, all leaning the way
// they fell, most of them tiny. A drop is only as bright as the light that reaches it: the raised hand lights a
// ball of them round itself, the lit lamps theirs, and out in the dark there is hardly anything. Each is a clear
// body with a small hot point low down on the side the light comes through. Let go, they draw out and fall.
function heldRain() {
  const geometry = new THREE.InstancedBufferGeometry()
  const quad = new THREE.PlaneGeometry(1, 1)
  geometry.setIndex(quad.index)
  geometry.setAttribute('position', quad.getAttribute('position'))
  let seed = 4111
  const rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  geometry.setAttribute('drop', new THREE.InstancedBufferAttribute(Float32Array.from({ length: HELD * 4 }, rand), 4))
  geometry.instanceCount = HELD
  const uniforms = {
    handAt: shellUniforms.handAt, handK: shellUniforms.handK,
    centre: { value: new THREE.Vector3() }, headAt: { value: new THREE.Vector3() }, headK: { value: 0 },
    stilled: { value: 0 }, since: { value: 0 }, clock: { value: 0 }, swing: { value: new THREE.Vector3() },
    lampAt: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, lampTone: { value: [0, 1, 2].map(() => new THREE.Color()) }
  }
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 drop;
      uniform vec3 handAt, centre, headAt, swing, lampTone[3]; uniform vec4 lampAt[3];
      uniform float handK, headK, stilled, since, clock;
      varying vec3 body, hot; varying vec2 q; varying float side, soft;
      void main() {
        float kind = fract(drop.x * 91.7 + drop.z * 47.3), w = drop.w;
        // over half keep about the hand, one in seven hang under the lit lamps, the rest fill the street ahead
        vec3 box = vec3(9., 4.4, 9.), mid = centre;
        // (a little past the palm: centred on it, the ball takes in your own eye and fills the whole picture)
        vec3 heart = handAt + normalize(handAt - cameraPosition) * .35;
        if (kind < .55) { box = vec3(1.6, 1.6, 1.6); mid = heart; }
        else if (kind < .7) {
          int i = int((kind - .55) / .05);
          box = vec3(3.6, 3.8, 3.6); mid = lampAt[i].xyz - vec3(0., 1.1, 0.);
        }
        vec3 p = mod(drop.xyz * box - mid + box * .5, box) - box * .5 + mid;
        // they tremble where they hang, and the whole field sways a little with the view, so near slides over far
        p += swing + .0022 * vec3(sin(clock * 21. + w * 390.), sin(clock * 27. + drop.x * 500.), sin(clock * 17. + drop.y * 450.));
        // all of it falls at once, each a little after its own moment
        float t = max(0., since - fract(w * 31.3) * .09);
        p += vec3(.16, -1., -.07) * (5. * t + 9. * t * t);
        float eye = distance(p, cameraPosition);
        vec3 see = (p - cameraPosition) / max(eye, .01);

        float d = distance(p, heart);
        // a ball of lit water round the hand: hot inside, gone a metre out
        float byHand = (3.6 + 2. * handK) / (1. + 34. * d * d) * (1. - smoothstep(.55, .8, d));
        vec3 gold = mix(vec3(1., .54, .17), vec3(1., .28, .03), smoothstep(.12, .55, d)) * byHand;
        vec3 light = gold, from = (handAt - p) * byHand;
        for (int i = 0; i < 3; i++) {
          vec3 to = lampAt[i].xyz - p; float far = length(to);
          // water between the eye and a lamp throws its light on toward you
          float through = pow(max(dot(see, to / max(far, .01)), 0.), 6.);
          float k = lampAt[i].w * (1. + 1.8 * through) / (1. + .45 * far * far) * (1. - smoothstep(1.4, 2.8, far));
          light += lampTone[i] * k;
          from += to * k;
        }
        float h = distance(p, headAt), byHead = headK * 3.5 / (1. + 3. * h * h) * (1. - smoothstep(1.4, 2.4, h));
        light += vec3(1., .66, .34) * byHead;
        from += (headAt - p) * byHead;
        // the sky, barely: fine cold threads in the depth
        light += vec3(.045, .065, .11) * (1. - smoothstep(3.5, 6.5, eye));

        float big = pow(fract(w * 7.31), 5.);
        float each = fract(w * 3.7), size = .12 + .7 * each * each + 1.1 * big;
        light *= size * stilled * exp(-since * 2.2) * smoothstep(.45, 1., eye) * step(.02, p.y);
        float shine = max(light.r, light.b);
        // close to the eye it is out of focus: wider, softer, no brighter
        soft = 1. - smoothstep(.55, 1.5, eye);
        float thin = .0011 + .0027 * big, r = max(thin, eye * .00095) * (1. + .5 * soft);
        float tall = max(r * 2.4, .004 + .011 * fract(w * 13.7) + .009 * big) + 26. * min(t, .4) * .009;
        light *= 1. - .45 * soft;
        vec3 up = normalize(vec3(-.16, 1., .07));
        vec3 across = normalize(cross(up, -see));
        q = position.xy * 2.;
        side = dot(from, across) >= 0. ? 1. : -1.;
        float roll = shine > 1. ? (1. + .25 * (1. - exp(1. - shine))) / shine : 1.; // never a white blot by the palm
        body = light * roll;
        hot = mix(body, vec3(max(body.r, body.g)), .35);
        vec3 at = p + across * q.x * r + up * q.y * tall;
        gl_Position = shine > .014 ? projectionMatrix * viewMatrix * vec4(at, 1.) : vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: `varying vec3 body, hot; varying vec2 q; varying float side, soft;
      void main() {
        float x = q.x, y = q.y;
        float across = max(0., 1. - x * x), ends = 1. - smoothstep(.45, 1., abs(y));
        // clear water: a faint thread, fuller low down where the drop is, one small hot point in it
        float clear = across * ends * mix(.48, .08, smoothstep(-.6, .7, y));
        float a = x - .25 * side, b = y + .5;
        float glint = exp(-a * a * 3.5 - b * b * 30.) * (1. - .7 * soft);
        float back = exp(-(x + .3 * side) * (x + .3 * side) * 8. - (y - .34) * (y - .34) * 90.);
        gl_FragColor = vec4(body * clear + hot * across * (1.8 * glint + .4 * back), 1.);
      }`
  }))
  mesh.name = 'Held rain'
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.userData.skipDeckReflection = true
  return { mesh, uniforms }
}

// The thrown light: a ragged tongue of flame with a short tail that shows the way it came. Built once, three of
// them, drawn only while one is in the air.
const SPAN = 20, TRAIL = .18
function tongue() {
  const geometry = new THREE.BufferGeometry()
  const points = new THREE.BufferAttribute(new Float32Array((SPAN * 2 + 4) * 3), 3)
  points.setUsage(THREE.DynamicDrawUsage)
  // x across, y along (tail 0 .. head 1) or the head's own square, z 1 on the head
  const form = new Float32Array((SPAN * 2 + 4) * 3), index = []
  for (let i = 0; i < SPAN; i++) {
    form.set([-1, i / (SPAN - 1), 0, 1, i / (SPAN - 1), 0], i * 6)
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2)
  }
  const n = SPAN * 2
  form.set([-1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1], n * 3)
  index.push(n, n + 1, n + 2, n, n + 2, n + 3)
  geometry.setIndex(index)
  geometry.setAttribute('position', points)
  geometry.setAttribute('form', new THREE.BufferAttribute(form, 3))
  const material = new THREE.ShaderMaterial({
    uniforms: { gain: { value: 0 }, clock: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 form; varying vec3 q;
      void main() { q = form; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform float gain, clock; varying vec3 q;
      void main() {
        vec3 c;
        if (q.z > .5) {
          float r = length(q.xy), a = atan(q.y, q.x);
          float d = r * (1. + .22 * sin(a * 3. + clock * 37.) + .14 * sin(a * 5. - clock * 23.));
          c = (vec3(1., .7, .32) * 5. * exp(-d * d * 11.) + vec3(1., .34, .05) * 1.1 * exp(-d * d * 3.6)) * max(0., 1. - r * r);
        } else {
          float k = q.y, flick = .78 + .22 * sin(k * 38. - clock * 55.) * sin(k * 17. - clock * 31.);
          c = mix(vec3(1., .25, .03), vec3(1., .66, .3), k * k) * 4.2 * k * sqrt(k) * exp(-q.x * q.x * 3.2) * max(0., 1. - q.x * q.x) * flick;
        }
        gl_FragColor = vec4(c * gain, 1.);
      }`
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'Thrown light'
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.userData.skipDeckReflection = true
  return { mesh, points, from: new THREE.Vector3(), over: new THREE.Vector3(), to: new THREE.Vector3(), head: new THREE.Vector3(), t: 9, seconds: .4, trail: TRAIL, live: false, shed: 0 }
}

// Upright window panes of the Rain District's merged glass (36 vertices a box).
function paneFrames(glass) {
  const p = glass.geometry.attributes.position, box = new THREE.Box3(), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Vector3()
  const bars = []
  for (let i = 0; i + 36 <= p.count; i += 36) {
    box.makeEmpty()
    for (let k = i; k < i + 36; k++) box.expandByPoint(v.fromBufferAttribute(p, k))
    box.getSize(s)
    box.getCenter(c)
    const thin = s.x < s.z ? 'x' : 'z', wide = thin === 'x' ? s.z : s.x
    if (s[thin] > .05 || s.y < .5 || wide < .45 || wide > 1.7) continue
    for (const out of [-.05, .05]) {
      const x = c.x + (thin === 'x' ? out : 0), z = c.z + (thin === 'z' ? out : 0)
      const ax = thin === 'z' ? wide / 2 : 0, az = thin === 'x' ? wide / 2 : 0
      // head, sill and the two jambs: centre, then the vector along the bar
      bars.push([x - ax, c.y + s.y / 2, z - az, ax * 2, 0, az * 2], [x - ax, c.y - s.y / 2, z - az, ax * 2, 0, az * 2],
        [x - ax, c.y - s.y / 2, z - az, 0, s.y, 0], [x + ax, c.y - s.y / 2, z + az, 0, s.y, 0])
    }
  }
  return bars
}

export function createImpact(scene) {
  const embers = sparks(EMBERS, 0xff8a34), flame = sparks(FLAME, 0xffa044), glints = sparks(3, 0xfff0d8)
  const fallen = { value: 0 }, stilled = { value: 0 }, surge = { value: 0 }, rain = nearRain(fallen, stilled, surge)
  const held = heldRain()
  scene.add(held.mesh)
  const ahead = new THREE.Vector3()
  let letGo = 9 // seconds since the held rain was let go
  // The held rain is lit by the three lamps that count most of those you face when it stops. Read only.
  let bulbs = null, near = [], clock = 0
  const lag = new THREE.Vector3(), bulbAt = new THREE.Vector3()
  function pickLamps(camera) {
    if (!bulbs) scene.traverse(o => { if (o.isPointLight && o !== rim && o !== tick) (bulbs ||= []).push(o) })
    near = (bulbs || []).map(o => {
      const d = o.getWorldPosition(bulbAt).distanceTo(camera.position)
      // not the hand's own, and not one behind you: its lit water would hang across your face
      const facing = bulbAt.sub(camera.position).dot(ahead) / (d || 1)
      return { o, score: d < 3.5 || d > 18 || facing < .35 ? 0 : o.intensity / (1 + d * d / 40) }
    }).filter(l => l.score > .3).sort((a, b) => b.score - a.score).slice(0, 3).map(l => l.o)
  }
  const thrown = [tongue(), tongue(), tongue()]
  scene.add(rain, embers.mesh, flame.mesh, glints.mesh, ...thrown.map(f => f.mesh))
  const eyeAt = new THREE.Vector3(), tangent = new THREE.Vector3(), view = new THREE.Vector3(), across = new THREE.Vector3(), along = new THREE.Vector3(), p = new THREE.Vector3()
  // The rim: one lamp that stands behind whoever the light has just reached.
  const rim = new THREE.PointLight(0xffd2a0, 0, 4.5, 1.4)
  const tick = new THREE.PointLight(0xffe4c0, 0, 2.5, 2)
  scene.add(rim, tick)
  const drops = Array.from({ length: EMBERS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), t: 1, life: 1 }))
  const taken = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3(), hand = new THREE.Vector3()
  let bloomAge = 9, rimAge = 9, rimBig = 1, emberNext = 0, glintAge = 9, glintAt = 0, flameAge = 9

  // The city's own rain (citysky.js), taught to catch the flash: the drops already in the air, not new ones.
  let city = null
  function wetAir() {
    const mesh = /** @type {any} */ (scene.getObjectByName('Rain District / windblown rain'))
    if (!mesh || city?.mesh === mesh) return
    const material = mesh.material, clock = material.uniforms.time
    city = { mesh, clock, own: { value: clock.value }, lag: 0 }
    Object.assign(material.uniforms, shellUniforms, { time: city.own, stilled, surge })
    material.vertexShader = LIT + 'uniform float stilled, surge; varying float flare;\n' + material.vertexShader
      .replace('vec3 velocity=', `flare=min(1.,flashed(p))*smoothstep(roof,roof+.33,y)*smoothstep(.3,1.,dist);
        intensity=max(intensity,flare*(.25+1.3*rainSeed.w*rainSeed.w))*(1.+1.6*surge);
        vec3 velocity=`)
      .replace('p+=side*width*position.x', 'p+=side*width*(1.+flare*.6)*position.x')
      .replace('(.022+.012*rainSeed.x)*position.y', '(.022+.012*rainSeed.x)*(1.+1.2*flare*smoothstep(2.,6.,dist))*(1.-.6*stilled)*(1.+1.8*surge)*position.y')
    material.fragmentShader = 'varying float flare;\n' + material.fragmentShader
      .replace('warmth),max(', 'warmth)+vec3(.95,.7,.42)*flare,max(')
    material.needsUpdate = true
  }

  // ---- window edges ----
  let windows = null
  const ringFrom = { value: new THREE.Vector3() }, ringR = { value: -1 }, ringK = { value: 0 }
  function edges() {
    let glass = null
    scene.traverse(node => { if (node.name === 'Rain District / glass') glass = node })
    if (!glass) return null
    const bars = paneFrames(glass)
    const part = sparks(bars.length, 0xffd7a6)
    bars.forEach(([x, y, z, dx, dy, dz], i) => {
      part.at.setXYZW(i, x, y, z, 1)
      part.tail.setXYZW(i, dx, dy, dz, .035)
    })
    Object.assign(part.mesh.material.uniforms, { from: ringFrom, radius: ringR, gain: ringK })
    part.mesh.material.vertexShader = 'uniform vec3 from; uniform float radius, gain;\n' + part.mesh.material.vertexShader
      .replace('shine = at.w * smoothstep(.15, .6, -p.z);', `float d = distance(at.xyz, from) - radius;
        shine = gain * (exp(-d * d * .2) * 2.2 + step(d, 0.) * .42 * exp(d * .03));`)
      .replace('at.w > .001', 'shine > .004')
    part.mesh.name = 'Window edges'
    scene.add(part.mesh)
    return part.mesh
  }
  let ringAge = 9

  function emit(x, y, z, vx, vy, vz, life) {
    const d = drops[emberNext = (emberNext + 1) % EMBERS]
    d.p.set(x, y, z)
    d.v.set(vx, vy, vz)
    d.t = 0
    d.life = life
  }

  // Where along its curve a throw is `t` seconds after leaving the hand; it gathers speed and arrives hard.
  const gone = (f, t) => Math.min(1, Math.max(0, t / f.seconds)) ** 1.15
  const curve = (f, u, out) => out.set(0, 0, 0).addScaledVector(f.from, (1 - u) * (1 - u)).addScaledVector(f.over, 2 * u * (1 - u)).addScaledVector(f.to, u * u)
  function fly(f, dt) {
    f.t += dt
    f.live = f.t < f.seconds + f.trail
    f.mesh.visible = f.live
    const u1 = gone(f, f.t), u0 = gone(f, f.t - f.trail), was = gone(f, f.t - dt)
    curve(f, u1, f.head)
    if (!f.live) return
    f.mesh.material.uniforms.clock.value = f.t
    f.mesh.material.uniforms.gain.value = f.t < f.seconds ? Math.min(1, .4 + f.t / .08) : 1 - (f.t - f.seconds) / f.trail
    const at = f.points
    for (let i = 0; i < SPAN; i++) {
      const k = i / (SPAN - 1), u = u0 + (u1 - u0) * k
      curve(f, u, p)
      tangent.copy(f.over).sub(f.from).multiplyScalar(1 - u).addScaledVector(along.copy(f.to).sub(f.over), u)
      view.copy(eyeAt).sub(p)
      // the same size on screen near and far, so it can be followed
      const wide = THREE.MathUtils.clamp(view.length() * .021, .008, .3) * (.15 + .85 * k * k) * (f.seconds >= 1 ? 1.35 : 1)
      across.crossVectors(tangent, view).normalize().multiplyScalar(wide)
      at.setXYZ(i * 2, p.x - across.x, p.y - across.y, p.z - across.z)
      at.setXYZ(i * 2 + 1, p.x + across.x, p.y + across.y, p.z + across.z)
    }
    // the head, drawn out a little the way it is going
    view.copy(eyeAt).sub(f.head)
    const size = THREE.MathUtils.clamp(view.length() * .056, .03, .7) * (f.seconds >= 1 ? 1.35 : 1)
    view.normalize()
    along.copy(tangent).addScaledVector(view, -tangent.dot(view))
    if (along.lengthSq() < 1e-6) along.set(0, 1, 0)
    along.normalize()
    across.crossVectors(along, view).normalize().multiplyScalar(size)
    along.multiplyScalar(size * 1.35)
    const n = SPAN * 2, h = f.head
    for (let i = 0; i < 4; i++) {
      const sx = i === 1 || i === 2 ? 1 : -1, sy = i < 2 ? -1 : 1
      at.setXYZ(n + i, h.x + across.x * sx + along.x * sy, h.y + across.y * sx + along.y * sy, h.z + across.z * sx + along.z * sy)
    }
    at.needsUpdate = true
    // It sheds embers as it goes, and breaks into them where it lands.
    const landed = was < 1 && u1 >= 1
    for (f.shed += u1 < 1 ? dt * (f.seconds >= 1 ? 9 : 70) : 0; f.shed >= 1 || landed && f.shed > -18; f.shed--) {
      const burst = f.shed < 1, s = burst ? 2.2 : .5
      emit(h.x, h.y, h.z, (Math.random() - .5) * s * 2, (Math.random() - .35) * s * 1.6, (Math.random() - .5) * s * 2, (burst ? .25 : .18) + Math.random() * .3)
    }
    if (landed) f.shed = 0
  }

  const api = {
    /** `ends`: [{from, to, seconds, bend}] in the world. Returns the first, which flash.js lights. */
    throwTo(ends) {
      return ends.map(end => {
        const f = thrown.find(f => !f.live) || thrown.reduce((a, b) => a.t > b.t ? a : b)
        f.from.copy(end.from)
        f.to.copy(end.to)
        const far = f.from.distanceTo(f.to)
        f.over.addVectors(f.from, f.to).multiplyScalar(.5).addScaledVector(end.bend, Math.min(1.7, .17 * far))
        f.over.y += .1 + Math.min(.35, .018 * far)
        // a long slow one dips over the stones before it climbs to what it was sent to
        if (end.seconds >= 1) f.over.y = Math.min(f.from.y, f.to.y) - .55
        f.head.copy(f.from)
        Object.assign(f, { t: 0, seconds: end.seconds, trail: end.seconds >= 1 ? .4 : TRAIL, live: true, shed: 0 })
        return f
      })[0] || null
    },
    struck(x, z, eye, big, big2 = big ? 1.4 : 1) {
      const dx = x - eye.x, dz = z - eye.z, far = Math.hypot(dx, dz) || 1, ux = dx / far, uz = dz / far
      // beside them and a shade toward the thrower: a hot edge down the side you can see
      rim.position.set(x - ux * .25 - uz * .75, 1.75, z - uz * .25 + ux * .75)
      rimAge = 0
      ember.tape = 1.6
      rimBig = big2
      // where it lands: a short warm bloom just in front of the chest, on coat, face and the wet ground
      tick.position.set(x - ux * .55, 1.45, z - uz * .55)
      tick.distance = 4.5
      tick.decay = 1.6
      tick.color.setRGB(1, .56, .22)
      bloomAge = 0
      for (let i = 0; i < 36; i++) {
        const a = Math.random() * Math.PI * 2, r = .08 + Math.random() * .18, s = .4 + Math.random() * 1.3
        emit(x + Math.cos(a) * r - ux * .2, .85 + Math.random() * .6, z + Math.sin(a) * r - uz * .2,
          Math.cos(a) * s + ux * .5, .3 + Math.random() * 1.6, Math.sin(a) * s + uz * .5, .3 + Math.random() * .5)
      }
    },
    glint(x, y, z) {
      glintAt = (glintAt + 1) % 3
      glints.at.setXYZW(glintAt, x, y, z, 1)
      tick.position.set(x, y, z)
      tick.distance = 2.5
      tick.decay = 2
      tick.color.set(0xffe4c0)
      bloomAge = 9
      glintAge = 0
    },
    ring(origin) {
      windows ??= edges()
      ringFrom.value.copy(origin)
      ringAge = 0
    },
    caught(at) {
      taken.copy(at)
      flameAge = 0
    },
    blocked(at, out) {
      v.set(-out.z, 0, out.x).normalize() // across what was held up
      for (let i = 0; i < 40; i++) {
        const a = Math.random() * Math.PI * 2, s = .8 + Math.random() * 1.8, side = Math.cos(a) * s
        emit(at.x, at.y, at.z, v.x * side + out.x * (.3 + Math.random()), Math.sin(a) * s * .7 + .6, v.z * side + out.z * (.3 + Math.random()), .2 + Math.random() * .4)
      }
    },
    /** Build what waits for the map (the window edges, the city's rain) while the loading screen is up. */
    warm() {
      windows ??= edges()
      wetAir()
      // drawn once behind the loading screen, so their programs exist before the first throw
      for (const f of thrown) f.mesh.visible = true
      embers.mesh.visible = held.mesh.visible = true
    },
    update(dt, camera, palm, hang = 0, still = false) {
      // held by the hand: the drops are there at once; let go, they fall together and the rest pours after them
      if (still) {
        stilled.value = Math.min(1, stilled.value + dt / .14)
        letGo = 0
      } else if (stilled.value > 0 || letGo < 9) {
        letGo = stilled.value > 0 ? dt : letGo + dt
        stilled.value = 0
      }
      surge.value = !still && letGo < 2 ? Math.min(1, letGo * 8) * Math.exp(-letGo / .5) : 0
      const falling = !still && letGo < .7
      const stopped = still && !held.mesh.visible
      held.mesh.visible = still || falling
      if (held.mesh.visible) {
        const u = held.uniforms
        camera.getWorldDirection(ahead)
        if (stopped) {
          pickLamps(camera)
          lag.copy(ahead)
        }
        for (let i = 0; i < 3; i++) {
          const o = near[i]
          if (!o) { u.lampAt.value[i].set(0, -50, 0, 0); continue }
          o.getWorldPosition(bulbAt)
          u.lampAt.value[i].set(bulbAt.x, bulbAt.y, bulbAt.z, Math.min(1.1, Math.sqrt(o.intensity) / 4.5))
          u.lampTone.value[i].copy(o.color)
        }
        clock += dt
        u.clock.value = clock
        // left behind a moment when the view turns, and a slow sway of a few centimetres
        lag.lerp(ahead, 1 - Math.exp(-dt / .35))
        u.swing.value.copy(lag).sub(ahead).multiplyScalar(.5).clampLength(0, .12)
        u.swing.value.addScaledVector(across.setFromMatrixColumn(camera.matrixWorld, 0), .022 * Math.sin(clock * 1.15))
        u.centre.value.copy(camera.position).addScaledVector(ahead, 3)
        u.stilled.value = still ? stilled.value : 1
        u.since.value = still ? 0 : letGo
        // the slow throw passes through them and picks them out
        const slow = thrown.find(f => f.live && f.seconds >= 1)
        if (slow) u.headAt.value.copy(slow.head)
        u.headK.value = slow ? slow.t < slow.seconds ? 1 : Math.max(0, 1 - (slow.t - slow.seconds) / slow.trail) : 0
      }
      // the big one's breath, and the held rain: it stands where it is
      if (city) {
        city.lag += dt * (hang - 1.6 * surge.value)
        city.own.value = city.clock.value - city.lag
      }
      fallen.value += dt * (1 - hang + 1.6 * surge.value)
      rimAge += dt
      bloomAge += dt
      glintAge += dt
      ringAge += dt
      hand.copy(palm).applyMatrix4(camera.matrixWorld)

      // Rim: hot for a moment, then it lets go.
      const hit = rimAge < .09 ? 1 : Math.exp(-(rimAge - .09) / .16)
      rim.intensity = rimAge < 1 ? 32 * rimBig * hit : 0
      // The glint swells and dies in a quarter second.
      const g = glintAge < .26 ? Math.sin(Math.PI * glintAge / .26) : 0
      tick.intensity = Math.max(g * 2.5, bloomAge < .7 ? 14 * rimBig * Math.exp(-bloomAge / .15) : 0)
      glints.mesh.visible = g > 0
      if (g > 0) {
        for (let i = 0; i < 3; i++) {
          glints.at.setW(i, i === glintAt ? g * 1.6 : 0)
          glints.tail.setXYZW(i, .05 * g, .11 * g, 0, .012)
        }
        glints.at.needsUpdate = glints.tail.needsUpdate = true
      }

      camera.getWorldPosition(eyeAt)
      for (const f of thrown) if (f.live) fly(f, dt)
      else f.mesh.visible = false

      // Embers: thrown off, slowed by the air, falling, dying out. They light nothing.
      let burning = false
      for (let i = 0; i < EMBERS; i++) {
        const d = drops[i]
        d.t += dt
        if (d.t >= d.life) { embers.at.setW(i, 0); continue }
        burning = true
        d.v.multiplyScalar(Math.exp(-2.6 * dt))
        d.v.y -= 6 * dt
        d.p.addScaledVector(d.v, dt)
        if (d.p.y < .03) { d.p.y = .03; d.v.set(0, 0, 0) }
        const left = 1 - d.t / d.life
        embers.at.setXYZW(i, d.p.x, d.p.y, d.p.z, 2.2 * left * Math.sqrt(left) * (.7 + .3 * Math.sin(i * 7 + d.t * 43)))
        embers.tail.setXYZW(i, d.v.x * .012, d.v.y * .012, d.v.z * .012, Math.max(.009, d.p.distanceTo(eyeAt) * .0022))
      }
      embers.mesh.visible = burning
      embers.at.needsUpdate = embers.tail.needsUpdate = true

      // A caught flame: it slides into the fist, lighting its own way, and the fist burns brighter for it.
      const was = flameAge
      flameAge += dt
      flame.mesh.visible = flameAge < .32
      if (flame.mesh.visible) {
        const along = t => w.lerpVectors(taken, hand, THREE.MathUtils.clamp(t, 0, 1) ** 2)
        for (let i = 0; i < FLAME; i++) {
          v.copy(along((flameAge - i * .016) / .32))
          along((flameAge - (i + 1) * .016) / .32)
          const k = 1 - i / FLAME
          flame.at.setXYZW(i, v.x, v.y, v.z, 1.8 * k)
          flame.tail.setXYZW(i, w.x - v.x, w.y - v.y + .03 * k, w.z - v.z, .03 * (.3 + .7 * k))
          if (!i) tick.position.copy(v)
        }
        flame.at.needsUpdate = flame.tail.needsUpdate = true
        tick.intensity = 2.5
      }
      if (was < .32 && flameAge >= .32) ember.boost = 1

      if (windows) {
        const on = ringAge < 2.6
        windows.visible = on
        ringR.value = ringAge * 40
        ringK.value = on ? Math.min(1, ringAge * 12) * (1 - THREE.MathUtils.smoothstep(ringAge, 1.4, 2.6)) : 0
      }
    },
    reset() {
      rimAge = bloomAge = glintAge = ringAge = flameAge = 9
      for (const d of drops) d.t = d.life
      shellUniforms.shell.value.w = shellUniforms.handK.value = 0
      rim.intensity = tick.intensity = 0
      if (windows) windows.visible = false
      embers.mesh.visible = flame.mesh.visible = glints.mesh.visible = held.mesh.visible = false
      stilled.value = surge.value = 0
      letGo = 9
      for (const f of thrown) { f.live = f.mesh.visible = false; f.t = 9 }
    }
  }
  return api
}
