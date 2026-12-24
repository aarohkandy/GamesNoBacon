// Frostline's lamps and lit windows. Every entry here is a thing a player can see
// (ridge-interior.js models the fittings, ridge.js the windows), and nothing else
// lights the station but the sun and the baked sky (ridge-bounce.js).
//
// They are written into three.js's light chunk as constants rather than added as
// PointLights: a fragment only pays for the lamps near it, players and crates are
// lit by the same code as the walls, and each cover box throws a real shadow.
import * as THREE from 'three'
import { boxes } from '../shared/ridge.js'

const amber = [1, .63, .33], oil = [1, .72, .45], fire = [1, .42, .14], dusk = [.34, .5, .86]

// kind: 'pendant' hangs from the ceiling in an enamel shade, 'stove' is a barrel
// stove with an open firebox, 'window' and 'skylight' are the dusk coming in.
const pendant = (x, y, z, power = 14, range = 10, color = amber) => ({ kind: 'pendant', x, y, z, power, range, color })
const stove = (x, z, yaw) => ({ kind: 'stove', x, y: .62, z, yaw, power: 7, range: 5.5, color: fire })
const opening = (x, y, z, power = 3.2, range = 6.5) => ({ kind: 'clerestory', x, y, z, power, range, color: dusk })
const skylight = (x, y, z) => ({ kind: 'skylight', x, y, z, power: 7, range: 8, color: dusk })

const canopies = boxes.filter(b => b.kind === 'canopy')
function lampsFor(b) {
  if (b.w > 16.5) {
    return [pendant(-4.7, 3.2, -1.6), pendant(4.9, 3.2, -1.5), pendant(-4.5, 3.2, 4.5), pendant(2.1, 3.2, 5, 15),
      pendant(-.3, 3.3, .5, 11, 8, oil), stove(-7.05, -3.05, .8),
      opening(0, 3.05, 6.35), opening(-7.3, 3.05, 5.2), opening(7.3, 3.05, -2.1)]
  }
  if (b.w > 10) {
    return [pendant(18, 3.6, -14.3, 20, 11), pendant(26.3, 3.6, -13.2, 20, 11), pendant(21.3, 3.6, -9.9, 22, 11),
      pendant(17.6, 3.6, -3.3, 19, 11), pendant(26.9, 3.6, -3.6, 19, 11), stove(28.6, -16.85, -.8),
      skylight(22, 4.6, -5.8), skylight(22, 4.6, -12)]
  }
  return [pendant(b.x, b.y - .62, b.z, 9, 6.5, oil)]
}

export const rooms = canopies.map(b => {
  // The inset keeps outside wall faces, which lie on the footprint, in the dusk.
  const inset = b.w > 10 ? .3 : 0
  return {
    box: b,
    min: [b.x - b.w / 2 + inset, -.2, b.z - b.d / 2 + inset],
    max: [b.x + b.w / 2 - inset, b.y + .06, b.z + b.d / 2 - inset],
    lamps: lampsFor(b)
  }
})

export function indoors(x, y, z) {
  return rooms.some(r => x > r.min[0] && x < r.max[0] && y < r.max[1] && z > r.min[2] && z < r.max[2])
}

// An open door is a window the size of the doorway, on the lit room behind it.
const door = (x, z, nx, nz, w) => ({ kind: 'window', x, y: 1.3, z, nx, nz, w, h: 2.6, power: 7, range: 7, bars: false, back: 2.2 })
export const doorways = [
  door(-3.22, 7.55, 0, 1, 3.9), door(4.45, 7.55, 0, 1, 4.1), door(-1.88, -4.55, 0, -1, 3.8),
  door(-8.55, 1.27, -1, 0, 3.8), door(8.55, 1.27, 1, 0, 3.8),
  door(20.7, .35, 0, 1, 4.2), door(25.65, -18.3, 0, -1, 4), door(13.95, -10.5, -1, 0, 4)
]

const n = v => v.toFixed(3)
const vec = a => `vec3(${a.map(n).join(', ')})`

const pars = `
// Length of the way from a point to a lamp that lies inside a box of cargo.
float frostBlock(vec3 from, vec3 to, vec3 lo, vec3 hi) {
  vec3 inv = 1. / (to - from);
  vec3 a = (lo - from) * inv, b = (hi - from) * inv;
  vec3 near = min(a, b), far = max(a, b);
  float enter = max(max(near.x, near.y), max(near.z, 0.));
  float leave = min(min(far.x, far.y), min(far.z, 1.));
  return 1. - .93 * smoothstep(0., .22, (leave - enter) * length(to - from));
}
`

// Cargo that could stand between this source and something it lights.
function shade(source, range, cover, on) {
  if (!on) return ''
  const near = cover.filter(b => Math.hypot(b.x - source[0], b.z - source[2]) < range * .72)
  return near.map(b => `open_ *= frostBlock(frostAt + frostN * .05, ${vec(source)},
        ${vec([b.x - b.w / 2, -.1, b.z - b.d / 2])}, ${vec([b.x + b.w / 2, b.h - .02, b.z + b.d / 2])});`).join('\n      ')
}

const give = (colour, towards) => `directLight.color = ${colour};
          directLight.direction = normalize((viewMatrix * vec4(${towards}, 0.)).xyz);
          RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);`

