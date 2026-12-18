import { strands } from './operator-weave.js'
import { trim } from './operator-detail.js'
import { Color, Vector3 } from 'three'

const carbon = 0x11171d, graphite = 0x303942, lining = 0x1c242b
const sides = [-1, 1]

// All three runners sight through the same curved sports lens. The chin,
// nape and collar stay separate so that a glance can turn inside the jacket.
function goggles({ loft, seam, visor }, k, head) {
  loft(head, carbon, [
    [.004,.144,.073,0,-.095], [.021,.211,.139,0,-.07],
    [.069,.23,.157,0,-.055], [.098,.226,.153,0,-.049],
  ], 16, .78)
  visor(head, k.visor)
  for (const s of sides) {
    seam(head, k.marking, [s*.100,.06,-.122], [s*.111,.06,-.107], .0025)
  }
}

function headset({ loft, box, seam, digit }, k, head, open) {
  for (const s of sides) {
    loft(head, carbon, [
      [-.019,.032,.045,s*.101,.012], [.004,.058,.085,s*.104,.012],
      [.057,.053,.091,s*.104,.002], [.086,.037,.053,s*.103,-.006],
    ], 8)
    loft(head, graphite, [
      [-.004,.027,.049,s*.123,.011], [.022,.031,.073,s*.123,.007],
      [.062,.025,.064,s*.123,-.001], [.076,.016,.042,s*.119,-.006],
    ], 8, .64)
    box(head,k.marking,s*.138,.033,.004,.006,.048,.021,-.22,0,0,trim.headset)
    seam(head,lining,[s*.115,.065,-.016],[s*.092,.099,-.093],.008)
  }
  // Boom folds underneath the left cheek.
  if (open) {
    digit(head, carbon, [
      [-.126,.014,.006,.005],[-.114,-.013,-.044,.004],[-.095,-.029,-.09,.0035],
      [-.073,-.036,-.119,.0035],[-.059,-.038,-.131,.004],[-.056,-.038,-.133,.008],
      [-.043,-.039,-.137,.007],
    ])
    return
  }
  seam(head,carbon,[-.129,.008,.005],[-.107,-.036,-.086],.004)
  seam(head,lining,[-.107,-.036,-.086],[-.059,-.039,-.139],.005)
  seam(head,carbon,[-.064,-.04,-.136],[-.04,-.04,-.14],.009)
}

