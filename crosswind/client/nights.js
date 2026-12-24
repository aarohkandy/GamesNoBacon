// The nights (round2/real/art/crosswind/PLACES.md): every night has one thing in it you can name.
// All of a map's nights are built at load and only made visible, so switching builds, compiles and
// uploads nothing. One file per night in nights/, each with its own row of numbers.
//   render.js:  const nights = buildNights(scene, mapId, quality)   // before warm()
//               nights(time, game)                                  // every frame, after district.update
//   screens:    setNight('Monday' .. 'Sunday' | 'quick')
//   light:      reads night.row, night.pool, night.lamps and night.levels every frame.
// Imports nothing from storm-scene.js, which imports this.
import * as THREE from 'three'
import { streetHeight } from './rainstreet-height.js'
import { boxes as stormSolids } from '../shared/storm.js'
import { boxes as capeSolids } from '../shared/cape.js'
import { boxes as ridgeSolids } from '../shared/ridge.js'
import * as Monday from './nights/Monday.js'
import * as Tuesday from './nights/Tuesday.js'
import * as Wednesday from './nights/Wednesday.js'
import * as Thursday from './nights/Thursday.js'
import * as Friday from './nights/Friday.js'
import * as Saturday from './nights/Saturday.js'
import * as Sunday from './nights/Sunday.js'
import * as Morning from './nights/Morning.js'
import * as quick from './nights/quick.js'
import * as quickCape from './nights/quick-cape.js'
import * as quickRidge from './nights/quick-ridge.js'
import { buildRemembers } from './remembers.js'
import { buildNightThings } from './night-things.js'

const NIGHTS = { Monday, Tuesday, Wednesday, Thursday, Friday, Saturday, Sunday, Morning }
const MAPS = { Monday: 'storm', Tuesday: 'storm', Wednesday: 'storm', Thursday: 'cape', Friday: 'cape', Saturday: 'ridge', Sunday: 'storm', Morning: 'storm' }
const QUICK = { storm: quick, cape: quickCape, ridge: quickRidge }
export const KEYS = [...Object.keys(NIGHTS), 'quick']
const SOLIDS = { storm: stormSolids, cape: capeSolids, ridge: ridgeSolids }

const dice = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647

/** A night must reach every street, not only the one that sees its landmark. These are points on the
 *  walls, or on the gutters, that face open ground, the same on every load: { x, y, z, nx, nz } with n
 *  pointing out of the wall. `boxes` is ctx.boxes. About one point per `every` metres of face, kept
 *  with `chance`; on walls the height is drawn from `height`. */
export function perches(boxes, { height = [3.4, 5], gutters = false, every = 5, chance = 1, seed = 1 } = {}) {
  const rand = dice(seed), points = []
  const solid = (x, y, z) => boxes.some(b => y > b.y && y < b.y + b.h && Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2)
  for (const b of boxes) {
    const top = b.y + b.h
    if (top < 3.9) continue   // kerbs, cover and parapets
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const long = nx ? b.d : b.w, count = Math.max(1, Math.round(long / every))
      for (let i = 0; long >= 1.5 && i < count; i++) {
        const along = ((i + .2 + .6 * rand()) / count - .5) * long, keep = rand() < chance, share = rand()
        const x = b.x + (nx ? nx * b.w / 2 : along), z = b.z + (nz ? nz * b.d / 2 : along)
        const y = gutters ? top : height[0] + share * (Math.min(height[1], top - .3) - height[0])
        if (!keep || y < b.y || Math.abs(x) > 35.5 || Math.abs(z) > 35.5) continue
        // A gutter has nothing above it; a wall face has nothing in front of it.
        if (solid(x + nx * .4, gutters ? top - .3 : y, z + nz * .4) || gutters && solid(x - nx * .2, top + .3, z - nz * .2)) continue
        points.push({ x, y, z, nx, nz })
      }
    }
  }
  return points
}

/** One instanced piece on each of those points: one draw however many. Author the piece with its
 *  origin on the wall face and +z out of the wall (hanging pieces go down -y). Decoration only, with
 *  no collision: keep it within 15 cm of the wall, or above 3.2 m, and nothing that looks like cover. */
