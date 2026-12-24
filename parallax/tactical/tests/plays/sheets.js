// The wet sheets in Needle Lane: hold a button until it is aside.
import { WET } from '../../client/places-art/needle-lane.js'

export function drive({ stop }) {
  const { x, z } = WET[stop]?.middle || WET[0].middle
  return { at: { x, y: 1.5, z }, fist: true, shield: true }
}
