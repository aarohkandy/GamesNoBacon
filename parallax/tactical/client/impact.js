// What a throw of light does to the world (flash.js owns one and drives it):
//   front(from, dir, cone, reach, power)  a ragged bright front leaving the hand, seen in the rain it crosses
//   struck(x, z, from, big, palm)         hot rim on the person, water off the coat, embers that cling and drift home
//   glint(x, y, z)                        the flat of a raised tool catching a lamp, the warning before a blow
//   ring(origin)                          the big one: every window edge lights as it passes
//   caught(at)                            a thrown lamp's flame sliding into the fist
//   guard(on) / blocked()                 the shield, a thin curved sheet of light off the palm, flaring where struck
//   update(dt, camera, palm, shieldPalm)  the hand that threw and the hand that shields, in camera space
// Everything exists from the start (lights at zero, meshes drawn once), so nothing compiles mid-play.
import * as THREE from 'three'

const SPEED = 80 // metres a second, the same as the front the crew answers to (crew.js)
const STREAKS = 1400, WATER = 210, EMBERS = 60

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
  const front = sparks(STREAKS, 0xffbd7a), water = sparks(WATER, 0xcfd8e8), embers = sparks(EMBERS, 0xff8a34), glints = sparks(3, 0xfff0d8)
  front.mesh.name = 'Burst front'
  scene.add(front.mesh, water.mesh, embers.mesh, glints.mesh)
  // The rim: one lamp that stands behind whoever the light has just reached.
  const rim = new THREE.PointLight(0xffd2a0, 0, 4.5, 1.4)
  const tick = new THREE.PointLight(0xffe4c0, 0, 2.5, 2)
  scene.add(rim, tick)
  const rand = n => Array.from({ length: n }, () => Math.random())
  const streak = Array.from({ length: STREAKS }, () => rand(4))
  const drops = Array.from({ length: WATER }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), t: 1, life: 1 }))
  const motes = Array.from({ length: EMBERS }, () => ({ p: new THREE.Vector3(), home: new THREE.Vector3(), t: 9, hold: .5, seed: Math.random() }))
  const from = new THREE.Vector3(), dir = new THREE.Vector3(0, 0, -1), side = new THREE.Vector3(), up = new THREE.Vector3()
  const v = new THREE.Vector3(), w = new THREE.Vector3(), hand = new THREE.Vector3(), Y = THREE.Object3D.DEFAULT_UP
  let age = 9, cone = .5, reach = 20, power = 0, rimAge = 9, rimBig = 1, waterNext = 0, moteNext = 0, glintAge = 9, glintAt = 0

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
        shine = gain * (exp(-d * d * .35) * 1.6 + step(d, 0.) * .32 * exp(d * .03));`)
      .replace('at.w > .001', 'shine > .004')
    part.mesh.name = 'Window edges'
    scene.add(part.mesh)
    return part.mesh
  }
  let ringAge = 9

  // ---- the shield: a sheet curved round the palm, unrolling from the middle out ----
  const sheet = { open: { value: 0 }, time: { value: 0 }, flare: { value: new THREE.Vector3(.5, .5, 0) } }
  const shield = new THREE.Mesh(new THREE.SphereGeometry(.24, 40, 24, Math.PI * 1.5 - .95, 1.9, Math.PI / 2 - .7, 1.4), new THREE.ShaderMaterial({
    uniforms: sheet, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 st; varying vec3 n, e;
      void main() { st = uv; vec4 p = modelViewMatrix * vec4(position, 1.); e = -p.xyz; n = normalMatrix * normal; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform float open, time; uniform vec3 flare; varying vec2 st; varying vec3 n, e;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec2 c = (st - .5) * vec2(1.25, 1.);
        float r = length(c) * 2.;
        float out_ = open * 1.15;
        float inside = 1. - smoothstep(out_ - .16, out_, r);
        if (inside <= 0.) discard;
        float graze = 1. - abs(dot(normalize(n), normalize(e)));
        // nearly nothing in the middle; the sheet shows along its upper edge, where the lamps graze it
        float crown = smoothstep(-.05, .3, c.y);
        float rag = .012 * sin(c.x * 11. + time * 2.) + .007 * sin(c.x * 29. - time * 3.);
        float lip = smoothstep(.45 + rag, .88 + rag, r) * (1. - smoothstep(.88 + rag, .94 + rag, r)) * crown;
        float edge = smoothstep(out_ - .08, out_ - .02, r) * step(open, .98);
        // rain that lands on it stands a moment as a bead, then runs
        vec2 g = vec2(st.x * 54., st.y * 38. + time * 1.6);
        vec2 cell = floor(g);
        float alive = step(.88, hash(cell + floor(time * .7 + hash(cell) * 3.)));
        float bead = alive * smoothstep(.34, .06, length((fract(g) - .5) * vec2(1.4, .8)));
        vec2 f = (st - flare.xy) * vec2(1.25, 1.);
        float d = length(f);
        float struck = flare.z * flare.z * (.4 * exp(-d * d * 140.) + .3 * exp(-pow((d - (1. - flare.z) * .55) * 22., 2.)));
        float a = (.012 + .05 * graze * graze + .13 * lip + .12 * edge + .42 * bead * (1. - .7 * r) * (.4 + crown)) * inside + struck;
        gl_FragColor = vec4(vec3(1., .6, .28) * a * (1. - smoothstep(.9, 1.05, r)), 1.);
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
    front(origin, aim, angle, far, strength) {
      from.copy(origin)
      dir.copy(aim).normalize()
      side.crossVectors(dir, Y).normalize()
      up.crossVectors(side, dir)
      cone = angle
      reach = far
      power = strength
      age = 0
    },
    struck(x, z, eye, big, big2 = big ? 1.4 : 1) {
      const dx = x - eye.x, dz = z - eye.z, far = Math.hypot(dx, dz) || 1, ux = dx / far, uz = dz / far
      // behind them and a little to one side, so its light runs round the edge of the coat
      rim.position.set(x + ux * .7 - uz * .45, 1.9, z + uz * .7 + ux * .45)
      rimAge = 0
      rimBig = big2
      for (let i = 0; i < 70; i++) {
        const a = Math.random() * Math.PI * 2, r = .1 + Math.random() * .2, s = .6 + Math.random() * 1.8
        emit(x + Math.cos(a) * r - ux * .15, .75 + Math.random() * .85, z + Math.sin(a) * r - uz * .15,
          Math.cos(a) * s + ux * 1.4, .4 + Math.random() * 2.2, Math.sin(a) * s + uz * 1.4, .25 + Math.random() * .35)
      }
      for (let i = 0; i < 16; i++) {
        const m = motes[moteNext = (moteNext + 1) % EMBERS]
        m.p.set(x - ux * .22 + (Math.random() - .5) * .42, .85 + Math.random() * .75, z - uz * .22 + (Math.random() - .5) * .42)
        m.home.copy(m.p)
        m.t = -Math.random() * .08
        m.hold = .35 + Math.random() * .7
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
      for (let i = 0; i < 16; i++) {
        const m = motes[moteNext = (moteNext + 1) % EMBERS]
        m.p.copy(at).add(v.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(.16))
        m.home.copy(m.p)
        m.t = 0
        m.hold = Math.random() * .05
      }
    },
    guard(on) { guarding = !!on },
    blocked(u = .3 + Math.random() * .4, t = .4 + Math.random() * .3) { sheet.flare.value.set(u, t, 1) },
    /** Build what waits for the map (the window edges) while the loading screen is up. */
    warm() { windows ??= edges() },
    update(dt, camera, palm, held = palm) {
      age += dt
      rimAge += dt
      glintAge += dt
      ringAge += dt
      sheet.time.value += dt
      hand.copy(palm).applyMatrix4(camera.matrixWorld)

      // The front: drops inside the cone light as the shell passes them, ragged, gone in a fifth of a second.
      const run = age * SPEED
      const alive = age < .34 && power > 0
      front.mesh.visible = alive
      if (alive) {
        const tan = Math.tan(Math.min(1.1, cone))
        for (let i = 0; i < STREAKS; i++) {
          const [a, b, c, d] = streak[i]
          const r = Math.sqrt(a) * tan, th = b * Math.PI * 2
          v.copy(dir).addScaledVector(side, Math.cos(th) * r).addScaledVector(up, Math.sin(th) * r).normalize()
          // each a little ahead or behind, in clumps, so the edge tears
          // most ride the very edge, a few trail: the eye reads a torn shell, not a cloud
          const lag = c * c * c * 2.2 + .35 * Math.sin(th * 5 + d * 2) + .25 * Math.sin(th * 13)
          const far = Math.min(reach, run - lag)
          if (far < .5) { front.at.setW(i, 0); continue }
          w.copy(from).addScaledVector(v, far)
          const fade = Math.exp(-Math.max(0, age - .07) / .07) * (far >= reach ? .3 : 1)
          // where it meets the street it lies along the stones
          const low = w.y < .04
          front.at.setXYZW(i, w.x, low ? .04 : w.y, w.z, power * fade * (.12 + .85 * d * d * d) * (low ? 1.6 : 1) / (1 + far * .05))
          const long = .06 + Math.min(.6, run * .05) * d * Math.max(0, 1 - age / .16)
          front.tail.setXYZW(i, -v.x * long, low ? 0 : -v.y * long - .08, -v.z * long, (.004 + .007 * d * d) * Math.min(1, .35 + far * .14))
        }
        front.at.needsUpdate = front.tail.needsUpdate = true
      }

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
        water.at.setXYZW(i, d.p.x, Math.max(.02, d.p.y), d.p.z, 1. * (1 - d.t / d.life))
        water.tail.setXYZW(i, d.v.x * .035, d.v.y * .035, d.v.z * .025, .011)
      }
      water.mesh.visible = wet
      water.at.needsUpdate = water.tail.needsUpdate = true

      // Embers cling to the wet coat, then come home to the hand that threw them.
      let burning = false
      for (let i = 0; i < EMBERS; i++) {
        const m = motes[i]
        m.t += dt
        const go = Math.max(0, m.t - m.hold) / (.55 + m.seed * .45)
        if (m.t < 0 || m.t > 9 || go >= 1) { embers.at.setW(i, 0); continue }
        burning = true
        const k = go * go * (3 - 2 * go)
        w.copy(m.p)
        v.lerpVectors(m.home, hand, k)
        v.y += Math.sin(Math.PI * go) * (.25 + m.seed * .35) - (go ? 0 : m.t * .04)
        v.x += Math.sin(go * 9 + i) * .08 * (1 - go)
        m.p.copy(v)
        embers.at.setXYZW(i, v.x, v.y, v.z, (go ? 1.5 : 1.8 - m.t) * (1 - k * k * .8))
        embers.tail.setXYZW(i, (w.x - v.x) * 2.5, (w.y - v.y) * 2.5 + .012, (w.z - v.z) * 2.5, .011 * (1 - k * .7))
      }
      embers.mesh.visible = burning
      embers.at.needsUpdate = embers.tail.needsUpdate = true

      if (windows) {
        const on = ringAge < 2.6
        windows.visible = on
        ringR.value = ringAge * 24
        ringK.value = on ? Math.min(1, ringAge * 12) * (1 - THREE.MathUtils.smoothstep(ringAge, 1.4, 2.6)) : 0
      }

      sheet.open.value = THREE.MathUtils.clamp(sheet.open.value + dt / (guarding ? .12 : -.1), 0, 1)
      shield.visible = sheet.open.value > 0
      sheet.flare.value.z = Math.max(0, sheet.flare.value.z - dt / .45)
      // the sheet's middle sits just beyond the palm, curving back toward you
      shield.position.set(held.x * .8, held.y + .03, held.z + .24 - .07)
    },
    reset() {
      age = rimAge = glintAge = ringAge = 9
      guarding = false
      sheet.open.value = 0
      for (const d of drops) d.t = d.life
      for (const m of motes) m.t = 10
      rim.intensity = tick.intensity = 0
      shield.visible = false
      if (windows) windows.visible = false
      front.mesh.visible = water.mesh.visible = embers.mesh.visible = glints.mesh.visible = false
    }
  }
  return api
}
