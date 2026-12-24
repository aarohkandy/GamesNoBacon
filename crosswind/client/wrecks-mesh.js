import * as T from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { streetHeight } from './rainstreet-height.js'
import { finishWear, vehicleAnimation } from './wrecks-weather.js'
import { transitAtlas } from './wrecks-tram.js'
import { scanMaps } from './materials.js'
import { dressMaterial } from './dress-kit.js'

const pi = Math.PI
const unitCube = new T.BoxGeometry(1,1,1)
const corner = new T.Vector3()
const cachedCylinders = new Map()
const orientation = new T.Quaternion()
const rotation = new T.Euler()
const seedPoint = new T.Vector3()
const localNormal = new T.Vector3()
const transformed = new T.Vector3()
const faceNormal = new T.Vector3()
const across = new T.Vector3()
const a = new T.Vector3()
const b = new T.Vector3()
const white = new T.Color(0xffffff)
const shade = new T.Color()
const colours = new Map()
function tint(c) {
  if (c?.isColor) return c
  if (!colours.has(c)) colours.set(c, new T.Color(c))
  return colours.get(c)
}

// Raindrops, vertical streaks and pinpricks in the lacquer. Roughness rises
// under a layer of road grime. Two channels let reflections break up at the
// same positions as the tiny pits in the metal.
function enamel() {
  const size = 256
  const data = new Uint8Array(size * size * 4)
  let seed = 938
  const random = () => (seed = (Math.imul(1664525,seed)+1013904223) >>> 0) / 4294967296
  for (let x = 0; x < size; x++) {
    let run = 0
    for (let y = 0; y < size; y++) {
      if (random() < .006) run = 18 + 41 * random()
      const i = (y * size + x) * 4
      const v = 177 + 47 * random() - run
      data[i] = v
      data[i+1] = v + random() * 23
      data[i+2] = v
      data[i+3] = 255
      run *= .952
    }
  }
  for (let j = 0; j < 380; ++j) {
    const x = Math.floor(random()*size), y = Math.floor(random()*size)
    const n = j < 56 ? 4 + 14 * random() : 1 + random() * 3
    const slope = random() * 2 - 1
    for (let k = 0; k < n; k++) {
      const i = (((y + Math.round(k * slope)) & 255) * size + ((x+k) & 255)) * 4
      const v = random() < .45 ? 255 : 70 + random() * 45
      data[i] = data[i+1] = data[i+2] = v
    }
  }
  const texture = new T.DataTexture(data, size, size)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.generateMipmaps = true
  texture.magFilter = T.LinearFilter
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.needsUpdate = true
  return texture
}

function finishes(clock) {
  const wet = enamel()
  const rust = scanMaps('rust')
  const std = (params) => new T.MeshStandardMaterial({
    side: T.DoubleSide, vertexColors: true, ...params
  })
  const result = {
    paint: std({ map: wet, bumpMap: wet, bumpScale: .0014, roughnessMap: wet, roughness: .38, metalness: .42, envMapIntensity: 1.5 }),
    char: std({ map: rust.map, normalMap: rust.normalMap, normalScale: new T.Vector2(.46, .46),
      roughnessMap: rust.roughnessMap, roughness: .79, metalness: .32 }),
    glass: std({ map: wet, bumpMap: wet, bumpScale: .00044, roughnessMap: wet,
      roughness: .19, metalness: .46, envMapIntensity: 1.4 }),
    sign: new T.MeshBasicMaterial({ side: T.DoubleSide, map: transitAtlas(), vertexColors: true }),
    hot: new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true }),
    traction: new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true }),
    fluorescent: new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true }),
    canvas: dressMaterial('hessian_230', { side: T.DoubleSide, gain: 1.15, roughness: .94, bump: .8 })
  }
  for (const category of ['paint', 'glass', 'char']) {
    finishWear(result[category], rust, clock, category === 'glass')
  }
  return result
}

