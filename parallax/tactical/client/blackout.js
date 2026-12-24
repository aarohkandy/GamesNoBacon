// Rain District with the grid down. Every collision footprint gets believable
// masonry, steel and timber; geometry is merged into one mesh per material.
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { chunk } from './chunks.js'
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js'
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js'
import { boxes } from '../shared/ridge.js'
import { relayShutter } from '../shared/arena.js'
import { lamps, lampLit, lampState, lampColor, wallsDark, roomsOn } from './blackout-light.js'
import { MOODS } from './blackout-moods.js'
import { ridgePlaces } from './blackout-places.js'
import { textured } from './blackout-textures.js'
import { interiorMaterial, roomPane } from './blackout-interiors.js'
import { lampRain, driftingSteam } from './blackout-rain.js'
import { PLACES } from './places.js'
import { shoulder } from './flash.js'
import { buildProps, tarpedCart, washing } from './blackout-props.js'
import { createPlaceSky } from './place-sky.js'
import { createPlaces } from './places-art/index.js'

const SKIN = .24
const insideAny = (x, y, z) => boxes.some(b => Math.abs(x-b.x) < b.w/2 && Math.abs(z-b.z) < b.d/2 && y >= (b.y||0) && y < (b.y||0)+b.h)

// A chamfered block in 44 triangles.
function chamfer(w, h, d, r) {
  const points = []
  for (const x of [-1,1]) for (const y of [-1,1]) for (const z of [-1,1]) for (let axis = 0; axis < 3; axis++)
    points.push(new T.Vector3(x*(w/2 - (axis === 0 ? 0 : r)), y*(h/2 - (axis === 1 ? 0 : r)), z*(d/2 - (axis === 2 ? 0 : r))))
  const g = new ConvexGeometry(points)
  g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count*2), 2))
  return g
}

function materials() {
  const solid = (name, scale, options, light) => {
    const { map, normalMap, roughnessMap } = textured(name)
    const material = new T.MeshStandardMaterial({ vertexColors: true, map, normalMap, roughnessMap, roughness: 1, metalness: 0, ...options })
    material.userData.tile = scale
    return lampLit(material, light)
  }
  const flat = (options, extra) => lampLit(new T.MeshStandardMaterial({ vertexColors: true, ...options }), { grime: false, ...extra })
  return {
    brick: houses(solid('brick', 2.2)),
    plaster: greyed(solid('plaster', 2.8), .15),
    concrete: greyed(solid('concrete', 2.6, { normalScale: new T.Vector2(1.7, 1.7) }), .35),
    stone: solid('cobble', 1.7, { roughness: .9 }),
    iron: solid('iron', 1.9, { metalness: .22 }),
    planks: solid('planks', 1.5),
    trim: flat({ color: 0x3a3d40, roughness: .42, metalness: .72 }),
    glass: flat({ color: 0x2a3a48, roughness: .08, metalness: .9, envMapIntensity: 2.6 }, { glass: true }),
    shutter: solid('shutter', 1.6, { metalness: .2, normalScale: new T.Vector2(.5, .5) }),
    leaf: flat({ color: 0xffffff, roughness: .75, flatShading: true }),
    lamp: new T.MeshBasicMaterial({ vertexColors: true }),
    room: dusked(interiorMaterial()),
    tarp: matte(rimmed(solid('hessian', .7, { normalScale: new T.Vector2(.4, .4), side: T.DoubleSide }, { cloth: true }))),
    cover: matte(rimmed(solid('concrete', 1.3, { normalScale: new T.Vector2(.5, .5) }))),
  }
}

// Lit rooms behind the glass go dark with the town (blackout-light.js dusk): the ferry road waits in the dark.
function dusked(material) {
  const before = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    shader.uniforms.wallsDark = wallsDark
    shader.uniforms.roomsOn = roomsOn
    // by the pane's middle, so that a whole window comes on at once
    shader.fragmentShader = 'uniform float wallsDark;\nuniform vec3 roomsOn;\n' + shader.fragmentShader.replace('#include <lights_physical_fragment>',
      `vec2 paneAt = vRoomPos.xz - (vPane.x - .5)*vRoom.x*vec2(vRoomN.z, -vRoomN.x);
      totalEmissiveRadiance *= max(clamp(1. - 1.08*wallsDark, 0., 1.), step(length(paneAt - roomsOn.xy), roomsOn.z));
      #include <lights_physical_fragment>`)
  }
  return material
}

// Within a few metres of a walk between stops, where a lit window gives the player something to head for.
const BLUE = 0x697a8b
const walks = PLACES.filter(p => p.map === 'ridge').flatMap(p => {
  const route = [p.spawn, ...p.stops.map(s => s.at)]
  return route.slice(1).map((b, i) => [route[i], b])
})
const nearWalk = (x, z) => walks.some(([a, b]) => {
  const dx = b.x-a.x, dz = b.z-a.z
  const t = Math.max(0, Math.min(1, ((x-a.x)*dx + (z-a.z)*dz)/(dx*dx+dz*dz || 1)))
  return Math.hypot(x - a.x - dx*t, z - a.z - dz*t) < 7
})

// Cloth and cast concrete stay dull: about .9 rough, .5 only where water trickles from the top,
// and only a trace of the lamp highlight the wet street gets.
function matte(material) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_physical_fragment>', `
        float trickle = smoothstep(.72, .9, grimeNoise(vec2((lampPos.x + lampPos.z)*9., lampPos.y*.7)));
        roughnessFactor = max(roughnessFactor, mix(.92, .5, trickle));
        #include <lights_physical_fragment>`)
      .replace('reflectedLight.directSpecular += lampE * lampF', 'reflectedLight.directSpecular += .12 * lampE * lampF')
      // Pale cloth and stone roll off harder than the walls in a burst: the first shoulder in a shader wins.
      .replace('#ifndef BURST_SHOULDER', shoulder('clamp(dot(burst.rgb, vec3(.6)), 0., 1.)', '.07', '.09').replace('#include <fog_fragment>', '') + '\n#ifndef BURST_SHOULDER')
  }
  material.customProgramCacheKey = () => key + '-matte'
  material.envMapIntensity = .25
  return material
}

// No two houses of the same brick: the wall's own tint picks old flaking paint, yellow stock or plain red.
function houses(material) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec2 q = vec2(lampPos.x + lampPos.z, lampPos.y);
        float lum = dot(diffuseColor.rgb, vec3(.21,.72,.07));
        if (vColor.b > vColor.r*1.04) {
          // Limewash and paint of better years, coming away in sheets from the bottom up.
          float coat = smoothstep(.4, .47, grimeNoise(q*.9)*.6 + grimeNoise(q*4.3)*.3 + grimeNoise(q*23.)*.1 + .16*smoothstep(.2, 2.4, lampPos.y));
          diffuseColor.rgb = mix(diffuseColor.rgb*.8, vec3(.1,.12,.115)*(.55 + 2.2*lum + .3*grimeNoise(q*2.)), coat);
        } else if (vColor.g > vColor.r*.93) {
          diffuseColor.rgb = mix(diffuseColor.rgb, lum*vec3(1.22,.98,.66), .8);
        } else {
          diffuseColor.rgb = mix(diffuseColor.rgb, lum*vec3(1.05,.95,.92), .3 + .5*smoothstep(.45, .75, grimeNoise(q*.35 + 7.)));
        }
        // Repairs in other bricks, and the black wash under every ledge.
        diffuseColor.rgb *= 1. - .28*step(.74, grimeNoise(floor(q*vec2(1.4, 2.6))*.73)) ;
        diffuseColor.rgb *= 1. - .35*smoothstep(.55, .8, grimeNoise(vec2(q.x*3.1, q.y*.45)))*smoothstep(1.2, 3.2, lampPos.y);
      }`)
  }
  material.customProgramCacheKey = () => key + '-houses'
  return material
}

// The render and concrete scans are both ochre: take their colour out so each wall's paint shows.
function greyed(material, keep) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.21,.72,.07))), diffuseColor.rgb, ${keep.toFixed(2)});`)
  }
  material.customProgramCacheKey = () => key + '-grey' + keep
  return material
}

