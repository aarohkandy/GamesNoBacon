import * as THREE from 'three'
import { domeFragment, domeVertex, seaFragment, seaVertex } from './skyShaders'
import { createRanges } from './skyRange'
import { airTraffic } from './skyFerry'
import { harborSun } from './daylight'
export { applyDaylight } from './daylight'

/** Shared repeatable noise, no external sky textures or network requests. */
function makeWeather() {
  let seed = 972131
  const bytes = new Uint8Array(256 * 256 * 2)
  for (let i = 0; i < bytes.length; i++) {
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    bytes[i] = seed & 255
  }
  const texture = new THREE.DataTexture(bytes, 256, 256, THREE.RGFormat)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

export function createAtmosphere(scene: THREE.Scene) {
  const weather = makeWeather()
  const uniforms = { clockTime: { value: 0 }, weather: { value: weather }, sun: { value: harborSun } }
  const dome = new THREE.Mesh(new THREE.BoxGeometry(2,2,2), new THREE.ShaderMaterial({
    uniforms, vertexShader: domeVertex, fragmentShader: domeFragment,
    depthWrite: false, side: THREE.BackSide,
  }))
  dome.frustumCulled = false
  dome.name = 'Planet Eos'
  dome.renderOrder = 30

  const sea = new THREE.Mesh(new THREE.PlaneGeometry(1800,1800,64,64), new THREE.ShaderMaterial({
    uniforms, vertexShader: seaVertex, fragmentShader: seaFragment,
  }))
  sea.rotation.x = -Math.PI/2
  sea.position.y = -1.3
  sea.name = 'Western Sound'
  sea.renderOrder = 4
  const ranges = createRanges(weather)
  scene.add(dome, sea, ranges)
  const moveFerries = airTraffic(scene)

  return (t: number, camera: THREE.Camera) => {
    uniforms.clockTime.value = t
    moveFerries(t)
    ranges.position.set(camera.position.x * .69, 0, camera.position.z * .69)
  }
}
