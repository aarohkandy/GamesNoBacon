import * as THREE from 'three'
import { Parts, loft } from './model-parts.js'

// The lock and backing follow the rigid wrist. Only the pleats between the
// rear cinch and the elbow open as the wearer reaches across the screen.
const seal = 0x101519, rubber = 0x222a30, steel = 0x869197, nickel = 0xbbbdaf
const canvas = 0x55534b, strap = 0x383936, enamel = 0xeb530c
const pitch = -.097
const seat = d => 45.2 - pitch * d
const mm = .001
const rad = Math.PI / 2

export function buildGuard(p, left) {
  // Station distances in mm from the rear of the wrist joint.
  function band(color, sections, power = .8) {
    const rings = sections.map(([d, w, h]) => Array.from({ length: 24 }, (_, i) => {
      const a = i * Math.PI / 12
      const curve = v => Math.sign(v) * Math.pow(Math.abs(v), power)
      return [mm * w * curve(Math.cos(a)), mm * h * curve(Math.sin(a)), mm * (65 + d)]
    }))
    p.add(loft(rings, true), color, 0, 0, 0, [rad, 0, 0])
  }
  band(rubber, [[-8,45,39],[3,50,42],[22,51,44],[128,60,55],[165,61,56],[170,58,53]])
  for (const d of [1,7,13]) band(seal, [[d,49,41],[d+1,52,45],[d+4,52,45],[d+5,50,43]])
  band(0x45474a, [[19,49,41],[23,53,46],[131,62,57],[140,60,55]], .73)
  // Woven anchors wrap the sides of the arm. A narrow, harder welt holds
  // down each edge where the strap runs underneath the shell.
  for (const [d,w,h] of [[33,55,48],[102,61,55]]) {
    band(seal,[[d-1,w-2,h-2],[d,w+1,h+1],[d+24,w+3,h+3],[d+25,w,h]])
    band(strap,[[d+1,w,h],[d+2,w+2,h+2],[d+22,w+4,h+4],[d+23,w+2,h+1]])
    for (const t of [4,18]) {
      const k = t/10
      band(canvas,[[d+t,w+k+2,h+k+2],[d+t+1,w+k+2.8,h+k+2.8],[d+t+2,w+k+2,h+k+2]])
    }
  }
  band(seal, [[135,60,54],[139,65,60],[164,66,61],[169,61,57]])
  band(canvas, [[138,63,59],[141,66,61],[161,67,62],[164,66,60]])
  for (const d of [142,159]) band(strap, [[d,66,61],[d+1,68,63],[d+2,67,61]])

  // Chamfered, crowned pressings. The return edges turn in towards the
  // sleeve. Every layer follows the upward slope from wrist to elbow.
  function plate(color, a, b, w1, w2, bottom, top, cut, roll, x = 0) {
    const rings = [[bottom, .4],[top - roll, 0],[top, roll]].map(([z, bevel]) => {
      const w = w1 - bevel, v = w2 - bevel, l = a + bevel, r = b - bevel
      return [[-v+cut,r],[v-cut,r],[v,r-cut],[w,l+cut],[w-cut,l],[-w+cut,l],[-w,l+cut],[-v,r-cut]]
        .map(([u,d]) => [mm*(x+u), -mm*(65+d), mm*(seat(d)+z)])
    })
    p.add(loft(rings, false, true), color)
  }
  function tile(color,x,d,z,w,h,t,angle=0) {
    p.box(color,w*mm,h*mm,t*mm,x*mm,-(d+65)*mm,(seat(d)+z)*mm,0,[pitch,0,angle])
  }
  function pin(x,d,z) {
    for (const [color,r,h,steps] of [[seal,4.7,.2,14],[steel,3.5,.65,14],[nickel,2.8,.87,12],[seal,1.7,1,6]]) {
      const g = new THREE.CylinderGeometry(r*mm, r*mm*1.08, mm*.9, steps)
      p.add(g, color, x*mm,-(d+65)*mm,(seat(d)+z+h)*mm,[rad+pitch,0,0])
    }
  }
  // Stacked dampers, two separately serviceable plates and narrow side
  // flanges with sockets. The enamel stripe identifies the wearer's team.
  plate(seal,15,141,41,52,-20,3,11,3)
  plate(rubber,19,137,40,51,-7,5,9,3)
  plate(steel,22,133,35,46,1,6,8,1)
  plate(seal,23,132,34,45,4,7,8,1.1)
  plate(left ? 0x888683 : 0x626b70,24,80,33,38,5,11,7,2.3)
  plate(0x454c51,82,131,39,43,5,10,8,2)
  for (const side of [-1,1]) {
    pin(side*24,34,11)
    pin(side*33,118,10)
    plate(seal,48,75,5,5,8,11.5,2,.55,side*28)
    for (let i=0; i<5; i++) tile(steel,side*28,52+i*4.6,11.75,5.6,1.5,.8,side*.32)
    tile(enamel,side*31,94,10.2,5.6,19,.65,side*.08)
    tile(seal,side*31,86,10.6,5.6,1.4,.6,side*.08)
  }

  if (left) {
    // The support arm carries a clipped spare cell. The opposing end caps
    // are wider than the retaining band and rest in two rubber saddles.
    plate(seal,31,73,16,23,9,13,5,1.2)
    for (const [d,r,h,color] of [
      [53,11,35,nickel],[35,10,5,seal],[70,10,6,seal],[41,12,4,enamel],
      [65,12,4,steel],[53,12,16,strap],[48,12.5,1,canvas],[58,12.5,1,canvas]
    ]) {
      const g = new THREE.CylinderGeometry(r*mm, r*mm, h*mm,20)
      p.add(g,color,0,-(65+d)*mm,(seat(d)+12)*mm,[pitch,0,0])
    }
    plate(seal,85,126,24,27,8,11,5,.7)
    plate(0xadaca2,87,124,22,25,10,12,4,1)
    // A laser-etched serial plate and witness marks for seating the cell.
    let x = -17
    for (const w of [1,2,1,.6,3,1,1.5,1,2.5,1,1,.8,1.5]) {
      tile(rubber,x,112,12.2,w,12,.5)
      x += w+1.3
    }
    for (const [d,w] of [[94,17],[97,24],[100,21]]) tile(rubber, -17+w/2,d,12.2,w,1.3,.5)
    for (let i=0; i<3; i++) tile(rubber,10+i*3.5,97,12.2,2.4,6.5,.5,-.35)
  } else {
    // Recessed release latch, spring, knurled thumb slide.
    plate(seal,29,78,15,22,9,12,6,1.2)
    plate(0x30363b,32,76,14,19,10,13,6,1)
    for (let i=0; i<5; i++) tile(steel, -8+i*4,43,13.1,1.1,16,.8)
    plate(seal,40,74,12,17,12,14,4,.7)
    plate(enamel,41,71,11,16,13,18,4,2)
    for (let i=0; i<5; i++) {
      tile(0x311e15,0,50+i*3.6,18,14+i*1.5,1.7,1)
      tile(nickel,0,50.7+i*3.6,18.6,14+i*1.5,.43,.3)
    }
    // Anodised heat spreader with raised, polished edges and shadowed fins.
    plate(seal,85,126,24,27,8,11,5,.7)
    for (let i=0; i<6; i++) {
      const d = 88 + i*6.1, w = 42 + (i===0 || i===5 ? -4 : i*.68)
      tile(rubber,0,d,12,w,4,4)
      tile(steel,0,d-.4,13.9,w-1,2.8,.65)
      tile(nickel,0,d-1.5,14.3,w-1,.45,.3)
    }
  }
  // Buckle cinched over double-stitched webbing. A folded pull tab lies
  // flat against the strap, just inside the rolled edge.
  for (const d of [144,157]) {
    for (let i=-11; i<=11; i++) {
      const x = 4*i
      const z = 62*Math.pow(1-Math.pow(Math.abs(x)/67,2.5),.4)
      p.box(0xaaa58d,.0026,.0011,.0014,x*mm,-(65+d)*mm,z*mm,0,[0,x*.013,0])
    }
  }
  plate(seal,137,165,19,19,0,6,4,1.4)
  plate(steel,138,164,18,18,4,8,4,1.2)
  plate(strap,141,161,26,26,7,9,2,.7,14)
  for (let i=-1; i<=1; i++) tile(rubber,i*3,151,9.3,1.7,17,1.1)
  tile(enamel,30,151,9.4,4.5,18,.72)
}

