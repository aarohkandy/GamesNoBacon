// Path-traced contact shade per place (kit/bake, maps in public/light/<set>/).
// To switch a place on: `python3 kit/bake/bake.py crosswind <set>`, copy bake.json, uv.bin and ao.webp there, on: true.
// Blackwater and Frostline are off: judged blind (Dec 24), nobody could tell them from no bake.
// shade: on sky and bounce light. direct: on lamps' and key's diffuse. After a geometry change: bake again.
import { applyBake, loadBake } from './baked.js'

export const PLACES = {
  storm: { on: false, set: 'blackwater', shade: .8, direct: .35 },
  cape: { on: true, set: 'cape', shade: .8, direct: .4 },
  ridge: { on: false, set: 'ridge', shade: 1, direct: .55 }
}

/** Ask for a place's files early, so that they arrive while it is built. */
export const fetchPlace = map => PLACES[map].on ? loadBake(`/light/${PLACES[map].set}/`) : null

/** After materialsReady() and before anything is compiled. */
export async function shadePlace(scene, map, files = fetchPlace(map)) {
  if (files) await applyBake(scene, files, PLACES[map].shade, PLACES[map].direct)
    .catch(error => void console.warn('no baked light', error))
}
