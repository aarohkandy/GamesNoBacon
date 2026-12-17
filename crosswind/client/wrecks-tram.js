import { fracture, damagedBay, warningTape } from './wrecks-damage.js'
import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from 'three'

const steel=0x8f9795, iron=0x3f4142, oxide=0x877266, rubber=0x232628, glass=0x344548
const body=0x415953, cream=0xc3b59b, yellow=0xc29258
const { sin } = Math

// The local transit operator's amber matrix is an original 5 × 7 pixel type.
// Baking the lamps in one tiny texture avoids drawing hundreds of LED meshes.
const glyphs = {
  A:[14,17,17,31,17,17,17], B:[30,17,17,30,17,17,30], C:[15,16,16,16,16,16,15],
  D:[30,17,17,17,17,17,30], E:[31,16,16,30,16,16,31], H:[17,17,17,31,17,17,17],
  I:[14,4,4,4,4,4,14], K:[17,18,20,24,20,18,17], L:[16,16,16,16,16,16,31],
  M:[17,27,21,21,17,17,17], N:[17,25,21,21,19,17,17], O:[14,17,17,17,17,17,14],
  P:[30,17,17,30,16,16,16], R:[30,17,17,30,20,18,17], S:[15,16,16,14,1,1,30],
  T:[31,4,4,4,4,4,4], U:[17,17,17,17,17,17,14], W:[17,17,17,21,21,21,10],
  Y:[17,17,10,4,4,4,4], 1:[4,12,4,4,4,4,14], 7:[31,1,2,2,4,4,4],
  0:[14,17,19,21,25,17,14], 2:[14,17,1,2,4,8,31], 3:[30,1,1,14,1,1,30]
}

export function transitAtlas() {
  const width=512, height=256
  const pixels=new Uint8Array(width*height*4)
  const labels=['17  BLACKWATER','17  SOUTH PIER','TW  723','NORTH DEPOT']
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    const row=Math.floor(y/64)
    const offset=((height-1-y)*width+x)*4
    const text=labels[row]
    const x0=(width-text.length*36)/2
    const u=Math.floor((x-x0)/6), v=Math.floor((y%64-11)/6)
    const g=glyphs[text[Math.floor(u/6)]]
    const lit=g && v>=0 && v<7 && u%6<5 && (g[v] & (16 >> (u%6)))
    const glow = lit ? (x%6===0 || y%6===0 ? .49 : .9+sin(u*7+v*19)*.1) : .06
    pixels[offset]=254*glow
    pixels[offset+1]=(row<2 ? 167 : 209)*glow
    pixels[offset+2]=(row<2 ? 66 : 154)*glow
    pixels[offset+3]=255
  }
  const atlas=new DataTexture(pixels,width,height)
  atlas.colorSpace=SRGBColorSpace
  atlas.generateMipmaps=true
  atlas.minFilter=LinearMipmapLinearFilter
  atlas.magFilter=LinearFilter
  atlas.needsUpdate=true
  return atlas
}

export function board(b, corners, row, intensity) {
  const buf=b.batch('sign')
  const first=buf.uv.length
  b.face(corners,new Color(intensity,intensity,intensity),'sign')
  const top=1-row*.25-.004, bottom=top-.242
  buf.uv.splice(first,8,0,bottom,1,bottom,1,top,0,top)
}

function bogie(b, side, z) {
  const x=side*.971
  b.box(x,.412,z,.192,.342,2.139,iron,'trim',.03)
  b.box(x,.267,z,.21,.091,1.823,rubber,'rubber')
  for (const dz of [-.684,.684]) {
    const Z=z+dz
    b.cyl(x,.337,Z,.334,.181,'x',iron,'trim',19)
    b.cyl(x+side*.094,.337,Z,.276,.032,'x',oxide,'char',18)
    b.cyl(x+side*.122,.337,Z,.172,.072,'x',steel,'trim',16)
    b.cyl(x+side*.164,.337,Z,.1,.074,'x',iron,'trim',10)
    b.box(x+side*.181,.41,Z,.078,.17,.243,iron,'trim')
    if (!b.low) {
      for (let k=0;k<5;k++) b.cyl(x+side*.12,.24+k*.048,Z-dz*.56,.078,.026,'y',k%2 ? oxide : steel,'trim',7)
    }
  }
  b.box(x+side*.162,.479,z,.081,.097,2.019,0x6c5a50,'trim')
  b.box(x+side*.204,.431,z,.086,.242,.522,rubber,'rubber')
  b.box(x+side*.256,.431,z,.034,.145,.247,oxide,'char')
}

