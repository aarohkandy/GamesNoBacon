// BLACKOUT lighting. The sodium emergency lamps are baked once into a small 3D
// grid (colour, dominant direction, sky visibility) with box shadows, so every
// patched surface pays two texture reads however many lamps there are.
import * as T from 'three'
import { burstLight, shoulder } from './flash.js'
import { boxes } from '../shared/ridge.js'
import { relayShutter } from '../shared/arena.js'
import { extensions } from '../shared/extensions.js'
import { PLACES } from './places.js'
import { MOODS } from './blackout-moods.js'
import { ART, at as stopAt } from './places-art/index.js'

// Old sodium, not orange paint: linear green stays above .5 and blue above .2.
const SODIUM = 0xffc084, DIM = 0xffbd7e
// [x, y, z, power, range, colour, fixture]
/** @type {[number, number, number, number, number, number?, boolean?][]} */
const placed = [
  [-18,3.15,31.62,1,11], [18.6,3.25,28.62,1,11], [-13,3.1,24.38,.85,10], [8.12,3.2,20.6,.9,10],
  [-6.6,3.25,7.92,1,11], [-2.6,3.92,1.6,.6,8,DIM], [5.6,3.92,-1.9,.5,8,DIM], [-12.12,3.2,3.2,.7,9],
  [-22.4,3.42,19.5,.6,8,DIM], [-33.2,2.25,3.45,.6,8], [-19.6,3.3,-15.62,1.1,12], [17.4,3.2,-31.62,.9,11],
  [-17,2.9,-31.62,.6,9], [-3.48,3.35,-14.6,.9,11], [18.2,4.55,-6.6,.8,10,DIM], [25.8,4.55,-13.4,.7,10,DIM],
  [20.2,3.45,11.4,.55,8,DIM], [27.6,3.05,18.88,.9,10], [32.62,3.05,9.6,.8,10], [33.2,4.95,-6.6,.8,8,DIM], [28.4,2.4,-4.4,.35,6,DIM,false],
  [-29.88,3.2,19,.8,10], 
  [-10.62,3.2,21.4,.75,10], [9.6,3.1,-.2,.5,9,DIM],
  [26.3,2.62,12.3,.45,7,DIM], [1,2.05,11.62,.4,7,DIM],
  // Candles behind glass: baked glow only, no fixture.
  [-20.4,4.5,32-.45,.16,4,0xffc084,false], [12.1,4.6,24.4,.14,4,0xffc084,false],
]
/** @type {{ x: number, y: number, z: number, power: number, range: number, color: T.Color, fixture: boolean, stage: string, pole: boolean, lit: boolean, own?: boolean, key?: boolean, wake?: boolean, open?: boolean, dim?: number, stops?: number[] | null }[]} */
export const lamps = placed.map(([x,y,z,power,range,color=SODIUM,fixture=true], i) => ({ x, y, z, power, range, color: new T.Color(color), fixture, stage: '', pole: false, lit: !fixture || i%2 === 0 }))

