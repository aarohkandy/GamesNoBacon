import * as THREE from 'three'
import { fires } from '../shared/storm.js'

// What the rooms behind the glass give out. 0 while the bounce light is baked: a window already lights
// the street as a lamp of its own (lamp-grid.js), and the probes must not count it twice.
export const paneGlow = { value: 1 }

const hash = (x, y, z) => {
  const n = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453
  return n - Math.floor(n)
}
// The colour of the bulb in a room, chosen as the shader chooses it.
export const bulbTint = seed => (seed * 5.31) % 1 < .62 ? [1, .56, .24] : (seed * 5.31) % 1 < .9 ? [1, .73, .45] : [.72, .82, .6]

// Read the city's window quads (city-mesh.js planes: four corners, bottom left first), put most of the
// rooms to bed, give each pane its own size and place for the shader, and return the windows still lit.
export function prepareWindows(geometry) {
  const { position, normal, uv } = geometry.attributes
  const at = new Float32Array(position.count * 2), box = new Float32Array(position.count * 4)
  const lit = []
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3()
  for (let i = 0; i + 3 < position.count; i += 4) {
    a.fromBufferAttribute(position, i)
    b.fromBufferAttribute(position, i + 1)
    c.fromBufferAttribute(position, i + 2)
    d.fromBufferAttribute(position, i + 3)
    const w = a.distanceTo(b), h = a.distanceTo(d)
    const x = (a.x + c.x) / 2, y = (a.y + c.y) / 2, z = (a.z + c.z) / 2
    const seed = hash(x, y, z)
    // The lit rooms are the top row of the atlas (tiles 0 to 7).
    const top = (uv.getY(i) + uv.getY(i + 2)) / 2 > 2 / 3
    const shop = h > 2 && y < 2.6
    // Half past one on a strike night: a few shops left on, the odd bedroom.
    const awake = top && hash(z, x, y) < (shop ? .55 : .42)
    if (top && !awake) for (let k = 0; k < 4; k++) uv.setY(i + k, uv.getY(i + k) - 1 / 3)
    const strength = awake ? .55 + .75 * hash(y, z, x) : 0
    for (let k = 0; k < 4; k++) {
      at.set([k === 1 || k === 2 ? 1 : 0, k > 1 ? 1 : 0], (i + k) * 2)
      box.set([w, h, seed, strength], (i + k) * 4)
    }
    if (strength && w > .3 && h > .4) lit.push({ x, y, z, w, h, nx: normal.getX(i), nz: normal.getZ(i), seed, strength })
  }
  uv.needsUpdate = true
  geometry.setAttribute('paneAt', new THREE.BufferAttribute(at, 2))
  geometry.setAttribute('paneBox', new THREE.BufferAttribute(box, 4))
  return lit
}