// Geometry is authored with +Z at the front of every local vehicle, then
// rotated and dimensioned to the server's collision footprint. All vehicles
// share material batches, including the thin glass shards and trim.
export class Coachwork {
  constructor(quality) {
    this.clock={value:0}
    this.materials=finishes(this.clock)
    this.low = quality === 'low'
    this.high = quality === 'high'
    this.batches = new Map()
    this.matrix = new T.Matrix4()
    this.normalMatrix = new T.Matrix3()
    this.burning = false
    this.onAxle = false
    this.soot = new T.Color(0x0b0a0a)
    this.ash = new T.Color(0x6a6560)
    this.randomSeed = 74231
  }

  rand() {
    this.randomSeed = (Math.imul(this.randomSeed, 1664525) + 1013904223) >>> 0
    return this.randomSeed / 4294967296
  }

  locate(v, width, height, length) {
    const sideways = Math.abs(Math.sin(v.yaw)) > .55
    this.matrix.makeRotationY(v.yaw + pi).scale(new T.Vector3(
      (sideways ? v.d : v.w) / width, v.h / height, (sideways ? v.w : v.d) / length
    )).setPosition(v.x, streetHeight(v.x,v.z) + (v.y || 0), v.z)
    this.normalMatrix.getNormalMatrix(this.matrix)
    this.burning = v.burning
    this.tram = v.kind === 'tram'
  }

  batch(id) {
    if (this.burning && !this.onAxle && (id === 'paint' || id === 'trim')) id = 'char'
    // Body, tyres and exposed trim share a decal/bump pass. The fourth
    // wear component controls the physically distinct material responses.
    const key = id === 'rubber' || id === 'trim' ? 'paint' : id
    if (!this.batches.has(key)) this.batches.set(key, { id, v: [], n: [], uv: [], i: [], c: [], w: [] })
    const batch=this.batches.get(key)
    batch.id=id
    return batch
  }

  vertex(buf, color, x, y, z, n, value = 1) {
    if (this.burning && !this.onAxle && z>1.53 && x>.36) {
      // Crush only the outer fender, leaving the front wheel planted.
      const dent=T.MathUtils.smoothstep(z,1.53,2.29)*T.MathUtils.smoothstep(x,.36,.91)*
        T.MathUtils.smoothstep(y,.14,.48)
      y-=dent*(.116+.041*Math.sin(z*16.8))
      x-=dent*(.101+.043*Math.cos(y*23.1))
      z-=dent*(.164+.049*Math.sin(y*17.5))
    }
    const pos = seedPoint.set(x, y, z).applyMatrix4(this.matrix)
    const normal = transformed.copy(n).applyNormalMatrix(this.normalMatrix)
    buf.v.push(pos.x, pos.y, pos.z)
    buf.n.push(normal.x, normal.y, normal.z)
    // Local oblique projection keeps rain streaks close to vertical and
    // preserves continuous corrosion across adjoining fenders and doors.
    const top = Math.abs(n.y) > .68
    const s = buf.id === 'char' ? .58 : 1.03
    buf.uv.push((x + z * .77) * s, (top ? z - x * .24 : y + x * .075 + z * .029) * s)
    shade.copy(tint(color) || white)
    const surface = buf.id !== 'hot' && buf.id !== 'sign' && buf.id !== 'fluorescent' && buf.id !== 'traction'
    if (surface) {
      const occlusion = .67 + .24 * Math.min(1, Math.max(0, y * 1.35)) + .12 * n.y
      if (this.burning && buf.id === 'char') {
        // Soot everywhere the fire reached, pale ash in blotches, a little of
        // the old paint surviving low on the panels.
        const blotch = Math.sin(x*5.1+z*3.7)*Math.sin(y*6.3+z*2.2+x)
        const burn = .72 + .26*T.MathUtils.smoothstep(y + .14*Math.sin(x*7+z*3), .25, .75)
        shade.lerp(this.soot, burn)
        if (blotch > .42) shade.lerp(this.ash, (blotch - .42) * .9)
      }
      value *= occlusion * (.975 + .025 * Math.sin(x * 17.55 + y * 2.82 + z * 19.6))
    }
    buf.c.push(shade.r*value, shade.g*value, shade.b*value)
    if (surface) {
      const dirt = 1 - T.MathUtils.smoothstep(y,.18,1.34)
      const soot = this.burning ? .1+.22*T.MathUtils.smoothstep(z+.45*y,-1,1.55) : this.tram ? .48 : .26
      const medium = buf.id === 'rubber' ? .24 : buf.id === 'trim' ? .68 : 1
      // Only a low ember glow: the flames light the shell, it does not glow tan.
      const reflected = this.burning ? medium * (.28 + .56*T.MathUtils.smoothstep(y,.16,.94)) *
        (.40+.6*T.MathUtils.smoothstep(z,-1.58,.61)) : 0
      buf.w.push(soot * medium,dirt,reflected,buf.id === 'rubber' ? 2 : buf.id === 'trim' ? 1 : 0)
    }
  }