// One lamp behind each stop's crew, so they stand as silhouettes against its pool.
const within = (x, z, pad) => boxes.some(b => !(b.y > 0) && b.h > 1 && Math.abs(x-b.x) < b.w/2+pad && Math.abs(z-b.z) < b.d/2+pad)
for (const place of PLACES) if (place.map === 'ridge') for (const [stop, { at, waves }] of place.stops.entries()) {
  // A stop without waves uses its look point: an average of nothing is NaN and turns the whole map black.
  const look = place.stops[stop].look
  const cx = waves.length ? waves.reduce((sum, w) => sum + w[1], 0)/waves.length : look.x, cz = waves.length ? waves.reduce((sum, w) => sum + w[2], 0)/waves.length : look.z
  const away = Math.hypot(cx-at.x, cz-at.z) || 1, dx = (cx-at.x)/away, dz = (cz-at.z)/away
  let reach = 3.2
  while (reach > -1 && (within(cx+dx*reach, cz+dz*reach, .3) || Math.max(Math.abs(cx+dx*reach), Math.abs(cz+dz*reach)) > 35.5)) reach -= .2
  let x = cx+dx*reach, z = cz+dz*reach
  // This one would have stood on a walked route.
  if (place.id === 'orchid-row' && at === place.stops[2].at) z -= 1.3
  // At the first stop the mood's key lamp does this.
  if (stop) lamps.push({ x, y: 3.25, z, power: 1.5, range: 12, color: new T.Color(SODIUM), fixture: true, stage: place.id, pole: !within(x, z, .45), lit: false })
  // And one on a wall in view, so the walls and the wet street in front of the player read.
  const facing = Math.atan2(dz, dx)
  for (const turn of [.5, -.5, .75, -.75, .28, -.28]) {
    const ux = Math.cos(facing+turn), uz = Math.sin(facing+turn)
    let d = 3.5
    while (d < 11 && !within(at.x+ux*d, at.z+uz*d, .3)) d += .25
    const wx = at.x+ux*(d-.25), wz = at.z+uz*(d-.25)
    if (d >= 11 || within(wx, wz, .1) || waves.some(([, x, z]) => Math.hypot(wx-x, wz-z) < 5) || lamps.some(l => l.stage === place.id && Math.hypot(l.x-wx, l.z-wz) < 5)) continue
    lamps.push({ x: wx, y: 3.05, z: wz, power: 1, range: 10, color: new T.Color(DIM), fixture: true, stage: place.id, pole: false, lit: false })
    break
  }
}
// The walks between stops are not black voids: a lamp every few metres, on a wall where there is one.
for (const place of PLACES) if (place.map === 'ridge') {
  const route = [place.spawn, ...place.stops.map(s => s.at)]
  for (let i = 1; i < route.length; i++) {
    const a = route[i-1], b = route[i], run = Math.hypot(b.x-a.x, b.z-a.z) || 1
    const sx = (a.z-b.z)/run, sz = (b.x-a.x)/run
    for (let k = 1, n = Math.ceil(run/6); k < n; k++) {
      const px = a.x + (b.x-a.x)*k/n, pz = a.z + (b.z-a.z)*k/n
      if (lamps.some(l => l.fixture && (l.stage === place.id || (!l.stage && l.lit)) && Math.hypot(l.x-px, l.z-pz) < 4)) continue
      let spot = null
      for (const side of k%2 ? [1, -1] : [-1, 1]) for (let d = 1.4; d < 5.5 && !spot; d += .25) if (within(px+sx*side*d, pz+sz*side*d, .3)) {
        const x = px+sx*side*(d-.25), z = pz+sz*side*(d-.25)
        if (!within(x, z, .1)) spot = { x, z, pole: false }
      }
      if (!spot && !within(px+sx*2.4, pz+sz*2.4, .5)) spot = { x: px+sx*2.4, z: pz+sz*2.4, pole: true }
      // A lamp this close to a wave burns their faces white.
      if (spot && place.stops.some(({ waves }) => waves.some(([, x, z]) => Math.hypot(spot.x-x, spot.z-z) < 6))) spot = null
      // Never a post in the middle of what the player is looking at when a wave arrives.
      if (spot?.pole && place.stops.some(({ at, look }) => {
        const d = Math.hypot(spot.x-at.x, spot.z-at.z), l = Math.hypot(look.x-at.x, look.z-at.z) || 1
        return d < 15 && ((spot.x-at.x)*(look.x-at.x) + (spot.z-at.z)*(look.z-at.z))/(d*l || 1) > .8
      })) spot = null
      if (spot) lamps.push({ ...spot, y: 3.1, power: 1, range: 9, color: new T.Color(DIM), fixture: true, stage: place.id, lit: false })
    }
  }
}
// The vendor's lantern on Orchid Row.
lamps.push({ x: -23.1, y: 1.8, z: 22.75, power: .8, range: 7, color: new T.Color(SODIUM), fixture: true, stage: 'orchid-row', pole: false, lit: false })
// A lamp over the Relay Club sign, so the last stop has somewhere to look.
lamps.push({ x: 34.4, y: 3.2, z: -3.2, power: 1.2, range: 9, color: new T.Color(SODIUM), fixture: true, stage: 'relay-club', pole: false, lit: false })
lamps.push({ x: 30.6, y: 3.1, z: -2.5, power: .7, range: 7, color: new T.Color(DIM), fixture: true, stage: 'relay-club', pole: false, lit: false })
// Spill from the lit ground floor behind Relay Club's last wave.
lamps.push({ x: 32.2, y: 2.2, z: 7.4, power: .9, range: 9, color: new T.Color(SODIUM), fixture: false, stage: '', pole: false, lit: true })
// Each place's own lamps (places-art/<id>.js), after all the others so saved and title indices stay put.
// On the ship there are no walls here to stop them: they only give the crew something to stand against.
// A place with one mood per stop keeps each mood's lamps for its own stops.
for (const [id, art] of Object.entries(ART)) {
  const moods = art['mood' + 's'] || [art.mood]
  for (const mood of new Set(moods)) {
    const stops = moods.length > 1 ? moods.flatMap((m, i) => m === mood ? [i] : []) : null
    mood.lamps.forEach((/** @type {any[]} */ [x, y, z, power, range, color, how = {}], i) =>
      lamps.push({ x, y, z, power, range, color: new T.Color(color), fixture: !!how.post, stage: id, pole: !!how.post, lit: false, own: true, key: i === 0 && mood.map === 'ridge', wake: !!how.wake, open: mood.map === 'cape', stops }))
  }
}
// Lamps that sit hard against a wall in view and washed it out: turned down where they stand.
for (const [id, x, z, k] of /** @type {[string, number, number, number][]} */ ([['concourse', 10.5, -18.4, .22], ['orchid-row', -29.6, 21.8, .28], ['north-quay', -16.6, -22.5, .55]]))
  for (const l of lamps) if (l.stage === id && Math.hypot(l.x - x, l.z - z) < .3) l.power *= k
