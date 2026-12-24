import { turned } from './city-fittings.js'

// The central rail exchange is built in the same local facade coordinates as
// the streets. Coarse stone drums support the clock and the four lanterns.
const tau = Math.PI * 2
const coping = 0x968c7c, cornice = 0x665f56, slate = 0xa6acb4
const iron = 0x20252c, copper = 0x4c645e, oldGold = 0x958667
const ashlar = 0xc1c2bb, reveal = 0x28272a, mullion = 0x1b1d20

function arc(f, mat, tint, x, y, z, inner, outer, a, b, segments) {
  const at = (r, angle) => f.pt(x + Math.cos(angle) * r, y + Math.sin(angle) * r, z)
  for (let i = 0; i < segments; ++i) {
    const a0 = a + (b - a) * i / segments, a1 = a + (b - a) * (i + 1) / segments
    f.quad(mat, tint, at(inner, a0), at(outer, a0), at(outer, a1), at(inner || outer, a1))
  }
}

// `room`: a lit one is glazed like the avenue's houses (skyline.js dressVesper), its arch dark.
export function lancet(f, x, base, width, height, lit, panels, low, room = false) {
  const r = width / 2, y = base + height - r
  const mid = (y + base) / 2, pane = lit ? 'lit' : 'glass'
  const colour = lit ? 0xc79458 : 0x3a4853
  // Dark reveals, leaded glass and separate rings of dressed arch stones.
  f.plane(x, mid, .035, width + .1, y - base, reveal, 'trim')
  if (lit && room) f.plane(x, mid, .054, width - .16, y - base, 0xefe9dc, 'pane')
  else f.plane(x, mid, .054, width - .16, y - base, colour, pane, null, [.38,.38,.53,.53])
  arc(f, 'trim', reveal, x, y, .037, 0, r + .15, 0, Math.PI, 14)
  arc(f, room ? 'glass' : pane, room ? 0x3a4853 : colour, x, y, .058, 0, r - .1, 0, Math.PI, 14)
  arc(f, 'trim', coping, x, y, .123, r + .04, r + .19, 0, Math.PI, 16)
  arc(f, 'trim', cornice, x, y, .128, r + .19, r + .225, 0, Math.PI, 16)
  for (const dir of [-1,1]) {
    f.relief(x + dir * (r + .103), mid, .17, .16, y - base, .195, coping, 'trim')
    f.relief(x + dir * (r + .11), y - .02, .22, .32, .18, .25, coping, 'trim')
  }
  const step = width / panels
  for (let i = 1; i < panels; ++i) {
    const u = i * step - r, bar = Math.sqrt(Math.max(0, r*r - u*u))
    f.plane(x + u, mid + bar / 2, .092, i === panels / 2 ? .095 : .053, y + bar - base, mullion, 'trim')
  }
  for (let v = y; v > base + .3; v -= 1.32) f.plane(x, v, .096, width, .075, mullion, 'trim')
  if (!low && width >= 1.5) {
    const keys = 11
    for (let i = 0; i < keys; ++i) {
      const a = Math.PI * i / keys, b = Math.PI * (i + .96) / keys
      const high = i === 5 ? .355 : .206
      arc(f, 'trim', i % 2 ? 0x827867 : 0x756d62, x, y, .149, r + .048, r + high, a, b, 2)
    }
    arc(f, 'trim', iron, x, y, .108, r * .58 - .05, r*.58, 0, Math.PI, 12)
    for (let i = 1; i < 6; ++i) {
      const a = Math.PI * i / 6
      f.beam([x,y,.114], [x + Math.cos(a) * r,y + Math.sin(a)*r,.114], .028, iron, 'trim', 4)
    }
  }
  f.relief(x, base - .094, .235, width + .63, .195, .28, coping, 'trim')
}

