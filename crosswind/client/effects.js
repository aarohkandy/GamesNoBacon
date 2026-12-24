import * as THREE from 'three'
import { createWireSet } from './wire-set.js'
import { RULES } from '../shared/game.js'
import { visible, eyeHeight, clearPath } from '../shared/physics.js'
import { hitSurface, floorHeight } from './shot-surface.js'
import { createDebris } from './shot-debris.js'
import { createGunlight } from './light-rig.js'

const UP = new THREE.Vector3(0, 1, 0)
const MAX_QUADS = 1024
// Where a spent case strikes the ground, for whoever makes the sounds (main.js).
export const heard = { shell: null }

// Whose eyes this is, so a hit on me throws nothing into my own face.
let viewer

// Draw every streak, glittering tip, wisp and pigment print in a single batch.
// End points are in world space. Only the ribbon width faces the viewer.
// face: a second batch, the same program, for dust off a wall. It can only multiply what is behind it, so
// its colour is the wall's own, lit as the wall is lit, and never brighter.
function createBatch(root, face) {
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -1, -1, 0,   1, -1, 0,   1, 1, 0,   -1, 1, 0
  ], 3))
  function attribute(name) {
    const field = new THREE.InstancedBufferAttribute(new Float32Array(MAX_QUADS * 4), 4)
    field.setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute(name, field)
    return field
  }
  const origin = attribute('originWidth')
  const end = attribute('endKind')
  const tint = attribute('tint')
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    // Colour is multiplied by cover in the shader, so a mark can add a little light to the wall it is on.
    premultipliedAlpha: true,
    vertexShader: `
      attribute vec4 originWidth, endKind, tint;
      varying vec4 ink;
      varying vec2 v;
      varying float kind, seed;
      void main() {
        seed = endKind.x;
        ink = tint;
        v = position.xy;
        kind = endKind.w;
        float r = originWidth.w;
        vec3 a = (modelViewMatrix * vec4(originWidth.xyz, 1.)).xyz;
        vec3 q = a;
        // A puff at my own eye would fill the picture: within arm's reach it thins to nothing.
        if (kind > 3.5) ink.a *= smoothstep(.45, 1.5, length(a));
        if (kind < .5) {
          vec3 b = (modelViewMatrix * vec4(endKind.xyz, 1.)).xyz;
          // Clip in camera space before expanding a streak across the screen.
          if (a.z > -.04 && b.z > -.04) { gl_Position = vec4(2., 2., 2., 1.); return; }
          if (a.z > -.04) a = mix(a, b, (-.04 - a.z) / (b.z - a.z));
          if (b.z > -.04) b = mix(b, a, (-.04 - b.z) / (a.z - b.z));
          vec2 line = b.xy / -b.z - a.xy / -a.z;
          vec2 normal = vec2(-line.y, line.x) / max(length(line), .000001);
          q = mix(a, b, v.x * .5 + .5);
          q.xy += normal * v.y * max(r, -q.z * .00165);
        } else if (kind < 2.5 || kind > 3.5) {
          q.xy += v * r;
        } else {
          vec3 n = endKind.xyz;
          vec3 u = abs(n.y) > .5 ? vec3(1.,0.,0.) : vec3(n.z, 0., -n.x);
          vec3 world = originWidth.xyz + r * (u * v.x + cross(n, u) * v.y);
          q = (modelViewMatrix * vec4(world, 1.)).xyz;
          // Each hole its own, and the same from wherever it is looked at.
          seed = fract(dot(originWidth.xyz, vec3(12.9898, 78.233, 37.719)));
        }
        gl_Position = projectionMatrix * vec4(q, 1.);
      }`,
    fragmentShader: `
      varying vec4 ink;
      varying vec2 v;
      varying float kind, seed;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
      }
      void main() {
        float d = length(v);
        vec4 c = ink;
        float own = -1.;    // set by a mark: how much of its colour is laid on, apart from its cover
        if (kind < .5) {
          float edge = abs(v.y);
          c.rgb = mix(c.rgb, vec3(1.), .2 * (1. - smoothstep(.02, .38, edge)));
          c.a *= (1. - smoothstep(.25, 1., edge)) * smoothstep(-1., .3, v.x);
        } else if (kind < 1.5) {
          c.rgb = mix(c.rgb, vec3(1.), 1. - smoothstep(.04, .44, d));
          c.a *= (1. - smoothstep(.03, .87, d)) + .18 * (1. - smoothstep(0., .08, abs(v.x * v.y)));
        } else if (kind < 2.5) {
          c.a *= 1. - smoothstep(0., 1., d);
        } else if (kind > 3.5) {
          // Torn and grainy, never a ball: the edge goes in and out and there are holes in it.
          float n = .5 * noise(v * 2.7 + seed) + .3 * noise(v * 6.1 + seed * 1.7) + .2 * noise(v * 14. + seed * .6);
          c.a *= (1. - smoothstep(.32, 1., d + (n - .5) * 1.4)) * clamp(n * 2.8 - .35, 0., 1.);
          c.rgb *= .65 + .75 * n;
        } else {
          // A bullet hole. v is metres / quad half size; kind: 2.8 snow, 3 masonry, 3.2 wood, 3.4 metal.
          float k = floor(fract(seed * 7.31) * 4.) * 5.17 + 1.3;    // four shapes
          float aa = fwidth(v.x) * .7 + .02;
          // On the screen's own colours, or on a linear target (Blackwater): how much of the face's
          // colour may be laid back on it, so that it reads a little lighter and never as paint.
          float screen = step(.6, linearToOutputTexel(vec4(.5)).r);
          float cover = 0.;
          own = 0.;
          if (kind > 3.1 && kind < 3.3) {
            // Wood tears along the grain (level): splinters of unequal length, some dark, some pale.
            vec2 p = v * vec2(fract(seed * 13.7) < .5 ? -1. : 1., fract(seed * 29.3) < .5 ? -1. : 1.);
            p.y += (noise(vec2(p.x * 3., k)) - .5) * .08;
            float row = floor(p.y * 11. + k), side = step(0., p.x);
            float h = hash(vec2(row, k + side * 3.1)), tone = hash(vec2(row + 9., k + side));
            float across = abs(p.y) / .44;
            float tip = 1.25 - 1.1 * abs(fract(p.y * 11. + k) - .5);    // each splinter ends in a point
            float reach = (.2 + .75 * h * h) * (1. - .55 * across * across) * tip;
            float torn = (1. - smoothstep(reach - .18, reach + aa, abs(p.x))) * (1. - smoothstep(.85, 1.1, across));
            float streak = noise(vec2(p.x * 4. + k, p.y * 34.));
            float crack = step(tone, .3);
            float d = length(p * vec2(.8, 1.) + (noise(p * 11. + k) - .5) * .1);
            float hole = 1. - smoothstep(.19 - aa, .19 + aa, d);
            cover = max(hole * .96, torn * (crack * .62 + .1 + .18 * (1. - streak)));
            own = (1. - hole) * torn * (1. - crack) * (.35 + 1.1 * streak) * mix(.09, .36, screen);
          } else if (kind > 2.9) {
            // Turned at random: a dark hole in a small ragged crater, shadowed above and lit below.
            float turn = fract(seed * 17.9) * 6.283;
            vec2 p = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * v;
            float d = length(v);
            vec2 ray = p / max(d, .001);
            bool iron = kind > 3.3;
            float edge = iron ? .7 : .66 + (noise(ray * 2.1 + k) - .5) * .55 + (noise(p * 8. + k * 3.) - .5) * .3;
            float bore = (iron ? .34 : .25) + (noise(ray * 3.3 + k * 7.) - .5) * (iron ? .06 : .13);
            float hole = 1. - smoothstep(bore - aa, bore + aa, d);
            float rim = 1. - smoothstep(edge - aa, edge + aa, d);
            float grain = noise(p * 9. + k * 2.);
            float shade = smoothstep(-.4, .9, v.y / max(d, .001)) * (1. - smoothstep(bore, edge, d) * .6);
            cover = max(hole * .96, rim * (.08 + .5 * shade + (iron ? 0. : .22 * smoothstep(.55, .85, 1. - grain))));
            own = (1. - hole) * rim * (.3 + 1.2 * grain) * (1. - .7 * shade) * mix(.09, .34, screen);
          } else {
            // Snow only dents: a soft bluish pit.
            cover = .6 * (1. - smoothstep(.15, .8, length(v) + (noise(v * 4. + k) - .5) * .3));
            own = cover;
          }
          c.a = cover * ink.a;
          own *= ink.a;
          if (c.a + own < .004) discard;
        }
        gl_FragColor = c;
        #include <colorspace_fragment>
        gl_FragColor.rgb *= own < 0. ? gl_FragColor.a : own;
      }`
  })
  if (face) Object.assign(material, {
    blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.visible = false
  // Wall dust goes under the holes and streaks.
  mesh.renderOrder = face ? 1.9 : 2
  root.add(mesh)
  let count = 0
  return {
    add(a, b, width, kind, color, opacity) {
      if (count >= MAX_QUADS || opacity <= .002) return
      origin.setXYZW(count, a.x, a.y, a.z, width)
      end.setXYZW(count, b.x, b.y, b.z, kind)
      tint.setXYZW(count, color.r, color.g, color.b, opacity)
      count++
    },
    flush() {
      mesh.visible = count > 0
      geometry.instanceCount = count
      if (count) {
        for (const field of [origin, end, tint]) {
          field.clearUpdateRanges()
          field.addUpdateRange(0, count * 4)
          field.needsUpdate = true
        }
      }
      count = 0
    }
  }
}

// The guns fire lead, not paint: one warm tracer, stone chips and dust, a
// dark pock in the wall and a flash that lights the street for a few frames.
const TRACER = new THREE.Color(1.1, 0.62, 0.26)
const SPARK = new THREE.Color(4, 2.2, 0.7)
const HOLE = new THREE.Color(0.035, 0.03, 0.027)
// Wool dust and road dirt knocked off a coat: a shade lighter than the coat, never a white cloud.
const CLOTH = new THREE.Color(0.3, 0.24, 0.185)
const SPRAY = new THREE.Color(0.68, 0.72, 0.78)
const SMOKE = new THREE.Color(0.24, 0.245, 0.255)
const SNAP = new THREE.Color(0.85, 0.72, 0.56)
const FLASH = new THREE.Color(3.2, 1.9, 0.75)
const THREAD = new THREE.Color(0.1, 0.08, 0.065)
const colour = (r, g, b) => new THREE.Color(r, g, b)

// What each thing gives up to a bullet. dust: the cloud. rim and core: the mark left.
// face: brick and plaster (every house front). dust is what the wall behind is multiplied by, grey-brown.
// chips: [how many, colour, size, long]. sparks: hot streaks. rise: how high the dust goes.
const MATTER = {
  brick: { face: true, dust: colour(.46, .39, .31), rim: colour(.34, .17, .11), chips: [10, colour(.6, .23, .12), .024, 1], sparks: 2, puffs: 7, big: .4, rise: .35 },
  stone: { dust: colour(.26, .23, .185), rim: colour(.3, .29, .26), chips: [9, colour(.5, .47, .42), .022, 1], sparks: 4, puffs: 6, big: .33, rise: .3 },
  wood: { dust: colour(.31, .19, .085), rim: colour(.52, .34, .16), chips: [12, colour(.85, .6, .3), .015, 4], sparks: 0, puffs: 5, big: .32, rise: .25 },
  metal: { dust: colour(.18, .18, .2), rim: colour(.48, .5, .54), chips: [0], sparks: 20, puffs: 2, big: .18, rise: .3 },
  snow: { dust: colour(.55, .62, .76), core: colour(.2, .25, .36), chips: [8, colour(.9, .93, .99), .022, 1], sparks: 0, puffs: 8, big: .38, rise: .8 },
  water: { dust: colour(.3, .36, .45), chips: [0], sparks: 0, puffs: 3, big: .24, rise: .5 }
}
// The shape a mark takes in the batch's shader (kind), and half the width of its square in metres.
const HOLES = { brick: [3, .037], stone: [3, .037], wood: [3.2, .047], metal: [3.4, .022], snow: [2.8, .045] }
// The city's fronts, carts and barricades stand proud of the solid a round stops on. What flies is
// drawn this far back along the round's own path: the same spot to whoever fired it, and in sight.
const PROUD = .2

function createTags(root) {
  const batch = createBatch(root), wallDust = createBatch(root, true)
  const debris = createDebris(root, hit => heard.shell?.(hit))
  // Added to the scene itself so the light count never changes mid-match.
  const gunlight = createGunlight(root.parent?.parent ?? root)
  const shots = [], particles = [], marks = [], pending = []
  const a = new THREE.Vector3(), b = new THREE.Vector3()
  let puffed = -1
  // Powder smoke hangs where it left the muzzle: rain keeps it low and slow.
  function smoke(src, dir, firstPerson) {
    const now = performance.now()
    if (now - puffed < 70 && firstPerson) return
    puffed = now
    // Thin, past the muzzle and clear of the line of it: mine sinks under the sight, another man's
    // climbs over his head. Neither may sit on a man.
    for (let i = 0; i < 2; i++) {
      const start = src.clone().addScaledVector(dir, firstPerson ? .5 + i * .35 : .3 + i * .25)
      start.y += firstPerson ? -.14 : .12
      particles.push({
        start, velocity: dir.clone().multiplyScalar(.5 - i * .15).setY((firstPerson ? .1 : .7) + Math.random() * .15),
        wisp: true, color: SMOKE, alpha: firstPerson ? .08 : .085, age: 0,
        life: (firstPerson ? .8 : .45) + Math.random() * .3, size: firstPerson ? .11 : .085
      })
    }
  }
  function shot(event, firstPerson) {
    const src = new THREE.Vector3(event.x, event.y, event.z)
    const dest = new THREE.Vector3(event.tx, event.ty, event.tz)
    const distance = src.distanceTo(dest)
    if (!Number.isFinite(distance) || distance < .001) return
    const dir = dest.clone().sub(src).normalize()
    const side = new THREE.Vector3().crossVectors(dir, UP).normalize()
    const up = new THREE.Vector3().crossVectors(side, dir)
    if (event.gun !== 'coach') eject(event, dir, side, up, firstPerson)
    const reach = Math.min(distance / 2, firstPerson ? .67 : .53)
    src.addScaledVector(dir, reach).addScaledVector(side, reach * .26).addScaledVector(up, reach * -.28)
    // A guard's warning shot is drawn whole and held a moment, so the eye can follow it back to him.
    const warn = event.warn
    gunlight.fire(src, warn ? 48 : event.gun === 'prism' || event.gun === 'coach' ? 34 : 22)
    smoke(src, dir, firstPerson)
    // Another man's muzzle: one hard spot of flame, so that you know who is shooting.
    if (!firstPerson) {
      particles.push({ start: src.clone(), velocity: new THREE.Vector3(), flash: true, color: FLASH, age: 0, life: .06, size: .2 + Math.random() * .08 })
    }
    shots.push({
      src, dest, dir, color: TRACER, hit: event.hit != null, victim: event.hit, head: event.head, age: 0,
      width: warn ? .018 : event.gun === 'prism' ? .008 : .005,
      glow: warn ? .8 : .22, trail: warn ? 60 : 3, hold: warn ? .25 : 0,
      travel: Math.min(.108, .021 + distance * .00145)
    })
    if (shots.length > 80) shots.shift()
  }
  // The case leaves the breech to the right and a little up. My own starts where the case in the
  // hands' picture stops (weapon-view.js), and the bolt rifle's waits for the bolt.
  function eject(event, dir, side, up, firstPerson) {
    const at = new THREE.Vector3(event.x, event.y, event.z)
      .addScaledVector(dir, firstPerson ? .5 : .3).addScaledVector(side, firstPerson ? .28 : .12).addScaledVector(up, firstPerson ? -.08 : -.22)
    const velocity = side.clone().multiplyScalar((firstPerson ? .9 : 1.3) + Math.random() * .8)
      .addScaledVector(up, (firstPerson ? .6 : 1.5) + Math.random() * .8).addScaledVector(dir, Math.random() * .7 - .45)
    const long = event.gun === 'pulse' ? .72 : event.gun === 'prism' ? 1.5 : 1
    const wait = (firstPerson ? .14 : .02) + (event.gun === 'prism' ? .38 : 0)
    pending.push({ wait, at, velocity, long, floor: event.y - 1.6 })
  }
  function puff(start, velocity, color, size, life, alpha, drag = 5, face = false) {
    particles.push({ start, velocity, color, size, life, alpha, drag, face, age: 0, puff: Math.random() * 40 })
  }
  function streak(start, velocity, color, size, life, alpha = 1, fall = 5.4) {
    particles.push({ start, velocity, color, size, life, alpha, fall, age: 0 })
  }
  const spread = () => new THREE.Vector3().randomDirection()
  function burst(s) {
    // Not on me: it would hang in front of my own eyes. The screen's red rim tells me.
    if (s.hit) {
      // On a man it starts clear of his coat, which stands well outside the hit box.
      return s.victim === viewer ? undefined : struck(s, s.dest.clone().addScaledVector(s.dir, -.22))
    }
    const met = hitSurface(s.dest, s.dir)
    if (!met) return
    const normal = new THREE.Vector3(met.normal.x, met.normal.y, met.normal.z), stuff = MATTER[met.material]
    const start = s.dest.clone().addScaledVector(normal, .014)
    if (normal.y > .5 && s.dest.y < .03) start.y += floorHeight(start.x, start.z)
    if (met.material !== 'water') {
      // Half the width of the square it is drawn in: a hole of 1 to 2 cm in a chipped rim of 4 to 6.
      const [kind, half] = HOLES[met.material] ?? HOLES.stone
      marks.push({ start, normal, color: stuff.rim ?? stuff.core ?? HOLE, size: half * (.85 + Math.random() * .3), kind, age: 0 })
      if (marks.length > 120) marks.shift()
    }
    const front = start.clone().addScaledVector(s.dir, -Math.min(PROUD, s.src.distanceTo(s.dest) / 3))
    if (met.normal.y > .5) front.y = Math.max(front.y, start.y)
    // The strike itself: one hard spot, gone at once.
    particles.push({ start: front.clone().addScaledVector(normal, .03), velocity: new THREE.Vector3(), flash: true,
      color: met.material === 'metal' || met.material === 'stone' ? FLASH : SNAP, age: 0, life: .06, size: met.material === 'metal' ? .24 : .15 })
    // Out along the face, and a little on the way the round bounces.
    const off = s.dir.clone().reflect(normal)
    for (let i = 0; i < stuff.puffs; i++) {
      // The first few jet straight out, the rest roll along the wall and hang.
      const jet = i < 2
      const velocity = spread().multiplyScalar(jet ? .45 : 1.7).addScaledVector(normal, jet ? 2.8 - i * 1.1 : 1).addScaledVector(off, .5)
      velocity.y += stuff.rise * (jet ? 1 : 1.6)
      // Wall dust is a third as thick as the rest and gone in half the time.
      puff(front, velocity, stuff.dust, stuff.big * (jet ? .7 : .6 + Math.random() * .5),
        (jet ? .4 : .7 + Math.random() * .7) * (stuff.face ? .5 : 1), (jet ? 1 : .8) / (stuff.face ? 3 : 1), 5, stuff.face)
    }
    const [count, chipColour, size, long] = stuff.chips
    for (let i = 0; i < count; i++) {
      const velocity = spread().multiplyScalar(1.3).addScaledVector(normal, 1.2 + Math.random() * 1.8).addScaledVector(off, .5)
      velocity.y += .8 + Math.random() * 1.6
      debris.chip(front, velocity, chipColour, size * (.6 + Math.random() * .9), long)
    }
    for (let i = 0; i < stuff.sparks; i++) {
      const velocity = spread().addScaledVector(off, 1.1).addScaledVector(normal, .5).multiplyScalar(2 + Math.random() * 4)
      streak(front, velocity, SPARK, .007 + Math.random() * .007, .14 + Math.random() * .28)
    }
    // A ricochet off hard things, now and then, drawn long.
    if ((met.material === 'metal' || met.material === 'stone') && Math.random() < .35) {
      streak(front, off.clone().add(spread().multiplyScalar(.25)).normalize().multiplyScalar(26), SPARK, .006, .14, .8, 2)
    }
    if (met.material === 'water' || met.material === 'snow') {
      for (let i = 0; i < 12; i++) {
        const velocity = spread().multiplyScalar(.8)
        velocity.y = 1.6 + Math.random() * 2.4
        streak(front, velocity, stuff.dust, .012, .3 + Math.random() * .25, .8)
      }
    }
    if (particles.length > 900) particles.splice(0, particles.length - 900)
  }
  // A man is not a wall: no sparks. A snap where the round goes in, and out of his back the dust of
  // the coat, its threads and the rain on it. Small in front, so that his flinch is not hidden.
  function struck(s, start) {
    const back = s.dir.clone().negate()
    particles.push({ start: start.clone(), velocity: new THREE.Vector3(), flash: true, color: SNAP, age: 0, life: .075, size: s.head ? .26 : .2 })
    for (let i = 0; i < 5; i++) {
      puff(start, spread().multiplyScalar(1.3).addScaledVector(back, .7), CLOTH, .17, .2 + Math.random() * .15, .95, 7)
    }
    const out = s.dest.clone().addScaledVector(s.dir, .2)
    for (let i = 0; i < (s.head ? 8 : 6); i++) {
      const velocity = spread().multiplyScalar(.7).addScaledVector(s.dir, 1 + Math.random() * 2.2)
      velocity.y += .25
      puff(out, velocity, CLOTH, .28 + Math.random() * .14, .5 + Math.random() * .4, .8)
    }
    for (let i = 0; i < (s.head ? 26 : 18); i++) {
      const thread = i % 3 !== 0
      const velocity = spread().multiplyScalar(1.1).addScaledVector(i % 4 ? s.dir : back, 1.2 + Math.random() * 2)
      velocity.y += .9
      streak(thread ? out : start, velocity, thread ? THREAD : SPRAY, thread ? .012 : .015, .22 + Math.random() * .28, .95)
    }
  }
  function update(dt) {
    for (let i = marks.length - 1; i >= 0; i--) {
      const m = marks[i]
      m.age += dt
      if (m.age > 20) marks.splice(i, 1)
      else batch.add(m.start, m.normal, m.size, m.kind, m.color, Math.min(1, (20 - m.age) / 4))
    }
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i]
      const prev = s.age
      s.age += Math.min(dt, .035)
      if (s.age >= s.travel && prev < s.travel) burst(s)
      const end = Math.min(1, s.age / s.travel)
      const length = s.src.distanceTo(s.dest)
      const start = Math.max(0, (s.age - s.hold) / s.travel - s.trail / length)
      if (start >= 1) { shots.splice(i, 1); continue }
      a.lerpVectors(s.src, s.dest, start)
      b.lerpVectors(s.src, s.dest, end)
      const alpha = s.glow * (1 - Math.max(0, s.age - s.travel - s.hold) / .04)
      if (alpha <= 0) { shots.splice(i, 1); continue }
      batch.add(a, b, s.width, 0, s.color, alpha)
      batch.add(b, b, s.width * (s.hit && end === 1 ? 8 : 1.6), 1, s.color, alpha)
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]
      p.age += dt
      const t = p.age / p.life
      if (t >= 1) { particles.splice(i, 1); continue }
      if (p.puff !== undefined) {
        // Thrown out fast and stopped by the air, then it swells and sags.
        a.copy(p.start).addScaledVector(p.velocity, (1 - Math.exp(-p.drag * p.age)) / p.drag)
        a.y -= .09 * p.age * p.age
        const size = p.size * (.3 + .7 * (1 - Math.exp(-14 * p.age)) + .5 * t)
        // Held clear of the ground, or the road cuts it off along a ruled line.
        a.y = Math.max(a.y, floorHeight(a.x, a.z) + size * .7)
        b.set(p.puff, 0, 0)
        const into = p.face ? wallDust : batch
        into.add(a, b, size, 4, p.color, p.alpha * (1 - t) ** 1.6)
      } else if (p.flash) {
        batch.add(p.start, p.start, p.size * (1 - .4 * t), 1, p.color, 1 - t * t)
      } else if (p.wisp) {
        a.copy(p.start).addScaledVector(p.velocity, p.age * (1 - .4 * t))
        batch.add(a, a, p.size * (.45 + 1.6 * t), 2, p.color, (p.alpha ?? .64) * (1 - t) ** 2)
      } else {
        a.copy(p.start).addScaledVector(p.velocity, p.age * (1 - .4 * t))
        a.y -= p.fall * p.age ** 2
        b.copy(a).addScaledVector(p.velocity, -.033 * (1 - t))
        b.y += p.fall * .05 * p.age
        batch.add(b, a, p.size, 0, p.color, p.alpha * (1 - t * t))
      }
    }
    for (let i = pending.length - 1; i >= 0; i--) {
      const c = pending[i]
      c.wait -= dt
      if (c.wait > 0) continue
      debris.shell(c.at, c.velocity, c.floor, c.long)
      pending.splice(i, 1)
    }
    debris.update(Math.min(dt, .05))
    batch.flush()
    wallDust.flush()
    gunlight.update(dt)
  }
  return {
    shot, update,
    clear() {
      shots.length = particles.length = marks.length = pending.length = 0
      debris.clear()
    },
    dispose: () => gunlight.dispose()
  }
}

