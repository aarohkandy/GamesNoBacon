import * as THREE from 'three'
import { District } from './scenery-mesh.js'
import { buildIslands } from './scenery-islands.js'
import { buildAnchorage } from './scenery-boats.js'

export const seaLevel = -6.4
const tau = Math.PI * 2
const v = (x, y, z) => new THREE.Vector3(x, y, z)
const polar = (x, y, z, angle, radius) => v(x + Math.cos(angle) * radius, y, z + Math.sin(angle) * radius)
const cream = 0xffedd1
const limestone = 0xbba688
const rail = 0x304c55
const tile = 0xc96142
const cliff = [0xaca18d, 0xbfa98c, 0x988879, 0xc3ac91, 0xd1b496]
const shutters = [0x476766, 0x405e65, 0x41787d, 0x4e6358]

function lightStation(mesh, random) {
  const x = -48, z = -26.5
  const red = 0xe64e30
  // The red sector of the beacon lines up with the breakwater at Jetty A.
  mesh.post(x, seaLevel - .3, z, 8.8, 5.2, limestone, 7.1, 14)
  mesh.post(x, -1.5, z, 7, 1.4, 0x9c8976, 6.9, 20)
  mesh.post(x, -.1, z, 7.1, .21, cream, 7.1, 20)
  for (let i = 0; i < 30; i++) {
    const p = polar(x, seaLevel + .9, z, i * tau / 30, 7.5 + random() * 1.3)
    mesh.stone(p.x, p.y, p.z, 1.6 + random(), 1.5 + random() * 2.3, 2.4,
      cliff[i % cliff.length], random() - .5)
  }
  mesh.box(-40.5, -.28, z, 9, .44, 2.85, limestone)
  for (const dz of [-1.3, 1.3]) {
    mesh.box(-40.5, .72, z + dz, 9, .09, .09, rail)
    for (let i = 0; i < 6; i++) mesh.post(-44 + i * 1.5, -.1, z + dz, .053, .87, rail)
  }
  mesh.box(x + 2, 1.65, z - 2.65, 5.3, 3.1, 4.15, cream)
  mesh.box(x + 2, 3.29, z - 2.65, 5.65, .22, 4.4, tile)
  mesh.box(x + 4.69, 1.32, z - 2.7, .12, 2.47, 1.18, 0x355962)
  mesh.box(x + 4.79, 2.68, z - 2.7, .32, .1, 1.48, cream)
  mesh.post(x, .1, z, 2.94, .6, 0xc6b89f, 2.87, 24)
  mesh.post(x, .7, z, 2.76, .54, 0x58646a, 2.71, 24)
  for (let i = 0; i < 5; i++) {
    const r = 2.7 - i * .193
    const theta = i % 2 ? .67 : 1.18
    const p = polar(x, 2.6 + 2.69 * i, z, theta, r - .11)
    mesh.box(p.x, p.y, p.z, .107, .87, .41, rail, -theta)
    mesh.box(p.x, p.y - .47, p.z, .24, .087, .57, limestone, -theta)
  }
  mesh.post(x, 14.68, z, 1.77, .78, 0xd9ccb7, 2.52, 24)
  mesh.post(x, 15.46, z, 2.64, .25, rail, 2.64, 24)
  mesh.post(x, 15.71, z, 1.55, .62, red, 1.55, 16)
  mesh.post(x, 16.33, z, 1.48, 2.04, 0x619aa3, 1.48, 16)
  for (let i = 0; i < 20; i++) {
    const a = tau * i / 20
    const p = polar(x, 15.71, z, a, 2.49)
    mesh.post(p.x, p.y, p.z, .036, 1.04, rail)
    for (const h of [16.21, 16.74]) {
      mesh.span(polar(x, h, z, a, 2.49), polar(x, h, z, a + tau / 20, 2.49), .041, rail)
    }
    if (i % 2 === 0) {
      const q = polar(x, 16.33, z, a, 1.5)
      mesh.post(q.x, q.y, q.z, .07, 2.13, rail)
    }
  }
  mesh.post(x, 18.37, z, 1.79, .18, rail, 1.79, 20)
  mesh.post(x, 18.55, z, 1.8, 1.07, red, .43, 20)
  mesh.post(x, 19.62, z, .46, .2, rail)
  mesh.post(x, 19.82, z, .064, 1.6, rail)
  mesh.stone(x, 21.44, z, .13, .13, .13, 0xffcc77)
}

function cypress(mesh, x, y, z, size, shade) {
  mesh.post(x, y, z, size * .043, size * .37, 0x665447, size * .031, 5)
  mesh.stone(x, y + size * .44, z, .14 * size, .33 * size, .15 * size, shade)
  mesh.post(x, y + size * .44, z, size * .121, size * .61, shade, 0, 7)
}

