// Turbine: the dark is what is moving (PLACES.md 8). A rotor 26 m across fills the sky north with her
// furnace behind the blades; every throw kicks her round one blade and at the end she runs by herself.
// Imports nothing from the game: everything comes through kit (ART-KIT.md).
import { since, glints } from './finale.js'

const FROST = 0xc4d6ff
const CENTRE = [-30.2, 21.4, -34]
// The place lamp stands behind her, so the only things between it and the deck are her blades.
const LAMP = [-29.8, 23.5, -69]
const BLADES = 14, BEAT = Math.PI*2/BLADES

export const mood = {
  word: 'stilled', map: 'cape',
  lamps: [[-30.4, 3.2, -1.6, 2.4, 11, FROST]],
  key: { at: [-33.4, 3.1, -3], colour: 0x7fd8c0, power: 70, woken: 0xffc48c },
  dim: .6, litDim: .7,
  sky: { zenith: 0x030607, horizon: 0x0d1614, glow: 0x6e2408, glowDir: [0, .2, -1], stars: 0, cloud: .5, scroll: 1.2, land: .4 },
  litSky: { zenith: 0x070606, horizon: 0x24120a, glow: 0xb8501a, glowDir: [0, .25, -1], stars: 0, cloud: .55, scroll: 2, land: .4 },
  ring: { at: [240, 40, -390], radius: 220, tilt: [0, -.5, .1], edge: 0xff8040, gap: .2 },
  moon: { colour: 0x9fc8bc, intensity: .5, dir: [.75, .55, -.35] },
  fog: 0x0f1512, litFog: 0x1c120c, density: .011,
  spot: { at: LAMP, to: [-30.5, 0, -4], colour: 0xff6a20, intensity: 4500, angle: .46, penumbra: .3, distance: 220, decay: 1.5 },
  hands: { rim: 0xff6a20, rimDir: [.1, .25, -1], fill: 0x2f6a5c, fillLevel: .35 },
  hemi: 0.07, litHemi: 0.08, litMoon: .45,
  steam: [[-28.9, .05, -.2, 3.4, .9, 1.5, .055, .9], [-27.2, .05, 2.2, 2, 1, 1.1, .12, .4],
    [-33.6, .05, 5.2, 2.6, .7, 1.2, .09, .8], [-35.2, 1.4, -1, 2, .4, .8, .14, .1], [-22.4, 8.4, -20, 2.4, 2.2, 3, .1, 0]],
}

const NOISE = `
float tHash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
float tNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
  return mix(mix(tHash(i), tHash(i + vec2(1,0)), f.x), mix(tHash(i + vec2(0,1)), tHash(i + vec2(1,1)), f.x), f.y); }
`

