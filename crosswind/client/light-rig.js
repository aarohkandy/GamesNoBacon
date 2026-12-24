// The lights the renderer used to set itself: the key, sky and hand lights, the back light on
// people, the first-person rig's day and shade, shadow timing and the flash of a shot.
import * as THREE from 'three'
import { visible } from '../shared/physics.js'
import { stillShadows } from './still-shadows.js'
import { createFlashGate } from './flash.js'

const { damp } = THREE.MathUtils

// Blackwater and Cape Solis take their ambient light from probes baked inside the place (gi.js), which
// walls and arches shade. The environment map is left to reflections: its diffuse light reaches into
// every corner alike. Three has no switch for that, so the chunk is told.
function reflectionsOnly() {
  const chunk = THREE.ShaderChunk.lights_fragment_end
  if (!chunk.startsWith('iblOff')) THREE.ShaderChunk.lights_fragment_end =
    `#if defined( RE_IndirectSpecular ) // iblOff
      iblIrradiance = vec3(0.);
    #endif
    ` + chunk
}

// Three runs the whole specular sum for every lamp on every pixel, lit or not, and a night's spare lamps
// and the spots are black almost everywhere. Black adds nothing to the picture, so leave before the sum.
function skipBlackLamps() {
  const chunk = THREE.ShaderChunk.lights_physical_pars_fragment
  THREE.ShaderChunk.lights_physical_pars_fragment = chunk.replace(/void RE_Direct_Physical\([^)]*\) \{/,
    '$&\n\tif ( directLight.color == vec3( 0.0 ) ) return;')
}

// The valley as steel and glass see it: sky, a low sun, the dark ring of trees with its lit windows,
// snow underfoot. A stored picture for reflections, not a drawing of the scene: drawing it at load
// made every material link a second time, five seconds of the loading screen.
function valleyPicture() {
  const width = 128, height = 64, data = new Uint16Array(width * height * 4)
  const sun = new THREE.Vector3(-37, 39, 24).normalize(), half = THREE.DataUtils.toHalfFloat
  let i = 0
  for (let y = 0; y < height; y++) {
    const elevation = Math.PI * ((y + .5) / height - .5), h = Math.sin(elevation), radius = Math.cos(elevation)
    for (let x = 0; x < width; x++) {
      const angle = 2 * Math.PI * ((x + .5) / width - .5)
      const glow = Math.max(0, radius * Math.cos(angle) * sun.x + h * sun.y + radius * Math.sin(angle) * sun.z)
      const flare = 4 * glow ** 300 + .5 * glow ** 10
      let colour
      if (h < -.04) colour = [.34, .42, .56]
      else if (h < .2 + .06 * Math.sin(7 * angle)) {
        const window = h > .02 && h < .09 && Math.sin(19 * angle) > .8
        colour = window ? [1.6, .82, .3] : [.07, .09, .12]
      } else {
        const low = Math.exp(-6 * h)
        colour = [.22 + .34 * low, .34 + .28 * low, .62 + .12 * low]
      }
      data.set([half(colour[0] + flare), half(colour[1] + .8 * flare), half(colour[2] + .55 * flare), half(1)], i)
      i += 4
    }
  }
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.HalfFloatType)
  texture.name = 'Frostline / valley'
  texture.mapping = THREE.EquirectangularReflectionMapping
  texture.colorSpace = THREE.LinearSRGBColorSpace
  texture.magFilter = texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

