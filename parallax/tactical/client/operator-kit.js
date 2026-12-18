import { trim } from './operator-detail.js'
import { skinSeams } from './operator-joints.js'
import { shadeKit } from './operator-shade.js'
import { boot, bootSurfaces } from './operator-boots.js'
import { headgear } from './operator-head.js'
import { ALLOY, CYAN, FABRIC, GLASS, GOLD, PLATE, RUBBER, WEB, tailor } from './operator-mesh.js'

const kits = {
  a: {
    cloth: 0x867156, pants: 0x534d42, panel: 0x635747, shell: 0x635947, edge: 0x92836d,
    harness: 0x37332d, visor: 0x765937, marking: 0xc97232, signal: 0xefbb69, lamp: GOLD,
  },
  b: {
    cloth: 0x43576b, pants: 0x323c46, panel: 0x364553, shell: 0x47535c, edge: 0x748187,
    harness: 0x232b32, visor: 0x364d5b, marking: 0x3285a4, signal: 0x8bc7d6, lamp: CYAN,
  },
}
const gloveHide = 0x393d3e, binding = 0x2a3033
const ink = 0x11171d, gasket = 0x1c242b, graphite = 0x303942, alloy = 0x727c81
const stitch = 0x888578, glass = 0x101e2a, sides = [-1, 1]

