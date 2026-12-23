import { Color } from 'three'

const charcoal = 0x252528, seam = 0x101014, tire = 0x2c2c2c, steel = 0x9da4a6
const lead = 0x494c4e, ash = 0x837771, groove = 0x332e2e, nickel = 0xc7c6be
const lens = 0x374b56, oxide = 0xc0a490, hot = new Color(3.7,.26,.018), ember = new Color(1.8,.064,.009)
const { PI, cos, sin, sqrt, abs, min, max } = Math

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

function roadBody(b, style) {
  const { van, width, length, axles, radius, color, broken } = style
  const w = width*.5, l = length*.5, wheelArch = radius + .072
  const y = van ? 1.12 : .862
  const x = van ? w-.216 : w-.153
  const fenderW = w - .062
  const sill = van ? .29 : .208
  const axle = z => axles.reduce((q,r)=>abs(r-z)<abs(q-z) ? r : q)
  const arc = z => {
    const dz = abs(z-axle(z))
    return dz > wheelArch ? sill : radius + sqrt(max(0, wheelArch**2-dz**2))
  }
  const breadth = z => fenderW - (.134 * max(0,abs(z)-l+.65)**1.3) - (van ? .05 : .034) * cos(z*2)
  const hip = z => y + .043*cos(z*1.26+.68) - (van ? .08 : .065)*max(0,z-l+1.02)
  b.box(0,(y+sill)*.5-.04,0,(x-radius*.32)*2,y-sill-.028,length-.475,groove,'rubber',.077)
  b.box(0,.228,0,width*.63,.145,length-.43,charcoal,'rubber')
  const steps = []
  for (const az of axles) {
    steps.push(az-wheelArch-.008)
    for (let i=0;i<=12;i++) steps.push(az-wheelArch*cos(i*PI/12))
    steps.push(az+wheelArch+.008)
  }
  for (let z=-l+.045;z<l-.04;z+=.3) steps.push(z)
  steps.push(l-.065)
  steps.sort((a,b)=>a-b)
  for (const side of [-1,1]) {
    const rows = []
    for (const z of steps) {
      const R = arc(z), Y = hip(z), X = side*breadth(z)
      const D = Y - R
      rows.push([
        [X*.91,R+.014,z], [X,R,z], [X*1.008,R+min(.045,D*.17),z],
        [X*.995,Y-D*.31,z], [X*1.006,Y-D*.23,z], [X*.98,Y-.019,z], [X*.90,Y,z]
      ])
    }
    b.strip(rows,color)
    b.box(side*fenderW*.998,sill+.027,0,.068,.074,axles[1]-axles[0]-2*wheelArch-.034,
      broken ? ash : lead, 'trim', .024)
    for (const az of axles) {
      const wheelRows = []
      for (let i=0;i<=16;i++) {
        const t = i*PI/16
        const z = az + wheelArch*cos(t), X = side*breadth(z)
        wheelRows.push([[X*.94, radius + (wheelArch-.018)*sin(t),z],
          [X*1.015,radius+wheelArch*sin(t),z],[X*1.01,radius+(wheelArch+.026)*sin(t),z+.026*cos(t)]])
      }
      b.strip(wheelRows,van ? charcoal : broken ? ash : 0x65717b, 'trim')
      b.onAxle=true
      wheel(b,side,x,radius,az,van,broken)
      b.onAxle=false
    }
    for (const z of [axles[0] + wheelArch+.067, .09, axles[1]-wheelArch-.036]) {
      const X = breadth(z) * side
      b.line([[X*.997,sill+.05,z],[X*1.002,y-.16,z],[X*1.009,hip(z)-.043,z+.038]],.013,.009,seam,'rubber')
    }
    for (const z of van ? [.93] : [-.846,.30]) {
      b.box(side*breadth(z)*1.014,hip(z)-.113,z,.036,.046,.181,seam,'rubber',.012)
      b.box(side*breadth(z)*1.025,hip(z)-.11,z,.034,.024,.153,steel,'trim',.01)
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

function carFront(b, broken) {
  // Curved front valance and a detached bumper held by one bent bracket.
  for (const side of [-1,1]) {
    b.box(side*.733,.535,2.197,.408,.39,.24,broken ? ash : 0x586572,'paint',.081)
    b.box(side*.705,.623,2.297,.436,.221,.091,0x231d1b,'rubber',.046)
    const x = side*.69
    b.cyl(x,.67,2.3,.148,.12,'z',broken ? ash : 0x222326,'paint',18,.12)
    b.ring(x,.67,2.365,.128,.017,'z',broken ? ash : nickel,'trim',21)
    b.cyl(x,.67,2.362,.115,.024,'z',broken && side<0 ? seam : 0x879395,'glass',21,.09)
    if (!broken || side>0) b.cyl(x,.67,2.38,.04,.008,'z',broken ? 0x453933 : 0xf8db92,broken ? 'trim' : 'hot',13)
    b.box(side*.711,.295,2.302,.433,.115,.134,broken ? oxide : nickel,'trim',.033,[.036,side*.16,side*-.054])
    b.box(side*.644,.298,2.376,.109,.151,.044,lead,'rubber',.018)
    if (broken && side===1) {
      b.line([[.826,.36,2.32],[.905,.16,2.377],[.818,.042,2.486]],.034,.029,steel,'trim')
    }
  }
  b.box(0,.62,2.263,.62,.5,.11,0x17191b,'rubber',.1)
  for (let i=-7;i<=7;++i) {
    const x = i*.037
    const dz = .03*(1-abs(i)/8)
    b.rail([x,.41+.3*x*x,2.328+dz],[x*1.01,.85-.9*x*x,2.319+dz],
      i%3===0?.016:.011,.013,broken ? 0x846d5d : steel,'trim')
  }
  b.line([[-.31,.42,2.34],[-.29,.78,2.34],[-.15,.865,2.35],[0,.88,2.355],[.15,.865,2.35],[.29,.78,2.34],[.31,.42,2.34]],.032,.026,nickel)
  b.line([[0,.42,2.37],[0,.89,2.37]],.02,.02,nickel)
  b.box(0,.293,2.318,1.044,.135,.126,broken ? ash : steel,'trim',.022,[0,.016,-.027])
  plate(b,-.015,.305,2.39,42891)
  b.box(0,.184,2.198,1.64,.078,.216,groove,'rubber',.021)
}

function carHood(b,color,broken) {
  for (const side of [-1,1]) {
    const rows=[]
    for (let i=0;i<=12;i++) {
      const f = i / 12, z = .914 + f*1.391
      const cross = []
      const width = .869 - .028*f + .022*sin(f*PI)
      // A warped and torn bonnet exposes the engine bay below the flame core.
      const hole = broken ? .07+.23*sin(f*PI)+.055*sin(f*19.7+side) : 0
      const lift = broken ? (.096+.126*sin(PI*f*1.4))*(1-f) : 0
      for (const t of [0,.21,.56,.74,.82,.92,1]) {
        const x = side*(hole+(width-hole)*t)
        const fold = broken ? (sin(x*15+z*7.2)*.036+sin(z*18.4)*.023)*(1-t*.6) : 0
        const y = .884-.077*f-.042*f*f + .028*(1-t*t) + lift*(1-t) + fold
        cross.push([x,y,z])
      }
      cross.push([side*(width+.04),.81-f*.106,z])
      rows.push(cross)
    }
    b.strip(rows,color)
    b.line(rows.map(row=>row[4]),.012,.012,broken ? 0x655349 : steel)
    if (broken) {
      b.line(rows.map(row=>row[0]),.028,.025,0xbdae96,'char')
      b.line(rows.slice(1,9).map(row=>[row[0][0]*.91,row[0][1]-.046,row[0][2]]),.015,.018,hot,'hot')
    }
  }
  if (broken) {
    b.box(0,.738,1.59,.623,.108,1.405,0x392c22,'rubber')
    for (let i=0;i<11;i++) {
      b.box((b.rand()-.5)*.49,.804+b.rand()*.08,.97+b.rand()*1.14,
        .036+b.rand()*.062,.069,.31,i%4 ? 0xac9382 : ember,i%4 ? 'char' : 'hot',0,[b.rand()*.8,b.rand(),0])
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

export function buildWagon(b,v) {
  b.locate(v,2.05,1.44,4.75)
  const broken = v.burning
  const color = [0x2a2b2e,0x2f3a30,0x46241f,0x27313f][v.tone % 4]
  roadBody(b,{van:false, width:2.05, length:4.75, axles:[-1.44,1.472],radius:.332,color,broken})
  carHood(b,color,broken)
  carFront(b,broken)
  cabinSeats(b,.161,false,broken)
  b.box(0,.82,-.2,1.716,.044,2.11,charcoal,'rubber',.02)
  // Separate swept mudguards over each wheel, joined by a running board.
  for (const s of [-1,1]) {
    for (const [az,from,to] of [[1.472,-.04,.92],[-1.44,.03,.97]]) {
      const rows=[]
      for (let i=0;i<=10;i++) {
        const t=(from+(to-from)*i/10)*PI, z=az+.5*cos(t), y=.34+.45*sin(t)
        rows.push([[s*.8,y-.02,z],[s*.9,y+.055,z],[s*.99,y+.035,z],[s*1.022,y-.07,z]])
      }
      b.strip(rows,color,broken?'char':'paint')
      b.line(rows.map(row=>row[3]),.022,.022,broken ? ash : steel)
    }
    b.box(s*.93,.27,.016,.19,.05,1.93,charcoal,'rubber',.018)
    b.line([[s*1.018,.3,-.95],[s*1.018,.3,.98]],.018,.018,broken ? ash : nickel)
  }
  // Upright pillars under a rounded roof, two doors a side.
  for (const s of [-1,1]) {
    const e = (x,y,z) => [s*x,y,z]
    const base = [e(.912,.849,1.06),e(.919,.875,.08),e(.913,.89,-.86),e(.9,.88,-1.34)]
    const roof = [e(.716,1.35,.5),e(.75,1.385,.05),e(.748,1.372,-.79),e(.72,1.3,-1.06)]
    for (let i=0;i<4;i++) {
      b.rail(base[i],roof[i],i===3?.16:.07,i===3?.15:.075,color,'paint')
      if (i===3) continue
      if (i===2) { b.face([base[i],roof[i],roof[i+1],base[i+1]],color,broken?'char':'paint'); continue }
      if (!broken) b.face([base[i],roof[i],roof[i+1],base[i+1]],lens,'glass')
      else {
        const p=base[i],q=base[i+1]
        for(let j=0;j<4;j++) {
          const z=p[2]+(q[2]-p[2])*(j/4)
          b.face([e(.89,.86,z),e(.882,.869,z-.14),e(.864,.91+b.rand()*.13,z-.08)],0x62747b,'glass')
        }
      }
    }
    b.line(base,.029,.024,broken ? lead : nickel)
    b.line(roof,.044,.04,broken ? lead : steel)
    b.line([e(.861,.86,1.0),e(.99,.936,.84),e(1.0,.948,.85)],.03,.03,lead)
    b.box(s*.98,.97,.85,.09,.09,.13,broken ? ash : color,'paint',.035,[0,s*.27,.07])
    b.box(.74*s,.66,-2.29,.11,.15,.07,0x6e2320,'glass',.035)
    b.cyl(.612*s,.197,-2.284,.044,.173,'z',steel,'trim',13)
  }
  // The roof runs straight down into a humped boot: z, crown, edge, half width.
  const back = [[.52,1.385,1.335,.72],[.2,1.435,1.37,.74],[-.3,1.45,1.378,.75],[-.8,1.428,1.366,.748],
    [-1.12,1.34,1.262,.75],[-1.45,1.19,1.09,.78],[-1.8,1.055,.94,.81],[-2.08,.965,.85,.82],[-2.24,.85,.77,.8]]
  const rows = back.map(([z,crown,edge,w],i) => [-1,-.915,-.735,-.44,0,.44,.735,.915,1].map(u => {
    const sag = broken && i<4 ? (.11*sin(i/3*PI)*cos(u*1.55)+.03*cos(i*5+u*3)*(1-abs(u))) : 0
    return [u*w, edge+(crown-edge)*(1-u*u)-sag, z]
  }))
  b.strip(rows,color,broken?'char':'paint')
  for (const s of [-1,1]) {
    // Flanks of the boot, from the body top up to the roof edge.
    const flank = back.slice(4).map(([z,,edge,w]) => [[s*.91,.86,z],[s*w,max(edge,.8),z]])
    b.strip(flank,color,broken?'char':'paint')
  }
  b.box(0,1.34,.52,1.46,.055,.07,color,'paint')
  b.box(0,.6,-2.2,1.74,.44,.14,color,'paint',.07)
  b.box(0,.316,-2.259,1.785,.11,.12,broken ? lead : nickel,'trim',.045)
  b.line([[-.02,1.04,-1.84],[-.02,.74,-2.28]],.022,.018,broken ? ash : nickel)
  plate(b,0,.55,-2.283,54178,-1)
  if(!broken) {
    b.face([[-.899,.855,1.08],[.899,.855,1.08],[.715,1.34,.52],[-.715,1.34,.52]],lens,'glass')
    b.face([[-.44,1.305,-1.2],[.44,1.305,-1.2],[.47,1.145,-1.56],[-.47,1.145,-1.56]].map(([x,y,z]) => [x,y+.035,z]),lens,'glass')
    b.rail([0,.86,1.085],[0,1.345,.52],.03,.026,steel,'trim')
  } else {
    for (const s of [-1,1]) {
      b.face([[s*.701,1.33,.51],[s*.878,.893,1.03],[s*.781,.93,.93],[s*.773,1.1,.74]],0x59696c,'glass')
      b.face([[s*.692,1.325,.52],[s*.357,1.325,.52],[s*.5,1.27,.6]],0x54646c,'glass')
      b.line([[s*.62,.897,1.11],[s*.258,.942,1.04],[s*.071,.903,1.1]],.016,.021,charcoal,'trim')
    }
  }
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
