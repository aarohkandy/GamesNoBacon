import {
  Bone, BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DataTexture,
  Euler, Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter, Matrix3, Matrix4, MeshStandardMaterial, NearestFilter,
  Quaternion, Skeleton, SkinnedMesh, SphereGeometry, SRGBColorSpace, TorusGeometry,
  Uint16BufferAttribute, Vector3,
} from 'three'

export type Point = [number, number, number]
export type Paint = number | readonly [color: number, glow: number]
export const ice = [0x95fcff, 1] as const
export const amber = [0xffbe44, 2] as const
export const coral = [0xff4844, 3] as const
export const mint = [0xa9ffcb, 4] as const
export const pearl = [0xeaffff, 5] as const
export const lavender = [0xd8b9ff, 6] as const

// One UV per part selects a lamp color. Unlit parts use the black texel.
// Painted surfaces, visor lights and light strips share a single draw.
const lamps = new DataTexture(new Uint8Array([
  0, 0, 0, 255,  72, 242, 255, 255,  255, 140, 24, 255,  255, 33, 30, 255,
  66, 255, 157, 255,  225, 255, 255, 255,  180, 113, 255, 255,  0, 0, 0, 255,
]), 8, 1)
lamps.colorSpace = SRGBColorSpace
lamps.minFilter = lamps.magFilter = NearestFilter
lamps.needsUpdate = true
const finish = new MeshStandardMaterial({
  vertexColors: true, roughness: 0.57, metalness: 0.15,
  emissive: 0xffffff, emissiveIntensity: 1.5, emissiveMap: lamps,
})
// A second UV channel differentiates textile, skin, rubber and metal without
// making a new material group for each pocket or seam. Other actors keep
// their original one-texture emissive finish.
export const canvas = 0, shell = 1, leather = 2, alloy = 3, skin = 4, lens = 5, knit = 6, tape = 7
function wardrobe() {
  const n = 64, width = 4 * n, height = 2 * n
  const diffuse = new Uint8Array(width * height * 4)
  const pbr = new Uint8Array(diffuse.length)
  const surfaces = [[.91,.01],[.61,.08],[.74,.04],[.38,.61],[.79,0],[.23,.27],[.93,.01],[.42,.22]]
  let seed = 10319
  for (let i = 0; i < width * height; i++) {
    const x = i % width, y = Math.floor(i / width)
    const tile = (x >> 6) + 4 * (y >> 6), [rough, metal] = surfaces[tile]
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    const grain = seed / 4294967296 - .5
    const woven = tile === canvas || tile === shell || tile === knit
    const thread = tile === knit ? .13 * Math.sin(x * 1.46) : .061 * Math.sin((x + 2 * y) * 1.57)
    const weft = woven ? thread + ((x % 16 === 0 || y % 16 === 0) ? .043 : 0) : 0
    const value = Math.min(255, Math.round(255 * (.92 + weft + grain * (woven ? .125 : .047))))
    diffuse.set([value, value, value, 255], i * 4)
    pbr.set([255 * (.5 + .055 * grain + weft), 255 * (rough + .04 * grain), metal * 255, 255], i * 4)
  }
  function texture(bytes: Uint8Array) {
    const tex = new DataTexture(bytes, width, height)
    tex.channel = 1
    tex.magFilter = LinearFilter
    tex.minFilter = LinearMipmapLinearFilter
    tex.generateMipmaps = true
    tex.needsUpdate = true
    return tex
  }
  const details = texture(pbr)
  const material = finish.clone()
  material.name = 'Meridian / wet weather clothing'
  material.map = texture(diffuse)
  material.roughness = material.metalness = 1
  material.roughnessMap = material.metalnessMap = material.bumpMap = details
  material.bumpScale = .00026
  material.emissiveIntensity = .56
  return material
}
const crewFinish = wardrobe()

const origin: Point = [0, 0, 0]
const unit: Point = [1, 1, 1]
const block = new BoxGeometry()
const round = new SphereGeometry(1, 10, 7)
const smallRound = new SphereGeometry(1, 7, 5)
const vertical = new Vector3(0, 1, 0)

