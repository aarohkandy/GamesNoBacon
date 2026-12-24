import * as THREE from 'three'
import type { World } from './world'
import { foliageAtlas } from './districtFoliageArt'

const tau = Math.PI * 2
const golden = 2.39996323
const V = THREE.Vector3
type Point = THREE.Vector3
type Species = 'maple' | 'pine' | 'herbs'

function offset(p: Point, a: number, radius: number, rise: number) {
  return new V(p.x + Math.sin(a) * radius, p.y + rise, p.z + Math.cos(a) * radius)
}

// Branches share their rings at the bends. The narrow, irregular facets run
// the length of the bark instead of forming a row of capped cylinders.
function timber(w: World, x: number, z: number) {
  const pos: number[] = [], colors: number[] = [], index: number[] = []
  const bark = new THREE.Color(0x694334)
  function limb(path: Point[], radii: number[], sides = 5) {
    let side = new V(1, 0, 0)
    for (let i = 0; i < path.length; i++) {
      const dir = path[Math.min(path.length - 1, i + 1)].clone().sub(path[Math.max(0, i - 1)]).normalize()
      if (Math.abs(dir.dot(side)) > 0.95) side.set(0, 0, 1)
      const up = new V().crossVectors(dir, side).normalize()
      side = new V().crossVectors(up, dir)
      const base = pos.length / 3
      for (let j = 0; j < sides; j++) {
        const a = j / sides * tau
        const grain = Math.sin(27.6 * j + path[0].x * 9 + path[0].z)
        const r = radii[i] * (1 + grain * 0.085)
        const p = path[i].clone().addScaledVector(side, r * Math.cos(a)).addScaledVector(up, r * Math.sin(a))
        pos.push(p.x - x, p.y, p.z - z)
        const light = (0.84 + 0.27 * grain) * (i === 0 ? 0.67 : 1)
        colors.push(bark.r * light, bark.g * light, bark.b * light)
        if (i) {
          const j0 = base + j, j1 = base + (j + 1) % sides
          index.push(j0 - sides, j1 - sides, j0, j1 - sides, j1, j0)
        }
      }
    }
  }
  function finish() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    g.setIndex(index)
    g.computeVertexNormals()
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true }))
    mesh.position.set(x, 0, z)
    w.static.add(mesh)
  }
  return { limb, finish }
}

/** A single depth-writing batch for every planter. Light is baked from the
 * branch interior to the sunlit tips so two-sided leaves stay translucent in
 * appearance without sorting, extra light passes, or CPU updates per tree. */
