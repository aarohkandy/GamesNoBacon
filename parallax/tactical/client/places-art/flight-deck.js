// Flight Deck: above the weather, people asleep in hammocks close on both sides of the way through, each with a
// lamp that is not lit. One sleeper's shadow lies eight metres long on the windbreak, breathing. Imports nothing
// from the game: everything comes through kit (the play hands over how to make a person, `deck.make`).
import { sag, since, glints, pool } from './finale.js'

const FROST = 0xc4d6ff
// The one lamp left burning, and the canvas its light is thrown on.
const LAMP = [7.3, .14, -5.02], WALL = -6.55
// The warm spot by Lio.
const LIO = [-8.3, -18.6]

export const mood = {
  word: 'hush', map: 'cape',
  lamps: [[LAMP[0], .6, LAMP[2] + .2, .5, 4, 0xffb050], [1.4, 2.6, -5.8, .25, 4, FROST]],
  // The one honey lamp that lights the deck itself: it goes to whichever was lit last (frame).
  key: { at: [LAMP[0] - .2, .85, LAMP[2] + .6], colour: 0xffa648, power: 3, woken: 0xffa648 },
  // The caged work lamps only glow, so that nobody wakes: enough to find the walls and the planks.
  dim: .06, litDim: .06,
  sky: 0x171d2b, litSky: 0x28242a, fog: 0x16233f, density: .004, hemi: .34, litHemi: .34, moon: 1.3, litMoon: 1.3,
  hands: { rim: 0xb8ccff, rimDir: [.2, .9, -.35], fill: 0xffa648, fillLevel: .2 },
  steam: [],
}

// The hammocks. at = the lowest point of the bed; head = the way the head lies; lamp = where theirs stands.
// face = which side the head is turned to (+1/-1); arm = the hand left hanging (-1/+1); who = a body from the cast.
/** @type {{ at: number[], head: number[], blanket: number, band: number, lamp?: number[], who?: string, face?: number, arm?: number, child?: boolean, cap?: boolean, boots?: boolean, front?: boolean, flip?: boolean }[]} */
export const BEDS = [
  // the first stop: beside the deckhouse, the shadow above them
  { at: [4.66, .86, -3.0], head: [0, 1], lamp: [5.14, .56, -2.45], who: 'townsfolk_1', face: 1, blanket: 0x8a1f1c, band: 0xd0a040 },
  { at: [6.18, .84, -3.05], head: [0, -1], lamp: [5.7, .54, -3.35], who: 'townsfolk_6', child: true, face: -1, blanket: 0xc08a1c, band: 0x6a3418 },
  { at: [5.6, .76, -4.95], head: [-1, 0], lamp: [5.42, .1, -4.25], who: 'old_man', cap: true, arm: -1, face: 1, blanket: 0x2f7060, band: 0xc8c0a0 },
  // the second: down the passage
  { at: [-2.25, .86, -8.15], head: [0, 1], lamp: [-1.76, .56, -7.5], who: 'townsfolk_2', face: 1, blanket: 0x2f7060, band: 0xd8c8a0, boots: true },
  { at: [-.45, .86, -8.35], head: [0, 1], lamp: [-.9, .56, -7.6], who: 'teo', cap: true, arm: -1, face: -1, blanket: 0xc08a1c, band: 0x2a4a40 },
  { at: [1.0, .8, -10.6], head: [-1, 0], lamp: [.2, .2, -10.05], who: 'sil', face: 1, blanket: 0x8a1f1c, band: 0x2c2024 },
  // the last, under the stairs: Lio sits against it
  { at: [-9.62, .7, -19.15], head: [0, -1], who: 'townsfolk_5', face: -1, blanket: 0x2a4a78, band: 0xc8c0a8 },
  // the ones you walk past: turned away, the blanket up to their ears
  ...[[1.15, 9.7, 0x8a1f1c, 1], [3.3, 8.3, 0x2f7060, -1], [3.55, 1.5, 0xc08a1c, 1], [5.55, .9, 0x2a4a78, -1], [-1.35, -13.6, 0x8a1f1c, -1], [.6, -15.5, 0xc08a1c, 1]]
    .map(([x, z, blanket, way]) => ({ at: [x, .84, z], head: [0, way], blanket, band: 0xd8c8a0, arm: x > 3 ? way : 0 })),
]
// The two you walk up to have a real sleeper each: a head lolled out of the blanket and a hand over the side.
// `front` also keeps the hair and arm painted for one turned away, so that the baked hammocks still match.
// `flip`: that one lies head to foot from the painted pillow, so their face is at the end you come from.
Object.assign(BEDS[9], { who: 'oda', face: 1, front: true })
Object.assign(BEDS[10], { who: 'sil', face: 1, front: true, flip: true })

/** What the plays (plays/sleepers.js, plays/stay.js) set and this file shows.
 * lit: lamp burning, by bed. stir: seconds they are still stirring. glint: the unlit lamp that catches the eye.
 * fist: { x, y, z, dx, dy, dz, k } a closed hand's light in the world. held: where Lio's hands are.
 * face: a little light by Lio's cheek. stop: which of the three stops is up.
 * make(who, child) -> a body from the cast, or null while the cast loads; coals: the little lights on faces. */
export const deck = {
  lit: BEDS.map(() => false), stir: BEDS.map(() => 0), glint: -1, last: -1,
  fist: /** @type {any} */ (null), held: /** @type {any} */ (null), face: /** @type {any} */ (null), stop: 0,
  make: /** @type {any} */ (null), coals: /** @type {any} */ (null), lay: /** @type {any} */ (null),
  reset() { this.lit.fill(false); this.stir.fill(0); this.glint = this.last = -1; this.fist = this.held = this.face = null; this.stop = 0 },
}

// The bed of a hammock in its own space (+x to the head): it sags, and cups whoever is in it.
const HALF = 1, WIDE = .36, RISE = .3, DEEP = .19
const broad = u => WIDE*(1 - .84*u**4)
const bed = (u, v) => RISE*u*u + DEEP*v*v*(1 - .5*u*u)

// Smooth lumps of no particular size, -1..1: what makes one fold, hem or head unlike the next.
const lumpy = (a, b) => (Math.sin(a*1.7 + 2.3*Math.sin(b*1.3)) + Math.sin(b*2.9 - a*.8 + 1.9*Math.sin(a*2.1)))*.5

