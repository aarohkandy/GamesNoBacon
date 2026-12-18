import { ridgeExplore } from './ridge-explore.js'
import { capeExplore } from './cape-explore.js'
import { quadExplore } from './quad-explore.js'
import { bayExplore } from './bay-explore.js'
import * as quad from './quad.js'
import * as bay from './bay.js'
import * as cape from './cape.js'
import * as ridge from './ridge.js'

// The two shutters retract together, connecting the covered Arcade to Relay
// alley. z and x are centre coordinates, y is the base as in the static boxes.
export const relayShutter = Object.freeze({ x: 26.25, y: 0, z: 11.2, w: 5.5, h: 2.85, d: 3.2 })
export function isShutterOpen(id, power) {
  return id === 'ridge' && power?.used === true
}

// The collision grid and bot graph are cached by boxes and nav identity.
// Build exactly one alternate layout so interleaved LAN rooms can select it
// independently, without mutating the original district or rebuilding per tick.
function openArcade() {
  const { x, z, w, h, d } = relayShutter
  const lodge = ridge.boxes.find(b => b.kind === 'lodge' && b.x === x && b.w === w && Math.abs(b.z - z) < b.d / 2)
  if (!lodge || lodge.h <= h || lodge.d / 2 <= Math.abs(lodge.z - z) + d / 2) {
    throw new Error('Relay shutter must fit inside the Arcade lodge')
  }
  const section = (start, end) => ({ ...lodge, z: (start + end) / 2, d: end - start })
  const cut = [
    section(lodge.z - lodge.d / 2, z - d / 2),
    section(z + d / 2, lodge.z + lodge.d / 2),
    { ...lodge, z, d, y: h, h: lodge.h - h }
  ]
  return {
    ...ridge,
    boxes: ridge.boxes.flatMap(b => b === lodge ? cut : b),
    nav: [...ridge.nav, { x: 21.5, z }, { x, z }, { x: 31, z }]
  }
}

const openRidge = openArcade()
// Each browser renders one arena. The server updates the current bindings
// synchronously at the start of each room's independent simulation tick.
const maps = { cape, ridge, bay, quad }
export let mapId = 'cape'
export let { boxes, bounds, sites, spawns, nav, callouts } = cape
export function activateMap(id, power = null) {
  if (!Object.hasOwn(maps, id)) throw new RangeError('Unknown arena: ' + id)
  const map = isShutterOpen(id, power) ? openRidge : maps[id]
  if (boxes === map.boxes) return
  mapId = id
  boxes = map.boxes
  bounds = map.bounds
  sites = map.sites
  spawns = map.spawns
  nav = map.nav
  callouts = map.callouts
}

if (typeof window !== 'undefined') {
  const requested = new URLSearchParams(window.location.search).get('arena')
  if (requested && Object.hasOwn(maps, requested)) activateMap(requested)
}

// Only local Explore sessions use these outer districts. Competitive play
// restores the original geometry and keeps the same routes on every client.
export function activateExplore(id) {
  activateMap(id)
  const area = {cape:capeExplore, ridge:ridgeExplore, bay:bayExplore, quad:quadExplore}[id]
  boxes = area.boxes
  bounds = area.bounds
  callouts = area.callouts
}