function jacket({ loft, box }, k, pelvis, spine, variant) {
  loft(pelvis, k.pants, [
    [-0.099, 0.276, 0.2], [-0.047, 0.361, 0.255, 0, 0.012],
    [0.039, 0.361, 0.247, 0, 0.005], [0.105, 0.333, 0.226],
  ], 12, .85, 1)
  loft(pelvis, ink, [[.001,.412,.303,0,.007,.65],[.081,.39,.281,0,.008]],14)
  loft(pelvis, k.harness, [[.01,.419,.314,0,.007],[.071,.399,.296,0,.008]],14,0.79,3,trim.belt)
  for (const s of sides) {
    box(pelvis,k.panel,s*.094,.044,-.131,.033,.08,.018,0,-s*.37)
    box(pelvis,k.harness,s*.081,.041,.15,.052,.091,.02,0,s*.34,0,trim.sling)
    box(pelvis,k.panel,s*.143,.017,.116,.069,.109,.044,0,s*.7,0,trim.flap)
    box(pelvis,graphite,s*.155,.041,.135,.073,.03,.01,0,s*.7,0,trim.clasp)
  }
  box(pelvis, graphite, 0, 0.044, -0.148, 0.095, 0.052, 0.017,0,0,0,trim.clasp)
  box(pelvis, alloy, 0, 0.044, -0.159, 0.066, 0.031, 0.009)
  box(pelvis, ink, 0, 0.044, -0.165, 0.037, 0.016, 0.004)
  loft(spine, k.cloth, [
    [0.056, 0.35, 0.244], [0.089, 0.356, 0.258, 0, 0, 0.63],
    [0.117, 0.357, 0.256], [0.14, 0.32, 0.216, 0, 0, 0.6],
    [0.165, 0.345, 0.241], [0.211, 0.35, 0.25], [0.385, 0.427, 0.29, 0, -0.009],
    [0.452, 0.466, 0.269], [0.497, 0.416, 0.242], [0.556, 0.232, 0.19, 0, -0.012],
  ], 16, .79, 0)
  // A curved carrier follows the rib cage. The front and back shells have
  // stepped, chamfered edges, with a recessed channel between the two halves.
  loft(spine, k.harness, [
    [0.152, 0.354, 0.253], [0.18, 0.391, 0.274], [0.246, 0.397, 0.287],
    [0.39, 0.454, 0.323, 0, -0.005], [0.466, 0.431, 0.304], [0.516, 0.282, 0.265],
  ], 12, 0.67, 0,trim.belt)
  for (const s of sides) {
    loft(spine, k.panel, [
      [0.178, 0.104, 0.022, s * 0.056, -0.138], [0.223, 0.151, 0.042, s * 0.08, -0.146],
      [0.382, 0.167, 0.058, s * 0.088, -0.154], [0.471, 0.117, 0.042, s * 0.063, -0.143],
    ], 8, 0.52,3,trim.pack)
    loft(spine, k.shell, [
      [0.324, 0.089, 0.023, s * 0.049, -0.176, 0.74], [0.354, 0.137, 0.038, s * 0.074, -0.178],
      [0.398, 0.15, 0.041, s * 0.081, -0.174], [0.449, 0.109, 0.034, s * 0.066, -0.161],
      [0.467, 0.096, 0.026, s * 0.061, -0.154],
    ], 8, 0.53,3,trim.shell)
    box(spine, k.harness, s * 0.143, 0.456, -0.141, 0.054, 0.169, 0.039, 0.25, -s * 0.32, s * 0.143,trim.sling)
    // Return the strap over the clavicle, then under the back of the pack.
    box(spine,k.harness,s*.133,.511,-.11,.057,.032,.101,-.51,0,-s*.18,trim.sling)
    box(spine,k.harness,s*.133,.531,-.011,.057,.032,.117,.05,0,-s*.18,trim.sling)
    box(spine,k.harness,s*.133,.504,.081,.057,.032,.096,.56,0,-s*.18,trim.sling)
    box(spine, graphite, s * 0.148, 0.452, -0.165, 0.057, 0.048, 0.017, 0.25, -s * 0.32, s * 0.143,trim.clasp)
    box(spine, alloy, s * 0.148, 0.456, -0.176, 0.039, 0.009, 0.006, 0.25, -s * 0.32, s * 0.143)
    const rib = s * .192
    loft(spine, k.harness, [
      [.185,.039,.135,rib,0,.4],[.207,.054,.177,rib,0,.9],[.268,.052,.185,rib],
      [.287,.031,.153,rib,0,.58],
    ], 8, .67)
    box(spine, k.panel, s * .216, .232, 0, .008, .037, .167)
    // Only the dominant side carries the rigid holster. Leave the opposing
    // hip loose, so that the waist follows the loaded leg.
    if (s === 1) {
      loft(pelvis, k.harness, [
        [-.073,.036,.075,.187,.022],[-.05,.056,.108,.18,.02],
        [.043,.059,.12,.177,.025],[.067,.046,.092,.173,.03],
      ], 8, .6)
      box(pelvis, k.panel, .206,.028,.03,.012,.052,.098,0,0,.095)
      box(pelvis, ink,.214,.012,.03,.007,.033,.023)
    }
  }
  // Individually stitched utility sleeves and elastic pull tabs.
  for (let i = -1; i <= 1; i++) {
    const x = i * 0.093, z = -0.172 + 0.011 * Math.abs(i)
    loft(spine, k.panel, [
      [0.178, 0.073, 0.048, x, z], [0.19, 0.088, 0.063, x, z],
      [0.289, 0.087, 0.065, x, z - 0.014], [0.303, 0.081, 0.06, x, z - 0.013],
    ], 8, 0.44)
    box(spine, k.harness, x, 0.272, z - 0.049, 0.084, 0.053, 0.012, -0.09,0,0,trim.flap)
    box(spine, graphite, x, 0.252, z - 0.055, 0.019, 0.036, 0.009,0,0,0,trim.clasp)
    box(spine, alloy, x, 0.253, z - 0.061, 0.014, 0.009, 0.004)
  }
  box(spine, ink, -0.073, 0.388, -0.198, 0.088, 0.034, 0.011)
  box(spine, k.signal, -0.084, 0.388, -0.205, 0.051, 0.008, 0.003)
  for (let i = 0; i < 3; i++) box(spine, stitch, 0.046 + i * 0.014, 0.405, -0.197, 0.007, 0.023, 0.006, 0, 0, -0.33)

  // A visible neck between the jaw and the shoulders. An offset scarf
  // hangs lower on the lead shoulder, clear of the stock.
  loft(spine, variant === 2 ? k.skin : gasket, [
    [.493,.206,.182,0,-.019,.36],[.541,.168,.161,0,-.022,.66],
    [.596,.138,.14,0,-.031,.85],[.649,.154,.156,0,-.043,.37],
  ], 12, .79, 0)
  if (variant !== 1) {
    const hood = variant === 2
    loft(spine, hood ? k.cloth : k.panel, [
      [.441,.269,.184,0,.044,.42,-.063,.031],[.475,.329,.27,0,.057,.65,-.062,.021],
      [.501,.349,.299,0,.054,1,-.049,.021],[.508,.313,.299,0,.044,.48,-.036,.018],
      [.536,.302,.298,0,.028,1,-.041,-.011],[.545,.267,.268,0,.02,.65,-.038,-.008],
      [.559,.232,.221,0,.007,1,-.033,.002],[.567,.197,.21,0,.005,.48,-.033],
    ],12,.91,2)
  } else {
    loft(spine,k.panel,[[.496,.241,.219,0,-.008,.5],[.558,.214,.223,0,-.018,1,.012]],14)
  }
  for (const s of sides) {
    // One identification tab on the lead strap, webbing on its mate.
    box(spine, k.harness, s * .072, .437, -.194, .108, .036, .012, -.14, -s * .14)
    box(spine, s < 0 ? k.marking : k.panel, s * .072, .437, -.201, .083, .021, .005, -.14, -s * .14,0,trim.stripe)
  }
}