function tramWindow(b, s,z,wide,damage,lit) {
  const x=s*1.266
  const X=d=>x+s*d
  if (lit) {
    // Genuine window recesses, seat backs, ceiling lights and central grab
    // bars visible behind chipped glazing at the end of the carriage.
    b.box(X(-.279),1.931,z,.041,1.178,wide-.042,0x53483c,'rubber')
    b.box(X(-.152),2.426,z,.284,.134,wide-.032,0x7a705f,'paint')
    b.box(X(-.139),2.34,z,.084,.064,wide-.185,new Color(2.04,1.399,.665),'fluorescent')
    b.box(X(-.193),2.128,z,.104,.311,wide-.144,new Color(.257,.147,.075),'fluorescent')
    for(const d of [-1,1]) {
      b.box(X(-.12),1.653,z+wide*d*.223,.134,.363,wide*.368,0x644432,'rubber',.034)
      b.box(X(-.15),1.855,z+wide*d*.223,.086,.095,wide*.282,0x6b5140,'paint',.031)
      b.cyl(X(-.034),1.844,z+wide*d*.373,.016,.956,'y',steel,'trim',7)
      b.box(X(-.076),1.888,z+wide*d*.465,.206,1.081,.064,iron,'trim')
    }
    b.rail([X(-.031),2.084,z-wide*.431],[X(-.031),2.084,z+wide*.421],.026,.022,yellow)
    b.box(X(.026),2.437,z,.026,.057,wide-.088,0x928a6f,'glass')
    b.box(X(.03),1.482,z,.036,.083,wide-.072,glass,'glass')
    b.rail([X(.017),2.044,z-.04],[X(.017),2.376,z-.021],.022,.021,iron)
  } else if (!damage) {
    b.box(X(-.039),1.924,z,.078,1.229,wide,iron,'trim')
    b.box(X(.005),1.956,z,.025,1.124,wide-.051,rubber,'rubber')
    b.box(X(.026),1.953,z,.019,1.036,wide-.129,lit ? 0x676554 : glass,'glass')
    // A reflection of directional roof strips and dark raised window frames.
    b.box(X(.039),2.33,z,.014,.032,wide-.147,lit ? 0x998463 : 0x4c5a5d,'glass')
    b.box(X(.04),1.654,z,.012,.054,wide-.147,lit ? 0x505246 : 0x314144,'glass')
    if(Math.abs(z)<.1 || z*s<0) fracture(b,(u,v)=>[X(.041),1.915+v,z+u-.069],.275,9)
  } else {
    b.box(X(-.28),1.914,z,.053,1.153,wide-.069,0x1c2021,'rubber')
    // Dark, unlit cabin with seat cushions visible through a broken pane.
    for (const dir of [-1,1]) {
      const u=z+dir*wide*.252
      b.box(X(-.129),1.579,u,.167,.305,wide*.361,0x534338,'rubber',.042)
      b.box(X(-.125),1.745,u,.103,.097,wide*.279,leadTone,'rubber',.031)
      b.rail([X(-.06),1.64,u],[X(-.06),2.415,u],.026,.027,steel)
    }
    damagedBay(b,s,z)
    for(let i=0;i<9;i++) {
      const u=z+((i/9)-.5)*(wide-.127), v=u+(wide-.127)/9
      b.face([[X(.025),1.429,u],[X(.025),1.429,v],[X(.028),1.444+b.rand()*.187,u+.034]],0x6e7e80,'glass')
      if(i%3) b.face([[X(.025),2.459,u],[X(.025),2.459,v],[X(.022),2.425-b.rand()*.122,u+.028]],0x51606d,'glass')
    }
  }
  b.box(X(.056),1.368,z,.059,.053,wide,steel,'trim')
  b.box(X(.054),2.202,z,.042,.055,wide-.05,iron,'trim')
  b.box(X(.043),2.529,z,.05,.068,wide,cream,'paint')
  b.box(X(.041),1.91,z+wide*.486,.04,1.169,.087,cream,'paint')
  if (!b.low && !damage) {
    b.box(X(.063),2.329,z,.026,.202,.024,steel,'trim')
    b.box(X(.068),2.219,z+.072,.029,.041,.081,steel,'trim')
  }
}

const leadTone=0x66584e

