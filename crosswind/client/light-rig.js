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

// In open daylight a thin line of sky on the shoulders keeps a man from melting into the
// street behind him.
function backlight(level) {
  const done = new WeakSet()
  return body => body.traverse(object => {
    for (const material of [object.material].flat()) {
      if (!material?.isMeshStandardMaterial || done.has(material)) continue
      done.add(material)
      const before = material.onBeforeCompile, key = material.customProgramCacheKey()
      material.onBeforeCompile = (shader, renderer) => {
        before.call(material, shader, renderer)
        shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
          float edgeAway = 1. - saturate(dot(normal, normalize(vViewPosition)));
          outgoingLight += vec3(.55, .66, .82) * ${level.toFixed(3)} * edgeAway * edgeAway * edgeAway * smoothstep(6., 18., length(vViewPosition));
          #include <opaque_fragment>`)
      }
      material.customProgramCacheKey = () => key + 'edge' + level
    }
  })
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
  // Only the Frostline map still has flat sky fill and back light: its light is another hand's.
  const ambient = new THREE.HemisphereLight(0xe5f4ff, 0xe5c5aa, 1.75)
  if (alpine) {
    scene.add(hemi)
    overlay.add(ambient)
  } else reflectionsOnly()
  let rim, daylight, district, edged = null, shadowAt = -1, openSky = 1

  return {
    key, hemi, fill,
    // A map's own colours and strengths (configureCapeLighting, configureRidgeLighting).
    configure(map) { map(scene, overlay, key, hemi, renderer) },
    // Catch the actual warm window bands and blue snow in the visor and
    // anodized equipment. One small probe at load, never a per-frame pass.
    probe(quality) {
      const probe = new THREE.PMREMGenerator(renderer)
      try {
        const radiance = probe.fromScene(scene, 0, .18, 310, {
          size: quality === 'low' ? 64 : 128, position: new THREE.Vector3(-3, 1.65, 25)
        })
        scene.environment = overlay.environment = radiance.texture
        scene.environmentIntensity = .18
        overlay.environmentIntensity = .72
      } finally {
        probe.dispose()
      }
    },
    // Once the map stands: the hand rig's back light, and what people are lit by.
    complete(staged) {
      district = staged
      if (!alpine) return
      rim = new THREE.DirectionalLight(0xc4e1ff, .68)
      rim.position.set(-4, 2.8, -3.6)
      overlay.add(rim)
      daylight = { key: fill.intensity, ambient: 1.43 }
      edged = backlight(.3)
    },
    // Blackwater redraws only what moves into the shadow map.
    still(movers) { if (storm) stillShadows(renderer, key, movers) },
    // A body: the district's lamps and back light, or the daylight edge.
    person(group) {
      district?.rim?.(group)
      edged?.(group)
    },
    // A thing lying in the street takes the district's lamps.
    street(group) { district?.rim?.(group) },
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
      if (time < shadowAt || (mirrored && time < shadowAt + .05)) return
      renderer.shadowMap.needsUpdate = true
      shadowAt = time + (quality === 'low' ? .095 : quality === 'medium' ? .045 : .018)
    },
    // The first-person rig, as the camera stands now.
    update(camera, dt, _flash) {
      const pos = camera.position
      const lit = visible(pos.x, pos.z, pos.x + key.position.x, pos.z + key.position.z, pos.y, pos.y + key.position.y)
      openSky = damp(openSky, lit ? 1 : alpine ? .22 : 0, 9, dt)
      if (alpine) {
        // Move the world-space key into the camera-local first-person rig.
        fill.position.copy(key.position).transformDirection(camera.matrixWorldInverse)
        fill.intensity = daylight.key * openSky
        ambient.intensity = daylight.ambient * (.78 + openSky * .22)
        rim.intensity = .36 + .55 * openSky
        overlay.environmentRotation.setFromRotationMatrix(camera.matrixWorldInverse)
        return
      }
      // Elsewhere the hands stand in the street itself: the same probes, lamps and key as the wall
      // beside them, dark in the dark and warm under a lamp.
      const hands = overlay.children.find(o => /** @type {any} */ (o).isCamera)
      hands.position.copy(camera.position)
      hands.quaternion.copy(camera.quaternion)
      fill.position.copy(key.position)
      fill.color.copy(key.color)
      fill.intensity = key.intensity * openSky
    }
  }
}

// The flash of a shot: it lights the shooter's own patch of street and no further.
export function createGunlight(host) {
  const light = new THREE.PointLight(0xffc486, 0, 6, 1.6)
  light.name = 'Gunfire light'
  host.add(light)
  let age = 1, peak = 0
  const gate = createFlashGate()
  return {
    fire(position, strength) {
      if (!gate(performance.now() / 1000)) return
      light.position.copy(position)
      age = 0
      peak = strength
    },
    update(dt) {
      age += dt
      light.intensity = age < 0.11 ? peak * (1 - age / 0.11) : 0
    },
    dispose: () => light.removeFromParent()
  }
}