  add(geo, color, surface = 'paint', x = 0, y = 0, z = 0, rot = null) {
    const buf = this.batch(surface)
    const base = buf.v.length/3
    if (rot) {
      const q = rot.isQuaternion ? rot : new T.Quaternion().setFromEuler(new T.Euler(...rot))
      geo.applyQuaternion(q)
    }
    const { position, normal } = geo.attributes
    for (let k = 0; k < position.count; ++k) {
      this.vertex(buf, color, x + position.getX(k), y + position.getY(k), z + position.getZ(k),
        localNormal.fromBufferAttribute(normal, k))
    }
    if (geo.index) for (const i of geo.index.array) buf.i.push(base+i)
    else for (let i = 0; i < position.count; i++) buf.i.push(base+i)
    geo.dispose()
  }

  box(x, y, z, w, h, d, color, surface = 'paint', bevel = 0, rot = null) {
    if (bevel > 0 && (this.high || Math.max(w,h,d) > (this.low ? 1.4 : .27))) {
      this.add(new RoundedBoxGeometry(w,h,d,1,bevel),color,surface,x,y,z,rot)
      return
    }
    // Straight trim accounts for most pieces by count. Transform a single
    // cached template directly into the material batch, avoiding thousands of
    // disposable geometries, GPU handles and temporary attribute arrays.
    const buf=this.batch(surface), base=buf.v.length/3
    const {position,normal}=unitCube.attributes
    const spin = rot?.isQuaternion ? rot : rot ? orientation.setFromEuler(rotation.set(rot[0],rot[1],rot[2])) : null
    for(let i=0;i<position.count;i++) {
      corner.set(position.getX(i)*w,position.getY(i)*h,position.getZ(i)*d)
      localNormal.fromBufferAttribute(normal,i)
      if(spin) {
        corner.applyQuaternion(spin)
        localNormal.applyQuaternion(spin)
      }
      this.vertex(buf,color,x+corner.x,y+corner.y,z+corner.z,localNormal)
    }
    for(const index of unitCube.index.array) buf.i.push(base+index)
  }

  cyl(x, y, z, radius, length, axis, color, surface = 'trim', segments = 12, endRadius = radius) {
    const n = this.high ? segments : Math.max(5, Math.round(segments*(this.low ? .55 : .84)))
    const key = axis+n
    const unit=radius===endRadius
    if (!unit || !cachedCylinders.has(key)) {
      const geo = unit ? new T.CylinderGeometry(1,1,1,n) : new T.CylinderGeometry(endRadius,radius,length,n)
      if (axis === 'z') geo.rotateX(pi/2)
      if (axis === 'x') geo.rotateZ(-pi/2)
      if (!unit) {
        this.add(geo,color,surface,x,y,z)
        return
      }
      cachedCylinders.set(key,geo)
    }
    const model=cachedCylinders.get(key)
    const buf=this.batch(surface), base=buf.v.length/3
    const {position, normal}=model.attributes
    const sx=axis==='x'? length:radius,sy=axis==='y'? length:radius,sz=axis==='z'? length:radius
    for (let i=0;i<position.count;i++) {
      this.vertex(buf,color,x+sx*position.getX(i),y+sy*position.getY(i),z+sz*position.getZ(i),
        localNormal.fromBufferAttribute(normal,i))
    }
    for(const index of model.index.array) buf.i.push(base+index)
  }