function tramDoors(b,s,z) {
  const x=s*1.272
  b.box(x,.541,z,.111,.126,1.35,iron,'rubber')
  b.box(x,1.561,z,.061,2.025,1.307,rubber,'rubber')
  for (const d of [-1,1]) {
    const u=z+d*.317
    b.box(x+.022*s,1.572,u,.052,1.94,.583,body,'paint')
    b.box(x+.052*s,1.826,u,.021,1.324,.488,rubber,'rubber')
    b.box(x+.067*s,1.829,u,.012,1.215,.391,glass,'glass')
    b.box(x+.074*s,1.511,u,.024,.043,.479,yellow,'paint')
    b.box(x+.078*s,.833,u,.012,.268,.431,leadTone,'trim')
    if (!b.low) for(let k=0;k<4;k++) b.box(x+.086*s,.761+.048*k,u,.011,.012,.369,iron,'trim')
    b.box(x+.073*s,1.268,z+d*.096,.032,.341,.026,steel,'trim')
  }
  if (z>0) {
    warningTape(b,s,1.371,1.282,z-.61,1.687,z+.598,.063)
    warningTape(b,s,1.376,1.745,z-.607,1.235,z+.596,.062)
  }
  b.box(x+.084*s,.538,z,.112,.042,1.381,yellow,'paint')
  b.box(x+.03*s,2.557,z,.096,.089,1.423,steel,'trim')
}

function tramEnd(b, dir) {
  const Z=t=>t*dir
  const face=dir>0 ? 0x3d4b4d : 0x3c474c
  b.box(0,1.076,Z(5.085),2.084,.99,.28,body,'paint',.151)
  b.box(0,1.99,Z(5.053),2.141,1.255,.281,cream,'paint',.126)
  b.box(0,1.953,Z(5.199),1.846,1.052,.052,rubber,'rubber',.051)
  b.box(0,1.982,Z(5.222),1.741,.936,.029,face,'glass',.034)
  b.box(0,2.706,Z(5.134),1.861,.354,.127,iron,'trim',.05)
  const x=.831*dir
  board(b,[[-x,2.597,Z(5.204)],[x,2.597,Z(5.204)],[x,2.828,Z(5.204)],[-x,2.828,Z(5.204)]],dir>0?0:1,2)
  b.box(0,1.985,Z(5.251),.057,.956,.022,steel,'trim')
  b.box(0,.541,Z(5.218),2.159,.181,.136,iron,'rubber',.053)
  b.box(0,.353,Z(5.249),.344,.211,.18,leadTone,'char')
  for (const side of [-1,1]) {
    b.box(side*.843,1.109,Z(5.226),.32,.272,.071,iron,'trim',.035)
    b.cyl(side*.838,1.109,Z(5.259),.117,.067,'z',steel,'trim',16)
    b.cyl(side*.838,1.109,Z(5.291),.092,.026,'z',side===dir ? new Color(1.28,.872,.39) : 0x797572,side===dir ? 'hot':'glass',16)
    b.box(side*.769,.773,Z(5.239),.182,.063,.034,0xad5a29,'glass')
    b.rail([side*.655,1.516,Z(5.254)],[side*.237,1.87,Z(5.267)],.025,.026,iron)
    b.rail([side*.382,1.547,Z(5.267)],[side*.106,2.124,Z(5.28)],.025,.019,iron)
    b.rail([side*1.002,2.346,Z(5.049)],[side*1.21,2.393,Z(5.221)],.045,.039,steel)
    b.box(side*1.211,2.261,Z(5.22),.144,.273,.087,leadTone,'trim',.032)
  }
}

export function buildBogieFrame(b,v) {
  b.locate(v,2.66,3.35,10.6)
  for (const s of [-1,1]) for(const z of [-3.33,3.33]) bogie(b,s,z)
  for (const s of [-1,1]) {
    for (const z of [-3.97,-2.64,2.64,3.97]) {
      b.box(s*1.088,.183,z,.065,.044,.213,new Color(2.1,.65,.084),'traction')
      b.cyl(s*1.188,.418,z,.039,.029,'x',new Color(3,.796,.05),'traction',8)
    }
  }
}

