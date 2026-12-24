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

// Where a person is first looking: at the thing over the night, from the side he starts on.
// look: [yaw, pitch, start]. Yaw 0 is north, positive turns left (west); pitch stays at or
// under .09 so the ground ahead is in view. `start` is which of the side's five starts he
// takes when the first cannot see it. Bots keep their own. The map's owner tunes these.
export const LOOKS = Object.freeze({
  searchlight: { a: [0, .05] },
  'tram-9': { b: [1.48, .09, 3], first: { b: [1.48, .18, 3] } },
  balloon: { a: [-.04, .09] },
  flares: { b: [2.85, .09, 3] },
  // Low enough on the first look that what lies on the quay is in view under the boat.
  'boat-hung': { a: [0, .09], first: { a: [0, .25] } },
  'troop-train': { b: [3.07, .09, 4] },
  'fallen-face': { a: [-.06, .09] },
  'big-banner': { a: [.14, .09], b: [2.69, .09, 3] },
  'red-eight': { a: [1.21, .09, 3], b: [2.26, .09, 1] },
  'mail-plane': { a: [-.3, .09], b: [3.06, .09, 4] }
})
// `first` is used only as the night opens, with the stores open and nobody able to shoot yet.
export const lookFor = (ids, team, round) => {
  const row = LOOKS[ids?.[0]]
  return (round === 1 ? row?.first?.[team] : null) ?? row?.[team] ?? null
}

/** The ids standing on night `index`. */
export const landmarksFor = (save, index = save.match) => [...NIGHTS[index] ?? []]
