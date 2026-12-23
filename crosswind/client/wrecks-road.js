import { Color } from 'three'

const charcoal = 0x252528, seam = 0x101014, tire = 0x2c2c2c, steel = 0x9da4a6
const lead = 0x494c4e, ash = 0x837771, groove = 0x332e2e, nickel = 0xc7c6be
const lens = 0x374b56, hot = new Color(3.7,.26,.018), ember = new Color(1.8,.064,.009)
const { PI, cos, sin, abs, max } = Math

// Form the rubbers around the axle with curved shoulder rings. Recessed brake
// discs, hub flanges and open rims make the wheels legible through the spokes.
function wheel(b, side, x, r, z, commercial, ruined) {
  const cx = side * x, y = r, radius = r*.61, width = r*.66
  const face = cx + side*width*.5
  const X = d => face + side*d
  const count = b.low ? 14 : 22
  const rim = ruined ? 0x817872 : commercial ? 0x697073 : 0xa8adae
  b.cyl(cx,y,z,r*.974,width*.83,'x',tire,'rubber',count)
  b.cyl(cx,y,z,r*.91,width,'x',tire,'rubber',count)
  b.ring(X(-.033),y,z,r*.881,r*.116,'x',0x313031,'rubber',count)
  b.cyl(X(.004),y,z,radius+.017,.017,'x',seam,'rubber',count)
  b.cyl(X(.013),y,z,radius*.785,.007,'x',0x504943,'trim',18)
  b.ring(X(.022),y,z,radius,.015,'x',rim,'trim',count)
  // A car of the day ran a pressed steel disc under a chrome hubcap, not spokes.
  if (!commercial) {
    b.cyl(X(.028),y,z,radius*.86,.02,'x',ruined ? 0x3d3532 : 0x26272a,'paint',count)
    b.ring(X(.04),y,z,radius*.62,.012,'x',ruined ? ash : nickel,'trim',count)
    b.cyl(X(.052),y,z,radius*.4,.03,'x',ruined ? ash : nickel,'trim',count,radius*.24)
  }
  const n = commercial ? 8 : 0
  for (let i=0;i<n;++i) {
    const t = i*2*PI/n + .12
    const local = (dist, da) => [X(.029), y + dist*cos(t+da), z + dist*sin(t+da)]
    const w = commercial ? .22 : .176
    b.face([local(radius*.23,-.48),local(radius*.98,-w+.07),
      local(radius*.98,w),local(radius*.23,.50)],rim,'trim')
    b.rail(local(radius*.31,-.18),local(radius*.97,.12),.015,.019,ruined ? ash : steel)
    if (!b.low) {
      b.cyl(X(.054),y + radius*.247*cos(t),z + radius*.247*sin(t),.009,.015,'x',nickel,'trim',6)
      b.rail(local(radius*.41,.14),local(radius*.9,.17),.009,.012,lead,'trim')
    }
  }
  b.cyl(X(.03),y,z,radius*.36,.038,'x',lead,'trim',13)
  b.cyl(X(.056),y,z,radius*.166,.015,'x',rim,'trim',9)
  if (!b.low) {
    const tint = ruined ? 0x53453e : 0x383939
    for (let i=0;i<26;i++) {
      const t = i*2*PI/26
      // Lower arc lacks daylight. Restrict detail to the exposed shoulder.
      if (cos(t) < -.94 || cos(t) > .73) continue
      const p = [X(-width*.86),y+r*.979*cos(t),z+r*.979*sin(t)]
      const q = [X(-width*.32),y+r*.985*cos(t+.055),z+r*.985*sin(t+.055)]
      b.face([p,q,[q[0],y+r*.985*cos(t+.12),z+r*.985*sin(t+.12)],
        [p[0],y+r*.979*cos(t+.065),z+r*.979*sin(t+.065)]],tint,'rubber')
    }
  }
}

