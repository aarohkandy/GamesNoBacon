import { boxes, sites } from '../shared/arena.js'
import { district } from './arena-mesh.js'
import { finishCapeMaterials } from './arena-light.js'
import { graphicAtlas } from './arena-graphics.js'
import { layStreets } from './arena-paving.js'
import { addLandmarks } from './arena-landmarks.js'
import { facadeDetails } from './arena-facades.js'
import { stackFreight } from './dress-cover.js'
import { placeProps } from './dress-kit.js'
import { contact, wallWear } from './arena-wear.js'
import { buildCapeLife } from './arena-life.js'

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
  const details = facadeDetails(loc, low)
  let seed = 15391
  const rnd = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  const pick = n => Math.floor(rnd() * n)
  function facades(b, cb) {
    for (const [nx, nz] of sides) {
      const [span, depth] = sizes(b, nx)
      const x = b.x + nx * depth / 2, z = b.z + nz * depth / 2
      if (Math.abs(x) < 36.2 && Math.abs(z) < 36.2) cb(frame(x,z,nx,nz), span, nx, nz)
    }
  }
  function clear(f, u, height = 1.6, reach = .38) {
    const [x,,z] = f.p(u, height, reach)
    return !boxes.some(b => Math.abs(b.x - x) <= b.w / 2 && Math.abs(b.z - z) <= b.d / 2 && b.y <= height && b.y + b.h > height)
  }

  function sign(f, key, u, y, w, h, depth = .16) {
    if (!low && w > .7) {
      for (const side of [-1,1]) f.solid(u + side*w*.367,y,depth*.33,.082,h*.91,depth*.68,steel,'metal')
      f.face(u,y - h / 2 - .136,.032,w + .076,.392,0xffffff,'weather',loc.drip)
    }
    f.solid(u, y, depth - .031, w + .054, h + .054, .06, dark, 'metal')
    f.face(u, y, depth + .002, w, h, 0xffffff, 'graphics', loc[key])
  }

  function shutter(f, u, y, w, h, color) {
    f.solid(u, y, .075, w, h, .105, color, 'timber')
    for (const dy of [-.4, .4]) f.face(u, y + dy * h, .131, w, .054, dark)
    if (!low) {
      const n = Math.ceil(h / .13)
      for (let i = 1; i < n; i++) f.face(u, y - h / 2 + i * h / n, .13, w * .81, .018, dark)
    }
  }
  function windowBay(f, u, y, color, style, balcony) {
    const w = style === 3 ? 1.42 : 1.04, h = style === 0 ? 1.12 : 1.46
    const sill = y - h / 2
    f.face(u, y, .011, w + .32, h + .27, limestone, 'stone')
    f.face(u, y, .017, w + .1, h + .1, dark)
    f.face(u, y, .023, w - .04, h - .04, style === 2 ? 0x1c2a2e : 0x2b3c42, 'metal')
    f.face(u, y - h * .26, .026, w - .04, h * .44, 0x18272c, 'metal')
    // A few lamps are still burning from the night shift.
    const [lx,,lz] = f.p(u, y, 0)
    const lit = style !== 2 && Math.abs(Math.sin(lx * 7.3 + lz * 3.1 + y) * 437) % 1 < .14
    if (lit) f.face(u, y - h * .06, .029, w - .08, h * .82, 0x6e4a26, 'glow')
    if (!low && style !== 2 && !lit) {
      // A cool strip of reflected sky sits behind the sash and lowered blinds.
      const horizon = .17 + .071 * Math.sin(u * 2.4 + y)
      const pane = (a, b) => f.p(u + a * (w - .065), y + b * h, .031)
      f.quad('metal', 0x779ba7, pane(-.5,horizon), pane(.5,horizon + .085),
        pane(.5,.44), pane(-.5,.44))
    }
    f.solid(u, y + h * .5 + .1, .076, w + .32, .13, .19, ivory, 'stone')
    f.solid(u, sill - .064, .089, w + .36, .13, .215, ivory, 'stone')
    f.face(u,y,.037,w-.038,h-.041,0xe9e6d8,'weather',loc.recess)
    f.face(u, y, .041, .055, h, ivory)
    f.face(u, y + h * .12, .042, w, .045, ivory)
    if (style === 1 || style === 2) {
      for (const side of [-1, 1]) shutter(f, u + side * (style === 1 ? w * .761 : w * .25), y, w * .482, h, color)
    }
    details.window(f,u,y,w,h,balcony)
    if (balcony) {
      const width = 2.16
      f.solid(u, sill - .13, .37, width, .14, .84, limestone, 'stone')
      for (const dy of [.15, .69]) f.solid(u, sill + dy, .762, width - .06, .044, .053, dark, 'metal')
      for (const side of [-1, 1]) {
        f.solid(u + side * .995, sill + .69, .38, .048, .05, .77, dark, 'metal')
        f.solid(u + side * .995, sill + .31, .758, .055, .76, .055, dark, 'metal')
      }
      for (let i = -5; i <= 5; i++) f.face(u + i * .174, sill + .31, .762, .023, .74, dark)
    }
  }
  // Drying nets and their cork floats, hung from pegs where a wall has no window.
  function netting(f, u, pattern) {
    const top = 2.55, cord = 0x6d6550
    f.solid(u, top + .03, .07, 1.62, .06, .08, 0x4a3b30, 'timber')
    const drop = x => 1.35 + .45 * Math.abs(Math.sin(x * 2.3 + pattern))
    for (let i = -5; i <= 5; i++) {
      const x = i * .145, sag = drop(x)
      f.face(u + x, top - sag / 2, .085 + .02 * Math.cos(i * 1.7), .011, sag, cord)
    }
    for (let j = 1; j < 9; j++) {
      for (let i = -5; i < 5; i++) {
        const a = i * .145, b = a + .145, y = top - j * .19
        if (top - y > drop(a)) continue
        const sag = .025 * Math.sin((i + j) * 1.3)
        f.quad('flat', cord, f.p(u + a, y - sag, .09), f.p(u + b, y + sag, .09), f.p(u + b, y + sag + .01, .09), f.p(u + a, y - sag + .01, .09))
      }
      if (j % 3 === 0) f.solid(u + ((j * 5) % 11 - 5) * .11, top - j * .17, .12, .09, .12, .09, 0x9a6a42, 'timber')
    }
  }
  function awning(f, u, y, width, color) {
    const n = 9, step = width / n
    for (let i = 0; i < n; i++) {
      const l = u - width / 2 + i * step, r = l + step
      const a = f.p(l, y, .96), b = f.p(r, y, .96), c = f.p(r, y + .34, .015), d = f.p(l, y + .34, .015)
      const col = color
      f.quad('plaster', col, a, b, c, d)
      f.quad('plaster', col, d, c, b, a)
      f.face((l + r) * .5, y - .078, .96, step, .16, col, 'plaster')
    }
    f.solid(u, y - .018, .91, width + .06, .047, .055, dark)
    for (const s of [-1,1]) {
      const x = u + s * (width / 2 - .072)
      f.solid(x,y-.014,.464,.036,.037,.899,dark,'metal')
      const a = f.p(x,y-.264,.022), b = f.p(x,y-.042,.842)
      const c = f.p(x,y-.008,.842), d = f.p(x,y-.229,.022)
      f.quad('metal',dark,a,b,c,d)
      f.quad('metal',dark,d,c,b,a)
    }
  }
  function doorway(f, u, color, n) {
    f.face(u, 1.32, .055, 1.73, 2.64, limestone, 'stone')
    f.face(u, 1.245, .066, 1.38, 2.49, dark)
    f.face(u, 1.14, .078, 1.29, 2.28, color, 'timber')
    f.face(u, 2.37, .08, 1.23, .14, 0x668b91, 'metal')
    f.face(u,1.236,.081,1.28,2.421,0xece5ce,'weather',loc.recess)
    contact(f,loc,u,1.67,.207,.319)
    if (!low) {
      f.face(u,1.143,.083,1.221,2.171,0xfff1cd,'weather',loc.chipped)
      f.top(u,.023,.569,1.77,1.12,0xddc79d,'weather',loc.wash)
      f.face(u,.079,.22,1.58,.053,0xfff4da,'weather',loc.chipped)
    }
    f.solid(u, 2.62, .094, 1.84, .13, .23, ivory, 'stone')
    f.solid(u, .055, .102, 1.62, .11, .23, limestone, 'stone')
    for (const side of [-1,1]) {
      f.solid(u + side * .77, 1.28, .085, .158, 2.56, .19, ivory, 'stone')
      f.face(u + side * .59, 1.15, .085, .08, 2.23, dark)
    }
    for (const h of [.27, 1, 2.11]) f.solid(u,h,.093,1.23,.095,.042,color,'timber')
    f.solid(u + .44, 1.07, .139, .086, .25, .04, 0xd4a96c, 'metal')
    f.solid(u + .4, 1.09, .18, .16, .036, .05, 0xdeaa62, 'metal')
    sign(f, 'number' + n, -.995 + u, 1.85, .265, .163, .092)
  }
  function house(b) {
    const { x, z, w, d, h, tone } = b
    const block = frame(x,z)
    const skin = tone === 1 || tone === 4 ? 'brick' : tone === 3 ? 'rubble' : 'plaster'
    const face = skin === 'plaster' ? paint[tone] : skin === 'brick' ? (tone === 4 ? 0xa59a92 : 0xd0c4bc) : 0xc2c4c2
    block.solid(0,h / 2,0,w,h,d,face,skin)
    block.solid(0,.31,0,w + .06,.62,d + .06,limestone,'stone')
    block.solid(0,.64,0,w + .085,.055,d + .085,ivory,'stone')
    block.solid(0,h - .25,0,w + .16,.12,d + .16,limestone,'stone')
    block.solid(0,h - .103,0,w + .34,.16,d + .34,ivory,'stone')
    details.roof(block,w,d,h,tone)
    facades(b, (f, span) => {
      f.solid(0, h + .11, -.08, span, .28, .21, face, skin)
      f.solid(0, h + .28, -.08, span + .09, .08, .31, tone === 1 ? 0xc47a50 : ivory, 'stone')
      const count = Math.max(1, Math.floor(span / 2.68))
      const bay = span / count, door = pick(count + 1), style = pick(4)
      const alt = pick(3), pattern = pick(6), stripe = rnd()
      const floors = h > 5.85 ? 2 : 1
      const color = [wood[tone], 0x3f5a4a, 0x2f4660, 0x5a3430, 0x4a4438, 0x2f4a46][pattern]
      details.wall(f,span,h,pattern,clear)
      for (let i = 0; i < count; i++) {
        const u = (i + .5) * bay - span / 2
        if (clear(f, u) && clear(f, u - .89) && clear(f,u + .89)) {
          if (i === door) {
            doorway(f, u, color, pattern)
            const shaded = stripe < .39 && clear(f, u, 2.85, 1.12)
            details.door(f,u,pattern,shaded)
            if (shaded) awning(f, u, 2.72, Math.min(2.49,bay - .26), tone === 3 ? 0xce5a3e : color)
          } else if ((i + pattern) % 5 !== 4) windowBay(f, u, 1.87, color, (i + pattern) % 4 === 3 ? (style + 1) % 4 : style, false)
          else if (!low && pattern % 2) netting(f, u, pattern)
        }
        if (floors > 1 && clear(f,u,4.75) && clear(f,u - .92,4.75) && clear(f,u + .92,4.75)) {
          windowBay(f, u, 4.59, color, (i + pattern) % 3 === 2 ? (alt + 1) % 3 : alt, i === door || ((i + pattern) % 4 === 0 && !low))
        }
        if (!low && h > 7.52 && clear(f, u, 6.5)) {
          const v = h - .97
          f.face(u, v, .014, 1.14, .42, ivory, 'stone')
          f.face(u, v, .02, .96, .29, dark)
          for (let k = -2; k <= 2; k++) f.face(u + k * .166, v, .024, .027, .29, steel)
        }
      }
      if (span >= 4.5 && clear(f,span / 2 - .24) && !low) {
        f.solid(span / 2 - .245, (h - .17) / 2, .085, .117, h - .17, .124, 0x80948a, 'metal')
        for (let k = .92; k < h - .3; k += 2.15) f.solid(span / 2 - .245, k, .086, .16, .063, .164, dark, 'metal')
      }
    })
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
    bridge.solid(0,y - .14,0,1.32,.137,.44,dark,'metal')
    bridge.solid(0,y - .23,0,1.19,.047,.36,0xffedc5,'glow')
    if (!low) {
      for (const u of [-.54,-.18,.18,.54]) bridge.solid(u,y-.245,0,.026,.046,.386,dark,'metal')
      for (const side of [-1,1]) bridge.solid(0,y-.22,side*.19,1.24,.068,.033,0xab8454,'metal')
    }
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
  function partition(b) {
    const { x,z,w,d,h,tone } = b
    const plant = b.kind === 'planter'
    const f = frame(x,z)
    f.solid(0,h / 2,0,w,h,d,plant ? 0xc39978 : paint[tone],plant || h < 1.5 ? 'stone' : 'plaster')
    f.solid(0,h - .057,0,w + .089,.128,d + .089,ivory,'stone')
    f.solid(0,.11,0,w + .045,.22,d + .045,limestone,'stone')
    if (plant) {
      // A loading plinth: tarred timbers on the stone, a hawser coiled on top.
      const along = w > d, len = (along ? w : d) - .3
      for (const k of [-.32, 0, .32]) f.solid(along ? 0 : k, h + .03, along ? k : 0, along ? len : .26, .06, along ? .26 : len, 0x4a3b30, 'timber')
      for (let turn = 0; turn < 3; turn++) {
        const r = .36 - turn * .045, y = h + .09 + turn * .065, c = along ? len * .24 : 0, e = along ? 0 : len * .24
        for (let i = 0; i < 14; i++) {
          const a = i * Math.PI / 7, b = (i + 1) * Math.PI / 7
          const p = (t, rr, yy) => f.p(c + Math.cos(t) * rr, yy, e + Math.sin(t) * rr)
          f.quad('timber', 0x9a8a68, p(a, r, y + .03), p(b, r, y + .03), p(b, r - .075, y + .03), p(a, r - .075, y + .03))
          f.quad('timber', 0x6f6048, p(a, r, y - .03), p(b, r, y - .03), p(b, r, y + .03), p(a, r, y + .03))
        }
      }
    }
    else if (h < 1.5) {
      const along = w > d
      const len = along ? w : d
      for (let i = -len / 2 + .65; i < len / 2; i += 4.6) {
        const x0 = along ? i : 0, z0 = along ? 0 : i
        f.solid(x0, h / 2, z0, along ? .38 : w + .13, h + .16, along ? d + .13 : .38, limestone, 'stone')
      }
    }
  }
  // The upper floor over the bonded store's passage.
  function upper({ x, z, w, d, h, y, tone }) {
    const f = frame(x,z)
    f.solid(0,y + h / 2,0,w,h,d,paint[tone],'plaster')
    f.solid(0,y + h - .25,0,w,.12,d + .16,limestone,'stone')
    f.solid(0,y + h - .103,0,w,.16,d + .34,ivory,'stone')
  }
  layStreets(frame, loc)
  addLandmarks(frame, low)
  details.gate(frame)
  const live = typeof window !== 'undefined' && typeof Image !== 'undefined'
  const cargo = []
  for (const b of boxes) {
    // client/city-changes.js draws what can change.
    if (b.kind === 'plug' || b.kind === 'wheel') continue
    if (b.kind === 'upper') { upper(b); continue }
    // In a browser the cargo is stacked scanned cases, not a painted block.
    if (b.kind === 'cargo' && live) { cargo.push(b); continue }
    if (!b.y) facades(b,(f,w) => wallWear(f,loc,w,b.kind,low))
    if (b.kind === 'house') house(b)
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
      f.quad('metal',color,p(l,s.r),p(r,s.r),p(r,s.r - .18),p(l,s.r - .18))
      if (i % 3 !== 0) f.quad('metal',ivory,p(l,s.r - .24),p(r,s.r - .24),p(r,s.r - .34),p(l,s.r - .34))
    }
    f.top(0,.014,0,2.3,2.3,color,'metal')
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
  const group = build(texture)
  finishCapeMaterials(group, low)
  scene.add(group)
  stackFreight(scene, cargo, low)
  buildCapeLife(scene, low)
  if (live) placeProps(scene, 'quay', quayside(), { shadow: !low })
  return group
}