function textureCanvas(width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.minFilter = THREE.LinearFilter
  texture.generateMipmaps = false
  return { ctx: canvas.getContext('2d'), texture }
}

// The wire, as the street sees it: the set comes down on its crate as a striker plants it, the
// mast goes up, the key sends faster as it nears the end, and a cut parts the wire.
function createPlant(root) {
  const wire = createWireSet(root)
  let job = null, last = null, place = null, clock = 0, round
  function update(game, dt) {
    clock += dt
    if (game.round !== round || game.phase === 'buy') job = last = place = null
    round = game.round
    for (const e of game.events ?? []) {
      if ((e.type === 'planting' || e.type === 'cutting') && job?.n !== e.n) job = { ...e, at: clock }
    }
    // The server says it once a second: silent longer than that, the hands have left it.
    const since = job ? clock - job.at : Infinity
    const hands = since < 1.3 ? job : null
    const done = game.phase === 'end' || game.phase === 'finished'
    const outcome = !done ? undefined : game.reason === 'Signal unlinked' ? 'cut' : game.reason === 'Uplink complete' ? 'sent' : undefined
    let device = game.device
    if (device) last = { ...device }
    else if (outcome) device = last
    const planting = !device && !done && hands?.type === 'planting'
      ? 1 - Math.max(0, hands.left - since) / RULES.link : undefined
    if (planting !== undefined) device = { x: hands.x, z: hands.z, site: hands.site }
    if (!device) {
      place = null
      return wire.update(null, dt)
    }
    if (!place || Math.hypot(place.from.x - device.x, place.from.z - device.z) > 1) {
      // Set down in front of the man planting it, not through his boots, unless a wall is there.
      const man = game.players.find(p => p.id === job?.id)
      const yaw = man?.yaw ?? 0, fx = -Math.sin(yaw), fz = -Math.cos(yaw)
      const ahead = man && clearPath(device.x, device.z, device.x + fx * 1.1, device.z + fz * 1.1, .2) ? .72 : 0
      const x = device.x + fx * ahead, z = device.z + fz * ahead
      place = { from: { x: device.x, z: device.z }, x, z, yaw }
    }
    return wire.update({ ...device, x: place.x, z: place.z }, dt, {
      yaw: place.yaw, floor: Math.max(device.y ?? 0, floorHeight(place.x, place.z)), total: device.total,
      planting, outcome,
      cutting: device && !done && hands?.type === 'cutting' ? 1 - Math.max(0, hands.left - since) / RULES.unlink : 0
    })
  }
  return { update, group: wire.group, dispose: wire.dispose }
}