function helmet({ loft, box, seam }, k, head) {
  loft(head, lining, [
    [-.083,.121,.172,0,-.026,.46],[-.045,.176,.213,0,-.01,.62],
    [.041,.205,.237],[.117,.209,.229],
  ], 14)
  loft(head,k.panel, [
    [-.069,.073,.054,0,-.105,.37],[-.044,.127,.059,0,-.112],
    [-.017,.123,.062,0,-.116],[.019,.055,.042,0,-.121],
  ], 8, .67)
  for(let i=0;i<3;i++) box(head,carbon,0,-.048+i*.011,-.144,.066-.007*i,.005,.009)
  // The shell is cut high over the brow, then rakes down to the nape.
  // A lower rubber gasket and an adjustable webbing band follow that cut.
  loft(head,carbon,[
    [.035,.228,.25,0,.006,.34,-.055],[.061,.239,.271,0,.003,.8,-.043],
  ],16)
  loft(head,k.panel,[
    [.049,.236,.273,0,.004,.42,-.051],[.064,.244,.286,0,.003,.65,-.039],
    [.109,.246,.277,0,.007,1,-.027],[.159,.226,.256,0,.008,1,-.012],
    [.194,.169,.201,0,.012],[.209,.118,.146,0,.013],[.216,.053,.092,0,.012],
  ],16,.84)
  loft(head,carbon,[
    [.068,.247,.289,0,.003,1,-.039],[.094,.249,.288,0,.006,1,-.031],
  ],16)
  for (const s of sides) {
    box(head,carbon,s*.071,.077,.127,.081,.041,.012,-.09,s*.49,-s*.15,trim.sling)
    box(head,k.marking,s*.074,.078,.134,.061,.028,.003,-.09,s*.49,-s*.15,trim.stripe)
    box(head,k.signal,s*.075,.079,.136,.045,.004,.002,-.09,s*.49,-s*.15)
    // Vents and webbing wrap around the occipital band.
    box(head,k.shell,s*.051,.137,.122,.036,.066,.018,-.46,s*.41,-s*.32,trim.forearm)
    for (let j=0;j<3;j++) {
      box(head,carbon,s*(.057-.001*j),.129+.011*j,.137-.0052*j,.022,.005,.004,-.46,s*.41,-s*.32)
    }
    seam(head,graphite,[s*.11,.073,.011],[s*.104,.126,-.085],.013)
    seam(head,k.harness,[s*.114,.023,-.016],[s*.062,-.052,-.102],.01)
  }
  for (const side of sides) {
    box(head,graphite,side*.049,.17,-.089,.028,.011,.077,-.72,-side*.09,-side*.26)
    for(let j=0;j<3;j++) box(head,carbon,side*.049,.162+.012*j,-.109+.015*j,.018,.009,.007,-.72,-side*.09,-side*.29)
    box(head,graphite,side*.105,.154,.005,.028,.015,.098,.08,0,-side*.53)
    for(let j=0;j<4;j++) box(head,carbon,side*.108,.157,-.027+j*.021,.032,.013,.009,.08,0,-side*.53)
  }
  // A central tensioner closes the two straps under the battery pack.
  box(head,k.harness,0,.109,.142,.041,.102,.012,-.199,0,0,trim.sling)
  loft(head,k.shell,[
    [.021,.047,.029,0,.144,.57],[.033,.076,.043,0,.144],
    [.072,.078,.045,0,.143],[.088,.059,.037,0,.142],
  ],10,.45,3,trim.shell)
  seam(head,carbon,[0,.052,.163],[0,.052,.171],.016)
  seam(head,graphite,[0,.052,.17],[0,.052,.174],.012)
  box(head,k.edge,0,.052,.175,.015,.003,.002,0,0,.61)
  // A raked lip follows the lens. The central clasp and the spring clips
  // stand just proud of the carrier.
  loft(head,carbon,[
    [.096,.181,.081,0,-.123],[.105,.211,.095,0,-.117],
    [.12,.204,.094,0,-.109],[.133,.161,.074,0,-.105],
  ],14,.81)
  box(head,k.shell,0,.131,-.147,.067,.056,.017,.55,0,0,trim.clasp)
  for(const s of sides){
    box(head,graphite,s*.066,.119,-.139,.048,.015,.017,.35,-s*.47,s*.15,trim.stripe)
    box(head,k.edge,s*.08,.118,-.137,.007,.019,.007,.35,-s*.47,s*.15)
  }
}

// Millimetres from the head joint. Each horizontal section specifies height,
// half width, temple, nape, facial plane and cheek fullness. The last samples
// add local relief from the centre of the face out to the corner of the mouth.
/** @type {Array<[number, number, number, number, number, number, number[]?]>} */
const contours = [
  [-83,16,79,58,100,0], [-79,36,64,18,111,0], [-70,55,47,-12,115,1],
  [-58,69,34,-33,112,1.5], [-51,75,29,-42,114,2,[1,1.1,1,.5,0]],
  [-47,77,27,-47,115,2,[5,5.2,5,4,2.3,-.6]],
  [-43,79,25,-51,115,2.5,[4.9,5.1,4.5,3.9,2,-.9]],
  [-41.5,80,24,-53,115,2.6,[3.5,3.8,3.3,2.6,.9,-1.6]],
  [-39.5,81,23,-55,115,2.8,[5.8,6,5.3,4.4,2.1,-1]],
  [-35,83,21,-58,115,3.5,[1.8,3.6,3.2,1.7,.2,-.7]],
  [-28,86,19,-64,115,4,[.2,1.8,.9,-.6,-1,-.8]],
  [-22,88,17,-68,115,5,[3,1.7,.7,1,.6,-.4]],
  [-19,89,16,-70,115,5.3,[8,5,2.5,4.3,1.9,-.4]],
  [-16,90,15,-72,115,6,[16,12,8,8.7,4,-.3]],
  [-10,92,13,-76,115,7,[23,21,14,10,4.5,0]],
  [-3,94,10,-81,114,8,[22,20,13,7,3,0]],
  [10,96,6,-88,111,7,[16,14,9,4,1]],
  [47,97,-3,-104,105,2,[7,6,4,2]], [120,93,-4,-102,102,1],
]
const spans = [0,.07,.137,.205,.283,.363,.487,.666,.822,.95,1]
const lipColor = new Map([[-47,0xc77964],[-43,0xb06450],[-41.5,0x5e302b],[-39.5,0x9e5042],[-35,0xbe705a]])

