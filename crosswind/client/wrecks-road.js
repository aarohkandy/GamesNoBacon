import { Color } from 'three'
import { board } from './wrecks-tram.js'
import { fracture, warningTape } from './wrecks-damage.js'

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
  const n = commercial ? 8 : 5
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
    for (let l=0;l<2;l++) {
      const x = side*(.598+l*.196)
      b.cyl(x,.62,2.336,.097,.046,'z',0x322e2e,'trim',17)
      b.ring(x,.62,2.357,.086,.012,'z',broken ? ash : nickel,'trim',19)
      b.cyl(x,.62,2.362,.073,.018,'z',broken && l===0 && side<0 ? seam : 0x879395,'glass',19,.06)
      b.cyl(x,.62,2.376,.034,.008,'z',broken ? 0x453933 : 0xf8db92,broken ? 'trim' : 'hot',13)
      if (!b.low && (side>0 || l===1)) {
        for (let i=-2;i<=2;++i) b.box(x+i*.021,.62,2.375,.004,.107-.011*abs(i),.005,steel,'trim')
      }
    }
    b.box(side*.818,.464,2.312,.121,.039,.034,broken ? 0x664125 : 0xdb6423, 'glass',.015)
    b.box(side*.711,.295,2.302,.433,.115,.134,broken ? oxide : nickel,'trim',.033,[.036,side*.16,side*-.054])
    b.box(side*.644,.298,2.376,.109,.151,.044,lead,'rubber',.018)
    if (broken && side===1) {
      b.line([[.826,.36,2.32],[.905,.16,2.377],[.818,.042,2.486]],.034,.029,steel,'trim')
    }
  }
  b.box(0,.582,2.263,1.038,.416,.11,0x17191b,'rubber',.056)
  for (let i=-11;i<=11;++i) {
    const x = i*.043
    const dz = .018*(1-abs(i)/12)
    b.rail([x,.421+.014*abs(x),2.328+dz],[x*1.01,.716+.054*abs(x),2.319+dz],
      i%3===0?.016:.011,.013,broken ? 0x846d5d : steel,'trim')
  }
  b.line([[-.536,.723,2.313],[-.31,.729,2.342],[0,.696,2.352],[.263,.758,2.339],[.536,.732,2.311]],.032,.022,nickel)
  for (const h of [.408,.527]) {
    b.line([[-.501,h,2.33],[-.261,h+.027,2.35],[0,h-.035,2.362],[.282,h+.044,2.345],[.501,h,2.331]],.022,.025,steel)
  }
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
  const color = [0x5d4f4b,0x626772,0x675653,0x476075][v.tone % 4]
  roadBody(b,{van:false, width:2.05, length:4.75, axles:[-1.44,1.472],radius:.332,color,broken})
  carHood(b,color,broken)
  carFront(b,broken)
  cabinSeats(b,.161,false,broken)
  b.box(0,.82,-.601,1.716,.044,2.913,charcoal,'rubber',.02)
  // Pillars rake forward and rearward along the belt, with narrow exposed
  // seams and drip mouldings framing a slightly bowed roof.
  for (const s of [-1,1]) {
    const e = (x,y,z) => [s*x,y,z]
    const base = [e(.912,.849,1.128),e(.919,.875,.08),e(.913,.896,-1.065),e(.861,.87,-2.132)]
    const roof = [e(.709,1.352,.315),e(.741,1.367,.014),e(.744,1.359,-1.04),e(.697,1.306,-1.895)]
    for (let i=0;i<4;i++) {
      b.rail(base[i],roof[i],i===3?.122:.065,i===3?.126:.073,color,'paint')
      if (i===3) continue
      if (!broken) b.face([base[i],roof[i],roof[i+1],base[i+1]],lens,'glass')
      else if (i!==0) {
        const p=base[i],q=base[i+1]
        for(let j=0;j<5;j++) {
          const z=p[2]+(q[2]-p[2])*(j/5)
          b.face([e(.89,.86,z),e(.882,.869,z-.144),e(.864,.914+b.rand()*.14,z-.082)],0x62747b,'glass')
        }
      }
    }
    b.line(base,.029,.024,nickel)
    b.line(roof,.048,.043,broken ? lead : steel)
    b.line([e(.861,.86,1.059),e(.997,.936,.856),e(1.024,.948,.867)],.037,.037,lead)
    b.box(s*1.002,.972,.869,.137,.088,.162,broken ? ash : color,'paint',.037,[0,s*.27,.07])
    if (!broken || s>0) b.line([e(.598,1.403,-1.75),e(.598,1.48,-1.633),e(.598,1.491,.056),e(.61,1.404,.18)],.037,.041,lead)
    b.box(.742*s,.618,-2.278,.285,.18,.087,0x923432,'glass',.029)
    b.box(.749*s,.602,-2.329,.204,.033,.012,0xf8c0a5,'glass')
    b.cyl(.612*s,.197,-2.284,.044,.173,'z',steel,'trim',13)
  }
  const rows = []
  for(let i=0;i<=10;i++) {
    const f=i/10, z=.344 - 2.293*f
    const across=[]
    for (const u of [-1,-.915,-.735,-.44,0,.44,.735,.915,1]) {
      const w=.736-.028*cos(2*PI*f)
      const sag=broken ? (.127*sin(f*PI)*cos(u*1.55)+.046*cos(f*17+u*3)*(1-abs(u))) : 0
      across.push([u*w,1.39+.055*(1-u*u)-.047*abs(2*f-1)-sag,z])
    }
    rows.push(across)
  }
  b.strip(rows,color,broken?'char':'paint')
  for (const z of [.316,-1.908]) b.box(0,1.331,z,1.451,.057,.061,color,'paint')
  b.box(0,.645,-2.199,1.768,.417,.124,color,'paint',.046)
  b.box(0,.316,-2.259,1.785,.184,.143,lead,'trim',.047)
  plate(b,0,.57,-2.283,54178,-1)
  b.box(0,.862,-2.12,1.74,.067,.244,color,'paint',.025)
  if(!broken) {
    b.face([[-.899,.855,1.117],[.899,.855,1.117],[.715,1.36,.315],[-.715,1.36,.315]],lens,'glass')
    b.face([[-.854,.863,-2.152],[.854,.863,-2.152],[.698,1.335,-1.918],[-.698,1.335,-1.918]],lens,'glass')
  } else {
    for (const s of [-1,1]) {
      b.face([[s*.701,1.353,.316],[s*.878,.893,1.067],[s*.781,.93,.94],[s*.773,1.104,.691]],0x59696c,'glass')
      b.face([[s*.692,1.342,.332],[s*.357,1.342,.331],[s*.5,1.293,.43]],0x54646c,'glass')
      b.line([[s*.62,.897,1.156],[s*.258,.942,1.079],[s*.071,.903,1.14]],.016,.021,charcoal,'trim')
    }
  }
}

