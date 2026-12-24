// The dark places: midtones up in the final pass (frame.js), and everybody stands in a light (crew-body.js).
export const midGamma = { value: 1 } // gamma below middle grey; 1 = off
export const stand = { value: 0 } // 0..1
const DARK = ['needle-lane', 'orchid-row', 'flight-deck']
export function tonesFor(place) {
  const dark = DARK.includes(place)
  midGamma.value = dark ? 1.15 : 1
  stand.value = dark ? 1 : 0
}
