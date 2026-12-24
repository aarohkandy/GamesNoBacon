import * as THREE from 'three'
import { boxes, sites } from '../shared/arena.js'
import { district } from './arena-mesh.js'
import { SCAN_METRES, scanMaps, alsoWait } from './materials.js'
import { finishCapeMaterials } from './arena-light.js'
import { graphicAtlas } from './arena-graphics.js'
import { layStreets } from './arena-paving.js'
import { addLandmarks } from './arena-landmarks.js'
import { litPlaces } from './arena-lit.js'
import { architecture, clearance as clear, coping } from './arena-facades.js'
import { glazing } from './arena-glass.js'
import { stackFreight } from './dress-cover.js'
import { grimeAtlas, wallWear } from './arena-wear.js'
import { buildCapeLife } from './arena-life.js'
import { standingWater, weather } from './weathering.js'

export { configureCapeLighting } from './arena-light.js'

// Harled stone, sooty brick, ochre distemper, slate-blue and limewash.
const paint = [0xd8d2c2, 0xa8705c, 0xc4a478, 0x8e9a9a, 0xbcae9c]
const wood = [0x2f4a42, 0x5c2e2a, 0x2b3a50, 0x46503a, 0x4a3a2c]
const ivory = 0xf6e9cc, limestone = 0xe0cbaa, dark = 0x283e43, steel = 0x4e6462
const sides = [[0,1], [1,0], [0,-1], [-1,0]]
const sizes = (b, nx) => nx ? [b.d, b.w] : [b.w, b.d]