function plate(b,x,y,z,code,side=1) {
  b.box(x,y,z,.49,.115,.026,0x232021,'rubber',.015)
  b.box(x,y,z+side*.017,.463,.092,.014,0xc4b594,'paint')
  b.box(x-.201,y,z+side*.026,.045,.087,.009,0x394964,'glass')
  for (let j=0;j<7;j++) {
    const X = x-.131+j*.049
    for (let k=0;k<5;++k) {
      const stroke = (code >> ((j*3+k)%17)) & 1
      if (!stroke && k > 1) continue
      const left = k === 0 || k===3
      const up = k < 2
      b.box(X + (up ? (left ? -.012 : .012) : 0),y+(up ? 0 : .019*(k-3)),z+side*.027,
        up ? .007 : .028, up ? .051 : .007,.004,charcoal,'rubber')
    }
  }
}

function cabinSeats(b, front, van, broken) {
  const base = van ? 1.055 : .795
  for (const side of [-1,1]) {
    const x=side*(van ? .515 : .414)
    b.box(x,base+.155,front,.413,.427,.141,broken ? groove : 0x414449,'rubber',.068,[-.18,0,side*.018])
    for (const dx of [-.078,.078]) b.cyl(x+dx,base+.38,front-.045,.011,.146,'y',steel,'trim',7)
    b.box(x,base+.439,front-.065,.254,.146,.137,broken ? 0x48403b : 0x4d5355,'rubber',.061,[-.13,0,0])
    if (broken) {
      for (let i=0;i<5;i++) {
        b.box(x-.142+i*.071,base+.204,front+.071,.019,.206,.013,0x7d6654,'trim',0,[-.18,0,0])
      }
    }
  }
  const dash = front + (van ? .72 : .618)
  b.box(0,base+.021,dash,van ? 1.87 : 1.65,.128,.27,charcoal,'rubber',.05)
  b.ring(-.44,base+.178,dash-.174,.147,.016,'z',0x211e1c,'rubber',19)
  for (const s of [-1,1]) b.rail([-.44,base+.18,dash-.156],[-.44+s*.124,base+.225,dash-.164],.018,.025,ash)
  if (broken) {
    b.box(0,base+.058,dash-.019,1.47,.029,.077,ember,'hot')
    b.box(0,base+.019,front-.346,1.35,.025,.066,ember,'hot')
  }
}

