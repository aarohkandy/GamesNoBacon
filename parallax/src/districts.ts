import type { World } from './world'
import { streets } from './districtStreet'
import { kit } from './districtKit'
import { depots, northGate, tideTower } from './districtBlocks'
import { archive, market } from './districtHalls'

export function buildDistricts(world: World) {
  const district = kit(world)
  market(district)
  archive(district)
  tideTower(district)
  depots(district)
  northGate(district)
  streets(district)
  district.finish()
}