function createLabel(root) {
  const { ctx, texture } = textureCanvas(320, 80)
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture, transparent: true, depthTest: true, depthWrite: false, fog: false
  }))
  sprite.name = 'Teammate label'
  sprite.layers.set(1)
  sprite.center.set(.5, 0)
  sprite.renderOrder = 3
  root.add(sprite)
  let previous = ''
  function update(p, distance) {
    const width = THREE.MathUtils.clamp(distance * .17, .28, 5.35)
    sprite.visible = true
    sprite.scale.set(width, width / 4, 1)
    sprite.position.set(p.x, Math.max(p.y, floorHeight(p.x, p.z)) + (p.crouch ? 1.43 : 1.94), p.z)
    sprite.material.opacity = THREE.MathUtils.clamp((43 - distance) / 10, 0, .95)
    const key = [p.team, p.name, p.hp].join('|')
    if (previous === key) return
    previous = key
    const ink = p.team === 'a' ? '#ff944f' : '#43e6d8'
    ctx.clearRect(0, 0, 320, 80)
    ctx.font = 'bold 32px system-ui'
    let name = p.name
    while (name.length > 1 && ctx.measureText(name).width > 204) name = name.slice(0, -1)
    if (name !== p.name) name = name.slice(0, -1) + '…'
    const left = Math.max(4, Math.round((320 - ctx.measureText(name).width - 109) / 2))
    const right = 320 - left
    ctx.fillStyle = '#08171de6'
    ctx.beginPath()
    ctx.roundRect(left, 3, right - left, 54, 8)
    ctx.fill()
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.fillStyle = '#ffffff'
    ctx.fillText(name, left + 11, 27, 202)
    ctx.textAlign = 'right'
    ctx.fillStyle = p.hp <= 25 ? '#ff9475' : ink
    ctx.font = 'bold 31px monospace'
    ctx.fillText(String(Math.ceil(p.hp)), right - 11, 29)
    ctx.fillRect(left + 5, 52, (right - left - 10) * p.hp / 100, 5)
    ctx.fillStyle = ink
    ctx.beginPath()
    ctx.moveTo(146, 62)
    ctx.lineTo(174, 62)
    ctx.lineTo(160, 77)
    ctx.closePath()
    ctx.fill()
    texture.needsUpdate = true
  }
  return { sprite, update }
}