type Pivot = { at: Point, parent: number }
type Blend = { joint: number, weight: (y: number) => number }
type Sample = { point: Vector3, tint: Color, weight: number }
export type Model = { geometry: BufferGeometry, joints: Pivot[] }

/** Build weighted parts in the shared rest pose. Vertex paint avoids material groups. */
export class Outfit {
  private positions: number[] = []
  private normals: number[] = []
  private colors: number[] = []
  private uvs: number[] = []
  private surfaceUV: number[] = []
  constructor(private readonly textiles?: ReadonlyMap<number, number>) {}
  private indices: number[] = []
  private weights: number[] = []
  private bones: number[] = []
  private joints: Pivot[] = [{ at: [0, 0, 0], parent: -1 }]
  joint = 0

  pivot(at: Point, parent = 0) {
    this.joint = this.joints.push({ at, parent }) - 1
    return this.joint
  }

  append(shape: BufferGeometry, paint: Paint, at: Point = origin, size: Point = unit,
    rotation: Point | Quaternion = origin, blend?: Blend) {
    const quat = rotation instanceof Quaternion ? rotation : new Quaternion().setFromEuler(new Euler(...rotation))
    const matrix = new Matrix4().compose(new Vector3(...at), quat, new Vector3(...size))
    const normalMatrix = new Matrix3().getNormalMatrix(matrix)
    const color = new Color(typeof paint === 'number' ? paint : paint[0])
    const u = ((typeof paint === 'number' ? 0 : paint[1]) + 0.5) / 8
    const base = this.positions.length / 3
    const v = new Vector3()
    const { position, normal, uv } = shape.attributes
    const tile = this.textiles?.get(typeof paint === 'number' ? paint : paint[0]) ?? canvas
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(matrix)
      this.positions.push(v.x, v.y, v.z)
      const weight = blend ? blend.weight(v.y) : 0
      v.fromBufferAttribute(normal, i).applyNormalMatrix(normalMatrix)
      this.normals.push(v.x, v.y, v.z)
      this.colors.push(color.r, color.g, color.b)
      this.uvs.push(u, 0.5)
      if (this.textiles) {
        const texU = Math.min(1, Math.max(0, uv?.getX(i) ?? .5))
        const texV = Math.min(1, Math.max(0, uv?.getY(i) ?? .5))
        this.surfaceUV.push(((tile & 3) + .043 + .914 * texU) / 4, ((tile >> 2) + .043 + .914 * texV) / 2)
      }
      this.bones.push(this.joint, blend?.joint ?? 0, 0, 0)
      this.weights.push(1 - weight, weight, 0, 0)
    }
    if (shape.index) {
      for (const i of shape.index.array) this.indices.push(i + base)
    } else {
      for (let i = 0; i < position.count; i++) this.indices.push(i + base)
    }
  }

  box(at: Point, size: Point, paint: Paint, rotation?: Point) {
    this.append(block, paint, at, size, rotation)
  }

  oval(at: Point, radii: Point, paint: Paint, rotation?: Point, fine = false) {
    this.append(fine ? round : smallRound, paint, at, radii, rotation)
  }

  tube(a: Point, b: Point, r1: number, r2: number, paint: Paint, sides = 8) {
    const dir = new Vector3(...b).sub(new Vector3(...a))
    const length = dir.length()
    const rotation = new Quaternion().setFromUnitVectors(vertical, dir.normalize())
    const center: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
    this.append(new CylinderGeometry(r2, r1, length, sides), paint, center, unit, rotation)
  }

  ring(at: Point, radius: number, width: number, paint: Paint, rotation?: Point, scale: Point = unit, segments = 20, arc = Math.PI * 2) {
    this.append(new TorusGeometry(radius, width, 5, segments, arc), paint, at, scale, rotation)
  }

  // Offset sections along the limb and rake the front or side of each seam.
  loft(x: number, z: number, rings: [y: number, rx: number, rz: number, dz?: number, dx?: number,
    frontRise?: number, sideRise?: number][], paint: Paint,
    sides = 12, open = false, blend?: Blend) {
    const coords: number[] = []
    const tex: number[] = []
    const indices: number[] = []
    for (const [y, rx, rz, dz = 0, dx = 0, frontRise = 0, sideRise = 0] of rings) {
      for (let k = 0; k < sides; k++) {
        const theta = k / sides * 2 * Math.PI
        const s = Math.sin(theta), c = Math.cos(theta)
        coords.push(x + dx + rx * s, y + frontRise * c + sideRise * s, z + dz + rz * c)
        if (this.textiles) tex.push((k / sides + .5) % 1, (y - rings[0][0]) / (rings[rings.length - 1][0] - rings[0][0]))
      }
    }
    for (let j = 0; j < rings.length - 1; j++) {
      for (let i = 0; i < sides; i++) {
        const a = j * sides + i
        const b = j * sides + (i + 1) % sides
        indices.push(a, b, a + sides, b, b + sides, a + sides)
      }
    }
    const last = (rings.length - 1) * sides
    if (!open) for (let i = 1; i < sides - 1; i++) indices.push(0, i + 1, i, last, last + i, last + i + 1)
    const shape = new BufferGeometry()
    shape.setAttribute('position', new BufferAttribute(new Float32Array(coords), 3))
    if (this.textiles) shape.setAttribute('uv', new Float32BufferAttribute(tex, 2))
    shape.setIndex(indices)
    shape.computeVertexNormals()
    this.append(shape, paint, origin, unit, origin, blend)
  }

  // A single skin surface wraps around the head. Contours share normals,
  // pigmentation and jaw weights all the way across the cheek.
  portrait(rows: Sample[][], jaw: number) {
    const base = this.positions.length / 3, count = rows[0].length, last = rows.length - 1
    const across = new Vector3(), along = new Vector3(), normal = new Vector3()
    for (const [j, row] of rows.entries()) {
      for (const [i, { point, tint, weight }] of row.entries()) {
        const next = (i + 1) % count
        across.subVectors(row[next].point, row[(i + count - 1) % count].point)
        along.subVectors(rows[Math.min(last, j + 1)][i].point, rows[Math.max(0, j - 1)][i].point)
        normal.crossVectors(across, along).normalize()
        this.positions.push(point.x, point.y, point.z)
        this.normals.push(normal.x, normal.y, normal.z)
        this.colors.push(tint.r, tint.g, tint.b)
        this.uvs.push(.5 / 8, .5)
        this.surfaceUV.push((.5 + 4.2 * point.x) / 4, (1.5 + 3.6 * (point.y - 1.599)) / 2)
        this.bones.push(this.joint, jaw, 0, 0)
        this.weights.push(1 - weight, weight, 0, 0)
        if (j === last) continue
        const a = base + j * count + i, b = base + j * count + next
        this.indices.push(a, b, a + count, b, b + count, a + count)
      }
    }
    const top = base + last * count
    for (let i = 1; i < count - 1; i++) {
      this.indices.push(base, base + i + 1, base + i, top, top + i, top + i + 1)
    }
  }

  finish(): Model {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uvs, 2))
    if (this.textiles) geometry.setAttribute('uv1', new Float32BufferAttribute(this.surfaceUV, 2))
    geometry.setAttribute('skinIndex', new Uint16BufferAttribute(this.bones, 4))
    geometry.setAttribute('skinWeight', new Float32BufferAttribute(this.weights, 4))
    geometry.setIndex(this.indices)
    geometry.computeBoundingSphere()
    return { geometry, joints: this.joints }
  }
}

export function rig(model: Model) {
  const mesh = new SkinnedMesh(model.geometry, model.geometry.hasAttribute('uv1') ? crewFinish : finish)
  const bones: Bone[] = []
  for (const { at, parent } of model.joints) {
    const bone = new Bone()
    bone.position.set(...at)
    if (parent >= 0) {
      const center = model.joints[parent].at
      bone.position.x -= center[0]
      bone.position.y -= center[1]
      bone.position.z -= center[2]
      bones[parent].add(bone)
    } else mesh.add(bone)
    bones.push(bone)
  }
  mesh.bind(new Skeleton(bones))
  // Account for swung arms and feet without CPU reskinning for bounds each frame.
  mesh.boundingSphere = model.geometry.boundingSphere!.clone()
  mesh.boundingSphere.radius += 0.45
  return { mesh, bones }
}