export function buildArena(scene, quality = 'high') {
  const low = quality === 'low' || quality === 'performance'
  const { frame, build } = district(low)
  const { texture, loc } = graphicAtlas()
  const grime = grimeAtlas()
  const build3 = architecture({ frame, grime: grime.loc, low })
  let seed = 4099
  const rnd = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  function facades(b, cb) {
    for (const [nx, nz] of sides) {
      const [span, depth] = sizes(b, nx)
      const x = b.x + nx * depth / 2, z = b.z + nz * depth / 2
      if (Math.abs(x) < 36.2 && Math.abs(z) < 36.2) cb(frame(x,z,nx,nz), span, nx, nz)
    }
  }
  function sign(f, key, u, y, w, h, depth = .16) {
    if (!low && w > .7) {
      for (const side of [-1,1]) f.solid(u + side*w*.367,y,depth*.33,.082,h*.91,depth*.68,steel,'metal')
      f.face(u,y - h / 2 - .136,.032,w + .076,.392,0xffffff,'weather',loc.drip)
    }
    f.solid(u, y, depth - .031, w + .054, h + .054, .06, dark, 'metal')
    f.face(u, y, depth + .002, w, h, 0xffffff, 'graphics', loc[key])
  }

  function causeway(b) {
    const { x,z,w,d,h,y,tone } = b
    const bridge = frame(x,z)
    const jamb = y - .83
    if (x === 29 && z === 8) sign(frame(x,z + d / 2),'MERCADO',0,y + .73,2.13,.71)
    bridge.solid(0,y + h / 2,0,w,h,d,paint[tone],'plaster')
    bridge.solid(0,y + h + .065,0,w + .08,.13,d + .29,ivory,'stone')
    bridge.solid(0,y + .083,0,w,.17,d + .19,limestone,'stone')
    for (const nz of [-1,1]) {
      const f = frame(x,z + nz * d / 2,0,nz)
      // Elliptic stone archivolts with proud keystones on both portals.
      const point = (t, off, depth) => f.p(Math.sin(t) * (w / 2 + off), y - .88 + Math.cos(t) * (.89 + off), depth)
      for (let i = 0; i < 15; i++) {
        const a = (i / 15 - .5) * Math.PI, r = ((i + 1) / 15 - .5) * Math.PI
        const trim = i === 7 ? .32 : .21
        const v = i === 7 ? .161 : .116
        f.quad('stone', i % 2 ? ivory : limestone, point(a,0,v), point(r,0,v), point(r,trim,v), point(a,trim,v))
        f.quad('plaster', 0xc2ab8b, point(a,0,v), point(a,0,-d * .5), point(r,0,-d * .5), point(r,0,v))
        f.quad('plaster', paint[tone], point(a,0,.012), point(r,0,.012), f.p(Math.sin(r)*w/2,y+.02,.012), f.p(Math.sin(a)*w/2,y+.02,.012))
      }
      f.solid(0, y + h - .105, .066, w, .09, .17, ivory, 'stone')
      for (const side of [-1, 1]) f.solid(side * (w / 2 - .072), jamb / 2, .02, .159, jamb, .25, limestone, 'stone')
    }
    for (const side of [-1, 1]) {
      const interior = frame(x + side * w / 2,z,-side,0)
      const count = Math.round(d / 1.25)
      for (let i = 0; i < count; i++) {
        const u = (i + .5) * d / count - d / 2
        interior.face(u,.44,.049,d / count,.675,0xffffff,'graphics', tone === 2 ? loc.sandTile : loc.azulejo)
      }
      interior.solid(0,.802,.048,d,.054,.058,wood[tone],'metal')
      interior.solid(0,.065,.048,d,.105,.058,limestone,'stone')
    }
    // Laminated ribs follow the actual vault instead of clipping straight
    // joists through it. The return at each haunch stays flush for clearance.
    const bays = Math.max(1, Math.round((d - .72) / 2.7))
    for (let k = -bays; k <= bays; k++) {
      const v = k * (d - .72) / (2 * bays)
      const rib = (i, side, outer = false) => {
        const angle = (i / 15 - .5) * Math.PI
        const c = Math.cos(angle)
        const drop = outer ? -.006 : .006 + .085 * Math.max(0, 1.84 * c - .84)
        return bridge.p(Math.sin(angle) * w / 2, y - .88 + .89 * c - drop, v + side * .078)
      }
      for (let i = 0; i < 15; i++) {
        bridge.quad('timber',0x805b3d,rib(i,1),rib(i,-1),rib(i+1,-1),rib(i+1,1))
        if (!low) for (const side of [-1,1]) {
          const a = side > 0 ? i : i+1, b = side > 0 ? i+1 : i
          bridge.quad('timber',0x66492e,rib(a,side),rib(b,side),rib(b,side,true),rib(a,side,true))
        }
      }
    }
    // One shaded lamp on a drop rod from the crown of the vault: green enamel outside, the bulb and the
    // white inside of the shade lit. The lamp grid lights the brick above it and the setts below.
    bridge.solid(0,y - .2,0,.034,.4,.034,dark,'metal')
    bridge.solid(0,y - .43,0,.11,.06,.11,dark,'metal')
    const shade = (top, bottom, drop) => {
      const at = (k, r, yy) => bridge.p(Math.sin(k / 8 * Math.PI * 2) * r, yy, Math.cos(k / 8 * Math.PI * 2) * r)
      for (let k = 0; k < 8; k++) {
        bridge.quad('metal',0x2f4a3c,at(k,top,y - .46),at(k + 1,top,y - .46),at(k + 1,bottom,y - .46 - drop),at(k,bottom,y - .46 - drop))
        bridge.quad('glow',0xffedc5,at(k,top,y - .47),at(k,bottom,y - .47 - drop),at(k + 1,bottom,y - .47 - drop),at(k + 1,top,y - .47))
      }
    }
    shade(.06,.27,.22)
    bridge.solid(0,y - .62,0,.1,.1,.1,0xfff2d0,'glow')
    bridge.solid(0,y - .69,0,.07,.04,.07,0x8a6a2c,'metal')
    build3.lamps.push(bridge.p(0,y - .66,0))
    bridge.top(0,.009,0,w,d,0xd1c1a8,'paving')
    bridge.top(0,.017,0,Math.min(3.35,w-.62),Math.min(2.44,d-.25),0xffd5a7,'lightPool',loc.light)
    for (const sign of [-1,1]) bridge.top(sign*(w/2-.26),.012,0,.19,d,0xa76543,'stone')
  }

  function crate(b) {
    const { x,z,w,d,h,tone } = b
    const steelBody = [0x47564a, 0x8a5a3a, 0x8a8a80][tone]
    const edge = [0x344e50, 0x594935, 0x4e615f][tone]
    const f = frame(x,z)
    f.solid(0,h / 2,0,w,h,d,steelBody,'metal')
    for (const sign of [-1,1]) {
      f.solid(0,h / 2 + sign * (h / 2 - .087),0,w + .08,.16,d + .08,edge,'metal')
      for (const sz of [-1,1]) f.solid(sign * (w / 2 - .047),h / 2,sz * (d / 2 - .047),.16,h + .048,.16,edge,'metal')
    }
    facades(b, (s, span) => {
      const n = Math.floor(span / .28)
      for (let i = 1; i < n; i++) {
        const u = (i / n - .5) * span
        s.solid(u,h / 2,.022,.069,h - .31,.054,steelBody,'metal')
      }
      s.face(-span * .5 + .37,h - .349,.053,.422,.229,0xffffff,'graphics',loc.serial)
      s.face(span * .5 - .36,.23,.052,.456,.115,0xffffff,'graphics',loc.hazard)
      if (h > 1.35 && span > 1.6) s.face(0,h * .48,.054,1.09,.53,0xffffff,'graphics',loc.WX)
      for (const side of [-1,1]) s.solid(side * (span / 2 - .215),h - .145,.065,.106,.229,.075,0xc8c0a8,'metal')
    })
  }
  // Moss at the foot of anything built of masonry that stands on the ground.
  function mossed(b) {
    facades(b, (f, span) => {
      const n = Math.max(1, Math.round(span / 3))
      for (let i = 0; i < n; i++) {
        const u = (i + .5) * span / n - span / 2
        if (rnd() < .45 && clear(f, u, .6, .2)) mark(f, 'moss', u + rnd() - .5, .34, .052, span / n * .7, .55)
      }
    })
  }
  function mark(f, tile, u, y, v, w, h) {
    const [l, bottom, r, , , top] = grime.loc[tile]
    // Stains may be turned over for variety; lettering never is.
    const turn = rnd() < .5 && tile !== 'bonded' && tile !== 'dock'
    f.face(u, y, v, w, h, 0xffffff, 'grime', turn ? [r, bottom, l, bottom, l, top, r, top] : [l, bottom, r, bottom, r, top, l, top])
  }
  function partition(b) {
    const { x,z,w,d,h,tone } = b
    const plant = b.kind === 'planter'
    const f = frame(x,z)
    const tall = !plant && h >= 1.5
    const skin = tall ? (tone === 2 ? 'plaster' : 'brick') : 'rubble'
    const color = tall ? (tone === 2 ? paint[tone] : [0xc2a89c, 0xb09488, 0xcab4a4, 0xa89086, 0xb8a094][tone]) : 0xc2c4c2
    // Two lifts, so the foot darkens over the same height as every other wall.
    f.solid(0, h - .1, 0, w - .02, .12, d - .02, color, skin)
    f.solid(0, Math.min(.84, h - .16) / 2, 0, w, Math.min(.84, h - .16), d, color, skin)
    if (h - .16 > .84) f.solid(0, (.84 + h - .16) / 2, 0, w, h - .16 - .84, d, color, skin)
    coping(frame, b, rnd)
    mossed(b)
    facades(b, (s, span) => {
      // A dressed footing, and on the long walls piers that take the thrust.
      for (let u = -span / 2; u < span / 2 - .05;) {
        let len = .6 + rnd() * .6
        if (span / 2 - u - len < .3) len = span / 2 - u
        s.solid(u + len / 2, .1, .016, len - .014, .2 + rnd() * .05, .05, [0xa89c88, 0x948a78, 0xc2b59e][Math.floor(rnd() * 3)], 'stone')
        u += len
      }
      if (!tall || span < 3.4) return
      const n = Math.floor(span / 3.2)
      for (let i = 0; i <= n; i++) {
        const u = (i / n - .5) * (span - .46)
        s.solid(u, (h - .2) / 2, .032, .4, h - .2, .07, color, skin)
        s.solid(u, h - .24, .05, .5, .1, .1, 0xc2b59e, 'stone')
        s.solid(u, .2, .045, .5, .4, .09, 0xa89c88, 'stone')
        if (i < n && h > 2.3 && !low) {
          const mid = u + (span - .46) / n / 2
          if (!clear(s, mid, 1.4) || (x === -.575 && z === -22.5) || Math.abs(z) < 9 && w > 4) continue
          s.face(mid, 1.62, .004, .7, .62, 0x14181a, 'flat')
          for (let k = -2; k <= 2; k++) s.solid(mid + k * .14, 1.62, .02, .024, .64, .024, 0x5e4132, 'metal')
          s.solid(mid, 1.28, .03, .86, .09, .11, 0xc2b59e, 'stone')
          s.solid(mid, 1.97, .02, .9, .14, .08, 0xc2b59e, 'stone')
          mark(s, 'streak', mid, .9, .008, .8, .8)
        }
      }
    })
    if (plant) {
      // A loading plinth: tarred timbers on the stone, a hawser coiled on top.
      const along = w > d, len = (along ? w : d) - .3
      for (const k of [-.32, 0, .32]) f.solid(along ? 0 : k, h + .04, along ? k : 0, along ? len : .26, .07, along ? .26 : len, 0x4a3b30, 'timber')
      for (let turn = 0; turn < 3; turn++) {
        const r = .36 - turn * .045, y = h + .11 + turn * .065, c = along ? len * .24 : 0, e = along ? 0 : len * .24
        for (let i = 0; i < 14; i++) {
          const a = i * Math.PI / 7, to = (i + 1) * Math.PI / 7
          const p = (t, rr, yy) => f.p(c + Math.cos(t) * rr, yy, e + Math.sin(t) * rr)
          f.quad('timber', 0x9a8a68, p(a, r, y + .03), p(to, r, y + .03), p(to, r - .075, y + .03), p(a, r - .075, y + .03))
          f.quad('timber', 0x6f6048, p(a, r, y - .03), p(to, r, y - .03), p(to, r, y + .03), p(a, r, y + .03))
        }
      }
    }
  }
  // Lanterns and cable on the start arch and the observatory wall.
  function gate() {
    const arch = frame(0,21.5)
    for (const x of [-1.825,1.825]) {
      build3.lantern(arch,x,5.131)
      arch.solid(x,5.506,.073,.034,.416,.043,0x3b4848,'fitting')
    }
    const obs = frame(-.575,-24,0,-1)
    for (const side of [-1,1]) {
      build3.lantern(obs,side*1.68,2.494)
      obs.solid(side*1.68,2.76,.057,.035,.267,.044,0x3b4848,'fitting')
    }
  }
  // The upper floor over the bonded store's passage.
  function upper({ x, z, w, d, h, y, tone }) {
    const f = frame(x,z)
    f.solid(0,y + h / 2,0,w,h,d,[0xc2a89c, 0xb09488, 0xcab4a4, 0xa89086, 0xb8a094][tone],'brick')
    f.solid(0,y + .1,0,w,.2,d + .1,limestone,'stone')
    f.solid(0,y + h - .2,0,w,.085,d + .18,0xa4867a,'brick')
    f.solid(0,y + h - .1,0,w,.085,d + .28,0xa4867a,'brick')
    for (const nz of [-1, 1]) {
      const face = frame(x, z + nz * d / 2, 0, nz)
      mark(face, 'bonded', 0, y + 1.05, .02, w - .1, (w - .1) * .19)
    }
  }
  layStreets(frame, loc, grime.loc, low)
  addLandmarks(frame, low)
  gate()
  const live = typeof window !== 'undefined' && typeof Image !== 'undefined'
  const cargo = []
  for (const b of boxes) {
    // client/city-changes.js draws what can change.
    if (b.kind === 'plug' || b.kind === 'wheel') continue
    if (b.kind === 'upper') { upper(b); continue }
    // In a browser the cargo is stacked scanned cases, not a painted block.
    if (b.kind === 'cargo' && live) { cargo.push(b); continue }
    if (!b.y) facades(b,(f,w) => wallWear(f,loc,w,b.kind,low))
    if (b.kind === 'house') build3.house(b, clear, sign)
    else if (b.kind === 'arch') causeway(b)
    else if (b.kind === 'cargo') crate(b)
    else partition(b)
  }
  for (const s of sites) {
    const f = frame(s.x,s.z)
    const color = s.id === 'A' ? 0xb4603e : 0x3a6c70
    const p = (a,r) => f.p(Math.sin(a) * r, .017, Math.cos(a) * r)
    for (let i = 0; i < 96; i++) {
      const l = i * Math.PI / 48, r = (i + 1) * Math.PI / 48
      // Painted on the setts, so the joints carry through it and boots have worn gaps.
      if (i % 7 !== 3) f.quad('paving',color,p(l,s.r),p(r,s.r),p(r,s.r - .18),p(l,s.r - .18))
      if (i % 3 !== 0) f.quad('paving',ivory,p(l,s.r - .24),p(r,s.r - .24),p(r,s.r - .3),p(l,s.r - .3))
    }
    f.top(0,.02,0,3.86,2.02,0xffffff,'graphics',loc['floor' + s.id])
  }
  const placard = (x,z,nx,nz,id,y,w,h,v = .16) => sign(frame(x,z,nx,nz),id,0,y,w,h,v)
  placard(0,21.5,0,1,'CAPE SOLIS',4.62,2.84,.94)
  placard(-2.81,21.5,0,1,'AL',4.64,1.25,.73)
  placard(2.81,21.5,0,1,'BR',4.64,1.25,.73)
  placard(-3.5,-24,0,-1,'AR',1.84,1.88,1.04)
  placard(2.5,-24,0,-1,'BL',1.84,1.88,1.04)
  placard(-.5,-24,0,-1,'SECTOR 07',1.86,2.56,.96)
  placard(-1.25,8,0,1,'PONENTE',1.88,2.29,.84)
  placard(-3.22,8,0,1,'AL',1.88,1.09,.59)
  placard(.72,8,0,1,'BR',1.88,1.09,.59)
  placard(-22.24,-18.5,0,1,'A',3.43,2.58,1.17)
  placard(31,-10,-1,0,'B',3.55,2.45,1.12)
  placard(22,-20,0,1,'B',3.42,2.31,1.1)
  placard(-31.25,-16,1,0,'A',3.5,2.14,1)
  placard(-23.25,21,0,1,'MERIDIAN',4.32,2.26,.74)
  placard(-17,2,0,1,'AL',4.51,1.53,.82)
  placard(18.28,8,0,1,'BR',4.51,1.53,.82)
  placard(24.1,15.5,0,1,'VIVERO',3.35,2.34,.85)
  placard(-.25,-11.5,0,1,'LA BRISA',4.75,2.5,.93)
  const group = build(texture, grime.texture)
  finishCapeMaterials(group, low)
  finishNewMaterials(group)
  dirty(group)
  group.add(glazing(build3.panes))
  // Where the lanterns hang, for whoever lights them.
  group.userData.lamps = build3.lamps
  scene.add(group, litPlaces())
  stackFreight(scene, cargo, low)
  buildCapeLife(scene, low)
  return group
}

