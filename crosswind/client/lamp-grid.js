// Every small light that stands for something in Blackwater (street lantern, shop window, pendant,
// hurricane lamp) in one list. The map is cut into cells and each cell knows the few lamps that can
// reach it, so a pixel only pays for those. Lamps keep to their side of a room's walls.
import * as THREE from 'three'

const CELL = 3, PER_CELL = 12, WIDTH = 16
const ORIGIN = -37.5, SIDE = 25
const STEPS = [.02, .25, .5, .75, .98], HEIGHTS = [1.4, .05, 3.2]
// How far past its own edges a cell looks for a street lamp it can see. Seen from the cell alone, a
// lamp dropped out along a straight 3 m border and drew a square of light on the wall.
const AROUND = 1.5

/** @typedef {{ x:number, y:number, z:number, color:number[], dir?:number[], inner?:number, outer?:number,
 *  radius?:number, soft?:number, level?:number, sweep?:number }} Lamp */

export const roomAt = (rooms, x, z) => rooms.findIndex(r => Math.abs(x - r.x) < r.w / 2 - .08 && Math.abs(z - r.z) < r.d / 2 - .08) + 1

// seen(x1, z1, x2, z2, y1, y2): nothing solid between the two points.
export function assignCells(lights, rooms, seen) {
  const cells = [], homes = lights.map(l => roomAt(rooms, l.x, l.z))
  let dropped = 0
  for (let row = 0; row < SIDE; row++) for (let col = 0; col < SIDE; col++) {
    const x0 = ORIGIN + col * CELL, z0 = ORIGIN + row * CELL, found = []
    // Points of the cell on each side of its walls: 0 the street, k inside room k. A room's points are
    // taken from the part of the cell it covers, so that the strip along its wall is not left dark.
    const sides = []
    const pointsOf = home => sides[home] ??= (() => {
      const r = rooms[home - 1]
      const ax = r ? Math.max(x0, r.x - r.w / 2 + .08) : x0 - AROUND, bx = r ? Math.min(x0 + CELL, r.x + r.w / 2 - .08) : x0 + CELL + AROUND
      const az = r ? Math.max(z0, r.z - r.d / 2 + .08) : z0 - AROUND, bz = r ? Math.min(z0 + CELL, r.z + r.d / 2 - .08) : z0 + CELL + AROUND
      const points = []
      if (ax < bx && az < bz) for (const fx of STEPS) for (const fz of STEPS) {
        const x = ax + fx * (bx - ax), z = az + fz * (bz - az)
        if (roomAt(rooms, x, z) === home) points.push([x, z])
      }
      return points
    })()
    lights.forEach((l, i) => {
      // A lamp that rides along x (the tram) belongs to every cell on its way.
      const sweep = l.sweep ?? 0
      const dx = Math.max(x0 - l.x - sweep, 0, l.x - x0 - CELL), dz = Math.max(z0 - l.z, 0, l.z - z0 - CELL)
      const radius = l.radius ?? 8, d2 = dx * dx + dz * dz
      if (d2 >= radius * radius) return
      const points = pointsOf(homes[i])
      if (!points.length) return
      // At the ground, at chest height, and up the wall over the crates that hide its foot.
      if (!sweep && d2 > 0 && !points.some(([x, z]) => HEIGHTS.some(y => seen(l.x, l.z, x, z, l.y, y)))) return
      // Ranked by the most it could put on a surface here, as the shader counts it.
      const near = d2 + Math.max(0, l.y - 3) ** 2
      const reach = 1 - (near / (radius * radius)) ** 2
      if (reach <= 0) return
      found.push([(l.color[0] + l.color[1] + l.color[2]) * reach * reach / (near + (l.soft ?? .6) + .5), i])
    })
    found.sort((a, b) => b[0] - a[0])
    dropped += Math.max(0, found.length - PER_CELL)
    cells.push(found.slice(0, PER_CELL).map(f => f[1]))
  }
  return { cells, homes, dropped }
}

// Lanterns that people carry (avatars.js writes them each frame): world place, and w how brightly it
// burns, 0 for none. They light bodies only, within a step, so they are no lamps of the grid.
const CARRIED = 10
export const nearLamps = { value: Array.from({ length: CARRIED }, () => new THREE.Vector4()) }

// Room for this many lamps: a night may bring its own after the street is built.
const CAPACITY = 256

