// What a throw of light does to the world (flash.js owns one and drives it):
//   (the front itself is flash.js's spot; here is the rain it passes through: SHELL and shellUniforms)
//   struck(x, z, from, big)               hot rim on the person, water off the coat, tape blazing
//   glint(x, y, z)                        the flat of a raised tool catching a lamp, the warning before a blow
//   ring(origin)                          the big one: every window edge lights as it passes
//   caught(at)                            a thrown lamp's flame sliding into the fist
//   guard(on) / blocked()                 the shield, a thin curved sheet unrolling off the palm, flaring where struck
//   update(dt, camera, palm, shieldPalm, hang)  the hands in camera space; hang = the rain stands still
// Everything exists from the start (lights at zero, meshes drawn once), so nothing compiles mid-play.
import * as THREE from 'three'
import { FRONT_SPEED } from './light-events.js'
import { ember } from './flash.js'

const WATER = 210, FLAME = 6, RAIN = 900

// How strongly the passing front lights something `d` metres from the hand when it has run `front` metres:
// a soft leading edge, about two metres of band, then an afterglow gone within half a second.
export const SHELL = `
float burstShell( const in float d, const in float front, const in float reach ) {
	float passed = ( front - d ) / ${FRONT_SPEED.toFixed(1)};
	float band = passed < 0.0 ? exp( - passed * passed / 0.00007 ) : exp( - passed / 0.03 ) + 0.2 * exp( - passed / 0.17 );
	return band * ( 1.0 - smoothstep( reach * 0.7, reach, d ) ) * smoothstep( 0.3, 2.0, d ) / ( 1.0 + d * d / 160.0 );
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
	return shell.w * burstShell( d, shell.x, shell.y ) * cone * 1.3 + handK * handK / ( 1.0 + h * h * 9.0 ) * ( 1.0 - smoothstep( 0.8, 1.6, h ) );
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
      void main() { gl_FragColor = vec4(tone * shine * max(0., 1. - q.x * q.x) * (1. - .6 * q.y * q.y), 1.); }`
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.userData.skipDeckReflection = true
  return { mesh, at, tail }
}

