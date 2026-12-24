// Orchid Row: Mrs Han's glasshouse, beyond the parapet. A cathedral of fogged glass that glows green
// from one candle, with what is still alive standing as shadows on the panes (PLACES.md 2).
// Imports nothing from the game: everything comes through kit (ART-KIT.md).
import { since, glints, pool } from './finale.js'

const WARM = 0xffc084, PALE = 0xffd6a8, GREEN = 0xc8ffd8

export const mood = {
  word: 'tending', map: 'ridge',
  fill: [0.072, 0.215, 0.165], floor: [0.0008, 0.0024, 0.0019], litFill: [0.34, 0.36, 0.28], fog: 0x0c201c, litFog: 0x17251c, density: .024,
  rim: 0x8fe0b4, tint: 0x9fd8b4,
  lamps: [
    [-36.5, 2.9, 21.4, 1.2, 10, GREEN],
    [-37.9, 2.7, 19.2, .9, 6, GREEN],
    [-37.9, 2.7, 23.6, .9, 6, GREEN],
    // A bulkhead lamp on the works beside you.
    [-30, 3, 20.4, .25, 6, PALE, { post: true }],
    [-34.4, 3.0, 25, 1.3, 9, WARM, { wake: true }],
    [-34.4, 3.0, 19.6, 1, 8, WARM, { wake: true }],
  ],
  steam: [[-37.3, 2.6, 19.5, 1.3, .8, 1.3, .07, .2], [-36.8, 1.1, 23, 1.6, .9, 1.2, .08, .2]],
  // From inside, so the frame of the house lies in stripes across the street, the crew and your hands.
  spot: { at: [-39.2, 3.9, 21.4], to: [-29, .4, 22.4], colour: 0xb8ffcf, intensity: 180, angle: 1.15, penumbra: .5, distance: 32, decay: 1.5 },
  hands: { rim: 0x7fe0b0, rimDir: [-.6, .3, -.75], fill: 0x123a2c, fillLevel: .3 },
}

const NEAR = -37.15, FAR = -41, Z0 = 16, Z1 = 27, SILL = 1.15, EAVE = 4.4, RIDGE = 6.6
// The curved roof in three facets on each side, from the street's eave over the ridge to the far one.
const ARCH = [[NEAR, EAVE], [-37.55, 5.52], [-38.25, 6.3], [(NEAR + FAR)/2, RIDGE], [-39.9, 6.3], [-40.6, 5.52], [FAR, EAVE]]
const CANDLE = [-39.3, 1.55, 21.4]

// Her panes under the two men's lamps (plays/glass.js), eight of the near wall: column, row, how near a lamp
// is to it (0 to 1, fades by itself) and seconds since it was lost (above 0) or saved (below 0); 0 while nothing.
export const panes = new Float32Array(32)

// What grows inside, painted once as shadows: r the far bed (soft), g what presses the glass (sharp),
// b the orchids themselves. u runs along the house (z), v up from the sill to 5.6 m.
function garden(T, rand) {
  const W = 1024, H = 448, TALL = 4.5, PX = W/(Z1 - Z0), PY = H/TALL
  const layers = [new Float32Array(W*H), new Float32Array(W*H), new Float32Array(W*H)]
  // A convex or ragged outline, filled a row at a time with soft ends.
  function fill(layer, pts, a = 1) {
    let low = 1e9, high = -1e9
    for (const [, y] of pts) { low = Math.min(low, y); high = Math.max(high, y) }
    for (let y = Math.max(0, Math.floor(low)); y <= Math.min(H - 1, Math.ceil(high)); y++) {
      const xs = []
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length]
        if ((ay <= y + .5) !== (by <= y + .5)) xs.push(ax + (bx - ax)*(y + .5 - ay)/(by - ay))
      }
      xs.sort((p, q) => p - q)
      for (let i = 0; i + 1 < xs.length; i += 2) {
        for (let x = Math.max(0, Math.floor(xs[i])); x <= Math.min(W - 1, Math.floor(xs[i + 1])); x++) {
          const cover = Math.min(1, Math.min(x + 1, xs[i + 1]) - Math.max(x, xs[i])), k = y*W + x
          layer[k] = Math.max(layer[k], cover*a)
        }
      }
    }
  }
  // A blade from (x, y) in metres along angle, drooping under its own weight.
  function leaf(layer, x, y, angle, length, wide, droop, a = 1) {
    const left = [], right = []
    let px = x, py = y, dir = angle
    for (let i = 0; i <= 10; i++) {
      const t = i/10, w = wide*Math.pow(Math.sin(Math.PI*Math.min(.98, t*.86 + .1)), .8)*(1 - t*t*.35)*(i === 10 ? .05 : 1)
      const nx = -Math.sin(dir), ny = Math.cos(dir)
      left.push([(px + nx*w)*PX, (py + ny*w)*PY])
      right.unshift([(px - nx*w)*PX, (py - ny*w)*PY])
      px += Math.cos(dir)*length/10
      py += Math.sin(dir)*length/10
      dir -= droop*Math.sign(Math.cos(angle) || 1)*.16*t*2
    }
    fill(layer, [...left, ...right], a)
  }
  const stem = (layer, x0, y0, x1, y1, r) => fill(layer, [[(x0 - r)*PX, y0*PY], [(x0 + r)*PX, y0*PY], [(x1 + r*.5)*PX, y1*PY], [(x1 - r*.5)*PX, y1*PY]])
  const pot = (layer, x, y, r) => fill(layer, [[(x - r*.7)*PX, y*PY], [(x + r*.7)*PX, y*PY], [(x + r)*PX, (y + r*1.5)*PY], [(x - r)*PX, (y + r*1.5)*PY]])
  // A fern: fronds that arch out, each with its leaflets.
  function fern(layer, x, y, size, a) {
    for (let f = 0; f < 11; f++) {
      let dir = .25 + f/10*2.65 + (rand() - .5)*.3, px = x, py = y
      const len = size*(.6 + rand()*.6), bend = Math.sign(Math.cos(dir))*(.1 + rand()*.12)
      for (let i = 1; i <= 14; i++) {
        const qx = px + Math.cos(dir)*len/14, qy = py + Math.sin(dir)*len/14
        stem(layer, px, py, qx, qy, .007)
        const s = size*.24*(1 - i/18)
        for (const side of [1, -1]) leaf(layer, qx, qy, dir + side*1.15, s, s*.26, .3, a)
        px = qx; py = qy; dir -= bend
      }
    }
  }
  // A big-leafed plant on a cane: banana, philodendron.
  function broad(layer, x, y, tall, a) {
    stem(layer, x, y, x + (rand() - .5)*.3, y + tall*.75, .035)
    for (let i = 0; i < 7; i++) {
      const h = y + tall*(.2 + .09*i), side = i % 2 ? 1 : -1, angle = Math.PI/2 - side*(.5 + rand()*.75)
      const reach = .25 + rand()*.25, bx = x + Math.cos(angle)*reach, by = h + Math.sin(angle)*reach
      stem(layer, x, h, bx, by, .012)
      leaf(layer, bx, by, angle - side*.4, .55 + rand()*.5, .1 + rand()*.09, 1.1 + rand(), a)
    }
  }
  // Orchid: strap leaves at the pot, an arching stem, a row of blooms turned to the street.
  function orchid(layer, x, y, side) {
    pot(layer, x, y, .11)
    const top = y + .165
    for (let i = 0; i < 5; i++) leaf(layer, x, top, Math.PI*(.08 + .21*i), .32 + rand()*.2, .042, 1.6)
    let px = x, py = top, dir = Math.PI/2 - side*.15
    for (let i = 1; i <= 16; i++) {
      const qx = px + Math.cos(dir)*.062, qy = py + Math.sin(dir)*.062
      stem(layer, px, py, qx, qy, .006)
      px = qx; py = qy; dir -= side*(i > 6 ? .17 : .03)
      if (i > 8 && i % 2) {
        const r = .125 - (i - 8)*.005
        for (let k = 0; k < 5; k++) {
          const at = k*Math.PI*.4 + Math.PI/2
          leaf(layer, qx, qy - .02, at, r, r*.45, 0)
          leaf(layers[2], qx, qy - .02, at, r, r*.45, 0)
        }
      }
    }
  }
  const [far, close] = layers
  const u = z => z - Z0
  for (const [z, tall] of [[.7, 3.9], [2.4, 2.9], [3.9, 3.5], [7.4, 3.2], [8.6, 4.2], [10.4, 3.1]]) broad(far, z, 0, tall, 1)
  // palms, the biggest things in the house: their fronds stand up into the roof
  for (const [z, h] of [[2.1, 3.1], [6.9, 2.5], [9.6, 2.2]]) { stem(far, z, 0, z, h, .06); fern(far, z, h, 1.55, 1); fern(far, z + .1, h - .15, 1.3, 1) }
  for (let z = .3; z < 11; z += .65) fern(far, z + rand()*.4, .2 + rand()*1.1, .75 + rand()*.6, 1)
  // Vines and baskets down from the roof.
  for (let z = .5; z < 11; z += 1.35) {
    const drop = .7 + rand()*1.5, x = z + rand()*.5
    stem(far, x, 4.5 - drop, x, 4.5, .006)
    if (rand() < .5) fern(far, x, 4.5 - drop, .5, 1)
    else for (let i = 0; i < 14; i++) leaf(far, x + Math.sin(i)*.05, 4.45 - drop*i/14, (i % 2 ? -.2 : Math.PI + .2) - .3, .16, .055, .4)
  }
  broad(close, u(17.2), 0, 3.1, 1)
  broad(close, u(18.3), 0, 2.2, 1)
  fern(close, u(19.6), .35, 1.15, 1)
  fern(close, u(23.4), 2.6, .8, 1)
  stem(close, u(23.4), 2.6, u(23.4), 4.5, .012)
  broad(close, u(24.9), 0, 3.8, 1)
  fern(close, u(26.6), .2, .9, 1)
  // The staging along the glass, and her orchids on it.
  fill(close, [[0, .3*PY], [W, .3*PY], [W, .36*PY], [0, .36*PY]])
  let n = 0
  for (let z = .5; z < 10.8; z += .62) if (Math.abs(z - u(19)) > .5) orchid(close, z + (rand() - .5)*.2, .36, n++ % 3 ? 1 : -1)
  // The far bed is soft: it stands a metre back in wet air.
  const soft = (a, r) => {
    const out = new Float32Array(W*H)
    for (let y = 0; y < H; y++) { let s = 0; for (let x = -r; x < W; x++) { s += (x + r < W ? a[y*W + x + r] : 0) - (x - r - 1 >= 0 ? a[y*W + x - r - 1] : 0); if (x >= 0) out[y*W + x] = s/(2*r + 1) } }
    for (let x = 0; x < W; x++) { let s = 0; for (let y = -r; y < H; y++) { s += (y + r < H ? out[(y + r)*W + x] : 0) - (y - r - 1 >= 0 ? out[(y - r - 1)*W + x] : 0); if (y >= 0) a[y*W + x] = s/(2*r + 1) } }
  }
  soft(far, 3); soft(far, 3)
  soft(close, 1)
  const data = new Uint8Array(W*H*4)
  for (let i = 0; i < W*H; i++) data.set([far[i]*255, close[i]*255, layers[2][i]*255, 255], i*4)
  const map = new T.DataTexture(data, W, H)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

