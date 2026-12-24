// The nine places. Each file has its own mood (light and air) and build(kit); this gathers them.
// For blackout.js (the sky builder's file): `const places = createPlaces(group)` once while building the town,
// then `places.frame(dt, camera.position)` every frame. It adds each place's group, shows the one that is up
// and runs its frame. The ship needs nothing: buildDeckPlaces (night.js) drives it.
// The kit itself is in blackout-places.js, which fills `registry` (this file imports nothing from the game).
import * as southQuay from './south-quay.js'
import * as orchidRow from './orchid-row.js'
import * as needleLane from './needle-lane.js'
import * as northQuay from './north-quay.js'
import * as concourse from './concourse.js'
import * as relayClub from './relay-club.js'
import * as turbine from './turbine.js'
import * as flightDeck from './flight-deck.js'
import * as portMeridian from './port-meridian.js'

/** Order matters: lamps are numbered and steam is keyed by it.
 * @type {Record<string, any>} */
export const ART = {
  'south-quay': southQuay, 'orchid-row': orchidRow, 'needle-lane': needleLane, 'north-quay': northQuay, concourse, 'relay-club': relayClub,
  turbine, 'flight-deck': flightDeck, 'port-meridian': portMeridian,
}
/** Which stop of the place is up (setLampStop). A place with `moods` (one per stop) reads it. */
export const at = { stop: 0 }
/** @type {Record<string, any>} */
export const MOODS = Object.fromEntries(Object.entries(ART).map(([id, art]) => [id, art.mood || art.moods[0]]))
for (const [id, art] of Object.entries(ART)) {
  const moods = art['mood' + 's']
  if (moods) Object.defineProperty(MOODS, id, { enumerable: true, get: () => moods[Math.min(at.stop, moods.length - 1)] })
}

/** drive is set by blackout-places.js, spot by place-lamp.js.
 * @type {{ drive: ((parent: any, dt: number, eye: any) => void) | null, spot: any }} */
export const registry = { drive: null, spot: null }
export function createPlaces(parent) {
  // In the scene before the first frame, so their shaders are built with everything else.
  registry.drive?.(parent, 0, null)
  return { frame(dt, eye) { registry.drive?.(parent, dt, eye) } }
}
