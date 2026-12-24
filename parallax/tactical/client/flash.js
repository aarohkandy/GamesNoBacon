// BLACKOUT's light, thrown by hand in heavy rain. The palm goes white for two frames, then the light leaves it:
// a tongue of flame (impact.js) flies to whoever it was thrown at, carrying a lamp that lights the wet ground and
// walls as it passes, and a front runs down the street with it at THROW_SPEED over stone, walls, people and the
// falling rain, casting shadows. Behind it the light dies from warm white to amber. Then the dark is darker.
// fire(e, local): e = shot event {id,team,gun,hit,x,y,z,tx,ty,tz}
// burst({origin,dir,cone,range,big}): the bare-hand flash (light-events.js). cone = degrees half-angle,
//   origin/dir in world space. Returns false when the 3/s gate refused it (dim, but it still hits).
// flight(x, y, z): crew.js says whom the burst just fired will reach; the light flies there.
// ember: the hand rig writes the gather and both palms here (camera space) every frame, and reads
//   ember.flash (0..1, the palm's white), ember.side (-1 left, 1 right, 0 both), ember.hang and ember.boost.
//   ember.still = seconds: the rain stops and hangs lit round the raised hand, falling when it runs out. Unlike
//   ember.hang it gathers nothing in the fist. flight(x, y, z, seconds): seconds >= 1 is the one slow throw.
// update(dt, camera, renderer): call once per frame before the world draw.
// imprint(): afterimage strength (0..1) for this frame's picture, else 0.
// retroShader(shader, maskGLSL): make part of a material retroreflective.
// Lights stay in the scene at intensity 0, so programs never recompile.
import * as THREE from 'three'
import { createImpact, flightTime, inPalm, SHELL, shellUniforms, THROW_SPEED } from './impact.js'
import { TIERS } from './light-events.js'
import { clearPath } from '../shared/physics.js'

export { flightTime, THROW_SPEED } from './impact.js'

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

// The front, inside three's own lights: a spot whose decay is negative is a thrown light, not a lamp. Its distance
// is how far the front has run and -decay how far it can reach, so every lit material sweeps with no new uniform.
const SPOT = 'light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );'
const chunk = THREE.ShaderChunk.lights_pars_begin
if (!chunk.includes('burstShell') && chunk.includes(SPOT)) THREE.ShaderChunk.lights_pars_begin = SHELL + chunk.replace(SPOT, `if ( spotLight.decay < 0.0 ) {
				// a little from above, or a flash at hand height would only graze the stones it sweeps
				light.direction = normalize( light.direction + 0.45 * ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
				float passed = ( spotLight.distance - lightDistance ) / ${THROW_SPEED.toFixed(1)};
				// warm white at the front, amber in what has been lit a while
				light.color *= burstShell( lightDistance, spotLight.distance, - spotLight.decay )
					* mix( vec3( 1.0 ), vec3( 1.0, 0.52, 0.2 ), smoothstep( 0.06, 0.35, passed ) );
				#ifdef BURST_PEOPLE
				// people stand close and wear black: at the walls' exposure they would come out chalk
				light.color *= 0.42;
				#endif
			} else {
				${SPOT}
				#ifdef BURST_PEOPLE
				// the hand's lamp held on somebody (a lock, a raised palm) is several times what a face can show
				if ( abs( spotLight.decay - handDecay ) < 0.002 ) light.color *= handOnPeople;
				#endif
			}`)

export const ember = {
  // hang: seconds the rain stands still before the big one. boost: a caught flame in the fist. tape: its blaze.
  // guard: how far a palm is raised as a shield, 0..1.
  // still: seconds the raised hand holds the rain (ferry.js): no light of its own.
  hang: 0, boost: 0, tape: 0, guard: 0, still: 0,
  // the hand that threw, by hand: warm = its light from inside (models.js), turn = it shows you its palm
  warm: [0, 0], turn: [0, 0],
  charge: 0, at: new THREE.Vector3(.17, -.14, -.5), flash: 0, side: 1,
  // Lock and go, by hand (left, right): how far along, and at what. kick: that hand has just thrown.
  lock: [0, 0], aim: [{ yaw: 0, pitch: 0 }, { yaw: 0, pitch: 0 }], kick: [0, 0],
  palm: [new THREE.Vector3(-.17, -.14, -.55), new THREE.Vector3(.17, -.14, -.55)]
}

