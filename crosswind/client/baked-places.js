// Path-traced contact shade per place (kit/bake, maps in public/light/<set>/). The game keeps all its own light;
// the bake only takes light away where little arrives. Switch a place off with `on: false`; ?bake=0 switches all off.
// shade: on sky and bounce light. direct: on lamps' and key's diffuse. After a geometry change: bake.py crosswind <set>.
import { applyBake, loadBake } from './baked.js'

export const PLACES = {
  storm: { on: true, set: 'blackwater', shade: .8, direct: .35 },
  cape: { on: true, set: 'cape', shade: .75, direct: .25 },
  ridge: { on: true, set: 'ridge', shade: .8, direct: .35 }
}

const off = () => typeof location === 'undefined' || new URLSearchParams(location.search).get('bake') === '0'

/** Ask for a place's files early, so that they arrive while it is built. */
export const fetchPlace = map => !off() && PLACES[map]?.on ? loadBake(`/light/${PLACES[map].set}/`) : null

/** After materialsReady() and before anything is compiled. Patches the scene's own materials: no extra program. */
export async function shadePlace(scene, map, renderer, files = fetchPlace(map)) {
  if (!files) return
  const place = PLACES[map]
  const bake = await applyBake({ group: scene, inPlace: true }, `/light/${place.set}/`, renderer, files)
    .catch(error => void console.warn('no baked light', error))
  if (!bake) return
  bake.strength.shade.value = place.shade
  bake.strength.direct.value = place.direct
  globalThis.__shade = bake // strengths live in the console; scripts compare with and without
}
