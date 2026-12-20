import * as THREE from 'three'

const layers = new WeakMap()
const clamp = value => Math.max(0, Math.min(1, value))

function plateMap(bytes, size, label) {
  const tex = new THREE.DataTexture(bytes, size, size)
  tex.name = 'Frostline / ' + label
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

// Soft, stretched abrasions. Wrap each stroke across the 4 m tile boundary.
function scuffs(size, random) {
  const wear = new Float32Array(size*size)
  for (let i=0;i<630;i++) {
    const broad = i<85
    const x = random()*size, y = random()*size
    const angle = random()*Math.PI
    const u = Math.cos(angle), v = Math.sin(angle)
    const length = (broad ? .07+random()*.36 : .018+random()*.12)*size/4
    const width = (broad ? .033+random()*.16 : .003+random()*.009)*size/4
    const strength = (random()-.63)*(broad ? 27 : 47)
    const dx = Math.abs(u)*length+Math.abs(v)*width
    const dy = Math.abs(u)*width+Math.abs(v)*length
    for (let j=Math.ceil(y-dy);j<=y+dy;j++) {
      const row = ((j+size)%size)*size
      for (let k=Math.ceil(x-dx);k<=x+dx;k++) {
        const a = ((k-x)*u+(j-y)*v)/length
        const b = ((j-y)*u-(k-x)*v)/width
        wear[row+(k+size)%size] += strength*Math.max(0,1-a*a-b*b)
      }
    }
  }
  return wear
}

// Matched tangent normals from the stamped steel, including the sheet edges.
// A positive v on this batch points north, matching unflipped data rows.
function plateNormals(height, size) {
  const bytes = new Uint8Array(size*size*4)
  const slope = size/8000 // heights in mm, centred difference over two texels
  for (let y=0;y<size;y++) {
    const prev = ((y+size-1)%size)*size, next = ((y+1)%size)*size
    for (let x=0;x<size;x++) {
      const i = y*size+x
      const dx = (height[x ? i-1 : i+size-1]-height[x===size-1 ? i-size+1 : i+1])*slope
      const dy = (height[prev+x]-height[next+x])*slope
      const scale = 127.5/Math.sqrt(1+dx*dx+dy*dy)
      bytes[4*i] = 128+dx*scale
      bytes[4*i+1] = 128+dy*scale
      bytes[4*i+2] = 128+scale
      bytes[4*i+3] = 255
    }
  }
  return plateMap(bytes,size,'pressed tread normals')
}

// Project the two alternating rows of plate joints onto the texture columns
// once. This keeps the millimetre calculations out of the per-texel loop.
function plateColumns(size, mm, offset) {
  const edge = new Float64Array(size)
  const axis = new Float64Array(size)
  const panel = new Uint8Array(size)
  for (let x=0;x<size;x++) {
    const u = (x+.5)*mm
    const local = (u+offset)%4000
    edge[x] = 1000-Math.abs(local%2000-1000)
    axis[x] = (u%100-50)*(Math.floor(u/100)%2 ? -1 : 1)
    panel[x] = Math.floor(local/2000)
  }
  return { edge, axis, panel }
}

// One 2 x 1 m sheet per bay, with the end joints staggered between rows.
// Albedo and linear roughness share the same texel (sRGB leaves alpha linear).
export function deckSurface(low) {
  const size = low ? 480 : 800
  const mm = 4000/size
  let seed = 312745
  const random = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  const wear = scuffs(size,random)
  const height = new Float32Array(size*size)
  const rgba = new Uint8ClampedArray(size*size*4)
  const tint = [1,-4,4,0,-2,2,-5,3]
  const columns = [plateColumns(size,mm,0),plateColumns(size,mm,1000)]
  for (let y=0;y<size;y++) {
    const v = (y+.5)*mm
    const row = Math.floor(v/1000)
    const sheet = columns[row%2]
    const dv = 500-Math.abs(v%1000-500)
    const b = v%100-50
    const sign = Math.floor(v/100)%2 ? 1 : -1
    const brush = (random()-.5)*5
    for (let x=0;x<size;x++) {
      const i = y*size+x
      const du = sheet.edge[x]
      const edge = Math.min(du,dv)
      const grain = (random()+random()-1)*12+brush
      const grit = Math.max(0,random()-.956)*860
      const joint = clamp((11-edge)/8)
      const dirt = clamp(1-edge/52)
      const a = sheet.axis[x]*sign
      // Alternating lozenges have a worn crown, a rolled shoulder and a
      // narrow dirt lip where the punch leaves the flat of the plate.
      const r = (a+b)*(a+b)/3900+(a-b)*(a-b)/390
      const stamped = edge>24 && (du>82 || dv>82)
      const tread = stamped ? clamp((1.28-r)*1.14) : 0
      const lip = stamped ? clamp(1-Math.abs(r-1.32)*1.35) : 0
      let h = 4.6*tread-6.6*joint-.8*dirt
      let value = 211+tint[row*2+sheet.panel[x]]+grain+wear[i]-grit
        +23*tread-27*lip-97*joint-14*dirt
      let rough = 199+grain*.8-wear[i]*.8+grit-69*tread+17*lip+26*joint
      if (du<78 && dv<78) {
        // Countersunk fastener ring and recessed drive.
        const radius = Math.sqrt((du-49)**2+(dv-49)**2)
        const rim = clamp(1-Math.abs(radius-17)/5.5)
        const socket = clamp((8-radius)/4)
        const head = clamp((17-radius)/5)
        h -= 3.5*rim+3*socket
        value -= 96*rim+95*socket+15*head
        rough -= 67*head
      }
      height[i] = h+.038*grain+.014*wear[i]+.021*grit
      rgba[4*i] = value-5
      rgba[4*i+1] = value
      rgba[4*i+2] = value+4
      rgba[4*i+3] = rough
    }
  }
  const map = plateMap(new Uint8Array(rgba.buffer),size,'brushed plate and roughness')
  map.colorSpace = THREE.SRGBColorSpace
  layers.set(map,{ normalMap:plateNormals(height,size), roughnessMap:traffic(low) })
  return map
}

// A single non-repeating field on the existing 76 m contact UVs. Dark grit
// in red and a smoother walking line in green follow actual open doorways.
function traffic(low) {
  const size = low ? 384 : 640
  const bytes = new Uint8Array(size*size*2)
  for (let i=1;i<bytes.length;i+=2) bytes[i] = 255
  function track(points) {
    for (let j=1;j<points.length;j++) {
      const [x,z] = points[j-1], [u,v] = points[j]
      const dx = u-x, dz = v-z
      const steps = Math.ceil(Math.hypot(dx,dz)*size/76)
      const radius = size*1.42/76
      for (let k=0;k<=steps;k++) {
        const a = (38+x+dx*k/steps)*size/76-.5
        const b = (38-z-dz*k/steps)*size/76-.5
        for (let r=Math.ceil(b-radius);r<=b+radius;r++) {
          for (let c=Math.ceil(a-radius);c<=a+radius;c++) {
            const f = Math.max(0,1-((c-a)**2+(r-b)**2)/(radius*radius))
            const speck = (Math.imul(r*size+c,1597334677)>>>0)/4294967296
            const i = (r*size+c)*2
            bytes[i] = Math.max(bytes[i],f*f*(80+156*speck))
            bytes[i+1] = Math.min(bytes[i+1],255-f*(68+35*speck))
          }
        }
      }
    }
  }
  track([[20.7,.4],[20.35,-3.2],[20.8,-7.2],[21.8,-10],[24.7,-13.9],[25.6,-18.4]])
  track([[13.8,-10.5],[17.6,-10.2],[21.8,-10],[26.7,-9.3],[27,-4.4],[30.2,-4]])
  track([[20.4,-3.4],[23,-3.8],[27,-4.4]])
  track([[-3.5,7.6],[-5.1,2],[-4.9,-1.9],[-1.8,-2.3],[-1.7,-4.6]])
  track([[-8.6,1.2],[-5,1.4],[-4,3.9],[-.9,3.5],[0,1.2],[0,-1.8]])
  track([[4.4,7.5],[5.7,2],[8.5,1.3]])
  track([[-22.6,21.5],[-22.9,17.5]])
  track([[-19.2,6.5],[-19.4,3]])
  track([[20,13.8],[20.4,9]])
  const map = new THREE.DataTexture(bytes,size,size,THREE.RGFormat)
  map.name = 'Frostline / tracked grit and polish'
  map.channel = 1
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

export function finishDeck(mesh) {
  const paint = mesh.material
  Object.assign(paint,layers.get(paint.map))
  paint.normalScale.setScalar(1.28)
  paint.roughness = 1
  paint.metalness = .235
  paint.customProgramCacheKey = () => 'frostline-deck'
  paint.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = max(.3, roughnessFactor * diffuseColor.a);
      diffuseColor.a = 1.;
      diffuseColor.rgb *= 1. - texelRoughness.r * vec3(.23,.25,.27);
    `)
  }
}
