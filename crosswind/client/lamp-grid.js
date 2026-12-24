// Every small light that stands for something in Blackwater (street lantern, shop window, pendant,
// hurricane lamp) in one list. The map is cut into cells and each cell knows the few lamps that can
// reach it, so a pixel only pays for those. Lamps keep to their side of a room's walls.
import * as THREE from 'three'

const CELL = 3, PER_CELL = 8, WIDTH = 16
const ORIGIN = -37.5, SIDE = 25

/** @typedef {{ x:number, y:number, z:number, color:number[], dir?:number[], inner?:number, outer?:number,
 *  radius?:number, soft?:number, level?:number, sweep?:number }} Lamp */

export const roomAt = (rooms, x, z) => rooms.findIndex(r => Math.abs(x - r.x) < r.w / 2 - .08 && Math.abs(z - r.z) < r.d / 2 - .08) + 1

// seen(x1, z1, x2, z2, y1, y2): nothing solid between the two points.
export function assignCells(lights, rooms, seen) {
  const cells = [], homes = lights.map(l => roomAt(rooms, l.x, l.z))
  let dropped = 0
  for (let row = 0; row < SIDE; row++) for (let col = 0; col < SIDE; col++) {
    const x0 = ORIGIN + col * CELL, z0 = ORIGIN + row * CELL, found = []
    const points = []
    for (const fx of [.05, .5, .95]) for (const fz of [.05, .5, .95]) points.push([x0 + fx * CELL, z0 + fz * CELL])
    lights.forEach((l, i) => {
      // A lamp that rides along x (the tram) belongs to every cell on its way.
      const sweep = l.sweep ?? 0
      const dx = Math.max(x0 - l.x - sweep, 0, l.x - x0 - CELL), dz = Math.max(z0 - l.z, 0, l.z - z0 - CELL)
      const radius = l.radius ?? 8, d2 = dx * dx + dz * dz
      if (d2 >= radius * radius) return
      const home = homes[i]
      const inside = points.filter(([x, z]) => roomAt(rooms, x, z) === home)
      if (!inside.length) return
      if (!sweep && d2 > 0 && !inside.some(([x, z]) => seen(l.x, l.z, x, z, l.y, 1.4) || seen(l.x, l.z, x, z, l.y, .05))) return
      const power = l.color[0] + l.color[1] + l.color[2]
      found.push([power / (d2 + l.y * l.y * .25 + 1.5) * (1 - d2 / (radius * radius)), i])
    })
    found.sort((a, b) => b[0] - a[0])
    dropped += Math.max(0, found.length - PER_CELL)
    cells.push(found.slice(0, PER_CELL).map(f => f[1]))
  }
  return { cells, homes, dropped }
}

// Room for this many lamps: a night may bring its own after the street is built.
const CAPACITY = 256

export function lampGrid(lights, rooms, seen) {
  const cellRows = Math.ceil(SIDE * SIDE * 2 / WIDTH), lightRows = Math.ceil(CAPACITY * 4 / WIDTH)
  const data = new Float32Array(WIDTH * (cellRows + lightRows) * 4)
  const base = WIDTH * cellRows
  const texture = new THREE.DataTexture(data, WIDTH, cellRows + lightRows, THREE.RGBAFormat, THREE.FloatType)
  // lampDetail 0 (the puddle mirror): no lamp glints, only the light they cast.
  const uniforms = { lampData: { value: texture }, lampDetail: { value: 1 } }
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
    float lampRoom(vec3 p) {
      ${boxes}
      return 0.;
    }
    vec4 lampTexel(int i) { return texelFetch(lampData, ivec2(i % ${WIDTH}, i / ${WIDTH}), 0); }
  `
  // Goes in front of <lights_fragment_maps>: `spot` is the world position of the pixel.
  const code = `{
      vec2 lampCell = floor((spot.xz - vec2(${ORIGIN.toFixed(1)})) / ${CELL.toFixed(1)});
      if (all(greaterThanEqual(lampCell, vec2(0.))) && all(lessThan(lampCell, vec2(${SIDE}.)))) {
        int first = (int(lampCell.y) * ${SIDE} + int(lampCell.x)) * 2;
        float here = lampRoom(spot);
        for (int k = 0; k < ${PER_CELL}; k++) {
          float index = lampTexel(first + k / 4)[k % 4];
          if (index < 0.) break;
          int at = ${base} + int(index) * 4;
          vec4 a = lampTexel(at);
          vec3 to = a.xyz - spot;
          float d2 = dot(to, to);
          if (d2 > a.w * a.w) continue;
          vec4 b = lampTexel(at + 1);
          if (b.w != here) continue;
          vec4 c = lampTexel(at + 2), e = lampTexel(at + 3);
          // How far below (or in front of) the lamp this is: an enamel shade stops the rest.
          float cone = e.x < -1.5 ? 1. : smoothstep(e.y, e.x, dot(-to, c.xyz) * inversesqrt(max(d2, 1e-4)));
          if (cone * e.z <= 0.) continue;
          float window = 1. - d2 * d2 / (a.w * a.w * a.w * a.w);
          IncidentLight lamp;
          lamp.direction = normalize((viewMatrix * vec4(to, 0.)).xyz);
          lamp.color = b.rgb * e.z * cone * window * window / (d2 + c.w);
          lamp.visible = true;
          #ifdef STANDARD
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