function roof(f, width, depth, base, rise, upper, inset = 0) {
  const half = width / 2, back = -depth + inset, front = inset, top = base + rise
  const w = upper / 2, center = (front + back) / 2, dz = Math.min(w, depth / 2 - .08)
  const a = f.pt(-half,base,front), b = f.pt(half,base,front), c = f.pt(half,base,back), d = f.pt(-half,base,back)
  const e = f.pt(-w,top,center+dz), g = f.pt(w,top,center+dz), h = f.pt(w,top,center-dz), j = f.pt(-w,top,center-dz)
  for (const points of [[a,b,g,e],[b,c,h,g],[c,d,j,h],[d,a,e,j]]) {
    f.quad('slate', slate, points[0],points[1],points[2],points[3])
  }
  f.horizontal(0,top,center,upper,2*dz,copper,'trim')
  for (const s of [-1,1]) {
    f.beam([s*half,base,front],[s*w,top,center+dz],.064,copper,'trim')
    f.beam([s*half,base,back],[s*w,top,center-dz],.064,copper,'trim')
  }
}

function finial(f, x, y, z, size) {
  f.beam([x,y,z],[x,y+2.5*size,z],.045*size,oldGold,'trim',6)
  for (const [offset,w] of [[0,.4],[.12,.23],[.84,.26],[1.89,.15]]) {
    f.relief(x,y+(offset+.1)*size,z+w*.5*size,w*size,w*size,w*size,oldGold,'trim',true)
  }
}

/** The clock's centre in the world. Its face and each hand are their own meshes, so a night can
 *  stop them, turn them or bring the whole face down. */
export const CLOCK = Object.freeze({ x: 0, y: 21.11, z: -38.57, radius: 3.774, hour: 1.03, minute: -1.13 })

function dial({ face: f, hour, minute }, x, y, radius, low) {
  const ring = (mat, tint, depth, inner, outer) =>
    arc(f,mat,tint,x,y,depth,radius*inner,radius*outer,0,tau,low ? 56 : 96)
  ring('trim', 0x171a1f, .046, 0, 1.16)
  ring('trim', copper, .057, 1.092, 1.15)
  ring('trim', oldGold, .069, 1.047, 1.074)
  ring('dial', 0xe4c392, .080, 0, .982)
  ring('dial', 0xf5dfb6, .087, 0, .673)
  ring('trim', 0x372f24, .089, .971, .992)
  ring('trim', 0x302819, .108, .688, .708)
  ring('trim', 0x493625, .109, .639, .654)
  // Narrow metal inlays are part of the mesh, so the numerals hold their
  // silhouette in the planar reflection as well as the primary view.
  function mark(theta, u, inner, v, outer, w, z, color = 0x0a1014, on = f) {
    const c = Math.cos(theta), s = Math.sin(theta)
    const at = (a,b) => on.pt(x + radius*(a*c+b*s),y + radius*(b*c-a*s),z)
    on.quad('trim',color,at(u-w,inner),at(u+w,inner),at(v+w,outer),at(v-w,outer))
  }
  for (let i = 0; i < 60; ++i) {
    const a = i*tau/60
    mark(a,0,i % 5 ? .916 : .886,0,.972,i % 5 ? .006 : .014,.119)
    if (i % 5 === 0) mark(a,0,.072,0,.638,.0038,.121,0x846c50)
  }
  const roman = ['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI']
  for (let i = 0; i < 12; ++i) {
    const a = i*tau/12, word = roman[i]
    let u = -.5 * [...word].reduce((n,ch) => n + (ch === 'I' ? .062 : .125),0)
    for (const ch of word) {
      const w = ch === 'I' ? .062 : .125
      const mid = u + w/2
      if (ch === 'I') mark(a,mid,.725,mid,.876,.016,.126)
      else {
        mark(a,ch === 'X' ? mid+.049 : mid,.725,mid-.049,.876,.014,.127)
        mark(a,ch === 'X' ? mid-.049 : mid,.725,mid+.049,.876,.014,.128)
      }
      u += w
    }
  }
  // Both hands are drawn pointing at twelve and turned by their meshes.
  mark(0,0,-.13,0,.505,.048,.149,undefined,hour)
  mark(0,0,-.186,0,.835,.031,.162,undefined,minute)
  ring('trim',0x131619,.17,0,.083)
  ring('trim',oldGold,.183,0,.043)
}