// Wet cloth catches the cold sky along its edges, so a covered shape never reads as a hole.
function rimmed(material) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float edge = pow(1. - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0., 1.), 3.);
      outgoingLight += vec3(.014, .022, .038)*edge;
      #include <opaque_fragment>`)
  }
  material.customProgramCacheKey = () => key + '-rim'
  return material
}

// Cast concrete after years on a quay: uneven faces, knocked-off corners.
function chipped(source, h) {
  // Never weld: each facet keeps its own normal, so edges stay hard like cast stone.
  const g = new TessellateModifier(.24, 4).modify(source)
  const p = g.attributes.position
  const n = (x, y, z) => Math.sin(x*7.3 + y*5.1) * Math.sin(y*8.7 - z*6.2) * Math.sin(z*7.7 + x*3.9)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const bite = y > h - .08 ? Math.max(0, n(x*.7, y, z*.7) - .08)*.2 : 0
    p.setXYZ(i, x, y - bite, z)
  }
  g.computeVertexNormals()
  return g
}

// World-space UVs at true scale, so every scan tiles in metres.
function worldUV(g, tile) {
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i))
    const u = ay >= ax && ay >= az ? p.getX(i) : ax > az ? -p.getZ(i)*Math.sign(n.getX(i)) : p.getX(i)*Math.sign(n.getZ(i))
    const v = ay >= ax && ay >= az ? p.getZ(i) : p.getY(i)
    uv.setXY(i, u/tile, v/tile)
  }
}

