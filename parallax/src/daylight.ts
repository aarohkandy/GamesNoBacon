import * as THREE from 'three'

// This angle puts the sun just above the observation wheel from Arrival Plaza.
// One vector drives the physical shadows, water, sky and metal reflections.
export const harborSun = new THREE.Vector3(-.71, .405, -1).normalize()

// A small linear HDR panorama built once per scene. The renderer prefilters
// this on first use, so all the brushed rails share the same roughness levels.
function harborProbe() {
  const width = 256, height = 128, pixel = THREE.DataUtils.toHalfFloat
  const data = new Uint16Array(width * height * 4)
  const giant = new THREE.Vector3(-.166, .365, -.916).normalize()
  for (let j = 0; j < height; j++) {
    const altitude = ((j+.5)/height-.5)*Math.PI
    const y = Math.sin(altitude), level = Math.cos(altitude)
    const air = Math.max(y, 0), haze = Math.exp(-Math.abs(y)*5.8)
    for (let i = 0; i < width; i++) {
      const angle = ((i+.5)/width-.5)*2*Math.PI
      const x = Math.cos(angle)*level, z = Math.sin(angle)*level
      const forward = Math.max(0, x*harborSun.x + y*harborSun.y + z*harborSun.z)
      const planet = Math.max(0, x*giant.x + y*giant.y + z*giant.z) ** 81
      const sun = 26 * forward**968 + 2 * forward**43
      // Cool overhead skylight and a broken band of lit facades on the water.
      const roof = .03 + .088*(.5+.5*Math.sin(Math.floor(i/4)*37.392))
      const block = y >= 0 && y < roof
      const strip = block && (i+3*j)%13<2 ? .84 : 0
      const bounce = block ? .058 : y < 0 ? .087 : .19 + .07*(1-air)
      const mist = block ? 0 : haze * (y < 0 ? .09 : .39)
      const k = (j*width+i)*4
      data[k] = pixel(bounce + .82*mist + sun + .16*planet + strip)
      data[k+1] = pixel(bounce + .102*air + .79*mist + .699*sun + .29*planet + .61*strip)
      data[k+2] = pixel(bounce + .29*air + .84*mist + .368*sun + .57*planet + .38*strip)
      data[k+3] = pixel(1)
    }
  }
  const texture = new THREE.DataTexture(data,width,height,THREE.RGBAFormat,THREE.HalfFloatType)
  texture.name = 'Western Sound / morning radiance'
  texture.colorSpace = THREE.LinearSRGBColorSpace
  texture.mapping = THREE.EquirectangularReflectionMapping
  texture.wrapS = THREE.RepeatWrapping
  texture.minFilter = texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

export function applyDaylight(scene: THREE.Scene, sun: THREE.DirectionalLight,
  fill: THREE.HemisphereLight, rim: THREE.DirectionalLight) {
  scene.background = new THREE.Color(0xc1d3e2)
  scene.fog = new THREE.FogExp2(0xb1c4d8, .00445)
  scene.environment ??= harborProbe()
  scene.environmentIntensity = .47
  sun.position.copy(sun.target.position).addScaledVector(harborSun, 188)
  sun.color.setHex(0xffd6a4)
  sun.intensity = 4.35
  fill.color.setHex(0xc7ddff)
  fill.groundColor.setHex(0xbdac9e)
  fill.intensity = 1.11
  rim.color.setHex(0xa1d3ff)
  rim.intensity = .69
  rim.position.set(48, 30, 57)
}