// The additional hardware lives in the existing locking cuff batch. Give
// the fabric, seals and brightwork separate surface responses in that draw.
export function guardFinish(cuff, first) {
  const {position, color, normal, finish, uv} = cuff.getObjectByName('Locking cuff/shell').geometry.attributes
  const marks = []
  const c = new THREE.Color()
  for (let i=first; i<position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
    const tint = c.fromBufferAttribute(color,i).getHex()
    const cloth = tint === canvas || tint === strap
    const metal = tint === nickel || tint === steel
    const gasket = tint === rubber || tint === seal
    const nz = normal.getZ(i)
    const edge = Math.min(1, 4*(1-Math.max(Math.abs(normal.getX(i)),Math.abs(normal.getY(i)),Math.abs(nz))))
    if (tint === enamel) marks.push(i)
    finish.setXYZW(i, cloth ? 1 : 0, cloth ? .88 : gasket ? .73 : metal ? .38 : .46,
      metal ? .68 : cloth || gasket ? 0 : .14, cloth || gasket ? 0 : .13+.61*edge)
    uv.setXY(i, (x-.43*z)*9, (y+.58*z)*9)
  }
  return paint => {
    c.setHex(paint).multiplyScalar(1.37)
    for (const i of marks) color.setXYZ(i,c.r,c.g,c.b)
    color.needsUpdate = true
  }
}