const NOISE = `
float hash(vec2 p){ p = fract(p*vec2(234.34, 435.35)); p += dot(p, p + 34.23); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
`

// The fogged glass. Everything it shows is worked out from the one candle inside.
const GLASS_V = `
attribute vec2 face; varying vec2 vFace; varying vec3 world, n;
#include <fog_pars_vertex>
void main(){
  vFace = face;
  vec4 w = modelMatrix*vec4(position, 1.);
  world = w.xyz; n = normalize(mat3(modelMatrix)*normal);
  vec4 mvPosition = viewMatrix*w;
  gl_Position = projectionMatrix*mvPosition;
  #include <fog_vertex>
}`
const GLASS_F = NOISE + `
uniform sampler2D garden; uniform float time, woken, reveal; uniform vec4 burst; uniform vec3 burstAt, revealAt, candle;
uniform vec4 panes[8];
varying vec2 vFace; varying vec3 world, n;
#include <fog_pars_fragment>
vec2 onHouse(vec3 p){ return vec2((p.z - ${Z0.toFixed(1)})/${(Z1 - Z0).toFixed(1)}, (p.y - ${SILL})/4.5); }
// A pane a stone has gone through: a ragged opening, cracks out from it to the frame, and shards between them that
// each lean their own way and so catch the candle differently. px is a pixel in metres, so a crack never thins away.
// Returns how open it is here; line is the light on the cracks, facet the lean of this shard.
float broken(vec2 p, float seed, float age, float px, out float line, out float facet){
  vec2 c = vec2(.37, .55) + (vec2(hash(vec2(seed, 1.)), hash(vec2(seed, 2.))) - .5)*vec2(.34, .5);
  vec2 d = (p - c)*vec2(1.2, .92);
  float r = length(d), turn = atan(d.y, d.x)/6.2832 + .5;
  float count = 7. + floor(hash(vec2(seed, 3.))*5.);
  float a = turn + .034*sin(turn*12.566 + seed) + .022*sin(turn*25.13 + seed*2.3) + (noise(vec2(r*19., seed)) - .5)*.011/max(r, .12);
  float u = a*count, k = mod(floor(u), count), t = fract(u);
  float r0 = .27 + .27*hash(vec2(k, seed)), r1 = .27 + .27*hash(vec2(mod(k + 1., count), seed));
  float m = .25 + .5*hash(vec2(k, seed + 5.)), rm = (r0 + r1)*.5*(.45 + .95*hash(vec2(k, seed + 9.)));
  // one side of it gave way further than the other
  float side_ = (.72 + .38*hash(vec2(seed, 4.)))*(1. + .34*sin(turn*6.2832 + seed*5.));
  float open = (t < m ? mix(r0, rm, t/m) : mix(rm, r1, (t - m)/(1. - m)))*side_*min(1., age*9.);
  float ray = min(t, 1. - t)*6.2832*r/count;
  float chord = (max(r0, r1) + .04 + .14*hash(vec2(k, seed + 13.)))*cos(3.1416/count)/cos((t - .5)*6.2832/count);
  float far = chord + .1 + .13*hash(vec2(k, seed + 17.));
  float ringA = abs(r - chord) + step(hash(vec2(k, seed + 19.)), .3), ringB = abs(r - far) + step(hash(vec2(k, seed + 23.)), .6);
  float near_ = min(ray + step(.9, r*(.6 + hash(vec2(k, seed + 29.)))), min(ringA, ringB));
  float zone = step(chord, r) + step(far, r);
  facet = hash(vec2(k + zone*13., seed + 31.));
  float glint = hash(vec2(k*3. + zone + floor(r*9.), seed + 37.));
  float thin = clamp(.014/px, .6, 1.);
  line = (1. - smoothstep(px*.25, px*1.05, near_))*(.3 + .9*glint*glint)*(1. - .35*smoothstep(.35, .7, r))*thin;
  // the broken edge itself catches in places only: no line goes all the way round
  line += (1. - smoothstep(px*.25, px*1.1, abs(r - open)))*smoothstep(.62, .9, noise(vec2(turn*9., seed)))*.6;
  line *= step(r, age*4.);
  return 1. - smoothstep(open - px*.7, open + px*.7, r);
}
// Where a line from the candle through this pane crosses a flat bed of leaves, or where the eye's own does.
float limb(vec2 p, vec2 a, vec2 b, float r){ vec2 pa = p - a, ba = b - a; return length(pa - ba*clamp(dot(pa, ba)/dot(ba, ba), 0., 1.)) - r; }
void main(){
  float side = step(world.x, ${((NEAR + FAR)/2).toFixed(2)});
  vec3 view = normalize(world - cameraPosition);
  // Condensation: thick at the foot of each pane, run through by drips.
  vec2 f = vFace;
  float fogged = noise(f*vec2(1.7, 1.1))*.55 + noise(f*5.3)*.3 + noise(f*17.)*.15;
  float lane = floor(f.x*23.), r = hash(vec2(lane, 3.));
  float wob = (noise(vec2(f.y*3., lane)) - .5)*.55;
  float across = abs(fract(f.x*23.) - .5 - wob);
  float head = fract(r*7. + time*(.012 + .02*r));
  float drop = step(.45, r);
  float run = drop*smoothstep(.16, .05, across)*smoothstep(0., .05, fract(f.y/5.6 - 1. + head))*(1. - smoothstep(.25, .6, fract(f.y/5.6 - 1. + head)));
  float bead = drop*smoothstep(.3, .1, length(vec2(across, (fract(f.y/5.6 - 1. + head) - .015)*24.)));
  vec2 cell = f*38.; vec2 ci = floor(cell);
  float dew = smoothstep(.3, .1, length(fract(cell) - .5 - (vec2(hash(ci), hash(ci + 9.)) - .5)*.8))*step(.8, hash(ci + 4.))*hash(ci + 2.);
  // Clear glass shows sharper shapes; fogged glass smears them.
  float clear = clamp(run + bead + .25*(1. - smoothstep(.35, .65, fogged)), 0., 1.);
  vec2 jog = vec2(noise(f*31.) - .5, noise(f*31. + 7.) - .5)*.006*(1. - clear) + vec2(bead*.004, bead*-.012);
  // the far bed, thrown outwards by the candle
  vec3 through = world - candle;
  float toBed = clamp(1.15/max(abs(through.x), .3), .3, 1.);
  float shadow = texture2D(garden, onHouse(candle + through*toBed) + jog, -.3).r;
  // what stands against the glass, seen behind it from where you are
  vec3 behind = world + view*(.22/max(abs(view.x), .25));
  vec4 near_ = texture2D(garden, onHouse(behind) + jog, -.6 + 1.3*(1. - clear)*fogged);
  // Mrs Han, between the candle and the glass, going from pot to pot.
  vec3 han = candle + through*clamp(.9/max(abs(through.x), .3), .2, 1.);
  float step_ = sin(time*.11);
  vec2 h = vec2(han.z - (21.9 + 1.5*step_), han.y - ${SILL} + .45);
  h.x += h.y*.1*sin(time*.37);
  float reach = .16*sin(time*.53) + .1;
  float body = limb(h, vec2(0., .5), vec2(.02, 1.1), .2);
  body = min(body, length(h - vec2(-.07, 1.45)) - .14);
  body = min(body, length(h - vec2(.04, 1.53)) - .09);
  body = min(body, limb(h, vec2(-.08, 1.15), vec2(-.42, .9 + reach*.3), .06));
  body = min(body, limb(h, vec2(-.42, .9 + reach*.3), vec2(-.62 - reach, 1.0 + reach), .045));
  float woman = (1. - smoothstep(-.03, .07 + .06*fogged, body))*(1. - side*.6);

  // one candle in wet air: brightest behind the pane nearest it, gone to bottle green at the far ends
  float d = length((world - candle)*vec3(.25, 1., .72));
  float flick = 1. + .06*sin(time*11.)*sin(time*4.3) + .03*sin(time*23.);
  float light = (.14 + 1.9/(1. + d*d*.2))*flick*mix(1., 1.4, woken);
  vec3 glass = mix(vec3(.01, .085, .06), vec3(.07, .56, .24), clamp(light, 0., 1.));
  glass = mix(glass, vec3(.6, 1., .5), clamp(light - .9, 0., 1.)*.5);
  vec3 colour = glass*light*(.72 + .5*fogged);
  colour *= 1. - .84*smoothstep(.0, .65, shadow)*(1. - .3*woman);
  float press = near_.g;
  colour *= 1. - .93*press*(.75 + .25*clear);
  colour *= 1. - .8*woman*(1. - .4*fogged);
  // Glass that has run clear is darker than the fog round it; beads catch a point of light.
  colour *= 1. - .3*run;
  colour += glass*(bead*.9 + dew*.22*(1. - run))*light;
  // the candle itself: a flame, and the warm ball of mist round it that everything else is lit from
  float ray = length(cross(candle - cameraPosition, view));
  float flame = length(cross(candle - cameraPosition, view)*vec3(1., .5, 1.));
  vec3 fire = (vec3(3.4, 2.1, .8)*exp(-flame*flame*160.) + vec3(.9, .5, .13)*exp(-ray*ray*3.) + vec3(.26, .22, .03)*exp(-ray*ray*.4))*flick*(1. - side)*mix(1., 1.6, woken);
  colour += fire*(1. - .55*press);
  // grime in the corners and lime along the foot
  vec2 pane = vec2(fract(f.x/.7333), fract(f.y/1.1));
  vec2 edge = min(pane, 1. - pane)*vec2(.7333, 1.1);
  float crust = smoothstep(.13, .0, min(edge.x, edge.y) - .09*noise(f*9.) + .02);
  float rime = crust*(.35 + .65*noise(f*47.))*(.4 + .6*smoothstep(.6, 0., pane.y));
  colour = mix(colour, vec3(.11, .2, .17)*(.35 + light*.7), rime*.75);
  // a few panes are boarded with sacking, one is cracked
  vec2 which = floor(vec2(f.x/.7333, f.y/1.1));
  float lost = step(.93, hash(which + side*17. + 2.));
  colour *= 1. - .72*lost*(.8 + .2*noise(f*vec2(40., 6.)));
  // Your light: the frost flares, and for a moment the colours of what lives inside come through.
  float reachB = 1. - smoothstep(burst.w*.6, max(burst.w, .01) + .5, distance(burstAt, world));
  // it stays a few seconds after the light has gone, as the glass holds it
  float hit = max(clamp(dot(burst.rgb, vec3(.5)), 0., 1.)*reachB, reveal*(1. - smoothstep(15., 24., distance(revealAt, world))));
  vec3 white = mix(vec3(1., .72, .5), normalize(burst.rgb + 1e-4)*1.7, clamp(dot(burst.rgb, vec3(2.)), 0., 1.))*1.15;
  float leaves = max(shadow, press);
  float tint = noise(f*vec2(3.1, 2.3) + 11.);
  vec3 alive = vec3(.1, .15, .125)*(.6 + .8*fogged);
  alive = mix(alive, mix(vec3(.012, .085, .03), vec3(.07, .17, .02), tint), smoothstep(.05, .6, shadow));
  alive = mix(alive, mix(vec3(.05, .26, .035), vec3(.34, .5, .05), smoothstep(.3, .75, tint)), press);
  alive = mix(alive, mix(vec3(1., .12, .42), vec3(1., .8, .74), step(.62, noise(f*1.3))), smoothstep(.04, .3, near_.b));
  alive = mix(alive, vec3(.035, .02, .015), woman*.8);
  colour = mix(colour, alive*white*(.28 + .55*min(light, 1.)), hit*.85);
  colour += white*hit*(rime*.7 + dew*.5 + bead);
  // a sheen where the eye grazes it
  float graze = pow(1. - abs(dot(view, normalize(n))), 4.);
  colour += vec3(.03, .08, .07)*graze;
  float solid = clamp(.95 - .25*clear + rime + .5*press + .4*woman + lost, 0., 1.);
  if (world.x > ${(NEAR - .2).toFixed(2)} && world.y < ${EAVE.toFixed(2)} && abs(n.x) > .9) {
    vec2 id = floor(vec2(f.x/.7333, f.y/1.1)), p = f - id*vec2(.7333, 1.1);
    float px = max(length(vec2(dFdx(f.x), dFdy(f.x))), .002);
    for (int i = 0; i < 8; i++) {
      vec4 s = panes[i];
      // Saved: your light stays in it. A pool of it, brightest low in the middle, the leaves behind dark against it,
      // the lead of the frame catching it, and some spilling onto the panes around so it reads as light, not paint.
      if (s.w < 0.) {
        float kept = -s.w, on = min(1., kept*8.);
        vec2 from = f - (s.xy + vec2(.5, .45))*vec2(.7333, 1.1);
        colour += vec3(.2, .09, .01)*exp(-dot(from, from)*3.)*on;
        if (s.x != id.x || s.y != id.y) continue;
        vec2 q = (p - vec2(.37, .42))*vec2(1.5, 1.);
        float rim = min(min(p.x, .7333 - p.x), min(p.y, 1.1 - p.y));
        vec3 gold = mix(vec3(1.05, .3, .01), vec3(5., 2.7, .7), exp(-dot(q, q)*6.))*(.85 + .3*fogged);
        gold *= (1. - .72*smoothstep(.1, .65, shadow))*(1. - .85*press);
        gold += vec3(1., .82, .5)*(bead + dew*.6)*.7 + vec3(4., 2.6, .9)*(1. - smoothstep(.02, .065, rim));
        gold += vec3(6., 5., 3.2)*exp(-kept*2.5);
        colour = mix(colour, gold, on);
        solid = max(solid, .97);
        continue;
      }
      if (s.x != id.x || s.y != id.y) continue;
      // A lamp on its way: its flame swells in this pane and its bars turn orange.
      float near_ = s.z*(.78 + .22*sin(time*10.));
      vec3 warm = vec3(1., .4, .07);
      vec2 g = (p - vec2(.37, .57))*vec2(1.5, 1.);
      float edge = min(min(p.x, .7333 - p.x), min(p.y, 1.1 - p.y));
      colour = mix(colour, warm*(.16 + .24*fogged), near_*.8);
      colour += warm*near_*(1.5*exp(-dot(g, g)*14.) + .9*(1. - smoothstep(.015, .1, edge)) + (bead + dew)*.8);
      if (s.w <= 0.) continue;
      float line, facet;
      float open = broken(p, id.x*7.13 + id.y*3.7, s.w, px, line, facet);
      vec3 shard = colour*(.2 + 1.3*facet*facet) + vec3(.07, .17, .14)*smoothstep(.75, 1., facet)*light;
      // through the hole there is no fog on anything: the same house, only dimmer without the frost to scatter
      // the candle, and the leaves behind it sharp at their own depth, sliding past the frame as you move
      vec3 deeper = world + view*(.75/max(abs(view.x), .25));
      vec4 bed = texture2D(garden, onHouse(deeper), -1.5);
      vec3 back_ = world + view*(1.9/max(abs(view.x), .25));
      float farLeaf = texture2D(garden, onHouse(back_) + vec2(.21, .04), -1.).r;
      float grain = noise(f*61.)*.6 + noise(f*23.)*.4;
      vec3 inside = colour*(.3 + .16*grain);
      inside *= 1. - .55*smoothstep(.1, .6, farLeaf);
      inside = mix(inside, vec3(.004, .016, .008)*(.6 + light), smoothstep(.15, .55, bed.g)*.9);
      inside = mix(inside, vec3(.3, .06, .13)*(.3 + .4*light), smoothstep(.15, .45, bed.b)*.6);
      // the glass has thickness and the bars stand in front: shade under the top of the opening
      inside *= (.4 + .6*smoothstep(0., .25, min(1.1 - p.y, min(p.x, .7333 - p.x) + .08)))*.5;
      colour = mix(shard, inside, open);
      colour += vec3(.55, 1., .85)*line*(.45 + .4*min(light, 1.4))*(1. - open);
      colour += vec3(.9, 1., .95)*exp(-s.w*7.)*(.5 + line*(1. - open));
      solid = mix(solid, 1., max(open, min(line, 1.)));
    }
  }
  gl_FragColor = vec4(colour, mix(solid, solid*.8, side));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`