const tint = new T.Color()
/** The colour a lamp burns now: a place can cool or pale every other lamp until its own is lit.
 * Use it at once: a tinted colour is one shared object. */
export const lampColor = l => !l.own && !lampState.woken && MOODS[lampState.place]?.tint !== undefined ? tint.set(MOODS[lampState.place].tint) : l.color

const origin = new T.Vector3(-38, 0, -38), size = new T.Vector3(76, 9, 76)
const NX = 96, NY = 13, NZ = 96
// The overcast sky: only what can see it gets it. The floor only keeps the far corner off pure black.
const FILL = new T.Vector3(.24, .39, .69), FLOOR = new T.Vector3(.0016, .0024, .0042)
export const bakeUniforms = {
  placeFill: { value: FILL.clone() }, placeFloor: { value: FLOOR.clone() },
  bakeColor: { value: null }, bakeDir: { value: null },
  bakeOrigin: { value: origin }, bakeSize: { value: size }
}

function blocked(solids, ax, ay, az, bx, by, bz) {
  const dx = bx-ax, dy = by-ay, dz = bz-az
  for (const s of solids) {
    let t0 = 0, t1 = .97
    for (let i = 0; i < 3; i++) {
      const a = i === 0 ? ax : i === 1 ? ay : az, d = i === 0 ? dx : i === 1 ? dy : dz
      const lo = s[i], hi = s[i+3]
      if (Math.abs(d) < 1e-6) { if (a < lo || a > hi) { t0 = 2; break } continue }
      let u = (lo-a)/d, v = (hi-a)/d
      if (u > v) { const q = u; u = v; v = q }
      if (u > t0) t0 = u
      if (v < t1) t1 = v
      if (t0 > t1) break
    }
    if (t0 <= t1) return true
  }
  return false
}