/** How bright a fist is after `charge` seconds: a clear step up at .8 s and again at 1.5 s, each with a swell. */
export function gathered(charge) {
  if (!(charge > 0)) return 0
  const swell = at => charge >= at ? .14 * Math.exp(-(charge - at) / .18) : 0
  const { lance, full } = TIERS
  const base = charge < lance.min ? .1 + .22 * charge / lance.min
    : charge < full.min ? .55 + .08 * (charge - lance.min) / (full.min - lance.min) : .9
  return Math.min(1, base + swell(lance.min) + swell(full.min))
}

// Tape returns light to its source: it only blazes for a flash fired from near the viewer.
export const retro = {
  retroPos: { value: new THREE.Vector3() },
  retroDir: { value: new THREE.Vector3(0, 0, -1) },
  retroPower: { value: 0 },
  retroRoll: { value: 0 }, // how much of a throw is still on a surface, for the roll-off
  // the hand's steady lamp, told apart by its falloff, and how much of it people take
  handDecay: { value: 0 },
  handOnPeople: { value: 1 }
}

// While a burst is on (k 0..1), very bright surfaces roll off instead of clipping to white, hue kept:
// linear light above a knee approaches knee + room. The knee sits above what the lamps leave on a surface, so a
// throw never takes light away from anything. Appended once per material, after everything else.
export const shoulder = (k, knee, room) => `
  #ifndef BURST_SHOULDER
  #define BURST_SHOULDER
  {
    float kneeAt = ${knee} * 1.3 + .08, roomAt = ${room} * .7 + .08;
    float hot = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b));
    float over = max(hot - kneeAt, 0.);
    gl_FragColor.rgb *= mix(1., (min(hot, kneeAt) + over / (1. + over / roomAt)) / max(hot, 1e-4), clamp((${k}) * 30., 0., 1.));
  }
  #endif
  #include <fog_fragment>`

