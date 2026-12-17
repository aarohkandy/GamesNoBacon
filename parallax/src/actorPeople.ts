import * as T from 'three'
import { Outfit, ice, lavender, pearl, rig, alloy, canvas, knit, leather, lens, shell, skin, tape } from './actorMesh'
import { shadowMap } from './port'

export type Role = 'pilot' | 'archivist' | 'worker' | 'commuter'
const ink = 0x17212a, rubber = 0x252b30, belt = 0x394149, stone = 0xe1ddca
const brass = 0xc8a16d, steel = 0x8a9ca0, glass = 0x183e49, side = [-1, 1] as const
const wardrobes: Record<Role, [number, number, number][]> = {
  pilot: [[0xd75729, 0xf3ad49, 0x354354]],
  archivist: [[0x513f64, 0xa68ca5, 0x322d41]],
  worker: [[0xb88a43, 0xecce78, 0x314454], [0x356467, 0xe3ad52, 0x303e46], [0x984633, 0xe2cdb6, 0x42444a]],
  commuter: [
    [0x49647b, 0xa4bfbe, 0x333949], [0x837e4c, 0xc1744f, 0x464245],
    [0x904453, 0xd4a46f, 0x403743], [0xbe895c, 0x558181, 0x384957],
    [0x64586e, 0xbe997e, 0x3d4353], [0x28615f, 0xbecdc7, 0x213440],
  ],
}

const profiles = [
  [0xc68c70, 0x302122, 0x934d41], [0x8d5e48, 0x251e1c, 0x653930],
  [0xd6a77e, 0x372526, 0x96584f], [0xbb7b5a, 0x54372a, 0x844d3c],
  [0xe0b99a, 0x8b7970, 0xa96555], [0x694234, 0x201e20, 0x542d29],
]

const eye = new T.CircleGeometry(1, 8)
const shade = new T.MeshBasicMaterial({
  color: 0x020911, map: shadowMap(), depthWrite: false, transparent: true, vertexColors: true,
  polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
})

// One dynamic draw for the two soles and the diffuse shadow between them.
// Feet and contact patches use the same stride and lift even on Low.
function contacts(root: T.SkinnedMesh) {
  const geometry = new T.BufferGeometry()
  const positions = new T.Float32BufferAttribute(new Float32Array(36), 3).setUsage(T.DynamicDrawUsage)
  const alpha = new T.Uint8BufferAttribute(new Uint8Array(48).fill(255), 4, true).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position', positions)
  geometry.setAttribute('color', alpha)
  geometry.setAttribute('uv', new T.Float32BufferAttribute(Array(3).fill([0,0, 0,1, 1,1, 1,0]).flat(), 2))
  geometry.setIndex([0,1,2,0,2,3, 4,5,6,4,6,7, 8,9,10,8,10,11])
  geometry.boundingSphere = new T.Sphere(new T.Vector3(), 1)
  const mesh = new T.Mesh(geometry, shade)
  mesh.name = 'Meridian / boot contacts'
  mesh.renderOrder = 2
  root.add(mesh)
  const patch = (n: number, x: number, z: number, w: number, d: number, opacity: number) => {
    const v = 4 * n
    positions.setXYZ(v, x - w, .016, z - d)
    positions.setXYZ(v + 1, x - w, .016, z + d)
    positions.setXYZ(v + 2, x + w, .016, z + d)
    positions.setXYZ(v + 3, x + w, .016, z - d)
    for (let j = v; j < v + 4; j++) alpha.setW(j, opacity)
  }
  patch(0, 0, -.035, .48, .46, .5)
  return (i: number, x: number, z: number, lift: number) => {
    patch(i + 1, x, z + .054, .159 + lift * .4, .264, 1 - Math.min(.96, lift * 8.5))
    if (i === 1) positions.needsUpdate = alpha.needsUpdate = true
  }
}

