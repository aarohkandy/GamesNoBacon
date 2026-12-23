import * as THREE from 'three'
import { District } from './scenery-mesh.js'

// Each island has its own sea floor, headlands and windward slopes. The gaps
// between them leave a navigable-looking channel west of the lighthouse.
// Centre X/Z, half-length/width, relief, rotation, number of houses.
const ranges = [
  [-169, -9, 64, 18, 15, -1.49, 0], [-136, -103, 63, 28, 37, .65, 0],
  [-60, -157, 89, 34, 49, -.22, 0], [62, -150, 90, 33, 56, .26, 0],
  [150, 5, 129, 39, 54, 1.58, 0], [38, 158, 129, 35, 47, -.13, 0],
  [-110, 126, 83, 25, 39, -.43, 0]
]
const headlands = [
  [-78, -107, 45, 22, 22, .44, 3], [4, -106, 75, 30, 29, -.13, 5],
  [104, -3, 102, 25, 38, 1.48, 0], [-4, 98, 69, 28, 25, .11, 5],
  [-103, 77, 41, 19, 22, -.48, 4], [-132, 13, 32, 17, 17, -1.42, 2]
]
const inlets = [
  [-90, -60, 25, 16, 17, .28, 5], [-7, -76, 41, 16, 15, .21, 6],
  [23, 70, 31, 12, 13, -.31, 3]
]

// Approximate footprints for the sea shader. The two axes are local half-spans.
export const capeIslandFootprints = [...inlets, ...headlands, ...ranges]
  .map(([x,z,width,depth,,angle]) => [x,z,width,depth,angle])

const v = (x, y, z) => new THREE.Vector3(x, y, z)
const clamp = x => Math.max(0, Math.min(1, x))
const trees = [0x314d3c, 0x3b583b, 0x637440, 0x4c6536, 0x365240]
const roofs = [0x4a5058, 0x555a60, 0x6a4438, 0x40464e]
const plaster = [0xfff0d8, 0xe9ba83, 0xffdfbe, 0xe7e8d1, 0xe7a986, 0xf9efe2]
const choose = (palette, random) => palette[Math.floor(random() * palette.length)]
const smooth = x => clamp(x) ** 2 * (3 - 2 * clamp(x))

