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

export function lancet(f, x, base, width, height, lit, panels, low) {
  const r = width / 2, y = base + height - r
  const mid = (y + base) / 2, pane = lit ? 'lit' : 'glass'
  const colour = lit ? 0xc79458 : 0x3a4853
  // Dark reveals, leaded glass and separate rings of dressed arch stones.
  f.plane(x, mid, .035, width + .1, y - base, reveal, 'trim')
  f.plane(x, mid, .054, width - .16, y - base, colour, pane, null, [.38,.38,.53,.53])
  arc(f, 'trim', reveal, x, y, .037, 0, r + .15, 0, Math.PI, 14)
  arc(f, pane, colour, x, y, .058, 0, r - .1, 0, Math.PI, 14)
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

function dial(f, x, y, radius, low) {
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
  function mark(theta, u, inner, v, outer, w, z, color = 0x0a1014) {
    const c = Math.cos(theta), s = Math.sin(theta)
    const at = (a,b) => f.pt(x + radius*(a*c+b*s),y + radius*(b*c-a*s),z)
    f.quad('trim',color,at(u-w,inner),at(u+w,inner),at(v+w,outer),at(v-w,outer))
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
  mark(-1.03,0,-.13,0,.505,.048,.149)
  mark(1.13,0,-.186,0,.835,.031,.162)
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

export function buildTerminus(frame, low) {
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
      f.plane(x+side*.52,2.62,.15,.85,1.82,0x876447,'lit')
      f.relief(x+side*.52,1.06,.176,.88,1.02,.09,0x49413c,'trim')
    }
  }
  dial(f,0,21.11,3.774,low)
  windRose(f, low)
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

// A pair of stepped, pierced railway wings frame the anemometer. The clear
// gaps between ribs read against the storm even from the far end of the road.
function windRose(f, low) {
  const y = 21.11
  const metal = 0x917447, edge = 0xb7955c, aged = 0x55756e
  const segments = low ? 32 : 56
  for (const [r,w,z,c] of [[4.26,.19,.39,aged],[4.57,.108,.39,metal],[4.88,.154,.4,aged]]) {
    arc(f,'bronze',c,0,y,z,r,r+w,0,tau,segments)
  }
  for (let i = 0; i < 24; ++i) {
    const a = i*tau/24
    const x = Math.cos(a), v = Math.sin(a)
    const r = i % 6 ? 5.04 : 5.36
    f.beam([4.32*x,y+4.32*v,.425],[r*x,y+r*v,.425],i%3 ? .043 : .097,metal,'bronze',4)
  }
  for (const s of [-1,1]) {
    const behind = .39
    const strip = (a,b,t,c,z = .512) => {
      const dx = b[0]-a[0], dy = b[1]-a[1], k = t/Math.hypot(dx,dy)
      const pt = (p,d) => f.pt(s*(p[0]-dy*d*k),p[1]+dx*d*k,z)
      f.quad('bronze',c,pt(a,-s),pt(b,-s),pt(b,s),pt(a,s))
    }
    // The upper and lower rails form a cantilever from the clock to each
    // belfry. Light catches only the top skin of the weathered bronze.
    for (let i = 0; i < 5; ++i) {
      const a = [4.43 + .07*i, 21.74 - i*.53]
      const b = [8.6 - i*.41, 24.72 - i*1.19]
      const c = [7.28 - i*.33, b[1]-.16]
      strip(a,c,.197,aged,.53)
      strip(c,b,.18,metal,.54)
      strip([a[0],a[1]+.172],[c[0],c[1]+.172],.037,edge,.548)
      if (i<4) strip([c[0],c[1]-.07],[c[0]-.33,c[1]-1.19],.077,aged,behind)
    }
    f.beam([s*5.03,16.03,.42],[s*9.85,15.93,-.858],.158,copper,'bronze')
    f.beam([s*5.12,16.03,.42],[s*8.35,19.48,.42],.135,metal,'bronze')
    f.beam([s*8.35,19.48,.42],[s*9.85,15.93,-.858],.143,aged,'bronze')
    arc(f,'bronze',metal,s*7.03,18.33,.43,1.32,1.48,0,tau,22)
    arc(f,'bronze',aged,s*7.03,18.33,.48,.97,1.054,0,tau,22)
    arc(f,'bronze',edge,s*4.85,y,.60,.35,.62,0,tau,18)
    arc(f,'lit',0xffbc64,s*4.85,y,.62,0,.278,0,tau,16)
    if (!low) {
      for (let i = 0; i < 8; ++i) {
        const a = i*tau/8
        f.beam([s*7.03+Math.cos(a)*.36,18.33+Math.sin(a)*.36,.43],
          [s*7.03+Math.cos(a)*1.37,18.33+Math.sin(a)*1.37,.43],.044,metal,'bronze',4)
      }
      arc(f,'lit',0xde8548,s*7.03,18.33,.525,0,.21,0,tau,12)
    }
  }
  // Crown over the north point of the rose.
  for (const s of [-1,1]) {
    f.beam([0,27.26,.58],[s*1.58,25.62,.58],.113,metal,'bronze')
    f.beam([0,25.4,.53],[s*.83,26.17,.53],.077,edge,'bronze')
  }
  f.relief(0,26.11,.73,.25,1.67,.33,edge,'bronze')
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
      f.relief(x,4.853,1.17,.46,.164,.38,0xf2cc8b,'lit',true)
    }
  }
}