function portrait({ sculpt }, k, head) {
  const base = new Color(k.skin)
  const warmth = new Color(0xc96c56), nostril = new Color(0x68362a)
  const rings = contours.map(([y,w,side,back,front,cheek,relief = []]) => {
    const lip = lipColor.has(y) ? new Color(lipColor.get(y)) : null
    return Array.from({length:26}, (_, i) => {
      const j = Math.min(i, 26 - i)
      const rear = j > 10
      const angle = (j - 10) * Math.PI / 6
      const u = rear ? Math.cos(angle) : spans[j]
      const x = (i > 13 ? -1 : 1) * u * w
      const depth = rear ? side + (back - side) * Math.sin(angle)
        : side + (front - side) * Math.sqrt(1 - u * u) + cheek * 4 * u * u * (1 - u * u) + (relief[j] ?? 0)
      // Lift the mandible towards the ears. Taper the mouth into both cheeks
      // with a shallow bow above the centre and a fuller lower lip.
      const rise = 11 * Math.max(0, 1 - ((y + 43) / 40) ** 2)
      let height = y + rise * (rear ? 1 : u ** 3)
      const blush = rear ? 0 : .27 * Math.exp(-(((u - .61) / .25) ** 2 + ((y + 13) / 22) ** 2))
      const tint = base.clone().lerp(warmth, blush)
      if (lip && j <= 5) {
        height += (-41.5 - y) * [0,.01,.07,.22,.46,.74][j] + [0,.54,.84,.56,.1,.15][j]
        tint.lerp(lip, [1,1,1,.96,.85,.47][j])
      }
      if (y === -19 && j <= 4) tint.lerp(nostril,[.12,.38,.97,.52,.1][j])
      const shade = y < -58 ? .97 + (y + 58) * .023 : y > -10 ? Math.max(.55, .98 - (y + 10) * .017) : 1
      return { point: new Vector3(x, height, -depth).multiplyScalar(.001), tint: tint.multiplyScalar(shade) }
    })
  })
  sculpt(head, k.skin, rings)
}

function face({ loft }, k, head) {
  const skin = k.skin
  // A fabric gaiter covers the lower half of this runner's face.
  loft(head,skin,[
    [-.079,.069,.082,0,-.071,.45],[-.072,.103,.128,0,-.053,.77],
    [-.058,.139,.17,0,-.032,.91],[-.032,.167,.182,0,-.026],
    [-.006,.184,.204,0,-.014],[.014,.193,.218,0,-.01,.7],
    [.056,.191,.217,0,-.003,.56],[.122,.18,.201],
  ],16,.87)
  loft(head,k.panel,[
    [-.093,.106,.117,0,-.056,.38,.009],[-.072,.149,.155,0,-.054,.86,.006],
    [-.054,.164,.156,0,-.049,.53,-.004,.006],[-.041,.181,.173,0,-.052,1,-.009],
    [-.026,.177,.157,0,-.055,.56,-.019,-.006],[-.011,.19,.186,0,-.054,.89,-.029],
  ],12,.87)
}

function hair({ loft, oval, scalp }, k, head, tied) {
  const dark = tied ? 0x38231e : 0x21191a, warm = 0x45281e
  scalp(head,dark,tied)
  loft(head,carbon,[
    [.067,.231,.271,0,.007,.67,-.014],[.108,.233,.272,0,.006,1,-.012],
  ],16)
  loft(head,k.marking,[
    [.087,.235,.274,0,.007,.76,-.014],[.093,.236,.275,0,.007,1,-.014],
  ],16)
  if (tied) {
    oval(head,dark,[.002,.135,.121],[.066,.067,.067],[.63,-.36,.52],strands)
    oval(head,warm,[-.009,.142,.144],[.055,.059,.049],[.32,.47,1.18],strands)
  }
}

export function headgear(mesh, k, head, variant) {
  if (variant === 1) helmet(mesh,k,head)
  else {
    if (variant === 2) portrait(mesh,k,head)
    else face(mesh,k,head)
    hair(mesh,k,head,variant === 2)
  }
  goggles(mesh,k,head)
  headset(mesh,k,head,variant === 2)
}
