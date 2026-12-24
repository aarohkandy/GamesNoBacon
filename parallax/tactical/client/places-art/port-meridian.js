// Port Meridian: the dark is "is anyone still coming?" (PLACES.md 10). A gale, two red flares, the dead
// lighthouse, and in each flash of lightning a wall of black water taller than it. Far out, after you throw,
// a small warm light blinks back.
// Imports nothing from the game: everything comes through kit (ART-KIT.md).
import { flares, glints, since as ending } from './finale.js'

const PALE = 0xffd6a8

// The gangway (plays/gangway.js): hinged at the roof edge towards the great lamp, its free end hung in the air over
// your side of the deck until two palms push it down. GANGWAY false: the place plays as it did before.
export const GANGWAY = true
const HINGE = [31.2, 5.32, -6.2], FOOT = [23.9, .06, 1.2], RUN = Math.hypot(FOOT[0] - HINGE[0], FOOT[2] - HINGE[2])
export const GANG = Object.freeze({
  hinge: HINGE, foot: FOOT, width: 2.6, run: RUN, long: Math.hypot(RUN, HINGE[1] - FOOT[1]),
  along: [(FOOT[0] - HINGE[0])/RUN, (FOOT[2] - HINGE[2])/RUN], up: .05, down: -Math.atan2(HINGE[1] - FOOT[1], RUN),
})
// The two flares: the nearer one carries the casting place lamp, the further one the walk's key lamp.
const FLARES = [[21.2, .1, .4], [24.7, .1, -1.5]]
const TOWER = [46, -20]
// Raised on its rock so that it stands clear of the deckhouses.
const LIFT = 2.6

export const mood = {
  word: 'nearly', map: 'cape',
  lamps: [[25.4, 3.3, -5.2, 2, 10, PALE]],
  key: { at: [24.8, 1.25, -1.5], colour: 0xff2a1a, power: 34, woken: 0xff6a34 },
  dim: .6, litDim: .7,
  sky: { zenith: 0x0a0e15, horizon: 0x222e3c, glow: 0x55687e, glowDir: [.64, .22, -.74], stars: 0, cloud: .93, scroll: 7, land: 0 },
  litSky: { zenith: 0x10121a, horizon: 0x3a3438, glow: 0xa08878, glowDir: [.64, .22, -.74], stars: 0, cloud: .88, scroll: 5, land: 0 },
  ring: null,
  moon: { colour: 0x8ea6c4, intensity: .42, dir: [.55, .55, -.63] },
  fog: 0x0e1a20, litFog: 0x201c22, density: .0075, hemi: 0.03, litHemi: 0.05, litMoon: .6,
  spot: { at: [21.3, 1.15, .42], to: [23.6, .6, -3.6], colour: 0xff2a1a, intensity: 62, angle: 1.35, penumbra: .8, distance: 24, decay: 1.5 },
  hands: { rim: 0xff3a24, rimDir: [.8, .2, -.5], fill: 0x6a86a8, fillLevel: .4 },
  rain: 2, slant: .5,
  steam: [[23.8, .05, -3, 1.4, 1.2, 1.4, .09, .5], [28, .05, -5, 1.2, 1.5, 1.6, .08, .3], [35.2, .6, -2, 2.4, 1.4, 2, .12, 0]],
}

const NOISE = `
float pHash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
float pNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
  return mix(mix(pHash(i), pHash(i + vec2(1,0)), f.x), mix(pHash(i + vec2(0,1)), pHash(i + vec2(1,1)), f.x), f.y); }
`

