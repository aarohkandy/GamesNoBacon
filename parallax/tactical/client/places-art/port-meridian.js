// Port Meridian: the dark is "is anyone still coming?" (PLACES.md 10). A gale, two red flares, the dead
// lighthouse, and in each flash of lightning a wall of black water taller than it. Far out, after you throw,
// a small warm light blinks back.
// Imports nothing from the game: everything comes through kit (ART-KIT.md).
const PALE = 0xffd6a8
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

// The sea all round, standing up: a flat swell near the hull that climbs into one curling wall.
const WAVE_VERTEX = `
attribute vec3 aWave; uniform float uTime;
varying vec3 vW; varying vec3 vA;
void main(){
  vec3 p = position;
  float t = aWave.x, v = aWave.y;
  // It rolls slowly and never arrives.
  float crest = .97 + .13*sin(t*6. + 1. + uTime*.3) + .07*sin(t*15. - uTime*.5) + .025*sin(t*37. + uTime*.8);
  if (p.y > 0.) p.y *= crest;
  p.y += sin(t*27. + uTime*1.3)*1.1*aWave.z;
  vW = (modelMatrix*vec4(p, 1.)).xyz; vA = aWave;
  gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.);
}`
const WAVE_FRAGMENT = NOISE + `
uniform float uTime, uFlash, uDawn;
varying vec3 vW; varying vec3 vA;
float fbm(vec2 p){ return pNoise(p)*.55 + pNoise(p*2.31 + 4.)*.28 + pNoise(p*5.3 + 11.)*.17; }
void main(){
  float u = vA.x*100., v = vA.y, lip = smoothstep(.7, 1., v);
  vec2 warp = vec2(fbm(vec2(u*.07, v*3. - uTime*.2)), fbm(vec2(u*.07 + 7., v*3. - uTime*.25))) - .5;
  // A heaving body; chop and wind-torn streaks small enough to show how far off and how huge it is.
  float heave = fbm(vec2(u*.055, v*4.5 - uTime*.3) + warp*1.3);
  float body = smoothstep(.3, .75, heave);
  float swell = .5 + .5*sin(v*38. + u*.07 + warp.x*6. + warp.y*4. - uTime*1.1);
  float chop = pNoise(vec2(u*1.3 + warp.x*4., v*120. - uTime*3.))*.6 + pNoise(vec2(u*3.4, v*290. - uTime*6.))*.4;
  float thread = smoothstep(.58, .82, fbm(vec2(u*1.1 + v*14. + warp.x*3., v*5. - uTime*1.1)));
  float web = 1. - smoothstep(.0, .07, abs(fbm(vec2(u*.6, v*34. - uTime*1.2) + warp*.9) - .5));
  float fleck = smoothstep(.72, .92, pNoise(vec2(u*3.9 + warp.x*6., v*210. - uTime*7.))*.7 + chop*.35);
  float ripple = chop;
  // Foam that rolls over the lip and hangs in fingers.
  float finger = smoothstep(.45, .72, pNoise(vec2(u*.75 + warp.x*3., v*5. + uTime*.2))*.5 + pNoise(vec2(u*2.4, v*24. + uTime*2.4))*.3 + chop*.25);
  float curtain = finger*smoothstep(.86, .97, v + (heave - .5)*.12);
  float hollow = smoothstep(.62, .8, v)*(1. - smoothstep(.86, .93, v));
  // The ragged edge where it breaks.
  float torn = fbm(vec2(u*.45, uTime*1.4)) + fbm(vec2(u*1.7, uTime*3.));
  if (v > .956 && torn + pNoise(vec2(u*7., v*400.))*.4 < .66 + (v - .956)*19.) discard;
  float line = smoothstep(.04, .012, abs(v - .962 - (fbm(vec2(u*.3, uTime*.5)) - .5)*.05));
  float spume = smoothstep(.3, .75, fbm(vec2(u*1.1, v*60. + uTime*2.)));
  vec3 dark = vec3(.0084,.016,.019) + vec3(.01,.027,.03)*body + vec3(.018,.037,.042)*(thread*web + curtain) + vec3(.0,.017,.019)*lip;
  // Depth without the lightning: black at its foot and under the overhang, the lip catching the moon.
  dark *= mix(.3, 1.2, smoothstep(.25, .85, v))*(1. - hollow*.55);
  dark += vec3(.014,.052,.058)*smoothstep(.86, .955, v)*(.25 + chop + web*.8);
  vec3 lit = vec3(.003,.016,.023) + vec3(.008,.055,.058)*body*(.25 + 1.3*chop)*(.6 + .6*swell)
           + vec3(.02,.21,.17)*smoothstep(.82, .95, v)*(.3 + heave)
           + vec3(.14,.25,.27)*(web*.45 + thread*.45)*(.25 + .75*v)*(.3 + ripple)
           + vec3(.3,.42,.43)*fleck*(.2 + v)
           + vec3(.62,.84,.82)*curtain*(.45 + spume*.8);
  lit *= 1. - hollow*.5;
  vec3 c = mix(dark, lit, clamp(uFlash, 0., 1.));
  // Always just visible: the broken white along its top.
  c += mix(vec3(.04,.066,.078), vec3(.8,1.05,1.02), uFlash)*line*(.4 + spume);
  c += vec3(.05,.02,.014)*uDawn*smoothstep(.3,.75,heave);
  // Spray hanging in front of its foot.
  c = mix(c, mix(vec3(.008,.014,.02), vec3(.09,.13,.16), uFlash), smoothstep(.45, .0, v)*.75);
  c += (pHash(gl_FragCoord.xy) - .5)*.0025;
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
    // Its foot stands in spray that the flares turn red.
    card({ at: [x - 4, 8.5, z + 2], size: [15, 11], colour: [.75, .055, .025], face: true, additive: true, alpha: .2 })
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
      card({ at: [x + .07, .48, z - .03], size: [1.3, 1.3], colour: [2.4, .16, .07], face: true, additive: true, alpha: .65 }),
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
    const around = 240, position = [], wave = [], index = []
    for (let i = 0; i <= around; i++) {
      const a = i/around*Math.PI*2
      for (const [j, [r, h, loose]] of profile.entries()) {
        const wide = r + (j > 4 ? Math.sin(a*9 + j*.3)*2.2 : 0)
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
    card({ at: [92, 23, -30], size: [2.2, 2.2], colour: [6, 3.8, 1.5], face: true, additive: true }),
    card({ at: [92, 23, -30], size: [9, .38], colour: [4, 2.4, .9], face: true, additive: true }),
    card({ at: [92, 23, -30], size: [.38, 9], colour: [4, 2.4, .9], face: true, additive: true }),
    card({ at: [92, 23, -30], size: [9, 9], colour: [1, .55, .2], face: true, additive: true, alpha: .3 }),
  ]
  for (const c of answer) c.visible = false
  // None of these is worth drawing a second time for the wet deck's mirror.
  for (const o of [...bolts, ...answer, ...group.children.filter(o => /port (smoke|rain|flags|lantern)/.test(o.name) || (o.name === 'card' && o.position.y > 5))]) o.userData.skipDeckReflection = true

  let here = 0, next = 1, asked = -1, thrown = false, struck = 0, which = 0, thunder = -1, stopWas = -1
  const sky = () => {
    let top = root
    while (top.parent) top = top.parent
    return top.userData.placeSky
  }
  return {
    show(place, lit) {
      if (materials.lens) materials.lens.color.setRGB(.05, .07, .08)
      if (place !== 'port-meridian') { here = 0; next = 1; asked = -1; flash.value = 0 }
      dawn.value = lit && place === 'port-meridian' ? 1 : 0
    },
    frame(dt, time, state) {
      here += dt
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
      for (const [i, [core, halo, pool]] of flames.entries()) {
        const f = .82 + .12*Math.sin(time*31 + i*2) + .1*Math.sin(time*53 + i*5) + .06*Math.sin(time*11 + i)
        core.scale.set(.8 + f*.3, f*f*1.2, 1)
        halo.scale.setScalar(f)
        pool.material.opacity = .34*f
        if (i === 0 && state.spot) state.spot.intensity = mood.spot.intensity*f
        if (i === 1) mood.key.power = 34*f
      }
    },
  }
}