export function bakedLight() {
  if (bakeUniforms.bakeColor.value) return
  // The arcade is baked with its passage cut out, the two shutters standing in the mouths.
  const gate = relayShutter, cut = []
  for (const b of boxes) {
    if (b.kind !== 'lodge' || b.x !== gate.x || b.w !== gate.w || Math.abs(b.z-gate.z) >= b.d/2) { cut.push(b); continue }
    const piece = (from, to) => ({ ...b, z: (from+to)/2, d: to-from })
    cut.push(piece(b.z-b.d/2, gate.z-gate.d/2), piece(gate.z+gate.d/2, b.z+b.d/2), { ...b, z: gate.z, d: gate.d, y: gate.h, h: b.h-gate.h })
    for (const s of [-1,1]) cut.push({ x: gate.x+s*(gate.w/2-.05), z: gate.z, w: .1, d: gate.d, h: gate.h })
  }
  const solids = [...cut.filter(b => b.kind !== 'curb' && b.kind !== 'spruce'), ...extensions.ridge.filter(b => b.role === 'deck' || b.role === 'roof')]
    .map(b => [b.x-b.w/2, b.y||0, b.z-b.d/2, b.x+b.w/2, (b.y||0)+b.h, b.z+b.d/2])
  const near = (x, z, r) => solids.filter(s => s[0] < x+r && s[3] > x-r && s[2] < z+r && s[5] > z-r)
  const active = lamps.map(l => ({ ...l, solids: l.open ? [] : near(l.x, l.z, l.range), hits: [] }))
  const sky = new Uint8Array(NX*NY*NZ)
  const skyRays = [[0,8,0], [3,4,0], [-3,4,0], [0,4,3], [0,4,-3]]
  for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) {
    const x = origin.x + (i+.5)*size.x/NX, z = origin.z + (k+.5)*size.z/NZ
    const around = near(x, z, 4)
    for (let j = 0; j < NY; j++) {
      const y = (j+.5)*size.y/NY, n = i + j*NX + k*NX*NY
      let open = 0
      for (const l of active) {
        const dx = l.x-x, dy = l.y-y, dz = l.z-z, d2 = dx*dx+dy*dy+dz*dz
        if (d2 > l.range*l.range) continue
        if (blocked(l.solids, x, y, z, l.x, l.y, l.z)) continue
        const window = 1 - (d2/(l.range*l.range))**2
        // Lamps are shaded from above: the pool falls downward, then dies fast.
        const hood = dy > -.3 ? 1 : .3
        const e = l.power * window*window * hood / (1 + d2*.16)
        const inv = e/Math.sqrt(d2+.01)
        l.hits.push(n, e, dx*inv, dy*inv, dz*inv)
      }
      for (const [ox,oy,oz] of skyRays) if (!blocked(around, x, y, z, x+ox, y+oy, z+oz)) open += .2
      sky[n] = 255*open
    }
  }
  const volume = data => {
    const map = new T.Data3DTexture(data, NX, NY, NZ)
    map.magFilter = map.minFilter = T.LinearFilter
    map.unpackAlignment = 1
    return map
  }
  baked = { hits: active.map(l => Float32Array.from(l.hits)), sky }
  bakeUniforms.bakeColor.value = volume(new Uint8Array(NX*NY*NZ*4))
  bakeUniforms.bakeDir.value = volume(new Uint8Array(NX*NY*NZ*4))
  compose()
}