// A blanket over whoever lies there: it rests on them, spans the hollows, creases where it is pulled, and hangs
// over the sides by more here and less there, with a thick rolled edge.
function drape(T, body, seed, colour, band, side, to = .4) {
  const nx = 48, nz = 40, from = -.95
  const g = new T.PlaneGeometry(1, 1, nx, nz), p = g.attributes.position, row = nx + 1
  const h = new Float32Array(p.count), at = []
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const n = j*row + i, s = i/nx, t = j/nz
    // neither end is cut square: the foot is bunched and the top turned back at a slant
    const head = to + .09*lumpy(t*5 + seed, seed) - .07*side*(t - .5), foot = from + .08*lumpy(t*7 - seed, 2)*(1 - t*.5)
    const x = foot + (head - foot)*s
    // each long edge wanders: a corner slips off and hangs low, the next stretch is tucked in
    const hang = Math.max(.02, .17 + .16*lumpy(x*3.4 + seed*1.9, t < .5 ? 1 : 4) + ((t > .5) === (side > 0) ? .3*Math.max(0, lumpy(x*2.1 - seed, 7)) : 0))
    const v = (t*2 - 1)*(1 + hang)
    const over = Math.max(0, Math.abs(v) - 1), inside = Math.max(-1, Math.min(1, v))
    const z = inside*broad(x/HALF) + Math.sign(v)*over*(.1 + .12*lumpy(x*11 + seed, t*3))
    let y = bed(x/HALF, inside) + .025
    for (const [ax, ay, az, bx, by, bz, r] of body) {
      const dx = bx - ax, dz = bz - az, k = Math.max(0, Math.min(1, ((x - ax)*dx + (z - az)*dz)/(dx*dx + dz*dz || 1)))
      const d = Math.hypot(x - ax - dx*k, z - az - dz*k)/(r*1.75)
      if (d < 1) y = Math.max(y, ay + (by - ay)*k + r*Math.sqrt(1 - d*d) + .012)
    }
    h[n] = over ? bed(x/HALF, 1) + .02 - over*.72 : y
    at[n] = [x, v, z, over, head - x]
  }
  const lift = new Float32Array(h)
  for (let pass = 0; pass < 14; pass++) for (let j = 1; j < nz; j++) for (let i = 1; i < nx; i++) {
    const n = j*row + i
    if (!at[n][3]) lift[n] = Math.max(h[n], (lift[n - 1] + lift[n + 1] + lift[n - row] + lift[n + row])/4 - .004)
  }
  const tints = new Float32Array(p.count*3), base = new T.Color(colour), c = new T.Color()
  const grey = base.r*.25 + base.g*.6 + base.b*.15
  // washed many times: most of the dye is gone, and no two have lost as much
  base.lerp(new T.Color(grey, grey*.94, grey*.85), .2 + .14*lumpy(seed*3, 1)).multiplyScalar(1.05)
  const stripe = new T.Color(band).multiplyScalar(.7), sheet = new T.Color(0x8d8674)
  for (let n = 0; n < p.count; n++) {
    const [x, v, z, over, end] = at[n]
    // creases: sharp ridges run slantwise from where it is held, soft heaps lie between
    const crease = (1 - Math.abs(Math.sin(x*9.5 - v*4.2 + 2.1*lumpy(x*2.2 + seed, v*1.7))))**2
    const heap = lumpy(x*7 + seed*2, v*5 - seed)
    const fold = .024*crease + .019*heap + .006*lumpy(x*27 + seed, v*19) - .012 + over*.11*Math.sin(x*17 + seed + 2*Math.sin(x*6))
    p.setXYZ(n, x, lift[n] + (over ? fold*.3 : fold), z + (over ? fold*Math.sign(v)*.7 : .012*lumpy(x*13 + seed, v*3)))
    c.copy(base)
    const band1 = x + .63 + .012*lumpy(v*4, seed)
    if (Math.abs(band1) < .032 || Math.abs(band1 - .085) < .012) c.lerp(stripe, .7 + .25*heap)
    // the pale sheet turned down over the top edge, against which a face can be seen
    if (end < .1 + .03*lumpy(v*3 + seed, 5) && Math.abs(v) < 1.05) c.copy(sheet).multiplyScalar(.9 + .1*heap)
    // the hollows hold the dark; worn pale on the ridges; dirty where hands take hold of the edge
    c.multiplyScalar(.82 + .3*crease + .14*heap)
    if (over > .12) c.multiplyScalar(.72)
    c.multiplyScalar(.9 + .14*lumpy(x*5 - v*2 + seed, v*6)).toArray(tints, n*3)
  }
  g.setAttribute('color', new T.BufferAttribute(tints, 3))
  g.computeVertexNormals()
  // the rolled hem, down both sides and across the top
  const rim = [], point = n => new T.Vector3().fromBufferAttribute(p, n)
  for (let i = 0; i <= nx; i += 2) rim.push(point(i))
  for (let j = 2; j <= nz; j += 2) rim.push(point(j*row + nx))
  for (let i = nx - 2; i >= 0; i -= 2) rim.push(point(nz*row + i))
  const hem = new T.TubeGeometry(new T.CatmullRomCurve3(rim), 120, .0095, 5, false)
  const edge = base.clone().multiplyScalar(.62), edges = new Float32Array(hem.attributes.position.count*3)
  for (let i = 0; i < hem.attributes.position.count; i++) edge.toArray(edges, i*3)
  hem.setAttribute('color', new T.BufferAttribute(edges, 3))
  const whole = new T.BufferGeometry()
  const a = g.toNonIndexed(), b = hem.toNonIndexed()
  for (const [name, size] of /** @type {[string, number][]} */ ([['position', 3], ['normal', 3], ['uv', 2], ['color', 3]])) {
    const data = new Float32Array(a.attributes[name].array.length + b.attributes[name].array.length)
    data.set(a.attributes[name].array); data.set(b.attributes[name].array, a.attributes[name].array.length)
    whole.setAttribute(name, new T.BufferAttribute(data, size))
  }
  for (const o of [g, hem, a, b]) o.dispose()
  return whole
}
// Where a body is assumed to be when there is none to measure: chest, hips, knees, feet.
const ASSUMED = [[.34, .17, 0, -.02, .12, 0, .14], [-.02, .12, .07, -.42, .2, .09, .085], [-.02, .12, -.07, -.42, .2, -.09, .085], [-.42, .2, .09, -.78, .2, .08, .06], [-.42, .2, -.09, -.78, .2, -.08, .06]]

// One person asleep in a hammock, in profile, head left: the sag, the ropes to two rings, a round head with a face,
// folded hands, one knee up, feet, and a hand hanging over the side. Red = the body, green = the head alone (it
// can turn), blue = both, out of focus.
function shadowMap(T) {
  if (typeof document === 'undefined' || !document.createElementNS) return new T.Texture()
  const c = document.createElement('canvas'), W = 1024, H = 512
  c.width = W; c.height = H
  const g = c.getContext('2d')
  const bed = x => .2 + .34*((x - .5)/.38)**2
  const head = [[.15, .42], [.146, .52], [.155, .63], [.175, .7], [.2, .72], [.222, .68], [.236, .62], [.243, .64], [.256, .7], [.264, .68], [.262, .62], [.27, .6], [.272, .56], [.264, .54], [.272, .51], [.264, .48], [.268, .43], [.25, .4], [.235, .36], [.2, .34], [.165, .36]]
  const body = [[.235, .34], [.262, .4], [.285, .37], [.31, .46], [.345, .55], [.38, .56], [.415, .48], [.43, .52], [.442, .55], [.455, .52], [.465, .55], [.48, .5], [.5, .39], [.54, .36], [.575, .45], [.625, .72], [.648, .78], [.672, .76], [.7, .6], [.74, .38], [.79, .33], [.815, .36], [.822, .52], [.838, .6], [.852, .57], [.85, .47], [.866, .45], [.872, .52],
    ...[.87, .8, .7, .6, .5, .4, .3, .235].map(x => [x, bed(x) - .07])]
  // x along 7.9 of the cloth's 8.4 m; y in shares of 2.75 m over a line 1 m up a 4.4 m cloth.
  /** @param {number[]} p @returns {[number, number]} */
  const at = ([x, y]) => [(.03 + x*.94)*W, H - (1 + y*2.75)/4.4*H]
  const fill = points => {
    g.beginPath()
    points.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...at(p)))
    g.fill()
  }
  const stroke = (points, wide) => {
    g.lineWidth = wide
    g.beginPath()
    points.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...at(p)))
    g.stroke()
  }
  const figure = colour => {
    g.fillStyle = g.strokeStyle = colour
    g.lineCap = g.lineJoin = 'round'
    fill(body)
    stroke(Array.from({ length: 21 }, (_, i) => [.13 + i*.037, bed(.13 + i*.037) - .05]), 18)
    for (const [s, e] of [[-1, .13], [1, .87]]) {
      const ring = [e + s*.085, bed(e) + .12]
      for (const k of [-.07, -.02, .04, .09]) stroke([[e, bed(e) - .05 + k], ring], 5)
      g.lineWidth = 6
      g.beginPath(); g.arc(...at(ring), 10, 0, Math.PI*2); g.stroke()
      stroke([ring, [ring[0] + s*.05, 1.25]], 7)
    }
    stroke([[.36, .44], [.405, .2]], 27)
    stroke([[.405, .2], [.43, -.03]], 19)
    for (const tip of [[.418, -.12], [.432, -.15], [.447, -.13], [.458, -.07]]) stroke([[.43, -.03], tip], 8)
  }
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H)
  g.globalCompositeOperation = 'lighter'
  g.filter = 'blur(2px)'
  figure('#f00')
  g.fillStyle = '#0f0'; fill(head)
  g.filter = 'blur(11px)'
  figure('#00f'); fill(head)
  const map = new T.CanvasTexture(c)
  map.wrapS = map.wrapT = T.ClampToEdgeWrapping
  return map
}