function belfry(f, low) {
  const size = 4.62, wallHeight = 15.84
  f.relief(0,wallHeight/2,0,size,wallHeight,5.4,ashlar,'brick',true)
  for (const s of [-1,1]) {
    f.relief(s*1.94,wallHeight/2,.24,.58,wallHeight,.53,0x827972,'trim')
    for (const y of [1.2,5.1,8.7,12.4,15.25]) {
      f.relief(s*1.94,y,.406,.76,.29,.75,coping,'trim')
    }
    f.relief(s*1.94,16.06,.11,.6,1.1,.62,cornice,'trim',true)
    f.beam([s*1.94,16.3,-.19],[s*1.94,17.34,-.19],.107,copper,'trim')
  }
  for (const [y,w] of [[.7,5.14],[4.98,4.94],[8.46,4.98],[9.1,4.85],[14.95,4.89],[15.73,5.23]]) {
    f.relief(0,y,.33,w,.291,5.85,coping,'trim',true)
    f.relief(0,y-.213,.225,w-.12,.15,5.6,cornice,'trim',true)
  }
  for (const x of [-.71,.71]) lancet(f,x,9.69,1,4.8,false,2,low)
  lancet(f,0,5.55,1.76,2.34,true,4,low)
  lancet(f,0,.91,2.1,3.72,false,4,low)
  f.relief(0,15.875,.51,5.35,.245,5.98,0x484849,'bronze',true)
  roof(f,5.38,5.86,15.93,6.6,.46,.39)
  finial(f,0,22.45,-2.54,.86)
}