  ring(x, y, z, radius, tube, axis, color, surface = 'trim', segments = 20) {
    const geo = new T.TorusGeometry(radius,tube,this.high ? 6 : 4,Math.round(segments*(this.high ? 1 : this.low ? .59 : .83)))
    if (axis === 'x') geo.rotateY(pi/2)
    if (axis === 'y') geo.rotateX(pi/2)
    this.add(geo, color, surface, x, y, z)
  }

  rail(from, to, w, h, color, surface = 'trim') {
    a.fromArray(from)
    b.fromArray(to)
    const mid = a.clone().lerp(b, .5), length = a.distanceTo(b)
    if (length < .0001) return
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1), b.sub(a).normalize())
    this.box(mid.x,mid.y,mid.z,w,h,length,color,surface,0,q)
  }

  line(points, w, h, color, surface = 'trim') {
    for (let i = 1; i < points.length; ++i) this.rail(points[i-1],points[i],w,h,color,surface)
  }

  face(points, color, surface = 'paint', value = 1) {
    const buf = this.batch(surface), base = buf.v.length / 3
    const p = a.fromArray(points[0])
    faceNormal.copy(b.fromArray(points[1])).sub(p)
    across.fromArray(points[2]).sub(p)
    faceNormal.cross(across).normalize()
    if (faceNormal.lengthSq() < .03) return
    for (const [x,y,z] of points) this.vertex(buf,color,x,y,z,faceNormal,value)
    for (let i = 2; i < points.length; i++) buf.i.push(base,base+i-1,base+i)
  }

  strip(rows, color, surface = 'paint') {
    const count = rows[0].length
    const faces = []
    for (let j=1; j<rows.length; ++j) {
      for (let k=1; k<count; ++k) {
        const i=(j-1)*count+k-1
        faces.push(i,i+count,i+count+1,i,i+count+1,i+1)
      }
    }
    const indexed = new T.BufferGeometry()
    indexed.setAttribute('position',new T.Float32BufferAttribute(rows.flat(2),3))
    indexed.setIndex(faces)
    // Preserve the sharp creases of torn sheet metal while rounding adjacent
    // fender and roof facets into continuous glossy highlights.
    this.add(toCreasedNormals(indexed,.59),color,surface)
    indexed.dispose()
  }

  build(scene) {
    const group = new T.Group()
    group.name = 'Blackwater / stranded transit'
    const {clock, materials} = this
    for (const [key,buf] of this.batches) {
      const geometry = new T.BufferGeometry()
      for (const [id, data, stride] of [
        ['position',buf.v,3], ['normal',buf.n,3], ['color',buf.c,3], ['uv',buf.uv,2]
      ]) geometry.setAttribute(String(id), new T.Float32BufferAttribute(data, Number(stride)))
      if (buf.w.length) geometry.setAttribute('weather',new T.Float32BufferAttribute(buf.w,4))
      geometry.setIndex(buf.i)
      geometry.computeBoundingSphere()
      const mesh = new T.Mesh(geometry,materials[key])
      mesh.name = 'Weathered transit / ' + key
      mesh.castShadow = !['glass', 'hot', 'sign', 'fluorescent', 'traction'].includes(key)
      mesh.receiveShadow = mesh.material.isMeshStandardMaterial === true
      group.add(mesh)
    }
    this.batches.clear()
    scene.add(group)
    group.userData.tick=vehicleAnimation(group,clock)
    return group
  }
}
