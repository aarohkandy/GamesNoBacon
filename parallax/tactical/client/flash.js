// BLACKOUT's light. A burst from the hand starts in the palm, runs down the street as a front of light
// (near first, the far wall last and dim), wears the shadows of the opening fingers, and dies warm white
// to amber to ember. A tap is a small warm spark with embers. No sprites, no painted glow.
// fire(e, local): e = shot event {id,team,gun,hit,x,y,z,tx,ty,tz}
// burst({origin,dir,cone,range,big}): the bare-hand flash (light-events.js). cone = degrees half-angle,
//   origin/dir in world space. Returns false when the 3/s gate refused it (dim, but it still hits).
// ember: the hand rig writes the gather and both palms here (camera space) every frame, and reads
//   ember.flash (0..1, this frame's burst level) and ember.side (-1 left, 1 right, 0 both) back.
// update(dt, camera, renderer): call once per frame before the world draw.
// imprint(): afterimage strength (0..1) for this frame's picture, else 0.
// retroShader(shader, maskGLSL): make part of a material retroreflective.
// Lights stay in the scene at intensity 0, so programs never recompile.
import * as THREE from 'three'
import { createImpact } from './impact.js'
import { TIERS } from './light-events.js'

// Photosensitivity: never more than `limit` full-strength flashes per `span` seconds.
export function createFlashGate(limit = 3, span = 1) {
  const times = []
  return now => {
    while (times.length && now - times[0] >= span) times.shift()
    if (times.length >= limit) return false
    times.push(now)
    return true
  }
}

let reduced = false
export function setReducedFlashes(value) { reduced = !!value }

export const ember = {
  charge: 0, at: new THREE.Vector3(.17, -.14, -.5), flash: 0, side: 1,
  palm: [new THREE.Vector3(-.17, -.14, -.55), new THREE.Vector3(.17, -.14, -.55)]
}

// Tape returns light to its source: it only blazes for a flash fired from near the viewer.
export const retro = {
  retroPos: { value: new THREE.Vector3() },
  retroDir: { value: new THREE.Vector3(0, 0, -1) },
  retroPower: { value: 0 }
}

// While a burst is on (k 0..1), bright surfaces roll off instead of clipping to white, hue kept:
// linear light above `knee` approaches knee + room. Appended once per material, after everything else.
export const shoulder = (k, knee, room) => `
  #ifndef BURST_SHOULDER
  #define BURST_SHOULDER
  {
    float hot = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b));
    float over = max(hot - ${knee}, 0.);
    gl_FragColor.rgb *= mix(1., (min(hot, ${knee}) + over / (1. + over / ${room})) / max(hot, 1e-4), ${k});
  }
  #endif
  #include <fog_fragment>`

// maskGLSL: a float expression (0..1) selecting the tape fragments of the material.
export function retroShader(shader, maskGLSL = '1.0') {
  Object.assign(shader.uniforms, retro)
  shader.vertexShader = 'varying vec3 vRetroPos;\n' + shader.vertexShader.replace('#include <project_vertex>',
    '#include <project_vertex>\nvRetroPos = (modelMatrix * vec4(transformed, 1.0)).xyz;')
  shader.fragmentShader = 'uniform vec3 retroPos, retroDir;\nuniform float retroPower;\nvarying vec3 vRetroPos;\n' +
    shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    {
      vec3 toFlash = retroPos - vRetroPos;
      float away = length(toFlash);
      vec3 ray = toFlash / max(away, .001);
      float cone = smoothstep(.68, .88, dot(-ray, retroDir));
      float back = smoothstep(.95, .992, dot(ray, normalize(cameraPosition - vRetroPos)));
      totalEmissiveRadiance += (diffuseColor.rgb * 7.0 + .6) * (${maskGLSL}) * retroPower * cone * back * .08 * clamp(1.4 - away / 45., 0., 1.);
    }`)
  // Exposure for whoever stands close: inverse square from the hand turns black wool pale grey inside 7 m.
  // The include stays literal so a material's own patch of this chunk still finds it.
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    {
      float nearK = mix(1., clamp(pow(length(retroPos - vRetroPos) / 7., 2.2), .07, 1.), clamp(retroPower * 4., 0., 1.));
      reflectedLight.directDiffuse *= nearK;
      reflectedLight.directSpecular *= nearK;
    }`)
  // faces and coats keep their texture at the peak
  shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', shoulder('clamp(retroPower, 0., 1.)', '.17', '.3'))
}