/** @param {any} frame @param {boolean} low @param {{ face: any, hour: any, minute: any }} clock */
export function buildTerminus(frame, low, clock) {
  const wing = frame(0,-42)
  wing.relief(0,5.56,0,53,11.12,12.7,0xb7b8b4,'brick',true)
  wing.relief(0,11.6,-.16,53.9,1.1,11.7,0x938d7c,'slate',true)
  for (const y of [.38,4.84,10.53,11.12]) {
    wing.relief(0,y,.47,53.5,.289,13.19,coping,'trim',true)
    wing.relief(0,y-.23,.29,53.32,.17,12.98,cornice,'trim',true)
  }
  for (const s of [-1,1]) {
    for (let i = 0; i < 4; ++i) {
      const x = s*(13.98 + i*3.41)
      lancet(wing,x,5.39,2.37,4.64,i % 3 === 0,4,low)
      lancet(wing,x,.78,2.47,3.69,false,4,low)
      wing.relief(x+s*1.7,5.4,.266,.54,10.8,.4,ashlar,'brick')
      if (i % 2) wing.relief(x,12.89,-1.48,.78,2.29,.93,ashlar,'brick',true)
    }
    belfry(frame(s*9.8,-39.77),low)
    lancet(wing,s*6.39,5.5,1.69,4.57,false,3,low)
    const buttress = frame(s*5.33,-39.03)
    buttress.relief(0,6.4,.05,1.49,12.8,5.42,ashlar,'brick',true)
    buttress.relief(0,15.1,-1.05,.86,5.12,4,ashlar,'brick',true)
    buttress.beam([0,12.8,.07],[0,17.75,-1.05],.23,coping,'trim',6)
  }

  const f = frame(0,-38.57)
  f.relief(0,13.56,0,10.89,27.12,10.4,0xd3d1cb,'brick',true)
  for (const [y,w,h] of [[.48,11.6,.52],[3.9,11.3,.34],[9.15,11.56,.38],[15.57,11.56,.37],
    [16.05,11.84,.2],[26.05,11.4,.27],[26.64,11.74,.39],[27.08,12.04,.28]]) {
    f.relief(0,y,.52,w,h,10.95,coping,'trim',true)
    f.relief(0,y-h*.69-.074,.37,w-.17,.16,10.71,cornice,'trim',true)
  }
  for (const s of [-1,1]) {
    f.relief(s*4.91,13.53,.297,.86,27.06,.56,0x827e75,'trim')
    f.relief(s*4.91,13.43,.35,.28,26.86,.096,0xb4ab96,'trim')
    for (const y of [1.2,3.9,8.95,10,14.9,16.3,25.85,26.67]) {
      f.relief(s*4.91,y,.456,1.21,.404,.59,0x887f6e,'trim')
    }
    for (const h of [17.1,24.94]) {
      arc(f,'trim',copper,s*3.83,h,.117,0,.41,0,tau,12)
      arc(f,'trim',oldGold,s*3.83,h,.149,.27,.333,0,tau,12)
    }
    for (const x of [1.06,3.2]) lancet(f,s*x,9.88,1.51,4.93,x < 2,3,low)
  }
  for (const x of [-3.02,0,3.02]) {
    lancet(f,x,.67,2.41,7.98,false,4,low)
    f.relief(x,1.97,.134,2.32,3.52,.11,iron,'trim')
    for (const side of [-1,1]) {
      stationWindow(f,x+side*.52,2.62,.85,1.82,Math.round((x+3.02)/3.02)*2+(side>0?1:0))
      f.relief(x+side*.52,1.06,.176,.88,1.02,.09,0x49413c,'trim')
    }
  }
  dial(clock,CLOCK.x,CLOCK.y,CLOCK.radius,low)
  buttressWings(frame, f, low)
  stationCanopy(f, low)
  f.relief(0,27.146,.59,12.24,.283,11.3,0x534236,'bronze',true)
  roof(f,12.3,11.91,27.2,4.33,4.16,.66)
  f.relief(0,32.26,-2.96,3.23,1.66,3.15,0x6b706a,'trim',true)
  for (const x of [-1.21,-.41,.41,1.21]) f.plane(x,32.26,-2.949,.49,1.35,0xffcd75,'lit')
  roof(f,4.14,4.24,33.02,3.29,.25,-2.41)
  finial(f,0,36.18,-4.53,1.15)
  f.relief(0,37.77,-4.21,.56,.76,.56,0xff7139,'beacon',true)
  for (const y of [37.37,38.17]) f.relief(0,y,-4.18,.72,.11,.72,iron,'bronze',true)
  f.beam([-.93,38.64,-4.5],[1.14,38.64,-4.5],.052,oldGold,'bronze')
  f.quad('bronze',oldGold,f.pt(-1.15,38.64,-4.49),f.pt(-.49,38.38,-4.49),f.pt(-.65,38.64,-4.49),f.pt(-.49,38.9,-4.49))
  f.relief(.79,38.65,-4.44,.48,.38,.07,copper,'bronze',true)
  for (const s of [-1,1]) {
    for (const z of [-.29,-9.32]) {
      const corner = f.child(s*5.01,z)
      corner.relief(0,27.65,.44,.94,1.17,1.04,copper,'trim',true)
      roof(corner,1.37,1.37,28.15,2.41,.11,.61)
      finial(corner,0,30.54,-.065,.42)
    }
  }
}