export function strew(parent, points, geometry, material, { lift = .03, tilt = 0, size = [1, 1], seed = 2 } = {}) {
  const rand = dice(seed), mesh = new THREE.InstancedMesh(geometry, material, points.length), one = new THREE.Object3D()
  points.forEach((p, i) => {
    one.position.set(p.x + p.nx * lift, p.y, p.z + p.nz * lift)
    one.rotation.set(0, Math.atan2(p.nx, p.nz), (rand() - .5) * 2 * tilt, 'YXZ')
    one.scale.setScalar(size[0] + rand() * (size[1] - size[0]))
    one.updateMatrix()
    mesh.setMatrixAt(i, one.matrix)
  })
  mesh.computeBoundingSphere()
  parent.add(mesh)
  return mesh
}

/** The night that is on.
 *  row: see the night's own file; a field left out keeps today's value. rain is 0 (dry) to 1.6.
 *  pool: the only lights a night may use. A spot with userData.beam above 0 gets a visible beam (light draws it). */
export const night = {
  key: 'quick',
  row: /** @type {Record<string, any>} */ ({}),
  pool: /** @type {{ spot1: THREE.SpotLight, spot2: THREE.SpotLight, point: THREE.PointLight } | null} */ (null),
  // Small lamps for the lamp grid: { x, y, z, color, dir, inner, outer, radius, soft, mark }.
  lamps: /** @type {any[]} */ ([]),
  levels: /** @type {Record<string, number>} */ ({}),
  addLamps(list) { this.lamps.push(...list) },
  level(mark, value) { this.levels[mark] = value }
}

// ?night=Monday holds one night whatever the screens say: for pictures.
const held = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('night')
let built = null, map = null, wanted = held || 'quick'

function apply() {
  night.key = wanted
  if (!built) return
  night.key = MAPS[wanted] === map ? wanted : 'quick'
  built.current = built.nights[night.key]
  for (const [key, one] of Object.entries(built.nights)) {
    one.group.visible = key === night.key
    one.shown?.(key === night.key)   // for what a night changes outside its own group
  }
  // Lights are never added, removed or hidden: that would recompile every material. Unused is 0.
  for (const light of Object.values(night.pool)) light.intensity = 0
  night.pool.spot1.userData.beam = night.pool.spot2.userData.beam = 0
  night.row = built.current.row ?? {}
}

export function setNight(key) {
  wanted = held || (KEYS.includes(key) ? key : 'quick')
  apply()
}

function lightPool(scene) {
  const spot = name => {
    const light = new THREE.SpotLight(0xffffff, 0, 80, .2, .5, 2)
    light.name = name
    light.userData.beam = 0
    scene.add(light, light.target)
    return light
  }
  const point = new THREE.PointLight(0xffffff, 0, 10, 2)
  point.name = 'Night point'
  scene.add(point)
  return { spot1: spot('Night spot 1'), spot2: spot('Night spot 2'), point }
}

// A soft additive card (haze, smoke, steam, glare). Faces +z.
function card(width, height, { color = 0xffffff, opacity = .2, texture = null, fog = true } = {}) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({
    color, opacity, map: texture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog, side: THREE.DoubleSide }))
  mesh.renderOrder = 3
  return mesh
}
// An open cone for haze that is not a pool light's beam. Its tip is at the origin and it runs along
// +z, so lookAt() aims it.
function cone(length, near, far, options = {}) {
  const geometry = new THREE.CylinderGeometry(far, near, length, 32, 1, true).translate(0, length / 2, 0).rotateX(Math.PI / 2)
  const mesh = new THREE.Mesh(geometry, card(1, 1, options).material)
  mesh.renderOrder = 3
  return mesh
}

/** Builds every night of this map and returns update(time, game). Once per renderer, before warm(). */
export function buildNights(scene, mapName, quality = 'medium') {
  map = mapName
  night.pool = lightPool(scene)
  night.lamps.length = 0
  const nights = {}
  const b = { ground: map === 'storm' ? streetHeight : () => 0, find: name => scene.getObjectByName(name) }
  for (const key of KEYS) {
    const module = key === 'quick' ? QUICK[map] : NIGHTS[key]
    if (!module || key !== 'quick' && MAPS[key] !== map) continue
    const made = module.build({ scene, map, quality, b, lights: night.pool, row: module.row, night, card, cone, boxes: SOLIDS[map] })
    made.group.name = 'Night / ' + key
    scene.add(made.group)
    nights[key] = { group: made.group, update: made.update, shown: made.shown, row: module.row }
  }
  built = { nights, current: null }
  apply()
  const remember = buildRemembers(scene, map)   // what last night left (remembers.js)
  const things = buildNightThings(scene, map, b.ground)
  return (time, game) => {
    built.current.update?.(time, game)
    things(time, game)
    remember(time, game && night.key)   // not on the title: the camera stands where it hangs
  }
}
