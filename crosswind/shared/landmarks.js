// What stands over each night: one huge thing with a name. PLACES.md decides; the scene picks it by
// the day alone, so this list only says in data what is there. Collision and bots never read it.

// The map of each night, Monday to Sunday.
export const NIGHT_MAPS = Object.freeze(['storm', 'storm', 'storm', 'cape', 'cape', 'ridge', 'storm'])

// What stands on each night, Monday to Sunday.
export const NIGHTS = Object.freeze([
  ['searchlight'],
  ['tram-9'],
  ['balloon'],
  ['flares'],
  ['boat-hung'],
  ['troop-train'],
  ['fallen-face', 'wall-boarded']
].map(ids => Object.freeze(ids)))

// A quick match has no week behind it.
export const QUICK_LANDMARKS = Object.freeze({ storm: Object.freeze(['big-banner']), cape: Object.freeze(['red-eight']), ridge: Object.freeze(['mail-plane']) })

// One row each. A thing belongs to its own night (`from` -1), except the hole tram No. 9 left
// in the station on Tuesday, boarded on Sunday.
const LEFT = Object.freeze({ 'wall-boarded': 1 })
export const LANDMARKS = Object.freeze(NIGHTS.flatMap((ids, night) =>
  ids.map(id => Object.freeze({ id, map: NIGHT_MAPS[night], from: LEFT[id] ?? -1 }))))

const KNOWN = new Set([...NIGHTS.flat(), ...Object.values(QUICK_LANDMARKS).flat()])
export const knownLandmark = id => KNOWN.has(id)

/** The ids standing on night `index`. */
export const landmarksFor = (save, index = save.match) => [...NIGHTS[index] ?? []]