export function build({ T, add, rod, rand, group, card }) {
  const page = typeof document !== 'undefined' && !!document.createElementNS
  // ---- One cloth for everything of theirs: it takes each lit lamp's honey, however many there are. ----
  const lamps = { bedLamp: { value: BEDS.map(() => new T.Vector4()) }, bedStir: { value: BEDS.map(b => new T.Vector3(b.at[0], b.at[2], 0)) }, bedTime: { value: 0 } }
  const cloth = new T.MeshStandardMaterial({ vertexColors: true, roughness: .93, side: T.DoubleSide, normalScale: new T.Vector2(1.4, 1.4) })
  if (page) {
    const hessian = new T.TextureLoader().load('/textures/hessian_n.jpg')
    hessian.wrapS = hessian.wrapT = T.RepeatWrapping
    hessian.repeat.set(3, 3)
    cloth.normalMap = hessian
  }
  cloth.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, lamps)
    shader.vertexShader = `varying vec3 bedAt; uniform vec3 bedStir[${BEDS.length}]; uniform float bedTime;\n` + shader.vertexShader.replace('#include <project_vertex>', 'bedAt = (modelMatrix*vec4(transformed, 1.)).xyz;\n#include <project_vertex>').replace('#include <begin_vertex>', `#include <begin_vertex>
      // whatever does not stand at the world's origin is a blanket (or a cap): it breathes, and is pulled up
      if (abs(modelMatrix[3].x) > .5) {
        float pulled = 0.;
        for (int i = 0; i < ${BEDS.length}; i++) if (distance(bedStir[i].xy, modelMatrix[3].xz) < .02) pulled = bedStir[i].z;
        float high = clamp(transformed.y*4., 0., 1.);
        transformed.y += (.014*sin(bedTime*1.25 + modelMatrix[3].z*1.9) + .07*pulled)*high;
        transformed.x += .17*pulled;
      }`)
    shader.fragmentShader = `uniform vec4 bedLamp[${BEDS.length}]; varying vec3 bedAt;\n` + shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      {
        vec3 n = inverseTransformDirection(normal, viewMatrix);
        for (int i = 0; i < ${BEDS.length}; i++) {
          if (bedLamp[i].w <= 0.) continue;
          vec3 to = bedLamp[i].xyz - bedAt;
          float d2 = dot(to, to);
          float wrap = clamp(dot(n, to*inversesqrt(d2 + 1e-4))*.75 + .25, 0., 1.);
          reflectedLight.directDiffuse += diffuseColor.rgb*vec3(1., .45, .13)*(bedLamp[i].w*wrap/(.12 + d2))*smoothstep(3.2, .4, d2);
        }
      }
      // wool and canvas: a weave and old stains of their own, and the fuzz that catches the sky at the edges
      {
        vec3 fp = bedAt*170.;
        float thread = sin(fp.x + fp.z*.3)*sin(fp.z - fp.y*.7) + sin(fp.y*1.3 + fp.x*.5)*.5;
        float near = 1. - smoothstep(1.5, 4.5, length(vViewPosition));
        float blot = sin(bedAt.x*19. + 2.*sin(bedAt.z*13.))*sin(bedAt.z*23. + 2.*sin(bedAt.y*17.));
        float wear = (1. + .2*thread*near)*(1. + .14*blot);
        reflectedLight.directDiffuse *= wear; reflectedLight.indirectDiffuse *= wear;
        float graze = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.);
        reflectedLight.indirectDiffuse += (diffuseColor.rgb*.5 + .035)*vec3(.22, .34, .62)*graze*.5;
      }
      // the moon's cold share, so that nothing of theirs is a black hole
      reflectedLight.indirectDiffuse += diffuseColor.rgb*vec3(.11, .18, .34);`)
  }
  cloth.customProgramCacheKey = () => 'bed-cloth'
  const mesh = (geometry, parent = group) => {
    const m = new T.Mesh(geometry, cloth)
    m.receiveShadow = m.castShadow = true
    parent.add(m)
    return m
  }
  // A piece of one colour, ready to be drawn with the rest.
  const tinted = (geometry, colour) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry, c = new T.Color(colour), n = g.attributes.position.count
    const data = new Float32Array(n*3)
    for (let i = 0; i < n; i++) c.toArray(data, i*3)
    g.setAttribute('color', new T.BufferAttribute(data, 3))
    if (!g.attributes.uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(n*2), 2))
    return g
  }
  // A soft thing that has been lain on: a ball pushed into lumps (cloth), or into locks (hair), then sized.
  const heaped = (g, seed, deep, size, fine = 1) => {
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
      const k = 1 + deep*lumpy((x*2.1 + z*1.3)*fine + seed, (y*2.4 - z)*fine - seed) + deep*.35*lumpy(x*9*fine + seed, (z + y)*8*fine)
      p.setXYZ(i, x*k*size[0], y*k*size[1], z*k*size[2])
    }
    g.computeVertexNormals()
    return g
  }
  // Set down on a bed at u along it: it follows the sag and the cup, so nothing shows through the canvas.
  const laid = (g, u, up) => {
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + u, z = p.getZ(i)
      p.setXYZ(i, x, Math.max(bed(x, z/broad(x)) + .008, bed(x, z/broad(x)) + up + p.getY(i)), z)
    }
    g.computeVertexNormals()
    return g
  }
  const still = []
  const paint = (geometry, colour) => still.push(tinted(geometry, colour))
  const line = (a, b, r, colour, sides = 5) => {
    const from = new T.Vector3(...a), d = new T.Vector3(...b).sub(from)
    paint(new T.CylinderGeometry(r, r, d.length(), sides, 1, true).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize()))
      .translate(a[0] + d.x/2, a[1] + d.y/2, a[2] + d.z/2), colour)
  }
  const together = list => {
    const all = new T.BufferGeometry()
    for (const name of ['position', 'normal', 'uv', 'color']) {
      const size = name === 'uv' ? 2 : 3, data = new Float32Array(list.reduce((a, g) => a + g.attributes[name].array.length, 0))
      let at = 0
      for (const g of list) { data.set(g.attributes[name].array, at); at += g.attributes[name].array.length }
      all.setAttribute(name, new T.BufferAttribute(data, size))
    }
    for (const g of list) g.dispose()
    return all
  }
  const boot = [[0, .02], [.055, .02], [.06, .1], [.078, .3], [.066, .3], [.052, .12]].map(([r, y]) => new T.Vector2(r, y))
  const oneBoot = (at, colour = 0x4a3420) => {
    paint(at(new T.LatheGeometry(boot, 14)), colour)
    paint(at(new T.SphereGeometry(.066, 12, 8).scale(1, .72, 2).translate(0, .045, .08)), colour)
    paint(at(new T.BoxGeometry(.13, .022, .28).translate(0, .011, .07)), 0x1c140e)
  }

  // ---- The hammocks. ----
  const wallLines = []
  const beds = BEDS.map((b, n) => {
    const [x, y, z] = b.at, [hx, hz] = b.head, yaw = Math.atan2(-hz, hx)
    // a point of the bed's own space, in the world
    const out = (u, up, v) => [x + hx*u - hz*v, y + up, z + hz*u + hx*v]
    const canvas = new T.PlaneGeometry(2*HALF, 2, 56, 20).rotateX(-Math.PI/2), p = canvas.attributes.position
    const tints = new Float32Array(p.count*3), cream = new T.Color()
    // the side of the bed that faces the way through
    const side = -(b.arm || -1)
    // a point of the canvas: it gathers into pleats towards the rings, and its edges are slack and wavy
    const skin = (u, v) => {
      const end = Math.abs(u)**3, edge = Math.abs(v)**5
      return [u*HALF, bed(u, v) + .024*end*Math.sin(v*17 + n + u*3) + .011*lumpy(u*9 + n, v*5) + edge*.022*lumpy(u*13 - n, v > 0 ? 3 : 8),
        v*broad(u) + edge*Math.sign(v)*.022*lumpy(u*8 + n*2, v > 0 ? 1 : 6)]
    }
    const own = .8 + .2*lumpy(n*2.3, 1)
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i)/HALF, v = Math.max(-1, Math.min(1, p.getZ(i)))
      p.setXYZ(i, ...skin(u, v))
      cream.set(Math.abs(Math.abs(v) - .74 - .02*(n % 3)) < .07 + .02*(n % 2) ? [0x55442c, 0x5a3024, 0x2e3a48][n % 3] : 0x7a6c54)
      // stained in the belly where people have lain, black along the edge where they climb in
      cream.multiplyScalar(own*(.86 + .2*lumpy(u*6 + n, v*4)) * (1 - .28*Math.max(0, lumpy(u*3 - n*4, v*2.5))) * (1 - .35*v**8) * (1 - .2*Math.abs(u)**4)
        * (1 - .14*Math.abs(Math.sin(v*17 + n + u*3))*Math.abs(u)**3)).toArray(tints, i*3)
    }
    canvas.setAttribute('color', new T.BufferAttribute(tints, 3))
    canvas.computeVertexNormals()
    canvas.rotateY(yaw).translate(x, y, z)
    still.push(canvas.toNonIndexed())
    // the rope sewn into both edges
    for (const v of [-1, 1]) for (let i = 0; i < 20; i++) {
      const a = skin(i/10 - 1, v), c = skin((i + 1)/10 - 1, v)
      line(out(a[0], a[1], a[2]), out(c[0], c[1], c[2]), .011, 0x4a3c28, 5)
    }
    for (const s of [-1, 1]) {
      const ring = out(s*(HALF + .2), RISE + .1, 0), post = out(s*(HALF + .34), 0, 0)
      post[1] = 0
      const top = [post[0], 1.9, post[2]]
      for (let k = -3; k <= 3; k++) line(out(s*HALF*.985, bed(.985, k/3), k/3*broad(.985)), ring, .0045, 0x55452e, 4)
      line(ring, [top[0], top[1] - .12, top[2]], .011, 0x55452e)
      paint(new T.TorusGeometry(.03, .008, 6, 10).translate(...ring), 0x3a3430)
      // a ship's stanchion, black iron, with the hook the hammock hangs from
      line(post, top, .05, 0x1c1a1a, 10)
      paint(new T.TorusGeometry(.04, .011, 6, 12).translate(top[0], top[1] - .12, top[2]), 0x2a2624)
      paint(new T.CylinderGeometry(.062, .062, .05, 12).translate(top[0], top[1], top[2]), 0x151313)
      paint(new T.CylinderGeometry(.085, .11, .08, 12).translate(post[0], .04, post[2]), 0x151313)
      if (n < 3) wallLines.push([post, top, .03], [ring, top, .014])
    }
    if (n < 3) for (let i = -2; i < 2; i++) wallLines.push([out(i*.5, bed(i*.5, 0) + .08, 0), out((i + 1)*.5, bed((i + 1)*.5, 0) + .08, 0), .15])
    const cradle = new T.Group()
    cradle.position.set(x, y, z)
    cradle.rotation.y = yaw
    group.add(cradle)
    const cover = mesh(drape(T, ASSUMED, n*2.3 + 1, b.blanket, b.band, side), cradle)
    if (b.who) cover.userData.live = true // takes the sleeper's shape once they load: no bake can fit it
    // A rolled coat under the head.
    paint(laid(heaped(new T.SphereGeometry(1, 22, 16), n*3.7, .17, [.13, .07, .19]).rotateY((n % 3 - 1)*.18), .72, .066).rotateY(yaw).translate(x, y, z), [0x938c7c, 0x848478, 0x9a8c74][n % 3])
    if (!b.who || b.front) {
      // Turned away: only the hair over the edge of the blanket.
      paint(laid(heaped(new T.SphereGeometry(1, 30, 22), n*5.1, .14, [.127, .106, .115], 4), .56, .14).rotateY(yaw).translate(x, y, z), b.front ? 0x14100e : [0x241610, 0x4a3018, 0x6a625c, 0x14100e][n % 4]) // no second head beside a real one
      if (b.arm) paint(new T.CapsuleGeometry(.03, .24, 4, 8).rotateZ(.25).translate(.1, .12, (b.arm || 1)*(WIDE + .02)).rotateY(yaw).translate(x, y, z), b.front ? new T.Color(b.blanket).multiplyScalar(.45).getHex() : 0xb08060)
    }
    if (b.boots) {
      // Boots tied to each other by their laces, hung over the stanchion at the head.
      const top = out(HALF + .34, 0, 0)
      for (const s of [-1, 1]) {
        const at = [top[0] + .11 + s*.02, 1.1 + s*.07, top[2] + s*.09]
        line([top[0], 1.7, top[2]], [at[0], at[1] + .3, at[2]], .0045, 0xd8c8a0, 4)
        oneBoot(g => g.rotateX(s*.12).rotateY(s*.5).translate(...at))
      }
    }
    return { b, n, cradle, cover, side, person: /** @type {any} */ (null), stir: 0, lit: 0, face: new T.Vector3(...out(.74, bed(.74, 0) + .2, 0)) }
  })

  // ---- Their lamps: dark until a hand gives them light. ----
  const flameGeometry = new T.SphereGeometry(.032, 10, 8).scale(1, 2, 1), flameMaterial = new T.MeshBasicMaterial({ color: new T.Color(7, 3.2, .8), transparent: true, depthWrite: false })
  const hurricane = (x, y, z) => {
    const turned = (profile, colour) => paint(new T.LatheGeometry(profile.map(([r, h]) => new T.Vector2(r, h)), 16).translate(x, y, z), colour)
    turned([[0, 0], [.07, 0], [.076, .012], [.072, .042], [.042, .062], [.03, .074], [.03, .095], [0, .095]], 0x9a4a2c)
    turned([[.043, .24], [.058, .248], [.025, .268], [.032, .285], [.012, .298], [0, .298]], 0x8a3c24)
    turned([[.042, .092], [.048, .098], [.042, .106]], 0xb89a5a)
    turned([[.04, .23], [.047, .238], [.04, .246]], 0xb89a5a)
    for (const s of [-1, 1]) line([x + s*.068, y + .038, z], [x + s*.068, y + .25, z], .0055, 0x7a3c26)
    for (let i = 0; i < 4; i++) {
      const a = Math.PI/4 + i*Math.PI/2
      line([x + Math.cos(a)*.042, y + .095, z + Math.sin(a)*.042], [x + Math.cos(a)*.052, y + .17, z + Math.sin(a)*.052], .0022, 0xb8b0a0, 4)
      line([x + Math.cos(a)*.052, y + .17, z + Math.sin(a)*.052], [x + Math.cos(a)*.04, y + .235, z + Math.sin(a)*.04], .0022, 0xb8b0a0, 4)
    }
    paint(new T.TorusGeometry(.07, .0038, 5, 18, Math.PI*.9).rotateZ(Math.PI*.05).translate(x, y + .24, z), 0xb8b0a0)
  }
  /** @param {number[]} spot */
  const lantern = ([x, y, z]) => {
    // on an upturned crate, or on the planks
    if (y > .3) {
      // a slatted crate, open between the boards, knocked together and none of them quite straight
      const turn = lumpy(x*5, z*3)*.3, high = y - .03
      const board = (bx, by, bz, w, h, d, tint, lean = 0) => paint(new T.BoxGeometry(w, h, d).rotateZ(lean).translate(bx, by, bz).rotateY(turn).translate(x, 0, z), tint)
      for (const sx of [-.115, .115]) for (const sz of [-.115, .115]) board(sx, high/2, sz, .028, high, .028, 0x3a2818)
      const rows = Math.max(2, Math.round(high/.11))
      for (let i = 0; i < rows; i++) for (const [s, along] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) {
        const h = high/rows*.66, at = (i + .5)*high/rows, lean = .05*lumpy(i*3 + s, along + x), tint = [0x6a4a2c, 0x5a3c24, 0x75563a][(i + along + (s > 0 ? 1 : 0)) % 3]
        if (along) board(s*.132, at, 0, .012, h, .26, tint); else board(0, at, s*.132, .26, h, .012, tint, lean)
      }
      for (let i = 0; i < 3; i++) board((i - 1)*.092, y - .016, 0, .084, .02, .275 - .012*(i % 2), [0x7a5432, 0x6a4a2c, 0x80603c][i])
    }
    const first = still.length
    hurricane(x, y, z)
    for (const g of still.slice(first)) g.translate(-x, -y, -z).scale(1.35, 1.35, 1.35).translate(x, y, z)
    const flame = new T.Mesh(flameGeometry, flameMaterial)
    flame.position.set(x, y + .21, z)
    group.add(flame)
    return {
      flame, at: [x, y + .22, z],
      pool: card({ at: [x, .022, z], size: [1.7, 1.7], colour: [1, .4, .07], alpha: 0, additive: true, pitch: -Math.PI/2 }),
      glint: card({ at: [x, y + .32, z], size: [.045, .075], colour: [1.6, 2, 3], alpha: 0, additive: true, face: true }),
    }
  }
  const lanterns = BEDS.map(b => b.lamp ? lantern(b.lamp) : null)
  const watch = lantern(LAMP)

  // ---- The windbreak: canvas lashed to the deckhouse, and on it one sleeper, eight metres long. ----
  // The lantern's wash and the shadow are painted by one shader (PLACES.md 9): no shadow map to go stale.
  const uniforms = { mask: { value: shadowMap(T) }, weave: { value: null }, breath: { value: 0 }, turn: { value: 0 }, flick: { value: 1 },
    fist: { value: new T.Vector4() }, ends: { value: wallLines.map(() => new T.Vector4()) }, wide: { value: wallLines.map(() => 0) } }
  if (typeof document !== 'undefined' && document.createElementNS) {
    const weave = new T.TextureLoader().load('/textures/hessian_d.jpg')
    weave.wrapS = weave.wrapT = T.RepeatWrapping
    uniforms.weave.value = weave
  }
  const wind = new T.Mesh(new T.PlaneGeometry(8.4, 4.4, 84, 12).translate(7.6, 2.2, WALL), new T.ShaderMaterial({
    uniforms,
    vertexShader: `varying vec2 q; varying vec3 world;
      void main(){
        q = uv;
        vec3 p = position;
        // it hangs in folds, and sags between its lashings
        p.z += .035*sin(p.x*7.3 + sin(p.y*1.7))*(1.1 - uv.y) + .02*sin(p.x*17.);
        p.y -= .05*abs(sin(p.x*5.07))*uv.y*uv.y;
        vec4 w = modelMatrix*vec4(p, 1.);
        world = w.xyz;
        gl_Position = projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader: `uniform sampler2D mask, weave; uniform float breath, turn, flick, wide[${wallLines.length}]; uniform vec4 fist, ends[${wallLines.length}]; varying vec2 q; varying vec3 world;
      float body(vec2 at, float rise){
        // the chest lifts; only what is above the floor line moves
        float chest = exp(-pow((at.x - .37)/.11, 2.));
        vec2 b = vec2(at.x, .36 + (at.y - .36)/(1. + rise*chest*step(.36, at.y)));
        // the head turns about the neck
        vec2 neck = vec2(.25, .46), d = (at - neck)*vec2(1.9, 1.);
        float c = cos(turn), n = sin(turn);
        vec2 h = neck + vec2(c*d.x - n*d.y, n*d.x + c*d.y)/vec2(1.9, 1.);
        float sharp = max(texture2D(mask, b).r, texture2D(mask, h).g);
        float soft = texture2D(mask, b).b;
        return mix(sharp, soft, smoothstep(.35, .95, at.y)*.4);
      }
      void main(){
        vec2 from = world.xy - vec2(7.5, .9);
        float reach = length(from*vec2(.72, 1.));
        float pool = pow(max(1. - reach/5.4, 0.), 1.5);
        float shade = body(q, .11*breath);
        float cloth = texture2D(weave, world.xy*.9).g;
        float fold = .9 + .08*sin(world.x*7.3 + sin(world.y*1.7) + 1.4) + .04*sin(world.x*17. + world.y);
        float seam = 1. - .35*smoothstep(.012, 0., abs(fract(world.x/1.37) - .5)*1.37);
        vec3 warm = vec3(1., .33, .035)*pool*1.15*flick*(1. - .96*shade)*(1. - .7*fist.w);
        vec3 moon = mix(vec3(.01, .014, .03)*(.5 + .5*q.y), vec3(.012, .006, .003), shade);
        vec3 colour = (warm + moon)*(.45 + 1.1*cloth)*fold*seam;
        // a closed hand carried past: the ropes and hammocks in front of it, thrown large on the canvas
        if (fist.w > 0.) {
          float free = 1.;
          for (int i = 0; i < ${wallLines.length}; i++) {
            if (wide[i] <= 0.) continue;
            vec2 a = ends[i].xy, b = ends[i].zw - a, d = world.xy - a;
            float off = length(d - b*clamp(dot(d, b)/max(dot(b, b), 1e-5), 0., 1.));
            free *= 1. - .88*(1. - smoothstep(wide[i]*.7, wide[i]*1.35 + .012, off));
          }
          float near = 1. - smoothstep(1.2, 4.6, length(world.xy - fist.xy));
          colour += vec3(1.1, .42, .08)*fist.w*near*free*(.45 + 1.1*cloth)*fold*seam;
        }
        gl_FragColor = vec4(colour, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  wind.name = 'the shadow wall'
  group.add(wind)
  rod('steel', [3.3, 4.42, WALL - .03], [11.9, 4.42, WALL - .03], .045, 0x6a6258, 8)
  for (let x = 3.45; x < 11.8; x += .62) {
    add('skin', new T.TorusGeometry(.05, .011, 6, 10).translate(x, 4.38, WALL + .03), 0x6a5a44)
    rod('skin', [x, 4.4, WALL + .03], [x + (rand() - .5)*.3, 4.85, WALL - .2], .008, 0x8a7a5a, 4)
  }
  for (let x = 3.6; x < 11.7; x += .55 + rand()*.3) add('wool', new T.CapsuleGeometry(.09, .24, 4, 10).rotateZ(Math.PI/2 + (rand() - .5)*.2).scale(1, .75, 1).translate(x, .07, WALL + .12), [0x6a6250, 0x5a5448, 0x73654c][Math.floor(rand()*3)])

  // ---- What they set down before they slept. ----
  for (const [x, z, yaw] of [[7.95, -4.55, .4], [9.6, -3.0, 2], [3.6, -2.4, 1.2]]) {
    for (const side of [0, 1]) {
      const at = g => g.translate(side*.17 - .08, 0, side*.04).rotateY(yaw).translate(x, 0, z)
      add('skin', at(new T.LatheGeometry(boot, 14).rotateZ(side && rand() < .5 ? .2 : 0)), 0x3a2a1c)
      add('skin', at(new T.SphereGeometry(.066, 14, 10).scale(1, .72, 2).translate(0, .045, .09)), 0x3a2a1c)
      add('skin', at(new T.BoxGeometry(.13, .022, .29).translate(0, .011, .08)), 0x14100c)
    }
  }
  for (const [x, z, tint] of [[7.62, -4.6, 0x8a9498], [7.85, -4.95, 0x5a7a8a], [6.85, -4.55, 0xb8ac90]]) {
    add('steel', new T.CylinderGeometry(.045, .04, .1, 14, 1, true).translate(x, .05, z), tint)
    add('steel', new T.TorusGeometry(.03, .008, 6, 10).translate(x + .055, .05, z), tint)
  }
  add('steel', new T.CylinderGeometry(.06, .06, .26, 14).translate(8.0, .13, -4.75), 0x4a6a5a)
  add('steel', new T.CylinderGeometry(.03, .045, .06, 12).translate(8.0, .29, -4.75), 0xa8a8a0)
  for (const [x, z, yaw, w, h, d, tint] of [[9.9, -5.6, .2, .62, .42, .4, 0x6a4a2c], [9.95, -5.55, -.15, .46, .3, .34, 0x8a2a20], [3.85, -5.0, .7, .5, .34, .36, 0x3a4a5a]]) {
    const y = x === 9.95 ? .57 : h/2
    add('wool', new T.BoxGeometry(w, h, d, 2, 2, 2).rotateY(yaw).translate(x, y, z), tint)
    for (const s of [-.3, .3]) add('skin', new T.BoxGeometry(.035, h + .012, d + .012).translate(s*w, 0, 0).rotateY(yaw).translate(x, y, z), 0x2a1c12)
  }

  // Flight deck: the landing ring and its H, worn but still there, and the windsock over the sleepers.
  {
    const x = 2.6, z = -1.3
    const worn = hex => new T.Color(hex).multiplyScalar(.34 + .14*rand())
    for (let a = 0; a < Math.PI*2;) {
      const run = .03 + rand()*.16
      if (rand() > .12) add('wool', new T.RingGeometry(3.08 + rand()*.02, 3.34 + rand()*.02, 3, 1, a, run + .002).rotateX(-Math.PI/2).translate(x, .016, z), worn(0xb89038))
      a += run + (rand() < .08 ? rand()*.12 : 0)
    }
    for (const [dx, w, d] of [[-.85, .34, 2.5], [.85, .34, 2.5], [0, 1.36, .34]]) {
      const along = d > w, long = along ? d : w, thin = (along ? w : d)/10
      for (let i = 0; i < 10; i++) for (let u = 0; u < long;) {
        const run = Math.min(long - u, .06 + rand()*rand()*1.1)
        if (rand() > (i === 0 || i === 9 ? .5 : .1)) add('wool', new T.PlaneGeometry(along ? thin : run, along ? run : thin).rotateX(-Math.PI/2)
          .translate(x + dx + (along ? -w/2 + thin*(i + .5) : -w/2 + u + run/2), .017 + i*.00005, z + (along ? -d/2 + u + run/2 : -d/2 + thin*(i + .5))), worn(0xb0aea4))
        u += run + rand()*rand()*.14
      }
    }
    const foot = [7.6, 0, -6.9], head = [7.6, 5.7, -6.9]
    rod('steel', foot, head, .06, 0xd8d4c4, 8)
    // Five bands, filled by a light wind and drooping.
    for (let i = 0; i < 5; i++) {
      const r = .34 - i*.045, len = .34
      add('paint', new T.CylinderGeometry(r - .045, r, len, 16, 1, true).rotateZ(Math.PI/2 + .14 + i*.07).translate(7.6 - .26 - i*.32, 5.64 - i*i*.022, -6.9), i % 2 ? 0xc8c2b4 : 0xb8501a)
    }
  }

  // Breath in the cold: a small cloud over each near mouth.
  const BREATHE = [0, 2, 3, 4]
  const breath = BREATHE.map(() => card({ at: [0, -1, 0], size: [.2, .15], colour: 0x9aa8c4, alpha: 0, face: true }))

  // Lio's hands have something to do: a boot with its lace out.
  const lace = new T.Group()
  {
    const keep = still.length
    oneBoot(g => g.rotateZ(1.35).translate(.12, -.02, 0))
    for (let i = 0; i < 9; i++) line([-.05 + i*.01, .05 + .03*Math.sin(i), .02*Math.sin(i*2.1)], [-.04 + i*.01, .05 + .03*Math.sin(i + 1), .02*Math.sin(i*2.1 + 2.1)], .004, 0xd8c8a0, 3)
    mesh(together(still.splice(keep)), lace)
  }
  lace.position.set(0, -5, 0)
  group.add(lace)

  // Everything that never moves, in one draw.
  mesh(together(still)).name = 'hammocks'

  // ---- The people: real ones, laid in once the cast has loaded. ----
  const v = new T.Vector3(), w = new T.Vector3(), q = new T.Quaternion(), turn = new T.Quaternion(), UP = new T.Vector3(0, 1, 0)
  // Asleep, the pose never changes: the bones are worked out and sent to the card again only when the whole body is
  // moved (turning over), and whoever is out of view is not drawn.
  function freeze(/** @type {any} */ mesh) {
    if (!mesh.isSkinnedMesh) return
    mesh.computeBoundingSphere()
    mesh.boundingSphere.radius *= 1.15
    mesh.frustumCulled = true
    mesh.userData.still = true // frame.js: no motion to draw
    const skeleton = mesh.skeleton, work = skeleton.update.bind(skeleton), now = skeleton.bones[0].matrixWorld.elements, was = new Float64Array(16)
    skeleton.update = () => {
      if (was.every((value, i) => value === now[i])) return
      was.set(now)
      work()
    }
  }
  function lay(one) {
    const { b, n, cradle, side } = one, body = deck.make(b.who, !!b.child)
    if (!body) return
    const to = b.flip ? -1 : 1, [x, y, z] = b.at, head = new T.Vector3(b.head[0]*to, 0, b.head[1]*to), root = body.group
    root.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(head.clone().cross(UP), head, UP))
    // the front two lie corner to corner, as one does in a hammock: the head out over the edge you come past
    if (b.front) root.quaternion.premultiply(turn.setFromAxisAngle(UP, -.4*head.z))
    root.position.set(x, y, z)
    group.add(root)
    // eyes shut; on their back, the head up on the coat and the knees a little bent, as a hammock makes them
    body.expression.blink = 1
    const rest = [[-.2, -.95, .14], [.82, -.3, .42]], other = [[.22, -.95, .12], [-.8, -.12, .46]]
    const pose = { body: 1, drop: 0, speed: 0, spine: [0, .95, .3], head: [0, .86, .5], wR: 1, wL: 1,
      // (lying the other way round, it is their other arm that is on your side)
      armR: (b.arm || 0)*to === -1 ? [[-.86, -.22, .28], [-.3, -.3, -.9]] : rest, armL: (b.arm || 0)*to === 1 ? [[.86, -.22, .28], [.3, -.3, -.9]] : other,
      legs: [[.06, -.95, .3], [.02, -.99, -.12]] }
    for (let i = 0; i < 4; i++) body.apply(pose, .4)
    root.updateMatrixWorld(true)
    const bone = name => body.person?.bones['Bip01 ' + name]
    const spin = (joint, axis, angle) => {
      if (!joint) return
      joint.parent.getWorldQuaternion(q)
      turn.setFromAxisAngle(axis, angle).multiply(q)
      joint.quaternion.premultiply(q.invert().multiply(turn))
      joint.updateMatrixWorld(true)
    }
    spin(bone('Head'), head, b.face*(b.front ? 1 : .75))
    // thrown back a little, so that you see a face and not the crown of a head
    if (b.front) spin(bone('Head'), new T.Vector3().crossVectors(UP, head), .55)
    if (bone('Pelvis')) {
      const down = b.child ? .18 : .06
      bone('Pelvis').getWorldPosition(v)
      // and clear of the stanchion that stands between you and their face, propped up out of the canvas
      root.position.add(w.set(x - head.x*down - (b.front ? .06 : 0), y + (b.front ? .21 : .15), z - head.z*down).sub(v))
      root.updateMatrixWorld(true)
      // the blanket takes their real shape
      cradle.updateMatrixWorld(true)
      const at = name => {
        const p = cradle.worldToLocal(bone(name).getWorldPosition(new T.Vector3()))
        return p.set(p.x*to, p.y, p.z*to) // in the blanket's own space, +x to their head
      }
      const chest = at('Spine2'), hips = at('Pelvis'), shape = [[chest.x, chest.y, chest.z, hips.x, hips.y, hips.z, b.child ? .11 : .15]]
      for (const s of ['L', 'R']) {
        const knee = at(s + ' Calf'), foot = at(s + ' Foot')
        // a child's feet are left out in the cold
        const end = b.child ? knee.clone().lerp(foot, .55) : foot
        shape.push([hips.x, hips.y, hips.z, knee.x, knee.y, knee.z, b.child ? .065 : .09], [knee.x, knee.y, knee.z, end.x, end.y, end.z, b.child ? .045 : .065])
      }
      one.cover.geometry.dispose()
      one.cover.geometry = drape(T, shape, n*2.3 + 1, b.blanket, b.band, side*to, b.front ? .26 : .4)
      if (b.flip) one.cover.rotation.y = Math.PI
      if (b.child) one.cover.scale.x = .8
      bone('Head').getWorldPosition(one.face)
      one.face.y += .08
      if (b.cap) {
        // a cap pulled down over the eyes
        const cap = new T.Group()
        mesh(tinted(new T.SphereGeometry(.112, 18, 10, 0, Math.PI*2, 0, Math.PI*.5).scale(1, .62, 1.08), n > 3 ? 0x2a3a52 : 0x4a4032), cap)
        mesh(tinted(new T.CylinderGeometry(.075, .075, .012, 18, 1, false, -Math.PI/2, Math.PI).translate(0, 0, .07), 0x2e261c), cap)
        cap.position.copy(one.face).addScaledVector(head, .045)
        cap.position.y += .055
        cap.quaternion.setFromUnitVectors(UP, w.copy(UP).addScaledVector(head, .55).normalize())
        group.add(cap)
      }
    }
    // named apart, so they do not move the numbers the bake knows the unnamed meshes by
    root.traverse(o => { if (/** @type {any} */ (o).isMesh) { o.castShadow = false; if (b.front) o.name = 'front sleeper' } })
    root.updateMatrixWorld(true)
    root.traverse(freeze)
    one.person = { root, position: root.position.clone(), quaternion: root.quaternion.clone(), hips: new T.Vector3(x, y + .15, z), head }
  }

  // Her ending: you stayed (or left him a lamp), and the deck wakes. Every hammock's lantern takes, one after
  // another from the far end, and strings of paper lanterns light outward from over Lio's head, in a wave.
  const wave = (() => {
    const lanterns_ = []
    const eye = [-7.6, 1, -18.95], ahead = [-.99, 0, -.14], side = [-.14, 0, .99]
    const at = (far, across, y) => [eye[0] + ahead[0]*far + side[0]*across, y, eye[2] + ahead[2]*far + side[2]*across]
    const HONEY = [3.4, 1.7, .45], ROSE = [3.4, .9, .5], CREAM = [3, 2.4, 1.3]
    for (const [n, [a, b, drop]] of /** @type {[number[], number[], number][]} */ ([
      [[3.2, -4, 3.1], [3.6, 4, 3], .5], [[4.6, -5.2, 3.7], [4.4, 5.2, 3.8], .6],
      // along the deckhouse wall, three tiers
      [[5.85, -6, 2], [5.85, 6, 2], .3], [[5.85, -6, 3.2], [5.85, 6, 3.1], .4], [[5.85, -6, 4.4], [5.85, 6, 4.5], .45],
      // and away over the open side
      [[9, 4, 4.5], [20, 13, 9], 1.2], [[8, 6.5, 2.8], [17, 16, 6], 1],
    ]).entries()) {
      sag(at(...a), at(...b), a[0] > 7 ? 17 : 12 + n, drop).forEach((p, i, all) => {
        const when = .2 + n*.38 + Math.abs(i - (all.length - 1)/2)*.07
        lanterns_.push({ at: p, delay: when, colour: [HONEY, HONEY, CREAM, ROSE][(i + n) % 4], scale: a[0] > 7 ? 1.5 : .8 })
      })
    }
    const part = glints(T, 'deck lanterns', lanterns_, { shape: new T.SphereGeometry(.09, 12, 9).scale(1, 1.3, 1) })
    group.add(part.group)
    // their light on the planks and on the deckhouse wall, so they read as lamps and not as dots in the black
    const washes = [
      pool(T, { at: at(3.4, 0, .05), turn: [-Math.PI/2, 0, 0], size: [10, 10], colour: [.13, .065, .024], from: .4, over: 2.4 }),
      pool(T, { at: at(5.9, -1.8, 2.6), turn: [0, Math.atan2(-ahead[0], -ahead[2]), 0], size: [10, 6], colour: [.26, .14, .06], from: 1, over: 2.2 }),
    ]
    for (const wash of washes) group.add(wash.mesh)
    return { update(t) { part.update(t); for (const wash of washes) wash.update(t) } }
  })()

  // All of them behind the loading screen (plays/sleepers.js calls this when the cast is in): laid on the place's
  // first frame they held the page for 0.6 s after Start.
  deck.lay = () => {
    group.updateMatrixWorld(true)
    if (deck.make) for (const one of beds) if (one.b.who && !one.person) lay(one)
  }
  deck.lay()

  const from = new T.Vector3(), target = new T.Vector3()
  return {
    frame(dt, time, state) {
      const end = since('flight-deck', dt)
      wave.update(end)
      // the hammocks' own, from the farthest to the one beside him
      if (end) for (let i = beds.length - 1; i >= 0; i--) if (end > .3 + (beds.length - 1 - i)*.3) deck.lit[beds[i].n] = true
      // Chests rise and fall, slowly, no two together.
      lamps.bedTime.value = time % 600
      if (deck.make) for (const one of beds) if (one.b.who && !one.person) lay(one)
      const flick = .95 + .03*Math.sin(time*11) + .02*Math.sin(time*29 + 1)
      let coal = 0
      for (const one of beds) {
        const { n } = one, lamp = lanterns[n]
        deck.stir[n] = Math.max(0, deck.stir[n] - dt)
        one.stir += (Math.min(1, deck.stir[n]) - one.stir)*Math.min(1, dt*2.2)
        // stirring, they pull the blanket up
        lamps.bedStir.value[n].z = one.stir
        const p = one.person
        if (p) {
          // Too much light: they turn over.
          turn.setFromAxisAngle(p.head, -.85*one.stir*one.side)
          p.root.quaternion.multiplyQuaternions(turn, p.quaternion)
          p.root.position.copy(p.position).sub(p.hips).applyQuaternion(turn).add(p.hips)
          p.root.position.y += .05*one.stir
        }
        if (!lamp) continue
        one.lit += ((deck.lit[n] ? 1 : 0) - one.lit)*Math.min(1, dt*(deck.lit[n] ? 2.5 : 9))
        const k = one.lit*flick
        lamp.flame.scale.setScalar(Math.max(.001, k))
        lamp.pool.material.opacity = .28*k
        lamp.glint.material.opacity = deck.glint === n && !deck.lit[n] ? Math.max(0, Math.sin(time*3.2))**6 : 0
        lamps.bedLamp.value[n].set(lamp.at[0], lamp.at[1] + .06, lamp.at[2], .3*k)
        if (k > .05 && deck.coals && coal < deck.coals.length) {
          // honey on the face: between it and the flame, and a little above
          from.set(...lamp.at).sub(one.face).setY(0).normalize()
          deck.coals[coal++].set(one.face.x + from.x*.3, one.face.y + .16, one.face.z + from.z*.3, .13*k)
        }
      }
      // the lamp left burning, in the slot after the last bed with no lamp of its own
      lamps.bedLamp.value[BEDS.length - 1].set(LAMP[0], LAMP[1] + .2, LAMP[2], .1*flick)
      watch.flame.scale.setScalar(flick)
      watch.pool.material.opacity = .14*flick
      breath.forEach((puff, i) => {
        const one = beds[BREATHE[i]], t = (time*1.25 + i*1.9)/(Math.PI*2) % 1
        puff.material.opacity = t < .55 ? .09*Math.sin(t/.55*Math.PI) : 0
        puff.scale.setScalar(.5 + t*1.5)
        puff.position.copy(one.face)
        puff.position.y += .06 + t*.2
      })

      // The deck's own honey light goes to the lamp lit last; the shadow lamp to a closed hand, or to that lamp.
      const last = deck.last >= 0 && deck.lit[deck.last] ? lanterns[deck.last] : null
      const at = last ? last.at : [LAMP[0] - .2, .5, LAMP[2] + .5]
      const moon = deck.stop === 1 && !(last && deck.last >= 3)
      const key = deck.face ? [LIO[0], 1.5, LIO[1], 2.4, 0xffa648] : moon ? [-1.1, 3.3, -8.6, 5, 0x86a2ff] : [at[0], at[1] + .75, at[2] + .15, last ? 2.8 : 2.2, 0xffa648]
      mood.key.at[0] = key[0]
      mood.key.at[1] = key[1]
      mood.key.at[2] = key[2]
      mood.key.power = key[3]*flick
      mood.key.colour = mood.key.woken = key[4]
      // honey on Lio's cheek
      if (deck.face && deck.coals && coal < deck.coals.length) deck.coals[coal++].set(deck.face.x, deck.face.y, deck.face.z, .09*flick)
      const spot = state.spot, fist = deck.fist
      if (spot) {
        if (fist) {
          spot.position.set(fist.x, fist.y, fist.z)
          target.set(fist.x + fist.dx*4, fist.y + fist.dy*4, fist.z + fist.dz*4)
        } else if (last) {
          spot.position.set(at[0], at[1] + .03, at[2])
          target.set(at[0] + (at[0] > beds[deck.last].b.at[0] ? -1.2 : 1.2), at[1] + 1, at[2] - 1.6)
        }
        spot.intensity = fist ? 16*fist.k : last ? 5*flick : 0
        spot.color.setRGB(1, .4, .09)
        spot.angle = 1.25
        spot.penumbra = .7
        spot.distance = 14
        spot.decay = 1.6
        spot.target.position.copy(target)
        spot.target.updateMatrixWorld()
      }
      uniforms.fist.value.set(fist?.x || 0, fist?.y || 0, fist?.z || 0, fist?.k || 0)
      if (fist) wallLines.forEach(([a, c, r], i) => {
        // where each rope and bed falls on the canvas, seen from the hand
        const seen = [a, c].every(end => end[2] < fist.z - .25 && end[2] > WALL + .05)
        const ta = seen ? (WALL - fist.z)/(a[2] - fist.z) : 0, tc = seen ? (WALL - fist.z)/(c[2] - fist.z) : 0
        uniforms.ends.value[i].set(fist.x + (a[0] - fist.x)*ta, fist.y + (a[1] - fist.y)*ta, fist.x + (c[0] - fist.x)*tc, fist.y + (c[1] - fist.y)*tc)
        uniforms.wide.value[i] = seen ? r*Math.min(3, (ta + tc)/2)*1.5 : 0
      })

      while (deck.coals && coal < deck.coals.length) deck.coals[coal++].w = 0
      // The boot in Lio's hands.
      if (!deck.held) lace.position.y = -5
      else if (lace.position.distanceTo(deck.held) > .25) lace.position.copy(deck.held)

      uniforms.breath.value = Math.sin(time*1.25)
      uniforms.flick.value = flick
      // The old man in front of the canvas stirs, and so does his shadow.
      uniforms.turn.value = beds[2].stir*.14
    },
  }
}