export function createEffects(scene) {
  const root = new THREE.Group()
  root.name = 'Match effects'
  scene.add(root)
  const tags = createTags(root)
  const plant = createPlant(root)
  const labels = []
  let round
  return {
    shot: tags.shot, wire: plant.group,
    // Name plates are built ahead: the first teammate in view must not stall a frame.
    warm() { while (labels.length < 9) labels.push(createLabel(root)) },
    update(game, view, dt) {
      viewer = view.id
      if (game.round !== round) {
        if (round != null) tags.clear()
        round = game.round
      }
      tags.update(dt)
      const { tap, urgent, lamp } = plant.update(game, dt)
      let used = 0
      for (const p of game.players) {
        if (p.id === view.id || p.team !== view.team || !p.alive) continue
        const distance = Math.hypot(p.x - view.x, p.z - view.z)
        if (distance >= 43 || distance < .45) continue
        if (!visible(view.x, view.z, p.x, p.z, view.y + eyeHeight(view), p.y + eyeHeight(p))) continue
        if (!labels[used]) labels.push(createLabel(root))
        labels[used++].update(p, distance)
      }
      for (let i = used; i < labels.length; i++) labels[i].sprite.visible = false
      // The Morse key just struck: where, for whoever is listening.
      return tap ? { x: lamp.x, y: lamp.y, z: lamp.z, urgent } : null
    },
    dispose() {
      root.removeFromParent()
      tags.clear()
      tags.dispose()
      plant.dispose()
      const resources = new Set()
      root.traverse(object => {
        if (object instanceof THREE.Mesh) resources.add(object.geometry)
        // The chassis uses the same weather finishes as the first-person kit.
        if (object.userData.kitFinish) return
        if (object instanceof THREE.Mesh || object instanceof THREE.Sprite) {
          resources.add(object.material)
          if (object.material.map) resources.add(object.material.map)
        }
      })
      for (const resource of resources) resource.dispose()
      root.clear()
    }
  }
}