export function compressionSleeve() {
  const p = new Parts()
  const sections = [
    [0,54,.45],[12,61,.78],[17,68,1.1],[29,70,1],[37,65,.63],[44,66,.78],
    [52,72,1.12],[62,71,.92],[74,66,.55],[79,68,.72],[92,73,1],[104,72,.92],
    [112,68,.6],[120,71,.84],[128,75,1.1],[156,74,.9],[173,72,.72],[194,77,1],[232,78,.92],
  ]
  // Duplicate one column on the underside to hide the cylindrical UV seam.
  // The topstitch follows the actual folds at the outside of the elbow.
  const n = 33
  const rings = tension => sections.map(([d, r], j) => Array.from({ length: n }, (_, i) => {
    const a = 2*Math.PI*i/(n-1)-rad
    const fold = 2.8*Math.sin(3*a+j*.9)+1.6*Math.cos(a*7-j*.52)
    // The stitched hems remain fixed. Pulling taut eases the folds
    // across the forearm, including their shadow and normal profiles.
    const free = THREE.MathUtils.smoothstep(d,0,23)*(1-THREE.MathUtils.smoothstep(d,181,232))
    const pull = tension*free
    const seam = i === 18 || i === 20 ? 1.8 : i === 19 ? -1 : 0
    const radius = THREE.MathUtils.lerp(r,64+.051*d,pull*.71) + seam + fold*(1-.52*pull)
    const pleat = 7*Math.cos(a*2-.38*j)+2.4*Math.cos(a*5+j*.6)
    return [mm*radius*Math.cos(a), mm*radius*Math.sin(a)*.96, mm*(d+free*pleat*(1-.55*pull))]
  }))
  const gathered = rings(0)
  p.add(loft(gathered,true),0x494f52,0,0,0,[rad,0,0],'soft')
  const group = p.build('Compression weave')
  const mesh = group.children[0]
  if (!(mesh instanceof THREE.Mesh)) throw new Error('Missing sleeve mesh')
  const { color, uv } = mesh.geometry.attributes
  const lit = color.clone()
  const taut = loft(rings(1),true).rotateX(rad)
  for (let i=0; i<color.count; i++) {
    const row = Math.floor(i/n), col = i%n
    const shade = sections[row][2]
    const thread = col===19 ? .35 : col===18 || col===20 ? 1.23 : 1
    const k = thread*shade, m = thread*(row ? .51+.44*shade : shade)
    uv.setXY(i, col*4/(n-1), gathered[row][col][2]*13.8)
    lit.setXYZ(i,color.getX(i)*m,color.getY(i)*m,color.getZ(i)*m)
    color.setXYZ(i,color.getX(i)*k,color.getY(i)*k,color.getZ(i)*k)
  }
  const morph = mesh.geometry.morphAttributes
  morph.position = [taut.attributes.position]
  morph.normal = [taut.attributes.normal]
  morph.color = [lit]
  mesh.updateMorphTargets()
  const pressure = mesh.morphTargetInfluences
  group.scale.setScalar(1000)
  group.position.y = -154
  function stretch(length) {
    const scale = Math.max(.74,(length-.185)/.232)
    group.scale.y = 1000*scale
    pressure[0] = THREE.MathUtils.smoothstep(scale,.83,2.13)
  }
  return {group,stretch}
}
