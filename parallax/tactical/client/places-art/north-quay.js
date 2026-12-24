// North Quay: the only white night. Thick sea fog, grey shapes that harden into people, the Bathhouse
// door pouring orange steam, a bell buoy of frightening size, and at the end the bow of a real boat
// (PLACES.md 4). Imports nothing from the game: everything comes through kit (ART-KIT.md).
import { sag, since, glints } from './finale.js'

const WARM = 0xffb878, PALE = 0xd8ecec, DOOR = 0xff8c3a

export const mood = {
  word: 'listening', map: 'ridge',
  fill: [0.44, 0.60, 0.63], floor: [0.004, 0.007, 0.008], litFill: [0.50, 0.56, 0.56], fog: 0x6f8a8c, litFog: 0x758c8a, density: .052,
  rim: 0xcfe2e6, tint: 0xcfe2e6,
  sky: { zenith: 0x54696e, horizon: 0x819c9e, glow: 0x9fb9b6, glowDir: [.93, .25, .27], stars: 0, cloud: .3, scroll: 2.5, land: 0 },
  moon: { colour: 0xcfe2e6, intensity: 0, dir: [.8, .6, .2] },
  lamps: [
    [-7.5, 2.5, -21.5, 2.6, 11, DOOR],
    [8.8, 6.05, -39.5, 1.1, 11, PALE],
    [-3.4, 3.3, -24.6, .55, 9, WARM, { post: true }],
    [-10.5, 3.2, -30.5, .65, 8, WARM, { wake: true, post: true }],
    [8.8, 6.1, -39.3, 1.5, 15, PALE, { wake: true }],
  ],
  steam: [[-7.5, .2, -21.5, 3.4, .8, 1.7, .09, 1], [-7.6, 1.3, -21.4, 1.3, .6, 1.2, .045, .8]],
  // High behind the night crew, so they stand dark against it.
  spot: { at: [5, 7.5, -26], to: [-12, .5, -27], colour: 0xdfeee8, intensity: 110, angle: 1.1, penumbra: .8, distance: 34, decay: 1.5 },
  hands: { rim: 0xcfe2e6, rimDir: [.1, .5, -.85], fill: 0x5f787a, fillLevel: .55 },
}

const NOISE = `
float hash(vec2 p){ p = fract(p*vec2(234.34, 435.35)); p += dot(p, p + 34.23); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
`

