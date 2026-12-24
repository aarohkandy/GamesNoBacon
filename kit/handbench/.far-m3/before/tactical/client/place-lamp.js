// The one shadow lamp a place may move and colour (PLACES.md S2). There from load on both maps and never
// removed, so the number of lights in every shader stays the same; 0 where a place does not use it.
//   const lamp = createPlaceLamp(sceneOrRootGroup)    once per map, never inside a group that gets hidden
//   lamp.show(mood | null, { woken })                 when lampState.version changes
//   lamp.frame(dt)                                    every frame
// mood.spot = { at:[x,y,z], to:[x,y,z], colour, intensity, angle = 1.1, penumbra = .6, distance = 40, decay = 1.5 }
// mood.litSpot: the same once the place's lamp is lit (optional).
import * as T from 'three'
import { lampState } from './blackout-light.js'
import { registry } from './places-art/index.js'

export function createPlaceLamp(scene) {
  const light = new T.SpotLight(0xffffff, 0, 40, 1.1, .6, 1.5)
  light.name = 'Place lamp'
  light.castShadow = true
  light.shadow.mapSize.set(1024, 1024)
  light.shadow.camera.near = .3
  light.shadow.bias = -.0004
  light.shadow.normalBias = .03
  // Drawn once at load (so no shadow shader waits), then only while it burns.
  light.shadow.autoUpdate = false
  light.shadow.needsUpdate = true
  light.position.set(0, 6, 0)
  scene.add(light, light.target)
  registry.spot = light
  return {
    light,
    show(mood, { woken = false } = {}) {
      const s = !lampState.dark && ((woken && mood?.litSpot) || mood?.spot)
      light.intensity = s ? s.intensity : 0
      light.shadow.autoUpdate = light.intensity > 0
      if (!s) return
      light.position.fromArray(s.at)
      light.target.position.fromArray(s.to)
      light.target.updateMatrixWorld()
      light.color.set(s.colour)
      light.angle = s.angle ?? 1.1
      light.penumbra = s.penumbra ?? .6
      light.distance = s.distance ?? 40
      light.decay = s.decay ?? 1.5
      light.shadow.needsUpdate = true
    },
    // A place's own frame may flicker or swing the lamp (state.spot); the shadow follows while it burns.
    frame() { light.shadow.autoUpdate = light.intensity > 0 },
  }
}
