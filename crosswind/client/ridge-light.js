// The lamps under Frostline's roofs. ridge-interior.js models every fitting in this
// list, and the same list lights the rooms, so no pool of light lacks a source.
//
// The lamps are written into three.js's light chunk as constants rather than added
// as PointLights: a fragment only pays for the lamps of the room it stands in,
// players and crates are lit by the same code as the walls, and each cover box in
// a room throws a real shadow.
import * as THREE from 'three'
import { boxes } from '../shared/ridge.js'

const amber = [1, .63, .33], oil = [1, .72, .45], fire = [1, .42, .14], dusk = [.34, .5, .86]

// kind: 'pendant' hangs from the ceiling in an enamel shade, 'stove' is a barrel
// stove with an open firebox, 'window' and 'skylight' are the dusk coming in.
const pendant = (x, y, z, power = 17, range = 10, color = amber) => ({ kind: 'pendant', x, y, z, power, range, color })
const stove = (x, z, yaw) => ({ kind: 'stove', x, y: .62, z, yaw, power: 7, range: 5.5, color: fire })
const opening = (x, y, z, power = 3.2, range = 6.5) => ({ kind: 'window', x, y, z, power, range, color: dusk })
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
  return 1. - .9 * smoothstep(0., .22, (leave - enter) * length(to - from));
}
`

function lampGlsl(lamp, cover, shadows) {
  const at = vec([lamp.x, lamp.y, lamp.z])
  // A shade throws the light down; a skylight only looks down; a stove and a window spill all round.
  const shade = lamp.kind === 'pendant' ? 'mix(.13, 1., smoothstep(-.05, .62, L.y))'
    : lamp.kind === 'skylight' ? 'smoothstep(-.05, .7, L.y)' : '1.'
  // Only the two or three nearest stacks can stand between a lamp and a fragment.
  const near = shadows && lamp.kind !== 'window'
    ? cover.filter(b => Math.hypot(b.x - lamp.x, b.z - lamp.z) < lamp.range * .72) : []
  const shadow = near.map(b => `open_ *= frostBlock(frostAt + frostN * .05, ${at},
        ${vec([b.x - b.w / 2, -.1, b.z - b.d / 2])}, ${vec([b.x + b.w / 2, b.h - .02, b.z + b.d / 2])});`).join('\n      ')
  return `
    {
      vec3 to = ${at} - frostAt;
      float d = length(to), k = d / ${n(lamp.range)};
      if (k < 1.) {
        vec3 L = to / d;
        if (dot(frostN, L) > 0.) {
          float fade = 1. - k * k * k * k;
          float open_ = 1.;
          ${shadow}
          directLight.color = ${vec(lamp.color.map(c => c * lamp.power))} * (fade * fade * open_ * ${shade} / (1.4 + d * d * .42));
          directLight.direction = normalize((viewMatrix * vec4(L, 0.)).xyz);
          RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
        }
      }
    }`
}

export function lampField(shadows) {
  const body = rooms.map(room => {
    const cover = boxes.filter(b => b.kind === 'bin' && b.x > room.min[0] && b.x < room.max[0] && b.z > room.min[2] && b.z < room.max[2])
    return `
  if (all(greaterThan(frostAt, ${vec(room.min)})) && all(lessThan(frostAt, ${vec(room.max)}))) {
    #if defined( RE_IndirectDiffuse )
      // Under a roof the sky is mostly shut out; light bounced off boards and walls takes over.
      irradiance = irradiance * .3 + vec3(.5, .36, .25) * (1. + max(0., -frostN.y) * .75);
    #endif
    ${room.lamps.map(lamp => lampGlsl(lamp, cover, shadows)).join('')}
  }`
  }).join('')
  // The first-person hands are drawn by a camera at the origin: they are not in a room.
  return `
#if defined( RE_Direct )
if (dot(viewMatrix[3].xyz, viewMatrix[3].xyz) > .3) {
  vec3 frostAt = ((vec4(geometryPosition, 1.) - viewMatrix[3]) * viewMatrix).xyz;
  vec3 frostN = transformNormalByInverseViewMatrix(geometryNormal, viewMatrix);
  ${body}
}
#endif
`
}

let stock
// Must run before the first Frostline material compiles. One map per page load.
export function lightRooms(low) {
  stock ??= { begin: THREE.ShaderChunk.lights_fragment_begin, pars: THREE.ShaderChunk.lights_pars_begin }
  THREE.ShaderChunk.lights_pars_begin = stock.pars + pars
  THREE.ShaderChunk.lights_fragment_begin = stock.begin + lampField(!low)
}
