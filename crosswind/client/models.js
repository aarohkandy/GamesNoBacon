import { createAthlete } from './avatars.js'
import { setWeatherFinish } from './equipment-surfaces.js'
import { createWorldGun, muzzles } from './weapon-assets.js'

export { createTagger } from './taggers.js'
export { createPeriodView as createViewModel } from './weapon-view.js'

// `team` is the spawn letter; `side`, 'strikers' or 'company', is whose clothes he wears.
export function createAvatar(team, side) {
  // Athletes carry the same 1947 arms as the first-person view.
  const athlete = createAthlete(team, createWorldGun, side)
  let gun, storm
  return {
    ...athlete,
    clipsCamera(camera, viewerTeam, eyeHeight) {
      if (team !== viewerTeam) return false
      const feet = athlete.group.position
      const y = camera.position.y - feet.y
      // Include the helmet and near plane, but not teammates above or below.
      if (y < -camera.near || y > eyeHeight + 0.27 + camera.near) return false
      const x = camera.position.x - feet.x, z = camera.position.z - feet.z
      // A comrade this close is a screenful of sleeve: not drawn.
      return x * x + z * z < 1.2 ** 2
    },
    update(state, dt) {
      athlete.update(state, dt)
      const wet = state.mapId === 'storm'
      if (gun !== state.gun || storm !== wet) {
        athlete.setWet(wet ? 1 : 0)
        storm = wet
        gun = state.gun
        setWeatherFinish(athlete.group, storm)
        periodFlash(athlete.group, gun)
      }
    },
  }
}

// The athlete rig hangs a sport burst on each gun: warm it and seat it on the
// real muzzle.
function periodFlash(root, id) {
  const gun = root.getObjectByName('period/' + id)
  const flash = gun?.getObjectByName('pulseFlash')
  if (!flash) return
  flash.position.set(muzzles[id][0], muzzles[id][1], muzzles[id][2] - 0.02)
  flash.children[0].material.color.setHex(0xffb35a)
}