// Smooth limewashed render at 2 m to the tile; the shared plaster scan reads as cracked leather here.
function harled() {
  const loader = new THREE.TextureLoader()
  return ['color', 'normal'].map(kind => {
    // The tests stand the map up on a mock canvas, with nothing to load images with.
    if (typeof document === 'undefined' || !document.createElementNS) return new THREE.Texture()
    let done
    alsoWait(new Promise(resolve => done = resolve))
    const map = loader.load('/dress/tex/painted_plaster_wall-' + kind + '.jpg', done, undefined, done)
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.anisotropy = 4
    if (kind === 'color') map.colorSpace = THREE.SRGBColorSpace
    return map
  })
}

// The new batches take the same scans as the old, at their true size.
function finishNewMaterials(group) {
  const plaster = /** @type {import('three').Mesh} */ (group.getObjectByName('Solis / plaster'))
  if (plaster) {
    const material = /** @type {import('three').MeshStandardMaterial} */ (plaster.material)
    const [map, normalMap] = harled()
    Object.assign(material, { map, normalMap, roughnessMap: null, bumpMap: material.bumpMap && map, bumpScale: .03, roughness: .84 })
    material.normalScale.setScalar(.6)
    material.color.setRGB(2.1, 2.1, 1.95)
    const uv = plaster.geometry.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * SCAN_METRES.concrete / 2, uv.getY(i) * SCAN_METRES.concrete / 2)
  }
  // Brick: real flat courses from a scan washed to pale grey, so the vertex colours alone make it red,
  // yellow or sooty. Little relief and no shine: brick close to, a quiet wall across the street.
  const brick = /** @type {import('three').Mesh} */ (group.getObjectByName('Solis / brick'))
  if (brick) {
    const material = /** @type {import('three').MeshStandardMaterial} */ (brick.material)
    const scan = scanMaps('brick_pale')
    Object.assign(material, { map: scan.map, normalMap: scan.normalMap, roughnessMap: scan.roughnessMap, roughness: .94 })
    material.normalScale.setScalar(.35)
    material.color.setRGB(3.45, 3.2, 2.65)
    const uv = brick.geometry.getAttribute('uv')
    const k = SCAN_METRES.brick / SCAN_METRES.brick_pale
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * k, uv.getY(i) * k)
  }
  // Sills and string courses are small: at full strength the stone's noise chews every one alike.
  const stone = /** @type {import('three').Mesh} */ (group.getObjectByName('Solis / stone'))
  if (stone) {
    const material = /** @type {import('three').MeshStandardMaterial} */ (stone.material)
    material.bumpScale = .03
    material.normalScale?.setScalar(.3)
  }
  const set = { slate: ['slate', [1.5, 1.6, 1.75], .55], flags: ['concrete', [5.2, 5.9, 6.6], .62], gutter: ['cobbles', [.55, .62, .72], .24] }
  for (const [name, [id, gain, rough]] of /** @type {[string, [string, number[], number]][]} */ (Object.entries(set))) {
    const mesh = group.getObjectByName('Solis / ' + name)
    if (!mesh) continue
    const material = /** @type {import('three').MeshStandardMaterial} */ (/** @type {import('three').Mesh} */ (mesh).material)
    const scan = scanMaps(id)
    Object.assign(material, { map: scan.map, normalMap: scan.normalMap, roughnessMap: scan.roughnessMap, roughness: rough })
    material.color.setRGB(gain[0], gain[1], gain[2])
    // Slates and gutter setts carry their own courses; flags are read off the ground in metres.
    if (name === 'flags') {
      const uv = /** @type {import('three').Mesh} */ (mesh).geometry.getAttribute('uv')
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4 / SCAN_METRES[id], uv.getY(i) * 4 / SCAN_METRES[id])
    }
  }
}