// Iron and paint out on the water. They stand in less air than the town, so they stay shapes at 35 m.
const SEA_V = `
attribute vec3 color; varying vec3 tint, world, n, own;
#include <fog_pars_vertex>
void main(){
  tint = color;
  own = position;
  vec4 w = modelMatrix*vec4(position, 1.);
  world = w.xyz; n = normalize(mat3(modelMatrix)*normal);
  vec4 mvPosition = viewMatrix*w;
  gl_Position = projectionMatrix*mvPosition;
  #include <fog_vertex>
}`
const SEA_F = NOISE + `
uniform float thin, gloss, pulse, worn; uniform vec4 burst, shell; uniform vec3 burstAt, lampAt, shellAt, shellDir;
varying vec3 tint, world, n, own;
#include <fog_pars_fragment>
void main(){
  vec3 nn = normalize(n)*(gl_FrontFacing ? 1. : -1.), view = normalize(cameraPosition - world);
  // plates that have been knocked about: the light breaks on them
  nn = normalize(nn + (vec3(noise(own.xy*5.), noise(own.yz*6. + 3.), noise(own.zx*5. + 7.)) - .5)*(.07 + .12*worn));
  // drawn on the thing itself, so it rides with it: rust, chipped paint, runs
  float blotch = noise((own.xz + own.y)*1.9), fine = noise((own.xz*1.3 + own.yy)*11.);
  float streak = noise(own.xz*5.5 + 11.)*.6 + noise(own.xz*15.)*.4;
  vec3 rust = mix(vec3(.05, .016, .008), vec3(.22, .075, .018), noise(own.xz*8. + own.y*7.));
  // old paint, chalked and faded in clouds
  vec3 base = mix(tint, vec3(dot(tint, vec3(.33)))*1.15 + .012, noise(own.xz*.8 + own.y*.7)*.55*worn);
  base *= .72 + .4*fine + .25*(blotch - .5);
  // rust bleeding down from each strake and row of rivets
  float runs = 0.;
  runs = max(runs, step(own.y, 2.33)*exp(-(2.33 - own.y)*1.3)*smoothstep(.45, .7, streak));
  runs = max(runs, step(own.y, 2.08)*exp(-(2.08 - own.y)*2.2)*smoothstep(.42, .68, noise(own.xz*9. + 4.)));
  runs = max(runs, step(own.y, 1.04)*exp(-(1.04 - own.y)*1.6)*smoothstep(.4, .66, noise(own.xz*7. + 9.)));
  base = mix(base, rust, runs*worn*.92);
  // paint gone to bare rusted plate, an orange edge round each place
  float chip = noise(vec2(own.x*2.6 + own.y*1.1, own.z*2.6 - own.y*3.1) + 5.)*.56 + noise(vec2(own.x - own.y, own.z + own.y)*8.)*.34 + streak*.1;
  float bare = smoothstep(.63, .66, chip), edge = smoothstep(.58, .63, chip)*(1. - bare);
  base = mix(base, vec3(.26, .1, .022), edge*(.35 + .55*worn));
  base = mix(base, rust*.7, bare*(.4 + .55*worn));
  // the seams between her plates
  float seam = (1. - smoothstep(.006, .022, abs(fract(atan(own.z, own.x)*1.5915) - .5)))*step(own.y, 2.33)*worn;
  base = mix(base, rust*.45, seam*.8);
  // salt and gulls down from the shoulder
  base = mix(base, vec3(.34, .36, .33), smoothstep(.64, .82, noise(own.xz*4.3 + 19.))*smoothstep(1.3, 2.6, own.y)*step(own.y, 3.)*(.35 + .65*fine)*.75*worn);
  // weed and barnacles up to where she floats, ragged
  float tide = own.y - .55 - (noise(own.xz*2.1) - .5)*.75 - (noise(own.xz*8.) - .5)*.28;
  float weed = (1. - smoothstep(-.04, .05, tide))*worn;
  base = mix(base, base*vec3(.42, .34, .22), (1. - smoothstep(0., .42, tide))*worn);
  vec3 green = mix(vec3(.004, .009, .004), vec3(.05, .085, .014), noise(vec2(own.x + own.z, own.y*.35)*16.)*(.4 + .9*smoothstep(-.45, 0., tide)));
  base = mix(base, green, weed);
  base = mix(base, vec3(.2, .21, .17), smoothstep(.74, .84, noise(vec2(own.x - own.z, own.y*1.2)*21.))*(1. - smoothstep(0., .22, tide))*smoothstep(-.6, -.2, tide)*worn);
  // dark and wet just over the sea
  base = mix(base, base*.25, 1. - smoothstep(.0, .7, world.y + (blotch - .5)*.5));
  // wet paint shines, rust does not
  float shine = gloss*(1. - .75*max(bare, runs*worn))*(1. - .93*weed)*mix(1., .35 + 1.3*streak, worn);
  float up = nn.y*.5 + .5;
  vec3 colour = base*(vec3(.10, .17, .19) + vec3(.5, .66, .68)*up*up);
  // the white of the fog glancing off wet paint
  float fres = pow(1. - max(dot(nn, view), 0.), 4.);
  colour += vec3(.28, .4, .42)*fres*shine*.8 + vec3(.4, .5, .52)*pow(max(dot(reflect(-view, nn), normalize(vec3(.4, .8, .2))), 0.), 40.)*shine*(.4 + fine);
  // its own lamp on itself
  vec3 to = lampAt - world; float far = length(to);
  colour += base*vec3(3.2, 2.5, 1.4)*pulse*max(dot(nn, to/far), 0.)/(1. + far*far*.6);
  colour += base*burst.rgb*1.3*(1. - smoothstep(burst.w*.7, max(burst.w, .01), distance(burstAt, world)))*(.25 + .75*max(dot(nn, normalize(burstAt - world)), 0.));
  // your throw, where it lands (flash.js: from shellAt along shellDir, the front shell.x metres out): the paint
  // there is lit and its wet catches it, and nothing hangs in the air
  vec3 gone = world - shellAt;
  float along = dot(gone, shellDir), off = length(gone - shellDir*along), since = (shell.x - along)/18.;
  float wide = .9 + along*.1;
  float land = step(0., along)*exp(-off*off/(wide*wide))*smoothstep(-.05, .1, since)*exp(-max(since, 0.)/.8);
  vec3 lit = normalize(shellAt + shellDir*max(along - 5., 0.) + vec3(0., 2.2, 0.) - world);
  colour += land*(base*vec3(3.4, 2.1, .95)*(.12 + max(dot(nn, lit), 0.)) + vec3(2.6, 1.7, .8)*shine*(pow(max(dot(nn, normalize(lit + view)), 0.), 60.)*(.5 + fine) + fres*.25));
  gl_FragColor = vec4(colour, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #ifdef USE_FOG
    float away = length(world - cameraPosition)*fogDensity*thin;
    float thick = 1. - exp(-away*away);
    // thickest along the water
    thick = clamp(thick + (1. - smoothstep(-.3, 2.6, world.y))*.3*thick, 0., .985);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor*(.94 + .12*noise(vec2(world.x*.11 + world.z*.07, world.y*.22))), thick);
  #endif
}`