// What a working harbour leaves against its walls: casks, pails and a case someone never fetched.
// Set flush to house walls, where a player brushes past rather than walks through.
function quayside() {
  let seed = 4271
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  const inside = (x, z) => boxes.some(b => !b.y && Math.abs(x - b.x) < b.w / 2 + .05 && Math.abs(z - b.z) < b.d / 2 + .05)
  const list = []
  const set = (x, z) => {
    if (inside(x, z) || Math.abs(x) > 35 || Math.abs(z) > 35 || sites.some(s => Math.hypot(x - s.x, z - s.z) < 2.5)) return
    const turn = rand() * 6.28
    const kind = rand()
    if (kind < .5) list.push(['wine_barrel_01', x, 0, z, turn, .82 + rand() * .1])
    else if (kind < .75) list.push(['wooden_bucket_01', x, 0, z, turn, 1])
    else list.push(['vintage_suitcase', x, 0, z, turn, 1])
  }
  for (const b of boxes) {
    if (b.kind !== 'house') continue
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const half = dx ? b.d / 2 : b.w / 2, out = (dx ? b.w : b.d) / 2 + .34
      // Near the corners only: the middle of a wall has its door.
      for (const end of [-1, 1]) {
        if (rand() > .45 || half < 1.6) continue
        const along = end * (half - .45)
        const x = b.x + dx * out + (dz ? along : 0), z = b.z + dz * out + (dx ? along : 0)
        set(x, z)
        if (rand() < .5) set(x - (dz ? end * .7 : 0), z - (dx ? end * .7 : 0))
      }
    }
  }
  return list
}