const HOLD = .08, TRAVEL = .075, DROPS = 240, FROZEN = .45, EMBERS = 46
// how each size of burst behaves: seconds it lasts, decay time, world intensity, cone, how far the front runs
const KINDS = {
  spark: { life: .34, tau: .07, peak: 26, angle: .5, reach: 11 },
  full: { life: .42, tau: .11, peak: 215, angle: 1.04, reach: 0 },
  big: { life: .66, tau: .17, peak: 380, angle: 1.34, reach: 62 },
  other: { life: .3, tau: .06, peak: 140, angle: .8, reach: 34 }
}
// linear colour of the light as it dies: warm white, amber, ember
const RAMP = [[0, 1, .78, .52], [.22, 1, .6, .25], [.55, 1, .34, .09], [1, .75, .14, .025]]

function ramp(color, t) {
  let i = 1
  while (i < RAMP.length - 1 && t > RAMP[i][0]) i++
  const [a, ar, ag, ab] = RAMP[i - 1], [b, br, bg, bb] = RAMP[i]
  const k = THREE.MathUtils.clamp((t - a) / (b - a), 0, 1)
  return color.setRGB(ar + (br - ar) * k, ag + (bg - ag) * k, ab + (bb - ab) * k)
}

// What the light passes through on its way out: the opening hand. Fingers are dark wedges that swing
// apart, projected by the spot onto whatever it lights. Degrees, right hand, thumb to pinky.
const WEDGES = [[176, 1.35], [121, 1], [94, 1], [68, .95], [40, .8]]
function createCookie() {
  const N = 256
  const canvas = typeof document === 'undefined' ? null : document.createElement('canvas')
  if (canvas) canvas.width = canvas.height = N
  const g = canvas?.getContext('2d')
  const texture = canvas ? new THREE.CanvasTexture(canvas) : new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
  texture.needsUpdate = true
  let drawn = ''
  // open 0..1 = how far the fingers have swung; hands = [] plain, [1] right, [-1] left, [-1, 1] both
  function draw(open, hands, core) {
    const key = open.toFixed(2) + hands.join() + core
    if (!g || key === drawn) return
    drawn = key
    g.filter = 'none'
    g.globalCompositeOperation = 'source-over'
    g.fillStyle = '#000'
    g.fillRect(0, 0, N, N)
    const c = N / 2
    const disc = g.createRadialGradient(c, c, 0, c, c, c)
    const level = v => `rgb(${v},${v},${v})`
    disc.addColorStop(0, level(255))
    const flat = .6 + .4 * core
    disc.addColorStop(.4, level(Math.round(255 * flat)))
    disc.addColorStop(.82, level(Math.round(255 * flat * .85)))
    disc.addColorStop(1, '#000')
    g.fillStyle = disc
    g.fillRect(0, 0, N, N)
    if (hands.length) {
      // the ground at your feet gets less: the heel of the hand is in the way
      const heel = g.createLinearGradient(0, c, 0, N)
      heel.addColorStop(0, 'rgba(0,0,0,0)')
      heel.addColorStop(.18, 'rgba(0,0,0,.52)')
      heel.addColorStop(.36, 'rgba(0,0,0,.72)')
      heel.addColorStop(1, 'rgba(0,0,0,.76)')
      g.fillStyle = heel
      g.fillRect(0, c, N, c)
      g.filter = 'blur(2px)'
      g.fillStyle = `rgba(0,0,0,${hands.length > 1 ? .8 : .96})`
      for (const hand of hands) for (const [deg, size] of WEDGES) {
        // curled: every finger lies across the middle. open: they stand well apart.
        const a = (90 + (deg - 90) * (.2 + .8 * open) * (hands.length > 1 ? .8 : 1)) * Math.PI / 180
        const x = c + (hands.length > 1 ? hand * N * .09 : 0)
        const ux = Math.cos(a) * (hand > 0 ? 1 : -1), uy = -Math.sin(a)
        const from = N * (.015 + .1 * open), to = N * .6, near = N * (.085 - .045 * open) * size, far = N * .068 * size
        g.beginPath()
        g.moveTo(x + ux * from - uy * near, c + uy * from + ux * near)
        g.lineTo(x + ux * to - uy * far, c + uy * to + ux * far)
        g.lineTo(x + ux * to + uy * far, c + uy * to - ux * far)
        g.lineTo(x + ux * from + uy * near, c + uy * from - ux * near)
        g.fill()
      }
    }
    texture.needsUpdate = true
  }
  draw(1, [], 1)
  return { texture, draw }
}