export function lampGrid(lights, rooms, seen) {
  const cellRows = Math.ceil(SIDE * SIDE * PER_CELL / 4 / WIDTH), lightRows = Math.ceil(CAPACITY * 4 / WIDTH)
  const data = new Float32Array(WIDTH * (cellRows + lightRows) * 4)
  const base = WIDTH * cellRows
  const texture = new THREE.DataTexture(data, WIDTH, cellRows + lightRows, THREE.RGBAFormat, THREE.FloatType)
  // lampDetail 0 (the puddle mirror): no lamp glints, only the light they cast.
  // lampWrap above 0 (people: hands and bodies): the lamps' light reaches round the form, and the sky's
  // is taken partly as the ground round them takes it. Lit only face on, a man beside a lit window
  // or with every lamp ahead of him was a black cut-out.
  const uniforms = { lampData: { value: texture }, lampDetail: { value: 1 }, lampWrap: { value: 0 }, nearLamps }
  let count = 0, dropped = 0
  // Which lamps stand where. Levels start at 1: set them again after adding.
  function fill(all) {
    const list = all.slice(0, CAPACITY), found = assignCells(list, rooms, seen)
    count = list.length
    dropped = found.dropped + all.length - list.length
    data.fill(-1, 0, base * 4)
    found.cells.forEach((cell, i) => data.set(cell, i * PER_CELL))
    list.forEach((l, i) => {
      const d = l.dir ?? [0, -1, 0], n = Math.hypot(d[0], d[1], d[2])
      data.set([
        l.x, l.y, l.z, l.radius ?? 8,
        l.color[0], l.color[1], l.color[2], found.homes[i],
        d[0] / n, d[1] / n, d[2] / n, l.soft ?? .6,
        l.inner ?? -2, l.outer ?? -3, l.level ?? 1, 0
      ], (base + i * 4) * 4)
    })
    texture.needsUpdate = true
  }
  fill(lights)
  const boxes = rooms.map((r, i) => `if (abs(p.x - ${r.x.toFixed(3)}) < ${(r.w / 2 - .08).toFixed(3)} && abs(p.z - ${r.z.toFixed(3)}) < ${(r.d / 2 - .08).toFixed(3)}) return ${i + 1}.;`).join('\n')
  const header = `
    uniform highp sampler2D lampData;
    uniform float lampDetail;
    #ifndef LAMP_WRAP
      #define LAMP_WRAP
      uniform float lampWrap;
    #endif
    uniform vec4 nearLamps[${CARRIED}];
    float lampRoom(vec3 p) {
      ${boxes}
      return 0.;
    }
    vec4 lampTexel(int i) { return texelFetch(lampData, ivec2(i % ${WIDTH}, i / ${WIDTH}), 0); }
  `
  // Goes in front of <lights_fragment_maps>: `spot` is the world position of the pixel.
  const code = `{
      #ifdef STANDARD
        if (lampWrap > 0.) for (int k = 0; k < ${CARRIED}; k++) {
          if (nearLamps[k].w <= 0.) continue;
          vec3 to = nearLamps[k].xyz - spot;
          float d2 = dot(to, to);
          if (d2 > .81) continue;
          float window = 1. - d2 * d2 / .6561;
          float facing = dot(geometryNormal, normalize((viewMatrix * vec4(to, 0.)).xyz));
          // Paraffin flame.
          reflectedLight.directDiffuse += saturate((facing + .5) / 1.5) * vec3(1., .5, .16) * nearLamps[k].w * .16 * window * window / (d2 + .04) * BRDF_Lambert(material.diffuseContribution);
        }
      #endif
      vec2 lampCell = floor((spot.xz - vec2(${ORIGIN.toFixed(1)})) / ${CELL.toFixed(1)});
      if (all(greaterThanEqual(lampCell, vec2(0.))) && all(lessThan(lampCell, vec2(${SIDE}.)))) {
        int first = (int(lampCell.y) * ${SIDE} + int(lampCell.x)) * ${PER_CELL / 4};
        float here = lampRoom(spot);
        for (int k = 0; k < ${PER_CELL}; k++) {
          float index = lampTexel(first + k / 4)[k % 4];
          if (index < 0.) break;
          int at = ${base} + int(index) * 4;
          vec4 a = lampTexel(at);
          vec3 to = a.xyz - spot;
          float d2 = dot(to, to);
          // A lamp's reach is cut short to save pixels, and its shade stops light above the pool. Both
          // left a man at chest height, ten steps off, black over lit setts: people (lampWrap) take
          // it half as far again, with what spills past the shade.
          float reach = a.w * a.w * (1. + 1.2 * lampWrap);
          if (d2 > reach) continue;
          vec4 b = lampTexel(at + 1);
          if (b.w != here) continue;
          vec4 c = lampTexel(at + 2), e = lampTexel(at + 3);
          // How far below (or in front of) the lamp this is: an enamel shade stops the rest.
          float cone = e.x < -1.5 ? 1. : smoothstep(e.y, e.x, dot(-to, c.xyz) * inversesqrt(max(d2, 1e-4)));
          cone = max(cone, .25 * lampWrap);
          if (cone * e.z <= 0.) continue;
          float window = 1. - d2 * d2 / (reach * reach);
          IncidentLight lamp;
          lamp.direction = normalize((viewMatrix * vec4(to, 0.)).xyz);
          lamp.color = b.rgb * e.z * cone * window * window / (d2 + c.w);
          lamp.visible = true;
          // The guard's edges, where this lamp stands behind him (worker-kit.js).
          #ifdef GUARD
            if (lampDetail < .5 || (material.roughness > .62 && metalnessFactor < .3))
              reflectedLight.directDiffuse += guardLight(lamp.color, geometryNormal, lamp.direction, geometryViewDir);
          #endif
          #ifdef STANDARD
            if (lampWrap > 0.) {
              float facing = dot(geometryNormal, lamp.direction);
              reflectedLight.directDiffuse += (saturate((facing + lampWrap) / (1. + lampWrap)) - saturate(facing)) * lamp.color * BRDF_Lambert(material.diffuseContribution);
            }
            // A glint costs more than the light itself, and a rough surface or the mirror shows none.
            if (lampDetail < .5 || (material.roughness > .62 && metalnessFactor < .3)) {
              reflectedLight.directDiffuse += saturate(dot(geometryNormal, lamp.direction)) * lamp.color * BRDF_Lambert(material.diffuseContribution);
              continue;
            }
          #endif
          RE_Direct(lamp, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
        }
      }
    }
  `
  const base4 = base * 4
  // Each of these costs nothing when the value is the one already there.
  function write(at, values) {
    if (at < base4 || values.every((v, k) => data[at + k] === Math.fround(v))) return
    data.set(values, at)
    texture.needsUpdate = true
  }
  return {
    uniforms, header, code, fill,
    get count() { return count },
    get dropped() { return dropped },
    move(i, x, y, z) { write(base4 + i * 16, [x, y, z]) },
    color(i, r, g, b) { write(base4 + i * 16 + 4, [r, g, b]) },
    // How brightly lamp i burns now, 0 for out.
    level(i, value) { write(base4 + i * 16 + 14, [value]) }
  }
}