export function buildTram(b,v,includeWheels=true) {
  b.locate(v,2.66,3.35,10.6)
  // Chamfered waist, a suspended steel floor and an arched rain roof.
  b.box(0,.492,0,1.977,.217,9.876,iron,'rubber',.065)
  b.box(0,.983,0,2.536,.869,10.118,body,'paint',.135)
  b.box(0,1.958,0,1.844,1.433,9.94,0x2e3436,'rubber')
  b.box(0,2.687,0,2.521,.378,10.109,cream,'paint',.073)
  const sections=[]
  for(const z of [-5.16,-5.08,-4.84,-3.11,-1.7,0,1.7,3.11,4.84,5.08,5.16]) {
    const end=Math.max(0,Math.abs(z)-4.84)
    const row=[]
    for (const q of [-1,-.971,-.897,-.734,-.52,0,.52,.734,.897,.971,1]) {
      row.push([q*(1.301-end*.84),2.854+.183*Math.sqrt(1-q*q)-end*.154,z])
    }
    sections.push(row)
  }
  b.strip(sections,0x717269,'paint')
  for (const s of [-1,1]) {
    const x=s*1.269
    if(includeWheels) for(const z of [-3.33,3.33]) bogie(b,s,z)
    for(const z of [-3.398,3.398]) tramDoors(b,s,z)
    for(const z of [-4.505,4.505]) tramWindow(b,s,z,.939,false,true)
    for(let i=0;i<5;++i) {
      const z=(i-2)*1.081
      tramWindow(b,s,z,1.081,i===(s>0 ? 1 : 3),i===0 || i===4)
      b.box(s*1.256,1.989,z-.527,.105,1.292,.083,cream,'paint')
    }
    for (const z of [-4.949,-4.058,-2.724,2.724,4.058,4.949]) {
      b.box(1.228*s,1.942,z,.156,1.418,.076,cream,'paint')
    }
    for (const h of [.668,1.23,1.318,2.815]) {
      b.box(x+s*.019,h,0,.056,.045,9.958,h===1.23 ? yellow : steel,'trim')
    }
    // Wiring on brackets follows the waist and roof; one tube has pulled free.
    b.line([[s*1.314,2.813,-4.84],[s*1.334,2.83,-1.921],[s*1.329,2.808,.464],[s*1.318,2.836,4.834]],.036,.027,iron)
    for (const z of [-3.398,3.398]) {
      b.box(s*1.319,2.675,z,.156,.141,1.41,0x383d3b,'trim',.026)
      b.box(s*1.399,2.657,z,.054,.052,1.23,new Color(1.409,1.214,.722),'fluorescent',.015,[z>0?.067:0,0,0])
      for(const k of [-.611,.611]) b.box(s*1.407,2.65,z+k,.071,.119,.046,iron,'trim')
      b.box(s*1.347,2.573,z-.81,.068,.129,.119,0x942e20,'glass',.014)
    }
    b.line([[s*1.31,2.804,1.206],[s*1.366,2.653,1.481],[s*1.401,2.607,1.711],[s*1.36,2.764,1.928]],.018,.019,rubber)
    b.box(x+s*.049,2.696,0,.041,.28,2.241,iron,'trim')
    const f=-s*1.071
    board(b,[[x+s*.078,2.583,-f],[x+s*.078,2.583,f],[x+s*.078,2.8,f],[x+s*.078,2.8,-f]],s<0?0:1,2.24)
    for(const z of [-1.883,1.883]) {
      b.box(x+s*.041,.924,z,.04,.309,1.315,iron,'trim')
      for (let i=0; i<6; i++) b.box(x+s*.062,.816+i*.046,z,.04,.022,1.24,0x6b6d68,'trim')
    }
    b.box(x+s*.034,.91,0,.033,.202,.881,cream,'paint')
    const d=s*.379
    board(b,[[x+s*.067,.841,d],[x+s*.067,.841,-d],[x+s*.067,.976,-d],[x+s*.067,.976,d]],2,.971)
    b.box(s*.92,3.01,0,.074,.114,8.863,steel,'trim')
    b.box(s*.504,3.102,1.984,.684,.166,1.706,leadTone,'char',.061)
    if (!b.low) {
      for (let i=0;i<11;i++) b.box(s*.504,3.194,1.308+i*.138,.546,.014,.061,iron,'rubber')
      for (let z=-2.56;z<2.56;z+=.19) b.cyl(1.322*s,1.313,z,.011,.028,'x',nickelTone,'trim',5)
    }
    // Collapsed current collector. The articulated frame lies across the roof.
    b.line([[s*.446,3.099,-3.89],[s*.458,3.27,-2.007],[s*.515,3.193,-.612]],.057,.043,iron)
    for(const z of [-3.89,-.613]) b.cyl(s*.439,3.105,z,.093,.151,'y',oxide,'trim',9)
    tramEnd(b,s)
  }
  b.box(0,3.345,-2.012,1.881,.047,.051,iron,'trim',0,[0,.08,.036])
  for(const z of [-1.011,-.434,.021]) b.box(0,.25,z,.978,.203,.171,rubber,'rubber')
}

const nickelTone=0xbab4aa