// Wrapped, irregular fields break up the sediment and scrub without a visible
// diagonal weave. One mipmapped texture is shared by every coastal range.
function scrubMap(random) {
  const size = 128, value = new Float32Array(size * size)
  for (const n of [4, 8, 16, 32, 64]) {
    const grid = Float32Array.from({ length: n * n }, () => random() - .5)
    for (let y = 0; y < size; y++) {
      const py = y * n / size, a = Math.floor(py) * n, b = (a + n) % grid.length
      const t = smooth(py % 1)
      for (let x = 0; x < size; x++) {
        const px = x * n / size, i = Math.floor(px), j = (i + 1) % n
        const s = smooth(px % 1)
        const top = grid[a+i] + (grid[a+j] - grid[a+i]) * s
        const base = grid[b+i] + (grid[b+j] - grid[b+i]) * s
        value[y * size + x] += (top + (base - top) * t) * (n < 16 ? 29 : 49)
      }
    }
  }
  const data = new Uint8Array(size * size * 4)
  for (let i = 0; i < value.length; i++) {
    const luma = 211 + value[i] + (random() - .5) * 40
    const fleck = Math.min(255, luma < 180 ? luma * .76 : luma)
    data[4*i] = data[4*i+1] = data[4*i+2] = fleck
    data[4*i+3] = 255
  }
  const map = new THREE.DataTexture(data, size, size)
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

// Local X runs along the contour and local Z points out over the harbour.
function terrace(mesh, origin, nx, nz) {
  const yaw = Math.atan2(nx,nz)
  const point = (x,y,z) => v(origin.x + x*nz + z*nx, origin.y + y, origin.z - x*nx + z*nz)
  function box(x,y,z,w,h,d,tint) {
    const p = point(x,y,z)
    mesh.box(p.x,p.y,p.z,w,h,d,tint,yaw)
  }
  function face(x,y,z,w,h,tint) {
    const a = point(x-w/2,y-h/2,z), b = point(x+w/2,y-h/2,z)
    const c = point(x+w/2,y+h/2,z), d = point(x-w/2,y+h/2,z)
    mesh.triangle(a,b,d,tint)
    mesh.triangle(d,b,c,tint)
  }
  return { box, face, point }
}

function cottage(mesh, row, k, random, detail) {
  const { point, box, face } = row.frame
  const x = (k - (row.count - 1) / 2) * 4.82 + (random() - .5) * .32
  const z = (random() - .5) * .49
  const w = 1.67 + .41 * random(), d = 1.39 + .18 * random()
  const twoStoreys = random() < .34
  const eave = (twoStoreys ? 4.21 : 2.55) + random() * .34
  const tile = choose(roofs, random), paint = choose(plaster, random)
  const shutters = choose([0x236567,0x395448,0x5b8287,0x92513c], random)
  box(x,eave/2,z,w*2,eave,d*2,paint)
  const front = z+d+.045
  face(x,.18,front,2*w,.36,0xb49e80)
  face(x,eave-.11,front,w*2,.22,0x9a6f51)
  face(x,.98,front+.035,.68,1.94,shutters)
  const window = (u,y) => {
    face(u,y,front+.03,1.01,1.05,shutters)
    face(u,y,front+.075,.52,.95,0x243b40)
    if (detail) face(u,y-.57,front+.1,.84,.14,0xfff0d0)
  }
  for (const s of [-1,1]) {
    window(x+s*w*.62,1.3)
    if (twoStoreys) window(x+s*w*.62,3.21)
    if (detail) {
      const side = point(x+s*(w+.042),eave-1.17,z)
      const panel = terrace(mesh,side,s*row.nz,-s*row.nx)
      panel.face(0,0,0,.87,1.04,shutters)
      panel.face(0,0,.045,.45,.97,0x263f42)
    }
  }
  // Pitched tiled roofs project past the eaves, with the high ridge running
  // parallel to the contour. Shorter hips alternate with gabled end walls.
  const ridge = eave + .57 + random() * .36
  const gable = random() < .47
  const roof = (side, end) => point(x + side*(w+.15),eave,z + end*(d+.16))
  const high = s => point(x+s*(gable ? w+.15 : w*.6),ridge,z)
  for (const s of [-1,1]) {
    mesh.triangle(roof(-1,s),roof(1,s),high(1),tile)
    mesh.triangle(roof(-1,s),high(1),high(-1),tile)
    mesh.triangle(roof(s,-1),roof(s,1),high(s),gable ? paint : tile)
  }
  if (detail && random() < .68) {
    box(x-w*.51,ridge+.07,z,.37,.81,.38,paint)
    face(x-w*.51,ridge+.4,z+.2,.46,.16,0x9e5639)
  }
}

function plant(mesh, p, size, random, cypress) {
  const hue = choose(trees, random)
  if (cypress) {
    mesh.stone(p.x,p.y+size*.39,p.z,size*.138,size*.655,size*.147,hue,random()*.08)
  } else {
    const off = size*.21
    mesh.span(v(p.x,p.y-.46,p.z),v(p.x+off*.3,p.y+size*.57,p.z),size*.047,0x6b543c,4)
    mesh.stone(p.x,p.y+size*.6,p.z,size*.48,size*.34,size*.47,hue,-.15)
    mesh.stone(p.x+off,p.y+size*.75,p.z-off*.51,size*.39,size*.25,size*.44,
      choose(trees,random),.1)
  }
}

function drawVillage(mesh, rows, random, detail) {
  for (const row of rows) {
    const { box, face, point } = row.frame
    const width = row.half * 2
    box(0,-.97,0,width,1.94,5.41,0x987e60)
    box(0,-.09,.025,width+.16,.18,5.56,0xe5d3ac)
    face(0,-.35,2.74,width,.21,0x715f4a)
    if (detail) {
      for (let i = 1; i < row.count*2; i++) {
        face(i*width/(row.count*2)-row.half,-.95,2.76,.16,1.53,0xbfa583)
      }
    }
    for (let k = 0; k < row.count; k++) cottage(mesh,row,k,random,detail)
    for (const side of [-1,1]) {
      plant(mesh,point(side*(row.half-.49),0,1.89),2.8+1.7*random(),random,true)
    }
    if (row.chapel) {
      // A slender tiled bell tower identifies the village above the inlet.
      const x = -row.half+.86, z = -.65
      box(x,3.02,z,1.32,6.04,1.35,0xffe5b7)
      box(x,5.9,z,1.58,.19,1.61,0xc38551)
      face(x,5.17,z+.71,.66,.96,0x374a43)
      const cap = point(x,7.35,z)
      const corners = [[-1,-1],[-1,1],[1,1],[1,-1]].map(([a,b]) => point(x+a*.84,6,z+b*.84))
      for (let i = 0; i < 4; i++) mesh.triangle(corners[i],corners[(i+1)%4],cap,0x416e74)
    }
  }
}

function settlement(props, spec, seaLevel) {
  const [x,z,width,depth,elevation,angle,count] = spec
  if (!count) return []
  const distance = Math.hypot(x,z), nx = -x/distance, nz = -z/distance
  const c = Math.cos(angle), s = Math.sin(angle)
  const reach = 1/Math.hypot((nx*c + nz*s)/width, (nz*c - nx*s)/depth)
  const row = (count, back) => {
    const slope = reach*.61 - (back ? 6.41 : 0)
    const shift = back ? -1.38 : .89
    const y = seaLevel + elevation * (back ? .679 : .445)
    const p = v(x + slope*nx + shift*nz, y, z + slope*nz - shift*nx)
    return {
      nx, nz, p, count, half: count*2.41 + .93, frame: terrace(props,p,nx,nz),
      chapel: back && x === -90
    }
  }
  return count < 3 ? [row(count,false)] : [row(Math.ceil(count/2),false), row(Math.floor(count/2),true)]
}

function shapeIsland(spec, seaLevel, phase, rows) {
  const [x, z, width, depth, elevation, rotation] = spec
  const c = Math.cos(rotation), s = Math.sin(rotation)
  return (u, w) => {
    const px = x + u*width*c - w*depth*s, pz = z + u*width*s + w*depth*c
    const ridge = Math.sin(u*6.4 + phase + w*1.2)
    const fold = Math.sin(u*12.7 - w*3.1 + phase) * Math.cos(w*6.2 - u*1.8)
    const shelf = Math.sin(u*25 + w*9 + phase) * Math.cos(u*7 - w*11)
    const radius = Math.hypot(u,w)
    const edge = radius * (1.055 + .042*ridge + .033*fold + .022*shelf)
    // A rolled shoulder and undercut shore keep the profile rocky, without
    // converging on a single conical summit or a perfectly elliptical beach.
    const shoulder = 1 - smooth((edge - .74) / .264)
    const crest = .87 - .44*radius*radius + .113*ridge + .083*fold + .032*shelf
    let y = seaLevel - 1.58 + elevation*shoulder*crest
    const ledge = Math.sin((y + 1.3*u + w*.91)*2.3 + phase)
    y += .24 * ledge * shoulder
    for (const row of rows) {
      const dx = px - row.p.x, dz = pz - row.p.z
      const side = Math.abs(dx*row.nz - dz*row.nx)
      const along = dx*row.nx + dz*row.nz
      const bank = smooth((row.half + 3.4 - side)/3.2) * smooth((5.18 - Math.abs(along))/2.87)
      y += (row.p.y - .97 - along*.174 - y) * bank
    }
    return v(px,y,pz)
  }
}

function vegetation(mesh, surface, rows, spec, seaLevel, random, detail) {
  // Small families of wind-pruned pines cluster on sheltered ledges. Keep
  // the crests open enough that the cypresses still break the skyline.
  const hero = spec[0] === -132 || spec[0] === -90 || spec[0] === -78
  const groves = (hero ? 6 : 3) + detail
  for (let g = 0; g < groves; g++) {
    const u = random()*1.5-.75, w = random()*1.16-.58
    const cypress = random() < .34
    const count = 2 + detail + (hero ? 2 : 0)
    for (let i = 0; i < count; i++) {
      const a = u + (random() - .5)*.295, b = w + (random() - .5)*.29
      if (a*a + b*b > .66) continue
      const p = surface(a,b)
      if (p.y < seaLevel+2.2) continue
      if (rows.some(({ p: q, nx, nz, half }) => {
        const x = p.x-q.x, z = p.z-q.z
        return Math.abs(x*nz-z*nx) < half+1 && Math.abs(x*nx+z*nz) < 3.55
      })) continue
      const size = 1.94 + 2.56*random()
      if (i % 3 === 2) {
        mesh.stone(p.x,p.y,p.z,size*.59,size*.39,size*.46,choose(trees,random),-.2)
      } else plant(mesh,p,size,random,cypress)
    }
  }
}

export function buildIslands(scene, seaLevel, random, quality) {
  const xyz = [], colors = [], uv = [], indices = []
  const props = new District()
  const detail = quality === 'low' ? 0 : quality === 'medium' ? 1 : 2
  const rock = new THREE.Color(0xb5a388), chalk = new THREE.Color(0xead8b6)
  const mist = new THREE.Color(0x88a7b7), tide = new THREE.Color(0x615346)
  const shrub = new THREE.Color(0x3e5b3a), grass = new THREE.Color(0x99a05c)
  const shade = new THREE.Color(), stone = new THREE.Color()
  for (const [layer, shapes] of [ranges, headlands, inlets].entries()) {
    for (const spec of shapes) {
      // Spend most of the silhouette budget on the hills framing the harbour.
      const close = layer === 2 || spec[0] === -132 || spec[0] === -78
      const cols = close ? 36 + detail*9 : spec[6] ? 34 + detail*7 : 24 + detail*6
      const rows = close ? 16 + detail*5 : spec[6] ? 21 + detail*4 : 9 + detail*2
      const phase = spec[0] * .722 + spec[1] * .693
      const village = settlement(props,spec,seaLevel)
      const sample = shapeIsland(spec, seaLevel, phase, village)
      const start = xyz.length / 3
      for (let j = 0; j <= rows; j++) {
        for (let i = 0; i <= cols; i++) {
          const u = 2*i/cols-1, w = 2*j/rows-1
          const p = sample(u,w)
          xyz.push(p.x,p.y,p.z)
          uv.push((u*spec[2] + w*1.6)/8, (w*spec[3] + p.y*.23)/8)
          if (j < rows && i < cols && u*u + w*w < 1.27) {
            const a = start + j*(cols+1) + i, b = a+cols+1
            indices.push(a,b,a+1,a+1,b,b+1)
          }
        }
      }
      const height = n => xyz[n*3+1]
      for (let j = 0; j <= rows; j++) {
        for (let i = 0; i <= cols; i++) {
          const n = start + j*(cols+1) + i, y = height(n)
          const x = xyz[n*3], z = xyz[n*3+2]
          const l = height(i ? n-1 : n), r = height(i < cols ? n+1 : n)
          const f = height(j ? n-cols-1 : n), b = height(j < rows ? n+cols+1 : n)
          const slope = Math.hypot((l-r)*cols/(4*spec[2]),(f-b)*rows/(4*spec[3]))
          const cavity = clamp((l+r+f+b-4*y)*.17)
          const grain = Math.sin(x*.47 + z*.23)*Math.cos(z*.58 - x*.32)
          const cover = clamp(.38 + .24*Math.sin(x*.23 + z*.15) + .34*grain)
          const rockFace = smooth((slope-.39 + grain*.21)/.68)
          const shore = Math.max(0,y-seaLevel)
          const band = .44 + .31*Math.sin(y*1.74 + x*.14 + z*.076) + .22*grain
          stone.copy(rock).lerp(chalk,band).lerp(tide,.78*clamp(1.24 - shore*.58))
          shade.copy(shrub).lerp(grass,cover)
            .lerp(stone, Math.max(rockFace,clamp(1.72 - shore*.38)))
            .multiplyScalar((1 - cavity*.44)*(.99 + grain*.096))
            .lerp(mist,[.69,.23,.06][layer])
          colors.push(shade.r,shade.g,shade.b)
        }
      }
      if (!layer) continue
      // Reconstruct the exact triangle under each tree, including the coarser
      // low-quality slopes. The sampler is only used inside the grid.
      const surface = (u,w) => {
        const p = sample(u,w)
        const gx = (u+1)*cols*.5, gz = (w+1)*rows*.5
        const i = start + Math.floor(gz)*(cols+1) + Math.floor(gx)
        const dx = gx%1, dz = gz%1
        const a = height(i), b = height(i+1)
        const c = height(i+cols+1), d = height(i+cols+2)
        p.y = dx+dz <= 1 ? a+dx*(b-a)+dz*(c-a) : d+(1-dx)*(c-d)+(1-dz)*(b-d)
        return p
      }
      drawVillage(props,village,random,detail)
      vegetation(props,surface,village,spec,seaLevel,random,detail)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const hills = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({
    map: scrubMap(random), vertexColors: true
  }))
  hills.name = 'Sierra del Aire'
  scene.add(hills)
  props.finish(scene, 'Fishermen’s cottages and pine groves', false, 0x7c828e)
}