// maskGLSL: a float expression (0..1) selecting the tape fragments of the material.
export function retroShader(shader, maskGLSL = '1.0') {
  Object.assign(shader.uniforms, retro)
  shader.vertexShader = 'varying vec3 vRetroPos;\n' + shader.vertexShader.replace('#include <project_vertex>',
    '#include <project_vertex>\nvRetroPos = (modelMatrix * vec4(transformed, 1.0)).xyz;')
  shader.fragmentShader = '#define BURST_PEOPLE\nuniform vec3 retroPos, retroDir;\nuniform float retroPower, retroRoll, handDecay, handOnPeople;\nvarying vec3 vRetroPos;\n' +
    shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    {
      vec3 toFlash = retroPos - vRetroPos;
      float away = length(toFlash);
      vec3 ray = toFlash / max(away, .001);
      float cone = smoothstep(.68, .88, dot(-ray, retroDir));
      float back = smoothstep(.95, .992, dot(ray, normalize(cameraPosition - vRetroPos)));
      totalEmissiveRadiance += (diffuseColor.rgb * 7.0 + .6) * (${maskGLSL}) * retroPower * cone * back * .08 * clamp(1.4 - away / 45., 0., 1.);
    }`)
  // faces and coats keep their texture at the peak
  shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', shoulder('clamp(retroRoll, 0., 1.)', '.13', '.22'))
}

// How each throw looks: seconds its light lasts, its strength, half-angle (radians), how far it runs (m), and
// what it leaves on every wall around (burstLight: no shadow, no cone).
const KINDS = {
  spark: { life: .8, peak: 22, angle: .45, reach: 12, after: .05 },
  lance: { life: 1.2, peak: 18, angle: .17, reach: 46, after: .02 },
  full: { life: 1.35, peak: 80, angle: .92, reach: 32, after: .3 },
  big: { life: 1.5, peak: 62, angle: 1.25, reach: 30, after: 1.1 },
  other: { life: 1, peak: 30, angle: .6, reach: 24, after: .1 },
  // one tongue of light that takes its time (ferry.js): no flash down the street, the travelling lamp does it
  slow: { life: 2, peak: 5, angle: .3, reach: 12, after: .02, slow: true }
}
// How bright the one being locked is lit, at the moment before the strike (illuminance, whatever the distance).
const LOCK_LIGHT = 9
// A palm held up: metres its light reaches, how it falls off, candela.
const PALM = { reach: 13, decay: 1.21, power: 22 }
// A throw reads in Needle Lane because the lane is dark round it: the light goes by over the wet stones. In a lit
// street the same light drowns, so there the rest goes down while it flies, the flash down the street is held back,
// and its own lamp burns harder and closer to the ground. 0 = as it is (Needle Lane, and anywhere not named), 1 = all.
const STREET = { 'south-quay': 1, 'orchid-row': 1, concourse: 1, 'port-meridian': .8, turbine: .7, 'relay-club': .7 }
// linear colour of the light as it dies: warm white, amber, ember
const RAMP = [[0, 1, .76, .5], [.35, 1, .66, .36], [.7, 1, .5, .2], [1, .75, .22, .05]]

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
  function draw(open, hands, core, ink = 0) {
    const key = open.toFixed(2) + hands.join() + core + ink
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
      // the ground at your feet gets a little less: the heel of the hand is in the way
      const heel = g.createLinearGradient(0, c, 0, N)
      heel.addColorStop(0, 'rgba(0,0,0,0)')
      heel.addColorStop(.18, 'rgba(0,0,0,.2)')
      heel.addColorStop(1, 'rgba(0,0,0,.35)')
      g.fillStyle = heel
      g.fillRect(0, c, N, c)
      g.filter = 'blur(2px)'
      g.fillStyle = `rgba(0,0,0,${ink || (hands.length > 1 ? .55 : .68)})`
      // the fan stands on the hand, low in the beam, so the shadows cross the ground and the walls, not the sky
      const root = N * .84
      for (const hand of hands) for (const [deg, size] of WEDGES) {
        // curled: every finger lies across the middle. open: they stand well apart.
        const a = (90 + (deg - 90) * (.2 + .8 * open) * (hands.length > 1 ? .8 : 1)) * Math.PI / 180
        const x = c + (hands.length > 1 ? hand * N * .12 : 0)
        const ux = Math.cos(a) * (hand > 0 ? 1 : -1), uy = -Math.sin(a)
        const from = N * (.015 + .08 * open), to = N, near = N * (.075 - .05 * open) * size, far = N * .085 * size
        g.beginPath()
        g.moveTo(x + ux * from - uy * near, root + uy * from + ux * near)
        g.lineTo(x + ux * to - uy * far, root + uy * to + ux * far)
        g.lineTo(x + ux * to + uy * far, root + uy * to - ux * far)
        g.lineTo(x + ux * from + uy * near, root + uy * from - ux * near)
        g.fill()
      }
    }
    texture.needsUpdate = true
  }
  draw(1, [], 1)
  return { texture, draw }
}

// The burst as walls feel it, read by lampLit() in blackout-light.js: rgb = colour * strength,
// w = how far the front has run, and where it started. It also rolls bright walls off before they clip.
export const burstLight = { burst: { value: new THREE.Vector4() }, burstAt: { value: new THREE.Vector3() } }

export function createFlash(scene, overlay) {
  const cookie = createCookie()
  const spot = new THREE.SpotLight(0xffffff, 0, 55, .9, .4, -40)
  spot.castShadow = true
  spot.map = cookie.texture
  spot.shadow.mapSize.set(1024, 1024)
  spot.shadow.camera.near = .25
  spot.shadow.bias = -.0004
  spot.shadow.normalBias = .03
  spot.shadow.autoUpdate = false
  spot.shadow.needsUpdate = true
  const shadowMatrices = spot.shadow.updateMatrices.bind(spot.shadow)
  let shadowFar = 45
  spot.shadow.updateMatrices = light => {
    const lamp = /** @type {THREE.SpotLight} */ (light), front = lamp.distance
    lamp.distance = shadowFar
    shadowMatrices(lamp)
    lamp.distance = front
  }
  // the palm's own white for two frames, and then the lamp that travels with what was thrown
  const spill = new THREE.PointLight(0xffe6c2, 0, 8, 2)
  // the gather in the fist, on the wet stones below and whatever is near
  const hold = new THREE.PointLight(0xff9a44, 0, 6, 1.4)
  scene.add(spot, spot.target, spill, hold)

  // The viewmodel has its own scene. Make it night there too: during a burst the hands go to silhouette.
  let key = null, fill = null
  // the source itself: a few overexposed centimetres, cut by whatever fingers are in front
  const core = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.ShaderMaterial({
    uniforms: { tone: { value: new THREE.Color() } },
    vertexShader: 'varying float facing; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); facing = abs(dot(normalize(normalMatrix * normal), normalize(p.xyz))); gl_Position = projectionMatrix * p; vec4 c = projectionMatrix * modelViewMatrix * vec4(0., 0., 0., 1.); gl_Position.z = c.z / c.w * gl_Position.w; }',
    fragmentShader: 'uniform vec3 tone; varying float facing; void main() { gl_FragColor = vec4(tone * pow(max(facing, 0.), 3.5), 1.); }',
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false
  }))
  // the hot spot on the palm: lights only the few centimetres around it
  const glow = new THREE.PointLight(0xffffff, 0, .34, 2)
  if (overlay) {
    for (const light of overlay.children) {
      // Hands in a blackout: a low cold fill, and one sodium lamp behind and to the side to rim them.
      if (light instanceof THREE.HemisphereLight) { light.color.set(0x8fa0c4); light.groundColor.set(0x33261d); light.intensity = .8; fill = light }
      else if (light instanceof THREE.DirectionalLight) { light.color.set(0xffb267); light.intensity = 2.2; light.position.set(-3, 1.6, -2.2); key = light }
    }
    overlay.environmentIntensity = .25
    overlay.add(glow, core)
  }
  // drawn once behind the loading screen, so it must not be culled away there
  core.position.set(0, 0, -1)
  core.frustumCulled = false

  const impact = createImpact(scene)
  const eye = new THREE.Vector3()
  let gutter = 0
  const gate = createFlashGate()
  let pending = null, shape = KINDS.other, hands = [], brightness = 1, side = 1
  // whom crew.js says this throw reaches, and the flight that carries the lamp
  let aimed = [], carrier = null
  // how much this place needs of STREET
  let street = 0
  const queue = [], held = []
  const dir = new THREE.Vector3(), from = new THREE.Vector3(), at = new THREE.Vector3(), aside = new THREE.Vector3()
  const mouth = new THREE.Vector3(), tone = new THREE.Color(), palm = new THREE.Vector3()
  let exposure = 0, dimmed = 0
  let guarding = false, struckPalm = 0, slam = false, drawn = 0, lockK = 0, lockHand = 1
  let age = 9, level = 0, full = false, own = false, burn = 0, burnAt = -1, lastShadow = 0
  // Draw the invisible things once, so the first shot compiles nothing.
  let warm = 2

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
    side = local ? 1 : 0
    carrier = null
    begin(KINDS.other, ok, local, [], 1, renderer, now, null)
  }

  // A burst from the player's own hand. The gate has already ruled on it.
  function release(shot, camera, renderer, now) {
    dir.copy(shot.dir).normalize()
    // a touch high: the facades to the roofline take it, the stones at your feet less. A lance a touch low
    // instead, so its beam draws a long bright line down the street.
    dir.y += shot.cone > 5 && shot.range > 12 && !shot.big ? -.04 : .05
    dir.normalize()
    at.copy(shot.origin)
    camera.worldToLocal(at)
    aside.set(1, 0, 0).applyQuaternion(camera.quaternion)
    const hand = shot.big ? 0 : (at.length() > .3 ? at.x : aside.dot(dir)) < -.05 ? -1 : 1
    ember.side = side = hand
    if (hand) palm.copy(ember.palm[hand < 0 ? 0 : 1])
    else palm.copy(ember.palm[0]).add(ember.palm[1]).multiplyScalar(.5)
    mouth.copy(palm).applyMatrix4(camera.matrixWorld)
    const kind = aimed.some(p => p.seconds >= 1) ? KINDS.slow : shot.big ? KINDS.big : shot.range <= 12 ? KINDS.spark : shot.cone <= 5 ? KINDS.full : KINDS.lance
    if (shot.big && shot.full && !reduced) impact.ring(mouth)
    carrier = launch(hand, kind, camera)
    ember.hang = 0
    if (hand <= 0) ember.kick[0] = 1
    if (hand >= 0) ember.kick[1] = 1
    begin(kind, shot.full, true, kind === KINDS.spark || kind === KINDS.lance ? [] : hand ? [hand] : [-1, 1],
      kind === KINDS.big ? .75 : kind === KINDS.full || kind === KINDS.slow ? .45 : 1, renderer, now, camera)
  }

  // Out of the palm and away: to whoever it reaches (the three nearest), else as far as the street is open.
  function launch(hand, kind, camera) {
    // a slow one goes to that alone
    const timed = aimed.find(p => p.seconds)
    // where the palm is seen, not where it is: the hands have their own lens
    if (!kind.slow) inPalm(palm, camera, mouth)
    let ends = (kind.slow ? aimed.filter(p => p.seconds >= 1).slice(0, 1) : aimed).map(p => new THREE.Vector3(p.x, p.y, p.z))
      .sort((a, b) => a.distanceToSquared(mouth) - b.distanceToSquared(mouth)).slice(0, 3)
    aimed = []
    if (!ends.length) {
      let far = Math.min(kind.reach, 22)
      while (far > 2 && !clearPath(mouth.x, mouth.z, mouth.x + dir.x * far, mouth.z + dir.z * far, .1)) far -= .5
      const end = mouth.clone().addScaledVector(dir, far)
      end.y = Math.max(.15, end.y)
      ends = [end]
    }
    const bend = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).multiplyScalar(hand)
    // both hands threw: one leaves each palm
    if (!hand && !kind.slow && ends.length === 1) ends = [ends[0], ends[0]]
    return impact.throwTo(ends.map((to, i) => ({ from: mouth, to, bend, hand: kind.slow ? -1 : hand ? (hand < 0 ? 0 : 1) : i % 2,
      seconds: timed?.seconds || flightTime(Math.hypot(to.x - camera.position.x, to.z - camera.position.z)) })))
  }

  // The source starts in the hand and swings out to its side, so what stands in the street throws a moving shadow.
  function swing(camera) {
    const out = reduced ? 1 : THREE.MathUtils.smoothstep(age, 0, .28)
    from.set((side || .15) * (.3 + 1.5 * out), -.2 - .1 * out, -.35).applyMatrix4(camera.matrixWorld)
    point()
  }
  function point() {
    spot.position.copy(from)
    spot.target.position.copy(from).addScaledVector(dir, 10)
    spot.target.updateMatrixWorld()
  }

  // Redraw only the burst's shadow. Others keep their baked maps unless the renderer already asked for them.
  function shadow(renderer) {
    if (!renderer?.shadowMap) return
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

  function begin(kind, ok, local, wedges, core, renderer, now, camera) {
    shape = kind
    full = ok
    own = local
    age = 0
    lockK = 0
    hands = wedges
    brightness = core
    spot.angle = reduced ? Math.min(.6, kind.angle) : kind.angle
    spot.decay = -kind.reach
    shadowFar = kind.reach * 1.1
    if (camera) swing(camera)
    else point()
    cookie.draw(reduced ? 1 : .35, hands, brightness)
    // tape answers the eye, not the arm
    retro.retroPos.value.copy(camera ? camera.position : from)
    retro.retroDir.value.copy(dir)
    burnAt = local && full && kind !== KINDS.spark && !kind.slow ? .1 : -1
    if (!full && now - lastShadow < .2) return
    lastShadow = now
    shadow(renderer)
  }

  // how far the street is down while the light is in the air (it starts as the light leaves the palm)
  const under = () => own && full && !reduced && !shape.slow ? street * THREE.MathUtils.smoothstep(age, .08, .2) * (1 - THREE.MathUtils.smoothstep(age, .55, 1.1)) : 0

  function animate(dt, camera, renderer) {
    const alive = age < shape.life
    const gain = (full ? 1 : .12) * (reduced ? .3 : 1)
    // Its shape in time is in the shader, from how far the front has run; the amber too.
    spot.distance = Math.max(.01, age * THROW_SPEED)
    ramp(spot.color, 0)
    ramp(tone, age / shape.life)
    // A lance is a flash first: everything in front for a tenth of a second, then the light draws into the beam.
    if (shape === KINDS.lance && alive) spot.angle = reduced ? .6 : THREE.MathUtils.lerp(.55, shape.angle, THREE.MathUtils.smoothstep(age, .13, .3))
    const lit = own && alive && !reduced ? street : 0
    spot.intensity = alive ? shape.peak * gain * (1 - .65 * lit) : 0
    if (alive && own && age > 0 && age < .3 && !reduced) {
      swing(camera)
      cookie.draw(.35 + .65 * THREE.MathUtils.smoothstep(age, 0, .24), hands, brightness)
      if (full && shape !== KINDS.spark) shadow(renderer)
    }
    // The raised palm: the same lamp, burning steadily just beyond the hand. The fingers' shadows lie on whatever
    // stands in front, whoever comes throws a shadow away from you, and a lamp broken on it flares.
    ember.guard = THREE.MathUtils.clamp(ember.guard + dt / (guarding ? .14 : -.2), 0, 1)
    struckPalm = Math.max(0, struckPalm - dt / .6)
    if (slam) {
      // the lamp breaks in front of the two palms, where it was going
      slam = false
      camera.getWorldDirection(at)
      camera.getWorldPosition(eye).addScaledVector(at, .62).y -= .1
      impact.blocked(eye, at)
    }
    // Lock and go: what leaves the resting palm already finds the one it is about to strike, through the fingers,
    // and is brightest on them just before it goes.
    const locking = Math.max(ember.lock[0], ember.lock[1])
    if (locking > 0) lockHand = ember.lock[0] > ember.lock[1] ? 0 : 1
    lockK = locking > 0 ? locking : Math.max(0, lockK - dt * 6)
    if (!alive && lockK > 0) {
      const aim = ember.aim[lockHand], pitch = aim.pitch + camera.rotation.x
      // the target's aim is at 1.2 m up, so its pitch says how far off they stand
      const away = pitch < -.01 ? THREE.MathUtils.clamp((camera.position.y - 1.2) / Math.tan(-pitch), 2.5, 24) : 9
      at.set(Math.tan(aim.yaw), Math.tan(aim.pitch) / Math.cos(aim.yaw), -1)
        .multiplyScalar(away * Math.cos(aim.yaw)).applyMatrix4(camera.matrixWorld)
      // low and out to the hand's side: light from below shapes a face and stands shadows up the wall behind
      from.copy(ember.palm[lockHand])
      from.x += lockHand ? .34 : -.34
      from.y -= .16
      from.applyMatrix4(camera.matrixWorld)
      dir.copy(at).sub(from)
      const far = dir.length()
      dir.normalize()
      point()
      // no hand in this mask: its fingers drew a fan of rays on the wall behind whoever is locked
      cookie.draw(.9, [], 0)
      spot.angle = THREE.MathUtils.clamp(Math.atan(1.2 / far), .08, .62)
      retro.handDecay.value = spot.decay = 1.41
      retro.handOnPeople.value = .32
      spot.distance = shadowFar = far * 2.6
      spot.color.setRGB(1, .55 + .14 * lockK, .27 + .16 * lockK)
      // (eased off for someone close, or they come out chalk)
      spot.intensity = LOCK_LIGHT * far ** 1.4 * Math.min(1, far / 4.5) * (.04 + .96 * lockK * lockK) * (reduced ? .5 : 1)
      if (drawn++ % 2 === 0) shadow(renderer)
    } else if (!alive && ember.guard > 0) {
      const k = ember.guard * ember.guard * (3 - 2 * ember.guard)
      camera.getWorldDirection(dir)
      from.copy(ember.palm[0]).applyMatrix4(camera.matrixWorld).addScaledVector(dir, .14)
      point()
      cookie.draw(.9, [-1], 1)
      spot.angle = .92
      retro.handDecay.value = spot.decay = PALM.decay
      retro.handOnPeople.value = .35
      spot.distance = shadowFar = PALM.reach
      spot.color.setRGB(1, .7, .4)
      spot.intensity = k * PALM.power * (1 + (reduced ? .8 : 4) * struckPalm * struckPalm)
      if (drawn++ % 2 === 0) shadow(renderer)
    } else drawn = 0
    // the palm: white hot for a frame or two, gone by a tenth of a second
    level = !alive ? 0 : gain * (age < .05 ? 1 : Math.exp(-(age - .05) / .025)) * (shape.slow ? .3 : 1)
    // what the street remembers for a moment (lampLit reads this, and rolls bright walls off by it)
    const after = alive ? Math.exp(-Math.max(0, age - .1) / .35) * gain * shape.after : 0
    burstLight.burst.value.set(tone.r * after, tone.g * after, tone.b * after, age * THROW_SPEED)
    burstLight.burstAt.value.copy(from)

    // the hand is still moving: the source stays in it
    if (own && ember.side) palm.copy(ember.palm[ember.side < 0 ? 0 : 1])
    else if (own) palm.copy(ember.palm[0]).add(ember.palm[1]).multiplyScalar(.5)
    spill.position.copy(mouth).addScaledVector(dir, .5)
    spill.distance = shape === KINDS.spark ? 5 : 8
    spill.intensity = level * (own ? shape === KINDS.spark ? 6 : 14 : 30)
    spill.color.setHex(0xffe6c2)
    spill.decay = 2
    // Then it travels: a lamp in the flying light, and where it lands a hard bloom that dies in a third of a second.
    // (by the throw's own age: a tongue that has gone out stops counting, and its lamp stayed for good)
    const since = !carrier ? 9 : (shape.slow ? carrier.t : age) - carrier.seconds
    if (own && since < (shape.slow ? .5 : .7)) {
      spill.position.copy(carrier.head)
      // (short of them and a little above, so it is their front and the ground before them that take it)
      if (since >= 0) spill.position.lerp(camera.position, Math.min(.3, .8 / Math.max(1, spill.position.distanceTo(camera.position))))
      // (the slow one hangs its lamp a little under itself, close over the wet stones)
      spill.position.y += since < 0 ? shape.slow ? -.3 * Math.sin(Math.PI * carrier.t / carrier.seconds) : 0 : .3
      // close over the stones while it flies, so there is a pool that moves
      if (since < 0 && !shape.slow) spill.position.y += (.55 - spill.position.y) * .8 * lit
      spill.color.setRGB(1, .6, .27)
      spill.distance = shape.slow ? 12 : 10
      spill.decay = 1.6
      // (still in the palm it is a third as strong, or the stones at your feet go white)
      const leaving = shape.slow ? 1 : .35 + .65 * THREE.MathUtils.smoothstep(carrier.t, carrier.hold, carrier.hold + .1)
      const power = (since < 0 ? (shape.slow ? 34 : 24) * Math.min(1, .3 + carrier.t / .15) * leaving : shape.slow ? 34 * Math.exp(-since / .3) : 24 * Math.exp(-since / .24)) * (1 + (since < 0 && !shape.slow ? 2.2 : 0) * lit)
      spill.intensity = Math.max(spill.intensity, power * (full ? 1 : .35) * (reduced ? .4 : 1))
    }

    // The gather: a hot core in the fist that only shows between the fingers, its light on sleeve and stones.
    const fist = Math.max(gathered(ember.charge), ember.boost * .9, ember.hang > 0 ? 1 : 0, lockK * .85)
    // The hand that threw: warm from inside at once, full as the light leaves, cold again half a second later.
    const heat = !own || age > .8 ? 0 : (age < .1 ? .7 + 3 * age : age < .2 ? 1 : Math.max(0, 1 - (age - .2) / .55) ** 1.1) *
      (full ? 1 : .5) * (reduced ? .4 : 1) / (1 - .45 * under())
    for (let i = 0; i < 2; i++) {
      const its = !side || (side < 0) === (i === 0)
      ember.warm[i] = its ? heat : 0
      ember.turn[i] = its && own && !shape.slow && age < .3 ? 1 : 0
    }
    // (a new gather takes its fist back)
    const bright = heat > .01 && !(ember.charge > 0)
    if (bright) {
      glow.color.setRGB(1, .45, .14)
      // from the far side of the hand: the edges glow, warm
      glow.intensity = heat * .012
      glow.position.copy(palm)
      glow.position.z -= .05
    } else {
      glow.color.setRGB(1, .62, .28)
      glow.intensity = fist * fist * .0016
      glow.position.copy(ember.at)
      // deep in the fist, so the fingers hide all but what leaks between them
      core.position.copy(ember.at)
      core.position.z -= .016
      core.scale.setScalar(.0024 + .0028 * fist)
      core.material.uniforms.tone.value.setRGB(1, .66, .3).multiplyScalar(2.2 * fist)
    }
    // an open hand holds no object: the light is on the skin, nothing with an edge
    core.visible = !bright && fist > .02 && (ember.charge > 0 || ember.hang > 0)
    // and the light itself starts in the palm, before it goes
    const inHand = own && !shape.slow && !reduced && age > .06 && age < .2 ? Math.min(1, (age - .06) / .05, (.2 - age) / .08) : 0
    if (inHand > 0) {
      core.visible = true
      core.position.copy(palm)
      core.scale.setScalar(.007 + .005 * Math.min(1, age / .12))
      core.material.uniforms.tone.value.setRGB(1, .45, .12).multiplyScalar(1.15 * inHand)
    }
    if (!bright && ember.guard > fist) { // from the far side of the hand: its edges glow, its back stays dark
      glow.position.copy(ember.palm[0])
      // struck, it sits between the two hands and both catch it
      if (struckPalm > 0) glow.position.lerp(ember.palm[1], .5)
      glow.position.z -= .05
      glow.intensity = ember.guard * (.012 + .2 * struckPalm * struckPalm)
    }

    ember.flash = own ? level : 0
    retro.retroRoll.value = alive ? Math.exp(-Math.max(0, age - .15) / .5) * gain : 0
    // tape blazes as the light leaves, and again for whoever it reaches late
    retro.retroPower.value = Math.max(level * 1.2, ember.tape)
    // the eye keeps what the palm did
    if (burnAt >= 0 && age >= burnAt) { burn = reduced ? .05 : .16; burnAt = -1 }

    // The rain that is already in the air: lit where the band is, and near a gathering fist.
    const u = shellUniforms
    u.shellAt.value.copy(from)
    u.shellDir.value.copy(dir)
    u.shell.value.set(age * THROW_SPEED, shape.reach, Math.cos(spot.angle), alive ? gain * (shape === KINDS.spark ? .6 : 1) : 0)
    u.handAt.value.copy(ember.at).applyMatrix4(camera.matrixWorld)
    u.handK.value = fist
    if (ember.guard > fist) {
      u.handAt.value.copy(from)
      u.handK.value = ember.guard
    }
    hold.position.copy(u.handAt.value)
    hold.intensity = fist * fist * 8
    hold.distance = 2 + 4.5 * fist
  }

  return {
    fire(e, local) { if (queue.length < 24) queue.push({ e, local }) },
    street(id) { street = STREET[id] ?? 0 },
    flight(x, y, z, seconds = 0) { if (aimed.length < 8) aimed.push({ x, y, z, seconds }) },
    get busy() { return !!pending || age < shape.life },
    burst({ origin, dir: toward, cone = TIERS.spark.cone, range = TIERS.spark.range, big = false }) {
      const ok = gate(performance.now() / 1000)
      // A refused burst never steals the frame from a full one.
      if (ok || !pending?.full) {
        pending = { origin: { x: origin.x, y: origin.y, z: origin.z }, dir: { x: toward.x, y: toward.y, z: toward.z }, cone, range, big, full: ok }
        aimed = []
      }
      return ok
    },
    update(dt, camera, renderer) {
      for (const node of held) node.shadow.autoUpdate = true
      held.length = 0
      age += dt
      gutter = Math.max(0, gutter - dt)
      ember.hang = Math.max(0, ember.hang - dt)
      const still = ember.still > 0
      ember.still = Math.max(0, ember.still - dt)
      ember.boost = Math.max(0, ember.boost - dt / 2.5)
      ember.tape *= Math.exp(-dt / .14)
      // (the big one's held breath is campaign.js's BREATH: this is only called when it is over)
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
      animate(dt, camera, renderer)
      const charge = ember.charge
      ember.charge = 0
      impact.update(dt, camera, own && ember.side ? palm : ember.palm[1], ember.hang > 0 || still ? 1 : ember.guard * .94, still)
      if (warm || dt === 0) {
        impact.warm()
        // drawn behind the loading screen (render.warm draws at dt 0)
        core.visible = true
      }
      // Never while the light is up. After it the eye has not opened again: the night is darker than it was,
      // for a moment.
      const dark = own && full && !reduced && !shape.slow
        ? THREE.MathUtils.smoothstep(age, .9, 1.2) * (1 - THREE.MathUtils.smoothstep(age, 1.35, 2.2)) * (shape === KINDS.spark ? .35 : 1) : 0
      if (renderer?.toneMappingExposure) {
        // someone else may set the exposure (a new map): take theirs as the base
        if (renderer.toneMappingExposure !== dimmed) exposure = renderer.toneMappingExposure
        const flicker = gutter * (.3 + .12 * Math.sin(gutter * 41) * Math.sin(gutter * 17))
        // (down in a sixteenth of a second as it leaves, back by the time it has died)
        renderer.toneMappingExposure = dimmed = exposure * (1 - .4 * dark - flicker) * (1 - .45 * under())
      }
      // The sodium rim gives way as the hand fills with light, and the flash leaves the hands in silhouette.
      if (key) key.intensity = (2.2 - 1.4 * Math.max(gathered(charge), ember.boost)) * (1 - .3 * ember.flash)
      if (fill) fill.intensity = .8 * (1 + 1.2 * ember.flash)
      if (warm) warm--
    },
    // The world's answers (campaign.js calls these).
    struck(x, z, big) { impact.struck(x, z, eye.copy(retro.retroPos.value), big) },
    glint: impact.glint,
    shield(on) { guarding = !!on },
    blocked() {
      struckPalm = 1
      slam = true
    },
    caught(at) { impact.caught(eye.set(at.x, at.y, at.z)) },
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
      aimed = []
      carrier = null
      ember.charge = ember.flash = ember.hang = ember.still = ember.boost = ember.tape = ember.guard = struckPalm = 0
      guarding = slam = false
      lockK = 0
      ember.lock.fill(0)
      ember.kick.fill(0)
      ember.warm.fill(0)
      ember.turn.fill(0)
      age = 9
      burnAt = -1
      impact.reset()
      gutter = 0
      burn = hold.intensity = spot.intensity = spill.intensity = glow.intensity = retro.retroPower.value = retro.retroRoll.value = 0
      core.visible = false
    }
  }
}