export function buildBlackout(group, quality = 'medium') {
  const low = quality === 'low', mats = materials()
  const batches = new Map(), color = new T.Color()
  let seed = 91733
  const rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296

  function add(key, geometry, tint = 0xffffff, map = true) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    if (map && mats[key].userData.tile) worldUV(g, mats[key].userData.tile)
    // Black wet masonry: scans sit well under their dry albedo.
    color.set(tint)
    if (key !== 'lamp') color.multiplyScalar(.74)
    const c = new Float32Array(g.attributes.position.count*3)
    for (let i = 0; i < c.length; i += 3) color.toArray(c, i)
    g.setAttribute('color', new T.BufferAttribute(c, 3))
    for (const name of Object.keys(g.attributes)) if (!['position','normal','uv','color'].includes(name)) g.deleteAttribute(name)
    if (!batches.has(key)) batches.set(key, [])
    batches.get(key).push(g)
    return g
  }
  function box(key, x, y, z, w, h, d, tint, bevel = 0) {
    if (w <= .001 || h <= .001 || d <= .001) return
    const r = Math.min(bevel, w*.45, h*.45, d*.45)
    // A bevel of a centimetre or so is only seen from close by; far from where anyone walks it is not built.
    const g = r > .004 && (r > .016 || nearWalk(x, z)) ? chamfer(w, h, d, r) : new T.BoxGeometry(w, h, d)
    add(key, g.translate(x, y, z), tint)
  }
  function rod(key, a, b, radius, tint, sides = 6) {
    const from = new T.Vector3(...a), to = new T.Vector3(...b), d = to.clone().sub(from)
    const g = new T.CylinderGeometry(radius, radius, d.length(), sides, 1, true)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0), d.normalize()))
    add(key, g.translate((a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2), tint)
  }
  // A wall face: u runs along it, y up, v out of the building.
  function face(cx, cz, nx, nz) {
    const at = (u, y, v) => [cx + u*nz + v*nx, y, cz - u*nx + v*nz]
    const put = (key, u, y, v, w, h, depth, tint, bevel) => {
      const [x,,z] = at(u, y, v)
      box(key, x, y, z, nx ? depth : w, h, nx ? w : depth, tint, bevel)
    }
    return { at, put, nx, nz }
  }

  function windowAt(f, u, y0, ow, oh, style) {
    const mid = y0 + oh/2, v = -SKIN + .015
    if (style === 'room' || style === 'lantern') {
      const [x,,z] = f.at(u, mid, v)
      const seed = Math.abs(x*7.13 + z*3.71) % 97
      // The lone shop on South Quay stays open, and people are up along the streets the player walks.
      const lit = style === 'lantern' || (x > 23 && x < 36.2 && z > 3.9 && z < 8) || (x > -20.5 && x < -10.5 && z > 17 && z < 24.5) || (nearWalk(x, z) && (seed|0) % 3 === 1)
      const pane = roomPane(ow, oh, style === 'lantern' ? .9 : Math.max(.02, y0 - .1), lit ? -600 - seed : seed)
      pane.rotateY(Math.atan2(f.nx, f.nz)).translate(x, mid, z)
      if (!batches.has('room')) batches.set('room', [])
      batches.get('room').push(pane)
    } else if (style === 'candle') {
      const [x,,z] = f.at(u, mid, v)
      // A negative seed tells the room that somebody left a candle burning in it.
      const pane = roomPane(ow, oh, .9, -1 - Math.abs(x*7.13 + z*3.71) % 97)
      pane.rotateY(Math.atan2(f.nx, f.nz)).translate(x, mid, z)
      if (!batches.has('room')) batches.set('room', [])
      batches.get('room').push(pane)
      f.put('planks', u - ow*.34, mid, v+.04, ow*.3, oh, .02, 0x241a14)
    } else f.put('glass', u, mid, v, ow, oh, .02, 0xffffff)
    for (const s of [-1,0,1]) f.put('planks', u + s*(ow/2-.03), mid, v+.05, .06, oh, .06, 0x55524c)
    for (const k of [.03, oh*.64, oh-.03]) f.put('planks', u, y0+k, v+.055, ow, .06, .06, 0x55524c)
  }

  // Masonry skin over one band of a face, with real openings (bays of equal width).
  function band(f, key, tint, u0, u1, y0, y1, openings) {
    const depth = SKIN, v = -SKIN/2
    let from = u0
    for (const o of openings) {
      const left = o.u - o.w/2, right = o.u + o.w/2
      f.put(key, (from+left)/2, (y0+y1)/2, v, left-from, y1-y0, depth, tint)
      f.put(key, o.u, (y0+o.y0)/2, v, o.w, o.y0-y0, depth, tint)
      f.put(key, o.u, (o.y1+y1)/2, v, o.w, y1-o.y1, depth, tint)
      from = right
    }
    f.put(key, (from+u1)/2, (y0+y1)/2, v, u1-from, y1-y0, depth, tint)
  }

  function facade(f, u0, u1, h, key, tint, index, { ground = 0, nx }) {
    const width = u1-u0
    if (width < .3) return
    const n = Math.max(1, Math.floor(width/2.15)), bay = width/n
    const lower = [], upper = []
    const top = h - .24
    const split = Math.min(3.25, h)
    for (let j = 0; j < n; j++) {
      const u = u0 + bay*(j+.5)
      const [px,,pz] = f.at(u, 1.5, .3)
      if (ground === 0 && !insideAny(px, 1.5, pz) && bay > 1.3) {
        const roll = rand()
        const kind = roll < .42 ? 'shop' : roll < .66 ? 'shutter' : roll < .82 ? 'door' : 'window'
        const o = kind === 'shop' ? { u, w: bay-.42, y0: .55, y1: 2.6 }
          : kind === 'shutter' ? { u, w: bay-.5, y0: .02, y1: 2.6 }
          : kind === 'door' ? { u, w: 1.12, y0: .02, y1: 2.55 }
          : { u, w: Math.min(1.1, bay-.6), y0: 1.05, y1: 2.45 }
        lower.push({ ...o, kind })
      }
      if (top - split > 1.25 && bay > 1.2) {
        const [qx,,qz] = f.at(u, split+.9, .3)
        if (!insideAny(qx, split+.9, qz)) {
          const y0 = split + .55, oh = Math.min(1.55, top - y0 - .3)
          upper.push({ u, w: Math.min(1.02, bay-.55), y0, y1: y0+oh })
        }
      }
    }
    if (ground < split) band(f, key, tint, u0, u1, ground, split, lower)
    band(f, key, tint, u0, u1, Math.max(split, ground), h, upper)
    for (const o of lower) {
      const { u, w, y0, y1, kind } = o, oh = y1-y0
      if (kind === 'shop') {
        windowAt(f, u, y0, w, oh, 'room')
        f.put('planks', u, .29, .025, w+.12, .5, .05, [0x2e3b33,0x3b2622,0x222b38,0x3a352b][index%4], .012)
        f.put('planks', u, 2.9, .06, w+.3, .42, .1, [0x34473c,0x4a2a22,0x27344a,0x4d4534][index%4], .02)
        for (const k of [2.66, 3.14]) f.put('concrete', u, k, .09, w+.38, .07, .18, 0x9a958c, .015)
      } else if (kind === 'shutter') {
        // One corrugated curtain. Some were forced: a dark shop shows underneath.
        const gap = rand() < .3 ? .5 + rand()*.75 : 0
        if (gap) windowAt(f, u, y0 + .04, w - .1, gap + .05, 'room')
        const tall = oh - gap, curtain = new T.PlaneGeometry(w, tall, 5, Math.ceil(tall/.022))
        const p = curtain.attributes.position
        for (let i = 0; i < p.count; i++) {
          const up = p.getY(i) + tall/2, rib = (up/.088) % 1
          // Flat slat, then a tight rolled joint; a kick dent low down and a sag where it was levered.
          const dent = Math.exp(-((p.getX(i) - w*.18)**2*14 + (up - .5)**2*9))*.035
          p.setZ(i, (rib < .72 ? .008*Math.sin(rib/.72*Math.PI) : -.008) - dent)
          if (gap) p.setY(i, p.getY(i) + (1 - up/tall)**3*.09*(.5 + p.getX(i)/w))
        }
        curtain.computeVertexNormals()
        const [cx,,cz] = f.at(u, 0, -.1)
        add('shutter', curtain.rotateY(Math.atan2(f.nx, f.nz)).translate(cx, y0 + gap + tall/2, cz), [0x9aa49c,0xb09580,0x8b95a8][index%3])
        f.put('trim', u, y0 + gap + .05, -.085, w, .09, .05, 0x8a8a86, .012)
        f.put('trim', u, y1+.11, -.03, w+.16, .24, .2, 0xffffff, .03)
        for (const s of [-1,1]) f.put('trim', u+s*(w/2-.03), y0+oh/2, -.07, .06, oh, .1, 0xffffff)
        f.put('trim', u, y0 + gap + .12, -.06, .34, .04, .05, 0xffffff, .012)
      } else if (kind === 'door') {
        for (const s of [-1,1]) {
          f.put('planks', u+s*w*.25, 1.1, -SKIN+.06, w*.5-.015, 2.18, .07, [0x46332a,0x283a35,0x39302c][index%3], .012)
          for (const k of [.55, 1.6]) f.put('planks', u+s*w*.25, k, -SKIN+.105, w*.5-.2, .72, .02, [0x3c2c25,0x21312d,0x302825][index%3], .01)
          f.put('trim', u+s*.09, 1.1, -SKIN+.14, .035, .22, .035, 0xc9a46a, .01)
        }
        windowAt(f, u, 2.2, w-.05, .34)
        f.put('concrete', u, .05, .09, w+.3, .1, .32, 0x8d8a83, .02)
        for (const s of [-1,1]) f.put('concrete', u+s*(w/2+.09), 1.3, .035, .18, 2.6, .07, 0xa39e93, .018)
        f.put('concrete', u, 2.68, .07, w+.46, .17, .14, 0xa39e93, .025)
      } else {
        windowAt(f, u, y0, w, oh, 'room')
        f.put('concrete', u, y0-.05, .03, w+.2, .1, .16, 0x9b968c, .02)
        for (let i = 0; i < 6; i++) f.put('trim', u - w/2 + w*(i+.5)/6, y0+oh/2, -.06, .025, oh, .025, 0x777777)
      }
    }
    for (const [j, o] of upper.entries()) {
      const { u, w, y0, y1 } = o, oh = y1-y0
      const [wx,,wz] = f.at(u, y0, 0)
      const lit = (index*7 + j*5 + (nx ? 2 : 0)) % (nearWalk(wx, wz) ? 3 : 8) === 1
      windowAt(f, u, y0, w, oh, lit || (tint === BLUE && (f.nz === 1 || f.nx === -1) && j === Math.min(1, upper.length-1)) ? 'lantern' : 'glass')
      f.put('concrete', u, y0-.045, .035, w+.2, .09, .17, 0xa8a297, .02)
      f.put('concrete', u, y1+.07, .02, w+.24, .15, .1, 0x989287, .02)
      const open = rand()
      if (open < .3) for (const s of [-1,1]) {
        if (open < .1 && s > 0) continue
        const su = u + s*(w*.75+.04)
        f.put('planks', su, y0+oh/2, .045, w*.46, oh, .045, [0x3d5148,0x533a30,0x3a4658][index%3], .01)
        for (let i = 1; i < 9; i++) f.put('planks', su, y0 + oh*i/9, .075, w*.36, .035, .02, 0x22201e)
      }
    }
    // Iron gutter, a conduit with its junction box, and here and there a painted sign on a bracket.
    rod('iron', f.at(u0-.03, h-.24, .17), f.at(u1+.03, h-.24, .17), .055, 0x77746c, 6)
    if (width > 3) {
      const u = u0 + width*(.12 + .1*(index%3))
      rod('trim', f.at(u, split+.34, .06), f.at(u1-.2, split+.34, .06), .018, 0x8a8a86, 4)
      rod('trim', f.at(u, split+.34, .06), f.at(u, Math.max(split+.34, h-.3), .06), .018, 0x8a8a86, 4)
      f.put('trim', u, split+.34, .09, .2, .26, .1, 0x9a968a, .01)
    }
    if (ground === 0 && width > 4 && (index + Math.round(u0*3) + (nx ? 1 : 0)) % 3 === 0) {
      const u = u1 - .3, y = Math.min(h - .8, 3.75)
      rod('iron', f.at(u, y+.36, 0), f.at(u, y+.36, .85), .022, 0x77746c, 5)
      for (const k of [.2, .74]) rod('trim', f.at(u, y+.36, k), f.at(u, y+.24, k), .008, 0xaaaaaa, 4)
      f.put('planks', u, y-.06, .47, .06, .6, .66, [0x7a2f26,0x2c5348,0x7a6630,0x2f4266][(index+1)%4], .012)
      f.put('planks', u, y-.06, .47, .075, .1, .5, 0xb8ad92)
      f.put('planks', u, y-.22, .47, .075, .04, .36, 0xb8ad92)
    }
    // Cornice, string course and a dark stone plinth.
    f.put('concrete', (u0+u1)/2, h-.11, .02, width+.06, .22, .2, 0x8f8a80, .03)
    if (ground === 0 && h > 3.6) f.put('concrete', (u0+u1)/2, split+.1, .01, width, .14, .11, 0x85817a, .02)
    if (ground === 0) {
      let from = u0
      for (const o of [...lower.filter(o => o.y0 < .3), { u: u1, w: 0 }]) {
        const to = o.u - o.w/2
        f.put('concrete', (from+to)/2, .17, -.005, to-from, .34, .07, 0x55524e, .012)
        from = o.u + o.w/2
      }
    }
  }

  function fireEscape(f, u, y, nx) {
    const w = 2.5, depth = .72
    f.put('trim', u, y, depth/2, w, .05, depth, 0x8a7a6a)
    for (let i = 0; i <= 8; i++) f.put('trim', u - w/2 + w*i/8, y+.5, depth, .025, 1, .025, 0x8a7a6a)
    f.put('trim', u, y+1, depth, w, .045, .045, 0xb08a6a)
    for (const s of [-1,1]) {
      f.put('trim', u+s*w/2, y+1, depth/2, .045, .045, depth, 0xb08a6a)
      rod('trim', f.at(u+s*(w/2-.15), y-.85, 0), f.at(u+s*(w/2-.15), y, depth-.05), .025, 0x8a7a6a)
    }
    const lu = u + (nx ? .7 : -.7)
    for (const s of [-1,1]) rod('trim', f.at(lu+s*.22, y-.75, depth+.03), f.at(lu+s*.22, y+.05, depth+.03), .02, 0x9a8470)
    for (let k = y-.65; k < y; k += .22) rod('trim', f.at(lu-.22, k, depth+.03), f.at(lu+.22, k, depth+.03), .014, 0x9a8470)
  }

  function building(b, index) {
    const { x, z, w, d, h } = b
    const key = ['brick','plaster','brick','concrete'][(index + b.tone) % 4]
    // Their own paint: red and brown brick; faded blue, dirty white, grey-green and salmon render; raw grey.
    const tint = key === 'brick' ? [0xb08a86,0x808890,0xa3a6a0][index%3] : key === 'plaster' ? [BLUE,0xc6c6be,0x67877a,0xa57268][index%4] : 0x82888c
    const arcade = x === relayShutter.x && w === relayShutter.w && Math.abs(z-relayShutter.z) < d/2
    const lo = relayShutter.z - relayShutter.d/2, hi = relayShutter.z + relayShutter.d/2
    if (arcade) {
      // The shutter passage stays exactly as wide and high as the host's opening.
      for (const [a, c] of [[z-d/2, lo], [hi, z+d/2]]) {
        const za = a === z-d/2 ? a+SKIN : a, zc = c === z+d/2 ? c-SKIN : c
        box(key, x, h/2, (za+zc)/2, w-SKIN*2, h, zc-za, tint)
      }
      box(key, x, (h+relayShutter.h)/2, relayShutter.z, w-SKIN*2, h-relayShutter.h, relayShutter.d, tint)
      box('concrete', x, relayShutter.h+.004, relayShutter.z, w-SKIN*2, .008, relayShutter.d, 0x6a6863)
    } else box(key, x, h/2, z, w-SKIN*2, h, d-SKIN*2, tint)
    for (const [nx, nz] of [[0,1],[1,0],[0,-1],[-1,0]]) {
      const width = nx ? d : w, depth = nx ? w : d
      const cx = x + nx*depth/2, cz = z + nz*depth/2
      const f = face(cx, cz, nx, nz)
      const outer = Math.max(Math.abs(cx), Math.abs(cz)) > 36.05
      // Corners belong to the z faces; x faces stop short of them.
      const half = width/2 - (nx ? SKIN : 0)
      if (outer) { f.put(key, 0, h/2, -SKIN/2, half*2, h, SKIN, tint); continue }
      const options = { nx }
      if (arcade && nx) {
        const a = (lo - cz) * -nx, c = (hi - cz) * -nx
        const u0 = Math.min(a, c), u1 = Math.max(a, c)
        facade(f, -half, u0, h, key, tint, index, options)
        facade(f, u1, half, h, key, tint, index+1, options)
        facade(f, u0, u1, h, key, tint, index, { ...options, ground: relayShutter.h })
      } else facade(f, -half, half, h, key, tint, index, options)
      const front = !insideAny(...f.at(0, 1.5, .5))
      if (front && width > 5.5 && (index + nx + nz*2 + 8) % 4 === 1 && h > 4.6) fireEscape(f, width*.18, 3.36, nx)
      if (front) for (const s of [-1, 1]) {
        if (!nz || (s > 0) !== (index%2 === 0)) continue
        const u = s*(width/2-.16)
        if (arcade && nx) continue
        rod('iron', f.at(u, .25, .085), f.at(u, h-.3, .085), .06, 0x77746c, 8)
        rod('iron', f.at(u, .26, .085), f.at(u+.02, .08, .26), .06, 0x77746c, 8)
        for (let y = .8; y < h; y += 1.4) f.put('trim', u, y, .05, .19, .05, .1, 0xffffff)
      }
    }
    // Parapet, chimneys, vents and the odd water tank.
    box('concrete', x, h+.05, z, w+.1, .1, d+.1, 0x77736c, .025)
    for (let i = 0; i < 3; i++) {
      const px = x + (rand()-.5)*(w-1.6), pz = z + (rand()-.5)*(d-1.6)
      const tall = .5 + rand()*.9
      box(i ? 'brick' : 'iron', px, h+tall/2, pz, .5+rand()*.7, tall, .5+rand()*.5, i ? 0x8a7a72 : 0x7c807e, .03)
      if (i) for (const s of [-1,1]) rod('trim', [px+s*.13, h+tall, pz], [px+s*.13, h+tall+.34, pz], .08, 0xb27a5a)
      else rod('trim', [px, h+tall, pz], [px, h+tall+1.7, pz], .018, 0xffffff)
    }
  }

  function crates(b) {
    const { x, z, w, h, d } = b
    const nx = Math.max(1, Math.round(w/1.15)), ny = Math.max(1, Math.round(h/.72)), nz = Math.max(1, Math.round(d/1.15))
    const sw = w/nx, sh = h/ny, sd = d/nz
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) {
      const cx = x - w/2 + sw*(i+.5), cy = sh*(j+.5), cz = z - d/2 + sd*(k+.5)
      const tint = [0xc7a67e,0xa98c6c,0xd4b58a,0x8f7a64][(i*3+j*5+k*7)%4]
      box('planks', cx, cy, cz, sw-.07, sh-.05, sd-.07, tint, .02)
      // Battens stand proud of the boards on every edge.
      for (const a of [-1,1]) for (const c of [-1,1]) {
        box('planks', cx+a*(sw/2-.07), cy, cz+c*(sd/2-.07), .11, sh-.02, .11, 0x80684e, .018)
        box('planks', cx, cy+a*(sh/2-.065), cz+c*(sd/2-.04), sw-.16, .1, .07, 0x80684e, .016)
        box('planks', cx+c*(sw/2-.04), cy+a*(sh/2-.065), cz, .07, .1, sd-.16, 0x80684e, .016)
      }
      for (const c of [-1,1]) rod('planks', [cx-sw*.36, cy-sh*.34, cz+c*(sd/2-.032)], [cx+sw*.36, cy+sh*.34, cz+c*(sd/2-.032)], .028, 0x80684e, 4)
    }
  }

  function skip(b, index) {
    const { x, z, w, h, d } = b
    const tint = [0x5f7468, 0x7d5442, 0x56687a, 0x8a7440][index%4]
    box('iron', x, h/2+.03, z, w-.14, h-.14, d-.14, tint)
    // Pressed ribs, rolled rim, corner posts and skids.
    for (const s of [-1,1]) {
      for (let u = -w/2+.42; u < w/2-.3; u += .62) box('iron', x+u, h/2, z+s*(d/2-.055), .14, h-.3, .07, tint, .025)
      for (let u = -d/2+.42; u < d/2-.3; u += .62) box('iron', x+s*(w/2-.055), h/2, z+u, .07, h-.3, .14, tint, .025)
      box('iron', x, h-.07, z+s*(d/2-.06), w, .14, .12, 0x4a4540, .045)
      box('iron', x+s*(w/2-.06), h-.07, z, .12, .14, d, 0x4a4540, .045)
      box('iron', x, .11, z+s*(d/2-.06), w, .12, .12, 0x3a3734, .03)
      for (const t of [-1,1]) box('iron', x+s*(w/2-.07), h/2, z+t*(d/2-.07), .14, h-.04, .14, 0x4a4540, .04)
    }
    box('iron', x, h-.04, z, w-.2, .05, d-.2, 0x55504a, .015)
  }

  // Sandbags against the flood, thrown down in a hurry: no two sit alike.
  function blocks(b) {
    const { x, z, w, h, d } = b
    const long = w >= d, span = long ? w : d, deep = long ? d : w
    const courses = Math.max(1, Math.round(h/.25)), ch = h/courses
    const rows = Math.max(1, Math.round(deep/.42)), rd = deep/rows
    const bag = (u, y, v, len, tall, wide, tilt, turn) => {
      const g = new T.SphereGeometry(1, 8, 6), p = g.attributes.position
      const squash = k => Math.sign(k)*Math.abs(k)**.55
      const droop = .5 + rand()*.9, lump = rand()*6.3
      for (let q = 0; q < p.count; q++) {
        const px = squash(p.getX(q)), py = squash(p.getY(q)), pz = squash(p.getZ(q))
        // Tied ends pinch, the fill slumps to one side and the whole bag sags over its neighbours.
        const tie = 1 - .55*Math.max(0, Math.abs(px) - .6)/.4
        const belly = 1 + .16*Math.sin(px*2.6 + lump)
        // Flat on top where the next one pressed down, slumped at the ends.
        p.setXYZ(q, px*len*.56, Math.min(py, .72)*tall*.55*tie*belly - px*px*px*px*tall*.35*droop, pz*wide*.6*tie*belly)
      }
      for (let q = 0; q < p.count; q++) {
        const px = p.getX(q), pz = p.getZ(q)
        p.setY(q, p.getY(q) + .011*Math.sin(px*41 + lump) * Math.sin(pz*29 + lump*3))
      }
      g.computeVertexNormals()
      const low = Float32Array.from({ length: p.count }, (_, q) => .5 + .5*Math.min(1, Math.max(0, p.getY(q)/(tall*.4) + .7)))
      const order = g.index ? g.index.array : null
      g.rotateZ(tilt).rotateY(turn + (long ? 0 : Math.PI/2))
      const shade = [0x8a8270,0x5e5a4e,0x968a72,0x4c4a40,0x74624a][(rand()*5)|0]
      const made = add('tarp', g.translate(x + (long ? u : v), y, z + (long ? v : u)), shade), c = made.attributes.color
      for (let q = 0; q < c.count; q++) { const k = low[order ? order[q] : q]; c.setXYZ(q, c.getX(q)*k, c.getY(q)*k, c.getZ(q)*k) }
    }
    for (let j = 0; j < courses; j++) for (let r = 0; r < rows; r++) {
      // Only the faces of the stack are ever seen.
      if (j < courses-1 && r > 0 && r < rows-1) continue
      let from = -span/2 - rand()*.15*(j%3)
      while (from < span/2 - .2) {
        const len = Math.min(.42 + rand()*.55, span/2 - from + .06)
        const top = j === courses-1
        // Gaps and odd heights break the top line.
        if (!top || rand() > .22) bag(from + len/2, ch*(j+.5) - (top ? rand()*ch*.2 : 0), (r+.5)*rd - deep/2 + (rand()-.5)*.13,
          len, ch*(.82 + rand()*.45), rd*(.85 + rand()*.3), (rand()-.5)*(top ? .3 : .13), (rand()-.5)*.34)
        from += len*.96
      }
    }
    // One or two left lying on top, and one that never made it onto the stack.
    for (let i = 0; i < 2; i++) if (span > 1.2) bag((rand()-.5)*(span-.9), h + ch*.22, (rand()-.5)*deep*.4, .55 + rand()*.15, ch, .34, (rand()-.5)*.5, (rand()-.5)*1.4)
    bag((rand()-.5)*span*.7, ch*.34, (rand() < .5 ? -1 : 1)*(deep/2 + .2), .6, ch*.85, .36, (rand()-.5)*.15, (rand()-.5)*.9)
  }

  // Where the player stands: at the spawn and at every stop.
  const eyes = PLACES.filter(p => p.map === 'ridge').flatMap(p => [p.spawn, ...p.stops.map(s => s.at)])
  function barrier(b) {
    const { x, z, w, h, d } = b
    const long = w >= d, span = long ? w : d, deep = long ? d : w
    const half = deep/2
    const shape = new T.Shape()
    const shoulder = half*.52, crest = half*.4
    const profile = [[-half,0],[half,0],[half,h*.14],[shoulder,h*.36],[crest,h],[-crest,h],[-shoulder,h*.36],[-half,h*.14]]
    profile.forEach(([px,py], i) => i ? shape.lineTo(px,py) : shape.moveTo(px,py))
    const n = Math.max(1, Math.round(span/2.7)), len = span/n
    for (let i = 0; i < n; i++) {
      const g = new T.ExtrudeGeometry(shape, { depth: len-.09, bevelEnabled: true, bevelSize: .025, bevelThickness: .025, bevelSegments: 1, bevelOffset: -.025 })
      g.translate(0, 0, -(len-.09)/2)
      if (long) g.rotateY(Math.PI/2)
      const u = -span/2 + len*(i+.5), drawn = (rand()*3)|0
      // The block beside the Needle Lane stop is in full view while the light is tried out: it gets a number.
      const kind = Math.hypot(x + 14, z + 7.65) < .2 ? 0 : drawn
      g.translate(x + (long ? u : 0), 0, z + (long ? 0 : u))
      // Broken corners at one end or the other, and a foot black with years of road water.
      const bitten = chipped(g, h), p = bitten.attributes.position, end = rand() < .5 ? -1 : 1
      for (let q = 0; q < p.count; q++) {
        const off = (long ? p.getX(q) - x : p.getZ(q) - z) - u
        const near = Math.max(0, 1 - Math.abs(off - end*len/2)/(kind === 2 ? .7 : .3))
        if (p.getY(q) > h*.55) p.setY(q, p.getY(q) - near*near*h*(kind === 2 ? .34 : .14)*(.6 + .4*Math.sin(off*23 + q%7)))
      }
      bitten.computeVertexNormals()
      const cast = add('cover', bitten, [0x77746c,0x64625c,0x6e685c][kind])
      const c = cast.attributes.color, at = cast.attributes.position
      for (let q = 0; q < c.count; q++) {
        const off = long ? at.getX(q) : at.getZ(q)
        const stain = at.getY(q) < .22 + .1*Math.sin(off*7) + .06*Math.sin(off*19) ? .4 : .86 + .24*Math.sin(off*3.1 + at.getY(q)*8)*Math.sin(off*1.7 - at.getY(q)*3)
        c.setXYZ(q, c.getX(q)*stain, c.getY(q)*stain, c.getZ(q)*stain*1.04)
      }
      // Marks on both faces: paint stands a finger proud of the sloped side.
      for (const side of [-1, 1]) {
        const mark = (key, du, y, wide, tall, tint, proud = 0) => {
          // Just proud of the sloped face at this height.
          const out = shoulder + (crest - shoulder)*(y/h - .36)/.64 + .006 + proud
          box(key, x + (long ? u+du : side*out), y, z + (long ? side*out : u+du), long ? wide : .02, tall, long ? .02 : wide, tint)
        }
        for (const s of [-1, 1]) mark('trim', s*len*.3, h*.46, .13, .07, 0x050505)
        if (kind === 0) stencil(mark, side*(long ? 1 : -1), (i*37 + Math.abs(Math.round(x*3 + z))) % 90 + 10, h*.66)
        else if (kind === 1 && rand() < .75) {
          const du = (rand()-.5)*len*.35
          // The poster itself goes up once, below, on the face the player sees; du is drawn to keep the dice in step.
          void du
        }
      }
      if (kind === 1) {
        const cx = x + (long ? u : 0), cz = z + (long ? 0 : u)
        const eye = eyes.reduce((a, b) => Math.hypot(a.x-cx, a.z-cz) < Math.hypot(b.x-cx, b.z-cz) ? a : b)
        const run = long ? eye.x - cx : eye.z - cz, face = long ? eye.z - cz : eye.x - cx
        // The end of the run where that is what faces the walker, the long side otherwise.
        const cap = Math.abs(run) > Math.abs(face)*1.4 && i === (run < 0 ? 0 : n-1)
        const side = Math.sign(cap ? run : face) || 1, size = cap ? Math.min(1, half*.85/.42) : 1
        const post = (key, du, y, wide, tall, tint, proud = 0) => {
          const out = (cap ? (len-.09)/2 + .03 : shoulder + (crest - shoulder)*(.6 - .36)/.64 + .006) + proud // one flat sheet, however the face slopes
          const a = cap ? u + side*out : u + du*size, c = cap ? du*size : side*out
          const thinX = cap === long
          box(key, x + (long ? a : c), y, z + (long ? c : a), thinX ? .02 : wide*size, tall, thinX ? wide*size : .02, tint)
        }
        post('leaf', 0, h*.6, .42, .46, 0x8f8a76)
        post('leaf', 0, h*.73, .34, .1, 0x8a3a30, .008)
        for (const k of [.58, .52, .46]) post('leaf', -.03, h*k, .3 - (k-.46), .022, 0x2a2a2a, .008)
        post('cover', .17, h*.36, .1, .08, 0x77746c, .012)
      }
    }
  }

  // Two sprayed digits, seven strokes each.
  function stencil(mark, flip, value, y) {
    const strokes = [0x3f,0x06,0x5b,0x4f,0x66,0x6d,0x7d,0x07,0x7f,0x6f]
    const layout = [[0,.1,1],[.055,.05,0],[.055,-.05,0],[0,-.1,1],[-.055,-.05,0],[-.055,.05,0],[0,0,1]]
    String(value).split('').forEach((digit, i) => layout.forEach(([dx, dy, flat], bit) => {
      if (!(strokes[+digit] >> bit & 1)) return
      // Three dabs to a stroke, some flaked away, none quite in line.
      for (let k = -1; k <= 1; k++) {
        const n = Math.abs(Math.sin((value*31 + i*17 + bit*7 + k*3)*12.9898)*43758.5453)%1
        if (n < .2) continue
        mark('leaf', flip*((i - .5)*.19 + dx + (flat ? k*.03 : (n - .5)*.008)), y + dy + (flat ? (n - .5)*.008 : k*.028),
          flat ? .022 + n*.012 : .02 + n*.01, flat ? .02 + n*.01 : .02 + n*.012, n < .55 ? 0x6a6248 : 0x8c7f55)
      }
    }))
  }

  function parapet(b) {
    const { x, z, w, h, d } = b
    box('stone', x, (h-.12)/2, z, w-.06, h-.12, d-.06, 0x8d877d)
    box('concrete', x, h-.06, z, w+.05, .12, d+.05, 0x99948a, .035)
    const long = w > d, span = long ? w : d
    for (let u = -span/2+.3; u <= span/2; u += 4.4) box('concrete', x+(long?u:0), h/2, z+(long?0:u), long?.5:w+.04, h, long?d+.04:.5, 0x8a857c, .03)
  }

  function wall(b, index) {
    const { x, z, w, h, d } = b
    const long = w >= d, span = long ? w : d, deep = long ? d : w
    const key = h > 3 ? (index%3 ? 'brick' : 'concrete') : 'brick'
    box(key, x, h/2, z, w-.05, h-.08, d-.05, key === 'brick' ? 0x858e92 : 0x97958e)
    box('concrete', x, h-.06, z, w+.06, .12, d+.06, 0xa19c92, .03)
    box('concrete', x, .14, z, w+.02, .28, d+.02, 0x5d5a55, .015)
    const n = Math.max(1, Math.round(span/2.6))
    for (let i = 0; i <= n; i++) {
      const u = -span/2 + .17 + (span-.34)*i/n
      box('concrete', x+(long?u:0), h/2, z+(long?0:u), long?.34:deep+.03, h-.04, long?deep+.03:.34, 0x8f8b83, .025)
    }
    if (h > 3) for (const s of [-1,1]) {
      const off = s*(deep/2+.045), a = -span/2+.4, c = span/2-.4
      rod('iron', [x+(long?a:off), h-.55, z+(long?off:a)], [x+(long?c:off), h-.55, z+(long?off:c)], .045, 0x6a6258)
      for (let u = -span/2+1.3; u < span/2-.8; u += 2.6) {
        box('iron', x+(long?u:s*(deep/2+.03)), 1.5, z+(long?s*(deep/2+.03):u), long?.5:.06, .66, long?.06:.5, 0x777d7a, .012)
        rod('trim', [x+(long?u:off), 1.83, z+(long?off:u)], [x+(long?u:off), h-.55, z+(long?off:u)], .018, 0xffffff)
      }
    }
  }

  // Covered halls: cast slab, deep joists and ducting overhead; the taller one carries a floor of flats.
  function hall(b, index) {
    const { x, y, z, w, h, d } = b
    box('concrete', x, y+.14, z, w, .28, d, 0x6f6c66)
    box(h > 1.4 ? 'concrete' : 'iron', x, y+h-.06, z, w+.12, .12, d+.12, 0x77736c, .03)
    for (let u = -w/2+.35; u < w/2; u += 1.75) box('concrete', x+u, y-.015, z, .22, .06, d-.1, 0x8a867e, .012)
    for (const s of [-1,1]) {
      box('concrete', x, y+.12, z+s*(d/2+.02), w+.1, .34, .12, 0x8d897f, .025)
      box('concrete', x+s*(w/2+.02), y+.12, z, .12, .34, d+.1, 0x8d897f, .025)
    }
    rod('iron', [x-w/2+.2, y-.16, z-d*.22], [x+w/2-.2, y-.16, z-d*.22], .13, 0x8b9092, 8)
    for (const k of [.18,.24]) rod('trim', [x-w/2+.2, y-.07, z+d*k], [x+w/2-.2, y-.07, z+d*k], .025, 0xffffff)
    for (let u = -w/2+1.2; u < w/2; u += 2.6) for (const s of [-1,1]) rod('trim', [x+u+s*.13, y, z-d*.22], [x+u+s*.13, y-.16, z-d*.22], .012, 0xffffff)
    // Dead fluorescent fittings.
    for (let u = -w/2+2; u < w/2-1; u += 3.4) {
      box('trim', x+u, y-.07, z+d*.02, 1.3, .09, .24, 0xaaaaaa, .02)
      box('glass', x+u, y-.12, z+d*.02, 1.2, .03, .14, 0xffffff)
    }
    if (h <= 1.4) return
    const key = 'plaster', tint = index%2 ? 0x76848a : 0x93836e
    box(key, x, y+h/2+.1, z, w-SKIN*2, h-.32, d-SKIN*2, tint)
    for (const [nx,nz] of [[0,1],[1,0],[0,-1],[-1,0]]) {
      const width = nx ? d : w, depth = nx ? w : d
      const f = face(x+nx*depth/2, z+nz*depth/2, nx, nz)
      const half = width/2 - (nx ? SKIN : 0), n = Math.floor(half*2/2.1), bay = half*2/n
      const open = Array.from({ length: n }, (_, j) => ({ u: -half+bay*(j+.5), w: 1.05, y0: y+.75, y1: y+h-.55 }))
      band(f, key, tint, -half, half, y+.28, y+h-.12, open)
      for (const [j,o] of open.entries()) {
        windowAt(f, o.u, o.y0, o.w, o.y1-o.y0, (j+nx*2+nz) === 1 ? 'candle' : 'glass')
        f.put('concrete', o.u, o.y0-.045, .03, o.w+.2, .09, .15, 0xa8a297, .02)
      }
    }
  }

  function planter(b) {
    const { x, z, w, h, d } = b
    for (const s of [-1,1]) {
      box('stone', x, h/2, z+s*(d/2-.14), w, h, .28, 0xa19a8e, .045)
      box('stone', x+s*(w/2-.14), h/2, z, .28, h, d-.56, 0x978f84, .045)
    }
    box('concrete', x, h-.14, z, w-.5, .14, d-.5, 0x2b2119)
    // December: bare canes and last summer's stalks, bent over by the rain.
    const twig = (from, dir, len, thick, depth) => {
      const to = [from[0]+dir[0]*len, from[1]+dir[1]*len, from[2]+dir[2]*len]
      rod('planks', from, to, thick, 0x4a3b2c, 3)
      if (depth) for (let k = 0; k < 2; k++) twig(to, [dir[0]+(rand()-.5)*1.3, dir[1]*.6+rand()*.45-.12, dir[2]+(rand()-.5)*1.3], len*(.55+rand()*.25), thick*.6, depth-1)
    }
    for (let i = 0; i < (low ? 9 : 17); i++)
      twig([x + (rand()-.5)*(w-.8), h-.1, z + (rand()-.5)*(d-.8)], [(rand()-.5)*.6, 1, (rand()-.5)*.6], .14 + rand()*.26, .012, 2)
    for (let i = 0; i < 46; i++) {
      const g = new T.CircleGeometry(.035 + rand()*.04, 5).rotateX(-Math.PI/2 + (rand()-.5)*.6).rotateY(rand()*6)
      add('leaf', g.translate(x + (rand()-.5)*(w-.6), h - .05 + rand()*.02, z + (rand()-.5)*(d-.6)), [0x2e2416,0x3a2c18,0x231d12][i%3])
    }
  }

  washing(add, rod, [-21.02, 2.75, 1.4], [-17.48, 2.62, 1.6])

  let house = 0
  for (const [i, b] of boxes.entries()) {
    if (b.kind === 'lodge') building(b, house++)
    else if (b.kind === 'curb' && Math.min(b.w, b.d) > 1.55) tarpedCart(b, add, rod, false)
    else if (b.kind === 'curb') (Math.max(b.w, b.d) > 12 ? parapet : barrier)(b)
    else if (b.kind === 'bin') {
      // By the baths a skip was one black slab in the middle of the view; a sheeted cart takes the light.
      if (b.x === -10.5 && b.z === -26) tarpedCart(b, add, rod)
      else if (b.w > 4.4 && b.h > 2 && b.z > 16) tarpedCart(b, add, rod)
      else if (b.tone === 1) crates(b)
      else if (b.tone === 2 && b.h < 1.6) blocks(b)
      else skip(b, i)
    } else if (b.kind === 'panel') {
      if (b.h < 2.7 && Math.min(b.w, b.d) > 1.1 && b.tone === 2) blocks(b)
      else wall(b, i)
    } else if (b.kind === 'spruce') planter(b)
    else if (b.kind === 'canopy') hall(b, i)
    else throw new Error('Unmapped footprint: ' + b.kind)
  }

  // Walkways over the alleys tie the lone shop on South Quay into its street. All above head height.
  function bridge(x0, x1, z0, z1) {
    const x = (x0+x1)/2, w = x1-x0, z = (z0+z1)/2, d = z1-z0, lo = 3.12, hi = 5.02
    box('concrete', x, lo+.09, z, w+.1, .18, d, 0x6a665e, .03)
    box('concrete', x, hi+.06, z, w+.24, .12, d, 0x77736c, .025)
    for (const nx of [1, -1]) {
      const f = face(x + nx*w/2, z, nx, 0)
      const n = Math.max(2, Math.floor(d/1.7)), bay = d/n
      const open = Array.from({ length: n }, (_, j) => ({ u: -d/2 + bay*(j+.5), w: .92, y0: lo+.66, y1: hi-.3 }))
      band(f, 'plaster', 0x75858a, -d/2, d/2, lo+.18, hi, open)
      for (const [j, o] of open.entries()) {
        windowAt(f, o.u, o.y0, o.w, o.y1-o.y0, nx > 0 && j === 1 ? 'lantern' : 'glass')
        f.put('concrete', o.u, o.y0-.045, .03, o.w+.2, .09, .15, 0xa8a297, .02)
      }
      rod('iron', f.at(-d/2, lo-.1, -.1), f.at(d/2, lo-.1, -.1), .09, 0x77746c, 8)
      for (const s of [-1,1]) rod('iron', f.at(s*(d/2-.05), lo-1.1, .02), f.at(s*(d/2-1), lo, .02), .045, 0x5c5850, 6)
    }
  }
  // Orchid Row: a night vendor's cart under its awning, a bicycle against the wall, washing overhead.
  function vendor(x, z) {
    box('planks', x, .72, z, 1.5, .62, .74, 0x6a7a70, .03)
    box('cover', x, 1.06, z, 1.62, .07, .84, 0x9a988e, .02)
    for (const s of [-1,1]) {
      add('trim', new T.TorusGeometry(.27, .035, 6, 16).translate(x + s*.52, .3, z + .42), 0x55524c)
      for (const k of [-1,1]) rod('iron', [x+s*.72, 1.08, z+k*.36], [x+s*.72, 2.12, z+k*.36], .022, 0x8a8a86, 5)
    }
    const canopy = new T.BoxGeometry(1.9, .04, 1.15, 12, 1, 4), p = canopy.attributes.position
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - .1*Math.abs(Math.sin((p.getX(i)+.95)*Math.PI*1.6)) - p.getZ(i)*.22)
    canopy.computeVertexNormals()
    add('tarp', canopy.translate(x, 2.2, z), 0xb0604a)
    for (const [dx, r] of [[-.4,.17],[.08,.13]]) rod('iron', [x+dx, 1.09, z], [x+dx, 1.09+r*1.7, z], r, 0x9a9c9a, 12)
  }
  function bicycle(x, z) {
    for (const s of [-.52, .52]) add('trim', new T.TorusGeometry(.33, .022, 6, 20).translate(x+s, .35, z), 0x777770)
    const bb = [x-.05, .33, z], seat = [x-.2, .86, z], head = [x+.38, .84, z]
    for (const [a, c] of [[[x-.52,.35,z], bb], [bb, seat], [seat, head], [head, bb], [[x-.52,.35,z], seat], [head, [x+.52,.35,z]], [head, [x+.34,1.02,z]]]) rod('iron', a, c, .018, 0x5f7a8a, 5)
    box('planks', x-.22, .9, z, .24, .05, .1, 0x2a2420, .015)
    rod('trim', [x+.34, 1.02, z-.2], [x+.34, 1.02, z+.2], .016, 0x999999, 5)
  }
  vendor(-23.6, 22.35)
  bicycle(-26.6, 21.75)
  washing(add, rod, [-24.9, 3.05, 21.55], [-24.9, 2.9, 27.4])

  bridge(-18.4, -15.6, 24, 32)
  bridge(-16.6, -14.4, 9, 17.5)

  // Lit things that are not lamps: a second colour for when the place's own lamp is lit.
  const glows = []
  const lampVerts = () => (batches.get('lamp') || []).reduce((n, g) => n + g.attributes.position.count, 0)
  function glow(geometry, place, asleep, lit) {
    const start = lampVerts()
    add('lamp', geometry, 0xffffff, false)
    glows.push({ start, end: lampVerts(), place, asleep, lit })
  }

  // Posts and lines that would stand in a neighbour's view are there only at their own place (and the title).
  const dressed = []
  const ends = () => new Map([...batches].map(([key, list]) => [key, list.reduce((n, g) => n + g.attributes.position.count, 0)]))
  function dress(place, build) {
    const from = ends()
    build()
    for (const [key, end] of ends()) if (end > (from.get(key) || 0)) dressed.push({ place, key, start: from.get(key) || 0, end })
  }

  // Sodium bulkhead lamps: a bracket, a cast hood and a caged bowl you can see.
  const bulbs = []
  function fixture(l) {
    const { x, y, z } = l
    add('lamp', new T.SphereGeometry(.09, 10, 8).scale(1, .75, 1).translate(x, y, z), 0xffffff, false)
    bulbs.push(l)
    add('trim', new T.ConeGeometry(.24, .15, 10).translate(x, y+.11, z), 0x666055)
    for (let i = 0; i < 4; i++) {
      const a = i*Math.PI/2 + .78
      rod('trim', [x+Math.cos(a)*.14, y+.07, z+Math.sin(a)*.14], [x+Math.cos(a)*.07, y-.12, z+Math.sin(a)*.07], .008, 0xffffff, 4)
    }
    rod('trim', [x, y+.18, z], [x, y+.34, z], .025, 0xffffff)
    // Out in the open the emergency lamp stands on its own post, weighted with a block.
    if (l.pole) {
      rod('iron', [x+.34, 0, z], [x+.32, y+.34, z], .045, 0x5c5850, 8)
      rod('trim', [x+.32, y+.34, z], [x, y+.34, z], .022, 0xffffff)
      box('concrete', x+.34, .09, z, .46, .18, .46, 0x6a665e, .04)
    }
  }
  for (const l of lamps) if (l.fixture) {
    if (l.own) dress(l.stage, () => fixture(l))
    else fixture(l)
  }

  const bulbVerts = lampVerts()
  // What you know each place by.
  ridgePlaces({ add, box, rod, glow, washing, dress })

  // Sagging service cables strung between roofs.
  /** @type {[number[], number[], number][]} */
  const cables = [
    [[-15,4.9,32.4],[17,5.9,30],1.3], [[-11,4.8,20],[8.5,5.5,20],.8], [[-12.5,5.1,2],[-8.5,5.6,4],.35],
    [[8.5,5.6,3],[12,4.5,7],.3], [[-9.45,5.9,-14],[-17,5.8,-18],.5], [[-3.85,6,-18],[3.7,5,-16],.45],
    [[10.45,4.9,-9],[14,4.9,-9],.2], [[-23,4.1,-32],[13,5.6,-32.5],2], [[-27,4.5,6],[-21,3.7,19],.7], [[16.75,4.6,9],[8.5,5.7,19],.6],
    [[-25,4,13],[-17.5,5.2,8],.5],
  ]
  for (const [a, c, sag] of cables) {
    const points = Array.from({ length: 17 }, (_, i) => {
      const t = i/16
      return new T.Vector3(a[0]+(c[0]-a[0])*t, a[1]+(c[1]-a[1])*t - sag*4*t*(1-t), a[2]+(c[2]-a[2])*t)
    })
    add('trim', new T.TubeGeometry(new T.CatmullRomCurve3(points), 32, .018, 4), 0x222222)
  }

  const root = new T.Group()
  root.name = 'Rain District'
  const dressing = []
  for (const [key, list] of batches) {
    const geometry = mergeGeometries(list)
    for (const g of list) g.dispose()
    geometry.computeBoundingSphere()
    const mesh = new T.Mesh(geometry, mats[key])
    mesh.name = 'Rain District / ' + key
    mesh.castShadow = !['lamp','glass','room'].includes(key)
    mesh.receiveShadow = mesh.material.isMeshStandardMaterial
    mesh.matrixAutoUpdate = false
    root.add(mesh)
    dressing.push(chunk(mesh, dressed.filter(d => d.key === key)))
  }
  for (const [key, mat] of Object.entries(mats)) if (!batches.has(key)) mat.dispose()
  group.add(root)
  buildProps(group)

  // No painted halos: a lamp shows by its pool, its wall and the rain falling through it.
  const rain = lampRain(low ? 60 : 130)
  group.add(rain.mesh)
  // Steam off the vendor's pot and a street drain, mist creeping along two quays, and each place's own air.
  const moodIds = Object.keys(MOODS)
  const airs = Object.entries(MOODS).filter(([, m]) => m.map === 'ridge').flatMap(([id, m]) => m.steam.map(([x, y, z, rise, spread, size, alpha, warm]) =>
    ({ at: [x, y, z], rise, spread, size, alpha, warm, only: moodIds.indexOf(id) })))
  const steam = driftingSteam([...airs,
    { at: [-23.6, 1.3, 22.35], rise: 1.5, spread: .35, size: .55, alpha: .2, warm: 1 },
    { at: [3.6, .05, 17.2], rise: 2.3, spread: .7, size: 1.3, alpha: .14, warm: .4 },
    { at: [-20, .25, 27], rise: .35, spread: 4.5, size: 2.6, alpha: .09, warm: 0 },
    { at: [31.8, .2, 9], rise: .4, spread: 2.2, size: 2, alpha: .09, warm: .3 }
  ], low ? 9 : 14)
  group.add(steam.mesh)

  // Dynamic lights follow the four lamps nearest the eye (avatars, wet glints).
  const pool = Array.from({ length: 4 }, () => new T.PointLight(0xffc084, 0, 9, 2))
  group.add(...pool)
  const real = lamps.filter(l => l.fixture)
  // Unlit lamps lose their bulb and haze. Merged meshes, so rewrite their ranges.
  const bulbColor = /** @type {T.Mesh} */ (root.getObjectByName('Rain District / lamp')).geometry.attributes.color
  let version = -1
  function relight() {
    version = lampState.version
    const each = bulbVerts/bulbs.length
    bulbs.forEach((l, i) => {
      const c = lampColor(l), on = l.lit ? 3*(l.dim ?? 1) : 0
      for (let k = i*each; k < (i+1)*each; k++) bulbColor.setXYZ(k, Math.max(.004, c.r*on), Math.max(.002, c.g*on), Math.max(.001, c.b*on))
    })
    for (const g of glows) {
      const [r, gr, b] = lampState.woken && lampState.place === g.place ? g.lit : g.asleep
      for (let k = g.start; k < g.end; k++) bulbColor.setXYZ(k, r, gr, b)
    }
    bulbColor.needsUpdate = true
    for (const show of dressing) show(lampState.place)
    steam.show(moodIds.indexOf(lampState.place), lampState.place !== 'needle-lane')
  }
  let sky = null, lamp = null, before = 0
  // The places' own moving things (places-art/index.js).
  const places = createPlaces(group)
  // The place's own air: its sky and ring, the fog, and the moon behind the night crew (place-sky.js).
  function air() {
    if (!sky) return
    const mood = MOODS[lampState.place]
    if (mood && mood.map !== 'ridge') return
    lamp?.show(mood || null, { woken: lampState.woken })
    sky.show(mood, { woken: lampState.woken, id: lampState.place || '', stop: lampState.stop || 0 })
  }
  // Grid down: almost no sky. night.js set the scene for a moonlit city; the moon alone stays.
  function darken() {
    let scene = group
    while (scene.parent) scene = scene.parent
    if (!scene.isScene) return false
    for (const light of scene.children) {
      // No fill from nowhere: only the moon through the overcast, which has a direction and throws shadows.
      if (light.isHemisphereLight) light.intensity = 0
      else if (light.isDirectionalLight) light.intensity = light.castShadow ? .5 : 0
    }
    scene.environmentIntensity = .07
    sky = createPlaceSky(scene)
    lamp = scene.userData.placeLamp
    return scene
  }
  let dark = null
  return (time, camera) => {
    if (!dark) dark = darken() || null
    if (version !== lampState.version) { const TT = Date.now(); relight(); const TU = Date.now(); air(); console.log('TEMPTIME ferry relight', TU - TT, 'air', Date.now() - TU) }
    const eye = camera?.position
    sky?.frame(0, camera && camera.position.y > 0 ? eye : undefined)
    const dt = Math.min(.1, Math.max(0, time - before))
    before = time
    lamp?.frame(dt)
    // The floor's mirror camera looks from below; only the eye above steers the places.
    if (eye && eye.y > 0) places.frame(dt, eye)
    if (eye) {
      // The place's key lamp always keeps one real light; the rest go to the lamps nearest the eye.
      const key = lamps.find(l => l.key && l.lit)
      const sorted = real.filter(l => l.lit && l !== key).map(l => ({ l, d2: (l.x-eye.x)**2 + (l.z-eye.z)**2 })).sort((a, b) => a.d2-b.d2)
      const edge = sorted[pool.length - (key ? 1 : 0)]?.d2 ?? 1e4
      if (key) sorted.unshift({ l: key, d2: 0 })
      pool.forEach((light, i) => {
        rain.lamp(i, sorted[i]?.l)
        if (!sorted[i]) return void (light.intensity = 0)
        const { l, d2 } = sorted[i]
        light.position.set(l.x, l.y-.15, l.z)
        light.color.copy(lampColor(l))
        light.distance = l === key ? l.range : 9
        // Fade to nothing where the next lamp would take over, so none pops.
        light.intensity = (l === key ? 14 * l.power * (lampState.woken ? 1.2 : 1) : 14 * l.power * Math.min(1, (edge-d2)/(edge*.35+1))) * (l.dim ?? 1)
      })
    }
    rain.time(time)
    steam.time(time)
    mats.room.userData.time.value = time
    mats.room.userData.real.value = lampState.place === 'needle-lane' ? 0 : 1
  }
}