// Pilot profile in millimetres. Close spacing around the lip line lets the
// lower lip follow the jaw while both corners stay attached to the cheeks.
// Height, half width, forward plane, jaw influence, local relief.
const profile: [number, number, number, number, number[]?][] = [
  [1497,21,93,1],[1503,36,99,1],[1516,54,103,.98],[1529,64,100,.96],
  [1536,68,101,.94,[4,5,3,1.6,-1]],[1540,70,101,.92,[7,7,5,2,-1]],
  [1541.5,71,101,.87,[4,4,2.5,1,-1]],[1543,71.5,101,.09,[4,4,2.5,1,-1]],
  [1546.5,73,101,.03,[7,8,6,3,-1]],[1556,75,102,0,[2,4,1,-.5]],
  [1563,77,102,0,[7,4,2,1]],[1567,78,102,0,[15,8,5,4]],
  [1574,80,102,0,[25,22,12,8,1]],[1582,81,103,0,[24,16,7,2]],
  [1595,82,105,0,[14,10,4,0,-1,-1]],[1606,82,106,0,[10,8,3,-1,-3,-2]],
  [1617,82,106,0,[6,4,1,-1,-3,-2]],[1631,82,110,0,[4,3,2,2,2]],[1645,82,111,0],[1686,80,105,0],
]
function pilotFace(suit: Outfit, head: number, face: number, lip: number) {
  const jaw = suit.pivot([0,1.58,.005],head)
  suit.joint = head
  const skinTone = new T.Color(face), rose = new T.Color(0xc25944), shadow = new T.Color(0x3f1919)
  const upper = new T.Color(lip), lower = new T.Color(0xd97c69)
  const span = [0,.08,.16,.242,.34,.47,.64,.84,1]
  suit.portrait(profile.map(([y,width,front,hinge,relief = []]) =>
    Array.from({ length: 20 }, (_, i) => {
      const j = Math.min(i,20-i), rear = j > 8
      const u = rear ? Math.cos((j-8)*Math.PI/4) : span[j]
      const x = (i > 10 ? -1 : 1) * width * u
      const side = 10 + 62 * Math.exp(-(y-1497)/25)
      const cheek = Math.exp(-(((y-1584)/20)**2 + ((u-.61)/.25)**2))
      const orbit = Math.exp(-(((y-1617)/13)**2 + ((u-.415)/.24)**2))
      const nose = Math.exp(-(((y-1576)/13)**2 + (u/.15)**2))
      const z = rear ? side - 95 * Math.min(1,width/82) * Math.sin((j-8)*Math.PI/4)
        : side + (front-side) * Math.sqrt(1-u*u) + 5*cheek + (relief[j] ?? 0)
      let height = y + (rear ? 1 : u**3) * 12 * Math.max(0,1-((y-1540)/43)**2)
      const tint = skinTone.clone().lerp(rose,rear ? 0 : .5*cheek+.24*nose)
      tint.lerp(shadow,.48*orbit)
      if (j <= 4 && y >= 1536 && y <= 1547) {
        height += (1542-y)*[0,-.15,.08,.28,.71][j] + [0,1.1,.8,.46,.74][j] + x*.024
        const pigment = y === 1541.5 || y === 1543 ? shadow : y < 1542 ? lower : upper
        tint.lerp(pigment,[1,1,.97,.88,.39][j])
      }
      if (y === 1567 && j <= 3) tint.lerp(shadow,[.1,.52,.93,.27][j])
      // Warm quay bounce on the lit cheek with softer sockets under the cap.
      const fill = 1.41 + .25*x/width + .29*cheek + .33*nose - .33*orbit
      const shade = (.46 + .54*T.MathUtils.smoothstep(y,1497,1521))*(1-.47*T.MathUtils.smoothstep(y,1644,1684))
      if (!rear && y === 1529) tint.multiplyScalar(.68+.32*u)
      if (!rear && y === 1563) tint.multiplyScalar(.62+.38*T.MathUtils.smoothstep(u,0,.31))
      const weight = hinge * (rear ? .05 : 1-T.MathUtils.smoothstep(u,.16,.92))
      return { point: new T.Vector3(x,height,z).multiplyScalar(.001), tint: tint.multiplyScalar(fill*shade), weight }
    })), jaw)
  return jaw
}

// Sweep the fringe over the temples with a break above her right brow.
function fringe(suit: Outfit, hair: number) {
  const shape = new T.BufferGeometry(), points: number[] = [], indices: number[] = []
  for (const [x,y] of [[-85,1583],[-77,1607],[-70,1642],[-60,1651],[-51,1657],[-55,1641],
    [-40,1654],[-17,1662],[9,1678],[17,1679],[32,1666],[47,1660],[62,1656],[73,1638],[80,1609],[85,1594]]) {
    const i = points.length / 3
    for (const p of [0,.43,1]) {
      const u = x+(1-Math.abs(x)/85)*p*11
      const z = 9+(104+6*Math.sin(p*Math.PI)-6*p)*Math.sqrt(1-(u/86)**2)
      points.push(u*.001,(y+(1699-y)*p)*.001,z*.001)
    }
    if (i) for (const a of [i-3,i-2]) indices.push(a,a+3,a+1,a+1,a+3,a+4)
  }
  shape.setAttribute('position',new T.Float32BufferAttribute(points,3))
  shape.setIndex(indices)
  shape.computeVertexNormals()
  suit.append(shape,hair)
}