// The sea all round, standing up: a flat swell near the hull that climbs into a mountain range of water,
// peaks and saddles, torn into spray along the top, and far enough off that the night air greys it.
const WAVE_VERTEX = NOISE + `
attribute vec3 aWave; uniform float uTime;
varying vec3 vW; varying vec3 vA; varying float vPeak;
void main(){
  vec3 p = position;
  float t = aWave.x, v = aWave.y;
  float u = t*100. + uTime*.11;
  // Sharp summits of several sizes: no two the same, and they roll slowly along without arriving.
  float a = 1. - abs(pNoise(vec2(u*.024, 3.))*2. - 1.), b = 1. - abs(pNoise(vec2(u*.061 - uTime*.05, 9.))*2. - 1.);
  float c = pNoise(vec2(u*.15 + uTime*.12, 17.)), d = pNoise(vec2(u*.6 - uTime*.3, 23.));
  float peak = a*a*.7 + b*b*.24 + c*.07 + d*.012;
  float high = smoothstep(.1, .9, v);
  if (p.y > 0.) p.y *= mix(1., .42 + peak*.82, high);
  p.y += sin(t*27. + uTime*1.3)*1.1*aWave.z + (d - .5)*.7*smoothstep(.8, 1., v);
  // the water is not a wall: it bellies in and out, more near the top
  p.xz *= 1. + (pNoise(vec2(u*.31, v*6. - uTime*.1)) - .5)*.12*high + (c - .5)*.012;
  vPeak = peak;
  vW = (modelMatrix*vec4(p, 1.)).xyz; vA = aWave;
  gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.);
}`
const WAVE_FRAGMENT = NOISE + `
uniform float uTime, uFlash, uDawn;
varying vec3 vW; varying vec3 vA; varying float vPeak;
float fbm(vec2 p){ return pNoise(p)*.55 + pNoise(p*2.31 + 4.)*.28 + pNoise(p*5.3 + 11.)*.17; }
void main(){
  float u = vA.x*100., v = vA.y, flash = clamp(uFlash, 0., 1.);
  vec2 warp = vec2(fbm(vec2(u*.07, v*3. - uTime*.2)), fbm(vec2(u*.07 + 7., v*3. - uTime*.25))) - .5;
  // Water running down the face in gullies, and swells crossing it.
  float gully = fbm(vec2(u*.085 + warp.x*2.5 + v*2.4, v*11. - uTime*.35 + warp.y*3.));
  float fine = fbm(vec2(u*.8 + warp.y*6. + v*14., v*46. - uTime*1.6));
  float swell = fbm(vec2(u*.11, v*9. - uTime*.3) + warp*2.);
  // Where it breaks: ragged patches on the summits only, trailing down in broken threads.
  float broke = smoothstep(.45, .8, vPeak + (fbm(vec2(u*.33, uTime*.25)) - .5)*.55);
  float foam = broke*smoothstep(.8, .98, v + (fine - .5)*.22 + (gully - .5)*.12)*smoothstep(.38, .72, fine*.6 + gully*.4);
  float trail = broke*smoothstep(.45, .93, v)*smoothstep(.56, .74, fbm(vec2(u*.45 + warp.x*3. + v*6., v*13. - uTime*.7)))*smoothstep(.4, .7, fine);
  // Spray: the top is not an edge, it thins out into flying drops.
  float thin = smoothstep(.83, 1., v + (fbm(vec2(u*.9, v*25. - uTime*2.)) - .5)*.26);
  float grain = pHash(floor(gl_FragCoord.xy*.7) + floor(uTime*9.)*7.);
  if (grain*.55 + fbm(vec2(u*2.2 + v*40., v*170. - uTime*5.))*.75 - .1 < thin) discard;
  vec3 dark = vec3(.0042,.0072,.0105) + vec3(.004,.011,.014)*smoothstep(.35, .8, gully)*(.4 + swell) + vec3(.005,.012,.015)*smoothstep(.55, .8, fine)*smoothstep(.3, .9, v);
  dark += vec3(.07,.096,.112)*(foam + trail*.3);
  vec3 lit = vec3(.004,.012,.018) + vec3(.02,.075,.082)*smoothstep(.35, .8, gully)*(.3 + swell) + vec3(.05,.11,.12)*smoothstep(.55, .8, fine)*v
           + vec3(.5,.66,.68)*foam + vec3(.16,.26,.28)*trail;
  vec3 c = mix(dark, lit, flash);
  // Spindrift and rain between you and it: the foot and the far shoulders go into the night.
  vec3 air = mix(vec3(.0075,.0115,.019), vec3(.075,.105,.14), flash);
  float veil = fbm(vec2(u*.05 - uTime*.12, v*5.));
  c = mix(c, air, max(smoothstep(.55, .0, v)*.85, .18 + .3*smoothstep(.35, .75, veil)));
  c = mix(c, air*1.25, thin*.7);
  c += vec3(.05,.02,.014)*uDawn*smoothstep(.3,.75,swell);
  c += (pHash(gl_FragCoord.xy) - .5)*.0022;
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

// Rain driven sideways: streaks that live in a box carried with the eye.
const RAIN_VERTEX = `
attribute vec4 aDrop; uniform float uTime, uFlash, uWind; uniform vec3 uFlareA, uFlareB;
varying vec4 vColour; varying vec2 vUv;
void main(){
  float speed = 13. + aDrop.w*6.;
  vec3 fall = normalize(vec3(.78 + uWind*.25, -.62, .1));
  vec3 box = vec3(30., 13., 30.);
  vec3 p = aDrop.xyz*box + fall*uTime*speed;
  vec3 corner = cameraPosition - box*.5 + vec3(0., 3., 0.);
  p = corner + mod(p - corner, box);
  vec3 side = normalize(cross(fall, cameraPosition - p));
  float len = .22 + aDrop.w*.34;
  p += fall*(uv.y - .5)*len*1.4 + side*(uv.x - .5)*.009;
  vec3 c = vec3(.16,.2,.27) + vec3(.5,.58,.68)*uFlash;
  c += vec3(2.2,.16,.07)*(exp(-distance(p, uFlareA)*.55) + exp(-distance(p, uFlareB)*.55));
  float near = smoothstep(1.5, 6., distance(p, cameraPosition));
  vColour = vec4(c*1.5, (.2 + .3*aDrop.w)*near*smoothstep(-.1, .4, p.y));
  vUv = uv;
  gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
}`
const RAIN_FRAGMENT = `
varying vec4 vColour; varying vec2 vUv;
void main(){
  float a = (1. - abs(vUv.x - .5)*2.)*sin(vUv.y*3.14159);
  gl_FragColor = vec4(vColour.rgb, vColour.a*a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

// Flare smoke, sparks and spray over the rail: one set of square cards, told apart by aKind.
const PUFF_VERTEX = `
attribute vec3 aFrom; attribute vec3 aSeed; uniform float uTime, uFlash;
varying vec2 vUv; varying vec4 vColour; varying float vKind, vSeed;
void main(){
  float kind = aSeed.y, life;
  vec3 p = aFrom; float size; vec4 colour;
  if (kind < .5) {
    // Smoke: red at the foot, flattened out by the gale.
    life = fract(uTime*.34 + aSeed.x);
    p += vec3(life*life*5.2 + life*.8, .45 + life*1.5 + sin(life*9. + aSeed.z*6.)*.16, (aSeed.z - .5)*life*1.4);
    size = .22 + life*1.7;
    vec3 c = mix(vec3(1.3,.11,.05), vec3(.075,.05,.055), smoothstep(0., .42, life)) + vec3(.16,.19,.23)*uFlash;
    colour = vec4(c, .55*smoothstep(0., .08, life)*(1. - life));
  } else if (kind < 1.5) {
    // Sparks spat out and blown away.
    life = fract(uTime*(1.3 + aSeed.z) + aSeed.x);
    vec3 v = vec3(sin(aSeed.z*40.)*1.1 + 1.2, 1.2 + fract(aSeed.z*7.)*2.2, cos(aSeed.z*40.)*1.1);
    p += vec3(0., .34, 0.) + v*life*.6 + vec3(.6, -2.6, 0.)*life*life*.5;
    size = .035*(1. - life) + .012;
    colour = vec4(vec3(7., 1.6 + 2.*(1. - life), .5), 1. - life*life);
  } else {
    // Spray: a sea breaks over the side every few seconds.
    float beat = uTime*.27 + floor(aFrom.z*.11)*.37;
    life = clamp(fract(beat) * 2.4 - aSeed.x*.25, 0., 1.);
    p += vec3(-life*3.6*(.4 + aSeed.z), sin(life*2.7)*(2.2 + aSeed.x*2.4), (aSeed.z - .5)*life*4.);
    size = .3 + life*1.5;
    colour = vec4(vec3(.14,.19,.23) + vec3(.6,.7,.75)*uFlash, .34*sin(life*3.14159));
  }
  vec4 view = viewMatrix*vec4(p, 1.);
  view.xy += position.xy*size;
  vUv = position.xy*2.; vColour = colour; vKind = kind; vSeed = aSeed.x;
  gl_Position = projectionMatrix*view;
}`
const PUFF_FRAGMENT = NOISE + `
uniform float uTime;
varying vec2 vUv; varying vec4 vColour; varying float vKind, vSeed;
void main(){
  float d = length(vUv), a = smoothstep(1., .15, d);
  if (vKind < .5 || vKind > 1.5) a *= smoothstep(.2, .8, pNoise(vUv*2.3 + vSeed*31. - uTime*.5)*.7 + pNoise(vUv*5.7 + vSeed*9.)*.45);
  gl_FragColor = vec4(vColour.rgb, vColour.a*a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

export function build({ T, add, rod, since, rand, root, group, card, uniforms, materials }) {
  const calm = () => {
    try {
      const saved = JSON.parse(globalThis.localStorage?.getItem('parallax.tactical.preferences.v1') || 'null')
      if (typeof saved?.reduceFlashes === 'boolean') return saved.reduceFlashes
    } catch { /* no saved settings: ask the system */ }
    return !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  }
  const scaled = (g, u, v) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i)*u, uv.getY(i)*v); return g }

  // ---- the lighthouse: a stone drum out of the sea, its lamp dead ----
  {
    const [x, z] = TOWER, raised = since()
    const radius = y => y < 2 ? 4.3 - Math.max(0, y + 6)*.075 : 3.7 - (y - 2)*.135
    const drum = (from, to, grow, tint, key = 'plaster') => {
      const g = new T.CylinderGeometry(radius(to) + grow, radius(from) + grow, to - from, 40, 1, true)
      add(key, scaled(g, 12, (to - from)/2.2).translate(x, (from + to)/2, z), tint)
    }
    // Weathered limewash in courses, two iron-red bands.
    for (let y = -10, i = 0; y < 14; y += 1, i++) {
      const band = (i === 18 || i === 19 || i === 13)
      drum(y, Math.min(14, y + 1), 0, band ? 0x6a2a20 : [0xeee6d6, 0xded6c6, 0xf6eee0, 0xd2ccbc][i % 4])
    }
    for (const y of [2, 8, 11.6]) add('steel', new T.CylinderGeometry(radius(y) + .14, radius(y) + .14, .26, 40).translate(x, y, z), 0x3a3836)
    // Window slits and their sills, facing the deck.
    const facing = Math.atan2(20 - x, -2 - z)
    for (const [y, turn] of [[6, .12], [10, -.22], [12.4, .35]]) {
      const a = facing + turn, r = radius(y)
      const at = (g, out) => g.rotateY(a).translate(x + Math.sin(a)*(r + out), y, z + Math.cos(a)*(r + out))
      add('paint', at(new T.BoxGeometry(.42, 1.1, .12), .01), 0x05070a)
      add('plaster', at(new T.BoxGeometry(.62, .16, .28), .06).translate(0, -.62, 0), 0x8a857a)
      add('plaster', at(new T.BoxGeometry(.62, .2, .26), .05).translate(0, .66, 0), 0x8a857a)
    }
    // Corbels, gallery and rail.
    for (let i = 0; i < 24; i++) {
      const a = i*Math.PI/12
      add('plaster', new T.BoxGeometry(.3, .7, .75).translate(0, 13.55, radius(13.5) + .3).rotateY(a).translate(x, 0, z), 0x8a857a)
    }
    add('plaster', new T.CylinderGeometry(3.15, 2.95, .34, 40).translate(x, 14.05, z), 0x9a948a)
    const round = (r, y, a) => [x + Math.cos(a)*r, y, z + Math.sin(a)*r]
    for (let i = 0; i < 32; i++) {
      const a = i*Math.PI/16, b = a + Math.PI/16
      rod('steel', round(3.02, 14.2, a), round(3.02, 15.35, a), .035, 0x2a2826, 5)
      for (const y of [15.35, 14.8]) rod('steel', round(3.02, y, a), round(3.02, y, b), .045, 0x2a2826, 5)
    }
    // The lantern room: a low iron wall, glazing bars, the cold optic and a ribbed cap.
    add('steel', new T.CylinderGeometry(2.02, 2.1, .9, 24).translate(x, 14.65, z), 0x3c3a36)
    for (let i = 0; i < 14; i++) {
      const a = i*Math.PI/7, b = a + Math.PI/7
      rod('steel', round(1.96, 15.1, a), round(1.96, 17.7, a), .06, 0x26241f, 5)
      rod('steel', round(1.96, 15.1, a), round(1.96, 16.4, b), .022, 0x26241f, 4)
      rod('steel', round(1.96, 16.4, a), round(1.96, 17.7, b), .022, 0x26241f, 4)
    }
    for (const y of [15.1, 16.4, 17.7]) add('steel', new T.TorusGeometry(1.97, .06, 6, 40).rotateX(Math.PI/2).translate(x, y, z), 0x26241f)
    add('steel', new T.CylinderGeometry(2.3, 2.3, .18, 24).translate(x, 17.85, z), 0x2e2c28)
    add('steel', new T.SphereGeometry(2.15, 24, 8, 0, Math.PI*2, 0, Math.PI/2).scale(1, .72, 1).translate(x, 17.9, z), 0x35453f)
    for (let i = 0; i < 12; i++) add('steel', new T.TorusGeometry(2.17, .04, 4, 12, Math.PI/2).scale(1, .72, 1).rotateY(i*Math.PI/6).translate(x, 17.9, z), 0x1e2a26)
    add('steel', new T.SphereGeometry(.36, 12, 8).translate(x, 19.65, z), 0x5a5040)
    rod('steel', [x, 19.9, z], [x, 21.3, z], .035, 0x3a3836, 5)
    for (let i = 0; i < 7; i++) add('steel', new T.TorusGeometry(.72 - Math.abs(i - 3)*.09, .07, 6, 28).rotateX(Math.PI/2).translate(x, 15.55 + i*.27, z), 0x6a7a80)
    // Rocks at its foot.
    for (let i = 0; i < 16; i++) {
      const a = i*Math.PI/8, s = 1.4 + rand()*1.9
      add('concrete', new T.DodecahedronGeometry(s, 0).scale(1.2, .7, 1).rotateY(rand()*6).translate(x + Math.cos(a)*5.4, -4.6 + rand()*1.6, z + Math.sin(a)*5.4), 0x34383a)
    }
    raised(new T.Matrix4().makeTranslation(0, LIFT, 0))
    // One cold reflection on the dead glass.
    const toward = Math.atan2(20 - x, -2 - z), on = (r, out = 0) => [x + Math.sin(toward + out)*r, 0, z + Math.cos(toward + out)*r]
    card({ at: [on(2, -.5)[0], 16.9 + LIFT, on(2, -.5)[2]], size: [.22, 1.3], colour: [.8, 1.1, 1.3], face: true, additive: true, alpha: .55 })
    const glass = new T.Mesh(new T.CylinderGeometry(1.93, 1.93, 2.55, 14, 1, true), new T.MeshStandardMaterial({ color: 0x2a3c48, metalness: .9, roughness: .14, transparent: true, opacity: .42, depthWrite: false }))
    glass.name = 'port lantern glass'
    glass.position.set(x, 16.4 + LIFT, z)
    group.add(glass)
  }

  // ---- the harbour's name, enamel that has stood in weather for forty years ----
  {
    const x = 18.3, face = -.04
    add('steel', new T.BoxGeometry(3.06, 1.08, .06).translate(x, 2.95, face), 0x2a2620)
    let map = null
    if (typeof document !== 'undefined' && document.createElement) {
      const c = document.createElement('canvas')
      c.width = 1024
      c.height = 352
      const g = c.getContext?.('2d')
      if (g) {
        let seed = 41
        const r = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0)/4294967296
        g.fillStyle = '#162a33'
        g.fillRect(0, 0, 1024, 352)
        for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() < .5 ? '0,0,0' : '80,110,115'},${.04 + r()*.07})`; g.beginPath(); g.arc(r()*1024, r()*352, 2 + r()*r()*26, 0, 7); g.fill() }
        g.strokeStyle = '#b9ab85'
        g.lineWidth = 9
        g.strokeRect(24, 24, 976, 304)
        g.fillStyle = '#d8ceb0'
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.font = 'bold 118px Georgia, "Times New Roman", serif'
        const word = (text, y, space) => {
          const widths = [...text].map(ch => g.measureText(ch).width + space)
          let at = 512 - widths.reduce((a, b) => a + b, 0)/2
          for (const [i, ch] of [...text].entries()) { g.fillText(ch, at + widths[i]/2, y + (r() - .5)*3); at += widths[i] }
        }
        word('PORT', 112, 30)
        word('MERIDIAN', 242, 16)
        // Chips to the iron, rust bleeding down from them and from every bolt.
        const bleed = (px, py, size) => {
          const run = 30 + r()*130, grad = g.createLinearGradient(px, py, px, py + run)
          grad.addColorStop(0, 'rgba(120,52,18,.85)')
          grad.addColorStop(1, 'rgba(90,40,14,0)')
          g.fillStyle = grad
          g.fillRect(px - size*.4, py, size*.8, run)
          g.fillStyle = '#2a140a'
          g.beginPath()
          for (let k = 0; k < 9; k++) { const a = k/9*6.28, d = size*(.4 + r()); g[k ? 'lineTo' : 'moveTo'](px + Math.cos(a)*d, py + Math.sin(a)*d*.7) }
          g.fill()
        }
        for (let i = 0; i < 46; i++) bleed(r()*1024, r() < .5 ? r()*40 : r()*352, 2 + r()*r()*17)
        for (const [px, py] of [[46, 46], [978, 46], [46, 306], [978, 306], [512, 44], [512, 308]]) bleed(px, py, 11)
        for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(10,16,18,${r()*.4})`; g.fillRect(r()*1024, r()*352, 1 + r()*2.5, 1 + r()*2.5) }
        map = new T.CanvasTexture(c)
        map.colorSpace = T.SRGBColorSpace
        map.anisotropy = 8
      }
    }
    const sign = new T.Mesh(new T.PlaneGeometry(2.94, 1.01), new T.MeshStandardMaterial({ color: map ? 0xffffff : 0x14222e, map, roughness: .34, metalness: .25 }))
    sign.name = 'port sign'
    sign.position.set(x, 2.95, face + .036)
    group.add(sign)
    for (const [u, v] of [[-1.47, -.48], [1.47, -.48], [-1.47, .48], [1.47, .48]]) add('steel', new T.SphereGeometry(.035, 8, 6).translate(x + u, 2.95 + v, face + .05), 0x6a5a40)
    // A hawser coiled under it, three strands to the turn.
    for (let i = 0; i < 6; i++) for (let k = 0; k < 2; k++) {
      add('wool', new T.TorusGeometry(.52 - i*.038 - k*.11, .048, 6, 40).rotateX(Math.PI/2).translate(15.8 + rand()*.05, .05 + i*.075 + k*.03, .42 + rand()*.05), i % 2 ? 0x8a744c : 0x7a6844)
    }
  }

  // Lifebuoys either side of the name, in the harbour's quarters of red and white, a grab line round each.
  for (const [i, x] of [16.3, 20.55].entries()) {
    const at = new T.Matrix4().makeRotationZ(i ? -.12 : .2).setPosition(x, 1.6, .06)
    for (let q = 0; q < 8; q++) {
      const g = new T.TorusGeometry(.34, q % 2 ? .088 : .092, 12, 8, Math.PI/4).rotateZ(q*Math.PI/4)
      add('wool', g.applyMatrix4(at), q % 2 ? 0x8a1c12 : 0xc8c2b0)
    }
    for (let q = 0; q < 4; q++) add('wool', new T.TorusGeometry(.33, .014, 5, 16, Math.PI/2).scale(1, 1, 1).rotateZ(q*Math.PI/2 + .4).translate(Math.cos(q*Math.PI/2 + .4 + .785)*.1, Math.sin(q*Math.PI/2 + .4 + .785)*.1, .04).applyMatrix4(at), 0x8a744c)
    add('steel', new T.BoxGeometry(.06, .16, .1).translate(0, .42, -.05).applyMatrix4(at), 0x2e2a22)
  }

  // Crates and drums lashed down against the weather.
  for (const [x, z, turn, size] of [[30.9, 1.9, .3, .78], [31.3, 2.95, 1.2, .62], [15.3, -.45, .1, .55]]) {
    const at = new T.Matrix4().makeRotationY(turn).setPosition(x, 0, z), h = size/2
    const part = (w, hh, d, px, py, pz, tint) => add('iron', new T.BoxGeometry(w, hh, d).translate(px, py, pz).applyMatrix4(at), tint)
    part(size - .05, size - .05, size - .05, 0, h, 0, 0x8a7a5e)
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      part(.09, size, .09, a*(h - .04), h, b*(h - .04), 0x5e503a)
      part(size, .09, .05, 0, h + a*(h - .05), b*h, 0x6e5e44)
      part(.05, .09, size, b*h, h + a*(h - .05), 0, 0x6e5e44)
    }
    add('steel', new T.BoxGeometry(size + .03, size + .03, .05).translate(0, h, 0).applyMatrix4(at), 0x2e2a22)
  }
  for (const [x, z] of [[34.8, -3.4], [34.9, -4.3]]) {
    add('iron', scaled(new T.CylinderGeometry(.3, .3, .9, 20), 2, .6).translate(x, .45, z), 0x4a6a58)
    for (const y of [.02, .31, .6, .89]) add('iron', new T.TorusGeometry(.303, .018, 5, 24).rotateX(Math.PI/2).translate(x, y, z), 0x55564f)
  }

  // ---- flags that will not hold still ----
  const flagTime = uniforms.time
  const flagShape = new T.PlaneGeometry(1, 1, 28, 8).translate(.5, -.5, 0)
  const cloth = () => {
    const material = new T.MeshStandardMaterial({ roughness: .9, side: T.DoubleSide })
    material.onBeforeCompile = shader => {
      shader.uniforms.flagTime = flagTime
      shader.vertexShader = 'uniform float flagTime; varying vec2 vFlag;\n' + shader.vertexShader
        .replace('#include <beginnormal_vertex>', `
          float fu = position.x, fphase = instanceMatrix[3].x*1.7 + instanceMatrix[3].z;
          float wave = sin(fu*9. - flagTime*13. + fphase) + .5*sin(fu*19. - flagTime*23. + position.y*5.);
          float slope = 9.*cos(fu*9. - flagTime*13. + fphase) + 9.5*cos(fu*19. - flagTime*23. + position.y*5.);
          vec3 objectNormal = normalize(vec3(-slope*.11*fu, 0., 1.));`)
        .replace('#include <begin_vertex>', `vec3 transformed = position; vFlag = vec2(position.x, -position.y);
          transformed.z += wave*.2*fu + sin(fu*3.5 - flagTime*4. + fphase)*.25*fu;
          transformed.y += sin(fu*5. - flagTime*7. + fphase)*.24*fu - fu*fu*.3 + position.y*fu*.35*sin(flagTime*5. + fphase + fu*4.);`)
      shader.fragmentShader = 'varying vec2 vFlag;\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        // Torn at the fly, stitched in panels.
        float torn = vFlag.x - (.84 + .15*fract(sin(floor(vFlag.y*11.)*91.7)*43758.5));
        if (torn > 0.) discard;
        diffuseColor.rgb *= .75 + .25*step(.04, abs(fract(vFlag.y*3.) - .5)) - .2*smoothstep(.3, .9, vFlag.x)*fract(sin(floor(vFlag.x*40.)*12.9)*437.5);`)
    }
    material.customProgramCacheKey = () => 'port-flag'
    return material
  }
  const tints = [0x4a1610, 0x6a6656, 0x182c36, 0x5a3e14, 0x3e1410]
  const flags = new T.InstancedMesh(flagShape, cloth(), tints.length), hoist = new T.Object3D()
  flags.name = 'port flags'
  flags.frustumCulled = false
  group.add(flags)
  for (const [i, [x, foot, top, z, long, deep]] of [[35.2, 0, 6.2, 2.6, 2.8, 1.1], [15.2, 4.7, 7.8, -3.2, 2.2, .9], [20.6, 4.7, 8.6, -5.8, 3.4, 1.2], [33.6, 5.3, 9.4, -12.5, 3, 1.1], [27.5, 0, 6.6, -17.5, 2.4, 1]].entries()) {
    rod('steel', [x, foot, z], [x, top + .15, z], .055, 0x55514a, 8)
    add('steel', new T.SphereGeometry(.09, 8, 6).translate(x, top + .2, z), 0x8a7a50)
    rod('steel', [x, top - .6, z], [x - 1.6, foot + (foot ? 0 : 3), z + .4], .012, 0x6a665e, 4)
    hoist.position.set(x, top, z)
    hoist.scale.set(long, deep, long)
    hoist.rotation.y = -.12 + i*.05
    hoist.updateMatrix()
    flags.setMatrixAt(i, hoist.matrix)
    flags.setColorAt(i, new T.Color(tints[i]))
  }

  // ---- the flares ----
  const flames = []
  for (const [x, , z] of FLARES) {
    rod('paint', [x - .05, .03, z + .04], [x + .04, .34, z - .02], .028, 0x7a1a12, 8)
    rod('steel', [x + .04, .34, z - .02], [x + .055, .39, z - .03], .03, 0x2a2a28, 8)
    const flame = [
      card({ at: [x + .06, .45, z - .03], size: [.34, .46], colour: [9, 2.6, 1.6], face: true, additive: true }),
      card({ at: [x, .012 + rand()*.004, z], size: [6, 6], colour: [1.3, .07, .03], pitch: -Math.PI/2, additive: true, alpha: .34 }),
    ]
    flames.push(flame)
  }
  const flare = i => ({ value: new T.Vector3(FLARES[i][0], .5, FLARES[i][2]) })
  const flash = { value: 0 }, dawn = { value: 0 }

  // smoke, sparks and spray
  {
    const quad = new T.PlaneGeometry(1, 1), g = new T.InstancedBufferGeometry()
    g.index = quad.index
    g.setAttribute('position', quad.attributes.position)
    const from = [], seed = []
    for (const [x, y, z] of FLARES) {
      for (let i = 0; i < 26; i++) { from.push(x, y, z); seed.push(i/26 + rand()*.02, 0, rand()) }
      for (let i = 0; i < 40; i++) { from.push(x, y, z); seed.push(rand(), 1, rand()) }
    }
    for (const z of [3, -6, -16, -29]) for (let i = 0; i < 16; i++) { from.push(36.8, .2, z + rand()); seed.push(rand(), 2, rand()) }
    g.setAttribute('aFrom', new T.InstancedBufferAttribute(new Float32Array(from), 3))
    g.setAttribute('aSeed', new T.InstancedBufferAttribute(new Float32Array(seed), 3))
    g.instanceCount = from.length/3
    const puffs = new T.Mesh(g, new T.ShaderMaterial({ uniforms: { uTime: uniforms.time, uFlash: flash }, vertexShader: PUFF_VERTEX, fragmentShader: PUFF_FRAGMENT, transparent: true, depthWrite: false }))
    puffs.name = 'port smoke'
    puffs.frustumCulled = false
    puffs.renderOrder = 9
    group.add(puffs)
  }
  // rain
  {
    const quad = new T.PlaneGeometry(1, 1), g = new T.InstancedBufferGeometry()
    g.index = quad.index
    g.setAttribute('position', quad.attributes.position)
    g.setAttribute('uv', quad.attributes.uv)
    const n = 2600, drop = new Float32Array(n*4)
    for (let i = 0; i < n*4; i++) drop[i] = rand()
    g.setAttribute('aDrop', new T.InstancedBufferAttribute(drop, 4))
    g.instanceCount = n
    const rain = new T.Mesh(g, new T.ShaderMaterial({ uniforms: { uTime: uniforms.time, uFlash: flash, uWind: uniforms.wind, uFlareA: flare(0), uFlareB: flare(1) }, vertexShader: RAIN_VERTEX, fragmentShader: RAIN_FRAGMENT, transparent: true, depthWrite: false }))
    rain.name = 'port rain'
    rain.frustumCulled = false
    rain.renderOrder = 10
    group.add(rain)
  }

  // ---- the standing sea ----
  {
    // [radius, height, how much the top moves]: flat swell from the hull out to the foot, then up and over.
    const profile = [[30, -9, 0], [52, -8, .5], [74, -7.4, .7], [94, -6.6, 1], [112, -4.4, 1], [126, -1, .4], [119, 9, .3], [114, 21, .3], [109, 34, .4], [104, 45, .5], [98, 50, .7], [93.5, 48.5, .8], [91, 45, 1]]
    const face = [0, .02, .05, .08, .13, .2, .38, .56, .74, .88, .955, .985, 1]
    const around = 720, position = [], wave = [], index = []
    for (let i = 0; i <= around; i++) {
      const a = i/around*Math.PI*2
      for (const [j, [r, h, loose]] of profile.entries()) {
        const wide = r + (j > 4 ? Math.sin(a*9 + j*.3)*2.2 + Math.sin(a*23 - j*.5)*.9 : 0)
        position.push(Math.sin(a)*wide, h, -Math.cos(a)*wide)
        wave.push(Math.atan2(Math.sin(a - .7), Math.cos(a - .7)), face[j], loose)
      }
    }
    const n = profile.length
    for (let i = 0; i < around; i++) for (let j = 0; j < n - 1; j++) {
      const k = i*n + j
      index.push(k, k + n, k + 1, k + n, k + n + 1, k + 1)
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
    g.setAttribute('aWave', new T.Float32BufferAttribute(wave, 3))
    g.setIndex(index)
    const sea = new T.Mesh(g, new T.ShaderMaterial({ uniforms: { uTime: uniforms.time, uFlash: flash, uDawn: dawn }, vertexShader: WAVE_VERTEX, fragmentShader: WAVE_FRAGMENT, side: T.DoubleSide }))
    sea.name = 'port wave'
    sea.position.set(20, 0, -4)
    sea.frustumCulled = false
    group.add(sea)
  }

  // ---- lightning ----
  const bolts = [[-.04, 3], [.62, 7], [1.35, 11]].map(([bearing, seed]) => {
    let s = seed*977
    const r = () => (s = Math.imul(s, 1664525) + 1013904223 >>> 0)/4294967296
    const position = []
    const way = (x, y, z, to, step, width) => {
      while (y > to) {
        const nx = x + (r() - .5)*step*1.5, ny = y - step*(.5 + r()*.7), nz = z
        position.push(x - width, y, z, nx - width*.8, ny, nz, x + width, y, z, x + width, y, z, nx - width*.8, ny, nz, nx + width*.8, ny, nz)
        if (width > .2 && r() < .22) way(nx, ny, nz, Math.max(to, ny - 26*r()), step*.7, width*.4)
        x = nx; y = ny; width *= .96
      }
    }
    way(0, 108, 0, 38, 5.5, .42)
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
    const bolt = new T.Mesh(g, new T.MeshBasicMaterial({ color: new T.Color(5, 5.8, 7), side: T.DoubleSide, fog: false }))
    bolt.name = 'port bolt'
    bolt.position.set(20 + Math.sin(bearing)*150, 0, -4 - Math.cos(bearing)*150)
    bolt.rotation.y = -bearing
    bolt.visible = false
    bolt.frustumCulled = false
    group.add(bolt)
    return bolt
  })

  // ---- the answer, far out ----
  const answer = [
    // one small far lamp: no cross of rays, no glow round it
    card({ at: [92, 23, -30], size: [.9, 1.1], colour: [6, 3.8, 1.5], face: true, additive: true }),
  ]
  for (const c of answer) c.visible = false
  // None of these is worth drawing a second time for the wet deck's mirror.
  for (const o of [...bolts, ...answer, ...group.children.filter(o => /port (smoke|rain|flags|lantern)/.test(o.name) || (o.name === 'card' && o.position.y > 5))]) o.userData.skipDeckReflection = true

  // ---- the harbour corner the last stop faces: the board of boats still out, and the people waiting for one ----
  // In meshes of its own, so the ship's shared batches (and their baked light) stay as they are.
  {
    let seed = 977
    const r = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0)/4294967296
    const bins = { wool: [], steel: [], paint: [] }, color = new T.Color(), up = new T.Vector3(0, 1, 0)
    const put = (key, geometry, tint) => {
      const g = geometry.index ? geometry.toNonIndexed() : geometry
      color.set(tint)
      bins[key].push([g, color.toArray()])
    }
    const bx = (key, x, y, z, w, h, d, tint, turn = 0, roll = 0) => put(key, new T.BoxGeometry(w, h, d).rotateX(roll).rotateY(turn).translate(x, y, z), tint)
    const line = (key, a, b, radius, tint, sides = 5) => {
      const from = new T.Vector3(...a), way = new T.Vector3(...b).sub(from)
      put(key, new T.CylinderGeometry(radius, radius, way.length(), sides, 1, true).applyQuaternion(new T.Quaternion().setFromUnitVectors(up, way.clone().normalize()))
        .translate(a[0] + way.x/2, a[1] + way.y/2, a[2] + way.z/2), tint)
    }

    // The board on two tarred posts, a weather hood over it.
    for (const z of [-9.15, -14.45]) {
      bx('wool', 12.45, 2.9, z, .24, 5.8, .24, 0x3a2a1c)
      line('wool', [12.45, 2.3, z], [12.45, 3.3, z + (z > -11 ? -.75 : .75)], .07, 0x3a2a1c)
      bx('steel', 12.45, .12, z, .5, .24, .5, 0x2a2826)
    }
    bx('wool', 12.4, 4.5, -11.8, .12, 2.36, 5.1, 0x2c2016)
    bx('wool', 12.62, 5.86, -11.8, .7, .09, 5.9, 0x241a12)
    if (typeof document !== 'undefined' && document.createElement) {
      const c = document.createElement('canvas')
      c.width = 1024
      c.height = 456
      const g = c.getContext?.('2d')
      if (g) {
        g.fillStyle = '#14201f'
        g.fillRect(0, 0, 1024, 456)
        for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(170,190,180,${r()*.035})`; g.beginPath(); g.arc(r()*1024, r()*456, 2 + r()*r()*34, 0, 7); g.fill() }
        g.textBaseline = 'middle'
        const write = (text, x, y, size, ink, align = /** @type {CanvasTextAlign} */ ('left')) => {
          g.font = `bold ${size}px "Chalkboard SE", "Trebuchet MS", sans-serif`
          g.fillStyle = ink
          g.textAlign = align
          g.fillText(text, x, y)
        }
        const chalk = (x0, y0, x1, y1, width, ink) => { g.strokeStyle = ink; g.lineWidth = width; g.beginPath(); g.moveTo(x0, y0 + (r() - .5)*6); g.lineTo(x1, y1 + (r() - .5)*6); g.stroke() }
        write('BOATS OUT', 70, 56, 76, '#e4ddc6')
        chalk(60, 104, 964, 104, 6, '#8f8a78')
        for (const [i, name] of ['KITTIWAKE', 'LITTLE ANN', 'SALTER'].entries()) {
          const y = 150 + i*62
          write(name, 70, y, 54, '#b4bcae')
          write('HOME', 954, y, 54, '#b4bcae', 'right')
          chalk(60, y + 3, 420, y - 4, 7, '#c9c4b0')
        }
        write('MORROW', 70, 376, 100, '#fff4d8')
        write('?', 930, 376, 112, '#ffc55a', 'center')
        g.strokeStyle = '#ffc55a'
        g.lineWidth = 8
        g.beginPath()
        g.ellipse(270, 376, 245, 66, -.02, .3, 6.5)
        g.stroke()
        // One stroke for every hour somebody has waited.
        for (let i = 0; i < 14; i++) { const x = 575 + i*20 + Math.floor(i/5)*14; if (i % 5 === 4) chalk(x - 84, 398, x - 4, 354, 6, '#e8e2cc'); else chalk(x, 350, x - 5, 402, 6, '#e8e2cc') }
        const map = new T.CanvasTexture(c)
        map.colorSpace = T.SRGBColorSpace
        map.anisotropy = 8
        const sign = new T.Mesh(new T.PlaneGeometry(4.9, 2.18), new T.MeshStandardMaterial({ color: 0xffffff, map, roughness: .34, metalness: .25 }))
        sign.name = 'port boats board'
        sign.rotation.y = Math.PI/2
        sign.position.set(12.47, 4.5, -11.8)
        group.add(sign)
      }
    }

    // Nets hung up to dry, corks along the head rope.
    const net = (x, z0, z1, top, drop, cols, rows) => {
      const at = (i, j) => {
        const u = i/cols, v = j/rows
        return [x + .14*Math.sin(u*9 + v*3)*v, top - .22*Math.sin(u*Math.PI) - v*drop*(.68 + .32*Math.sin(u*7.3 + 1)*Math.sin(u*3.1)), z0 + (z1 - z0)*(u + .05*Math.sin(v*5 + u*8))]
      }
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        line('wool', at(i, j), at(i + 1, j + 1), .014, 0x3c3020, 3)
        line('wool', at(i + 1, j), at(i, j + 1), .014, 0x3c3020, 3)
      }
      for (let i = 0; i < cols; i++) {
        line('wool', at(i, 0), at(i + 1, 0), .035, 0x6a5638)
        if (i % 2 === 0) put('paint', new T.CylinderGeometry(.085, .085, .17, 8).rotateX(Math.PI/2).translate(...at(i + .5, 0)), 0xb8642a)
      }
    }
    net(12.5, -7.15, -9.05, 3.5, 2.7, 9, 11)
    net(12.45, -14.6, -17.6, 3.9, 2.5, 14, 10)
    for (const [y, z] of [[2.5, -15.3], [1.9, -16.4], [2.9, -17]]) put('paint', new T.SphereGeometry(.14, 12, 8).translate(12.66, y, z), 0x1e3e34)

    // Lobster pots, stacked as they came off the last boat: none square to the next.
    const pot = (x, y, z, turn) => {
      const m = new T.Matrix4().makeRotationY(turn).setPosition(x, y, z)
      const p = (a, b, c) => new T.Vector3(a, b, c).applyMatrix4(m).toArray()
      for (const e of [-.3, .3]) line('wool', p(-.42, .03, e), p(.42, .03, e), .03, 0x5a4228)
      for (const u of [-.42, -.14, .14, .42]) {
        line('wool', p(u, .03, -.3), p(u, .03, .3), .03, 0x5a4228)
        for (let k = 0; k < 6; k++) { const a = k*Math.PI/6, b = a + Math.PI/6; line('wool', p(u, .03 + Math.sin(a)*.34, Math.cos(a)*.3), p(u, .03 + Math.sin(b)*.34, Math.cos(b)*.3), .024, 0x7a5a34, 4) }
      }
      for (let k = 1; k < 6; k++) { const a = k*Math.PI/6; line('wool', p(-.42, .03 + Math.sin(a)*.34, Math.cos(a)*.3), p(.42, .03 + Math.sin(a)*.34, Math.cos(a)*.3), .012, 0x4a3a24, 3) }
    }
    for (const [x, y, z, turn] of [[12.75, 0, -15.95, 1.5], [12.7, 0, -16.7, 1.72], [12.85, 0, -17.5, 1.35], [12.7, .39, -16.3, 1.62], [12.75, .39, -17.15, 1.9], [12.72, .78, -16.65, 1.4],
      [14, 1.5, -18.55, .3], [14.95, 1.5, -18.5, -.2], [14.45, 1.89, -18.6, .1], [12.7, 0, -7.45, 1.8]]) pot(x, y, z, turn)

    // Their things on and round a bench: cases tied with cord, bundles, a child's red boat.
    for (const z of [-9.9, -11.3]) bx('wool', 12.7, .22, z, .42, .44, .1, 0x3a2a1c)
    bx('wool', 12.72, .48, -10.6, .5, .08, 1.75, 0x5a3e24)
    bx('wool', 12.47, .86, -10.6, .08, .3, 1.75, 0x5a3e24)
    const trunk = (x, y, z, w, h, d, turn, tint) => {
      bx('paint', x, y + h/2, z, w, h, d, tint, turn)
      for (const e of [-d*.27, d*.27]) bx('wool', x + e*Math.sin(turn), y + h/2, z + e*Math.cos(turn), w + .03, h + .03, .07, 0x2a1c10, turn)
      put('steel', new T.TorusGeometry(.09, .018, 5, 12, Math.PI).rotateY(Math.PI/2 + turn).translate(x, y + h + .02, z), 0x2a2620)
    }
    trunk(12.7, .52, -10.15, .34, .36, .62, .12, 0x5a2a1a)
    trunk(12.72, 0, -12.35, .5, .58, .9, -.14, 0x2c3a30)
    trunk(12.7, .6, -12.3, .42, .32, .66, .2, 0x6a4a24)
    trunk(12.75, 0, -13.2, .44, .4, .62, .35, 0x4a2418)
    for (const [y, z, size, tint] of [[.7, -11.05, .2, 0x6a3a30], [.24, -13.75, .28, 0x41506a], [.2, -9.35, .22, 0x8a7a5a]]) {
      put('wool', new T.SphereGeometry(size, 10, 7).scale(1, .82, 1.15).translate(12.78, y, z), tint)
      put('wool', new T.ConeGeometry(size*.3, size*.55, 6).translate(12.78, y + size*.92, z), tint)
    }
    put('paint', new T.ConeGeometry(.11, .34, 4).rotateX(Math.PI/2).scale(1, .6, 1).translate(12.82, .59, -10.8), 0x9a241a)
    line('paint', [12.82, .6, -10.8], [12.82, .86, -10.8], .008, 0x3a3020)
    put('paint', new T.ConeGeometry(.09, .18, 3).scale(.15, 1, 1).translate(12.82, .77, -10.74), 0xd8d0b8)

    // An admiralty anchor leant on the post, its chain run out on the deck.
    line('steel', [13, .12, -14.95], [12.55, 2.05, -14.75], .085, 0x35302a, 8)
    put('steel', new T.TorusGeometry(.66, .08, 8, 20, Math.PI*.9).rotateZ(Math.PI*1.05).rotateY(Math.PI/2).translate(13, .76, -14.95), 0x35302a)
    line('steel', [12.62, 1.77, -15.3], [12.62, 1.77, -14.2], .06, 0x35302a, 8)
    put('steel', new T.TorusGeometry(.17, .04, 6, 16).rotateY(Math.PI/2).translate(12.52, 2.2, -14.73), 0x35302a)
    for (let i = 0; i < 22; i++) put('steel', new T.TorusGeometry(.085, .024, 4, 8).rotateX(i % 2 ? Math.PI/2 : .2).rotateY(Math.PI/2 + Math.sin(i*.4)*.7).translate(13.05 + Math.sin(i*.45)*.22, .05, -13.4 - i*.075), 0x3a342c)

    // Oilskins and sou'westers hung on the house to the left, somebody's still dripping.
    bx('wool', 17.55, 2.02, -6.79, 3, .14, .07, 0x3a2a1c)
    // A coat off a peg: narrow at the shoulders, falling in folds, never two alike.
    const coat = (x, tint, lean, long) => {
      const g = new T.CylinderGeometry(1, 1, 1, 26, 10, true), at = g.attributes.position
      for (let i = 0; i < at.count; i++) {
        const v = .5 - at.getY(i), a = Math.atan2(at.getX(i), at.getZ(i))
        const wide = (v < .12 ? .08 + v*1.6 : .27 + (v - .12)*.07) + .035*v*Math.sin(a*7 + x*3)
        const deep = .09 + .03*Math.sin(v*3) + .05*v*Math.sin(a*5 + v*4 + x)
        at.setXYZ(i, x + Math.sin(a)*wide + lean*v + .03*Math.sin(v*6 + x), 1.98 - v*long - .04*v*v*Math.sin(a*4 + x*2), -6.9 + Math.cos(a)*deep)
      }
      g.computeVertexNormals()
      put('wool', g, tint)
      line('wool', [x + lean*.1, 1.84, -6.99], [x + lean, 1.98 - long, -7.02], .012, 0x14100c)
      for (const side of [-1, 1]) {
        line('wool', [x + side*.2, 1.8, -6.9], [x + side*.33, 1.42, -6.93], .075, tint, 8)
        line('wool', [x + side*.33, 1.42, -6.93], [x + side*.3 + lean*.5, 1.03, -6.97], .062, tint, 8)
        line('wool', [x, 1.93, -7], [x + side*.12, 1.76, -7.01], .035, tint, 6)
      }
    }
    for (const [x, tint, lean, long, hat] of [[16.45, 0x8a6a22, .05, 1.22, 1], [17.35, 0x222e34, -.04, 1.05, 0], [18.55, 0x5e2a1c, .09, 1.3, 1]]) {
      coat(x, tint, lean, long)
      if (hat) {
        put('wool', new T.SphereGeometry(.15, 12, 6, 0, Math.PI*2, 0, Math.PI/2).translate(x, 2.09, -6.9), tint)
        put('wool', new T.CylinderGeometry(.22, .25, .022, 16).rotateX(.3).translate(x, 2.085, -6.9), tint)
      }
      line('steel', [x, 2.02, -6.8], [x, 1.93, -6.9], .012, 0x6a665e)
    }
    for (const x of [17.8, 18.05]) {
      put('paint', new T.CylinderGeometry(.09, .11, .46, 8).translate(x, .23, -6.85), 0x1a1c18)
      bx('paint', x, .05, -6.95, .18, .1, .3, 0x1a1c18)
    }

    // Oars and a spare buoy on the house to the right.
    for (const [a, b] of [[[17.1, .05, -15.02], [18.5, 3.1, -15.34]], [[18.55, .05, -15.02], [17.35, 3.15, -15.34]], [[16.75, .05, -15.02], [16.95, 3, -15.34]]]) {
      line('wool', a, b, .045, 0x8a6a40, 6)
      const way = new T.Vector3(...b).sub(new T.Vector3(...a)).normalize()
      put('wool', new T.BoxGeometry(.2, .72, .05).applyQuaternion(new T.Quaternion().setFromUnitVectors(up, way)).translate(b[0] - way.x*.34, b[1] - way.y*.34, b[2] - way.z*.34), 0x7a2a1a)
    }
    for (let q = 0; q < 8; q++) put('wool', new T.TorusGeometry(.38, .1, 10, 7, Math.PI/4).rotateZ(q*Math.PI/4).translate(18.6, 1.55, -15.2), q % 2 ? 0x8a1c12 : 0xc8c2b0)

    // Signal pennants strung from the board out to both houses, snapping in the gale.
    const cloth2 = flags.material, pennants = new T.InstancedMesh(flagShape, cloth2, 16), pole = new T.Object3D()
    const tint = [0x9a2a1a, 0xc8b060, 0x2a5a6a, 0xd0c8b0, 0x6a2a4a]
    let n = 0
    for (const [a, b] of [[[12.5, 5.95, -9.15], [18.8, 5, -6.85]], [[12.5, 5.95, -14.45], [19, 4.9, -15.3]]]) {
      const at = u => [a[0] + (b[0] - a[0])*u, a[1] + (b[1] - a[1])*u - .55*Math.sin(u*Math.PI), a[2] + (b[2] - a[2])*u]
      for (let i = 0; i < 12; i++) line('wool', at(i/12), at((i + 1)/12), .014, 0x6a665e, 3)
      for (let i = 0; i < 8; i++, n++) {
        pole.position.set(...at((i + .5)/8.4))
        pole.rotation.y = -.9 + r()*.4
        pole.scale.set(.34 + r()*.12, .28, .4)
        pole.updateMatrix()
        pennants.setMatrixAt(n, pole.matrix)
        pennants.setColorAt(n, color.set(tint[n % tint.length]))
      }
    }
    pennants.name = 'port pennants flags'
    pennants.frustumCulled = false
    pennants.userData.skipDeckReflection = true
    group.add(pennants)

    for (const [key, list] of Object.entries(bins)) {
      const size = list.reduce((sum, [g]) => sum + g.attributes.position.count, 0)
      const position = new Float32Array(size*3), normal = new Float32Array(size*3), uv = new Float32Array(size*2), tints = new Float32Array(size*3)
      let at = 0
      for (const [g, c] of list) {
        position.set(g.attributes.position.array, at*3)
        normal.set(g.attributes.normal.array, at*3)
        if (g.attributes.uv) uv.set(g.attributes.uv.array, at*2)
        for (let i = 0; i < g.attributes.position.count; i++) tints.set(c, (at + i)*3)
        at += g.attributes.position.count
        g.dispose()
      }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.BufferAttribute(position, 3))
      g.setAttribute('normal', new T.BufferAttribute(normal, 3))
      g.setAttribute('uv', new T.BufferAttribute(uv, 2))
      g.setAttribute('color', new T.BufferAttribute(tints, 3))
      const mesh = new T.Mesh(g, materials[key])
      mesh.name = 'port corner ' + key
      mesh.receiveShadow = true
      group.add(mesh)
    }
  }

  // ---- the gangway, its two masts and chains, and the sparks off them ----
  let gangStep = null
  if (GANGWAY) {
    const { long: L, width: W, up, down, along } = GANG, [hx, hy, hz] = GANG.hinge, yaw = Math.atan2(along[0], along[1])
    const side = [Math.cos(yaw), -Math.sin(yaw)], color = new T.Color(), up3 = new T.Vector3(0, 1, 0)
    // parts of one moving or still body, merged by material
    const body = (parent, name, make) => {
      const bins = {}
      const put = (key, geometry, tint) => {
        const g = geometry.index ? geometry.toNonIndexed() : geometry, p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv
        for (let i = 0; i < p.count; i++) {
          const flat = Math.abs(n.getY(i)) > .7
          uv.setXY(i, (flat || Math.abs(n.getZ(i)) > .7 ? p.getX(i) : p.getZ(i))/1.4, (flat ? p.getZ(i) : p.getY(i))/1.4)
        }
        color.set(tint)
        ;(bins[key] ||= []).push([g, color.toArray()])
      }
      make(put)
      for (const [key, list] of Object.entries(bins)) {
        const size = list.reduce((sum, [g]) => sum + g.attributes.position.count, 0)
        const position = new Float32Array(size*3), normal = new Float32Array(size*3), uv = new Float32Array(size*2), tints = new Float32Array(size*3)
        let at = 0
        for (const [g, c] of list) {
          position.set(g.attributes.position.array, at*3)
          normal.set(g.attributes.normal.array, at*3)
          uv.set(g.attributes.uv.array, at*2)
          for (let i = 0; i < g.attributes.position.count; i++) tints.set(c, (at + i)*3)
          at += g.attributes.position.count
          g.dispose()
        }
        const g = new T.BufferGeometry()
        for (const [attr, data, n] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2], ['color', tints, 3]]) g.setAttribute(attr, new T.BufferAttribute(data, n))
        const mesh = new T.Mesh(g, materials[key])
        mesh.name = name + ' ' + key
        mesh.receiveShadow = true
        parent.add(mesh)
      }
    }
    const box = (w, h, d, x, y, z) => new T.BoxGeometry(w, h, d).translate(x, y, z)
    const bar = (a, b, r, n = 8) => {
      const from = new T.Vector3(...a), way = new T.Vector3(...b).sub(from)
      return new T.CylinderGeometry(r, r, way.length(), n).applyQuaternion(new T.Quaternion().setFromUnitVectors(up3, way.clone().normalize()))
        .translate(a[0] + way.x/2, a[1] + way.y/2, a[2] + way.z/2)
    }
    const whole = new T.Group(), turned = new T.Group(), leaf = new T.Group()
    whole.name = 'port gangway'
    turned.position.set(hx, hy, hz)
    turned.rotation.y = yaw
    turned.add(leaf)
    whole.add(turned)
    group.add(whole)

    // The leaf: plates and treads above, ribs below (what you see while it hangs), rails, a striped lip.
    body(leaf, 'gangway', put => {
      put('iron', box(W - .1, .09, L, 0, -.045, L/2), 0x6a625a)
      for (let z = .3; z < L; z += .42) put('steel', box(W - .3, .045, .08, 0, .02, z), 0x9a948a)
      for (let z = .2; z < L; z += .98) put('paint', box(W + .06, .2, .14, 0, -.2, z), 0x8a5a2a)
      for (let z = .2, i = 0; z + .98 < L; z += .98, i++) put('paint', bar([(i % 2 ? 1 : -1)*(W/2 - .16), -.22, z], [(i % 2 ? -1 : 1)*(W/2 - .16), -.22, z + .98], .04, 5), 0x6a4422)
      for (const x of [-W/2, W/2]) {
        put('paint', box(.16, .42, L, x, -.11, L/2), 0x9a3a22)
        for (let z = .15; z <= L; z += (L - .25)/8) {
          put('steel', bar([x, .05, z], [x, 1.08, z], .038), 0xc8c0ae)
          put('paint', box(.13, .13, .05, x, -.11, z + .1), 0xd8c8a0)
        }
        put('steel', bar([x, 1.08, .1], [x, 1.08, L - .08], .055), 0xd8d0bc)
        put('steel', bar([x, .58, .1], [x, .58, L - .08], .03), 0xb0a894)
      }
      for (let i = 0; i < 9; i++) put('paint', box((W + .16)/9, .34, .16, -W/2 - .08 + (i + .5)*(W + .16)/9, -.13, L - .02), i % 2 ? 0x1a1610 : 0xf0b428)
      put('steel', bar([-W/2 - .14, -.3, L - .1], [W/2 + .14, -.3, L - .1], .1, 12), 0x8a8478)
      for (const x of [-W/2 - .12, W/2 + .12]) put('steel', new T.TorusGeometry(.13, .035, 6, 14).rotateY(Math.PI/2).translate(x, .1, L - .14), 0xd0c8b4)
    })

    // What holds it: the hinge drum, two masts with their wheels, and the sill it comes down on.
    const HIGH = 4.9, OUT = W/2 + .3
    const still = new T.Group()
    still.position.copy(turned.position)
    still.rotation.y = yaw
    whole.add(still)
    body(still, 'gangway mast', put => {
      put('steel', bar([-OUT - .1, -.16, 0], [OUT + .1, -.16, 0], .2, 14), 0x5a544a)
      for (const x of [-OUT, OUT]) {
        put('paint', box(.24, HIGH + .3, .24, x, HIGH/2 - .1, -.12), 0x8a3a22)
        put('paint', bar([x, .05, -1.9], [x, HIGH*.8, -.16], .07), 0x6a3020)
        put('steel', new T.TorusGeometry(.3, .07, 8, 20).rotateY(Math.PI/2).translate(x, HIGH + .1, .04), 0xb0a48c)
        for (let y = .6; y < HIGH; y += .9) put('steel', box(.3, .07, .3, x, y, -.12), 0x8a8274)
      }
      put('paint', box(OUT*2 + .4, .24, .24, 0, HIGH + .5, -.16), 0x8a3a22)
    })
    const sill = new T.Group()
    sill.position.set(FOOT[0], 0, FOOT[2])
    sill.rotation.y = yaw
    whole.add(sill)
    body(sill, 'gangway sill', put => {
      put('steel', box(W + .5, .03, .9, 0, .015, .15), 0x4a463e)
      for (let i = 0; i < 12; i++) put('paint', box((W + .5)/12, .012, .16, -W/2 - .25 + (i + .5)*(W + .5)/12, .037, .52), i % 2 ? 0x1a1610 : 0xe0a420)
    })

    // Two chains from the wheels to the free end, paid out as it sinks.
    const LINKS = 84
    const chains = new T.InstancedMesh(new T.TorusGeometry(.085, .027, 5, 10).scale(.72, 1.28, 1), new T.MeshStandardMaterial({ color: 0x9a9284, roughness: .42, metalness: .75 }), LINKS*2)
    chains.name = 'gangway chains'
    chains.frustumCulled = false
    chains.userData.skipDeckReflection = true
    whole.add(chains)
    const link = new T.Object3D(), from = new T.Vector3(), to = new T.Vector3(), way = new T.Vector3(), at = new T.Vector3()
    const spin = new T.Quaternion()
    let angle = up
    const set = (a, sag = .2, time = 0) => {
      angle = a
      leaf.rotation.x = -a
      const flat = Math.cos(a)*(L - .14), high = hy + Math.sin(a)*(L - .14) + .12
      let n = 0
      for (const s of [-OUT, OUT]) {
        from.set(hx + side[0]*s, hy + HIGH + .1, hz + side[1]*s)
        to.set(hx + along[0]*flat + side[0]*s*(W/2 + .12)/OUT, high, hz + along[1]*flat + side[1]*s*(W/2 + .12)/OUT)
        way.copy(to).sub(from).normalize()
        for (let i = 0; i < LINKS; i++, n++) {
          const u = (i + .5)/LINKS
          at.copy(from).lerp(to, u)
          at.y -= Math.sin(u*Math.PI)*sag
          at.x += Math.sin(u*9 + time*31)*Math.sin(u*Math.PI)*sag*.12
          link.position.copy(at)
          link.quaternion.setFromUnitVectors(up3, way).multiply(spin.setFromAxisAngle(up3, i % 2 ? Math.PI/2 : 0))
          link.updateMatrix()
          chains.setMatrixAt(n, link.matrix)
        }
      }
      chains.instanceMatrix.needsUpdate = true
    }
    set(up)

    // Sparks: short hot slivers that fall.
    const SPARKS = 90
    const hot = new T.InstancedMesh(new T.BoxGeometry(.018, .018, .16), new T.MeshBasicMaterial({ color: new T.Color(7, 3.2, .9), fog: false }), SPARKS)
    hot.name = 'gangway sparks'
    hot.frustumCulled = false
    hot.userData.skipDeckReflection = true
    whole.add(hot)
    const bits = Array.from({ length: SPARKS }, () => ({ p: new T.Vector3(), v: new T.Vector3(), life: 0 }))
    const ahead = new T.Vector3(0, 0, 1), none = new T.Matrix4().makeScale(0, 0, 0)
    for (let i = 0; i < SPARKS; i++) hot.setMatrixAt(i, none)
    let nextBit = 0, seed = 7
    const r = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0)/4294967296
    gangStep = dt => {
      let moved = false
      for (const [i, b] of bits.entries()) {
        if (b.life <= 0) continue
        moved = true
        if ((b.life -= dt) <= 0) { hot.setMatrixAt(i, none); continue }
        b.v.y -= 7*dt
        b.p.addScaledVector(b.v, dt)
        link.position.copy(b.p)
        link.quaternion.setFromUnitVectors(ahead, way.copy(b.v).normalize())
        link.scale.setScalar(Math.min(1, b.life*3))
        link.updateMatrix()
        link.scale.setScalar(1)
        hot.setMatrixAt(i, link.matrix)
      }
      if (moved) hot.instanceMatrix.needsUpdate = true
    }
    whole.userData.gangway = {
      set,
      /** n sparks at a place: 'hinge', 'wheel' or 'lip', left or right chosen by chance. */
      spark(where, n = 1, force = 1) {
        for (let i = 0; i < n; i++) {
          const b = bits[nextBit = (nextBit + 1) % SPARKS], s = (r() < .5 ? -1 : 1)*(where === 'lip' ? r()*W/2 : OUT)
          const out = where === 'lip' ? Math.cos(angle)*L : 0, y = where === 'lip' ? hy + Math.sin(angle)*L : where === 'wheel' ? hy + HIGH + .1 : hy
          b.p.set(hx + along[0]*out + side[0]*s, y, hz + along[1]*out + side[1]*s)
          b.v.set((r() - .5)*3 + along[0]*1.4, (r()*2.4 - .4)*force, (r() - .5)*3 + along[1]*1.4)
          b.life = .35 + r()*.6
        }
      },
    }
  }

  let here = 0, next = 1, asked = -1, thrown = false, struck = 0, which = 0, thunder = -1, stopWas = -1
  const sky = () => {
    let top = root
    while (top.parent) top = top.parent
    return top.userData.placeSky
  }
  // Her ending: the road is lit, so every flare the harbour has goes up over the sea, one after another.
  const RED = [3.6, .5, .25], GOLD = [3.4, 2.2, .7], WHITE = [2.2, 2.6, 2.8]
  const sendoff = flares(T, [
    { from: [9, 3, -9], to: [-1, 19, -9], at: .1, colour: RED },
    { from: [12, 2, 3], to: [8, 11, 2], at: .7, colour: GOLD },
    { from: [12, 2, -20], to: [8, 11, -21], at: 1.3, colour: WHITE },
    { from: [6, 4, -13], to: [-6, 22, -15], at: 1.8, colour: GOLD },
    { from: [6, 4, -6], to: [-4, 20, -4], at: 2.3, colour: RED },
    { from: [14, 3, 1], to: [11, 10, -1], at: 2.7, colour: WHITE },
    { from: [8, 4, -10], to: [-2, 17, -12], at: 2.85, colour: RED },
    { from: [14, 3, -19], to: [11, 10, -18], at: 3, colour: GOLD },
], { stars: 170, size: 1.15, spread: 8 })
  // and her road: two rows of lamps on the ground run away from your feet to the board, and frame it
  const road = []
  for (let i = 0; i < 16; i++) for (const z of [-8.3, -14.9]) road.push({ at: [20.6 - i*.53, .14, z + (z > -11 ? -1 : 1)*i*.04], delay: .15 + i*.11, colour: i % 4 === 3 ? [4.4, 1, .4] : [4.6, 3.1, 1.3] })
  for (let i = 0; i <= 18; i++) for (const y of [3.14, 6.04]) road.push({ at: [12.75, y, -8.95 - i*.315], delay: 2 + Math.abs(i - 9)*.07, colour: [4.6, 3.1, 1.3] })
  for (let i = 1; i < 9; i++) for (const z of [-8.95, -14.62]) road.push({ at: [12.75, 3.14 + i*.32, z], delay: 2.6 + i*.06, colour: [4.6, 3.1, 1.3] })
  const lamps_ = glints(T, 'road', road, { shape: new T.SphereGeometry(.072, 8, 6), over: .3 })
  group.add(lamps_.group)
  group.add(sendoff.points)

  return {
    show(place, lit) {
      if (materials.lens) materials.lens.color.setRGB(.05, .07, .08)
      if (place !== 'port-meridian') { here = 0; next = 1; asked = -1; flash.value = 0 }
      dawn.value = lit && place === 'port-meridian' ? 1 : 0
    },
    frame(dt, time, state) {
      here += dt
      gangStep?.(dt)
      const end = ending('port-meridian', dt)
      sendoff.update(end)
      lamps_.update(end)
      const still = calm()
      // The answer: a throw, a breath, then two blinks. At the last stop it stays with you.
      const k = state.burst?.k || 0
      if (k > .3 && !thrown) asked = here
      thrown = k > .1
      const since = asked < 0 ? -1 : here - asked - 1.2
      const blink = since > 0 && since < 1.5 && (since % .75) < .42
      const bob = Math.sin(time*.9)*1
      for (const c of answer) {
        c.visible = blink || state.stop >= 2
        c.position.y = 23 + bob
      }
      // Lightning: the first a second after you arrive, then every six to nine; a pulse and one echo.
      if (state.stop !== stopWas) { stopWas = state.stop; next = Math.min(next, here + 1) }
      if (here >= next) {
        next = here + 6 + 3*((Math.sin(here*91.7) + 1)/2)
        struck = here
        which = (which + 1) % bolts.length
        thunder = here + 1
      }
      const s = here - struck
      const pulse = t => t < 0 ? 0 : Math.max(0, 1 - t/.15)
      let power = struck <= 0 ? 0 : still ? Math.max(0, Math.sin(Math.min(1, s)*Math.PI))*.4 : Math.max(pulse(s), pulse(s - .27)*.75)
      const held = group.userData.hold
      if (held !== undefined) { power = held; for (const c of answer) c.visible = true }
      if (power > flash.value && !still) sky()?.flash(power)
      flash.value = power
      for (const [i, bolt] of bolts.entries()) bolt.visible = !still && i === which && power > .25
      if (thunder > 0 && here >= thunder) {
        thunder = -1
        globalThis.window?.dispatchEvent(new CustomEvent('blackout-thunder'))
      }
      // The flares sputter, and what they light sputters with them.
      for (const [i, [core, pool]] of flames.entries()) {
        const f = .82 + .12*Math.sin(time*31 + i*2) + .1*Math.sin(time*53 + i*5) + .06*Math.sin(time*11 + i)
        core.scale.set(.8 + f*.3, f*f*1.2, 1)
        pool.material.opacity = .34*f
        if (i === 0 && state.spot) state.spot.intensity = mood.spot.intensity*f
        if (i === 1) mood.key.power = 34*f
      }
    },
  }
}