function lampGlsl(lamp, cover, shadows) {
  const at = [lamp.x, lamp.y, lamp.z]
  // A shade throws the light down; a skylight only looks down; a stove spills all round.
  const cone = lamp.kind === 'pendant' || lamp.kind === 'lantern' ? 'mix(.1, 1., smoothstep(-.05, .62, L.y))'
    : lamp.kind === 'skylight' ? 'smoothstep(-.05, .7, L.y)' : '1.'
  // A wall lamp does not shine through the wall it is bolted to.
  const wall = lamp.nx === undefined ? '' :
    ` && dot(frostAt - ${vec([lamp.x - lamp.nx * .47, lamp.y, lamp.z - lamp.nz * .47])}, ${vec([lamp.nx, 0, lamp.nz])}) > 0.`
  return `
    {
      vec3 to = ${vec(at)} - frostAt;
      float d = length(to), k = d / ${n(lamp.range)};
      if (k < 1.${wall}) {
        vec3 L = to / d;
        if (dot(frostN, L) > 0.) {
          float fade = 1. - k * k * k * k;
          float open_ = 1.;
          ${shade(at, lamp.range, cover, shadows && lamp.kind !== 'window')}
          ${give(`${vec(lamp.color.map(c => c * lamp.power))} * (fade * fade * open_ * ${cone} / (1. + d * d * .5))`, 'L')}
        }
      }
    }`
}

// A lit window: a lamp standing back inside the room, seen through the pane, so the
// patch it throws on the snow has the window's shape and its glazing bars.
function windowGlsl(o, cover, shadows) {
  const back = o.back ?? 1.15
  const centre = [o.x, o.y, o.z], out = [o.nx, 0, o.nz], along = [o.nz, 0, -o.nx]
  const source = [o.x - o.nx * back, o.y + .75, o.z - o.nz * back]
  const bars = o.bars === false ? '1.' :
    `(1. - .75 * (1. - smoothstep(.025, .035 + soft, abs(a)))) * (1. - .75 * (1. - smoothstep(.02, .03 + soft, abs(b - ${n(o.h * .19)}))))`
  return `
    {
      vec3 rel = frostAt - ${vec(centre)};
      float front = dot(rel, ${vec(out)}), d2 = dot(rel, rel);
      float k = d2 / ${n(o.range * o.range)};
      if (front > .01 && k < 1.) {
        vec3 L = normalize(vec3(0., .2, 0.) - rel);
        if (dot(frostN, L) > 0.) {
          vec3 ray = frostAt - ${vec(source)};
          vec3 pane = ${vec(source)} + ray * (${n(back)} / dot(ray, ${vec(out)})) - ${vec(centre)};
          float a = dot(pane, ${vec(along)}), b = pane.y;
          float soft = .025 + .035 * front;
          float light = (1. - smoothstep(-soft, soft, abs(a) - ${n(o.w / 2)})) * (1. - smoothstep(-soft, soft, abs(b) - ${n(o.h / 2)}));
          light *= ${bars};
          // The room's own brightness spills a little all round the sharp patch.
          light = light * .9 + .14 * smoothstep(0., .9, front);
          float fade = 1. - k * k;
          float open_ = 1.;
          ${shade([o.x + o.nx * .25, o.y, o.z + o.nz * .25], o.range, cover, shadows)}
          ${give(`${vec((o.color ?? amber).map(c => c * o.power))} * (fade * open_ * light / (1. + d2 * .2))`, 'L')}
        }
      }
    }`
}

const source = (o, cover, shadows) => (o.kind === 'window' ? windowGlsl : lampGlsl)(o, cover, shadows)
const cargo = boxes.filter(b => b.kind === 'bin')

export function lampField(shadows, outside = []) {
  const inside = rooms.map((room, i) => {
    const cover = cargo.filter(b => b.x > room.min[0] && b.x < room.max[0] && b.z > room.min[2] && b.z < room.max[2])
    return `
  ${i ? 'else ' : ''}if (all(greaterThan(frostAt, ${vec(room.min)})) && all(lessThan(frostAt, ${vec(room.max)}))) {
    ${room.lamps.map(lamp => source(lamp, cover, shadows)).join('')}
  }`
  }).join('')
  // The first-person hands are drawn by a camera at the origin: they are not in a room.
  return `
#if defined( RE_Direct )
if (dot(viewMatrix[3].xyz, viewMatrix[3].xyz) > .3) {
  vec3 frostAt = ((vec4(geometryPosition, 1.) - viewMatrix[3]) * viewMatrix).xyz;
  vec3 frostN = transformNormalByInverseViewMatrix(geometryNormal, viewMatrix);
  ${inside}
  else {
    ${outside.map(o => source(o, cargo, shadows)).join('')}
  }
}
#endif
`
}

let stock
// Must run before the first Frostline material compiles. One map per page load.
export function lightRooms(low, outside = []) {
  stock ??= { begin: THREE.ShaderChunk.lights_fragment_begin, pars: THREE.ShaderChunk.lights_pars_begin }
  THREE.ShaderChunk.lights_pars_begin = stock.pars + pars
  THREE.ShaderChunk.lights_fragment_begin = stock.begin + lampField(!low, [...outside, ...doorways])
}