function powerPack({ loft, box, seam }, k, spine, variant) {
  loft(spine, gasket, [
    [0.141, 0.192, 0.071, 0, 0.143], [0.19, 0.301, 0.133, 0, 0.156],
    [0.429, 0.286, 0.146, 0, 0.157], [0.49, 0.242, 0.101, 0, 0.151],
    [0.507, 0.177, 0.071, 0, 0.147],
  ], 10, 0.58)
  loft(spine, variant === 1 ? k.shell : k.panel, [
    [0.191, 0.157, 0.053, 0, 0.212, .46], [0.237, 0.245, 0.063, 0, 0.216, .73],
    [0.397, 0.24, 0.054, 0, 0.222], [0.457, 0.145, 0.05, 0, 0.205, .7],
  ], 8, 0.59,3,trim.shell)
  for (const s of sides) {
    box(spine, graphite, s * 0.099, 0.306, 0.24, 0.024, 0.134, 0.022, 0, 0, -s * 0.069,trim.clasp)
    box(spine, k.harness, s * .044, .383, .252, .088, .039, .011)
    box(spine, k.marking, s * .044, .383, .259, .077, .024, .006,0,0,0,trim.stripe)
    seam(spine, ink, [s * 0.155, 0.262, 0.172], [s * 0.149, 0.426, 0.154], 0.011)
  }
  if (variant === 1) {
    for (let i = 0; i < 4; i++) box(spine, gasket, 0, .254 + i * .021, .249, .129, .012, .01)
  } else {
    loft(spine, k.harness, [
      [.184,.145,.049,0,.219,.42],[.211,.184,.067,0,.225],
      [.274,.188,.066,0,.232],[.303,.18,.065,0,.228],[.323,.157,.037,0,.227],
    ], 10,.55,3,trim.pack)
    box(spine, k.panel, 0,.3,.262,.155,.049,.011,-.13,0,0,trim.flap)
    box(spine, ink, 0,.285,.271,.025,.056,.011,0,0,0,trim.clasp)
    box(spine, alloy, 0,.279,.279,.027,.018,.006)
  }
  box(spine, ink, -0.16, 0.38, 0.142, 0.047, 0.145, 0.081,0,0,0,trim.radio)
  seam(spine, graphite, [-.164, .44, .148], [-.186, variant === 2 ? .568 : .61, .176], .006)
  if (variant === 1) {
    // Paired sealed battery cartridges, with contrasting ceramic guards.
    for (const s of sides) {
      loft(spine, k.edge, [[.219,.047,.047,s*.154,.179],[.236,.074,.074,s*.154,.179],
        [.432,.074,.074,s*.154,.179],[.454,.045,.045,s*.154,.179]], 8)
      box(spine, k.harness, s * .154, .325, .218, .054, .098, .014,0,0,0,trim.clasp)
    }
  } else if (variant === 2) {
    box(spine, k.panel, .115, .418, .167, .079, .12, .111,0,0,0,trim.radio)
    box(spine, k.marking, .115, .461, .17, .081, .016, .113)
    box(spine, k.signal, .115, .421, .227, .049, .021, .007)
  } else {
    box(spine, k.panel, 0, .185, .177, .286, .094, .117,0,0,0,trim.flap)
    for (const s of sides) box(spine, ink, .095 * s, .187, .18, .027, .103, .124,0,0,0,trim.sling)
  }
}