// scene is the street, overlay the first-person rig drawn over it.
export function createLightRig({ renderer, scene, overlay, storm, alpine }) {
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  const key = new THREE.DirectionalLight(alpine ? 0xffddb4 : 0xfff1d6, alpine ? 2.48 : 2.15)
  if (alpine) key.position.set(-37, 39, 24)
  else key.position.set(40, 64, 26)
  key.castShadow = true
  Object.assign(key.shadow.camera, { left: -51, right: 51, top: 51, bottom: -51, near: 1, far: 165 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias = -.00016
  key.shadow.normalBias = .028
  key.shadow.radius = 1.55
  const hemi = new THREE.HemisphereLight(alpine ? 0xc4d9ff : 0xe2f2ff, alpine ? 0x9ea9bb : 0xdec1a6, 1.75)
  scene.add(key, key.target)
  const fill = new THREE.DirectionalLight(0xfff5de, 2)
  fill.position.set(-3, 6, 3)
  overlay.add(fill)
  // Frostline keeps the sky fill for its own light to set (ridge-light.js). No map has a fill on the
  // hands: every map's light comes from where it comes from on the wall beside them.
  if (alpine) scene.add(hemi)
  reflectionsOnly()
  skipBlackLamps()
  let district, perMap = null, shadowAt = -1, openSky = 1

  return {
    key, hemi, fill,
    // A map's own colours and strengths (configureCapeLighting, configureRidgeLighting).
    configure(map) { perMap = map(scene, overlay, key, hemi, renderer) ?? null },
    // Warm window bands and blue snow in the visor and anodized equipment (Frostline).
    probe() {
      scene.environment = overlay.environment = valleyPicture()
      scene.environmentIntensity = .18
      overlay.environmentIntensity = .72
    },
    // Once the map stands: what people are lit by.
    complete(staged) { district = staged },
    // Called once everything a match draws has been built. Blackwater redraws only what moves into
    // the shadow map; Cape's materials take the sky here, before they are compiled.
    still(movers) {
      if (storm) stillShadows(renderer, key, movers)
      perMap?.patch()
    },
    // A body: the district's lamps, or the map's sky light.
    person(group) {
      district?.rim?.(group)
      perMap?.light(group)
    },
    // A thing lying in the street takes the same.
    street(group) {
      district?.rim?.(group)
      perMap?.light(group)
    },
    shadowSize(size) {
      key.shadow.mapSize.set(size, size)
      if (key.shadow.map) {
        key.shadow.map.dispose()
        key.shadow.map = null
      }
      renderer.shadowMap.needsUpdate = true
    },
    // The mirror and the shadow map never share a frame unless the shadow is long overdue.
    shadows(time, quality, mirrored) {
      perMap?.frame()
      if (time < shadowAt || (mirrored && time < shadowAt + .05)) return
      renderer.shadowMap.needsUpdate = true
      shadowAt = time + (quality === 'low' ? .095 : quality === 'medium' ? .045 : .018)
    },
    // The first-person rig, as the camera stands now. The hands stand in the street itself: the same
    // sky, lamps and key as the wall beside them, dark in the dark and warm under a lamp.
    update(camera, dt, _flash) {
      const pos = camera.position
      const lit = visible(pos.x, pos.z, pos.x + key.position.x, pos.z + key.position.z, pos.y, pos.y + key.position.y)
      openSky = damp(openSky, lit ? 1 : 0, 9, dt)
      const hands = overlay.children.find(o => /** @type {any} */ (o).isCamera)
      hands.position.copy(camera.position)
      hands.quaternion.copy(camera.quaternion)
      fill.position.copy(key.position)
      fill.color.copy(key.color)
      fill.intensity = key.intensity * openSky
    }
  }
}

// The flash of a shot lights the street for one frame: walls and setts some nine metres round jump
// warm, then a weak tail, gone on the fourth frame. A flat falloff (0.5), so that reaching the far
// wall does not burn what stands beside the gun; deep orange, so that nothing turns white.
const FLASH = [1, .22, .07]
export function createGunlight(host) {
  const light = new THREE.PointLight(new THREE.Color(1, .34, .06), 0, 11, .5)
  light.name = 'Gunfire light'
  host.add(light)
  let frame = FLASH.length, peak = 0
  const gate = createFlashGate()
  return {
    fire(position, strength) {
      if (!gate(performance.now() / 1000)) return
      light.position.copy(position)
      frame = 0
      peak = strength * .9
    },
    // Counted in frames, not seconds: the peak is one picture at any frame rate.
    update(_dt) {
      light.intensity = peak * (FLASH[frame] ?? 0)
      frame++
    },
    dispose: () => light.removeFromParent()
  }
}
