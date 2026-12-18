import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'

// One brushed sheet for the stamped vent slats and the freight cases. Wear is
// in sheet coordinates so it stays put at grazing angles and through mip levels.
export function brushedSheet(n, random) {
  const paint = new Uint8ClampedArray(4*n*n)
  const relief = new Uint8ClampedArray(4*n*n)
  const rub = new Float32Array(n*n)
  // The folding pulls hit the paint in short arcs. Add a few longer drag marks
  // where a case has slid across the lid. Leave most of the sheet intact.
  for (let i = 0; i < 112; i++) {
    const handle = i < 98
    const side = i % 2 ? 1 : -1
    const u = handle ? .5 + (random()-.5)*.38 : random()
    const v = handle ? .5 + side*(.38 + .093*random()) : random()
    const length = (.008 + random()**2*(handle ? .066 : .22))*n
    const angle = (random()-.5)*(handle ? 2.4 : .55)
    const dx = Math.cos(angle), dy = Math.sin(angle)
    const amount = .28 + random()*.65
    for (let k = 0; k < length; k++) {
      const x = Math.floor(u*n + dx*k), y = Math.floor(v*n + dy*k)
      if (x < n && y >= 0 && y < n) rub[x+y*n] = amount*(1-k/length)
    }
  }
  for (let y = 0; y < n; y++) {
    const grain = (random()-.5)*23
    let brush = 0
    for (let x = 0; x < n; x++) {
      const j = x + y*n, k = j*4
      const edge = Math.min(x, n-1-x, y, n-1-y)/n
      const u = x/n-.5, v = Math.abs(y/n-.5)
      const contact = Math.max(0, 1 - 19*(v-.414)**2 - 17*u*u) * Math.min(1,v*4)
      const wear = Math.max(rub[j], Math.max(0, 1-edge*110)*random())
      brush = brush*.90 + (random()-.5)*16
      const base = 162 + grain + brush + contact*19 + wear*116
      paint[k] = base - 19*(1-wear)
      paint[k+1] = base
      paint[k+2] = base + 7
      paint[k+3] = 255
      relief[k] = 152 + grain*.25 + brush*.24 - wear*44
      relief[k+1] = 219 + grain + brush*1.3 - contact*55 - wear*93
      relief[k+3] = 255
    }
  }
  return [paint, relief].map(bytes => {
    const texture = new DataTexture(new Uint8Array(bytes.buffer), n, n)
    texture.wrapS = texture.wrapT = RepeatWrapping
    texture.generateMipmaps = true
    texture.magFilter = LinearFilter
    texture.minFilter = LinearMipmapLinearFilter
    texture.anisotropy = n > 128 ? 4 : 2
    texture.needsUpdate = true
    return texture
  })
}

const sheetUV = [0,0, 1,0, 1,1, 0,1]
const seal = 0x101921, rail = 0x89989e
const paint = [0x51626b, 0x446570, 0x636669]

// Both the pull and the lid fit between the original steel rim and the
// collision plane. No moving props, separate meshes or extra draw calls.
export function caseLid(kit, {x, z, w, h, d, tone}) {
  const f = w >= d ? kit.frame(x,z) : kit.frame(x,z,-1,0)
  const span = Math.max(w,d)-.075, depth = Math.min(w,d)-.075
  const leaves = Math.max(1, Math.round(span/1.65))
  const step = span/leaves
  f.box(0,h-.019,0,span+.038,.013,depth+.038,seal,'trim')
  const top = h-.002
  for (let i=0; i<leaves; i++) {
    const u = (i-(leaves-1)/2)*step
    const a = step/2-.026, b = depth/2-.029
    const rim = (margin, y) => [[-1,1],[1,1],[1,-1],[-1,-1]].map(
      ([du,dv])=>f.p(u+du*(a+margin), y, dv*(b+margin)))
    const sheet = rim(0,top), lip = rim(.019,h-.0135)
    f.quad('grille',paint[tone%3],...sheet,sheetUV)
    for (let j=0; j<4; j++) {
      const k=(j+1)%4
      f.quad('trim',rail,lip[j],lip[k],sheet[k],sheet[j])
    }
    for (const side of [-1,1]) {
      const v = b*.834*side
      // A shallow socket under a broad, folded stainless pull. The hinge
      // shoulders stand proud of the grip so stacked crates bear on them.
      f.box(u,h+.0005,v,.354,.006,.134,0x263239,'trim')
      f.box(u,h+.004,v,.315,.003,.112,seal,'trim')
      f.box(u,h+.011,v-side*.028,.248,.011,.032,0xbac0b8,'trim')
      for (const dir of [-1,1]) {
        f.box(u+dir*.125,h+.012,v,.027,.019,.083,rail,'trim')
        f.box(u+dir*.125,h+.016,v+side*.038,.052,.019,.026,0x59676b,'trim')
      }
    }
  }
}
