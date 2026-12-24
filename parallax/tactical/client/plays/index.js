// Every situation, and where each one stands. See README.md. campaign.js asks playFor() on arriving at a stop.
import * as band from './band.js'
import * as dark from './dark.js'
import * as empty from './empty.js'
import * as gangway from './gangway.js'
import * as glass from './glass.js'
import * as lure from './lure.js'
import * as road from './road.js'
import * as sheets from './sheets.js'
import * as sides from './sides.js'
import * as sleepers from './sleepers.js'
import * as stay from './stay.js'
import * as talk from './talk.js'
import * as wind from './wind.js'

export const KINDS = /** @type {Record<string, any>} */ ({ band, dark, empty, gangway, glass, lure, road, sheets, sides, sleepers, stay, talk, wind })

// `at` is one entry or a list; `use` borrows another kind's create().
const spots = () => Object.entries(KINDS).flatMap(([kind, m]) => [m.at || []].flat().map(at => ({ ...at, kind: at.use || kind })))

/** The situation at this stop (0 = the first), or null: then it is the fight in places.js, as ever. */
export function playFor(place, stop) {
  const at = spots().find(a => a.place === place && a.stop === stop)
  return at ? { kind: at.kind, at, create: KINDS[at.kind].create } : null
}
/** False when a situation has taken this place's lamp deed away (`deed: false`). */
export const keepsDeed = place => !spots().some(a => a.place === place && a.deed === false)
/** Lines a situation adds after this place's choice: { give, pass }. */
export const choiceLines = place => spots().find(a => a.place === place && a.choice)?.choice