// Stone shoulders close the gap between clock shaft and belfries, and a flying
// buttress on each side carries the eye up to the dial.
function buttressWings(frame, f, low) {
  for (const s of [-1,1]) {
    const g = frame(s*6.6,-39.05)
    g.relief(0,8.45,0,2.5,16.9,2.9,0xaeaca4,'brick',true)
    for (const y of [.48,3.9,9.15,15.57,16.9]) {
      g.relief(0,y,.24,2.56,.3,3.14,coping,'trim',true)
      g.relief(0,y-.25,.13,2.52,.16,3,cornice,'trim',true)
    }
    lancet(g,0,4.7,1.25,3.9,false,2,low)
    lancet(g,0,9.9,1.25,4.9,false,2,low)
    for (const x of [-.85,0,.85]) g.relief(x,17.45,.05,.45,.85,.6,coping,'trim',true)
    // Sloped stone flyer with a curved soffit and a pinnacle pier.
    const top = t => [s*(5.45+2.45*t),24.3-4.4*t,-.55]
    const under = t => [s*(5.45+2.45*t),20.2*(1-t)*(1-t)+2*22.3*t*(1-t)+18.9*t*t,-.55]
    for (let i=0;i<8;i++) {
      const a=i/8, b=(i+1)/8
      f.beam(top(a),top(b),.21,0x8d877b,'trim',4)
      f.beam(under(a),under(b),.17,0x6f6a61,'trim',4)
      if (i%2) f.beam(top(a),under(a),.085,0x6f6a61,'trim',4)
    }
    f.relief(s*8.05,18.4,-.25,.66,3.6,.66,ashlar,'brick',true)
    f.relief(s*8.05,20.3,-.16,.86,.24,.86,coping,'trim',true)
    roof(f.child(s*8.05,-.25),.74,.66,20.4,1.9,.06,0)
    finial(f,s*8.05,22.3,-.58,.3)
  }
}

// What the booking hall shows through its doors after hours: dark rooms. Two have a lamp burning,
// one a weak glow from the room behind, three only the cold sky in the upper glass. All of it is
// painted by vertex, falling off from the lamp, so nothing shows where no light reaches.
// Bay 0 to 5, west to east.
const ROOM = [0x1c, 0x17, 0x20]
const BAYS = [null, null, { u: .16, v: .73, reach: .46, warm: [0xd2, 0x92, 0x4c], holds: 'board' },
  { u: -.62, v: .3, reach: .55, warm: [0x70, 0x48, 0x2a], holds: 'curtain' }, null,
  { u: -.14, v: .7, reach: .5, warm: [0xdc, 0x9c, 0x54], holds: 'bench' }]