// The east side climbs out of the port in stepped, inhabited terraces.
function oldTown(mesh, random, quality) {
  const plaster = [0xffe0be, 0xf3dbb6, 0xeee1ca, 0xeca082, 0xe9b579, 0xe4ceae]
  const trees = [0x405f45, 0x36543f, 0x465b44, 0x42654b]
  for (let i = 0; i < 5; i++) {
    const x = 42 + 10 * i
    for (let j = 0; j < 14; j++) {
      const z = (j - 6.5) * 9
      const y = 1.1 + i * 4.6 + Math.sin(z * .15 + i) * 1.4
      mesh.box(x, (y + seaLevel) / 2, z, 10.05, y - seaLevel, 9.05, cliff[(i + j) % 5])
      mesh.box(x, y, z, 10.2, .35, 9.12, 0x9d9e72)
      if (random() < .24 || i === 0) {
        for (let a = 0; a < 3; a++) {
          cypress(mesh, x + random() * 7 - 2, y, z + random() * 7.9 - 4,
            4.3 + random() * 6.9, trees[(a + i + j) % 4])
        }
        continue
      }
      const width = 5 + random() * 3.7
      const height = 3.5 + random() * 5.6
      const hue = plaster[Math.floor(random() * plaster.length)]
      mesh.box(x, y + height * .5, z, 7.2, height, width, hue)
      mesh.box(x, y + height, z, 7.6, .32, width + .43, j % 3 ? tile : cream)
      mesh.box(x - 2.32, y + height + .64, z - .99, .84, 1.51, .87, hue)
      mesh.box(x - 2.32, y + height + 1.35, z - .99, .94, .21, .97, tile)
      if (quality !== 'low' || i < 3) {
        for (let k = -1; k <= 1; k++) {
          mesh.box(x - 3.64, y + height - 1.6, z + k * width * .326, .14, 1.47, .93, shutters[(j + k + 1) % 4])
          mesh.box(x - 3.7, y + height - .86, z + k * width * .326, .36, .14, 1.22, cream)
        }
      }
    }
  }
}

// The limewashed tower with its red band: rain streaks, green damp at the
// foot and coursed stone showing through, painted once into its own texture.
function daymark(scene, random, size) {
  const map = new Uint8Array(size * size * 4)
  const column = Array.from({ length: size }, () => random())
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const v = y / size, u = x / size
    const band = v > .39 && v < .59
    const course = (y % 14 < 1) || ((x + (Math.floor(y / 14) % 2) * 19) % 38 < 1)
    const streak = Math.max(0, column[x] - .55) * (1 - ((v * 2.3 + column[x] * 7) % 1)) * .55
    const damp = Math.max(0, .16 - v) * 3.4 * (.6 + .4 * column[(x * 3) % size])
    const grain = .93 + .14 * random() - (course ? .1 : 0) - streak - (Math.sin(u * 37 + v * 11) * Math.sin(u * 13 - v * 29) > .72 ? .09 : 0)
    const [r, g, b] = band ? [156, 52, 40] : [212, 205, 188]
    const i = (y * size + x) * 4
    map[i] = r * grain * (1 - damp * .55)
    map[i + 1] = g * grain * (1 - damp * .3)
    map[i + 2] = b * grain * (1 - damp * .6)
    map[i + 3] = 255
  }
  const texture = new THREE.DataTexture(map, size, size)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  const height = 5 * 2.69
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.7 - 5 * .193, 2.7, height, 24, 5, true),
    new THREE.MeshStandardMaterial({ map: texture, roughness: .93 }))
  tower.name = 'Solis / painted daymark'
  tower.position.set(-48, 1.24 + height / 2, -26.5)
  scene.add(tower)
}

export function buildCoast(scene, random, quality) {
  buildIslands(scene, seaLevel, random, quality)
  const village = new District()
  oldTown(village, random, quality)
  village.finish(scene, 'Orchard terraces', false, 0x8a8e98)

  const harbour = new District()
  lightStation(harbour, random)
  daymark(scene, random, quality === 'low' ? 256 : 512)
  // The cliff itself closes the underside of the playable plateau.
  harbour.box(0, seaLevel / 2 - .15, 0, 73.4, -seaLevel, 73.5, limestone)
  for (let i = 0; i < 39; i++) {
    harbour.stone(-37.25 - random(), seaLevel + 1.4, -37 + i * 1.95, random() * 1.71 + 1.56,
      2.4 + random() * 2.3, 2.4, cliff[i % 5], (random() - .5) * .5)
  }
  const boats = buildAnchorage(scene, seaLevel, quality)
  harbour.finish(scene, 'The breakwater', false, 0x8a8e98)
  return time => {
    boats(time)
  }
}