// Heavy rain close by that nothing shows until a flash or the fist finds it: a box of streaks round the eye.
function nearRain(fallen) {
  const geometry = new THREE.InstancedBufferGeometry()
  const quad = new THREE.PlaneGeometry(1, 1)
  geometry.setIndex(quad.index)
  geometry.setAttribute('position', quad.getAttribute('position'))
  let seed = 977
  const rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  geometry.setAttribute('drop', new THREE.InstancedBufferAttribute(Float32Array.from({ length: RAIN * 4 }, rand), 4))
  geometry.instanceCount = RAIN
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: { ...shellUniforms, fallen }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: LIT + `attribute vec4 drop; uniform float fallen; varying float shine; varying vec2 q;
      void main() {
        vec3 box = vec3(16., 6., 16.);
        vec3 p = drop.xyz * box + vec3(1.95, -9. - drop.w * 4., -.83) * fallen;
        p = mod(p - cameraPosition + box * .5, box) - box * .5 + cameraPosition;
        float dist = distance(p, cameraPosition);
        shine = p.y < 0. ? 0. : flashed(p) * (.2 + 1.3 * drop.w * drop.w * drop.w) * smoothstep(.3, .9, dist);
        vec3 along = vec3(1.95, -12., -.83) * (.009 + .006 * drop.w);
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

export function createImpact(scene, overlay) {
  const water = sparks(WATER, 0xcfd8e8), flame = sparks(FLAME, 0xffa044), glints = sparks(3, 0xfff0d8)
  const fallen = { value: 0 }, rain = nearRain(fallen)
  scene.add(rain, water.mesh, flame.mesh, glints.mesh)
  // The rim: one lamp that stands behind whoever the light has just reached.
  const rim = new THREE.PointLight(0xffd2a0, 0, 4.5, 1.4)
  const tick = new THREE.PointLight(0xffe4c0, 0, 2.5, 2)
  scene.add(rim, tick)
  const drops = Array.from({ length: WATER }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), t: 1, life: 1 }))
  const taken = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3(), hand = new THREE.Vector3()
  let rimAge = 9, rimBig = 1, waterNext = 0, glintAge = 9, glintAt = 0, flameAge = 9

  // The city's own rain (citysky.js), taught to catch the flash: the drops already in the air, not new ones.
  let city = null
  function wetAir() {
    const mesh = /** @type {any} */ (scene.getObjectByName('Rain District / windblown rain'))
    if (!mesh || city?.mesh === mesh) return
    const material = mesh.material, clock = material.uniforms.time
    city = { mesh, clock, own: { value: clock.value }, lag: 0 }
    Object.assign(material.uniforms, shellUniforms, { time: city.own })
    material.vertexShader = LIT + 'varying float flare;\n' + material.vertexShader
      .replace('vec3 velocity=', `flare=min(1.,flashed(p))*smoothstep(roof,roof+.33,y)*smoothstep(.3,1.,dist);
        intensity=max(intensity,flare*(.45+2.*rainSeed.w*rainSeed.w));
        vec3 velocity=`)
      .replace('p+=side*width*position.x', 'p+=side*width*(1.+flare*.6)*position.x')
    material.fragmentShader = 'varying float flare;\n' + material.fragmentShader
      .replace('warmth),max(', 'warmth)+vec3(1.3,.95,.55)*flare,max(')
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

  // ---- the shield: a thin sheet curved round the palm, unrolling upward off it ----
  const sheet = { open: { value: 0 }, time: { value: 0 }, flare: { value: new THREE.Vector3(.5, .5, 0) } }
  const shield = new THREE.Mesh(new THREE.PlaneGeometry(.4, .32, 32, 64), new THREE.ShaderMaterial({
    uniforms: sheet, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float open; varying vec2 st; varying float roll;
      void main() {
        st = uv;
        vec3 p = position;
        float lip = mix(-.16, .165, open);
        // bowed round the hand, its head leaning away
        p.z = p.x * p.x * 1.7 - max(p.y, 0.) * max(p.y, 0.) * 1.1;
        roll = 0.;
        if (p.y > lip) {
          float a = (p.y - lip) / .016, r = .016 * (1. - .03 * a);
          p.y = lip + sin(a) * r;
          p.z -= (1. - cos(a)) * r;
          roll = 1.;
        }
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `uniform float time; uniform vec3 flare; varying vec2 st; varying float roll;
      float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
      void main() {
        vec2 size = vec2(.4, .32), q = (st - .5) * size;
        // a rounded square's border, in metres
        vec2 c = abs(q) - size * .5 + .05;
        float border = -(length(max(c, 0.)) + min(max(c.x, c.y), 0.) - .05);
        if (border < 0.) discard;
        float high = smoothstep(.15, 1., st.y);
        float edge = exp(-border / .0022) * (.12 + .7 * high) + exp(-border / .014) * .05 * high;
        // rain: it runs down the sheet in bright drops with a thin wet line behind, or stands as a bead
        float column = floor(st.x * 34.), seed = hash(column), water = 0.;
        float x = (fract(st.x * 34.) - .5 - (hash(column + 3.) - .5) * .5) * size.x / 34.;
        for (int i = 0; i < 2; i++) {
          float s = hash(column + float(i) * 17.);
          float y = (st.y - 1. + fract(time * (.25 + .7 * s * s) + s)) * size.y;
          water += step(.45, s) * (smoothstep(.0042, .0012, length(vec2(x, y * .75)))
            + .25 * step(0., y) * exp(-y / .035) * smoothstep(.0016, .0004, abs(x)));
        }
        vec2 cell = floor(st * vec2(46., 36.));
        water += smoothstep(.0036, .001, length((fract(st * vec2(46., 36.)) - .5) * size / vec2(46., 36.)))
          * step(.9, hash(dot(cell, vec2(1., 57.)) + floor(time * .8 + seed)));
        vec2 f = (st - flare.xy) * size;
        float d = length(f), k = flare.z * flare.z;
        float struck = k * (1.6 * exp(-d * d / .0009) + .8 * exp(-pow((d - (1. - flare.z) * .2) / .008, 2.)));
        float a = .006 + edge * (1. + 3. * k) + water * (.3 + .3 * high) * (1. + 4. * k * exp(-d * d / .008)) + struck + roll * .08;
        gl_FragColor = vec4(vec3(1., .74, .46) * a * smoothstep(0., .25, st.y), 1.);
      }`
  }))
  shield.name = 'Shield'
  shield.frustumCulled = false
  shield.visible = false
  overlay?.add(shield)
  let guarding = false

  function emit(x, y, z, vx, vy, vz, life) {
    const d = drops[waterNext = (waterNext + 1) % WATER]
    d.p.set(x, y, z)
    d.v.set(vx, vy, vz)
    d.t = 0
    d.life = life
  }

  const api = {
    struck(x, z, eye, big, big2 = big ? 1.4 : 1) {
      const dx = x - eye.x, dz = z - eye.z, far = Math.hypot(dx, dz) || 1, ux = dx / far, uz = dz / far
      // beside them and a shade toward the thrower: a hot edge down the side you can see
      rim.position.set(x - ux * .25 - uz * .75, 1.75, z - uz * .25 + ux * .75)
      rimAge = 0
      ember.tape = 1.6
      rimBig = big2
      for (let i = 0; i < 70; i++) {
        const a = Math.random() * Math.PI * 2, r = .1 + Math.random() * .2, s = .6 + Math.random() * 1.8
        emit(x + Math.cos(a) * r - ux * .15, .75 + Math.random() * .85, z + Math.sin(a) * r - uz * .15,
          Math.cos(a) * s + ux * 1.4, .4 + Math.random() * 2.2, Math.sin(a) * s + uz * 1.4, .25 + Math.random() * .35)
      }
    },
    glint(x, y, z) {
      glintAt = (glintAt + 1) % 3
      glints.at.setXYZW(glintAt, x, y, z, 1)
      tick.position.set(x, y, z)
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
    guard(on) { guarding = !!on },
    blocked(u = .3 + Math.random() * .4, t = .4 + Math.random() * .3) { sheet.flare.value.set(u, t, 1) },
    /** Build what waits for the map (the window edges, the city's rain) while the loading screen is up. */
    warm() { windows ??= edges(); wetAir() },
    update(dt, camera, palm, held = palm, hang = false) {
      // the big one's breath: the rain stands where it is
      wetAir()
      if (city) {
        if (hang) city.lag += dt
        city.own.value = city.clock.value - city.lag
      }
      if (!hang) fallen.value += dt
      rimAge += dt
      glintAge += dt
      ringAge += dt
      sheet.time.value += dt
      hand.copy(palm).applyMatrix4(camera.matrixWorld)

      // Rim: hot for a moment, then it lets go.
      const hit = rimAge < .09 ? 1 : Math.exp(-(rimAge - .09) / .16)
      rim.intensity = rimAge < 1 ? 32 * rimBig * hit : 0
      // The glint swells and dies in a quarter second.
      const g = glintAge < .26 ? Math.sin(Math.PI * glintAge / .26) : 0
      tick.intensity = g * 2.5
      glints.mesh.visible = g > 0
      if (g > 0) {
        for (let i = 0; i < 3; i++) {
          glints.at.setW(i, i === glintAt ? g * 1.6 : 0)
          glints.tail.setXYZW(i, .05 * g, .11 * g, 0, .012)
        }
        glints.at.needsUpdate = glints.tail.needsUpdate = true
      }

      let wet = false
      for (let i = 0; i < WATER; i++) {
        const d = drops[i]
        d.t += dt
        if (d.t >= d.life) { water.at.setW(i, 0); continue }
        wet = true
        d.v.y -= 9.8 * dt
        d.p.addScaledVector(d.v, dt)
        water.at.setXYZW(i, d.p.x, Math.max(.02, d.p.y), d.p.z, .8 * (1 - d.t / d.life))
        water.tail.setXYZW(i, d.v.x * .03, d.v.y * .03, d.v.z * .02, .008)
      }
      water.mesh.visible = wet
      water.at.needsUpdate = water.tail.needsUpdate = true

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

      sheet.open.value = THREE.MathUtils.clamp(sheet.open.value + dt / (guarding ? .12 : -.1), 0, 1)
      shield.visible = sheet.open.value > 0
      sheet.flare.value.z = Math.max(0, sheet.flare.value.z - dt / .45)
      // the sheet's middle sits just beyond the palm, curving back toward you
      shield.position.set(held.x * .8, held.y + .03, held.z + .24 - .07)
    },
    reset() {
      rimAge = glintAge = ringAge = flameAge = 9
      guarding = false
      sheet.open.value = 0
      for (const d of drops) d.t = d.life
      shellUniforms.shell.value.w = shellUniforms.handK.value = 0
      rim.intensity = tick.intensity = 0
      shield.visible = false
      if (windows) windows.visible = false
      water.mesh.visible = flame.mesh.visible = glints.mesh.visible = false
    }
  }
  return api
}
