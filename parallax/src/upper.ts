import type { World } from './world'
import { Kit } from './upperKit'
import { Boards } from './upperSigns'
import { buildObservatory } from './upperObservatory'
import { buildTransit } from './upperTransit'
import { buildGardens } from './upperGardens'
import { buildSignals } from './upperSignals'
import { buildDeck } from './upperDeck'

// Tangible counterparts to "Two horizons" and "Homeward", offset one metre
// from the memory markers so the reads remain reachable from every route.
function keepsake(k: Kit, x: number, y: number, z: number, music: boolean) {
  k.w.solid(x, z, 0.72, 0.9, y, y + 1.18)
  k.contact(x, y + 0.07, z, 0.68, 0.69)
  k.drum(x, y + 0.09, z, 0.21, 0.36, 0.18, 'navy')
  k.drum(x, y + 0.61, z, 0.054, 0.095, 0.98, 'brass')
  k.block(x, y + 1.1, z, 0.73, 0.084, 0.92, 'wood')
  k.block(x, y + 1.157, z, 0.62, 0.022, 0.8, 'lamp')
  k.block(x + (music ? 0.31 : -0.31), y + 1.18, z, 0.039, 0.048, 0.4, 'brass')
  if (music) {
    for (const off of [-0.144, 0.104]) {
      for (let i = 0; i < 5; i++) {
        k.block(x + off + i * 0.028, y + 1.172, z, 0.006, 0.004, 0.68, 'navy')
      }
      for (let i = 0; i < 7; i++) {
        const note = x + off + 0.028 * (0.82 + 1.51 * Math.sin(i * 1.93 + off * 11))
        const time = z - 0.29 + i * 0.089
        k.drum(note, y + 1.179, time, 0.019, 0.019, 0.006, 'shadow', 8)
        k.block(note + 0.049, y + 1.18, time + 0.015, 0.098, 0.006, 0.008, 'shadow')
      }
    }
  } else {
    k.drum(x, y + 1.172, z, 0.148, 0.148, 0.007, 'clay', 24)
    const ellipse = k.ring(x, y + 1.184, z, 0.321, 0.009, 'navy', 32)
    ellipse.scale.x = 0.26
    ellipse.rotation.set(Math.PI / 2, -0.48, 0, 'YXZ')
    for (const off of [-1, 1]) {
      k.stone(x + off * 0.147, y + 1.188, z - off * 0.28, 0.025, 0.011, 0.055, 'teal').rotation.y = -0.52
    }
  }
}

export function buildUpper(w: World) {
  const kit = new Kit(w)
  const boards = new Boards(kit)
  buildDeck(kit, boards)
  buildObservatory(kit, boards)
  buildTransit(kit, boards)
  buildGardens(kit, boards)
  buildSignals(kit)
  keepsake(kit, 53, 12, -48, false)
  keepsake(kit, 91, 8, -61, true)
  kit.finishContacts()
  boards.finish()
}