// Shop fronts left burning behind the places men fight from (bot fights, Dec 24), so that whoever
// stands there is a dark shape against frosted glass. [face normal x, z, the face's plane, from, to
// along it, lamp: 3 gas-warm, 4 the colder white of a night chemist or fish store]. Not in the list
// prepareWindows returns: the lamps numbered from that list (light-table.js) keep their numbers.
export const FRONTS = [
  [0, 1, -16.8, -29, -17.5, 3],    // Blackwater Square, north side
  [1, 0, -31, -9.15, -3.5, 4],     // Blackwater Square, west end
  [-1, 0, 8.5, -8.15, -3.5, 3],    // Tram crossing, east corner
  [1, 0, -8.5, -9.45, -3.5, 4],    // Tram crossing, west corner
  [-1, 0, 8.5, -20.8, -12.9, 3],   // Northbound
  [0, 1, -13.8, -17.5, -8.5, 4],   // Bank Steps
  [0, -1, 22.5, -36, -29, 3],      // Coach Yard
  // The first look from each start has one of these, or those above, at its end.
  [-1, 0, 8.5, 17, 23.8, 3],       // South Gate, the hotel corner
  [1, 0, -8.5, 32, 36, 3],         // South Gate, west side
  [0, -1, -21.7, -29, -8.5, 3],    // Clock Court, towards the Arcade
  [0, -1, -20.8, 8.5, 15, 4],      // Clock Court, the chemist's on the east lane
  [1, 0, -8.5, -21.7, -13.8, 3]    // Northbound, seen past the west end of the strike wall
]
// Sets the panes of each front below 3.2 m alight and returns one place for each front that has any.
export function lightFronts(geometry) {
  const { position, normal } = geometry.attributes, box = geometry.attributes.paneBox
  const found = FRONTS.map(() => [])
  for (let i = 0; i + 3 < position.count; i += 4) {
    const x = (position.getX(i) + position.getX(i + 2)) / 2, y = (position.getY(i) + position.getY(i + 2)) / 2
    const z = (position.getZ(i) + position.getZ(i + 2)) / 2
    // shop glass, and on the Exchange (the Square's north side) its arched door lights and fanlights
    if (y > 3.2) continue
    const k = FRONTS.findIndex(([nx, nz, at, from, to]) => Math.abs(normal.getX(i) - nx) < .1 && Math.abs(normal.getZ(i) - nz) < .1 &&
      Math.abs((nx ? x : z) - at) < .4 && (nx ? z : x) > from && (nx ? z : x) < to)
    if (k < 0) continue
    for (let v = 0; v < 4; v++) box.setW(i + v, FRONTS[k][5])
    found[k].push(FRONTS[k][0] ? z : x)
  }
  box.needsUpdate = true
  return FRONTS.flatMap(([nx, nz, at, , , lamp], k) => {
    if (!found[k].length) return []
    const along = found[k].reduce((a, b) => a + b, 0) / found[k].length
    return [{ x: nx ? at + nx * .4 : along, y: 2.1, z: nz ? at + nz * .4 : along, nx, nz, cold: lamp === 4, panes: found[k].length }]
  })
}