// Splash, soot, streaks and uneven damp shine on everything built, at its true size. The setts are
// arena-light.js's; the gutters beside them stand full.
function dirty(group) {
  const wall = { splash: 1, streak: .7, crevice: .7, patches: 1, wet: 0, rough: .35, soot: .3 }
  const surfaces = {
    brick: { ...wall, rough: .12, range: [.86, .97] }, plaster: wall, rubble: wall,
    stone: { ...wall, splash: .8, rough: .4 },
    timber: { ...wall, streak: .5, soot: 0 },
    metal: { ...wall, splash: .5, crevice: .4, patches: .6, soot: 0 },
    fitting: { ...wall, splash: 0, crevice: .4, patches: .6, soot: 0 },
    slate: { splash: 0, streak: .4, crevice: .8, patches: 1, wet: .4, rough: .3, soot: .6 },
    flags: { splash: 0, streak: 0, crevice: 1, patches: 1, wet: .5, rough: .3, soot: 0 }
  }
  for (const mesh of /** @type {import('three').Mesh[]} */ (group.children)) {
    const material = /** @type {import('three').MeshStandardMaterial} */ (mesh.material)
    const kind = mesh.name.slice('Solis / '.length)
    if (kind === 'gutter') standingWater(material, { cover: .55, tile: 2, ruts: [], rain: 1, mud: [.01, .008, .006] })
    else if (surfaces[kind]) weather(material, surfaces[kind])
  }
}