// Every bank and breath of fog, in one draw: soft ragged puffs that face you.
const FOG_V = `
attribute vec4 home, shape, look; uniform float time; uniform vec4 burst; uniform vec3 burstAt;
varying vec2 puff; varying vec3 tone; varying float a, seed;
#include <fog_pars_vertex>
void main(){
  // home.w: what moves it. 0 a bank drifting west, 1 steam that rises from where it is, 2 stays.
  seed = look.w;
  vec3 p = home.xyz; float size = 1., keep = 1.;
  if (home.w < .5) {
    p.x = 20. - mod(20. - home.x + time*(.22 + .2*fract(seed*7.3)), 46.);
    p.y += sin(time*.21 + seed*9.)*.2;
    keep = smoothstep(-26., -20., p.x)*(1. - smoothstep(14., 20., p.x));
  } else if (home.w < 1.5) {
    float age = fract(seed + time*.11);
    p += vec3(sin(seed*40. + time*.4)*.45*age - age*.5, age*shape.z, -age*.9 + sin(seed*17.)*.3);
    size = .25 + age*1.15; keep = sin(3.14159*age)*(1. - age*.5);
  }
  vec4 mvPosition = viewMatrix*vec4(p, 1.);
  mvPosition.xy += position.xy*shape.xy*size;
  puff = position.xy*2.;
  float dist = -mvPosition.z;
  a = shape.w*keep*smoothstep(1.2, 4. + shape.x*.45, dist);
  tone = look.rgb;
  if (home.w > .5 && home.w < 1.5) tone *= .55 + 1.1*fract(seed*13.7);
  // your light goes through it: each bank flares as the front reaches it
  float hit = clamp(dot(burst.rgb, vec3(.5)), 0., 1.)*(1. - smoothstep(burst.w*.75, max(burst.w, .01) + 1., distance(burstAt, p)));
  tone += normalize(burst.rgb + 1e-4)*hit*(home.w < 1.5 ? 1.5 : .3);
  a = min(1., a*(1. + hit*1.6));
  gl_Position = projectionMatrix*mvPosition;
  #include <fog_vertex>
}`
const FOG_F = NOISE + `
uniform float time; varying vec2 puff; varying vec3 tone; varying float a, seed;
#include <fog_pars_fragment>
void main(){
  vec2 q = puff*vec2(2.2, 1.5) + seed*31. + vec2(time*.06, -time*.02);
  float torn = noise(q)*.6 + noise(q*2.7)*.28 + noise(q*6.1)*.12;
  float body = max(0., 1. - length(puff*vec2(1., 1. + .5*step(puff.y, 0.))));
  float alpha = a*smoothstep(0., .75, body*(.25 + 1.5*torn))*body*1.7;
  if (alpha < .004) discard;
  gl_FragColor = vec4(tone, min(alpha, .9));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

export function build({ T, add, box, rod, glow, rand, group, card, load, uniforms }) {
  const ball = (r, x, y, z, detail = 0) => new T.IcosahedronGeometry(r, detail).translate(x, y, z)
  const tube = (a, b, r, sides = 6, r2 = r) => {
    const from = new T.Vector3(...a), d = new T.Vector3(...b).sub(from)
    return new T.CylinderGeometry(r2, r, d.length(), sides).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize()))
      .translate(a[0] + d.x/2, a[1] + d.y/2, a[2] + d.z/2)
  }
  // Many painted pieces as one mesh.
  function weld(parts, material, name) {
    const position = [], normal = [], color = [], tint = new T.Color()
    for (const [geometry, hex] of parts) {
      const g = geometry.index ? geometry.toNonIndexed() : geometry
      tint.set(hex)
      position.push(...g.attributes.position.array)
      normal.push(...g.attributes.normal.array)
      for (let i = 0; i < g.attributes.position.count; i++) color.push(tint.r, tint.g, tint.b)
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(color, 3))
    const mesh = new T.Mesh(g, material)
    mesh.name = name
    return mesh
  }
  const lampAt = { value: new T.Vector3() }, pulse = { value: 1 }
  const sea = (thin, gloss, lamp = lampAt, beat = pulse) => new T.ShaderMaterial({
    uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), thin: { value: thin }, gloss: { value: gloss }, worn: { value: 0 }, lampAt: lamp, pulse: beat, burst: uniforms.burst, burstAt: uniforms.burstAt, shell: uniforms.shell, shellAt: uniforms.shellAt, shellDir: uniforms.shellDir },
    vertexShader: SEA_V, fragmentShader: SEA_F, fog: true, side: T.DoubleSide,
  })

  // ---- the Bathhouse door, stone and arch, one leaf standing open ----
  const x = -7.5, face = -20.75, out = face - .08
  glow(new T.PlaneGeometry(1.9, 2.5).rotateY(Math.PI).translate(x, 1.3, face - .02), 'north-quay', [1.5, .56, .13], [2.1, 1.0, .34])
  for (const s of [-1, 1]) {
    box('concrete', x + s*1.12, 1.4, face - .14, .36, 2.8, .3, 0x8e9690, .04)
    if (s > 0) add('planks', new T.BoxGeometry(.92, 2.3, .07).translate(-.46, 0, 0).rotateY(-.9).translate(x + .94, 1.18, out), 0x24403a)
    rod('planks', [x + s*.32, .1, out], [x + s*.32, 2.55, out], .025, 0x1c1812, 4)
  }
  for (const y of [1.9, 2.55]) box('planks', x, y, out, 1.9, .07, .05, 0x1c1812)
  box('concrete', x, 2.92, face - .16, 2.7, .3, .34, 0x969c94, .05)
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI*i/10
    add('brick', new T.BoxGeometry(.34, .24, .24).rotateZ(a).translate(x + Math.cos(a)*1.02, 3.07 + Math.sin(a)*.52, face - .1), 0x8a5c50)
  }
  box('planks', x, 3.95, face - .09, 2.15, .52, .08, 0x14262a, .01)
  // The name, painted by hand and half worn off.
  box('concrete', x, .07, face - .42, 2.6, .14, .6, 0x6a7270, .03)
  const sign = lettering('BATHS', 0xd8d0ba, 1.85, .4)
  sign.position.set(x, 3.95, face - .14)
  sign.rotation.y = Math.PI
  group.add(sign)

  // Letters as strokes, painted into a little texture: no square pixels.
  function lettering(word, colour, width, height) {
    const STROKES = {
      A: [[0, 0, .5, 1], [.5, 1, 1, 0], [.2, .36, .8, .36]], B: [[0, 0, 0, 1], [0, 1, .72, 1], [.72, 1, .9, .78], [.9, .78, .7, .53], [0, .53, .7, .53], [.7, .53, 1, .27], [1, .27, .75, 0], [.75, 0, 0, 0]],
      C: [[1, .82, .7, 1], [.7, 1, .25, 1], [.25, 1, 0, .7], [0, .7, 0, .3], [0, .3, .25, 0], [.25, 0, .7, 0], [.7, 0, 1, .18]],
      E: [[0, 0, 0, 1], [0, 1, 1, 1], [0, .52, .75, .52], [0, 0, 1, 0]], H: [[0, 0, 0, 1], [1, 0, 1, 1], [0, .52, 1, .52]], I: [[.5, 0, .5, 1], [.25, 0, .75, 0], [.25, 1, .75, 1]],
      N: [[0, 0, 0, 1], [0, 1, 1, 0], [1, 0, 1, 1]], P: [[0, 0, 0, 1], [0, 1, .75, 1], [.75, 1, 1, .77], [1, .77, .75, .5], [.75, .5, 0, .5]],
      S: [[1, .82, .72, 1], [.72, 1, .25, 1], [.25, 1, 0, .77], [0, .77, .22, .55], [.22, .55, .8, .45], [.8, .45, 1, .22], [1, .22, .75, 0], [.75, 0, .22, 0], [.22, 0, 0, .18]],
      T: [[.5, 0, .5, 1], [0, 1, 1, 1]],
    }
    const W = 512, H = 96, data = new Uint8Array(W*H*4), cell = W/word.length
    for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
      const n = Math.floor(px/cell), gx = px - n*cell
      let near = 1e9
      for (const [ax, ay, bx, by] of STROKES[word[n]]) {
        const x0 = cell*.18 + ax*cell*.64, y0 = H*.14 + ay*H*.72, dx = (bx - ax)*cell*.64, dy = (by - ay)*H*.72
        const t = Math.max(0, Math.min(1, ((gx - x0)*dx + (py - y0)*dy)/(dx*dx + dy*dy)))
        near = Math.min(near, Math.hypot(gx - x0 - dx*t, py - y0 - dy*t))
      }
      const worn = .72 + .28*Math.sin(px*.37 + Math.sin(py*.21)*3)*Math.sin(py*.43 + px*.05)
      data.set([255, 255, 255, 255*Math.max(0, Math.min(1, (5.5 - near)*.8))*worn], (py*W + px)*4)
    }
    const map = new T.DataTexture(data, W, H)
    map.magFilter = T.LinearFilter
    map.minFilter = T.LinearMipmapLinearFilter
    map.generateMipmaps = true
    map.needsUpdate = true
    const mesh = card({ at: [0, 0, 0], size: [width, height], colour, map, lit: true })
    mesh.name = 'lettering'
    return mesh
  }

  // ---- the quay edge: a wet rail on the parapet, coils of rope, a lifebuoy ----
  for (let px = -15; px <= 21; px += 1.8) rod('iron', [px, 1.14, -36.9], [px, 1.92, -36.9], .035, 0x1e2a2c, 6)
  for (const [y, r] of [[1.92, .045], [1.54, .022]]) rod('iron', [-15, y, -36.9], [21, y, -36.9], r, 0x223032, 6)
  for (const [px, turns] of [[-10.6, 4], [-2.2, 3], [6.8, 5], [13.4, 3]]) {
    for (let i = 0; i < turns; i++) add('trim', new T.TorusGeometry(.25 - i*.012, .033, 6, 20).rotateX(Math.PI/2).translate(px + (rand() - .5)*.06, 1.2 + i*.05, -36.42 + (rand() - .5)*.05), 0x6a5c44)
    rod('trim', [px + .24, 1.2, -36.4], [px + .4, .55, -35.98], .025, 0x6a5c44, 5)
  }
  load('/props/lifebuoy.glb').then(o => { o.position.set(-6.6, 1.55, -36.84); group.add(o) })
  // The water past the parapet, black and slack.
  box('glass', 4, -.32, -54, 68, .2, 33.6, 0x2c464e)

  // ---- the bell buoy, huge and unsure ----
  const buoy = new T.Group()
  buoy.position.set(10, 1.25, -41)
  buoy.scale.setScalar(1.18)
  group.add(buoy)
  {
    const parts = []
    const hull = [[0, -.9], [2.3, -.7], [3.15, .2], [3.45, 1.25], [3.45, 1.9], [3.15, 2.35], [1.5, 2.8], [0, 2.9]].map(([r, y]) => new T.Vector2(r, y))
    parts.push([new T.LatheGeometry(hull, 48), 0x8c6a1e])
    parts.push([new T.CylinderGeometry(3.52, 3.52, .5, 32, 1, true).translate(0, 1.55, 0), 0x6e2618])
    for (const y of [1.05, 2.1]) parts.push([new T.TorusGeometry(3.47, .07, 6, 40).rotateX(Math.PI/2).translate(0, y, 0), 0x2a2418])
    for (let i = 0; i < 40; i++) {
      const a = i*Math.PI/20
      for (const y of [1.2, 1.92]) parts.push([ball(.055, Math.cos(a)*3.5, y, Math.sin(a)*3.5), 0x4a3418])
      if (i % 8 === 3) parts.push([tube([Math.cos(a)*3.5, .2, Math.sin(a)*3.5], [Math.cos(a)*3.55, 2.25, Math.sin(a)*3.55], .06), 0x23201a])
    }
    const leg = i => { const a = i*Math.PI/2 + .6; return [[Math.cos(a)*2.3, 2.6, Math.sin(a)*2.3], [Math.cos(a)*.6, 9.2, Math.sin(a)*.6]] }
    for (let i = 0; i < 4; i++) {
      const [a, b] = leg(i), [c, d] = leg(i + 1)
      parts.push([tube(a, b, .17, 8, .12), 0x2a3236])
      const mixAt = (p, q, t) => p.map((v, k) => v + (q[k] - v)*t)
      for (const t of [.36, .7]) parts.push([tube(mixAt(a, b, t), mixAt(c, d, t), .07), 0x2a3236])
      parts.push([tube(mixAt(a, b, .03), mixAt(c, d, .36), .045), 0x22282a], [tube(mixAt(c, d, .36), mixAt(a, b, .7), .045), 0x22282a])
    }
    // ladder up one face
    for (let i = 0; i < 13; i++) parts.push([tube([-.28, 2.9 + i*.45, 2.2 - i*.11], [.28, 2.9 + i*.45, 2.2 - i*.11], .03), 0x3a4244])
    for (const s of [-.28, .28]) parts.push([tube([s, 2.6, 2.28], [s, 8.6, .82], .045), 0x3a4244])
    parts.push([new T.CylinderGeometry(.85, .85, .14, 16).translate(0, 9.25, 0), 0x2a3236])
    parts.push([new T.TorusGeometry(.8, .045, 6, 24).rotateX(Math.PI/2).translate(0, 9.85, 0), 0x2a3236])
    for (let i = 0; i < 8; i++) { const a = i*Math.PI/4; parts.push([tube([Math.cos(a)*.8, 9.3, Math.sin(a)*.8], [Math.cos(a)*.8, 9.85, Math.sin(a)*.8], .03), 0x2a3236]) }
    for (let i = 0; i < 4; i++) { const a = i*Math.PI/2; parts.push([tube([Math.cos(a)*.42, 9.3, Math.sin(a)*.42], [Math.cos(a)*.1, 10.55, Math.sin(a)*.1], .03), 0x2a3236]) }
    parts.push([new T.ConeGeometry(.3, .3, 12).translate(0, 10.6, 0), 0x2a3236])
    // weed hanging from where she floats
    const odd = k => { const v = Math.sin(k*91.7)*43758.5453; return v - Math.floor(v) }
    const skinAt = y => y < .2 ? 2.3 + (y + .7)*.944 : 3.15 + (y - .2)*.286
    for (let i = 0; i < 150; i++) {
      const a = i*2.39996, top = .2 + odd(i)*.36, long = .14 + odd(i + 300)*.5
      const at = (y, side) => [Math.cos(a + side)*(skinAt(y) + .025), y, Math.sin(a + side)*(skinAt(y) + .025)]
      const mid = at(top - long*.55, (odd(i + 7) - .5)*.05)
      parts.push([tube(at(top, 0), mid, .03, 3, .018), 0x0e1a08], [tube(mid, at(top - long, (odd(i + 9) - .5)*.09), .018, 3, .004), 0x1a2a0c])
    }
    const paint = sea(.36, 1.5)
    paint.uniforms.worn.value = 1
    buoy.add(weld(parts, paint, 'Bell buoy'))
  }
  const bell = new T.Group()
  bell.position.y = 7.6
  {
    const shape = [[0, 0], [.34, -.04], [.58, -.34], [.68, -1.1], [.92, -1.52], [1.1, -1.62], [1.02, -1.68]].map(([r, y]) => new T.Vector2(r*1.15, y*1.15))
    bell.add(weld([[new T.LatheGeometry(shape, 28), 0x44503a], [new T.TorusGeometry(.69, .045, 6, 28).rotateX(Math.PI/2).translate(0, -1.1, 0), 0x3a3018],
      [tube([0, .5, 0], [0, 0, 0], .09), 0x23201a], [ball(.17, 0, -1.72, 0, 1), 0x23201a], [tube([0, -.1, 0], [0, -1.7, 0], .035), 0x23201a]], sea(.36, 1.6), 'Buoy bell'))
    buoy.add(bell)
  }
  const lamp = new T.Mesh(ball(.3, 0, 9.9, 0, 2), new T.MeshBasicMaterial({ color: new T.Color(3.2, 2.2, .75), fog: false }))
  buoy.add(lamp)

  // ---- masts beyond the parapet, fading one behind the other ----
  {
    const parts = []
    for (const [mx, mz, h] of [[-13, -44, 9], [-3, -49, 11.5], [20, -46, 10], [27, -55, 13]]) {
      parts.push([tube([mx, -.3, mz], [mx + .15, h, mz], .16, 8, .08), 0x14191a])
      parts.push([tube([mx - 1.9, h*.74, mz + .1], [mx + 2, h*.74 + .15, mz - .1], .07), 0x14191a])
      parts.push([tube([mx - 1.2, h*.9, mz], [mx + 1.4, h*.9, mz], .05), 0x14191a])
      for (const [ex, ez] of [[5, 0], [-4.5, 1], [1.5, 2.5]]) parts.push([tube([mx + .15, h - .1, mz], [mx + ex, .6, mz + ez], .014, 4), 0x14191a])
      // a furled sail lashed along the lower yard, and the hull under it
      parts.push([new T.CylinderGeometry(.17, .11, 3.4, 10).rotateZ(Math.PI/2 + .04).translate(mx, h*.74 - .2, mz), 0x6a665a])
      const low = [[0, -.5], [1.1, -.3], [1.5, .9], [1.35, 1.0]].map(([r, y]) => new T.Vector2(r, y))
      parts.push([new T.LatheGeometry(low, 16).scale(2.6, 1, .8).translate(mx, -.1, mz), 0x1a2224])
    }
    group.add(weld(parts, sea(.62, .5), 'Masts'))
  }

  // ---- the boat that answers: her bow out of the fog, dark, wet, tall over the parapet ----
  const boat = new T.Group()
  boat.name = 'The Patience'
  boat.visible = false
  group.add(boat)
  const LONG = 13, BEAM = 3.1, lantern = { value: new T.Vector3() }, beat = { value: 1 }
  // Stem at the origin, running aft along +x. s along her, t from keel to rail.
  const skin = (s, t, side, off = 0) => {
    const half = BEAM*Math.pow(Math.min(1, s*1.5 + .004), .6)*(.28 + .72*Math.pow(t, .5))
    const top = 3.3 + 1.9*Math.pow(1 - s, 2.2)
    return [s*LONG - 2.6*t*t*Math.pow(1 - s, 3), -.9 + t*(top + .9), side*(half + off)]
  }
  {
    const parts = []
    const sheetOf = (t0, t1, off, hex, cols = 30, rows = 8) => {
      for (const side of [1, -1]) {
        const at = []
        for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
          const s0 = (i/cols)**1.3, s1 = ((i + 1)/cols)**1.3, a = t0 + (t1 - t0)*j/rows, b = t0 + (t1 - t0)*(j + 1)/rows
          const p = skin(s0, a, side, off), q = skin(s1, a, side, off), r = skin(s1, b, side, off), o = skin(s0, b, side, off)
          at.push(...(side > 0 ? [...p, ...q, ...r, ...p, ...r, ...o] : [...p, ...r, ...q, ...p, ...o, ...r]))
        }
        const g = new T.BufferGeometry()
        g.setAttribute('position', new T.Float32BufferAttribute(at, 3))
        g.computeVertexNormals()
        parts.push([g, hex])
      }
    }
    sheetOf(0, .8, 0, 0x10181c)
    sheetOf(.8, 1, .01, 0x1c2c30, 30, 3)
    sheetOf(.26, .34, .015, 0x5a1c14, 30, 1)
    // rubbing strakes, rail, stem post
    for (const [t, off, r, hex] of [[.8, .06, .11, 0x241a10], [.57, .03, .05, 0x0a1012], [1.0, .03, .13, 0x2a2014]]) {
      for (const side of [1, -1]) for (let i = 0; i < 20; i++) parts.push([tube(skin((i/20)**1.3, t, side, off), skin(((i + 1)/20)**1.3, t, side, off), r, 7), hex])
    }
    for (let j = 0; j < 8; j++) parts.push([tube(skin(0, j/8*1.06, 1), skin(0, (j + 1)/8*1.06, 1), .14, 8), 0x1a1410])
    // stanchions above the rail, a deck, the anchor on its chain, a tyre fender
    for (let i = 1; i < 12; i++) for (const side of [1, -1]) {
      const [px, py, pz] = skin((i/12)**1.3, 1, side, -.08)
      parts.push([tube([px, py, pz], [px, py + .75, pz], .035, 5), 0x2a3032])
      const [qx, qy, qz] = skin(((i + 1)/12)**1.3, 1, side, -.08)
      parts.push([tube([px, py + .75, pz], [qx, qy + .75, qz], .03, 5), 0x2a3032])
    }
    const [ax, ay, az] = skin(.1, .66, 1, .18)
    parts.push([tube([ax, ay + .5, az], [ax, ay - .65, az], .08), 0x1c1610], [new T.TorusGeometry(.48, .09, 6, 16, Math.PI).rotateZ(Math.PI).translate(ax, ay - .28, az), 0x1c1610], [tube([ax - .34, ay + .24, az], [ax + .34, ay + .24, az], .045), 0x1c1610])
    for (let i = 0; i < 7; i++) parts.push([new T.TorusGeometry(.09, .025, 5, 10).rotateY(i % 2 ? Math.PI/2 : 0).translate(ax, ay + .56 + i*.14, az - .02), 0x241c14])
    for (const [s, side] of [[.34, 1], [.55, -1], [.6, 1]]) {
      const [px, py, pz] = skin(s, .5, side, .2)
      parts.push([new T.TorusGeometry(.42, .17, 8, 18).translate(px, py, pz), 0x0a0c0c], [tube([px, py + .4, pz], skin(s, 1, side, .05), .025), 0x4a3c28])
    }
    // the short foremast and the wheelhouse behind it
    parts.push([tube([3.2, 3.4, 0], [3.35, 8.2, 0], .12, 8, .07), 0x161c1c], [tube([3.3, 6.6, -1.3], [3.3, 6.6, 1.3], .05), 0x161c1c])
    for (const [ex, ez] of [[-1.4, 0], [6.5, 1.6], [6.5, -1.6]]) parts.push([tube([3.35, 8.1, 0], [ex, 4.4, ez], .015, 4), 0x161c1c])
    parts.push([new T.BoxGeometry(3, 2.2, 3.4).translate(9, 4.3, 0), 0x20282a], [new T.BoxGeometry(3.3, .16, 3.7).translate(9, 5.48, 0), 0x0e1416])
    const mesh = weld(parts, sea(.4, 1.5, lantern, beat), 'Boat hull')
    boat.add(mesh)
    for (const side of [1, -1]) {
      // the name follows the planking
      const name = lettering('PATIENCE', 0xd8cca8, 4.2, .58)
      name.geometry = new T.PlaneGeometry(1, 1, 60, 3)
      const g = name.geometry.attributes.position
      for (let i = 0; i < g.count; i++) {
        const u = g.getX(i) + .5, v = g.getY(i) + .5
        const at = skin(.1 + .34*(side > 0 ? u : 1 - u), .83 + .14*v, side, .13)
        g.setXYZ(i, ...at)
      }
      name.geometry.computeVertexNormals()
      name.name = 'boat name'
      boat.add(name)
    }
  }
  const bowLamp = card({ at: [0, 0, 0], size: [.34, .44], colour: [4.2, 2.7, 1.1], additive: true, face: true })
  boat.add(weld([[tube([-2, 4.8, 0], [-2, 6.25, 0], .05), 0x161c1c], [new T.ConeGeometry(.24, .2, 8).translate(-2, 6.72, 0), 0x161c1c]], sea(.4, 1, lantern, beat), 'Boat lamp post'), bowLamp)
  bowLamp.position.set(-2, 6.45, 0)

  // From where you stand at the last stop, she comes down this line.
  const FROM = [4, -28], LINE = [-.16, -.987]
  let asked = null
  function place(d, time) {
    boat.visible = d < 59.5
    boat.position.set(FROM[0] + LINE[0]*d, Math.sin(time*.9)*.07, FROM[1] + LINE[1]*d)
    // her nose to the quay, turned a little so the whole side shows
    boat.rotation.set(Math.sin(time*.7)*.018, Math.atan2(LINE[0], LINE[1]) - Math.PI/2 + .42, Math.sin(time*.53)*.012, 'YXZ')
    boat.updateMatrixWorld()
    lantern.value.set(-2, 6.45, 0).applyMatrix4(boat.matrixWorld)
  }
  /** The bow of the Patience, this far out (60 m hidden in the fog, 12 m alongside); null gives it back to the story. */
  const come = d => { asked = d === null || d === undefined ? null : Math.max(12, Math.min(60, d)); if (asked !== null) place(asked, 0) }
  group.userData.boat = come
  // Somebody out there: a lantern that answers yours.
  const spark = card({ at: [-1, 4, -62], size: [.5, .6], colour: [8, 5.5, 2.4], additive: true, face: true, alpha: 0 })
  spark.material.fog = false
  spark.userData.skipDeckReflection = true

  // ---- the fog itself ----
  {
    const home = [], shape = [], look = []
    const puffs = (n, make) => { for (let i = 0; i < n; i++) { const [h, s, l] = make(i); home.push(...h); shape.push(...s); look.push(...l) } }
    const pale = k => [.15*k, .245*k, .25*k]
    // banks across the walk, drifting east to west
    puffs(26, () => [[-24 + rand()*44, .5 + rand()*1.3, -19 - rand()*17, 0], [5 + rand()*4, 1.7 + rand()*1.6, 0, .15 + rand()*.13], [...pale(.95 + rand()*.55), rand()]])
    // over the water, taller and thicker
    puffs(20, () => [[-22 + rand()*42, .6 + rand()*3, -47 - rand()*12, 0], [8 + rand()*6, 3 + rand()*2.5, 0, .2 + rand()*.15], [...pale(1 + rand()*.6), rand()]])
    // the pale patch behind the crew, where the light from the harbour gets in
    puffs(3, i => [[3.5 + i*2.5, 2.6 + i*.7, -24 - i*3.5, 2], [13, 6.5, 0, .2], [.34, .5, .5, rand()]])
    puffs(3, n => [[-3 + n*7, 3, -40, 2], [12, 6, 0, .22], [.3, .45, .46, rand()]])
    // steam shouldering out of the door, orange where the room lights it
    puffs(34, i => [[x + (rand() - .5)*1.5, .4 + rand()*1.4, face - .5, 1], [1.7 + rand()*1.2, 1.8 + rand(), 2.8 + rand()*2, .5 + rand()*.25], [.8, .24 + rand()*.07, .045, i/34 + rand()*.02]])
    puffs(10, i => [[x + (rand() - .5)*1.6, 1.8 + rand(), face - .9, 1], [2.8, 2.5, 4.2, .34], [.6, .3, .12, i/10]])
    // the city behind goes under: tall soft walls of white past the water and the east roofs
    puffs(26, i => [[-34 + i*2.9 + rand()*3, 3 + rand()*11, -52 - rand()*14, 2], [20 + rand()*9, 12 + rand()*7, 0, .26 + rand()*.14], [...pale(1.05 + rand()*.35), rand()]])
    puffs(14, i => [[40 + rand()*10, 4 + rand()*12, -48 + i*3.4, 2], [18 + rand()*8, 12 + rand()*6, 0, .24 + rand()*.12], [...pale(1 + rand()*.3), rand()]])
    const geometry = new T.InstancedBufferGeometry(), quad = new T.PlaneGeometry(1, 1)
    geometry.setIndex(quad.index)
    geometry.setAttribute('position', quad.getAttribute('position'))
    for (const [i, list] of [home, shape, look].entries()) geometry.setAttribute(['home', 'shape', 'look'][i], new T.InstancedBufferAttribute(new Float32Array(list), 4))
    geometry.instanceCount = home.length/4
    const banks = new T.Mesh(geometry, new T.ShaderMaterial({
      uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), time: uniforms.time, burst: uniforms.burst, burstAt: uniforms.burstAt },
      vertexShader: FOG_V, fragmentShader: FOG_F, transparent: true, depthWrite: false, fog: true,
    }))
    banks.name = 'Quay fog'
    banks.frustumCulled = false
    banks.userData.skipDeckReflection = true
    group.add(banks)
  }
  let age = 9, was = 0, front = 0, woke = 0, seen = false

  // ---- Her ending: you called, and they were all out there. Boat after boat lights its lamps across the fog,
  // the far ones first, dressed from masthead to bow and stern, each with its glow lying on the water. ----
  const fleet = (() => {
    const hulls = [], masts = [], bulbs = [], heads = [], shine = []
    const SIZE = 1.7
    // x, z, size, turned, when, the lamps' colour
    const AMBER = [5, 2.7, .8], GOLD = [5, 3.6, 1.5], RED = [5, .9, .5], GREEN = [1, 4, 2.2]
    for (const [x, z, k0, turn, when, c] of /** @type {[number, number, number, number, number, number[]][]} */ ([
      [-20, -61, 1.25, .2, .2, AMBER], [24, -63, 1.3, -.3, .65, GOLD], [-6, -67, 1.2, -.15, 1.1, RED], [13, -58, 1.15, .35, 1.55, AMBER],
      [-25, -48, 1.05, .5, 2, GOLD], [30, -47, 1.05, -.5, 2.4, GREEN], [1, -52, 1.2, .12, 2.8, GOLD], [-11, -43, 1, -.25, 3.3, AMBER], [21, -42, .95, .2, 3.8, RED],
      [-1, -41.5, .85, .15, 1.3, GOLD], [9, -42, .8, -.3, 2.2, AMBER],
    ])) {
      const k = k0*SIZE, ax = Math.cos(turn), az = -Math.sin(turn)
      const p = (along, y) => [x + ax*along*k, y*k*1.15 + .9, z + az*along*k]
      hulls.push({ at: p(0, 0), delay: when, colour: [.03, .055, .065], scale: k, yaw: turn })
      masts.push({ at: p(0, 0), delay: when, colour: [.04, .07, .08], scale: k })
      heads.push({ at: p(0, 4.9), delay: when, colour: c, scale: k*1.4 })
      for (const end of [-2.7, 2.9]) sag(p(0, 4.7), p(end, 1.05), 9, .25*k).forEach((at, i) => bulbs.push({ at, delay: when + .12 + i*.055, colour: c, scale: k*.8 }))
      for (const along of [-1.3, -.4, .5, 1.4]) bulbs.push({ at: [p(along, .62)[0], p(along, .62)[1], p(along, .62)[2] + .72*k], delay: when + .3, colour: GOLD, scale: k*.8 })
      shine.push({ at: [x, -.19, z + 2.6*k], delay: when + .1, colour: [c[0]*.14, c[1]*.14, c[2]*.14], scale: k, pitch: -Math.PI/2 })
    }
    const hull = new T.ExtrudeGeometry(new T.Shape([[-2.9, 1.05], [3.3, 1.2], [2.3, 0], [-2.4, 0]].map(([a, b]) => new T.Vector2(a, b))), { depth: 1.3, bevelEnabled: false }).translate(0, 0, -.65)
    const parts = [
      glints(T, 'fleet hulls', hulls, { shape: hull, over: .9 }),
      glints(T, 'fleet masts', masts, { shape: new T.BoxGeometry(.1, 4.2, .1).translate(0, 2.9, 0), over: .9 }),
      glints(T, 'fleet lamps', heads, { shape: new T.SphereGeometry(.17, 10, 8) }),
      glints(T, 'fleet bulbs', bulbs, { shape: new T.SphereGeometry(.12, 8, 6), over: .25 }),
      glints(T, 'fleet shine', shine, { shape: new T.CircleGeometry(.6, 16).scale(.75, 4, 1) }),
    ]
    for (const part of parts) group.add(part.group)
    // light on water: it adds to what is there
    const water = /** @type {any} */ (parts[4].group.children[0]).material
    water.blending = T.AdditiveBlending
    water.transparent = true
    water.depthWrite = false
    return parts
  })()

  return {
    boat: come,
    frame(dt, time, state) {
      const end = since('north-quay', dt)
      for (const part of fleet) part.update(end)
      const k = state.burst.k
      // a new throw: the light was out, or its front starts again from the hand
      if (k > .02 && (was <= .02 || state.burst.front + .5 < front)) age = 0
      front = state.burst.front
      was = k
      age += dt

      // the buoy rolls on its mooring and its bell swings; the lamp beats every three seconds
      buoy.rotation.set(-.05 + Math.sin(time*.61)*.05, 0, .1 + Math.sin(time*.47 + 1)*.06)
      bell.rotation.z = Math.sin(time*1.9)*.14
      const flashAt = (time % 3)/3, p = .25 + .75*Math.exp(-flashAt*4)
      pulse.value = p
      lamp.material.color.setRGB(3.2*p, 2.2*p, .75*p)
      buoy.updateMatrixWorld()
      lamp.geometry.boundingSphere || lamp.geometry.computeBoundingSphere()
      lampAt.value.copy(lamp.geometry.boundingSphere.center).applyMatrix4(buoy.matrixWorld)

      // when the deed is done she comes in on your mark; the story may also steer her itself
      if (state.woken && !seen) woke = 0
      seen = state.woken
      if (state.woken) woke += dt
      const d = asked ?? (state.woken ? 13 + 29*Math.pow(1 - Math.min(1, woke/14), 2) : 60)
      place(d, time)
      const answered = age > .9 && age < 3.4 ? Math.max(0, Math.sin((age - .9)*Math.PI*2.4)) : 0
      beat.value = .8 + answered*1.6 + Math.sin(time*9)*.04
      bowLamp.scale.setScalar(.9 + answered*.8)
      spark.material.opacity = boat.visible ? 0 : answered
      // never hidden, so its shader is built with the rest; put away small instead
      spark.position.set(FROM[0] + LINE[0]*34, 4.2, FROM[1] + LINE[1]*34)
      spark.scale.setScalar(spark.material.opacity > 0 ? 1 : .001)
      spark.updateMatrixWorld()
    },
  }
}