export function districtFoliage(w: World) {
  const pos: number[] = [], colors: number[] = [], uv: number[] = [], index: number[] = [], flex: number[] = []
  let seed = 137
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647

  function spray(start: Point, angle: number, pitch: number, roll: number, width: number,
    length: number, arch: number, tile: number, color: number, light: number) {
    const u = Math.sin(angle), v = Math.cos(angle), s = Math.sin(pitch), c = Math.cos(pitch)
    const a = new V(v, 0, -u).multiplyScalar(Math.cos(roll))
      .addScaledVector(new V(-u * s, c, -v * s), Math.sin(roll))
    const tint = new THREE.Color(color).multiplyScalar(light)
    const rows = arch ? 2 : 1
    for (let i = 0; i <= rows; i++) {
      const t = i / rows
      const centre = offset(start, angle, length * c * t, length * s * t + 4 * arch * t * (1 - t))
      const base = pos.length / 3
      for (const side of [-1, 1]) {
        const p = centre.clone().addScaledVector(a, side * width * 0.5)
        pos.push(p.x, p.y, p.z)
        const intensity = tile >= 14 ? 1 : 0.49 + t * 0.79 + side * 0.056
        colors.push(tint.r * intensity, tint.g * intensity, tint.b * intensity)
        uv.push((tile % 4 + (side < 0 ? 0.006 : 0.994)) / 4, (Math.floor(tile / 4) + 0.006 + t * 0.988) / 4)
        flex.push(tile >= 14 ? 0 : t * Math.min(length, 1.25))
      }
      if (i) index.push(base - 2, base, base + 1, base - 2, base + 1, base - 1)
    }
  }

  function maple(root: Point, wood: ReturnType<typeof timber>) {
    const h = 3.49 + 0.72 * rnd()
    const rotation = tau * rnd()
    const stem = [root, offset(root, rotation, 0.09, 0.42), offset(root, rotation, 0.15, 1.05),
      offset(root, rotation + 2.3, 0.13, 1.74), offset(root, rotation + 3.3, 0.36, 2.52),
      offset(root, rotation + 4.1, 0.24, h - 0.1), offset(root, rotation + 4.9, 0.28, h + 0.77)]
    wood.limb(stem, [0.263, 0.17, 0.14, 0.115, 0.088, 0.047, 0.009], 10)
    // The lower, wider boughs carry wine-red, pendulous sprays. New growth
    // catches the amber light higher up and on the seaward side of each tree.
    const warm = rnd() > 0.47 || root.x === -10.46
    const palette = warm ? [0x9b2936, 0xce3922, 0xfc5d24, 0xff952c, 0xffc157]
      : [0x85223c, 0xb52837, 0xe03c24, 0xfc6022, 0xffa238]
    for (let i = 0; i < 11; i++) {
      const t = i / 10
      const a = rotation + i * golden + 0.43 * rnd()
      const r = (1.47 + 0.51 * rnd()) * (1 - 0.62 * t * t)
      const start = stem[2 + Math.floor(t * 3)]
      const reach = h - 0.16 + t * 1.63 + 0.42 * (rnd() - 0.5)
      const elbow = offset(root, a - 0.18, 0.39 * r, reach - 0.82 - root.y)
      const joint = offset(root, a + 0.15, 0.68 * r, reach - 0.29 - root.y)
      wood.limb([start, elbow, joint], [0.082 - 0.043 * t, 0.052 - 0.023 * t, 0.03], 6)
      for (let j = -1; j <= 1; j++) {
        const bearing = a + j * (0.38 + 0.23 * rnd())
        const tip = offset(root, bearing, r * (0.87 + 0.22 * rnd()), reach - root.y + 0.32 * (rnd() - 0.5))
        const bend = joint.clone().lerp(tip, 0.51)
        bend.y += 0.13 + 0.17 * rnd()
        wood.limb([joint, bend, tip], [0.031, 0.019, 0.004])
        const sun = (-Math.sin(bearing) - Math.cos(bearing)) * 0.13
        for (let k = 0; k < 6; k++) {
          const outward = k < 4
          const yaw = bearing + (outward ? (k - 1.5) * 0.82 : k * 2.3) + (rnd() - 0.5) * 0.5
          const pitch = outward ? -0.62 + 0.88 * rnd() + 0.18 * t : 0.22 + 0.78 * rnd()
          const roll = (rnd() - 0.5) * 2.45
          const length = 0.69 + rnd() * 0.53
          const shade = THREE.MathUtils.clamp(Math.floor(t * 2.3 + rnd() * 2 + (outward ? 0.62 : -0.3) + sun), 0, 4)
          spray(outward ? tip : bend, yaw, pitch, roll, 0.85 + 0.4 * rnd(), length,
            0.08 + 0.14 * rnd(), Math.floor(rnd() * 6), palette[shade], 0.96 + t * 0.64 + sun + 0.32 * rnd())
        }
      }
    }
  }

  function cedar(root: Point, wood: ReturnType<typeof timber>) {
    // Keep the two ornamental trees below the Public Market lettering.
    const ornamental = root.z > 5 && root.z < 7
    const h = ornamental ? 3.2 + 0.48 * rnd() : 5.3 + 1.97 * rnd()
    const bearing = rnd() * tau
    const top = offset(root, bearing, h * 0.026, h - root.y)
    wood.limb([root, root.clone().lerp(top, 0.48), top], [0.031 * h, 0.017 * h, 0.007], 9)
    const palette = [0x164a4b, 0x1c625b, 0x267568, 0x438979, 0x74ac90]
    for (let i = 0; i < 10; i++) {
      const tier = i / 10
      const count = 9 - Math.floor(tier * 4)
      const trunk = root.clone().lerp(top, 0.22 + tier * 0.8)
      for (let j = 0; j < count; j++) {
        const a = bearing + i * golden + tau * j / count + 0.34 * rnd()
        const reach = (0.19 + 0.063 * rnd()) * h * Math.pow(1 - tier, 0.78)
        const joint = offset(trunk, a, reach * 0.49, reach * (0.15 * rnd() - 0.13))
        const tip = offset(trunk, a, reach * 0.85, reach * (0.05 + 0.22 * rnd()))
        wood.limb([trunk, joint, tip], [0.03, 0.016, 0.004], 4)
        for (let k = 0; k < 4; k++) {
          const angle = a + (k - 1.5) * 0.49 + 0.23 * rnd()
          const outer = k === 1 || k === 2
          const pitch = (outer ? 0.12 : -0.48) + 0.46 * rnd() + 0.39 * tier
          const shade = Math.floor(tier * 2.4 + 2.07 * rnd() + (outer ? 0.34 : 0))
          spray(outer ? joint : trunk, angle, pitch, (rnd() - 0.5) * 1.98,
            reach * 0.85, reach * (0.63 + 0.36 * rnd()), reach * 0.12,
            6 + Math.floor(4 * rnd()), palette[shade], 0.91 + 0.67 * tier + rnd() * 0.47)
        }
      }
    }
    for (let j = 0; j < 6; j++) {
      spray(root.clone().lerp(top, 0.92), j * golden, 1.05 + rnd() * 0.48, 0.3, h * 0.083,
        h * 0.131, 0, 6 + j % 4, palette[3 + j % 2], 1.44)
    }
  }

  function plant(x: number, z: number, species: Species) {
    seed = Math.abs(Math.round(100 * x) * 113 + Math.round(100 * z) * 11327) + 1
    const root = new V(x, 0.753, z)
    if (species !== 'herbs') {
      const wood = timber(w, x, z)
      if (species === 'maple') maple(root, wood)
      else cedar(root, wood)
      wood.finish()
    }
    const palette = [0x335a43, 0x468057, 0x86a455, 0xb6c76d]
    for (let i = 0; i < 16; i++) {
      const a = i * golden
      const start = offset(root, a, species === 'herbs' ? 0.63 * rnd() : 0.24 + 0.39 * rnd(), 0)
      for (let j = 0; j < 4; j++) {
        spray(start, a + (j - 1.5) * 1.3, rnd() * 1.49 - 0.08, rnd() * 1.86 - 0.93,
          0.28 + rnd() * 0.23, 0.38 + 0.27 * rnd(), 0.11, 10 + j % 3, palette[j], 1.26)
      }
      if (species === 'herbs') {
        spray(start, a, 1.11 + rnd() * 0.44, 0.1, 0.29, 0.68 + rnd() * 0.18, 0, 13, i % 2 ? 0xff5c41 : 0xffcb5c, 1.42)
      }
    }
  }

  function fallen(x: number, z: number, angle: number, length: number, color: number) {
    const p = offset(new V(x, 0.022 + 0.006 * rnd(), z), angle, -length * 0.5, 0)
    spray(p, angle, 0, 0, length, length, 0.012, 14 + Math.floor(rnd() * 2), color, 1.14)
  }

  function finish() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setAttribute('flex', new THREE.Float32BufferAttribute(flex, 1))
    g.setIndex(index)
    const material = new THREE.MeshBasicMaterial({
      vertexColors: true, map: foliageAtlas(), side: THREE.DoubleSide, alphaTest: 0.29,
    })
    const clock = { value: 0 }
    material.onBeforeCompile = shader => {
      shader.uniforms.quayTime = clock
      shader.vertexShader = 'attribute float flex; uniform float quayTime;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', `#include <begin_vertex>
        float swell = sin(quayTime * 1.47 + position.x * 0.6 + position.z * 0.45);
        float flutter = sin(quayTime * 3.3 + position.y * 4.5 + position.z * 2.5);
        transformed.xz += flex * vec2(0.036 * swell + 0.012 * flutter, 0.019 * swell);
        transformed.y += flex * 0.019 * flutter;`)
    }
    const mesh = new THREE.Mesh(g, material)
    mesh.name = 'Waterfront / maple and cedar sprays'
    mesh.castShadow = true
    w.scene.add(mesh)
    w.animate(time => { clock.value = time })
  }

  return { plant, fallen, finish }
}