// A 1940s saloon: a narrow upright body, a bulbous roof that runs down into the
// boot, big separate mudguards, running boards, a tall nose and pod headlamps.
export function buildWagon(b,v) {
  b.locate(v,2.05,1.44,4.75)
  const broken = v.burning
  const color = [0x1f2024,0x243026,0x3c1c18,0x1c2533][v.tone % 4]
  const skin = broken ? 'char' : 'paint', chrome = broken ? ash : nickel
  b.box(0,.31,0,1.3,.2,4.1,charcoal,'rubber',.05)
  b.onAxle=true
  for (const s of [-1,1]) for (const az of [-1.44,1.472]) wheel(b,s,.86,.36,az,false,broken)
  b.onAxle=false
  for (const s of [-1,1]) {
    // Mudguards: z and crown height, swept from the nose down into the running board.
    for (const line of [[[2.22,.5],[2.08,.74],[1.82,.88],[1.47,.93],[1.14,.86],[.9,.68],[.72,.46],[.58,.33]],
      [[-.56,.33],[-.76,.57],[-1.04,.82],[-1.44,.92],[-1.82,.85],[-2.08,.68],[-2.24,.46]]]) {
      const rows = line.map(([z,y]) => [[s*.6,y-.07,z],[s*.74,y+.025,z],[s*.91,y+.005,z],
        [s*.995,y-.075,z],[s*1.022,max(.27,y-.17),z]])
      b.strip(rows,color,skin)
      b.line(rows.map(row => row[4]),.02,.02,broken ? lead : color,skin)
    }
    b.box(s*.885,.29,.01,.27,.055,1.2,charcoal,'rubber',.02)
    b.line([[s*1.018,.32,-.56],[s*1.018,.32,.58]],.02,.02,chrome)
  }
  // Lower body and rounded boot: z, half width, waist, floor.
  const hull = [[.96,.66,.99,.36],[.55,.74,1.01,.34],[-.9,.75,1.01,.34],[-1.5,.73,.99,.44],[-1.98,.66,.9,.5],[-2.24,.52,.7,.52]]
  const shell = hull.map(([z,w,waist,floor]) => [[-w*.9,floor,z],[-w,floor+.11,z],[-w*1.035,(floor+waist)*.52,z],
    [-w*.98,waist-.07,z],[-w*.86,waist,z],[0,waist+.035,z],[w*.86,waist,z],[w*.98,waist-.07,z],
    [w*1.035,(floor+waist)*.52,z],[w,floor+.11,z],[w*.9,floor,z]])
  b.strip(shell.slice(1),color,skin)
  // The scuttle and door area stay open on top so the seats and flames show.
  b.strip(shell.slice(0,2).map(row => row.slice(0,5)),color,skin)
  b.strip(shell.slice(0,2).map(row => row.slice(6)),color,skin)
  const tail = shell.at(-1)
  for (let k=1;k<tail.length;k++) b.face([[0,.62,-2.27],tail[k-1],tail[k]],color,skin)
  // Tall narrow bonnet between the wings.
  const hood = [[.96,.6,1.05],[1.5,.5,1.02],[2.02,.39,.95],[2.25,.31,.87]].map(([z,w,top]) =>
    [[-w,.42,z],[-w,top-.24,z],[-w*.82,top-.08,z],[-w*.42,top,z],[0,top+.015,z],
      [w*.42,top,z],[w*.82,top-.08,z],[w,top-.24,z],[w,.42,z]])
  b.strip(hood,color,skin)
  b.line(hood.map(row => row[4]),.016,.016,chrome)
  for (const s of [-1,1]) {
    for (let i=0;i<7;i++) b.box(s*(.57-i*.026),.73,1.12+i*.1,.014,.2,.035,0x101010,'rubber')
    // Headlamp pods riding on the wings.
    b.cyl(s*.66,.94,1.99,.06,.24,'z',color,skin,16,.125)
    b.ring(s*.66,.94,2.12,.115,.017,'z',chrome,'trim',20)
    b.cyl(s*.66,.94,2.118,.103,.022,'z',broken && s<0 ? seam : 0x879395,'glass',20,.08)
    if (!broken || s>0) b.cyl(s*.66,.94,2.136,.04,.008,'z',broken ? 0x453933 : 0xf8db92,broken ? 'trim' : 'hot',12)
    b.box(s*.7,.62,-2.3,.09,.13,.05,0x6e2320,'glass',.03)
  }
  // Upright grille with a rounded chrome shell.
  b.box(0,.62,2.24,.56,.46,.08,0x131416,'rubber',.1)
  for (let i=-6;i<=6;i++) b.rail([i*.038,.42,2.3],[i*.03,.84-.004*i*i,2.3],.011,.014,broken ? 0x846d5d : steel,'trim')
  b.line([[-.29,.4,2.29],[-.3,.7,2.29],[-.22,.85,2.29],[0,.9,2.3],[.22,.85,2.29],[.3,.7,2.29],[.29,.4,2.29]],.045,.035,chrome)
  b.line([[0,.42,2.32],[0,.9,2.32]],.022,.022,chrome)
  for (const [z,h] of [[2.36,.36],[-2.33,.42]]) {
    const d = z > 0 ? -1 : 1
    b.line([[-.97,h,z+d*.17],[-.62,h,z+d*.03],[0,h,z],[.62,h,z+d*.03],[.97,h,z+d*.17]],.075,.085,chrome)
  }
  plate(b,0,.27,2.37,42891)
  plate(b,0,.68,-2.27,54178,-1)
  // Small upright side windows with a thick rear quarter.
  for (const s of [-1,1]) {
    const e = (x,y,z) => [s*x,y,z]
    const base = [e(.73,1.0,.76),e(.745,1.01,.02),e(.745,1.01,-.74)]
    const top = [e(.625,1.34,.46),e(.66,1.375,.02),e(.655,1.36,-.7)]
    for (let i=0;i<3;i++) {
      b.rail(base[i],top[i],i===2?.1:.065,.075,color,skin)
      if (i===2) continue
      if (!broken) b.face([base[i],top[i],top[i+1],base[i+1]],lens,'glass')
      else for (let j=0;j<3;j++) {
        const z = base[i][2]+(base[i+1][2]-base[i][2])*(j/3)
        b.face([e(.74,1.0,z),e(.735,1.01,z-.13),e(.72,1.04+b.rand()*.12,z-.07)],0x62747b,'glass')
      }
    }
    b.line(base,.03,.026,chrome)
    b.line(top,.05,.045,color,skin)
    b.strip([[base[2],top[2]],[e(.74,1.0,-1.2),e(.64,1.22,-1.22)],[e(.73,.99,-1.55),e(.6,1.08,-1.55)]],color,skin)
    b.line([[s*.772,.42,.88],[s*.775,.96,.86]],.012,.012,seam,'rubber')
    b.line([[s*.78,.4,.02],[s*.775,.99,.02]],.012,.012,seam,'rubber')
    b.box(s*.79,.88,.14,.025,.035,.14,chrome,'trim')
  }
  // Bulbous roof flowing down into the boot: z, crown, edge, half width.
  const crest = [[.46,1.44,1.34,.625],[.1,1.52,1.375,.66],[-.45,1.53,1.375,.665],[-.95,1.46,1.33,.66],
    [-1.3,1.32,1.2,.64],[-1.56,1.17,1.075,.6],[-1.82,1.03,.95,.52]]
  const roof = crest.map(([z,crown,edge,w],i) => [-1,-.93,-.72,-.4,0,.4,.72,.93,1].map(u => {
    const sag = broken && i<4 ? (.1*sin(i/3*PI)*cos(u*1.55)+.025*cos(i*5+u*3)*(1-abs(u))) : 0
    return [u*w, edge+(crown-edge)*(1-u**4)-sag, z]
  }))
  b.strip(roof,color,skin)
  // Split windscreen, the mark of the decade.
  if (!broken) {
    b.face([[-.72,1.0,.8],[.72,1.0,.8],[.6,1.34,.47],[-.6,1.34,.47]],lens,'glass')
    b.face([[-.36,1.33,-1.3],[.36,1.33,-1.3],[.38,1.2,-1.55],[-.38,1.2,-1.55]],lens,'glass')
  } else for (const s of [-1,1]) {
    b.face([[s*.61,1.33,.47],[s*.72,1.02,.79],[s*.64,1.05,.74],[s*.62,1.19,.6]],0x59696c,'glass')
    b.line([[s*.55,1.02,.86],[s*.22,1.06,.8],[s*.06,1.03,.85]],.016,.021,charcoal,'trim')
    b.line([[s*.33,1.04,.98],[s*.26,1.07,1.9]],.016,.018,hot,'hot')
  }
  b.rail([0,1.02,.805],[0,1.36,.47],.04,.035,color,skin)
  for (const s of [-1,1]) b.rail([s*.73,1.0,.8],[s*.615,1.345,.46],.06,.055,color,skin)
  cabinSeats(b,.02,false,broken)
}