// Sum the lit lamps into the grid. A few ms, so a place change never rebakes.
let baked = null
function compose() {
  const { hits, sky } = baked
  const acc = new Float32Array(sky.length*7)
  lamps.forEach((l, lamp) => {
    if (!l.lit) return
    const h = hits[lamp], c = lampColor(l), boost = l.key && lampState.woken ? 1.3 : 1, k = l.dim ?? 1
    for (let i = 0; i < h.length; i += 5) {
      const v = h[i]*7, e = h[i+1]*boost*k
      acc[v] += c.r*e; acc[v+1] += c.g*e; acc[v+2] += c.b*e
      acc[v+3] += h[i+2]*k; acc[v+4] += h[i+3]*k; acc[v+5] += h[i+4]*k; acc[v+6] += e
    }
  })
  const color = bakeUniforms.bakeColor.value.image.data, dir = bakeUniforms.bakeDir.value.image.data
  for (let m = 0; m < sky.length; m++) {
    const v = m*7, n = m*4, sum = acc[v+6]
    // Square-root encoding keeps the dim end smooth in eight bits.
    for (let c = 0; c < 3; c++) color[n+c] = 255*Math.min(1, Math.sqrt(acc[v+c]))
    color[n+3] = sky[m]
    const len = Math.hypot(acc[v+3], acc[v+4], acc[v+5]) || 1
    for (let c = 0; c < 3; c++) dir[n+c] = 127.5 + 127*acc[v+3+c]/len
    dir[n+3] = sum ? 255*Math.min(1, len/sum) : 0
  }
  bakeUniforms.bakeColor.value.needsUpdate = bakeUniforms.bakeDir.value.needsUpdate = true
}

/** Which sodium lamps burn. Takes a PLACES entry (one lamp at the spawn and each
 * stop, every other one far away, and the place's own), a Set/array of indices into `lamps` (saved
 * lamps included), or nothing for the default half-dark town. Candle windows stay.
 * Nothing while a place is up means its lamp has been lit (campaign.js): the street comes back and the
 * place turns warm. */
export function setLampMask(mask) {
  const woken = mask === undefined && !!lampState.place
  if (!woken) {
    const next = mask?.stops ? mask.id : null
    if (next !== lampState.place) lampState.stop = stopAt.stop = 0
    lampState.place = next
    lastMask = mask
  }
  lampState.dark = false
  lampState.woken = woken
  const place = lampState.place, mood = MOODS[place]
  let pick = i => i%2 === 0 && !lamps[i].stage
  if (woken) pick = i => !lamps[i].stage || lamps[i].stage === place
  else if (mask?.stops) {
    const points = [mask.spawn, ...mask.stops.map(s => s.look)].filter(Boolean)
    const far = (l, p) => Math.hypot(l.x-p.x, l.z-p.z)
    const home = lamps.reduce((best, l, i) => l.fixture && !l.stage && (best < 0 || far(l, mask.spawn) < far(lamps[best], mask.spawn)) ? i : best, -1)
    pick = i => i === home || lamps[i].stage === mask.id || (!lamps[i].stage && i%2 === 0 && points.every(p => far(lamps[i], p) > 14))
  } else if (mask) {
    const set = new Set(mask)
    pick = i => set.has(i)
  }
  lamps.forEach((l, i) => {
    // A place's own lamps burn only there; aboard the ship the town's lamps are not there at all.
    if (l.own) l.lit = mask && !mask.stops ? pick(i) : l.stage === place && (!l.wake || woken) && (!l.stops || l.stops.includes(lampState.stop))
    else l.lit = mood?.map !== 'cape' && (!l.fixture || pick(i))
  })
  apply()
}

// How much of a passing light the walls refuse (dusk below); the wet ground takes all of it. Lit rooms behind
// the glass go down with them (blackout.js).
export const wallsDark = { value: 0 }
// (x, z, metres): in that dark, a lit room shows once the windows coming on have reached this far from that point.
export const roomsOn = { value: new T.Vector3() }
/** The ferry road's dark (ferry.js): every lamp of the town burns at k of itself (1 = as built), its glass, the wall
 * it baked and the near light with it, and walls take little of the light thrown past them. Window candles stay.
 * No light is added or taken away. */