function crewModel(role: Role, swatch: number) {
  const [cloth, trim, dark] = wardrobes[role][swatch]
  const pilot = role === 'pilot', archive = role === 'archivist', labor = role === 'worker'
  const [face, hair, lip] = profiles[pilot ? 0 : archive ? 4 : labor ? (swatch + 2) % 6 : swatch]
  const suit = new Outfit(new Map([
    [cloth, pilot || labor ? shell : canvas], [trim, pilot || labor ? tape : knit], [dark, canvas],
    [hair, knit], [face, skin], [lip, skin], [belt, leather], [rubber, leather],
    [ink, leather], [brass, alloy], [steel, alloy], [glass, lens], [stone, tape],
  ]))
  const light = archive ? lavender : ice
  const overcoat = !labor && !pilot
  const leg = (s: number) => {
    const x = s * .098
    const thigh = suit.pivot([x, .913, 0])
    suit.loft(x, 0, [
      [.456,.07,.074],[.502,.079,.085,.002],[.536,.081,.079,-.004],
      [.59,.079,.081],[.72,.095,.104],[.827,overcoat ? .085 : .103,.112,-.01],[.915,.081,.104,-.017],
    ], dark, 8, true)
    if (labor || pilot) {
      suit.box([x * 1.91,.706,-.005],[.028,.149,.127],belt)
      suit.box([x * 1.965,.754,-.005],[.03,.048,.136],dark)
      if (!pilot) suit.box([x * 2.12,.744,.015],[.006,.014,.037],steel)
    }
    const knee = suit.pivot([x, .488, 0], thigh)
    suit.loft(x, 0, [
      [.108,.055,.064],[.19,.057,.062,-.006],[.291,.074,.08,-.017],
      [.39,.079,.086,-.01],[.427,.079,.081],[.456,.075,.082,.004],[.513,.073,.082],
    ], dark, 8, true)
    suit.loft(x, 0, [[.089,.059,.063],[.156,.064,.071],[.203,.065,.073]], rubber, 8, true)
    if (labor) suit.loft(x, 0, [[.198,.066,.074],[.214,.066,.074]], stone, 8, true)
    const foot = suit.pivot([x, .07, 0], knee)
    suit.loft(x, .042, [
      [.014,.068,.142],[.044,.071,.145],[.071,.067,.117,-.012],[.123,.058,.07,-.045],
    ], rubber, 8, pilot)
    suit.loft(x, .042, [[.002,.068,.14],[.021,.072,.145]], ink, 8)
    suit.box([x,.081,.088],[.084,.022,.057],belt,[.45,0,0])
    return { thigh, knee, foot, x }
  }
  const legs = side.map(leg)
  const chest = suit.pivot([0, .919, 0])
  suit.loft(0, 0, [[.805,.152,.105],[.874,.182,.133],[1.022,.158,.106]], dark, pilot ? 8 : 12, pilot)
  const hem = archive ? .739 : labor || pilot ? .906 : .813
  suit.loft(0, 0, [
    [hem,overcoat ? .224 : .192,overcoat ? .184 : .148,-.011],[.944,overcoat ? .195 : .183,.146],[.974,.18,.126],
    [1.043,.166,.118],[1.099,.167,.125],[1.128,.174,.13,-.004],
    [1.242,.184,.137,.004],[1.333,.203,.126],[1.39,pilot ? .204 : .192,.101],[1.438,.099,.088],
  ], cloth, 14, pilot)
  suit.loft(0, -.011, [[hem-.003,overcoat ? .227 : .196,overcoat ? .187 : .153],[hem+.015,overcoat ? .226 : .195,overcoat ? .186 : .151]],dark,14,true)
  suit.box([0,1.199,.138],[.012,.39,.014],ink)
  suit.box([.002,1.182,.146],[.003,.346,.004],steel)
  suit.box([0,1.343,.149],[.018,.038,.009],brass)
  if (labor || pilot) {
    suit.loft(0, -.004, [[.923,.202,.155],[.974,.197,.152]],ink,14,true)
    suit.box([0,.952,.154],[.077,.041,.019],steel)
    suit.box([0,.953,.165],[.044,.018,.006],rubber)
    for (const s of side) {
      suit.box([s*.149,.946,.074],[.072,.11,.069],dark,[0,s*.61,0])
      suit.box([s*.067,1.094,.123],[.077,.013,.016],belt,[0,s*.33,-s*.38])
      suit.box([s*.142,1.081,.09],[.056,.006,.023],trim,[0,s*.69,-s*.51])
      suit.box([s*.15,.974,.078],[.076,.044,.072],belt,[0,s*.61,0])
      suit.box([s*.119,1.199,.108],[.041,.398,.035],dark,[.042,s*.36,-s*.111])
      suit.box([s*.124,1.234,.124],[.046,.067,.018],steel,[.042,s*.36,-s*.111])
      suit.box([s*.126,1.244,.135],[.035,.013,.005],stone,[0,s*.36,-s*.111])
      // Two lobes of an inflatable collar, crossing the shoulders into the harness.
      suit.loft(.104*s,.107, [
        [1.259,.037,.035],[1.292,.043,.047],[1.365,.047,.052,-.015],
        [1.417,.039,.059,-.076],[1.436,.027,.048,-.115],
      ],pilot ? trim : dark,8)
      suit.box([s*.106,1.316,.158],[.058,.025,.008],stone,[.087,0,-s*.073])
    }
    suit.box([-.069,1.183,.133],[.084,.051,.014],ink,[0,-.17,0])
    for (let i = 0; i < 3; i++) suit.box([-.073+i*.004,1.196-i*.012,.142],[.055-i*.011,.005,.004],i ? stone : light,[0,-.17,0])
    suit.loft(0,-.155, [[.993,.119,.072],[1.05,.151,.089],[1.306,.143,.096],[1.377,.106,.068]],dark,9)
    suit.box([0,1.225,-.246],[.206,.12,.033],belt)
    suit.box([0,1.226,-.266],[.163,.024,.008],trim)
    suit.box([.139,1.251,-.139],[.051,.146,.101],rubber)
    suit.tube([.143,1.299,-.144],[.157,1.5,-.147],.006,.004,ink,5)
  } else {
    suit.box([-.008,1.146,.146],[.036,.559,.019],belt,[0,0,-.649])
    suit.box([-.181,.885,.087],[.155,.182,.098],dark,[0,-.483,.088])
    suit.box([-.206,.928,.146],[.159,.077,.019],trim,[0,-.483,.088])
    suit.box([-.214,.904,.161],[.017,.035,.007],brass)
    for (const s of side) {
      suit.box([s*.081,1.342,.12],[.056,.185,.019],trim,[.245,s*.298,-s*.53])
      suit.box([s*.093,1.07,.117],[.104,.016,.015],dark,[.032,s*.37,-s*.51])
    }
    if (archive) {
      for (const s of side) {
        suit.box([s*.07,1.216,-.145],[.125,.289,.092],dark,[.024,0,s*.039])
        suit.box([s*.07,1.228,-.195],[.091,.204,.009],trim)
        suit.box([s*.07,1.226,-.201],[.084,.188,.004],cloth)
      }
    }
  }
  const head = suit.pivot([0,1.489,0],chest)
  suit.joint = chest
  if (pilot) {
    suit.loft(0,-.007,[[1.42,.076,.069],[1.463,.059,.06],[1.487,.051,.056],
      [1.512,.052,.057,.003],[1.551,.061,.061,.006]],face,10,true,
      { joint:head, weight:y=>T.MathUtils.smoothstep(y,1.465,1.548) })
    // The storm collar dips beneath the chin and stands up around the nape.
    suit.loft(0,0,[[1.391,.115,.105],[1.437,.108,.104,0,0,-.006],
      [1.482,.087,.088,0,0,-.015]],dark,11,true)
    suit.loft(0,0,[[1.45,.104,.103,0,0,-.009],[1.47,.095,.096,0,0,-.013]],trim,11,true)
  } else {
    suit.loft(0,0, [[1.38,.076,.078],[1.474,.062,.071],[1.557,.059,.071,.009]],face,9,true)
    suit.loft(0,0, [[1.391,.115,.105],[1.436,.108,.104],[1.473,.087,.088]],labor ? dark : trim,11,true)
  }

  const arms = side.map(s => {
    const x = s * .218
    const shoulder = suit.pivot([s*.234,1.35,0],chest)
    const elbow = suit.pivot([x,1.057,-.024],shoulder)
    suit.joint = shoulder
    if (pilot) suit.loft(x,0,[
      [.81,.047,.055,-.024],[.897,.055,.066,-.024],[.98,.066,.075,-.024],
      [1.031,.069,.078,-.025],[1.06,.064,.068,-.019],[1.094,.071,.077,-.017],
      [1.152,.067,.077,-.01],[1.229,.072,.083,-.005],[1.307,.081,.087,0,0,0,-.006*s],
      [1.344,.079,.083,0,-.008*s,0,-.017*s],[1.368,.075,.076,0,-.016*s,0,-.018*s],
      [1.387,.062,.065,0,-.028*s,0,-.019*s],
      [1.404,.037,.049,0,-.052*s,0,-.016*s],
    ],cloth,8,false,{joint:elbow,weight:y=>1-T.MathUtils.smoothstep(y,.99,1.131)})
    else suit.loft(x, 0, [
      [1.037,.06,.069,-.025],[1.075,.065,.064,-.023],[1.121,.068,.081,-.014],
      [1.223,.071,.083,-.005],[1.311,.081,.087],[1.357,.077,.081],[1.392,.054,.063],[1.404,.029,.038],
    ],cloth,8)
    if (pilot || labor) {
      suit.loft(x,-.006, [[1.205,.073,.083],[1.232,.075,.086]],stone,8,true)
      suit.box([x+s*.077,1.288,0],[.01,.066,.07],dark)
      suit.box([x+s*.083,1.293,0],[.005,.009,.049],trim)
    }
    suit.joint = elbow
    if (!pilot) suit.loft(x,-.024, [
      [.813,.048,.057],[.875,.054,.063],[.955,.065,.074],
      [1.011,.066,.076,-.005],[1.066,.065,.071],[1.096,.049,.059],
    ],labor ? dark : cloth,8,true)
    suit.loft(x,-.024, [[.791,.045,.05],[.834,.056,.061],[.855,.057,.061]],belt,8,true)
    suit.loft(x,-.02, [[.705,.037,.048],[.745,.044,.06],[.801,.038,.044]],rubber,7,true)
    if (pilot && s < 0) suit.loft(x-s*.012,-.02,[[.672,.018,.028],[.698,.023,.046],[.738,.033,.047]],ink,6)
    else for(let i=0;i<4;i++) {
      const z=.016-i*.023
      suit.tube([x,.731,z],[x-s*(.023-.006*i),.668+.011*Math.abs(i-1),z+.006],.014,.012,ink,4)
    }
    suit.tube([x-s*.012,.77,.017],[x-s*.034,.719,.041],.018,.014,rubber,6)
    return { shoulder, elbow }
  })
  // Open-faced staff. The cheek and brow contours narrow into the chin.
  suit.joint = head
  const jaw = pilot ? pilotFace(suit,head,face,lip) : -1
  if (!pilot) {
    suit.loft(0,.013, [
    [1.499,.029,.038,.043],[1.509,.047,.055,.029],[1.53,.067,.075,.012],
    [1.581,.079,.089,.001],[1.609,.083,.095],[1.629,.081,.094],
    [1.646,.081,.097],[1.683,.081,.096,-.004],[1.715,.065,.078,-.01],[1.736,.037,.052,-.015],
    ],face,16)
    suit.loft(0,.105, [[1.566,.007,.007],[1.572,.017,.014,.002],[1.581,.013,.016,.005],[1.628,.006,.006]],face,7)
  }
  const brows = pilot ? suit.pivot([0,1.637,.103],head) : head
  for(const s of side) {
    if (!pilot && !labor) suit.oval([s*.082,1.589,.002],[.012,.026,.016],face)
    if (pilot) {
      const brow = new T.BufferGeometry(), points: number[] = [], indices: number[] = []
      for (const [x,y,z,h] of [[.012,1.64,.114,.0011],[.021,1.64,.111,.003],
        [.038,1.641,.103,.0026],[.049,1.639,.094,.002],[.059,1.634,.083,.0004]]) {
        const i = points.length / 3
        const lift = (s > 0 ? .002 : -.001) * Math.sin(x*53)
        points.push(x*s,y-h+lift,z,x*s,y+h+lift,z)
        if (i) indices.push(i-2,i,i-1,i,i+1,i-1)
      }
      brow.setAttribute('position',new T.Float32BufferAttribute(points,3))
      brow.setIndex(s > 0 ? indices : indices.reverse())
      brow.computeVertexNormals()
      suit.append(brow,hair)
    } else {
      suit.tube([s*.014,1.636,.108],[s*.044,1.641,.099],.0039,.0043,hair,5)
      suit.tube([s*.044,1.641,.099],[s*.059,1.637,.087],.0043,.0018,hair,5)
    }
  }
  suit.joint = head
  // Swept hairline, clipped sides and the nape at the back of the collar.
  if (!pilot) suit.loft(0,-.009, [[1.659,.085,.109],[1.693,.09,.112],[1.734,.079,.09,-.005],
    [1.754,.046,.052,-.008],[1.759,.015,.02,-.009]],hair,14)
  suit.loft(0,-.062, [[1.528,.05,.039],[1.579,.079,.047],[1.679,.089,.055]],hair,pilot ? 8 : 10)
  if (!pilot && !labor) for(const s of side) suit.loft(s*.075,.003, [[1.595,.009,.022],[1.64,.014,.051],[1.69,.013,.056]],hair,7)
  if (pilot || archive || swatch % 3 === 2) {
    if (pilot) fringe(suit,hair)
    else {
      suit.oval([-.029,1.682,.075],[.059,.025,.036],hair,[.13,.43,.24])
      suit.oval([.052,1.678,.065],[.041,.021,.029],hair,[0,.5,-.39])
    }
    suit.oval([-.019,1.617,-.116],[.067,.077,.07],hair)
    if (pilot) suit.loft(-.02,-.138, [[1.434,.032,.024,-.058],[1.522,.04,.049,-.035],[1.616,.045,.046]],hair,8)
  }
  if (pilot || labor) {
    for (const s of side) {
      suit.tube([s*.085,1.603,0],[s*.105,1.603,0],.048,.049,rubber,8)
      suit.tube([s*.104,1.603,0],[s*.118,1.603,0],.044,.035,pilot ? trim : dark,8)
      suit.box([s*.119,1.604,.005],[.006,.012,.044],steel)
      suit.tube([s*.099,1.634,0],[s*.089,1.715,0],.009,.008,ink,6)
    }
    if (pilot) {
      suit.loft(0,0, [[1.675,.096,.121,0,0,.004,-.006],[1.703,.102,.122,0,-.004,0,-.004],
        [1.743,.087,.101,-.009,-.01],[1.762,.039,.053,-.024,-.019]],dark,12)
      suit.box([-.006,1.705,.12],[.034,.015,.007],brass,[0,0,-.07])
      suit.tube([.113,1.595,.011],[.097,1.552,.117],.005,.004,rubber,6)
      suit.tube([.097,1.552,.117],[.048,1.551,.131],.004,.004,rubber,6)
      suit.oval([.05,1.551,.132],[.021,.009,.01],ink)
    } else {
      suit.loft(0,0, [[1.682,.105,.124],[1.706,.106,.125],[1.764,.085,.095],[1.781,.054,.065]],trim,12)
      suit.loft(0,.022, [[1.675,.117,.144],[1.689,.119,.144]],trim,12)
      suit.box([0,1.718,.125],[.062,.036,.025],ink)
      suit.box([0,1.718,.14],[.041,.014,.007],pearl)
    }
  } else if (archive) {
    for (const s of side) {
      suit.ring([s*.037,1.613,.11],.027,.0023,brass,[0,s*.24,0],[1,.82,1],10)
      suit.tube([s*.067,1.614,.101],[s*.084,1.618,.011],.0027,.0027,brass,5)
    }
    suit.box([0,1.617,.119],[.023,.004,.004],brass)
    suit.append(eye, lavender, [.087,1.566,.019], [.005,.009,1])
  } else if (swatch % 3 === 0) {
    suit.loft(0,0, [[1.662,.091,.112],[1.709,.096,.118],[1.765,.068,.079],[1.782,.021,.024]],cloth,10)
    suit.loft(0,0, [[1.661,.097,.116],[1.695,.1,.12]],dark,10)
  } else if (swatch % 3 === 1) {
    suit.loft(0,0, [[1.675,.094,.113],[1.713,.094,.116],[1.756,.052,.071]],dark,11)
    suit.oval([0,1.675,.096],[.093,.007,.067],dark,[.08,0,0])
  }

  const eyes = suit.pivot([0,1.615,.102],head), gaze = pilot ? suit.pivot([0,1.615,.102],eyes) : eyes
  for (const s of side) {
    const x = s * .034, yaw = s * .395
    suit.joint = eyes
    suit.append(eye,hair,[x,pilot ? 1.616 : 1.617,.102],pilot ? [.0186,.0075,1] : [.0175,.0066,1],[0,yaw,s*(pilot ? .067 : -.03)])
    suit.append(eye,pilot ? 0xf2dfc8 : 0xe2d3bd,[x,1.615,.1027],pilot ? [.0164,.0057,1] : [.015,.005,1],[0,yaw,s*(pilot ? .064 : -.03)])
    suit.joint = gaze
    if (pilot) suit.append(eye,0x4c3228,[x,1.615,.104],[.007,.0061,1],[0,yaw,0])
    suit.append(eye,ink,[x,1.616,pilot ? .105 : .1036],pilot ? [.0048,.0048,1] : [.0062,.0056,1],[0,yaw,0])
    suit.append(eye,pilot ? pearl : stone,[x-.001,1.618,pilot ? .106 : .1047],[.0014,.0014,1],[0,yaw,0])
  }
  const mouth = pilot ? jaw : suit.pivot([0,1.542,.102],head)
  if (!pilot) {
    for (const s of side) suit.append(eye,lip,[s*.016,1.544,.102],[.008,.0019,1],[0,s*.28,s*.22])
    suit.append(eye,lip,[0,1.54,.103],[.02,.0037,1])
    suit.append(eye,0x542d2c,[0,1.544,.104],[.018,.0015,1])
  }
  return { model: suit.finish(), arms, legs, chest, head, eyes, gaze, mouth, brows }
}