function stationWindow(f,x,y,w,h,bay) {
  const low = y-h/2, lamp = BAYS[bay]
  // u runs -.5 to .5 across the pane and v 0 to 1 up it.
  const piece = (u0,v0,u1,v1,z,colour) => f.quad('lit',[colour(u0,v0),colour(u1,v0),colour(u1,v1),colour(u0,v1)],
    f.pt(x+u0*w,low+v0*h,z),f.pt(x+u1*w,low+v0*h,z),f.pt(x+u1*w,low+v1*h,z),f.pt(x+u0*w,low+v1*h,z))
  const hex = rgb => rgb.reduce((n,c) => n*256+Math.min(255,Math.round(c)),0)
  if (!lamp) {
    piece(-.5,0,.5,.5,.15,() => hex(ROOM))
    piece(-.5,.5,.5,1,.15,(u,v) => hex(ROOM.map((c,i) => c+([0x3c,0x4e,0x68][i]-c)*(v-.5)*(u > 0 ? 1.7 : 1.25))))
  } else {
    // The pool on the back wall, round where the lamp hangs, and a floor that takes little of it.
    const lit = (gain = 1) => (u,v) => {
      const d = Math.hypot((u-lamp.u)*w, (v-lamp.v)*h) / lamp.reach
      const pool = Math.exp(-d*d) * (v < .14 ? .35 : 1)
      return hex(ROOM.map((c,i) => (c+(lamp.warm[i]-c)*pool)*gain))
    }
    const cols = bay === 3 ? 4 : 6, rows = bay === 3 ? 5 : 8
    for (let i=0;i<cols;i++) for (let j=0;j<rows;j++) piece(-.5+i/cols,j/rows,-.5+(i+1)/cols,(j+1)/rows,.15,lit())
    // Each thing stands dark against the pool, with its edge toward the lamp caught.
    const thing = (u,v,du,dv,z=.154) => {
      piece(u-du/2,v-dv/2,u+du/2,v+dv/2,z,lit(.42))
      if (du > dv) piece(u-du/2,v+dv/2-.008,u+du/2,v+dv/2,z+.001,lit(1.5))
      else { const e = u > lamp.u ? u-du/2 : u+du/2-.014; piece(e,v-dv/2,e+.014,v+dv/2,z+.001,lit(1.5)) }
    }
    if (lamp.holds === 'bench') {
      for (const v of [.2,.31,.38]) thing(.06,v,.82,.038)
      for (const u of [-.3,.42]) thing(u,.19,.05,.36,.1545)
      thing(.2,.245,.22,.03,.156); thing(.2,.285,.11,.06,.156)
    } else if (lamp.holds === 'board') {
      thing(-.08,.4,.66,.34)
      for (let i=0;i<5;i++) piece(-.33,.52-i*.06,.1+(i*7%4)*.04,.532-i*.06,.156,lit(1.15))
    } else for (let i=0;i<4;i++) thing(-.42+i*.13,.47-(i%2)*.02,.1,.9+(i%2)*.03,.154+i*.0004)
    if (lamp.u > -.5) {
      // Its cord, the enamel shade and the bare bulb under it.
      const bulb = lamp.v + .03
      piece(lamp.u-.008,bulb+.06,lamp.u+.008,1,.157,() => 0x120d0c)
      f.quad('lit',0x1d241f,f.pt(x+(lamp.u-.15)*w,low+bulb*h+.01,.159),f.pt(x+(lamp.u+.15)*w,low+bulb*h+.01,.159),
        f.pt(x+(lamp.u+.04)*w,low+(bulb+.075)*h,.159),f.pt(x+(lamp.u-.04)*w,low+(bulb+.075)*h,.159))
      piece(lamp.u-.05,bulb-.026,lamp.u+.05,bulb+.006,.158,() => 0xfff0c8)
    }
  }
  // Glazing bars in painted iron.
  f.plane(x,y,.162,.035,h,mullion,'trim')
  for (const v of [.3,.62,.82]) f.plane(x,low+v*h,.163,w,.032,mullion,'trim')
}

function stationCanopy(f, low) {
  const edge = 0x80958a, brass = 0xa88753
  for (let i = -2; i <= 2; ++i) {
    const x = i*2.08
    const profile = a => [x+1.04*Math.cos(a),5.02+.64*Math.sin(a)]
    for (let j = 0; j < 8; ++j) {
      const a = profile(j*Math.PI/8), b = profile((j+1)*Math.PI/8)
      f.quad('bronze', j%2 ? copper : edge, f.pt(a[0],a[1],.15), f.pt(b[0],b[1],.15),
        f.pt(b[0],b[1]-.41,1.39), f.pt(a[0],a[1]-.41,1.39))
      f.beam([a[0],a[1]-.39,1.4],[b[0],b[1]-.39,1.4],.06,brass,'bronze',4)
    }
    f.beam([x-1.04,4.59,1.375],[x-1.04,5.07,.13],.069,iron,'bronze')
    if (!low) {
      f.beam([x+1.04,4.59,1.375],[x+1.04,6.71,.14],.051,iron,'bronze')
      // An enamel shade on a short stem with its bulb just showing under the rim.
      f.beam([x,5.13,1.17],[x,4.98,1.17],.022,iron,'bronze',5)
      turned(f,x,4.82,1.17,[[0,.23],[.1,.14],[.17,.035]],copper,'bronze',10)
      turned(f,x,4.76,1.17,[[0,.01],[.025,.06],[.075,.055],[.1,.02]],0xb09260,'lit',8)
    }
  }
}