function legs(mesh, k, { thigh, shin, foot, side: s }, variant) {
  const { loft, box, oval } = mesh
  // Compression folds at the hip, above and below the kneecap and inside
  // the boot gaiter break up the contour without floating joint covers.
  loft(thigh, k.pants, [
    [-0.433, 0.124, 0.129], [-0.383, 0.149, 0.155], [-0.346, 0.164, 0.168, 0, 0.004],
    [-0.328, 0.151, 0.158, 0, 0, 0.55], [-0.302, 0.178, 0.182, 0, -0.005],
    [-0.227, 0.187, 0.199, 0, -0.007, .56], [-0.125, 0.202, 0.228],
    [-0.071, 0.21, 0.226, 0, 0.011], [-0.043, 0.19, 0.213, 0, 0.011, 0.76],
    [0.002, 0.175, 0.198, 0, 0.009], [0.042, 0.136, 0.143],
  ], 12, 0.91, 0)
  if (s < 0 || variant === 1) {
    loft(thigh, k.harness, [[-.262,.208,.229],[-.241,.211,.232]],12,0.79,3,trim.sling)
    loft(thigh, k.pants, [
      [-.267,.037,.089,s*.093,.012,.55],[-.251,.055,.134,s*.093,.009],
      [-.201,.062,.131,s*.097,.004],[-.145,.058,.129,s*.096],
      [-.119,.031,.101,s*.094,-.004,.58],
    ], 8,.63)
    box(thigh,k.harness,s*.124,-.153,0,.011,.046,.11,.043,0,-s*.07,trim.flap)
    box(thigh,alloy,s*.13,-.168,0,.008,.014,.018)
  }
  oval(shin, gasket, [0, 0.005, -0.005], [0.084, 0.094, 0.082])
  loft(shin, k.pants, [
    [-0.368, 0.085, 0.116], [-0.339, 0.097, 0.12, 0, 0.01],
    [-0.273, 0.122, 0.133, 0, 0.018], [-0.176, 0.155, 0.182, 0, 0.024],
    [-0.133, 0.153, 0.17, 0, 0.013], [-0.109, 0.147, 0.153, 0, 0.006, 0.52],
    [-0.09, 0.17, 0.161], [-0.014, 0.153, 0.148], [0.034, 0.141, 0.134],
  ], 12, 0.9, 0)
  loft(shin, k.harness, [[-0.095, 0.17, 0.186], [0.03, 0.172, 0.168]], 12,0.79,3,trim.belt)
  loft(shin, k.panel, [
    [-0.115, 0.085, 0.033, 0, -0.082], [-0.071, 0.138, 0.056, 0, -0.079],
    [-0.008, 0.169, 0.078, 0, -0.069], [0.042, 0.152, 0.069, 0, -0.062],
    [0.071, 0.098, 0.04, 0, -0.054],
  ], 10, 0.64,3,trim.knee)
  loft(shin, variant === 1 ? k.shell : graphite, [
    [-0.066, 0.074, 0.028, 0, -0.107,.67], [-0.017, 0.141, 0.043, 0, -0.102],
    [0.024, 0.129, 0.038, 0, -0.096], [0.048, 0.092, 0.025, 0, -0.084],
  ], 8, 0.56)
  box(shin,ink,0,-.019,-.125,.049,.009,.005)
  boot(mesh,k,shin,foot)
}