// Her own metal: lit by the furnace behind, the moon off to the right and whatever the player throws.
// aSurf = metres along the piece, 0..1 across it. aPart: 0 blade, 1 hub, 2 casing, 3 yellow paint.
const ENGINE_VERTEX = `
attribute vec2 aSurf; attribute float aPart;
varying vec3 vW, vN, vO; varying vec2 vS; varying float vPart;
void main(){
  vec4 w = modelMatrix*vec4(position, 1.);
  vW = w.xyz; vN = mat3(modelMatrix)*normal; vO = position; vS = aSurf; vPart = aPart;
  gl_Position = projectionMatrix*viewMatrix*w;
}`
const ENGINE_FRAGMENT = NOISE + `
uniform float uLevel; uniform vec3 uCentre; uniform vec4 uBurst;
varying vec3 vW, vN, vO; varying vec2 vS; varying float vPart;
void main(){
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 V = normalize(cameraPosition - vW);
  vec2 q = vO.xy + vO.z*vec2(.7, .4);
  float fine = tNoise(q*5.3), age = tNoise(q*.45 + 7.);
  // Old verdigris paint over dark steel, rust blooming and running.
  vec3 base = mix(vec3(.014,.015,.016), vec3(.018,.040,.034), smoothstep(.38,.62, age + fine*.25 - .12));
  float rust = smoothstep(.6,.78, tNoise(q*1.25 + 31.)*.7 + tNoise(q*3.7)*.35);
  base = mix(base, vec3(.060,.024,.009)*(.55 + fine), rust);
  float gloss = 1. - rust*.8;
  if (vPart < .5) {
    float along = abs(fract(vS.x/1.55) - .5);
    float seam = smoothstep(.465, .488, along);
    float row = smoothstep(.4, .43, along) * (1. - seam);
    float rivet = row*step(.55, 1. - length(vec2(fract(vS.y*13.) - .5, (along - .44)*14.))) + step(abs(vS.y - .09), .016)*step(length(vec2(fract(vS.x*4.5) - .5, (vS.y - .09)*30.)), .3);
    base *= 1. - seam*.75;
    base += rivet*.05;
    // The leading edge is scoured to bare metal.
    float lead = smoothstep(.09, .0, vS.y)*(.5 + tNoise(vec2(vS.x*7., 3.)));
    base = mix(base, vec3(.16,.16,.155), lead*.7);
    // Weeping lines down the face, and grime thick at the root.
    base *= .72 + .5*tNoise(vec2(vS.y*19., vS.x*.7));
    base *= mix(.55, 1., smoothstep(2., 6., vS.x));
  } else if (vPart > 2.5) {
    base = mix(vec3(.10,.07,.02)*(.5 + fine), base, step(.45, tNoise(q*2.6)));
  } else {
    float panel = abs(fract(atan(vO.y, vO.x)*(vPart > 1.5 ? 36./6.2831 : 8./6.2831)) - .5);
    base *= (1. - smoothstep(.46, .49, panel)*.7)*(.75 + .5*tHash(vec2(floor(atan(vO.y, vO.x)*36./6.2831), vPart)));
    base *= .65 + .5*tNoise(vec2(q.x*9., q.y*.35));
  }
  float moon = max(dot(n, normalize(vec3(.75,.55,.35))), 0.);
  vec3 toFire = normalize(vec3((uCentre.xy - vW.xy)*.55, -5.));
  float wrap = max(dot(n, toFire)*.75 + .25, 0.);
  float fres = pow(1. - clamp(abs(dot(n, V)), 0., 1.), 4.);
  vec3 fire = vec3(1., .26, .045)*uLevel;
  vec3 light = vec3(.42,.72,.66)*moon*.75 + vec3(.11,.15,.17)*(n.y*.45 + .55) + fire*wrap*wrap*5.;
  // Bounce off the hot wall under the casing and off the wet deck.
  light += fire*max(-n.y, 0.)*.6 + fire*.22*n.z;
  float k = clamp(dot(uBurst.rgb, vec3(.6)), 0., 1.);
  vec3 toYou = normalize(cameraPosition - vW);
  light += uBurst.rgb/max(1., max(uBurst.r, max(uBurst.g, uBurst.b)))*k*(max(dot(n, toYou), 0.)*7. + .7);
  vec3 c = base*light;
  c += fire*fres*.08*gloss;
  c += vec3(.5,.75,.7)*pow(max(dot(reflect(-V, n), normalize(vec3(.75,.55,.35))), 0.), 24.)*.16*gloss;
  if (vPart < .5) c += fire*smoothstep(.95, 1., vS.y)*.4;
  // The hot, wet air between you and her.
  c = mix(c, vec3(.028,.013,.008)*(.6 + uLevel*1.6), .14);
  c += (tHash(gl_FragCoord.xy) - .5)*.002;
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

// The furnace: firebrick, burner mouths and churning flame behind the whole disc of her.
const FIRE_FRAGMENT = NOISE + `
uniform float uLevel, uTime; uniform vec4 uBurst;
varying vec2 vP;
float fbm(vec2 p){ return tNoise(p)*.55 + tNoise(p*2.13 + 9.)*.28 + tNoise(p*4.41 + 3.)*.17; }
void main(){
  vec2 p = vP;
  float r = length(p), t = uTime;
  vec2 warp = vec2(fbm(p*.22 + vec2(0., -t*.35)), fbm(p*.22 + vec2(5., -t*.42))) - .5;
  float flame = fbm(vec2(p.x*.42, p.y*.19 - t*1.1) + warp*3.);
  float lick = fbm(vec2(p.x*1.1, p.y*.45 - t*2.6) + warp*4.);
  float hearth = exp(-length((p - vec2(0., -6.))*vec2(.72, 1.))/7.5);
  float heat = hearth*1.35 + (flame - .42)*1.5*(.35 + hearth) + max(lick - .6, 0.)*1.6*exp(-max(p.y + 9., 0.)*.11) + .13;
  // Grate bars and girders between you and the fire give it its size.
  float girder = smoothstep(.36, .3, abs(fract((p.y + .7)/3.4) - .5)*3.4 - 1.02);
  float upright = smoothstep(.09, .16, abs(fract(p.x/1.35) - .5)*1.35);
  float wheel = smoothstep(.24, .16, abs(r - 6.6)) + smoothstep(.2, .12, abs(r - 10.4));
  float bars = max(max(1. - upright, 1. - girder), wheel);
  float brick = tNoise(floor(vec2(p.x/.9 + floor(p.y/.4)*.5, p.y/.4))*1.7);
  float open = smoothstep(.25, .75, heat);
  float h = clamp(heat, 0., 1.5);
  vec3 c = mix(vec3(.018,.004,.002), vec3(.16,.014,.002), smoothstep(.02,.34,h));
  c = mix(c, vec3(1., .10, .006), smoothstep(.3,.72,h));
  c = mix(c, vec3(2.1, .48, .03), smoothstep(.68,1.05,h));
  c = mix(c, vec3(3.0, 1.5, .42), smoothstep(1.05,1.45,h));
  c *= mix(.6 + .8*brick, 1., open);
  c *= 1. - bars*.9;
  c += vec3(.35,.06,.004)*bars*hearth*.5;
  c *= 1. - .75*smoothstep(10.5, 13.6, r);
  c *= .55 + uLevel*1.25;
  c += uBurst.rgb*.004;
  c += (tHash(gl_FragCoord.xy) - .5)*.003;
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

// Her light on the deck: each point of the plate looks back at the furnace's lamp through her blades, so the
// long bars it draws turn exactly as she does. Multiplies what is there, so it is light and not paint.
const BARS_FRAGMENT = NOISE + `
uniform float uLevel, uRot; uniform vec3 uCentre, uLamp;
varying vec3 vW;
void main(){
  float t = (vW.z - uCentre.z)/(vW.z - uLamp.z);
  vec2 rel = mix(vW.xy, uLamp.xy, t) - uCentre.xy;
  float r = length(rel), a = atan(rel.y, rel.x) - uRot - r*.028;
  float gap = abs(fract(a/(6.28318/14.)) - .5);
  float light = smoothstep(.34, .2, gap)*smoothstep(2.3, 3.4, r)*smoothstep(13.4, 11.6, r);
  float edge = smoothstep(-36., -33.5, vW.x)*smoothstep(-22., -26., vW.x)*smoothstep(19., 13., vW.z)*smoothstep(-18., -12., vW.z);
  float wet = .7 + .6*tNoise(vW.xz*1.7);
  vec3 fire = vec3(1., .24, .035)*uLevel*light*edge*wet;
  gl_FragColor = vec4(fire*2.1 + .004*fire, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

export function build({ T, add, rod, box, group, card, uniforms, materials }) {
  // ---- the pieces of her, as one geometry each ----
  const bag = () => ({ position: [], normal: [], surf: [], part: [] })
  function put(into, geometry, part, surf) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    if (!g.attributes.normal) g.computeVertexNormals()
    const p = g.attributes.position, n = g.attributes.normal, s = g.attributes.aSurf
    for (let i = 0; i < p.count; i++) {
      into.position.push(p.getX(i), p.getY(i), p.getZ(i))
      into.normal.push(n.getX(i), n.getY(i), n.getZ(i))
      if (s) into.surf.push(s.getX(i), s.getY(i))
      else into.surf.push(surf?.[0] ?? 0, surf?.[1] ?? .5)
      into.part.push(part)
    }
    g.dispose()
  }
  function made(from) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(from.position, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(from.normal, 3))
    g.setAttribute('aSurf', new T.Float32BufferAttribute(from.surf, 2))
    g.setAttribute('aPart', new T.Float32BufferAttribute(from.part, 1))
    return g
  }
  const beamBar = (into, a, b, w, d, part = 2) => {
    const from = new T.Vector3(...a), way = new T.Vector3(...b).sub(from)
    put(into, new T.BoxGeometry(w, way.length(), d).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), way.clone().normalize()))
      .translate(a[0] + way.x/2, a[1] + way.y/2, a[2] + way.z/2), part)
  }

  // A blade: an aerofoil twisted from 62 degrees at the root to 26 at the tip.
  function blade() {
    const spans = 18, round = 14, position = [], surf = [], index = []
    for (let i = 0; i <= spans; i++) {
      const s = i/spans, r = 2.3 + s*10.2
      const chord = (1.7 + 2.3*Math.sin(Math.min(1, s*1.25)*Math.PI*.52))*(1 - .12*s*s), twist = (62 - 36*s)*Math.PI/180, thick = .34 - .24*s
      const c = [Math.cos(twist), -Math.sin(twist)], nn = [Math.sin(twist), Math.cos(twist)]
      const sweep = .2 - 1.15*s*s
      for (let j = 0; j <= round; j++) {
        const a = j/round*Math.PI*2, u = (1 - Math.cos(a))/2, front = j <= round/2 ? 1 : -1
        const t = thick*2.6*Math.sqrt(u)*(1 - u)*front + .3*chord*.5*u*(1 - u)
        const w = (u - .45)*chord
        position.push(r, sweep + c[0]*w + nn[0]*t, c[1]*w + nn[1]*t)
        surf.push(r, u)
      }
    }
    for (let i = 0; i < spans; i++) for (let j = 0; j < round; j++) {
      const a = i*(round + 1) + j, b = a + round + 1
      index.push(a, b, a + 1, b, b + 1, a + 1)
    }
    // The tip is closed.
    for (let j = 1; j < round; j++) { const a = spans*(round + 1); index.push(a, a + j + 1, a + j) }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
    g.setAttribute('aSurf', new T.Float32BufferAttribute(surf, 2))
    g.setIndex(index)
    g.computeVertexNormals()
    return g
  }

  const turning = bag(), one = blade()
  for (let i = 0; i < BLADES; i++) {
    put(turning, one.clone().rotateZ(i*BEAT), 0)
    // The root: a clamped stub with its bolts.
    put(turning, new T.CylinderGeometry(.42, .52, .8, 10).rotateZ(-Math.PI/2).translate(2.55, 0, 0).rotateZ(i*BEAT), 1)
  }
  // The hub: a drum with a domed nose and two bolt circles.
  const profile = [[0, 2.1], [.45, 2.05], [.95, 1.8], [1.35, 1.35], [1.55, .85], [2.25, .75], [2.35, .5], [2.35, -.7], [2.1, -.85], [0, -.9]]
  put(turning, new T.LatheGeometry(profile.map(([r, z]) => new T.Vector2(r, z)), 40).rotateX(Math.PI/2), 1)
  for (const [n, r, z, size] of [[28, 2.05, .78, .09], [14, 1.05, 1.66, .08]])
    for (let i = 0; i < n; i++) put(turning, new T.CylinderGeometry(size, size, .16, 6).rotateX(Math.PI/2).translate(Math.cos(i/n*Math.PI*2)*r, Math.sin(i/n*Math.PI*2)*r, z), 1)
  one.dispose()

  // ---- what holds her: casing, struts, rail, ladder, the two legs down the hull side ----
  const fixed = bag()
  const casing = [[13.0, -1.7], [13.2, -2.0], [14.2, -2.0], [14.3, -1.6], [15.0, -1.45], [15.0, .15], [14.45, .3], [14.4, 1.0], [14.75, 1.1], [14.75, 1.55], [13.5, 1.75], [13.05, 1.45], [13.0, .9], [12.95, -.9], [13.0, -1.7]]
  put(fixed, new T.LatheGeometry(casing.map(([r, z]) => new T.Vector2(r, z)), 144).rotateX(Math.PI/2), 2)
  for (let i = 0; i < 90; i++) {
    const a = i/90*Math.PI*2
    put(fixed, new T.CylinderGeometry(.11, .11, .24, 6).rotateX(Math.PI/2).translate(Math.cos(a)*14.05, Math.sin(a)*14.05, 1.76), 2)
  }
  for (let i = 0; i < 18; i++) {
    const a = i/18*Math.PI*2
    put(fixed, new T.BoxGeometry(1.75, .42, 1.3).translate(15.1, 0, -.1).rotateZ(a), i % 6 === 4 ? 3 : 2)
  }
  // Struts behind her to the bearing: black against the fire.
  for (const a of [.62, 2.52, 4.1, 5.33]) beamBar(fixed, [Math.cos(a)*1.4, Math.sin(a)*1.4, -1.45], [Math.cos(a)*13.2, Math.sin(a)*13.2, -1.45], .55, .4)
  put(fixed, new T.CylinderGeometry(1.7, 1.7, 1.1, 24).rotateX(Math.PI/2).translate(0, 0, -1.45), 2)
  // A walkway over her crown with its rail: a man would stand as high as one bar of it.
  const onRing = (a, r, z) => [Math.cos(a)*r, Math.sin(a)*r, z]
  for (let i = 0; i < 40; i++) {
    const a = .42 + i/40*2.3, b = .42 + (i + 1)/40*2.3
    beamBar(fixed, onRing(a, 15.75, .2), onRing(b, 15.75, .2), .12, 1.1, 2)
    rod3(fixed, onRing(a, 15.75, .72), onRing(a, 16.85, .72), .045, 3)
    for (const r of [16.3, 16.85]) rod3(fixed, onRing(a, r, .72), onRing(b, r, .72), .04, 3)
    if (i % 4 === 0) rod3(fixed, onRing(a, 15, .2), onRing(a, 15.75, .72), .08, 2)
  }
  // A ladder up her right side.
  for (let i = 0; i < 46; i++) {
    const a = -1.05 + i*.032
    rod3(fixed, onRing(a, 15.3, 1), onRing(a, 16.0, 1), .035, 3)
    if (i < 45) for (const r of [15.3, 16.0]) rod3(fixed, onRing(a, r, 1), onRing(a + .032, r, 1), .06, 2)
  }
  // Pipes and cables round the casing.
  for (const [r, z, from, to, size] of [[15.45, -.7, 2.6, 6.1, .2], [15.85, -1.1, 2.9, 5.6, .13], [15.35, -1.3, .2, 1.9, .16]])
    for (let i = 0; i < 40; i++) rod3(fixed, onRing(from + (to - from)*i/40, r, z), onRing(from + (to - from)*(i + 1)/40, r, z), size, 2)
  // Legs: two braced box girders going down past the deck edge.
  for (const side of [-1, 1]) {
    const top = [[side*10.6, -10.6, 0], [side*7, -13.2, 0]], foot = [[side*13.4, -23, .2], [side*8, -23, .2]]
    for (let i = 0; i < 2; i++) beamBar(fixed, top[i], foot[i], .8, .9)
    const at = (i, k) => top[i].map((v, j) => v + (foot[i][j] - v)*k)
    for (let k = 0; k < 5; k++) {
      beamBar(fixed, at(0, k/5), at(1, (k + 1)/5), .22, .22)
      beamBar(fixed, at(1, k/5), at(0, (k + 1)/5), .22, .22)
      beamBar(fixed, at(0, (k + 1)/5), at(1, (k + 1)/5), .3, .3)
    }
  }
  beamBar(fixed, [-9, -13.6, -1.4], [9, -13.6, -1.4], 1.3, 1)
  function rod3(into, a, b, r, part) {
    const from = new T.Vector3(...a), way = new T.Vector3(...b).sub(from)
    put(into, new T.CylinderGeometry(r, r, way.length(), 5, 1, true).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), way.clone().normalize()))
      .translate(a[0] + way.x/2, a[1] + way.y/2, a[2] + way.z/2), part)
  }

  const level = { value: .35 }, rot = { value: 0 }
  const centre = { value: new T.Vector3(...CENTRE) }
  const engine = new T.ShaderMaterial({ uniforms: { uLevel: level, uCentre: centre, uBurst: uniforms.burst }, vertexShader: ENGINE_VERTEX, fragmentShader: ENGINE_FRAGMENT, side: T.DoubleSide })
  const rotor = new T.Mesh(made(turning), engine)
  rotor.name = 'turbine rotor'
  rotor.position.set(...CENTRE)
  rotor.castShadow = true
  const stator = new T.Mesh(made(fixed), engine)
  stator.name = 'turbine casing'
  stator.position.set(...CENTRE)

  const fire = new T.Mesh(new T.CircleGeometry(13.9, 96), new T.ShaderMaterial({
    uniforms: { uLevel: level, uTime: uniforms.time, uBurst: uniforms.burst },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
    fragmentShader: FIRE_FRAGMENT,
  }))
  fire.name = 'turbine furnace'
  fire.position.set(CENTRE[0], CENTRE[1], CENTRE[2] - 2.05)

  const bars = new T.Mesh(new T.PlaneGeometry(14, 37).rotateX(-Math.PI/2), new T.ShaderMaterial({
    uniforms: { uLevel: level, uRot: rot, uCentre: centre, uLamp: { value: new T.Vector3(...LAMP) } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: BARS_FRAGMENT, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.DstColorFactor, blendDst: T.OneFactor,
  }))
  bars.name = 'turbine shadows'
  bars.position.set(-29, .012, .5)
  bars.renderOrder = 2
  // The wet deck mirrors her fire and blades; the rest is not worth drawing twice.
  for (const m of [stator, bars]) m.userData.skipDeckReflection = true
  group.add(fire, stator, rotor, bars)
  // Her ending: the running lights round the shroud come on one after another, once round and then again inside,
  // while she climbs to speed and the furnace flares (finale.js).
  const bulbs = []
  for (const [r, n, from, scale] of [[14.2, 56, 1.4, 1], [11.9, 28, 2.9, .8]]) for (let i = 0; i < n; i++) {
    const a = i/n*Math.PI*2
    bulbs.push({ at: [CENTRE[0] + Math.sin(a)*r, CENTRE[1] + Math.cos(a)*r, CENTRE[2] + 1.9], delay: from + i*(2.2/n), colour: [6, 3.4, 1.3], scale })
  }
  const running_lights = glints(T, 'turbine', bulbs, { shape: new T.SphereGeometry(.24, 10, 8) })
  group.add(running_lights.group)
  // First the deck's own lamps come on in a run toward her, along the left wall and then the roof edge.
  const deck_run = []
  for (let i = 0; i < 9; i++) deck_run.push({ at: [-30.85, 3.05, -9.4 - i*1.02], delay: .15 + i*.09, colour: [5, 2.6, .8], yaw: Math.PI/2 })
  for (let i = 0; i < 12; i++) deck_run.push({ at: [-27.2 + i*.72, 5.25, -17.95], delay: 1 + i*.08, colour: [5, 3.3, 1.5] })
  const bulkheads = glints(T, 'deck run', deck_run, { shape: new T.BoxGeometry(.36, .15, .08) })
  group.add(bulkheads.group)

  // Battery lamps on her casing, amber: every light has a reason.
  const lampDots = [[1.2, 17.0], [2.65, 15.9]]
  for (const [a, r] of lampDots) {
    const at = [CENTRE[0] + Math.cos(a)*r, CENTRE[1] + Math.sin(a)*r, CENTRE[2] + .9]
    card({ at, size: [.55, .55], colour: [5, 2.2, .5], face: true })
  }

  // ---- on the deck ----
  // Texture at true size: one metre of the scan is one metre of pipe.
  const scaled = (g, u, v) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i)*u, uv.getY(i)*v); return g }
  const tube = (key, a, b, r, tint, sides = 14) => {
    const from = new T.Vector3(...a), way = new T.Vector3(...b).sub(from), length = way.length()
    add(key, scaled(new T.CylinderGeometry(r, r, length, sides, 1), Math.max(1, Math.round(r*6.28/1.6)), length/1.6)
      .applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), way.clone().normalize()))
      .translate(a[0] + way.x/2, a[1] + way.y/2, a[2] + way.z/2), tint)
  }
  // The steam mains along the ship's side.
  for (const [x, y, r, tint] of [[-35.55, .52, .34, 0x6fae98], [-35.68, 1.24, .22, 0x8a8a82], [-35.78, 1.74, .13, 0xa0603a]]) {
    tube('iron', [x, y, 17.5], [x, y, -13.8], r, tint)
    for (let z = 16.4; z > -13; z -= 2.45) {
      tube('iron', [x, y, z], [x, y, z - .13], r*1.3, 0x55564f)
      for (let k = 0; k < 8; k++) {
        const a = k*Math.PI/4
        box('steel', x + Math.cos(a)*r*1.16, y + Math.sin(a)*r*1.16, z - .065, .045, .045, .2, 0x8a7c60)
      }
    }
    // Where they dive into the deck.
    add('iron', new T.TorusGeometry(r*1.8, r, 10, 10, Math.PI/2).rotateY(Math.PI/2).translate(x, y - r*1.8, -13.8), tint)
  }
  for (let z = 15.2; z > -13; z -= 4.9) {
    box('iron', -35.72, .09, z, .7, .18, .26, 0x55564f)
    box('iron', -35.98, 1.0, z, .12, 2, .14, 0x55564f)
    for (const y of [.9, 1.5]) box('iron', -35.75, y, z, .5, .07, .1, 0x55564f)
  }
  // Valve wheels, the near one red and worn to bare metal on its rim.
  function wheel(x, y, z, r, tint) {
    add('paint', new T.TorusGeometry(r, r*.1, 8, 36).rotateY(Math.PI/2).translate(x, y, z), tint)
    add('steel', new T.TorusGeometry(r, r*.035, 6, 36).rotateY(Math.PI/2).translate(x + r*.085, y, z), 0x9a948a)
    for (let i = 0; i < 5; i++) {
      const a = i*Math.PI*.4 + .3
      rod('paint', [x - .03, y, z], [x, y + Math.cos(a)*r, z + Math.sin(a)*r], r*.055, tint, 8)
    }
    add('steel', new T.CylinderGeometry(r*.19, r*.19, .11, 12).rotateZ(Math.PI/2).translate(x, y, z), 0x8a8478)
    rod('steel', [x, y, z], [-35.65, y, z], r*.09, 0x6a665e, 8)
  }
  wheel(-35.06, 1.24, 6.6, .36, 0x8a2a1a)
  wheel(-35.2, 1.24, -2.2, .27, 0x8a2a1a)
  wheel(-35.15, .52, -9.4, .3, 0x7a6a2a)
  // A pressure gauge by the near wheel.
  rod('steel', [-35.6, 1.4, 5.75], [-35.6, 1.92, 5.75], .022, 0x8a7a50, 8)
  add('steel', new T.CylinderGeometry(.13, .13, .08, 20).rotateZ(Math.PI/2).translate(-35.56, 2.03, 5.75), 0x8a7a50)
  add('paint', new T.CircleGeometry(.105, 20).rotateY(Math.PI/2).translate(-35.515, 2.03, 5.75), 0xb8b09a)
  rod('paint', [-35.508, 2.03, 5.75], [-35.508, 2.09, 5.69], .007, 0x14120e, 4)

  // Grates in the deck with the fire's heat coming up through them.
  for (const [x, z] of [[-33.6, 5.2], [-31.6, -3.5], [-28.9, -.2]]) {
    for (let i = 0; i < 12; i++) box('steel', x - .66 + i*.12, .022, z, .045, .044, 1.5, 0x3a3630)
    for (const dz of [-.76, 0, .76]) box('steel', x, .024, z + dz, 1.48, .048, .07, 0x4a463e)
    for (const dx of [-.73, .73]) box('steel', x + dx, .024, z, .07, .048, 1.56, 0x4a463e)
    card({ at: [x, .012, z], size: [2.6, 2.9], colour: [1.8, .42, .06], pitch: -Math.PI/2, additive: true, alpha: .5 })
  }
  // Oil drums against the ship's side.
  for (const [x, z, tint] of [[-35.45, -15.0, 0x8a3a22], [-34.7, -15.15, 0x4a6a58], [-35.4, 19.0, 0x6a6a60], [-35.45, 12.6, 0x8a3a22]]) {
    add('iron', scaled(new T.CylinderGeometry(.3, .3, .9, 20), 2, .6).translate(x, .45, z), tint)
    for (const y of [.02, .31, .6, .89]) add('iron', new T.TorusGeometry(.303, .018, 5, 24).rotateX(Math.PI/2).translate(x, y, z), 0x55564f)
  }

  // The next walk lamps hang from something: a mast at the ship's side, and a stanchion on the deckhouse roof.
  rod('steel', [-35.7, 0, -3], [-35.7, 4.8, -3], .09, 0x77756e, 10)
  rod('steel', [-35.7, 4.78, -3], [-33.3, 4.78, -3], .05, 0x77756e, 8)
  rod('steel', [-35.7, 3.9, -3], [-34.8, 4.78, -3], .035, 0x77756e, 6)
  rod('steel', [-30.3, 4.4, 10.15], [-30.3, 5.35, 10.15], .12, 0x55524a, 10)
  rod('steel', [-30.3, 5.25, 10.15], [-30.6, 5.12, 7.3], .09, 0x55524a, 8)
  rod('steel', [-30.3, 4.45, 10.1], [-30.47, 5.16, 8.5], .06, 0x55524a, 6)
  box('steel', -30.3, 4.52, 10.15, .5, .12, .5, 0x3a3832)

  // ---- the watch that stayed with her: their board and tools ----
  // In meshes of its own, so the ship's shared batches (and their baked light) stay as they are.
  {
    let seed = 313
    const r = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0)/4294967296
    const bins = { wool: [], steel: [], paint: [], metal: [] }, color = new T.Color(), up = new T.Vector3(0, 1, 0)
    // Paint over steel: the ship's iron scan (chips, rust, runs), tinted by what each piece was painted.
    const iron = kind => {
      const map = typeof document === 'undefined' || !document.createElementNS ? new T.Texture() : new T.TextureLoader().load(`/textures/iron_${kind}.jpg`)
      map.wrapS = map.wrapT = T.RepeatWrapping
      map.anisotropy = 8
      if (kind === 'd') map.colorSpace = T.SRGBColorSpace
      return map
    }
    const worn = new T.MeshStandardMaterial({ vertexColors: true, map: iron('d'), normalMap: iron('n'), roughness: .62, metalness: .3, side: T.DoubleSide })
    // one metre of the scan is one metre of metal; each piece keeps its own patch of it
    const trueSize = g => {
      const at = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv
      for (let i = 0; i < at.count; i++) {
        const x = at.getX(i), y = at.getY(i), z = at.getZ(i), side = Math.abs(n.getX(i)) > .7
        uv.setXY(i, (side ? z : x)/1.3, (side || Math.abs(n.getZ(i)) > .7 ? y : z)/1.3)
      }
    }
    // Uneven paint: blotched, black where it faces the deck, and each vertex its own.
    const weather = (g, tint, foot) => {
      const at = g.attributes.position, n = g.attributes.normal, c = new Float32Array(at.count*3), base = new T.Color(tint), shade = new T.Color()
      for (let i = 0; i < at.count; i++) {
        const x = at.getX(i), y = at.getY(i), z = at.getZ(i)
        let k = .86 + .2*Math.sin(x*23 + z*7.1)*Math.sin(y*17 + z*13) + .1*Math.sin(z*3.1 + y*5)
        k *= 1 - .45*Math.max(0, -n.getY(i))
        if (foot) k *= .45 + .55*Math.min(1, Math.max(0, y)/.16)
        shade.copy(base).multiplyScalar(k).toArray(c, i*3)
      }
      g.setAttribute('color', new T.BufferAttribute(c, 3))
      return g
    }
    const set = (key, geometry, tint) => {
      const g = geometry.index ? geometry.toNonIndexed() : geometry
      if (!g.attributes.normal) g.computeVertexNormals()
      bins[key].push([g, color.set(tint).toArray()])
    }
    const bx = (key, x, y, z, w, h, d, tint, turn = 0) => set(key, new T.BoxGeometry(w, h, d).rotateY(turn).translate(x, y, z), tint)
    const line = (key, a, b, radius, tint, sides = 6) => {
      const from = new T.Vector3(...a), way = new T.Vector3(...b).sub(from)
      set(key, new T.CylinderGeometry(radius, radius, way.length(), sides, 1, true).applyQuaternion(new T.Quaternion().setFromUnitVectors(up, way.clone().normalize()))
        .translate(a[0] + way.x/2, a[1] + way.y/2, a[2] + way.z/2), tint)
    }
    const run = (key, points, radius, tint, sides) => { for (let i = 1; i < points.length; i++) line(key, points[i - 1], points[i], radius, tint, sides) }

    // The watch board, propped where whoever came up last would see it.
    bx('wool', -24.9, .62, -7.46, 1.66, 1.1, .07, 0x3a2a1c, .06)
    if (typeof document !== 'undefined' && document.createElement) {
      const c = document.createElement('canvas')
      c.width = 768
      c.height = 496
      const g = c.getContext?.('2d')
      if (g) {
        g.fillStyle = '#16201d'
        g.fillRect(0, 0, 768, 496)
        for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(180,195,185,${r()*.035})`; g.beginPath(); g.arc(r()*768, r()*496, 2 + r()*r()*30, 0, 7); g.fill() }
        g.textBaseline = 'middle'
        const write = (text, x, y, size, ink, align = /** @type {CanvasTextAlign} */ ('center')) => {
          g.font = `bold ${size}px "Chalkboard SE", "Trebuchet MS", sans-serif`
          g.fillStyle = ink
          g.textAlign = align
          g.fillText(text, x, y)
        }
        write('SHE STOPPED', 384, 72, 86, '#e8e2cc')
        write('AT NINE', 384, 170, 86, '#ffc55a')
        write('STAY WITH HER', 384, 272, 58, '#c9c4b0')
        for (const [i, name] of ['Marek', 'Dee', 'Sol'].entries()) {
          write(name, 60, 350 + i*52, 40, '#d9d2bc', 'left')
          g.strokeStyle = '#e8e2cc'
          g.lineWidth = 5
          for (let k = 0; k < [13, 9, 6][i]; k++) {
            const x = 230 + k*26 + Math.floor(k/5)*18, y = 350 + i*52
            g.beginPath()
            if (k % 5 === 4) { g.moveTo(x - 108, y + 14); g.lineTo(x - 8, y - 14) } else { g.moveTo(x, y - 19); g.lineTo(x - 4, y + 19) }
            g.stroke()
          }
        }
        const map = new T.CanvasTexture(c)
        map.colorSpace = T.SRGBColorSpace
        map.anisotropy = 8
        const sign = new T.Mesh(new T.PlaneGeometry(1.56, 1.01), new T.MeshStandardMaterial({ color: 0xffffff, map, roughness: .34, metalness: .25 }))
        sign.name = 'turbine watch board'
        sign.rotation.y = .06
        sign.position.set(-24.897, .62, -7.421)
        group.add(sign)
      }
    }

    // What they ate and worked with, left on the low crate and at its foot.
    const flask = (x, y, z) => { set('paint', new T.CylinderGeometry(.085, .085, .36, 12).translate(x, y + .18, z), 0x8a2a1c); set('steel', new T.CylinderGeometry(.06, .07, .09, 12).translate(x, y + .405, z), 0xb0a890) }
    flask(-25.55, 1.14, -8.05)
    for (const [x, z] of [[-25.25, -7.95], [-25.0, -8.2]]) set('paint', new T.CylinderGeometry(.06, .05, .12, 12).translate(x, 1.2, z), 0xc8c2ae)
    {
      const bag = new T.SphereGeometry(1, 20, 14), p = bag.attributes.position
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
        const full = 1 + .13*Math.sin(x*7 + z*3)*Math.sin(y*5 + x*4) + .06*Math.sin(x*17 - z*13)
        p.setXYZ(i, Math.sign(x)*Math.abs(x)**.7*.33*full, Math.max(-.5, y)*.19*full*(y > 0 ? 1 - .22*Math.cos(x*4.5) : 1), Math.sign(z)*Math.abs(z)**.8*.19*full)
      }
      bag.computeVertexNormals()
      set('wool', bag.rotateY(-.25).translate(-24.25, 1.235, -8.05), 0x5a4a2a)
    }
    set('wool', new T.TorusGeometry(.17, .025, 6, 14, Math.PI).rotateY(-.25).translate(-24.25, 1.44, -8.05), 0x2a2018)
    // An air hose coiled on top and spilling over the corner.
    for (let i = 0; i < 4; i++) set('paint', new T.TorusGeometry(.3 - i*.015, .033, 6, 28).rotateX(Math.PI/2).translate(-23.98 + i*.012, 1.17 + i*.045, -8.75), 0x26221e)
    run('paint', [[-23.9, 1.3, -8.47], [-23.75, 1.2, -7.95], [-23.7, .7, -7.55], [-23.85, .06, -7.3], [-24.3, .04, -6.85], [-25.1, .04, -6.95], [-25.6, .04, -7.3]], .033, 0x26221e)
    // The big spanner, taller than a child.
    line('steel', [-25.95, .14, -7.33], [-26.05, 1.52, -7.55], .055, 0x8a867c, 8)
    set('steel', new T.TorusGeometry(.17, .07, 8, 18, Math.PI*1.55).rotateZ(Math.PI*.72).translate(-26.065, 1.7, -7.58), 0x8a867c)
    set('steel', new T.TorusGeometry(.1, .048, 6, 14).translate(-25.945, .12, -7.33), 0x8a867c)
    // A helmet left on the deck.
    set('paint', new T.SphereGeometry(.17, 12, 7, 0, Math.PI*2, 0, Math.PI/2).translate(-25.8, .03, -6.9), 0x7a5c14)
    set('paint', new T.CylinderGeometry(.21, .21, .025, 14).translate(-25.8, .035, -6.9), 0x7a5c14)

    // Feed mains up the white face on the left, with the wheel someone has been trying.
    const main = (a, b, radius, tint) => {
      const from = new T.Vector3(...a), way = new T.Vector3(...b).sub(from), length = way.length()
      const g = new T.CylinderGeometry(radius, radius, length, 18, Math.max(2, Math.round(length*5)), true).toNonIndexed()
      const uv = g.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i)*length/1.3, uv.getX(i)*radius*6.28/1.3)
      g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, way.clone().normalize())).translate(a[0] + way.x/2, a[1] + way.y/2, a[2] + way.z/2)
      bins.metal.push([weather(g, tint), null])
    }
    for (const [y, radius, tint] of [[1.62, .2, 0x8fb09a], [2.2, .13, 0xc08468]]) {
      main([-31.03, y, -7.6], [-31.03, y, -19.4], radius, tint)
      for (let z = -8.6; z > -19; z -= 2.1) line('steel', [-31.03, y, z], [-31.03, y, z - .12], radius*1.3, 0x55564f, 14)
      // Blanked off at the near end with a bolted flange.
      set('wool', new T.CylinderGeometry(radius*1.2, radius*1.2, .09, 16).rotateX(Math.PI/2).translate(-31.03, y, -7.6), 0x23221e)
      for (let k = 0; k < 8; k++) set('steel', new T.SphereGeometry(.022, 6, 4).translate(-31.03 + Math.cos(k*Math.PI/4)*radius, y + Math.sin(k*Math.PI/4)*radius, -7.55), 0x5a5040)
    }
    for (const z of [-8, -11.4, -12.7]) bx('steel', -31.05, 1.1, z, .1, 2.3, .1, 0x3a3832)
    const riser = [[-31.03, 1.62, -12.55], [-31.01, 4.3, -12.72], [-31.2, 4.95, -12.72], [-33.4, 4.95, -12.74]]
    for (let i = 1; i < riser.length; i++) main(riser[i - 1], riser[i], .17, 0x8fb09a)
    for (const at of riser) { const g = new T.SphereGeometry(.172, 14, 10).translate(...at).toNonIndexed(); trueSize(g); bins.metal.push([weather(g, 0x8fb09a), null]) }

    // Two cans left where they were set down, one gone over: rounded pressed steel, dented, no two alike.
    const soles = []
    const can = (x, z, turn, tint, over, seed) => {
      const side = new T.Shape([[-.165, .012], [-.15, 0], [.15, 0], [.165, .012], [.165, .36], [.105, .43], [-.14, .43], [-.165, .405]].map(([a, b]) => new T.Vector2(a, b)))
      const parts = [new T.ExtrudeGeometry(side, { depth: .1, bevelThickness: .03, bevelSize: .026, bevelSegments: 3, curveSegments: 2, steps: 3 }).translate(0, 0, -.05)]
      const bar = (a, b, radius) => {
        const from = new T.Vector3(...a), way = new T.Vector3(...b).sub(from)
        parts.push(new T.CylinderGeometry(radius, radius, way.length(), 7).applyQuaternion(new T.Quaternion().setFromUnitVectors(up, way.clone().normalize()))
          .translate(a[0] + way.x/2, a[1] + way.y/2, a[2] + way.z/2))
      }
      // the pressed cross on both faces, the welded seam round it, three handles and the spout
      for (const f of [-.08, .08]) { bar([-.115, .06, f], [.115, .33, f], .008); bar([-.115, .33, f], [.115, .06, f], .008) }
      for (let i = 0; i < side.getPoints().length; i++) { const a = side.getPoints()[i], b = side.getPoints()[(i + 1) % side.getPoints().length]; bar([a.x*1.17, a.y*1.04 - .006, 0], [b.x*1.17, b.y*1.04 - .006, 0], .007) }
      for (const f of [-.045, 0, .045]) { bar([-.09, .45, f], [-.08, .495, f], .009); bar([-.08, .495, f], [.035, .495, f], .011); bar([.035, .495, f], [.05, .445, f], .009) }
      bar([.105, .43, 0], [.14, .485, 0], .027)
      bar([.138, .482, 0], [.152, .505, 0], .034)
      const at = new T.Matrix4().makeRotationY(turn)
      if (over) at.multiply(new T.Matrix4().makeRotationX(Math.PI/2))
      for (let k = 0; k < parts.length; k++) {
        const g = parts[k].index ? parts[k].toNonIndexed() : parts[k], p = g.attributes.position
        g.computeVertexNormals()
        for (let i = 0; i < p.count; i++) {
          const a = p.getX(i), b = p.getY(i), d = p.getZ(i)
          // two dents, somewhere of its own
          const dent = .022*Math.max(0, 1 - Math.hypot(a - .07*Math.sin(seed), b - .16 - .1*Math.cos(seed*2))/.11) + .014*Math.max(0, 1 - Math.hypot(a + .09, b - .3 + .05*seed)/.07)
          p.setZ(i, d - Math.sign(d)*dent)
        }
        trueSize(g)
        g.applyMatrix4(at)
        g.translate(x, over ? .082 : 0, z)
        bins.metal.push([weather(g, tint, !over), null])
      }
      soles.push(new T.PlaneGeometry(...(over ? [.5, .7] : [.55, .45])).rotateX(-Math.PI/2).translate(x + (over ? .2*Math.sin(turn) : 0), .026, z + (over ? .2*Math.cos(turn) : 0)).toNonIndexed())
    }
    can(-35.02, 8.55, 1.75, 0x9aa070, false, 1)
    can(-34.92, 9.02, 1.32, 0x848a66, false, 4)
    can(-34.45, 9.45, 2.3, 0xb4664c, true, 2)
    // their weight on the deck, all in one draw
    const under = card({ at: [0, 0, 0], colour: 0x000000, alpha: .75 }), all = new T.BufferGeometry()
    for (const name of ['position', 'uv']) all.setAttribute(name, new T.Float32BufferAttribute(soles.flatMap(g => [...g.attributes[name].array]), name === 'uv' ? 2 : 3))
    under.geometry.dispose()
    under.geometry = all
    ;/** @type {any} */ (under.material).side = T.FrontSide
    set('paint', new T.TorusGeometry(.48, .05, 8, 32).rotateY(Math.PI/2).translate(-30.8, 1.62, -10.1), 0x9a2a1a)
    for (let i = 0; i < 6; i++) { const a = i*Math.PI/3 + .2; line('paint', [-30.82, 1.62, -10.1], [-30.8, 1.62 + Math.cos(a)*.48, -10.1 + Math.sin(a)*.48], .025, 0x9a2a1a, 6) }
    line('steel', [-31.03, 1.62, -10.1], [-30.78, 1.62, -10.1], .06, 0x8a847a, 8)

    for (const [key, list] of Object.entries(bins)) {
      const size = list.reduce((sum, [g]) => sum + g.attributes.position.count, 0)
      const position = new Float32Array(size*3), normal = new Float32Array(size*3), uv = new Float32Array(size*2), tints = new Float32Array(size*3)
      let at = 0
      for (const [g, c] of list) {
        position.set(g.attributes.position.array, at*3)
        normal.set(g.attributes.normal.array, at*3)
        if (g.attributes.uv) uv.set(g.attributes.uv.array, at*2)
        if (g.attributes.color) tints.set(g.attributes.color.array, at*3)
        else for (let i = 0; i < g.attributes.position.count; i++) tints.set(c, (at + i)*3)
        at += g.attributes.position.count
        g.dispose()
      }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.BufferAttribute(position, 3))
      g.setAttribute('normal', new T.BufferAttribute(normal, 3))
      g.setAttribute('uv', new T.BufferAttribute(uv, 2))
      g.setAttribute('color', new T.BufferAttribute(tints, 3))
      const mesh = new T.Mesh(g, key === 'metal' ? worn : materials[key])
      mesh.name = 'turbine watch ' + key
      mesh.receiveShadow = true
      group.add(mesh)
    }
  }

  // ---- the deck's chip stall, shut since she stopped ----
  // Meshes of its own on the white face east of the last stop: the ship's shared batches are left alone.
  {
    let seed = 929
    const r = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0)/4294967296
    const headless = typeof document === 'undefined' || !document.createElementNS
    const scan = (name, kind) => {
      const map = headless ? new T.Texture() : new T.TextureLoader().load(`/textures/${name}_${kind}.jpg`)
      map.wrapS = map.wrapT = T.RepeatWrapping
      map.anisotropy = 8
      if (kind === 'd') map.colorSpace = T.SRGBColorSpace
      return map
    }
    const picture = (w, h, draw) => {
      if (headless) return new T.Texture()
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      const g = c.getContext('2d')
      if (!g) return new T.Texture()
      draw(g, w, h)
      // years of weather: speckle, runs from the top, grime at the foot
      for (let i = 0; i < w*h/60; i++) { g.fillStyle = r() < .4 ? `rgba(255,240,215,${r()*.12})` : `rgba(30,16,6,${r()*.24})`; g.fillRect(r()*w, r()*h, 1 + r()*4, 1 + r()*4) }
      for (let i = 0; i < 26; i++) {
        const x = r()*w, y = r()*h*.4, long = 30 + r()*h*.6, run = g.createLinearGradient(0, y, 0, y + long)
        run.addColorStop(0, `rgba(70,34,10,${.12 + r()*.3})`); run.addColorStop(1, 'rgba(70,34,10,0)')
        g.fillStyle = run; g.fillRect(x, y, 2 + r()*7, long)
      }
      const map = new T.CanvasTexture(c)
      map.colorSpace = T.SRGBColorSpace
      map.anisotropy = 8
      return map
    }
    // The same kind of material as the ship's cloth (colour map, normal map, vertex tint): no new shader.
    const grain = scan('planks', 'n'), weave = scan('hessian', 'n')
    const stuff = (map, normalMap, roughness) => new T.MeshStandardMaterial({ vertexColors: true, map, normalMap, roughness, side: T.DoubleSide })
    const kinds = new Map()
    const set = (name, material, geometry, tint = 0xffffff) => {
      const g = geometry.index ? geometry.toNonIndexed() : geometry
      if (!kinds.has(name)) kinds.set(name, { material, list: [] })
      kinds.get(name).list.push([g, new T.Color(tint).toArray()])
    }
    const wood = stuff(scan('planks', 'd'), grain, .78)
    const plank = (x, y, z, w, h, d, tint) => {
      // one metre of the scan is one metre of board
      const g = new T.BoxGeometry(w, h, d), uv = g.attributes.uv, spans = [[d, h], [d, h], [w, d], [w, d], [w, h], [d, h]]
      for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) uv.setXY(f*4 + k, uv.getX(f*4 + k)*spans[f][0] + x*.37, uv.getY(f*4 + k)*spans[f][1] + z*.61)
      set('wood', wood, g.translate(x, y, z), tint)
    }
    // A painted face that looks west, at the deck.
    const panel = (name, material, x, y, z, w, h, tint) => set(name, material, new T.PlaneGeometry(w, h).rotateY(-Math.PI/2).translate(x, y, z), tint)
    const Z = -11.75, WIDE = 2.5

    // The counter: boards, a scrubbed top, a kick rail; its painted front.
    plank(-18.55, .5, Z, .62, 1.0, WIDE, 0x8a7460)
    plank(-18.64, 1.045, Z, .9, .07, WIDE + .2, 0xc8ac88)
    plank(-18.9, .06, Z, .08, .12, WIDE + .06, 0x4a3a2c)
    const front = picture(1024, 384, (g, W, H) => {
      for (let i = 0; i < 12; i++) {
        g.fillStyle = i%2 ? '#c9bd9c' : '#2f6e66'
        g.fillRect(i*W/12, 0, W/12, H)
        g.fillStyle = 'rgba(20,10,4,.55)'
        g.fillRect(i*W/12, 0, 4, H)
      }
      // paint gone to the wood in patches
      for (let i = 0; i < 170; i++) { g.fillStyle = ['#5a4432', '#3a2a1e', '#6e5640'][i%3]; g.beginPath(); g.ellipse(r()*W, H - r()*r()*H, 2 + r()*r()*26, 2 + r()*9, r(), 0, 7); g.fill() }
      g.fillStyle = '#7a2a1e'; g.fillRect(232, 96, 560, 170)
      g.strokeStyle = '#e8d8a8'; g.lineWidth = 7; g.strokeRect(246, 110, 532, 142)
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f2e2b4'
      g.font = 'bold 66px Georgia, serif'; g.fillText('THE HULL FRYER', W/2, 158)
      g.font = 'italic 40px Georgia, serif'; g.fillText('hot till the last shift', W/2, 222)
    })
    panel('front', stuff(front, grain, .6), -18.866, .565, Z, WIDE - .06, .88, 0xc4baa8)

    // Two posts, a back board with what it cost, and the shelf under it.
    for (const z of [Z - WIDE/2 - .02, Z + WIDE/2 + .02]) { plank(-18.28, 1.42, z, .11, 2.84, .11, 0x6a5848); plank(-18.95, 1.62, z, .06, 1.12, .06, 0x6a5848) }
    plank(-18.2, 1.72, Z, .06, 1.02, WIDE, 0x4a4038)
    const menu = picture(768, 320, (g, W, H) => {
      g.fillStyle = '#1b2421'; g.fillRect(0, 0, W, H)
      g.strokeStyle = '#8a6a40'; g.lineWidth = 16; g.strokeRect(8, 8, W - 16, H - 16)
      g.textBaseline = 'middle'
      g.font = 'bold 50px "Chalkboard SE", "Trebuchet MS", sans-serif'
      for (const [i, [what, cost]] of [['CHIPS', '2'], ['CHIPS, BIG', '3'], ['SCRAPS', 'free'], ['TEA', '1']].entries()) {
        g.fillStyle = '#e4dfc8'; g.textAlign = 'left'; g.fillText(what, 56, 66 + i*62)
        g.textAlign = 'right'; g.fillText(cost, W - 60, 66 + i*62)
        g.fillStyle = 'rgba(228,223,200,.4)'; for (let x = 380; x < W - 170; x += 26) g.fillRect(x, 76 + i*62, 6, 6)
      }
    })
    panel('menu', stuff(menu, grain, .55), -18.236, 1.82, Z, 1.9, .79)
    plank(-18.36, 1.34, Z, .3, .05, WIDE - .1, 0xa88c6c)

    // The striped awning, sagging between its arms, its edge cut in scallops.
    const stripes = picture(1024, 256, (g, W, H) => {
      for (let i = 0; i < 16; i++) { g.fillStyle = i%2 ? '#d8ccaa' : '#96301f'; g.fillRect(i*W/16, 0, W/16 + 1, H) }
    })
    const awning = stuff(stripes, weave, .95)
    const sheet = (nu, nv, at) => {
      const g = new T.PlaneGeometry(1, 1, nu, nv), p = g.attributes.position, uv = g.attributes.uv
      for (let i = 0; i < p.count; i++) p.setXYZ(i, ...at(uv.getX(i), 1 - uv.getY(i)))
      g.computeVertexNormals()
      return g
    }
    const span = WIDE + .34, edge = u => [-19.25, 2.27 - .07*Math.sin(u*Math.PI) - .012*Math.sin(u*37), Z - span/2 + u*span]
    set('awning', awning, sheet(48, 10, (u, v) => [-18.3 - v*.95, 2.71 - v*.44 - Math.sin(v*Math.PI)*.04 - Math.sin(u*Math.PI)*.07*v - .02*Math.sin(u*25)*v, Z - span/2 + u*span]), 0xb4aa9a)
    set('awning', awning, sheet(128, 3, (u, v) => { const [x, y, z] = edge(u); return [x - .02*v*Math.sin(u*44), y - v*(.13 + .09*Math.abs(Math.sin(u*Math.PI*16))), z] }), 0xb4aa9a)

    // The name over it, big enough to read from where you stop, propped on the awning's back rail.
    const sign = picture(1024, 320, (g, W, H) => {
      g.fillStyle = '#173f46'; g.fillRect(0, 0, W, H)
      g.strokeStyle = '#d8b45a'; g.lineWidth = 14; g.strokeRect(22, 22, W - 44, H - 44)
      g.textAlign = 'center'; g.textBaseline = 'middle'
      g.font = 'bold 218px Georgia, serif'
      g.fillStyle = '#0a1a1e'; g.fillText('CHIPS', W/2 + 9, H/2 + 17)
      g.fillStyle = '#f6d67a'; g.fillText('CHIPS', W/2, H/2 + 8)
      for (const x of [78, W - 78]) { g.fillStyle = '#c8462a'; g.beginPath(); g.arc(x, H/2, 24, 0, 7); g.fill() }
    })
    plank(-18.33, 3.08, Z, .07, .74, 2.14, 0x5a4636)
    panel('sign', stuff(sign, grain, .45), -18.368, 3.08, Z, 2.06, .66, 0xccc4b4)

    // The card they hung out, askew.
    const shut = picture(384, 224, (g, W, H) => {
      g.fillStyle = '#d8cca8'; g.fillRect(0, 0, W, H)
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#20160e'
      g.font = 'bold 56px "Chalkboard SE", "Trebuchet MS", sans-serif'
      g.fillText('BACK WHEN', W/2, 74); g.fillText('SHE TURNS', W/2, 150)
    })
    set('card', stuff(shut, weave, .8), new T.PlaneGeometry(.5, .3).rotateZ(-.09).rotateY(-Math.PI/2).translate(-18.9, .72, Z + 1.05))

    // On the counter and the shelf: the pan with its lid, the kettle, vinegar, salt, a stack of old paper.
    const metal = materials.steel, paint = materials.paint
    set('tins', metal, new T.CylinderGeometry(.24, .2, .26, 20).translate(-18.62, 1.21, Z + .72), 0x8a867c)
    set('tins', metal, new T.SphereGeometry(.245, 20, 6, 0, Math.PI*2, 0, Math.PI/2).scale(1, .34, 1).translate(-18.62, 1.34, Z + .72), 0xa8a296)
    set('tins', metal, new T.TorusGeometry(.045, .012, 6, 10, Math.PI).rotateY(Math.PI/2).translate(-18.62, 1.425, Z + .72), 0x2a2620)
    set('tins', metal, new T.LatheGeometry([[0, 0], [.13, 0], [.15, .08], [.11, .2], [.04, .23], [0, .23]].map(([a, b]) => new T.Vector2(a, b)), 18).translate(-18.6, 1.08, Z + .24), 0xb8a878)
    set('tins', metal, new T.CylinderGeometry(.012, .026, .2, 8).rotateX(-.9).translate(-18.6, 1.23, Z + .07), 0xb8a878)
    for (const [z, h, tint] of [[-.15, .24, 0x5a2a10], [-.27, .2, 0x8a1c14], [-.4, .15, 0xc8c2b0]]) {
      set('bottles', paint, new T.CylinderGeometry(.038, .042, h, 12).translate(-18.82, 1.08 + h/2, Z + z), tint)
      set('bottles', paint, new T.CylinderGeometry(.014, .022, .06, 8).translate(-18.82, 1.11 + h, Z + z), 0xb8b4a4)
    }
    for (let i = 0; i < 9; i++) set('bottles', paint, new T.BoxGeometry(.3, .012, .42).rotateY((r() - .5)*.3).translate(-18.66, 1.086 + i*.012, Z - .25 - .2), i%3 ? 0xc0b79c : 0x9a9484)
    for (let i = 0; i < 8; i++) set('bottles', paint, new T.CylinderGeometry(.055, .048, .11 + (i%3)*.02, 12).translate(-18.33, 1.43 + (i%3)*.01, Z - 1.02 + i*.27 + r()*.05), [0x2f6a5c, 0x8a2a1c, 0xc8bca0][i%3])
    // Potatoes, a crate of them and some that rolled.
    const skin = stuff(scan('hessian', 'd'), weave, .9)
    const spud = (x, y, z) => set('spuds', skin, new T.IcosahedronGeometry(.052 + r()*.018, 1).scale(1.3, .8, 1).rotateY(r()*6).rotateZ(r() - .5).translate(x, y, z), [0xc89a58, 0xb08048, 0xd8ac6c][Math.floor(r()*3)])
    for (const [dx, dz] of [[-.27, 0], [.27, 0]]) plank(-19.3 + dx, .2, Z + 1.34 + dz, .03, .4, .66, 0x8a7056)
    for (const dz of [-.33, .33]) plank(-19.3, .2, Z + 1.34 + dz, .54, .4, .03, 0x8a7056)
    for (let i = 0; i < 46; i++) spud(-19.3 + (r() - .5)*.44, .34 + r()*.1, Z + 1.34 + (r() - .5)*.54)
    for (let i = 0; i < 7; i++) spud(-19.3 - r()*.7, .045, Z + .4 - r()*1.3)

    for (const [name, { material, list }] of kinds) {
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
      const mesh = new T.Mesh(g, material)
      mesh.name = 'turbine chips ' + name
      mesh.receiveShadow = true
      group.add(mesh)
    }
  }

  // ---- how she moves ----
  // turn(n): the n-th beat of the player (ten wind her up), from plays/wind.js through group.userData.turn.
  let beats = 0, running = false, angle = 0, speed = 0, thrown = false, kick = 0, heat = .5
  function turn(n) {
    const next = Math.max(0, Math.min(10, n))
    if (next > beats) kick = 1
    beats = next
  }
  group.userData.turn = turn
  return {
    turn,
    show(place) {
      // The old bulkhead louvres are hers no more.
      if (materials.louvre) materials.louvre.color.setRGB(.05, .07, .08)
      if (place !== 'turbine') { beats = 0; angle = speed = 0 }
    },
    woken(on) { running = on },
    frame(dt, time, state) {
      const k = state.burst?.k || 0
      // Your light only makes her shudder and the fire breathe: winding her is work.
      if (k > .3 && !thrown) { kick = 1; if (!running) speed += .22 }
      thrown = k > .1
      const wound = running || beats >= 10
      const end = since('turbine', dt), up = Math.min(1, end/4.5)
      running_lights.update(end)
      bulkheads.update(end)
      // A blade's width per beat, over-running and settling; by herself at the end.
      if (wound) {
        speed += (.5 + 1.9*up*up - speed)*Math.min(1, dt*(end ? 2 : .7))
        angle += speed*dt
      } else {
        speed += ((beats*BEAT - angle)*26 - speed*4.6)*dt
        angle += speed*dt
      }
      kick = Math.max(0, kick - dt*1.6)
      const creak = wound ? 0 : Math.sin(time*.43)*.035 + Math.sin(time*1.9)*.006
      rot.value = rotor.rotation.z = -(angle + creak)
      const goal = (wound ? 1.55 : .5 + beats*.09) + 1.1*up
      const flicker = 1 + .06*Math.sin(time*7.3) + .04*Math.sin(time*17.9) + kick*.45
      heat += (goal - heat)*Math.min(1, dt*3 || 1)
      level.value = heat*(1 + (flicker - 1)*.6)
      if (state.spot) state.spot.intensity = mood.spot.intensity*(.55 + heat*.3)*flicker
    },
  }
}