const crew = new Map<string, ReturnType<typeof crewModel>>()
const tau = 2 * Math.PI

// Silent dialogue has a finite reading time. Leave room to breathe at the
// punctuation and hold the expression once the player is choosing a reply.
function reading(text: string) {
  let time = .22, memory = -10
  const words = text.split(/\s+/).map(word => {
    const start = time
    if (/mother/i.test(word)) memory = start
    const beats = Math.min(3,word.match(/[aeiouy]+/gi)?.length || 1)
    const duration = .13 + .07 * beats + .015 * word.length
    time += duration + (/[.!?]$/.test(word) ? .39 : /[,;]$/.test(word) ? .19 : .028)
    return { start, duration, beats }
  })
  return { text, at(t: number) {
    const word = words.find(w => t >= w.start && t < w.start + w.duration)
    const jaw = word ? Math.sin(Math.PI * word.beats * (t-word.start) / word.duration) ** 2 : 0
    const thought = Math.exp(-(((t-memory-.24)/.57)**2))
    const ask = text.endsWith('?') ? T.MathUtils.smoothstep(t,time-1.95,time-.64) : 0
    return { jaw, thought, ask }
  } }
}

export function makePerson(role: Role, seed: number) {
  const swatch = Math.abs(Math.floor(seed)) % wardrobes[role].length
  const key = role + swatch
  let character = crew.get(key)
  if (!character) {
    character = crewModel(role, swatch)
    crew.set(key, character)
  }
  const { model, arms, legs, chest, head, eyes, gaze, mouth, brows } = character
  const { mesh: root, bones } = rig(model)
  if (role === 'pilot') {
    bones[mouth].name = 'Jaw'
    bones[brows].name = 'Brows'
  }
  root.name = 'Meridian / ' + role
  const phase = seed * 2.39996, height = .994 + .031 * Math.cos(phase)
  root.scale.set(.966 + .05 * Math.sin(phase), height, 1)
  const contact = contacts(root)
  // Match the authored 1.3 m/s promenades. During the stance phase each
  // planted sole travels backwards at the exact speed of the moving root.
  const cadence = 1.074 + .027 * Math.sin(phase)
  const stanceOffset = .073 + .046 * Math.sin(phase)
  let line: ReturnType<typeof reading> | undefined
  const update = (worldTime: number, activity: number, text?: string, age = 0) => {
    if (text && line?.text !== text) line = reading(text)
    const speech = text && line ? line.at(age) : null
    const t = speech ? age : worldTime
    const walking = activity > .75
    const talking = !walking && activity > .2
    const cycle = t * cadence + Math.abs(phase) / tau
    const swing = Math.sin(cycle * tau)
    const breath = Math.sin(2.34 * t + phase)
    const nod = Math.sin(4.3 * t + phase)
    const lean = walking ? .019 * Math.sin(cycle * tau - .47) : .013 * Math.sin(t * .65 + phase)
    const bob = walking ? -.005 - .063 * Math.cos(cycle * tau - .094) ** 2 : Math.sqrt(.843 ** 2 - stanceOffset ** 2) - .843
    bones[0].position.y = bob
    bones[chest].position.set(lean, .919 + .004 * breath, 0)
    bones[chest].rotation.set(
      walking ? .079 : .013 * breath,
      walking ? .096 * swing : .047 * Math.sin(t * .92 + phase),
      walking ? -.032 * swing : .012 * Math.cos(t + phase),
    )
    bones[head].rotation.set(
      talking ? .046 * nod + .032 * breath : -.02 + .025 * breath,
      talking ? .055 * Math.sin(2.2 * t) : .16 * Math.sin(t * .97 + phase),
      (talking ? .043 : .023) * Math.sin(1.51 * t + phase),
    )
    const blink = (t + 20 + Math.abs(phase)) % 3.75
    bones[eyes].scale.y = Math.min(1, .06 + Math.abs(blink - .086) * 12)
    if (role === 'pilot') {
      bones[mouth].rotation.x = .086 * (speech?.jaw ?? 0)
      bones[brows].position.y = .148 + .003 * (speech?.thought ?? 0) + .002 * (speech?.ask ?? 0)
      const recall = speech?.thought ?? 0
      bones[gaze].position.set(-.0022*recall,-.0013*recall,0)
    } else bones[mouth].scale.y = speech ? 1 + speech.jaw : talking ? 1 + .9 * Math.sin(t * 11.4) ** 2 * Math.max(0, nod + .4) : 1
    if (speech) {
      const { thought, ask } = speech
      bones[chest].rotation.set(.04 + .01*breath, -.13 + .018*breath, .024)
      bones[head].rotation.set(-.048 + .065*thought - .02*ask + .011*nod,
        .126 - .047*thought + .009*breath, -.055 - .025*ask + .013*breath)
      bones[eyes].scale.y *= (role === 'pilot' ? .85 : .94) - .19*thought + .045*ask
    }
    for (let i = 0; i < 2; i++) {
      const s = side[i]
      const { shoulder, elbow } = arms[i]
      const { thigh, knee, foot, x } = legs[i]
      const f = (cycle + i * .5) % 1
      const stance = .53
      const inAir = Math.max(0, (f - stance) / (1 - stance))
      const glide = f <= stance ? .5 - f / stance : T.MathUtils.smoothstep(inAir, 0, 1) - .5
      const z = walking ? glide * 1.3 * stance / cadence : s * stanceOffset
      const lift = walking ? .105 * Math.sin(Math.PI * inAir) ** 1.6 : 0
      const drop = .843 + bob - lift
      const d = Math.min(.843, Math.hypot(drop, z))
      const upper = .425, lower = .418
      const pitch = Math.atan2(-z, drop) - Math.acos(T.MathUtils.clamp((upper*upper+d*d-lower*lower)/(2*upper*d),-1,1))
      const bend = Math.acos(T.MathUtils.clamp((d*d-upper*upper-lower*lower)/(2*upper*lower),-1,1))
      bones[thigh].rotation.x = pitch
      bones[knee].rotation.x = bend
      bones[foot].rotation.set(-pitch - bend + lift * 1.22, s * .095, 0)
      contact(i, x, z, lift)
      const greeting = talking && i === 1
      if (speech) {
        const reach = i === 1, touch = role === 'pilot' ? speech.thought ** .25 : 0
        bones[shoulder].rotation.set(reach ? -.17-.73*touch : .021,
          reach ? -.32-.83*touch : .11, s*(reach ? .075-.225*touch : .068) + .011*breath)
        bones[elbow].rotation.x = reach ? -1.02 - .055*breath*(1-touch) - .855*touch : -.37 + .04*breath
        continue
      }
      bones[shoulder].rotation.set(
        greeting ? -.39 + .104 * nod : z * 1.13 + .028 * breath,
        greeting ? -.41 : 0, s * (greeting ? .31 : .068 + .019 * breath),
      )
      bones[elbow].rotation.x = greeting ? -1.12 + .17 * breath : -.23 - .29 * z - .05 * breath
    }
  }
  update(0, 0)
  return { root, update }
}