function arms({ loft, box, oval, digit }, k, { upper, lower, hand, side: s }, variant, wrist) {
  // The sleeve grows out of the shoulder seam. Its last rings turn
  // inward, avoiding a flat exposed cap when the upper arm comes forward.
  loft(upper, k.cloth, [
    [-.332,.107,.12,0,0,.45],[-.298,.143,.14],[-.268,.159,.155,0,.005],
    [-.249,.142,.147,0,.004,.64],[-.231,.158,.162,0,.011],
    [-.185,.143,.15,0,.002],[-.124,.167,.183],[-.061,.19,.193],
    [-.012,.183,.18,-s*.006,.002],[.028,.152,.153,-s*.015],
    [.054,.099,.103,-s*.026,.002],[.067,.049,.052,-s*.033],
  ], 14,.95)
  loft(upper,k.marking,[[-.204,.186,.202,0,.006,.67,0,s*.006],
    [-.194,.188,.204,0,.005],[-.154,.189,.205,0,.004,1,0,-s*.004]],12)
  loft(upper,k.signal,[[-.193,.191,.207,0,.005],[-.186,.191,.207,0,.005]],12,.79,0)
  if (variant === 1) {
    // Only the armoured runner has a hard guard. Its lip hugs the sleeve.
    loft(upper,k.shell,[
      [-.136,.036,.103,s*.074,0,.52],[-.116,.064,.151,s*.065],
      [-.064,.084,.191,s*.063],[-.017,.088,.174,s*.057],
      [.021,.074,.143,s*.052],[.045,.051,.1,s*.041],
    ],10,.78,3,trim.forearm)
  } else {
    loft(upper, k.harness, [
      [-.139,.015,.089,s*.08,0,.53],[-.12,.028,.103,s*.079],
      [-.055,.031,.111,s*.082],[-.038,.016,.075,s*.08],
    ], 8,.6)
  }
  const lip = variant===1 ? .104 : .098
  box(upper,k.panel,s*lip,-.089,0,.009,.047,.073,0,0,0,trim.patch)
  box(upper,k.harness,s*(lip+.005),-.089,0,.003,.014,.052)
  oval(lower, k.cloth, [0, -.006, 0], [.068,.073,.067])
  loft(lower, k.cloth, [
    [-0.287, 0.101, 0.112], [-0.181, 0.128, 0.14], [-0.122, 0.149, 0.155],
    [-0.073, 0.151, 0.146], [-0.051, 0.143, 0.137, 0, 0, 0.72],
    [-0.021, 0.147, 0.144], [0.024, 0.134, 0.133],
  ], 12, .79, 0)
  loft(lower, k.panel, [
    [-0.219, 0.064, 0.092, s * 0.029], [-0.169, 0.098, 0.147, s * 0.027],
    [-0.078, 0.118, 0.168, s * 0.031], [-0.044, 0.076, 0.128, s * 0.041],
  ], 10, 0.66,3,trim.forearm)
  // The liner continues under the heel of the palm when the wrist rotates.
  loft(lower,binding,[
    [-.327,.069,.074,0,0,.52],[-.305,.096,.102,0,0,.72],
    [-.294,.11,.119],[-.262,.127,.126],[-.214,.126,.133],
  ],10,.79,3,trim.belt)
  box(lower, graphite, s * 0.061, -0.229, 0, 0.031, 0.067, 0.084,0,0,0,trim.clasp)
  box(lower, glass, s * 0.078, -0.229, 0, 0.008, 0.051, 0.069,0,0,0,trim.watch)
  box(lower, k.signal, s * 0.083, -0.234, 0, 0.003, 0.009, 0.051)

  // Joined palm, thumb and four separate curled fingers.
  loft(hand, gloveHide, [
    [-.055,.059,.071,s*.008,.01], [-.028,.079,.097,s*.009,.004],
    [.023,.085,.106,s*.008,.002], [.049,.065,.084,s*.011,.005],
  ], 10, 0.68,3,trim.palm)
  loft(hand, graphite, [
    [-0.039, 0.021, 0.061, s * 0.041], [-0.017, 0.028, 0.095, s * 0.041],
    [0.032, 0.025, 0.085, s * 0.041], [0.04, 0.012, 0.074, s * 0.038],
  ], 8, 0.62)
  digit(hand, gloveHide, [
    [-s*.018,.003,.038,.018],[-s*.033,.026,.033,.021],
    [-s*.043,.045,.016,.018],[-s*.047,.053,-.007,.016],
    [-s*.044,.052,-.032,.014],[-s*.039,.049,-.041,.007],
  ], 'thumb')
  for (let i = 0; i < 4; i++) {
    const index = i === 0 && s > 0
    const y = .032 - .022 * i + (index ? .009 : 0)
    const z = -.068 + .0016 * i * i - (index ? .012 : 0)
    const r = .013 - .00051 * i
    if (wrist && index) {
      digit(hand, gloveHide, [
        [.038,y,-.014,.013], [.037,y+.002,-.045,.015], [.029,y,-.079,.012],
        [.024,y-.001,-.104,.011], [.021,y,-.127,.01], [.021,y,-.136,.007],
      ], 'index')
      digit(hand, k.panel, [[.042,y,-.046,.012],[.037,y,-.074,.011],[.035,y,-.081,.009]],'guard')
      digit(hand, k.signal, [[.021,y,-.126,.011],[.021,y,-.135,.01],[.021,y,-.138,.005]],'emitter')
      continue
    }
    if (wrist && s < 0) {
      // Curl the support fingers independently around the empty palm.
      const tip = z - .055 + .014 * i
      digit(hand, gloveHide, [
        [-.036,y,-.012,r], [-.037,y,-.042,r*1.1], [-.025,y,tip+.024,r],
        [-.01,y,tip+.003,r*.96], [.008,y-.003,tip,r*.8], [.015,y-.004,tip+.005,r*.45],
      ], i)
      if (!i) digit(hand, graphite, [[.005,y-.003,tip,.012],[.017,y-.004,tip+.005,.006]], 'tape')
      continue
    }
    digit(hand, gloveHide, [
      [s*.038,y,-.014,r], [s*.043,y+.002,z+.023,r*1.17],
      [s*.025,y+.003,z+.003,r], [s*.001,y,z,r*.97],
      [-s*.024,y-.003,z+.009,r*.91], [-s*.029,y-.004,z+.024,r*.48],
    ], i)
  }
}