export function dusk(k) {
  wallsDark.value = .92*(1 - k)
  const dim = k < 1 ? k : undefined
  let changed = false
  for (const l of lamps) if ((l.fixture || l.power >= .2) && l.dim !== dim) l.dim = dim, changed = true
  if (changed) apply()
}

/** The stop of the place that is up: a place with one mood per stop (relay-club) changes to it. */
export function setLampStop(n) {
  if (n === lampState.stop) return
  lampState.stop = stopAt.stop = n
  if (lampState.place) setLampMask(lampState.woken ? undefined : lastMask)
}

/** The night the place's lamp goes out: the place keeps its mood, and only the lamp nearest the point
 * ({x, z}) and the window candles burn. setLampMask(place) puts it all back. */
export function setLampDark(point) {
  const place = lampState.place, far = l => Math.hypot(l.x - point.x, l.z - point.z)
  const can = l => (l.fixture || l.own) && (!l.stage || l.stage === place) && (!l.own || l.stage === place && !l.wake && (!l.stops || l.stops.includes(lampState.stop)))
  const nearest = lamps.reduce((best, l) => can(l) && (!best || far(l) < far(best)) ? l : best, null)
  lampState.woken = false
  lampState.dark = true
  for (const l of lamps) l.lit = l === nearest || (!l.own && !l.fixture && l.power < .2)
  apply()
}

// Fill, grid and version for whatever burns now.
function apply() {
  const mood = MOODS[lampState.place], woken = lampState.woken
  bakeUniforms.placeFill.value.copy(FILL)
  bakeUniforms.placeFloor.value.copy(FLOOR)
  if (mood?.fill) {
    bakeUniforms.placeFill.value.fromArray(woken ? mood.litFill : mood.fill)
    bakeUniforms.placeFloor.value.fromArray(mood.floor).multiplyScalar(woken ? 1.25 : 1)
  }
  const TT = Date.now()
  if (baked) compose()
  console.log('TEMPTIME ferry compose', Date.now() - TT)
  lampState.version++
}
export const lampState = { version: 0, place: /** @type {string | null} */ (null), woken: false, stop: 0, dark: false }
let lastMask

/** Add the baked lamps, grime and height dirt to a MeshStandardMaterial.
 * Runs after any onBeforeCompile the material already has. */