// A long-wheelbase municipal work van. The front fairing is a series of
// narrowing rings rather than a scaled box, with wraparound rain gutters,
// a deep angled windscreen and a short canted hood over the radiator.
export function buildVan(b,v) {
  b.locate(v,2.45,2.65,5.8)
  const body = v.tone === 1 ? 0x96978a : 0xb29b79
  const roofColour = v.tone === 1 ? 0x7e8782 : 0x77756d
  roadBody(b,{van:true,width:2.45,length:5.8,axles:[-1.762,1.817],radius:.423,color:body,broken:false})
  const cross = []
  for (const [y,hw,front,back,r] of [
    [.99,1.115,1.956,-2.799,.111],
    [1.161,1.127,1.895,-2.814,.129],
    [1.27,1.12,1.83,-2.811,.118],
    [2.041,1.03,1.475,-2.793,.136],
    [2.22,1.005,1.399,-2.781,.127],
    [2.302,.986,1.328,-2.759,.143],
    [2.396,.911,1.257,-2.706,.142],
    [2.427,.789,1.212,-2.645,.147]
  ]) {
    const row = [
      [-hw+r,y,front],[hw-r,y,front],[hw-r*.273,y,front-r*.278],[hw,y,front-r],
      [hw,y,back+r],[hw-r*.278,y,back+r*.278],[hw-r,y,back],[-hw+r,y,back],
      [-hw+r*.278,y,back+r*.278],[-hw,y,back+r],[-hw,y,front-r],[-hw+r*.278,y,front-r*.278]
    ]
    row.push(row[0])
    cross.push(row)
  }
  b.strip(cross,body)
  b.face(cross.at(-1).slice(0,-1), roofColour)
  cabinSeats(b,1.075,true,false)
  // Curved bonnet and inset valley along the front.
  const rings = []
  for (const [z,h,w] of [[1.764,1.323,1.071],[1.974,1.271,1.061],[2.395,1.153,1.051],[2.711,1.055,.98],[2.788,.998,.962]]) {
    const row=[]
    for (const side of [-1,-.87,-.737,-.677,-.53,0,.53,.677,.737,.87,1]) {
      row.push([w*side,h+.037-.053*side*side+(abs(side)===.737?.026:0),z])
    }
    row.push([w*1.045,1.002,z])
    row.unshift([-w*1.045,1.002,z])
    rings.push(row)
  }
  b.strip(rings,body)
  b.box(0,.778,2.667,2.078,.442,.261,body,'paint',.102)
  b.box(0,.384,2.692,2.13,.237,.276,0x393838,'rubber',.063)
  b.box(0,.55,2.823,2.016,.116,.089,steel,'trim',.028)
  b.box(0,.812,2.801,1.241,.416,.069,seam,'rubber',.065)
  for(let i=0;i<5;i++) {
    const y=.668+i*.069
    b.line([[-.588,y+.025,2.828],[-.364,y,2.859],[0,y-.018,2.862],
      [.364,y,2.859],[.588,y+.025,2.828]],.027,.021,i===3 ? nickel : lead)
  }
  b.ring(0,.817,2.883,.082,.014,'z',nickel,'trim',14)
  b.cyl(0,.817,2.882,.072,.012,'z',lead,'trim',13)
  plate(b,0,.426,2.847,23792)
  // The sidewalls of the cab lean in as the windshield rakes towards the roof.
  const pane = [[-1.012,1.283,1.863],[1.012,1.283,1.863],[.908,2.172,1.447],[-.908,2.172,1.447]]
  b.face(pane,0x30404a,'glass')
  b.line([...pane,pane[0]],.041,.038,charcoal,'rubber')
  b.line([[-.918,2.102,1.487],[.918,2.102,1.487]],.009,.038,0x627871,'glass')
  const lamp = new Color(2.29,1.397,.64)
  // A point impact on the upper corner has splintered the weathered glass.
  // The glazing itself slopes backwards by .416m over the .889m opening.
  const windshield=(x,y)=>[x,y,1.872-(y-1.283)*.416/.889]
  fracture(b,(u,h)=>windshield(.476+u,1.83+h),.31,13)
  if (!b.low) {
    fracture(b,(u,h)=>windshield(-.607+u,1.505+h),.128,7)
    b.line([windshield(.491,1.844),windshield(.638,2.009),windshield(.741,2.04),
      windshield(.808,2.164)],.005,.003,0x8fa4a9,'glass')
  }
  // Slatted vent, peened fasteners and two ribbed straps on the service hood.
  b.box(0,1.31,1.875,1.817,.036,.105,groove,'rubber',.013,[.18,0,0])
  for(let i=-13;i<=13;i++) b.box(i*.061,1.337,1.887,.038,.015,.053,0x777b79,'trim',0,[.168,0,0])
  for (const side of [-1,1]) {
    b.line([[side*.851,1.283,1.934],[side*.846,1.177,2.393],
      [side*.816,1.084,2.686],[side*.749,1.02,2.791]],.029,.019,steel)
    b.box(side*.694,1.1,2.659,.071,.029,.129,lead,'trim',.014,[.23,0,0])
    for (let i=0;i<4;i++) {
      const x=.146+.126*i
      b.face([[x*side,1.013,2.787],[(x+.079)*side,1.015,2.785],
        [(x+.19)*side,1.101,2.678],[(x+.104)*side,1.104,2.676]],0xcf7e35,'paint')
    }
  }
  for (const s of [-1,1]) {
    const x=1.128*s
    // Multi-part lamp bowls, fluted lenses and amber side repeaters.
    b.box(.808*s,.82,2.774,.381,.247,.083,0x272826,'rubber',.048,[0,s*.147,0])
    b.box(.783*s,.83,2.824,.334,.185,.039,0x9ca59f,'glass',.034,[0,s*.147,0])
    b.cyl(.77*s,.83,2.839,.076,.051,'z',steel,'trim',14)
    b.cyl(.77*s,.83,2.866,.058,.012,'z',s<0 ? lamp : 0xa9a391,s<0?'hot':'glass',14)
    for (let i=0;i<7;i++) b.box((.648+.043*i)*s,.829,2.859-.007*i,.006,.142,.008,0xb2ac9d,'glass')
    b.box(.993*s,.818,2.747,.068,.144,.108,0xde702b,'glass',.022)
    b.cyl(.818*s,.396,2.833,.06,.042,'z',steel,'trim',12)
    b.cyl(.818*s,.396,2.859,.042,.018,'z',0xbbad70,'glass',10)
    const window = [[s*1.131,1.223,.731],[s*1.117,1.223,1.677],[s*1.021,2.117,1.313],[s*1.03,2.117,.731]]
    b.face(window,lens,'glass')
    b.line([...window,window[0]],.046,.039,charcoal,'rubber')
    b.rail([s*1.13,1.22,1.536],[s*1.039,2.116,1.222],.03,.025,lead)
    b.line([[s*.753,1.302,1.87],[s*.464,1.392,1.84],[s*.084,1.44,1.813]],.021,.017,charcoal)
    b.line([[s*1.087,1.433,1.619],[s*1.191,1.438,1.714],[s*1.224,1.578,1.723]],.051,.042,lead)
    b.box(s*1.216,1.615,1.714,.105,.29,.162,lead,'rubber',.044)
    b.box(s*1.216,1.63,1.638,.092,.221,.021,0x809ba1,'glass',.015)
    // Rain-worn utility livery is partially concealed by the sliding rail.
    const face=[s*1.132,s*1.082]
    b.face([[face[0],1.344,-2.584],[face[0],1.344,.501],
      [face[1],1.703,.501],[face[1],1.703,-2.584]],0x35575b,'paint')
    b.face([[face[0]+s*.002,1.35,-2.567],[face[0]+s*.002,1.35,.491],
      [face[0]-s*.002,1.395,.491],[face[0]-s*.002,1.395,-2.567]],0xe0b485,'trim')
    const l=s<0 ? -1.766 : .247, r=s<0 ? .247 : -1.766
    board(b,[[s*1.13,1.434,l],[s*1.13,1.434,r],[s*1.093,1.663,r],[s*1.093,1.663,l]],3,.89)
    warningTape(b,s,1.156,1.039,-2.601,1.039,-1.149,.087)
    if(!b.low) {
      const y=1.72,z=1.146
      fracture(b,(u,h)=>[s*(1.089-h*.112),y+h,z+u],.195,7)
    }
    // Pressed sheet-metal cargo panels, hinge knuckles and sliding runners.
    for(const z of [-1.864,-.248]) {
      const length=z<-.5 ? 1.349 : 1.648
      const rim = [[s*1.111,1.366,z-length*.47],[s*1.129,1.29,z-length*.414],
        [s*1.129,1.29,z+length*.426],[s*1.111,1.366,z+length*.47],
        [s*1.036,2.003,z+length*.47],[s*1.038,2.079,z+length*.406],
        [s*1.038,2.079,z-length*.402],[s*1.041,2.003,z-length*.47]]
      b.face(rim,roofColour)
      b.line([...rim,rim[0]],.022,.022,0x65655c,'paint')
    }
    for (const z of [.628,-1.094]) {
      const top = [s*1.026,2.199,z]
      b.line([[x,.549,z],[s*1.136,1.147,z],top],.015,.017,charcoal,'rubber')
      b.box(s*1.137,1.106,z-.106,.036,.134,.064,lead,'trim',.018)
    }
    b.box(s*1.136,1.123,-1.616,.062,.056,1.848,lead,'rubber',.021)
    b.box(s*1.13,1.208,-.893,.044,.064,3.378,0xb5a784,'trim')
    b.box(s*1.09,2.175,-.7,.068,.048,3.933,steel,'trim')
    b.rail([s*.883,2.425,-2.517],[s*.883,2.425,1.183],.052,.056,steel)
    for(const z of [-2.186,-.625,.87]) {
      b.box(s*.783,2.456,z,.125,.131,.124,lead,'trim')
      b.box(s*.941,2.552,z,.056,.127,.064,steel,'trim')
    }
    for (const z of [-2.519,-1.935,-.556,.195,1.176,2.247]) {
      b.box(s*1.144,1.072,z,.021,.047,.107,0xe29c54,'glass')
    }
    for (let i=0;i<3;i++) {
      b.box(s*.968,.849+i*.188,-2.815,.193,.171,.069,i===1 ? 0xb7834a : 0x963027,'glass',.019)
      b.box(s*.964,1.29+i*.363,-2.81,.067,.086,.041,steel,'trim')
    }
    b.box(s*.453,1.709,-2.793,.786,.789,.056,charcoal,'rubber',.076,[-.051,0,0])
    b.box(s*.453,1.709,-2.819,.708,.699,.048,lens,'glass',.072,[-.051,0,0])
  }
  for(const z of [-2.186,-.625,.87]) b.box(0,2.535,z,1.973,.062,.075,steel,'trim')
  // Coiled aerial and a damaged amber strobe bracket, clipped down to the rack.
  b.box(0,2.515,.599,1.294,.057,.201,lead,'trim',.023)
  b.box(0,2.57,.602,1.052,.094,.173,0x60351a,'glass',.026)
  for (let i=0;i<9;i++) {
    b.box(-.454+i*.114,2.578,.699,.086,.058,.034,
      i===1 || i===6 ? new Color(1.46,.409,.022) : 0xcb7423,i===1 || i===6?'hot':'glass')
  }
  b.line([[.738,2.428,-2.114],[.791,2.589,-1.81],[.834,2.643,-1.511]],.021,.022,lead)
  b.cyl(.736,2.431,-2.124,.04,.107,'y',lead,'trim',8)
  b.ring(.522,.301,2.831,.063,.014,'z',oxide,'trim',14)
  b.box(0,.406,-2.813,2.049,.237,.168,lead,'rubber',.041)
  b.box(0,.822,-2.746,1.907,.692,.111,body,'paint',.031)
  b.line([[0,.543,-2.82],[0,1.221,-2.827],[0,2.26,-2.784]],.021,.022,0x202326,'rubber')
  b.box(-.121,1.187,-2.84,.139,.051,.043,lead,'trim',.014)
  plate(b,.346,.943,-2.808,63932,-1)
}