// The window mesh is recessed behind its stone opening. Behind the glass the eye's ray is carried on
// into a small room: walls, floor, ceiling, a bulb, furniture and curtains, which slide against the
// mullions as the player walks past.
export function installGlass(material) {
  const clock = { value:0 }
  const centres = { value:fires.map(f => new THREE.Vector3(f.x,f.y+1.18*f.size,f.z)) }
  material.onBeforeCompile = shader => {
    shader.uniforms.paneTime = clock
    shader.uniforms.paneFire = centres
    shader.uniforms.paneGlow = paneGlow
    shader.vertexShader = `
      attribute vec2 paneAt;
      attribute vec4 paneBox;
      varying vec3 paneWorld;
      varying vec3 paneAxis;
      varying vec2 vPaneAt;
      varying vec4 vPaneBox;
    ` + shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      paneWorld = (modelMatrix * vec4(transformed,1.)).xyz;
      paneAxis = mat3(modelMatrix) * objectNormal;
      vPaneAt = paneAt;
      vPaneBox = paneBox;
    `)
    shader.fragmentShader = `
      varying vec3 paneWorld;
      varying vec3 paneAxis;
      varying vec2 vPaneAt;
      varying vec4 vPaneBox;
      uniform float paneTime;
      uniform float paneGlow;
      uniform vec3 paneFire[${fires.length}];
      float paneRand(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
      vec3 PN = normalize(paneAxis);
      vec3 PV = normalize(cameraPosition - paneWorld);
      vec3 PT = vec3(PN.z,0.,-PN.x);
      vec3 ray = vec3(dot(-PV,PT), -PV.y, min(-.06, dot(-PV,PN)));
      float W = max(.1, vPaneBox.x), H = max(.1, vPaneBox.y), seed = vPaneBox.z, lit = vPaneBox.w;
      vec3 p0 = vec3(vPaneAt * vec2(W,H), 0.);
      float shop = step(2., H);
      vec3 lo = vec3(-.25 - .7*paneRand(seed+1.), mix(-.8,-.35,shop), -1.3 - 1.7*paneRand(seed+2.));
      vec3 hi = vec3(W + .25 + .7*paneRand(seed+3.), H + .45, 0.);
      vec3 far = mix(lo, hi, step(0., ray));
      vec3 reach = vec3((far.x-p0.x)/(ray.x == 0. ? 1e-4 : ray.x), (far.y-p0.y)/(ray.y == 0. ? 1e-4 : ray.y), lo.z/ray.z);
      float t = min(reach.x, min(reach.y, reach.z));
      vec3 hit = p0 + ray*t;
      float tone = paneRand(seed+4.);
      vec3 wall = tone < .4 ? vec3(.34,.21,.12) : tone < .7 ? vec3(.17,.24,.2) : tone < .85 ? vec3(.3,.1,.08) : vec3(.42,.36,.25);
      vec3 room;
      if (t == reach.z) {
        room = wall * (.86 + .14*step(.5, fract(hit.x*7.)));
        if (hit.y < lo.y + 1.05) room = vec3(.09,.05,.028);
        // A dresser or a shop's shelving, and something framed.
        float fx = lo.x + .15 + paneRand(seed+5.)*(hi.x-lo.x-1.3);
        vec2 q = vec2(hit.x - fx, hit.y - lo.y);
        if (q.x > 0. && q.x < .95 && q.y < 1.5 + .5*paneRand(seed+6.)) room = vec3(.07,.038,.022) * (1. + .9*step(.9, fract(q.y*2.7)));
        if (shop > .5 && hit.y > lo.y+1.05 && hit.y < H) {
          float row = fract((hit.y-lo.y)*3.1), jar = paneRand(floor(hit.x*11.)+floor((hit.y-lo.y)*3.1)*17.+seed);
          room = row < .12 ? vec3(.06,.035,.02) : mix(room*.6, vec3(.5,.4,.26)*jar, step(row, .35 + .5*jar) * step(.25,jar));
        }
        vec2 f = abs(vec2(hit.x - lo.x - .7 - 1.2*paneRand(seed+7.), hit.y - H*.55));
        if (shop < .5 && f.x < .24 && f.y < .18) room = (f.x < .2 && f.y < .14) ? vec3(.12,.14,.12) : vec3(.24,.16,.05);
      } else if (t == reach.y) room = ray.y < 0. ? vec3(.085,.055,.035) * (.8 + .2*step(.5, fract(hit.x*6.))) : vec3(.45,.4,.31);
      else room = wall * .8;
      vec3 bulb = vec3(W*(.15 + .7*paneRand(seed+8.)), H - .12 + .2*shop, lo.z*.5);
      float kind = fract(seed*5.31);
      vec3 tint = kind < .62 ? vec3(1.,.56,.24) : kind < .9 ? vec3(1.,.73,.45) : vec3(.72,.82,.6);
      vec3 away3 = hit - bulb;
      vec3 inside = room * tint * lit * (.05 + 2.3 / (1. + 1.5*dot(away3,away3)));
      // Corners gather shadow.
      vec3 edge = min(hit - lo, hi - hit);
      edge = t == reach.z ? vec3(edge.x, edge.y, 9.) : t == reach.y ? vec3(edge.x, 9., edge.z) : vec3(9., edge.y, edge.z);
      inside *= .45 + .55*smoothstep(0., .45, min(edge.x, min(edge.y, edge.z)));
      // A chair back or a table standing in the middle of the floor.
      float tm = lo.z*.62/ray.z;
      if (tm < t) {
        vec3 m = p0 + ray*tm;
        float cx = W*paneRand(seed+9.);
        if ((abs(m.x-cx) < .23 && m.y < lo.y + 1.15) || (abs(m.x-cx) < .55 && abs(m.y - lo.y - .78) < .035)) inside = vec3(.012,.007,.004)*lit;
      }
      float s = dot(bulb - p0, ray);
      if (s > 0. && s < t) {
        float gap = length(p0 + ray*s - bulb);
        inside += tint * lit * (6.*(1. - smoothstep(.035, .06, gap)) + .12*exp(-gap*gap*18.));
      }
      // Curtains, a drawn blind, or a net across the lower half, just behind the glass.
      vec3 near = p0 + ray * (-.07/ray.z);
      float style = paneRand(seed+10.);
      vec3 cloth = paneRand(seed+11.) < .5 ? vec3(.3,.13,.07) : paneRand(seed+11.) < .75 ? vec3(.12,.17,.14) : vec3(.42,.34,.2);
      float left = W*(.04 + .42*paneRand(seed+12.)*paneRand(seed+13.)), right = W*(.04 + .4*paneRand(seed+14.));
      float hung = 0.;
      if (style < .58 && shop < .5) {
        float sway = .035*sin(near.y*3.1 + seed*20.);
        if (near.x < left + sway || near.x > W - right + sway) {
          float fold = .55 + .45*sin(near.x*(34. + 14.*tone) + sin(near.y*2.3)*1.4);
          hung = 1.;
          inside = cloth * tint * lit * fold * (.14 + .3*near.y/H);
        }
      } else if (style < .82) {
        float drop = H*(.12 + .6*paneRand(seed+15.)*(1. - .5*shop));
        if (near.y > H - drop) {
          hung = 1.;
          inside = vec3(.45,.3,.14) * tint * lit * (near.y < H - drop + .035 ? .12 : .34 + .16*step(.5, fract(near.y*(shop > .5 ? 3. : 15.))));
        }
      } else if (near.y < H*.55) {
        inside = mix(inside, vec3(.55,.45,.3) * tint * lit * (.25 + .08*sin(near.x*60.)), .7);
        hung = .5;
      }
      // A shop front left burning (FRONTS): frosted to the lintel, evenly lit, its shelves soft behind.
      float front = step(2.5, lit);
      if (front > .5) {
        // Brightest at a man's chest, where his shape is read; dimmer overhead and in the corners.
        float shelf = smoothstep(.0, .12, abs(fract(p0.y*1.7 + .3) - .5));
        float thing = .5 + .5*sin(p0.x*7. + seed*30.)*sin(p0.x*2.9 + seed*11.);
        float high = (p0.y - .8) / .95, across = p0.x/W - .3 - .4*paneRand(seed+8.);
        inside = (lit > 3.5 ? vec3(.3,.56,.46) : vec3(1.,.52,.19))
          * (.12 + .78*exp(-high*high)) * (1. - 1.1*across*across)
          * (1. - .25*(1. - shelf) - .35*thing*step(p0.y, H*.36));
        hung = 0.;
      }
      vec3 glass = texture2D(map, vMapUv).rgb;
      float grime = mix(.7 + .6*smoothstep(0., .25, dot(glass, vec3(.3,.6,.1))), 1., .7*front);
      float droplet = paneRand(dot(floor(vec2(dot(paneWorld,PT)*147.,paneWorld.y*7.+paneTime*.45)), vec2(44.53,16.28)));
      float drip = max(0.,droplet-.915);
      // A broken pane: a black hole with no film over the room.
      vec2 cell = floor(vMapUv * vec2(8.,3.));
      float broken = (1.-step(.5,cell.y))*step(2.5,cell.x);
      float hole = broken*(1.-front)*(1.-smoothstep(.005,.012,glass.b));
      vec3 RR = reflect(-PV,PN);
      float face = max(.09,dot(PV,PN));
      vec3 mirrored = vec3(.002,.0035,.006) * (1.+4.*max(RR.y,0.));
      for (int i=0; i<${fires.length}; ++i) {
        vec3 offset = paneFire[i] - paneWorld;
        vec3 trace = normalize(offset);
        vec3 dd = RR - trace;
        dd.y *= .43;
        float spec = exp(-52.*dot(dd,dd));
        float flicker = .89+.11*sin(13.26*paneTime+paneWorld.y*1.23+float(i)*2.1);
        mirrored += vec3(2.2,.51,.08)*spec*flicker*max(0.,dot(trace,PN)) / (1.+.014*dot(offset,offset));
      }
      vec3 paneShine = (1.-hole) * (mirrored*(.2+pow(1.-min(1.,face),3.)) + drip*vec3(.01,.014,.018));
      vec3 paneInside = inside * grime * (1. - .6*hole);
      // Curtains in a dark window still catch the street.
      diffuseColor.rgb *= vec3(.012) + hung * cloth * .12 * (1. - hole);
      diffuseColor.rgb += broken * glass * .3 * (1. - hole);
    `).replace('#include <emissivemap_fragment>', `
      totalEmissiveRadiance = paneShine + paneInside * mix(paneGlow, max(paneGlow, .7), front);
    `)
  }
  material.customProgramCacheKey = () => 'blackwater-glass-v8'
  return clock
}