// Sleet that hardly falls, lit by the house: points in a box in front of the glass.
const SLEET_V = `
attribute float seed; uniform float time, woken; uniform vec4 burst; uniform vec3 burstAt; varying float bright; varying vec3 tone;
void main(){
  vec3 p = position;
  p.y = mod(position.y - time*(.55 + .4*seed), 6.5);
  p.x += sin(time*.7 + seed*40.)*.18 - p.y*.06;
  p.z += sin(time*.53 + seed*23.)*.2;
  vec4 mv = viewMatrix*vec4(p, 1.);
  gl_Position = projectionMatrix*mv;
  float near_ = 1./(1. + .1*dot(p - vec3(-36.5, 3., 21.5), p - vec3(-36.5, 3., 21.5)));
  float hit = clamp(dot(burst.rgb, vec3(.5)), 0., 1.)*(1. - smoothstep(burst.w*.6, max(burst.w, .01), distance(burstAt, p)));
  tone = mix(vec3(.45, .85, .65), normalize(burst.rgb + 1e-4)*1.7, min(1., hit*2.));
  bright = (.035 + near_*.45 + hit*1.4)*smoothstep(.5, 2., -mv.z);
  gl_PointSize = clamp((1.2 + 1.6*seed)*9./max(-mv.z, .5), 1., 3.5);
}`
const SLEET_F = `
varying float bright; varying vec3 tone;
void main(){
  float d = length(gl_PointCoord - .5)*2.;
  gl_FragColor = vec4(tone*bright*max(0., 1. - d*d), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

// Things that open one after another and then stay: one draw. items: { at, delay, colour, size: [x,y,z], quat }.
function grow(T, name, items, shape) {
  const mesh = new T.InstancedMesh(shape, new T.MeshBasicMaterial({ vertexColors: !!shape.attributes.color, side: T.DoubleSide, fog: false }), items.length)
  mesh.name = 'finale ' + name
  mesh.frustumCulled = false
  const m = new T.Matrix4(), at = new T.Vector3(), size = new T.Vector3(), c = new T.Color(), none = new T.Matrix4().makeScale(0, 0, 0)
  items.forEach((item, i) => { mesh.setMatrixAt(i, none); mesh.setColorAt(i, c.setRGB(0, 0, 0)) })
  const full = Math.max(...items.map(item => item.delay)) + .7
  let last = 0
  function update(t) {
    if (t === last || t > full && last > full) return
    last = t
    items.forEach((item, i) => {
      const k = Math.max(0, Math.min(1, (t - item.delay)/.6)), open = k*k*(3 - 2*k)
      mesh.setMatrixAt(i, k ? m.compose(at.set(...item.at), item.quat, size.set(...item.size).multiplyScalar(.3 + .7*open)) : none)
      mesh.setColorAt(i, c.setRGB(...item.colour).multiplyScalar(open))
    })
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true
  }
  return { mesh, update }
}

// A flat-shaded shape from triangles of [x, y, z, r, g, b] corners.
function shaded(T, triangles) {
  const g = new T.BufferGeometry(), v = triangles.flat()
  g.setAttribute('position', new T.Float32BufferAttribute(v.flatMap(p => p.slice(0, 3)), 3))
  g.setAttribute('color', new T.Float32BufferAttribute(v.flatMap(p => p.slice(3)), 3))
  return g
}

function orchids(T, rand) {
  const eye = new T.Vector3(-21.8, 1.55, 12), o = new T.Object3D()
  const blooms = [], leaves = [], vine = [], lanterns = []
  // paper lanterns first: everything else is lit by where they hang
  /** @type {[number[], number[], number, number[], number][]} from, to, sag, lanterns along it, clumps */
  const swags = [
    [[-16.55, 3.95, 10.85], [-19.9, 4.2, 17.55], .75, [.2, .52, .84], 24],
    [[-16.5, 3.4, 11.1], [-17.3, 3.7, 17.55], .5, [.36, .7], 18],
    [[-16.45, 5.2, 10.8], [-16.45, 4.9, 17.6], .7, [.28, .74], 17],
    [[-14, 3.2, 11], [-14.4, 3.2, 17.5], .55, [.3, .62], 15],
    [[-19.6, 4.7, 17.55], [-16.45, 5.7, 14.2], .4, [.45], 9],
  ]
  const along = (/** @type {typeof swags[number]} */ [a, b, drop], u) => [a[0] + (b[0] - a[0])*u, a[1] + (b[1] - a[1])*u - drop*4*u*(1 - u), a[2] + (b[2] - a[2])*u]
  for (const s of swags) for (const u of s[3]) {
    const p = along(s, u), long = .12 + rand()*.3
    lanterns.push({ at: [p[0], p[1] - long - .2, p[2]], hang: p, scale: .72 + rand()*.42, delay: 0 })
  }
  const when = p => .2 + Math.max(0, eye.distanceTo(o.position.set(p[0], p[1], p[2])) - 4.5)*.4 + rand()*.25
  // candlelight from the nearest lanterns, and a little of the green night
  const lit = (p, tone) => {
    let warm = 0
    for (const l of lanterns) warm += 1.25/(1 + ((p[0] - l.at[0])**2 + (p[1] - l.at[1])**2 + (p[2] - l.at[2])**2)/.3)
    warm = Math.min(1, warm)
    return [tone[0]*(.035 + warm), tone[1]*(.06 + warm*.72), tone[2]*(.075 + warm*.5)]
  }
  const turned = (p, spread, roll = rand()*6.3) => {
    o.position.set(p[0], p[1], p[2])
    o.lookAt(eye)
    o.rotateY((rand() - .5)*spread); o.rotateX((rand() - .5)*spread); o.rotateZ(roll)
    return o.quaternion.clone()
  }
  const TONES = [[.95, .36, .55], [.92, .8, .7], [.5, .1, .42], [.9, .22, .36], [.95, .62, .66]]
  // a spray: a few blooms of one kind close together, leaves through and behind them
  const clump = (c, radius, count, delay, tone) => {
    const near = (k, back = 0) => {
      const a = rand()*6.3, b = Math.acos(2*rand() - 1), r = radius*Math.cbrt(rand())*k
      return [c[0] + Math.sin(b)*Math.cos(a)*r + back, c[1] + Math.cos(b)*r*.75, c[2] + Math.sin(b)*Math.sin(a)*r]
    }
    for (let i = 0; i < Math.round(count*1.35); i++) {
      const p = near(1), own = .8 + rand()*.35, size = .7 + rand()*.6
      blooms.push({ at: p, delay: delay + rand()*.35, colour: lit(p, TONES[tone]).map(v => v*own), size: [size, size, size], quat: turned(p, 1.7, rand()*1.2 - .6) })
    }
    for (let i = 0; i < count*1.3; i++) {
      const p = near(1.5, .05), size = .65 + rand()*.75, green = rand()
      leaves.push({ at: p, delay: delay - .1 + rand()*.2, colour: lit(p, [.07 + green*.07, .17 + green*.08, .06]), size: [size, size, size], quat: turned(p, 2.2, 1.6 + rand()*3.1) })
    }
  }
  // a stem from a to b
  const cord = (a, b, delay, tone = [.16, .13, .06], thick = 1) => {
    const mid = [(a[0] + b[0])/2, (a[1] + b[1])/2, (a[2] + b[2])/2]
    o.position.set(...mid)
    o.lookAt(...b)
    vine.push({ at: mid, delay, colour: lit(mid, tone), size: [thick, thick, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])*1.08], quat: o.quaternion.clone() })
  }
  // a run of vine through the points f(0..1): its stem, its sprays, and tendrils that drop from it
  const run = (f, steps, clumps, { radius = .15, count = 7, trail = .3, long = .6 } = {}) => {
    const wander = u => { const p = f(u); return [p[0] + Math.sin(u*37)*.03, p[1] + Math.sin(u*53)*.045, p[2] + Math.cos(u*29)*.03] }
    for (let i = 0; i < steps; i++) {
      const a = wander(i/steps), b = wander((i + 1)/steps)
      cord(a, b, when(a) - .2)
      cord(f(i/steps), f((i + 1)/steps), when(a) - .25, [.06, .05, .03], .5)
    }
    for (let i = 0; i < clumps; i++) {
      const u = (i + .2 + rand()*.6)/clumps, p = f(u), delay = when(p), tone = [0, 0, 1, 1, 4, 2, 3][Math.floor(rand()*7)]
      clump([p[0], p[1] - radius*.4*rand(), p[2]], radius*(.6 + rand()*.8), Math.round(count*(.35 + rand())), delay, tone)
      if (rand() < trail) {
        let q = [p[0], p[1], p[2]]
        const length = long*(.35 + rand())
        for (let d = 0; d < length; d += .14) {
          const r = [q[0] + (rand() - .5)*.07, q[1] - .14, q[2] + (rand() - .5)*.07]
          cord(q, r, delay + d*.5, [.13, .12, .06], .55)
          clump(r, .055 + .03*(1 - d/length), rand() < .65 ? 2 : 1, delay + d*.5 + .1, tone)
          q = r
        }
      }
    }
  }
  for (const s of swags) run(u => along(s, u), 20, s[4], { trail: .32 })
  // under the lintels: along the tea house front and along the foot of the bridge
  run(u => [-20.35 + 3.7*u, 3.22 + .12*Math.sin(u*9), 17.4], 20, 24, { radius: .17, count: 8, trail: .3, long: .55 })
  run(u => [-16.42, 3.32 + .08*Math.sin(u*14), 10.9 + 6.6*u], 24, 27, { radius: .15, trail: .4, long: .9 })
  // climbers from the foot of the walls, thin below and heavy where they reach the lintel
  for (const [x, z, top, lean] of [[-20.3, 17.4, 3.2, .1], [-16.85, 17.4, 3.3, -.25], [-16.45, 10.95, 3.3, .2]]) {
    const f = u => [x + lean*u + .13*Math.sin(u*11 + x), .1 + (top - .1)*u, z + (z < 14 ? .12*Math.sin(u*7) : 0)]
    run(f, 18, 7, { radius: .1, count: 4, trail: 0 })
    run(u => f(.62 + .38*u), 6, 5, { radius: .2, count: 8, trail: .3, long: .5 })
  }
  for (const l of lanterns) {
    l.delay = when(l.at) + .2
    cord(l.hang, [l.at[0], l.at[1] + .23*l.scale, l.at[2]], l.delay - .2, [.05, .04, .03], .45)
  }

  // one five-petalled orchid, 9 cm across: cupped, darker to its throat, one side of each petal in its own shade
  const petal = (angle, long, wide, lift, shade) => {
    const c = Math.cos(angle), s = Math.sin(angle)
    const at = (x, y, z, k) => [x*c - y*s, x*s + y*c, z, ...shade.map(v => v*k)]
    const base = at(0, 0, 0, .34), left = at(-wide, long*.58, lift*.6, 1), right = at(wide, long*.58, lift*.6, .66), vein = at(0, long*.55, lift*.25, .82), tip = at(0, long, lift, 1.06)
    return [[base, right, vein], [base, vein, left], [vein, right, tip], [vein, tip, left]]
  }
  const flower = shaded(T, [
    ...petal(0, .046, .013, .014, [.9, .9, .92]), ...petal(2.2, .044, .012, .008, [.86, .84, .88]), ...petal(-2.2, .044, .012, .008, [.95, .92, .95]),
    ...petal(1.15, .045, .026, .012, [1, 1, 1]), ...petal(-1.15, .045, .026, .012, [1, .97, .98]),
    ...petal(3.14, .028, .017, .02, [1.35, .62, .45]),
    [[-.008, -.004, .014, 1.6, 1.3, .2], [.008, -.004, .014, 1.6, 1.3, .2], [0, .01, .016, 1.3, .9, .2]],
  ])
  const leaf = (() => {
    const base = [0, 0, 0, .5, .55, .5], left = [-.029, .048, .011, 1.1, 1.1, 1], right = [.029, .048, .011, .55, .6, .55], mid = [0, .052, 0, .85, .95, .7], tip = [0, .12, -.014, 1, 1, .9]
    return shaded(T, [[base, right, mid], [base, mid, left], [mid, right, tip], [mid, tip, left]])
  })()
  // a ribbed paper lantern: bright round its belly, black wooden rims, a red tassel
  const paper = (() => {
    const out = []
    const part = (g, colour) => {
      const flat = g.toNonIndexed(), p = flat.attributes.position
      for (let i = 0; i < p.count; i += 3) out.push([0, 1, 2].map(k => {
        const x = p.getX(i + k), y = p.getY(i + k), z = p.getZ(i + k)
        return [x, y, z, ...colour(x, y, z)]
      }))
    }
    part(new T.SphereGeometry(.15, 18, 16).scale(1, 1.25, 1), (x, y, z) => {
      const h = y/.19, rib = Math.round(y/.023) % 2 ? .66 : 1, gore = .86 + .14*Math.abs(Math.sin(Math.atan2(z, x)*6))
      const k = Math.max(.14, 1.2 - 1.05*h*h)*rib*gore
      return [k, k*(1 - .3*h*h), k*(1 - .55*h*h)]
    })
    for (const y of [.19, -.19]) part(new T.CylinderGeometry(.068, .068, .034, 12).translate(0, y, 0), () => [.012, .008, .006])
    part(new T.CylinderGeometry(.009, .022, .11, 6).translate(0, -.265, 0), () => [.28, .02, .015])
    return shaded(T, out)
  })()
  const parts = [
    grow(T, 'orchid vines', vine, new T.CylinderGeometry(.008, .008, 1, 4, 1, true).rotateX(Math.PI/2)),
    grow(T, 'orchid leaves', leaves, leaf),
    grow(T, 'orchid blooms', blooms, flower),
    glints(T, 'orchid lanterns', lanterns.map(l => ({ at: l.at, scale: l.scale, delay: l.delay, colour: [1.05, .34, .07] })), { shape: paper }),
  ]
  // and their light lying on the fronts, the bridge and the wet setts
  for (const [at, turn, size] of [
    [[-18.4, 2.7, 17.45], [0, Math.PI, 0], [5, 3.6]],
    [[-16.43, 4, 14.2], [0, -Math.PI/2, 0], [7.5, 3.4]],
    [[-18, .03, 14.2], [-Math.PI/2, 0, 0], [5, 7]],
  ]) {
    const wash = pool(T, { at, turn, size, colour: [.11, .05, .016], from: 1, over: 2.5 })
    parts.push({ mesh: wash.mesh, update: wash.update })
  }
  return parts
}

export function build({ T, add, box, rod, glow, rand, group, card, uniforms }) {
  const ball = (r, x, y, z, detail = 0) => new T.IcosahedronGeometry(r, detail).translate(x, y, z)
  const mid = (NEAR + FAR)/2, iron = 0x1a2a22

  // ---- the house: a brick foot, cast iron, three facets of roof ----
  for (const x of [NEAR, FAR]) {
    box('brick', x, SILL/2, (Z0 + Z1)/2, .2, SILL, Z1 - Z0, 0x6a5a50)
    box('concrete', x + .03, SILL + .03, (Z0 + Z1)/2, .3, .1, Z1 - Z0 + .2, 0x74847a, .03)
  }
  for (const z of [Z0, Z1]) box('brick', mid, SILL/2, z, NEAR - FAR, SILL, .2, 0x6a5a50)
  const bay = (Z1 - Z0)/15
  for (let i = 0; i <= 15; i++) {
    const z = Z0 + i*bay, main = i % 5 === 0
    for (const x of [NEAR, FAR]) box('planks', x, (SILL + EAVE)/2, z, main ? .13 : .06, EAVE - SILL, main ? .13 : .05, iron, .012)
    for (let k = 0; k < ARCH.length - 1; k++) rod('planks', [ARCH[k][0], ARCH[k][1], z], [ARCH[k + 1][0], ARCH[k + 1][1], z], main ? .05 : .026, iron, 4)
  }
  for (const x of [NEAR, FAR]) {
    for (const [y, h] of [[SILL + .12, .09], [2.25, .045], [3.35, .045], [EAVE, .16]]) box('planks', x + (x === NEAR ? .02 : -.02), y, (Z0 + Z1)/2, .09, h, Z1 - Z0 + .1, iron, .01)
    // gutter, brackets and the scrolls of cast iron under it
    rod('iron', [x + .1, EAVE + .11, Z0 - .1], [x + .1, EAVE + .11, Z1 + .1], .06, 0x2a3a32, 8)
  }
  for (let i = 0; i < 15; i++) {
    const z = Z0 + (i + .5)*bay
    add('trim', new T.TorusGeometry(bay*.44, .014, 4, 12, Math.PI).rotateY(Math.PI/2).translate(NEAR + .04, EAVE - bay*.44 - .08, z), 0x22342a)
    for (const s of [-1, 1]) add('trim', new T.TorusGeometry(.085, .011, 4, 10).rotateY(Math.PI/2).translate(NEAR + .04, EAVE - .19, z + s*(bay*.5 - .11)), 0x22342a)
  }
  for (const [x, y] of [ARCH[1], ARCH[2], ARCH[4], ARCH[5]]) rod('planks', [x, y, Z0], [x, y, Z1], .024, iron, 4)
  box('planks', mid, RIDGE + .04, (Z0 + Z1)/2, .14, .14, Z1 - Z0 + .2, iron, .02)
  // cresting and two finials on the ridge
  for (let z = Z0 + .2; z < Z1; z += .28) {
    rod('trim', [mid, RIDGE + .1, z], [mid, RIDGE + .32, z], .012, 0x22342a, 4)
    add('trim', new T.TorusGeometry(.07, .01, 4, 8).rotateY(Math.PI/2).translate(mid, RIDGE + .19, z + .14), 0x22342a)
  }
  for (const z of [Z0, Z1]) {
    rod('trim', [mid, RIDGE, z], [mid, RIDGE + 1, z], .03, 0x22342a, 6)
    add('trim', ball(.11, mid, RIDGE + .62, z, 1), 0x2a3a32)
    for (let x = FAR; x <= NEAR + .01; x += (NEAR - FAR)/5) rod('planks', [x, SILL, z], [x, Math.min(RIDGE, EAVE + (RIDGE - EAVE)*1.25*Math.sin(Math.PI*(x - FAR)/(NEAR - FAR))), z], .03, iron, 4)
    box('planks', mid, EAVE, z, NEAR - FAR, .1, .1, iron)
    box('planks', mid, 2.25, z, NEAR - FAR, .05, .06, iron)
  }
  // downpipes with their brackets
  for (const z of [Z0 - .14, Z1 + .14]) {
    rod('iron', [NEAR + .14, EAVE + .1, z], [NEAR + .14, .1, z], .05, 0x24322c, 8)
    for (const y of [1.3, 2.6, 3.9]) box('iron', NEAR + .1, y, z, .14, .05, .14, 0x2a3a32)
  }

  // ---- the panes, the far side first so the near side lies over it ----
  const at = [], face = [], normal = []
  function quad(a, b, c, d, fa, fb, fc, fd, n) {
    for (const [p, f] of [[a, fa], [b, fb], [c, fc], [a, fa], [c, fc], [d, fd]]) { at.push(...p); face.push(...f); normal.push(...n) }
  }
  const wall = (x, nx) => quad([x, SILL, Z1], [x, SILL, Z0], [x, EAVE, Z0], [x, EAVE, Z1], [Z1 - Z0, 0], [0, 0], [0, EAVE - SILL], [Z1 - Z0, EAVE - SILL], [nx, 0, 0])
  function roof(k) {
    const [ax, ay] = ARCH[k], [bx, by] = ARCH[k + 1], len = Math.hypot(bx - ax, by - ay)
    let up = EAVE - SILL
    for (let i = 0; i < (k < 3 ? k : 5 - k); i++) up += Math.hypot(ARCH[i + 1][0] - ARCH[i][0], ARCH[i + 1][1] - ARCH[i][1])
    const low = k < 3 ? [ax, ay] : [bx, by], high = k < 3 ? [bx, by] : [ax, ay]
    quad([low[0], low[1], Z1], [low[0], low[1], Z0], [high[0], high[1], Z0], [high[0], high[1], Z1], [Z1 - Z0, up], [0, up], [0, up + len], [Z1 - Z0, up + len], [(high[1] - low[1])/len*(k < 3 ? 1 : -1), Math.abs(high[0] - low[0])/len, 0])
  }
  wall(FAR, -1)
  for (const k of [5, 4, 3]) roof(k)
  for (const [z, nz] of [[Z0, -1], [Z1, 1]]) {
    const gable = [[NEAR, SILL], [FAR, SILL], ...ARCH.slice().reverse()]
    for (let i = 1; i < gable.length - 1; i++) {
      for (const j of [0, i, i + 1]) { at.push(gable[j][0], gable[j][1], z); face.push(gable[j][0] - FAR + 12, gable[j][1] - SILL); normal.push(0, 0, nz) }
    }
  }
  for (const k of [2, 1, 0]) roof(k)
  wall(NEAR, 1)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(at, 3))
  geometry.setAttribute('face', new T.Float32BufferAttribute(face, 2))
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  const map = garden(T, rand)
  panes.fill(0)
  const own = { panes: { value: panes }, woken: { value: 0 }, reveal: { value: 0 }, revealAt: { value: new T.Vector3() }, garden: { value: map }, candle: { value: new T.Vector3(...CANDLE) } }
  const glass = new T.Mesh(geometry, new T.ShaderMaterial({
    uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), ...own, time: uniforms.time, burst: uniforms.burst, burstAt: uniforms.burstAt },
    vertexShader: GLASS_V, fragmentShader: GLASS_F, transparent: true, depthWrite: false, side: T.DoubleSide, fog: true,
  }))
  glass.name = 'Orchid glass'
  group.add(glass)

  // ---- the lanterns over the walk: ribbed paper, dark pink until the Row's lamp is lit ----
  for (const z of [17.6, 27]) rod('planks', [-34.4, 0, z], [-34.4, 4.0, z], .05, 0x2a2620, 6)
  const string = t => [-34.4, 3.95 - .55*4*t*(1 - t), 17.6 + 9.4*t]
  for (let i = 0; i < 18; i++) rod('trim', string(i/18), string((i + 1)/18), .007, 0x56524a, 4)
  for (let i = 0; i < 9; i++) {
    // each on its own length of string; dead paper in the dark, not a pink disc
    const [x, y, z] = string((i + .5)/9), cy = y - .2 - .16*((i*7) % 5)/4
    rod('trim', [x, y, z], [x, cy + .17, z], .004, 0x56524a, 3)
    for (const h of [.17, -.17]) add('trim', new T.CylinderGeometry(.065, .065, .035, 10).translate(x, cy + h, z), 0x1c1612)
    for (const h of [-.1, -.035, .035, .1]) add('trim', new T.TorusGeometry(.149*Math.sqrt(1 - (h/.18)**2), .0045, 3, 16).rotateX(Math.PI/2).translate(x, cy + h, z), 0x2c1a1e)
    rod('trim', [x, cy - .18, z], [x, cy - .24, z], .008, 0x6a2838, 3)
    glow(new T.SphereGeometry(.15, 14, 10).scale(1, 1.15, 1).translate(x, cy, z), 'orchid-row', [.014, .006, .008], [1.5, .2, .48])
  }

  // Two lamps hung in the roof, and the bracket lamp on the street side.
  for (const z of [19.2, 23.6]) {
    rod('trim', [-37.9, 5.9, z], [-37.9, 2.82, z], .008, 0x3a3a34, 3)
    add('trim', new T.ConeGeometry(.19, .13, 10).translate(-37.9, 2.82, z), 0x444038)
    glow(ball(.06, -37.9, 2.7, z, 1), 'orchid-row', [.7, 1.1, .75], [3.6, 2.6, 1.5])
  }
  rod('trim', [NEAR, 3.12, 21.4], [-36.55, 3.12, 21.4], .02, 0x55605a, 4)
  add('trim', new T.ConeGeometry(.2, .14, 10).translate(-36.5, 3.02, 21.4), 0x444a40)
  glow(ball(.07, -36.5, 2.91, 21.4, 1), 'orchid-row', [1.6, 2.5, 1.8], [3.4, 2.4, 1.4])

  // ---- the raised bed near you: what the frost killed, and one that lived ----
  const bed = .59
  box('planks', -30.85, bed - .08, 28, .09, .2, 6, 0x2c2620, .02)
  for (const z of [25.05, 30.95]) box('planks', -33, bed - .08, z, 4.4, .2, .09, 0x2c2620, .02)
  for (let i = 0; i < 90; i++) {
    let x = -35 + rand()*3.9, z = 25.25 + rand()*5.4
    const tall = .16 + rand()*.34, lx = (rand() - .5)*.2, lz = (rand() - .5)*.2
    rod('trim', [x, bed, z], [x + lx, bed + tall, z + lz], .008, 0x15120e, 4)
    rod('trim', [x + lx, bed + tall, z + lz], [x + lx*2.4, bed + tall - .06 - rand()*.08, z + lz*2.4], .005, 0x15120e, 3)
    for (let k = 0; k < 2; k++) add('leaf', new T.SphereGeometry(1, 5, 3).scale(.016, .045 + rand()*.03, .008).rotateZ((rand() - .5)*2).rotateY(rand()*6)
      .translate(x + lx*(.5 + k*.6), bed + tall*(.45 + k*.3), z + lz*(.5 + k*.6)), 0x2a241a)
  }
  // the clods, and pale frost lying on them
  for (let i = 0; i < 160; i++) {
    const x = -35.1 + rand()*4.1, z = 25.2 + rand()*5.6
    add(i % 3 ? 'concrete' : 'trim', new T.IcosahedronGeometry(.03 + rand()*.05, 0).scale(1, .45, 1).translate(x, bed + .012, z), i % 3 ? 0x3a3630 : 0x8fa49a)
  }
  // The jam jar by the near corner of the bed, a candle stub beside it.
  const jx = -31.15, jz = 25.35
  rod('trim', [jx, bed, jz], [jx - .03, bed + .34, jz + .01], .007, 0x2f5a30, 4)
  for (let i = 0; i < 3; i++) add('leaf', new T.SphereGeometry(1, 7, 4).scale(.03, .012, .13).translate(0, 0, .11).rotateX(-.5).rotateY(i*2.1 + .4).translate(jx, bed + .13, jz), 0x3d6a3a)
  const petals = [[0, .36, 0, .052], [-.06, .30, .03, .04], [.01, .27, -.055, .032]]
  for (const [dx, dy, dz, r] of petals) {
    for (let k = 0; k < 5; k++) {
      const a = k*Math.PI*.4 + .25
      glow(new T.CircleGeometry(r*.6, 8).scale(1, .72, 1).rotateZ(a).translate(Math.cos(a)*r*.56, Math.sin(a)*r*.56, k*.0015).rotateY(Math.PI/2 - .3).translate(jx + dx, bed + dy, jz + dz), 'orchid-row', [.75, .12, .3], [1.2, .3, .55])
    }
    glow(ball(r*.17, jx + dx + .012, bed + dy, jz + dz), 'orchid-row', [1, .6, .1], [1.4, .9, .2])
  }
  add('glass', new T.CylinderGeometry(.075, .07, .2, 14, 1, true).translate(jx, bed + .1, jz), 0x9ac0b0)
  for (const h of [.19, .215]) add('trim', new T.TorusGeometry(.074, .006, 4, 16).rotateX(Math.PI/2).translate(jx, bed + h, jz), 0x7a8a80)
  add('leaf', new T.CylinderGeometry(.03, .034, .09, 10).translate(jx + .16, bed + .045, jz - .08), 0xd8ceb6)
  const flame = card({ at: [jx + .16, bed + .125, jz - .08], size: [.045, .1], colour: [6, 3, .9], additive: true, face: true })

  // ---- far: black water tanks on their stilts, seen through the green air ----
  for (const [x, z, r, h, legs] of [[-52, 9, 3.6, 6, 9], [-60, 33, 4.4, 7, 11], [-72, 17, 3, 5, 15], [-49, 40, 2.6, 4, 7]]) {
    add('iron', new T.CylinderGeometry(r, r, h, 20).translate(x, legs + h/2, z), 0x101c18)
    add('iron', new T.ConeGeometry(r*1.06, r*.45, 20).translate(x, legs + h + r*.22, z), 0x14221c)
    for (const y of [.3, h*.5, h - .3]) add('trim', new T.TorusGeometry(r + .04, .08, 4, 24).rotateX(Math.PI/2).translate(x, legs + y, z), 0x1a2a22)
    for (let i = 0; i < 6; i++) {
      const a = i*Math.PI/3
      rod('iron', [x + Math.cos(a)*r*.86, -.4, z + Math.sin(a)*r*.86], [x + Math.cos(a)*r*.8, legs, z + Math.sin(a)*r*.8], .14, 0x101a16, 5)
      rod('iron', [x + Math.cos(a)*r*.83, legs*.45, z + Math.sin(a)*r*.83], [x + Math.cos(a + Math.PI/3)*r*.8, legs*.9, z + Math.sin(a + Math.PI/3)*r*.8], .05, 0x101a16, 4)
    }
  }

  // ---- sleet, and a moth that wants the candle ----
  const flakes = new T.BufferGeometry(), where = [], seeds = []
  for (let i = 0; i < 520; i++) {
    where.push(-36.6 + rand()*10, rand()*6.5, 13 + rand()*18)
    seeds.push(rand())
  }
  flakes.setAttribute('position', new T.Float32BufferAttribute(where, 3))
  flakes.setAttribute('seed', new T.Float32BufferAttribute(seeds, 1))
  const sleet = new T.Points(flakes, new T.ShaderMaterial({
    uniforms: { time: uniforms.time, woken: own.woken, burst: uniforms.burst, burstAt: uniforms.burstAt },
    vertexShader: SLEET_V, fragmentShader: SLEET_F, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  }))
  sleet.name = 'Orchid sleet'
  sleet.frustumCulled = false
  sleet.userData.skipDeckReflection = true
  group.add(sleet)
  const moth = card({ at: [-37, 2.2, 21.2], size: [.07, .045], colour: [.9, 1, .7], face: true })
  moth.userData.skipDeckReflection = flame.userData.skipDeckReflection = true

  // Her ending: "look at my orchids". They have taken the lane: flowering vine swagged from house to house and
  // under the bridge, climbing the tea house front and trailing from the lintels, paper lanterns in it. Every
  // bloom is painted by how near a lantern hangs, and nothing is nearer your eye than four metres.
  const bloom = orchids(T, rand)
  for (const part of bloom) group.add(part.group || part.mesh)

  return {
    frame(dt, time, state) {
      const end = since('orchid-row', dt)
      for (let i = 0; i < 32; i += 4) { panes[i + 2] *= Math.exp(-dt*4); panes[i + 3] += Math.sign(panes[i + 3])*dt }
      for (const part of bloom) part.update(end)
      // (the flash reuses burst.at once the throw is over, so keep where it was)
      const thrown = Math.min(1, state.burst.k*2.5)
      own.reveal.value *= Math.exp(-dt*.7)
      if (thrown > own.reveal.value) { own.reveal.value = thrown; own.revealAt.value.copy(state.burst.at) }
      own.woken.value += ((state.woken ? 1 : 0) - own.woken.value)*Math.min(1, dt*.8)
      const t = time*1.7
      moth.position.set(NEAR + .09 + .05*Math.sin(t*3.1), 2.25 + .35*Math.sin(t) + .08*Math.sin(t*7), 21.3 + .45*Math.sin(t*.63 + 1) + .1*Math.cos(t*5))
      moth.scale.x = .35 + .65*Math.abs(Math.sin(time*31))
      const k = 1 + .14*Math.sin(time*13)*Math.sin(time*5.1)
      flame.scale.set(1, k, 1)
      if (state.spot && state.spot.intensity > 0) state.spot.intensity = mood.spot.intensity*(1 + .05*Math.sin(time*11)*Math.sin(time*4.3))*(state.woken ? 1.5 : 1)
    },
  }
}