// Soft ragged alpha for the steam coming off a wet palm.
// A person's long soft shadow on the ground, thrown away from the hand. The beam's own shadow map
// mostly hides behind whoever casts it (the eye is lower than their head), so this one is drawn wider.
const SHADOWS = 16
function shadowTexture() {
  const size = 64, data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const r = Math.hypot(x - 31.5, y - 31.5) / 31.5
    data.fill(Math.round(255 * THREE.MathUtils.smoothstep(1 - r, 0, .8)), (y * size + x) * 4, (y * size + x) * 4 + 4)
  }
  const texture = new THREE.DataTexture(data, size, size)
  texture.needsUpdate = true
  texture.magFilter = texture.minFilter = THREE.LinearFilter
  return texture
}

function steamTexture() {
  const size = 64, data = new Uint8Array(size * size * 4)
  const lattice = Array.from({ length: 81 }, (_, i) => Math.abs(Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1)
  const noise = (x, y, k) => {
    const u = x * k, v = y * k, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j
    const at = (a, b) => lattice[(b % 9) * 9 + a % 9]
    return (at(i, j) * (1 - fu) + at(i + 1, j) * fu) * (1 - fv) + (at(i, j + 1) * (1 - fu) + at(i + 1, j + 1) * fu) * fv
  }
  for (let i = 0; i < size * size; i++) {
    const x = (i % size) / size, y = Math.floor(i / size) / size
    const edge = Math.max(0, 1 - Math.hypot(x - .5, y - .5) * 2)
    const n = noise(x, y, 5) * .6 + noise(x, y, 8) * .4
    data.set([255, 255, 255, 255 * edge * Math.max(0, n - .3) * 1.6], i * 4)
  }
  const texture = new THREE.DataTexture(data, size, size)
  texture.magFilter = texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

// The burst as walls feel it, read by lampLit() in blackout-light.js: rgb = colour * strength,
// w = how far the front has run, and where it started. No extra lamp, so it costs next to nothing.
export const burstLight = { burst: { value: new THREE.Vector4() }, burstAt: { value: new THREE.Vector3() } }

export function createFlash(scene, overlay) {
  const cookie = createCookie()
  const spot = new THREE.SpotLight(0xffffff, 0, 55, .9, .4, 1.2)
  spot.castShadow = true
  spot.map = cookie.texture
  spot.shadow.mapSize.set(1024, 1024)
  spot.shadow.camera.near = .25
  spot.shadow.bias = -.0004
  spot.shadow.normalBias = .03
  spot.shadow.autoUpdate = false
  spot.shadow.needsUpdate = true
  const shadowMatrices = spot.shadow.updateMatrices.bind(spot.shadow)
  let shadowFar = 60
  spot.shadow.updateMatrices = light => {
    const lamp = /** @type {THREE.SpotLight} */ (light), front = lamp.distance
    lamp.distance = shadowFar
    shadowMatrices(lamp)
    lamp.distance = front
  }
  // runs out ahead with the front, low, so the wet stones flare back toward the eye
  const spill = new THREE.PointLight(0xffffff, 0, 14, 2)
  const red = new THREE.PointLight(0xff3a18, 0, 6, 1.2)
  // what the lit street throws back: lifts the facades the cone misses, so the whole place changes at once
  const bounce = new THREE.HemisphereLight(0xffffff, 0x6a4a30, 0)
  scene.add(spot, spot.target, spill, red, bounce)

  // The viewmodel has its own scene. Make it night there too: during a burst the hands go to silhouette.
  let key = null, fill = null
  // the source itself: a few overexposed centimetres at the palm, cut by whatever fingers are in front
  const core = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.ShaderMaterial({
    uniforms: { tone: { value: new THREE.Color() } },
    vertexShader: 'varying float facing; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); facing = abs(dot(normalize(normalMatrix * normal), normalize(p.xyz))); gl_Position = projectionMatrix * p; vec4 c = projectionMatrix * modelViewMatrix * vec4(0., 0., 0., 1.); gl_Position.z = c.z / c.w * gl_Position.w; }',
    fragmentShader: 'uniform vec3 tone; varying float facing; void main() { gl_FragColor = vec4(tone * pow(max(facing, 0.), 3.5), 1.); }',
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false
  }))
  core.visible = false
  // the hot spot on the palm: lights only the few centimetres around it
  const glow = new THREE.PointLight(0xffffff, 0, .34, 2)
  const steamMap = steamTexture()
  const steam = Array.from({ length: 6 }, (_, i) => {
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamMap, transparent: true, depthWrite: false, opacity: 0, fog: false, rotation: i * 2.3 }))
    puff.visible = false
    return puff
  })
  if (overlay) {
    for (const light of overlay.children) {
      // Hands in a blackout: a low cold fill, and one sodium lamp behind and to the side to rim them.
      if (light instanceof THREE.HemisphereLight) { light.color.set(0x8fa0c4); light.groundColor.set(0x33261d); light.intensity = .8; fill = light }
      else if (light instanceof THREE.DirectionalLight) { light.color.set(0xffb267); light.intensity = 2.2; light.position.set(-3, 1.6, -2.2); key = light }
    }
    overlay.environmentIntensity = .25
    overlay.add(glow, core, ...steam)
  }

  // Raindrops caught mid-air by the burst.
  const drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1), new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false
  }), DROPS)
  drops.frustumCulled = false
  for (let i = 0; i < DROPS; i++) {
    drops.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0))
    // a drop catches the flash or barely does, by how it happens to sit
    drops.setColorAt(i, new THREE.Color().setScalar(.35 + Math.random() ** 2 * 1.8))
  }
  drops.name = 'Frozen rain'
  drops.userData.skipDeckReflection = true

  // The spark's embers: real little bodies thrown from the palm, falling.
  const embers = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1), new THREE.MeshBasicMaterial({ fog: false }), EMBERS)
  embers.frustumCulled = false
  embers.userData.skipDeckReflection = true
  const motes = Array.from({ length: EMBERS }, () => ({ at: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, t: 1 }))
  for (let i = 0; i < EMBERS; i++) embers.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0))
  const shadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
    color: 0x000000, alphaMap: shadowTexture(), transparent: true, depthWrite: false, fog: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2
  }), SHADOWS)
  shadows.name = 'Burst shadows'
  shadows.frustumCulled = false
  shadows.userData.skipDeckReflection = true
  const none = new THREE.Matrix4().makeScale(0, 0, 0)
  for (let i = 0; i < SHADOWS; i++) shadows.setMatrixAt(i, none)
  scene.add(drops, embers, shadows)
  // drawn once behind the loading screen, so they must not be culled away there
  core.position.set(0, 0, -1)
  for (const node of [core, ...steam]) node.frustumCulled = false

  const foot = new THREE.Vector3(), lay = new THREE.Matrix4(), turn = new THREE.Quaternion(), upright = new THREE.Vector3(0, 1, 0), span = new THREE.Vector3()
  function cast(origin) {
    let n = 0
    for (const person of scene.getObjectByName?.('night crew')?.children || []) {
      let body = false
      person.traverse(node => { body ||= !!/** @type {any} */ (node).isSkinnedMesh })
      if (!body || !person.visible || n === SHADOWS) continue
      person.getWorldPosition(foot)
      const x = foot.x - origin.x, z = foot.z - origin.z, away = Math.hypot(x, z)
      if (away > 30) continue
      // thrown a little wider of the hand than a lamp would, so it shows beside the legs instead of behind them
      const length = THREE.MathUtils.clamp(1.4 + away * .25, 2, 4.5), aside = Math.atan2(x * 2.6, z), out = length / 2 - .35
      foot.set(foot.x + Math.sin(aside) * out, foot.y + .09, foot.z + Math.cos(aside) * out)
      shadows.setMatrixAt(n++, lay.compose(foot, turn.setFromAxisAngle(upright, aside), span.set(1.25, 1, length)))
    }
    for (let i = n; i < SHADOWS; i++) shadows.setMatrixAt(i, none)
    shadows.instanceMatrix.needsUpdate = true
  }

  const impact = createImpact(scene, overlay)
  const gather = new THREE.Vector3()
  let gutter = 0
  const gate = createFlashGate()
  let pending = null, shape = KINDS.other, peak = 0, reach = 30, hands = [], brightness = 1
  const queue = [], held = []
  const dir = new THREE.Vector3(), from = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3()
  const matrix = new THREE.Matrix4(), spin = new THREE.Quaternion(), size = new THREE.Vector3(), at = new THREE.Vector3()
  const mouth = new THREE.Vector3(), tone = new THREE.Color(), palm = new THREE.Vector3()
  const quat = new THREE.Quaternion(), UP = THREE.Object3D.DEFAULT_UP, tint = new THREE.Color()
  let exposure = 0, dimmed = 0
  let age = 9, level = 0, full = false, own = false, burn = 0, burnAt = -1, rain = 9, lastShadow = 0, frame = 0
  // Draw the invisible things once, so the first shot compiles nothing.
  let warm = 2

  function freeze() {
    side.crossVectors(dir, THREE.Object3D.DEFAULT_UP).normalize()
    up.crossVectors(side, dir)
    for (let i = 0; i < DROPS; i++) {
      const d = .9 + Math.random() ** 1.5 * 10
      const r = Math.sqrt(Math.random()) * .75 * d, a = Math.random() * Math.PI * 2
      at.copy(from).addScaledVector(dir, d).addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r)
      const w = .00065 + Math.random() ** 4 * .0012
      matrix.compose(at, spin, size.set(w, w * (12 + Math.random() ** 2 * 22), w))
      drops.setMatrixAt(i, matrix)
      const away = at.distanceTo(from)
      drops.setColorAt(i, tint.setScalar(Math.min(1.5, 5 / (1 + away * away * .45) + .08) * (.4 + Math.random())))
    }
    if (drops.instanceColor) drops.instanceColor.needsUpdate = true
    drops.instanceMatrix.needsUpdate = true
    rain = 0
  }

  function scatter() {
    for (const mote of motes) {
      mote.at.copy(mouth)
      mote.v.set(Math.random() - .5, Math.random() - .35, Math.random() - .5).multiplyScalar(2.2).addScaledVector(dir, .6 + Math.random() * 2.6)
      mote.life = .2 + Math.random() * .45
      mote.t = 0
    }
  }

  // Someone else's shot (5v5): a short flash from where they stand.
  function light({ e, local }, camera, renderer, now) {
    if (local) {
      camera.getWorldDirection(dir)
      // Aim a touch high so the near ground does not swallow the exposure.
      dir.y += .07
      dir.normalize()
      from.set(.3, -.17, -.3).applyMatrix4(camera.matrixWorld)
      mouth.copy(from)
      palm.copy(ember.palm[1])
      ember.side = 1
    } else {
      from.set(e.x, e.y, e.z)
      dir.set(e.tx - e.x, e.ty - e.y, e.tz - e.z).normalize()
      from.addScaledVector(dir, .8)
      mouth.copy(from)
    }
    const ok = gate(now)
    begin(KINDS.other, ok, local, KINDS.other.peak, KINDS.other.reach, [], 1, renderer, now, null)
  }

  // A burst from the player's own hand. The gate has already ruled on it.
  function release(shot, camera, renderer, now) {
    dir.copy(shot.dir).normalize()
    // a touch high: the facades to the roofline take it, the stones at your feet less
    dir.y += .07
    dir.normalize()
    at.copy(shot.origin)
    camera.worldToLocal(at)
    side.set(1, 0, 0).applyQuaternion(camera.quaternion)
    const hand = shot.big ? 0 : (at.length() > .3 ? at.x : side.dot(dir)) < -.05 ? -1 : 1
    ember.side = hand
    if (hand) palm.copy(ember.palm[hand < 0 ? 0 : 1])
    else palm.copy(ember.palm[0]).add(ember.palm[1]).multiplyScalar(.5)
    mouth.copy(palm).applyMatrix4(camera.matrixWorld)
    const tap = !shot.big && shot.range <= 12
    const kind = shot.big ? KINDS.big : tap ? KINDS.spark : KINDS.full
    // The source is the hand, held a little out to its side: what it hits casts shadow you can see.
    from.set((hand || .25) * 2.4, -.25, -.1).applyMatrix4(camera.matrixWorld)
    const strength = tap || shot.big ? 1 : THREE.MathUtils.clamp(shot.range / 28, .8, 1.35)
    // a held lance is tight and hot in the middle; a tap barely spills
    // the front everyone can see leaving the hand: a spark's is small and short
    impact.front(mouth, dir, tap ? .3 : shot.big ? .85 : kind === KINDS.full ? Math.max(.14, shot.cone * Math.PI / 180 * 1.8) : .4,
      tap ? shot.range : shot.big ? 24 : Math.min(30, shot.range), (shot.full ? 1 : .25) * (reduced ? .35 : 1) * (tap ? .5 : shot.big ? 1.25 : 1))
    if (shot.big && shot.full && !reduced) impact.ring(mouth)
    begin(kind, shot.full, true, kind.peak * strength, kind.reach || shot.range * 1.3, tap ? [] : hand ? [hand] : [-1, 1],
      shot.big ? .75 : tap ? 1 : THREE.MathUtils.clamp(.75 - shot.range / 90, .3, .6), renderer, now, camera)
    if (tap && shot.full) scatter()
  }

  function begin(kind, ok, local, power, far, wedges, core, renderer, now, camera) {
    shape = kind
    full = ok
    own = local
    age = frame = 0
    peak = power
    reach = far
    hands = wedges
    brightness = core
    spot.position.copy(from)
    spot.target.position.copy(from).addScaledVector(dir, 10)
    spot.target.updateMatrixWorld()
    spot.angle = reduced ? Math.min(.6, kind.angle) : kind.angle
    shadowFar = spot.distance = far * 1.15
    cookie.draw(reduced ? 1 : .35, hands, brightness)
    // tape answers the eye, not the arm
    retro.retroPos.value.copy(camera ? camera.position : from)
    retro.retroDir.value.copy(dir)
    if (full && !reduced && kind !== KINDS.spark) freeze()
    if (full && kind !== KINDS.spark) cast(from)
    burnAt = local && full && kind !== KINDS.spark ? .1 : -1
    // Redraw only the burst's shadow. Others keep their baked maps unless
    // the renderer already asked for them this frame. Weak beams reuse theirs.
    if (!full && now - lastShadow < .2) return
    lastShadow = now
    if (!renderer.shadowMap.needsUpdate) {
      scene.traverse(node => {
        if (node !== spot && node.isLight && node.castShadow && node.shadow.autoUpdate && node.shadow.map) {
          node.shadow.autoUpdate = false
          node.shadow.needsUpdate = false
          held.push(node)
        }
      })
      renderer.shadowMap.needsUpdate = true
    }
    spot.shadow.needsUpdate = true
  }

  function animate(dt) {
    const alive = age < shape.life
    // it rises inside the hand, holds a blink, then dies away
    const envelope = !alive ? 0 : age < HOLD ? 1 : Math.exp(-(age - HOLD) / shape.tau) * THREE.MathUtils.smoothstep(shape.life - age, 0, .12)
    level = envelope * (full ? 1 : .09) * (reduced ? .28 : 1)
    ramp(tone, age / shape.life)
    // the front: the first frame is only the hand; then the light runs out to its reach
    const run = reduced ? 1 : 1 - (1 - Math.min(1, age / TRAVEL)) ** 2.2
    const front = Math.min(16, reach) + (reach - Math.min(16, reach)) * run
    spot.distance = front * 1.15
    spot.color.copy(tone)
    spot.intensity = level * peak
    if (alive && age < .34 && !reduced) cookie.draw(.35 + .65 * THREE.MathUtils.smoothstep(age, 0, .24), hands, brightness)

    const flood = shape !== KINDS.spark
    spill.color.copy(tone)
    if (flood) {
      // on the first frame this is all there is: the stones at your feet and the rain
      spill.position.copy(from).addScaledVector(dir, frame === 0 ? 1.8 : Math.min(front * .6, 9))
      spill.position.y = from.y + .35
      spill.distance = 14
      spill.intensity = level * (own ? frame < 3 ? 3 : 1.4 : 6)
    } else {
      // a spark: a small warm pool around the hand and nothing more
      spill.position.copy(mouth).addScaledVector(dir, .5)
      spill.distance = 7
      spill.intensity = level * 9
    }

    // the hand is still moving: the source stays in it
    if (own && ember.side) palm.copy(ember.palm[ember.side < 0 ? 0 : 1])
    else if (own) palm.copy(ember.palm[0]).add(ember.palm[1]).multiplyScalar(.5)
    glow.color.copy(tone)
    glow.intensity = own ? level * (flood ? .016 : .006) : 0
    // just off the palm: the hot spot, falling off along the fingers
    glow.position.copy(palm)
    glow.position.x -= (ember.side || 0) * .03
    glow.position.z += .025
    core.visible = warm > 0 || (own && alive && level > .04)
    core.position.copy(palm)
    core.position.x -= (ember.side || 0) * .006
    core.position.z += .012
    core.scale.setScalar((flood ? .017 : .01) * (.6 + .4 * envelope) * (age < .045 ? 1.3 : 1))
    core.material.uniforms.tone.value.copy(tone).multiplyScalar(level * (flood ? age < .045 ? 9 : 4 : 3))
    if (own && ember.side === 0 && flood) {
      const blink = 1 - THREE.MathUtils.smoothstep(age, .05, .095)
      core.visible = warm > 0 || (alive && full && blink > 0)
      core.position.copy(palm)
      core.scale.setScalar(.011)
      core.material.uniforms.tone.value.copy(tone).multiplyScalar(16 * blink * (reduced ? .28 : 1))
    }
    const wall = flood ? level * (own ? shape === KINDS.big ? 1.6 : .8 : .4) : 0
    burstLight.burst.value.set(tone.r * wall, tone.g * wall, tone.b * wall, front)
    burstLight.burstAt.value.copy(from)
    // bounce light comes up off the lit stones: little of it falls back on them, so shadows there stay dark
    shadows.visible = full && envelope > .02
    shadows.material.opacity = .85 * THREE.MathUtils.smoothstep(envelope, .02, .3)
    bounce.color.copy(tone).multiplyScalar(.1)
    bounce.groundColor.copy(tone).multiply(spill.color.set(0xffc890))
    bounce.intensity = flood ? level * .28 : level * .12
    ember.flash = own ? envelope * (reduced ? .28 : 1) : 0

    for (const [i, puff] of steam.entries()) {
      const t = age - i * .025, on = own && full && t > 0 && age < .9 && !reduced
      puff.visible = on || warm > 0
      puff.material.opacity = 0
      if (!on) continue
      puff.position.copy(palm)
      puff.position.x += Math.sin(i * 2.6) * .05 + Math.sin(i + t * 3) * .012
      puff.position.y += .02 + t * (.09 + i * .012) + Math.cos(i * 1.7) * .03
      puff.position.z -= .06 + (i % 3) * .02
      puff.scale.setScalar(.07 + t * .2)
      puff.material.color.copy(tone).multiplyScalar(.15 + 1.2 * envelope)
      puff.material.opacity = (flood ? .3 : .14) * Math.min(1, t * 12) * Math.max(0, 1 - age / .9)
    }

    retro.retroPower.value = level * 1.2
    drops.visible = rain < FROZEN || warm > 0
    drops.material.color.copy(tone).lerp(spill.color.set(0xdfe6f2), .3).multiplyScalar(1.35)
    spill.color.copy(tone)
    drops.material.opacity = rain < FROZEN ? .85 * (1 - (rain / FROZEN) ** 4) * Math.min(1, envelope * 3) : 0

    let flying = warm > 0
    for (const [i, mote] of motes.entries()) {
      mote.t += dt
      const k = 1 - mote.t / mote.life
      if (k > 0) {
        flying = true
        mote.v.y -= 6 * dt
        mote.v.multiplyScalar(Math.exp(-2.2 * dt))
        mote.at.addScaledVector(mote.v, dt)
      }
      const r = k > 0 ? .0011 + .0014 * k : 0, speed = mote.v.length()
      quat.setFromUnitVectors(UP, at.copy(mote.v).divideScalar(speed || 1))
      matrix.compose(mote.at, quat, size.set(r, r * (1 + speed * 3.5), r))
      embers.setMatrixAt(i, matrix)
      embers.setColorAt(i, ramp(tone, 1 - Math.max(0, k) * .65).multiplyScalar(Math.max(0, k) * 2.2))
    }
    embers.visible = flying
    embers.instanceMatrix.needsUpdate = true
    if (embers.instanceColor) embers.instanceColor.needsUpdate = true
    // the eye keeps what the front had lit by the time it arrived
    if (burnAt >= 0 && age >= burnAt) { burn = reduced ? .08 : .25; burnAt = -1 }
  }

  return {
    fire(e, local) { if (queue.length < 24) queue.push({ e, local }) },
    get busy() { return !!pending || age < shape.life },
    burst({ origin, dir: aim, cone = TIERS.spark.cone, range = TIERS.spark.range, big = false }) {
      const ok = gate(performance.now() / 1000)
      // A refused burst never steals the frame from a full one.
      if (ok || !pending?.full)
        pending = { origin: { x: origin.x, y: origin.y, z: origin.z }, dir: { x: aim.x, y: aim.y, z: aim.z }, cone, range, big, full: ok }
      return ok
    },
    update(dt, camera, renderer) {
      for (const node of held) node.shadow.autoUpdate = true
      held.length = 0
      age += dt
      rain += dt
      frame++
      gutter = Math.max(0, gutter - dt)
      const glowK = Math.min(1, ember.charge / TIERS.full.min)
      red.position.copy(ember.at).applyMatrix4(camera.matrixWorld)
      red.intensity = 6 * glowK
      red.distance = 2 + 4 * glowK
      ember.charge = 0
      if (pending) {
        release(pending, camera, renderer, performance.now() / 1000)
        pending = null
        queue.length = 0
      } else if (queue.length) {
        const now = performance.now() / 1000
        // Own shot wins the one spotlight, then the nearest other.
        const mine = queue.find(q => q.local)
        const distance = q => (q.e.x - camera.position.x) ** 2 + (q.e.z - camera.position.z) ** 2
        if (mine) light(mine, camera, renderer, now)
        else if (!own || age > shape.life) light(queue.sort((a, b) => distance(a) - distance(b))[0], camera, renderer, now)
        queue.length = 0
      }
      // draw the burst's shadow once at load, so no map or depth program is made on the first shot
      if (warm && renderer?.shadowMap) spot.shadow.needsUpdate = renderer.shadowMap.needsUpdate = true
      animate(dt)
      impact.update(dt, camera, own && ember.side ? palm : ember.palm[1], ember.palm[0])
      if (warm || dt === 0) impact.warm()
      // One burst's worth of everything, drawn behind the loading screen (render.warm draws at dt 0),
      // so nothing compiles or uploads on the first shot.
      if (warm || dt === 0) {
        core.visible = drops.visible = embers.visible = shadows.visible = true
        for (const puff of steam) puff.visible = true
      }
      // After your own burst the night is blacker than before, then the street comes back over a second.
      const dark = own && full && (shape === KINDS.full || shape === KINDS.big) && !reduced
        ? THREE.MathUtils.smoothstep(age, .22, .4) * (1 - THREE.MathUtils.smoothstep(age, .45, 1.1)) : 0
      if (renderer?.toneMappingExposure) {
        // someone else may set the exposure (a new map): take theirs as the base
        if (renderer.toneMappingExposure !== dimmed) exposure = renderer.toneMappingExposure
        const flicker = gutter * (.3 + .12 * Math.sin(gutter * 41) * Math.sin(gutter * 17))
        renderer.toneMappingExposure = dimmed = exposure * (1 - .2 * dark - flicker)
      }
      // The sodium rim gives way as the hand fills with light, and the flash leaves the hands in silhouette.
      if (key) key.intensity = (2.2 - 1.4 * glowK) * (1 - .3 * ember.flash)
      if (fill) fill.intensity = .8 * (1 + 1.2 * ember.flash)
      if (warm) warm--
    },
    // The world's answers (campaign.js calls these).
    struck(x, z, big) { impact.struck(x, z, gather.copy(from), big) },
    glint: impact.glint,
    shield(on) { impact.guard(on) },
    blocked() { impact.blocked() },
    caught(at) { impact.caught(gather.set(at.x, at.y, at.z)) },
    gutter(seconds = 1) { gutter = Math.min(1, Math.max(gutter, seconds)) },
    imprint() {
      const value = burn
      burn = 0
      return value
    },
    reset() {
      burstLight.burst.value.set(0, 0, 0, 0)
      queue.length = 0
      pending = null
      ember.charge = ember.flash = 0
      age = rain = 9
      burnAt = -1
      drops.visible = embers.visible = shadows.visible = false
      impact.reset()
      gutter = 0
      burn = red.intensity = spot.intensity = spill.intensity = glow.intensity = retro.retroPower.value = 0
      for (const mote of motes) mote.life = 0
      for (const puff of steam) puff.visible = false
    }
  }
}