// The server's 'van' footprint, drawn as a 1940s bonneted dock lorry under a laced canvas tilt. It fills the
// van's collision footprint: 2.45 wide, 5.8 long, 2.65 to the top hoop.
export function buildVan(b,v) {
  b.locate(v,2.45,2.65,5.8)
  const cabPaint = v.tone === 1 ? 0x34433b : 0x4a2c27
  const wing = 0x17181a, plank = v.tone === 1 ? 0x4b4a38 : 0x54422f
  const canvas = v.tone === 1 ? 0x8d8a6c : 0x9a8b6a
  // Ladder chassis, axles and wheels (twinned at the rear).
  for (const s of [-1,1]) b.box(s*.52,.62,-.35,.13,.2,4.9,wing,'rubber')
  b.onAxle=true
  for (const s of [-1,1]) {
    wheel(b,s,1.04,.48,1.817,true,false)
    wheel(b,s,1.04,.48,-1.762,true,false)
    wheel(b,s,.72,.48,-1.762,true,false)
  }
  b.onAxle=false
  for (const z of [1.817,-1.762]) b.cyl(0,.48,z,.07,1.9,'x',wing,'rubber',8)
  // Swept front wings running down into the step boards.
  for (const s of [-1,1]) {
    const rows=[]
    for (let i=0;i<=10;i++) {
      const t=i/10*PI*.93
      const z=1.817+.66*cos(t), y=.5+.6*sin(t)
      rows.push([[s*.7,y-.02,z],[s*.95,y+.05,z],[s*1.15,y+.02,z],[s*1.215,y-.11,z]])
    }
    rows.push([[s*.7,.52,.56],[s*.95,.55,.56],[s*1.15,.54,.56],[s*1.215,.46,.56]])
    b.strip(rows,wing)
    b.box(s*1.0,.5,.82,.42,.07,.72,wing,'rubber',.02)
    // Hooded blackout headlamp and its stalk.
    b.cyl(s*.8,1.17,2.44,.13,.2,'z',wing,'paint',14,.16)
    b.cyl(s*.8,1.17,2.55,.115,.016,'z',0x39464a,'glass',14)
    b.box(s*.8,1.19,2.565,.16,.022,.012,0x0b0b0b,'rubber')
    b.rail([s*.8,1.06,2.42],[s*.74,.9,2.36],.045,.045,wing)
  }
  // Alligator bonnet tapering to a tall shell radiator.
  const hood=[]
  for (const [z,w,h] of [[1.45,.8,1.6],[1.9,.66,1.57],[2.35,.55,1.51],[2.68,.48,1.45]]) {
    hood.push([[-w,.9,z],[-w,h-.3,z],[-w*.86,h-.09,z],[-w*.45,h,z],[0,h+.035,z],
      [w*.45,h,z],[w*.86,h-.09,z],[w,h-.3,z],[w,.9,z]])
  }
  b.strip(hood,cabPaint)
  for (const s of [-1,1]) for (let i=0;i<9;i++) b.box(s*(.7-i*.017),1.1,1.6+i*.1,.02,.27,.036,0x101010,'rubber')
  b.rail([0,1.655,1.46],[0,1.49,2.68],.035,.02,0x777a78)
  b.box(0,1.04,2.7,.9,.8,.1,wing,'rubber',.04)
  for (let i=-6;i<=6;i++) b.box(i*.062,1.06,2.765,.022,.68-.006*i*i,.02,0x8b8f8d,'trim')
  b.box(0,1.45,2.71,.66,.09,.12,0x8b8f8d,'trim',.04)
  b.cyl(0,1.52,2.7,.05,.07,'y',0xb29a66,'trim',10)
  b.box(0,.6,2.82,2.2,.15,.14,0x43474a,'trim',.03)
  plate(b,0,.45,2.86,23792)
  // Upright cab: doors, split screen, rounded roof with a drip rail.
  b.box(0,1.2,.93,2.12,.75,1.04,cabPaint,'paint',.07)
  b.box(0,.85,1.0,2.16,.1,1.1,wing,'rubber')
  const roof=[]
  for (const z of [.4,.52,1.3,1.44]) {
    const lip = z===.4||z===1.44 ? .08 : 0
    roof.push([[-1.06,2.1,z],[-1.0,2.24-lip*.5,z],[-.72,2.36-lip,z],[0,2.42-lip,z],
      [.72,2.36-lip,z],[1.0,2.24-lip*.5,z],[1.06,2.1,z]])
  }
  b.strip(roof,cabPaint)
  b.face([[-1.04,1.57,1.45],[1.04,1.57,1.45],[1.01,2.14,1.4],[-1.01,2.14,1.4]],0x1e2a30,'glass')
  for (const x of [-1.04,0,1.04]) b.rail([x,1.55,1.46],[x*.97,2.16,1.41],.07,.06,cabPaint,'paint')
  b.rail([-1.05,1.56,1.47],[1.05,1.56,1.47],.05,.08,cabPaint,'paint')
  b.rail([-1.04,2.16,1.43],[1.04,2.16,1.43],.1,.09,cabPaint,'paint')
  for (const s of [-1,1]) {
    b.rail([s*.12,1.6,1.49],[s*.55,1.9,1.45],.016,.012,0x101010,'rubber')
    for (const z of [.45,1.02,1.39]) b.rail([s*1.05,1.55,z],[s*1.04,2.14,z],.08,.075,cabPaint,'paint')
    b.face([[s*1.045,1.57,.48],[s*1.045,1.57,1.36],[s*1.035,2.11,1.34],[s*1.035,2.11,.48]],0x1e2a30,'glass')
    for (const z of [.48,1.36]) b.line([[s*1.068,.9,z],[s*1.068,1.55,z]],.012,.012,0x0d0d0d,'rubber')
    b.box(s*1.085,1.42,.6,.03,.035,.14,0x8b8f8d,'trim')
    b.rail([s*1.05,1.6,1.4],[s*1.2,1.62,1.52],.03,.03,wing)
    b.box(s*1.21,1.78,1.53,.04,.3,.17,wing,'rubber',.015)
  }
  b.box(0,1.45,.38,2.1,1.35,.06,cabPaint,'paint')
  // Drop-side bed: separate planks, iron stanchions and hinges.
  b.box(0,.84,-1.29,2.36,.12,3.16,plank,'paint')
  for (const s of [-1,1]) {
    for (let i=0;i<3;i++) b.box(s*(1.185+(i===1?.008:0)),.99+i*.19,-1.29,.06,.176,3.14,plank,'paint',.012)
    for (const z of [.26,-.76,-1.8,-2.83]) {
      b.box(s*1.225,1.16,z,.035,.62,.075,wing,'rubber')
      b.box(s*1.235,.92,z+.11,.03,.09,.11,0x6c5a4a,'trim')
    }
  }
  for (const z of [.27,-2.85]) for (let i=0;i<3;i++) b.box(0,.99+i*.19,z,2.36,.176,.06,plank,'paint',.012)
  for (const s of [-1,1]) {
    b.box(s*.95,.66,-2.86,.13,.15,.05,0x5c1a14,'glass',.02)
    b.box(s*.96,.6,-2.5,.42,.4,.04,0x101010,'rubber')
  }
  plate(b,0,.66,-2.89,63932,-1)
  // Canvas tilt: taut over five hoops, slack and creased between them.
  const tilt=[]
  for (let i=0;i<=24;i++) {
    const z=.3-i*3.16/24
    const slack = Math.abs(sin(i*PI/6))
    const sag = slack*.055, crease = .014*sin(i*2.7)
    tilt.push([
      [-1.215,1.4+.02*sin(i*1.9),z],[-1.2+sag*.5+crease,1.8,z],[-1.19+sag*.7-crease,2.22-sag*.4,z],
      [-1.03+sag*.4,2.5-sag,z],[-.55,2.62-sag*1.2+crease,z],[0,2.65-sag*.7,z],[.55,2.62-sag*1.2-crease,z],
      [1.03-sag*.4,2.5-sag,z],[1.19-sag*.7+crease,2.22-sag*.4,z],[1.2-sag*.5-crease,1.8,z],[1.215,1.4+.02*sin(i*2.3),z]
    ])
  }
  b.strip(tilt,canvas,'canvas')
  for (const [row,z] of [[tilt[0],.3],[tilt.at(-1),-2.86]]) {
    const mid=[0,1.42,z]
    for (let k=1;k<row.length;k++) b.face([mid,row[k-1],row[k]],canvas,'canvas',k%3 ? .9 : .78)
  }
  // Tied-back rear flaps, patch and rope lacing.
  b.rail([0,2.6,-2.89],[.04,1.42,-2.9],.05,.02,0x3a3324,'rubber')
  b.face([[-1.222,1.75,-.55],[-1.215,1.73,-1.2],[-1.205,2.14,-1.17],[-1.212,2.17,-.6]],0x6d654c,'canvas')
  for (const s of [-1,1]) {
    for (let i=0;i<13;i++) {
      const z=.24-i*.24
      b.line([[s*1.23,1.47,z],[s*1.245,1.3,z-.12],[s*1.23,1.47,z-.24]],.012,.012,0xa8966c,'rubber')
    }
    for (const z of [-.49,-1.28,-2.07]) b.rail([s*1.226,1.42,z],[s*1.06,2.48,z],.014,.012,0x4a402c,'rubber')
  }
}