export function buildKit(team, rig, variant = 0, wrist = false) {
  const k = { ...kits[team], skin: variant === 0 ? 0x96583e : 0xd69473 }
  if (variant === 0) {
    k.cloth = team === 'a' ? 0x726355 : 0x394e62
    k.pants = team === 'a' ? 0x786b53 : 0x505b65
  } else if (variant === 2) {
    k.cloth = team === 'a' ? 0x916749 : 0x405f70
    k.pants = team === 'a' ? 0x49463a : 0x303940
  }
  const mesh = tailor(new Map([
    [bootSurfaces.tread,RUBBER], [bootSurfaces.nubuck,WEB], [bootSurfaces.sole,RUBBER], [bootSurfaces.eyelet,ALLOY],
    [k.skin, RUBBER], [k.cloth, FABRIC], [k.pants, FABRIC], [k.panel, WEB], [k.shell, PLATE], [k.edge, ALLOY],
    [gloveHide, RUBBER], [binding, WEB], [k.harness, WEB], [gasket, RUBBER], [ink, RUBBER], [graphite, PLATE], [alloy, ALLOY],
    [k.signal, k.lamp], [k.visor, GLASS], [glass, GLASS], [k.marking, WEB],
  ]))
  jacket(mesh, k, rig.root, rig.torso, variant)
  powerPack(mesh, k, rig.pack, variant)
  headgear(mesh, k, rig.head, variant)
  for (const limb of rig.limbs) {
    legs(mesh, k, limb, variant)
    arms(mesh, k, limb, variant, wrist)
  }
  const kit = mesh.finish()
  // Fit the light runner's narrower jacket and sleeve pattern without
  // scaling the skeleton, sight height, grip locations or ground contacts.
  if (variant === 2) {
    const { position, normal, skinIndex } = kit.attributes
    const width = { Spine:.911, 'Power pack':.911, Pelvis:.964, Sleeve:.91, Forearm:.94, Thigh:.96, Shin:.96 }
    const sizes = rig.bones.map(bone => width[bone.name.split('.')[0]] ?? 1)
    for (let i = 0; i < position.count; i++) {
      const fit = sizes[skinIndex.getX(i)]
      if (fit === 1) continue
      position.setX(i, position.getX(i)*fit)
      const x = normal.getX(i)/fit, y = normal.getY(i), z = normal.getZ(i)
      const length = Math.hypot(x,y,z)
      normal.setXYZ(i, x/length, y/length, z/length)
    }
  }
  return skinSeams(shadeKit(kit,variant,wrist), rig.limbs)
}