export function lampLit(material, { gain = 23, grime = true, glass = false, cloth = false } = {}) {
  bakedLight()
  // Scanned props share one material between meshes: patch it once.
  if (material.userData.lampLit) return material
  material.userData.lampLit = true
  const before = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    Object.assign(shader.uniforms, bakeUniforms, burstLight, { wallsDark })
    shader.vertexShader = 'varying vec3 lampPos;\n' + shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      lampPos = (modelMatrix * vec4(transformed, 1.)).xyz;
    `)
    shader.fragmentShader = `
      precision highp sampler3D;
      varying vec3 lampPos;
      uniform sampler3D bakeColor, bakeDir;
      uniform vec3 bakeOrigin, bakeSize, placeFill, placeFloor;
      uniform vec4 burst;
      uniform vec3 burstAt;
      uniform float wallsDark;
      float grimeHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float grimeNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(grimeHash(i), grimeHash(i+vec2(1,0)), f.x), mix(grimeHash(i+vec2(0,1)), grimeHash(i+vec2(1,1)), f.x), f.y);
      }
    ` + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', grime ? `
        #include <roughnessmap_fragment>
        float streak = grimeNoise(vec2((lampPos.x + lampPos.z)*2.3, lampPos.y*.35));
        float blotch = grimeNoise((lampPos.xz + lampPos.yy*.7)*.62);
        float splash = smoothstep(.02, .95, lampPos.y + (blotch-.5)*.8);
        diffuseColor.rgb *= mix(.55, 1.12, blotch) * mix(.72, 1.05, streak) * mix(.48, 1., splash);
        // standing damp: patches that never dry, more of them near the ground
        diffuseColor.rgb *= 1. - .34*smoothstep(.55, .78, grimeNoise(vec2((lampPos.x + lampPos.z)*.9, lampPos.y*.7)) + .28*(1. - smoothstep(0., 1.8, lampPos.y)));
        roughnessFactor = clamp(roughnessFactor * mix(.75, 1.15, smoothstep(.2, .8, streak*blotch*1.6)) * mix(.75, 1., splash), .36, 1.);
        // Rain: tops and run-off streaks go dark and glossy.
        vec3 faceN = normalize(cross(dFdx(lampPos), dFdy(lampPos)));
        float run = grimeNoise(vec2((lampPos.x + lampPos.z)*7., lampPos.y*.6 + blotch*2.));
        float wet = max(smoothstep(.7, .95, faceN.y), smoothstep(.56, .84, run) * (1.-abs(faceN.y)));
        diffuseColor.rgb *= mix(1., .6, wet);
        roughnessFactor = mix(roughnessFactor, .38, wet*.8);
      ` : '#include <roughnessmap_fragment>')
      // Water lies unevenly on stone: it breaks a lamp's reflection up instead of mirroring it.
      .replace('#include <normal_fragment_maps>', grime ? `
        #include <normal_fragment_maps>
        if (faceN.y > .9) {
          vec2 ripple = vec2(grimeNoise(lampPos.xz*11.), grimeNoise(lampPos.xz*11. + 17.)) + .5*vec2(grimeNoise(lampPos.xz*31.), grimeNoise(lampPos.xz*31. + 5.)) - .75;
          normal = normalize(normal + (viewMatrix*vec4(ripple.x, 0., ripple.y, 0.)).xyz*.42);
        }
      ` : '#include <normal_fragment_maps>')
      .replace('#include <lights_fragment_end>', `
        #include <lights_fragment_end>
        // the real lights only: what is baked, added below, is turned down lamp by lamp
        float walls = 1.;
        #ifndef USE_SKINNING
        walls -= wallsDark * smoothstep(.15, .9, lampPos.y);
        #endif
        reflectedLight.directDiffuse *= walls;
        reflectedLight.directSpecular *= walls;
        vec3 lampN = inverseTransformDirection(normal, viewMatrix);
        vec3 lampUv = (lampPos + lampN*.45 - bakeOrigin) / bakeSize;
        vec4 lampC = texture(bakeColor, lampUv), lampD = texture(bakeDir, lampUv);
        float facing = mix(.5, clamp(dot(lampN, normalize(lampD.xyz*2.-1.))*.8 + .25, 0., 1.), lampD.a);
        vec3 lampE = lampC.rgb*lampC.rgb * ${gain.toFixed(2)};
        // Shelter shades the baked street lamps only: the player's own light is never dimmed by a dark sky.
        float shade = mix(.45, 1., lampC.a);
        reflectedLight.directDiffuse += lampE * shade * facing * diffuseColor.rgb;
        // The dominant lamp again as a highlight, so wet things shine in the dark.
        vec3 lampL = normalize(lampD.xyz*2.-1.), lampV = normalize(cameraPosition - lampPos);
        vec3 lampH = normalize(lampL + lampV);
        float a2 = pow(max(roughnessFactor, .2), 4.), nh = max(dot(lampN, lampH), 0.);
        float q = nh*nh*(a2-1.) + 1.;
        vec3 lampF = mix(vec3(mix(.04, 1., pow(1.-max(dot(lampV, lampH), 0.), 5.))), diffuseColor.rgb, metalnessFactor);
        reflectedLight.directSpecular += lampE * lampF * (lampD.a * max(dot(lampN, lampL), 0.) * min(a2/(q*q+1e-6), 30.) * .25);
        ${glass ? `
        // Panes show the lit street: look up the lamp grid along the mirror ray.
        vec3 ray = reflect(-lampV, lampN);
        ray.y += (grimeNoise(vec2((lampPos.x+lampPos.z)*11., lampPos.y*1.3)) - .5)*.35;
        vec3 seen = vec3(0.);
        for (int i = 1; i <= 3; i++) {
          vec3 c = texture(bakeColor, (lampPos + ray*(float(i)*1.7) - bakeOrigin)/bakeSize).rgb;
          seen += c*c;
        }
        // Uneven with grime and run-off, never a flat lit panel.
        float smear = smoothstep(.25, .85, grimeNoise(vec2((lampPos.x+lampPos.z)*3.1, lampPos.y*.9)));
        reflectedLight.directSpecular += seen * smear * (.045 + .7*pow(1.-clamp(dot(lampN, lampV), 0., 1.), 4.));
        ` : ''}
        ${cloth ? `
        // Washing with a lamp behind it glows through.
        reflectedLight.directDiffuse += lampE * diffuseColor.rgb * (.32 * lampD.a * max(-dot(lampN, lampL), 0.) * smoothstep(1.7, 1.95, lampPos.y));
        ` : ''}
        // sky visibility only dims the sky: a light in the street reaches what stands in the street
        float burstOn = clamp(dot(burst.rgb, vec3(.6)), 0., 1.);
        float sky = mix(.2, 1., lampC.a);
        reflectedLight.indirectDiffuse *= mix(sky, 1., burstOn);
        reflectedLight.indirectSpecular *= mix(mix(.35, 1., lampC.a), 1., burstOn);
        // The sky is a source too, with a direction: it reaches what is open to it, most on what faces its bright side.
        reflectedLight.directDiffuse += placeFill * diffuseColor.rgb * lampC.a*lampC.a * (.25 + .75*max(dot(lampN, vec3(-.3, .86, -.41)), 0.)) + placeFloor;
        // the burst from a hand (flash.js): behind its running front, brighter on what faces it
        vec3 toBurst = burstAt - lampPos;
        float away = length(toBurst);
        float reached = 1. - smoothstep(burst.w * .7, max(burst.w, .01), away);
        float faces = max(dot(lampN, toBurst / max(away, .001)), 0.);
        // the ground gets only the shadowed beam, so what stands on it throws a shadow you can see
        reflectedLight.directDiffuse += burst.rgb * diffuseColor.rgb * reached * (.35 + .65 * faces) / (1. + away * away * .004) * (1. - smoothstep(.6, .95, lampN.y)) * walls;
      `)
      // near walls and sandbags keep their texture at the peak of a burst
      .replace('#include <fog_fragment>', shoulder('clamp(dot(burst.rgb, vec3(.6)), 0., 1.)', 'mix(.19, .12, smoothstep(.6, .95, lampN.y))', 'mix(.29, .2, smoothstep(.6, .95, lampN.y))'))
    // the lit edge of whatever lamp stands behind them
    // People take the light of where they stand: the side away from the lamp stays dark until a burst or the
    // player's own light finds it.
    if (/** @type {any} */ (shader).skinning) shader.fragmentShader = shader.fragmentShader
      .replace('float facing = mix(.5,', 'float facing = mix(.22,')
      .replace('reflectedLight.indirectDiffuse *= mix(sky, 1., burstOn);', 'reflectedLight.indirectDiffuse *= mix(sky*.3, 1., burstOn);')
      .replace('#include <opaque_fragment>', `
      float edge = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.);
      outgoingLight += edge * lampE * (.3 * lampD.a * smoothstep(-.2, .8, -dot(lampL, lampV)) * clamp(dot(lampN, lampL) + .4, 0., 1.));
      #include <opaque_fragment>`)
  }
  material.customProgramCacheKey = () => 'blackout-' + gain + grime + glass + cloth + before.toString().length
  return material
}
