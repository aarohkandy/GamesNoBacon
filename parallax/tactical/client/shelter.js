import { bakeLightField } from './light-bake.js'
import { lightField, lightMaterials } from './light-field.js'

const fields = new Map()

// The static geometry is identical across rounds. Keep one texture per arena
// and attach it to each renderer's materials before shader prewarming.
export function createShelter(mapId) {
  if (!fields.has(mapId)) fields.set(mapId, lightField(bakeLightField(mapId)))
  return lightMaterials(fields.get(mapId))
}
