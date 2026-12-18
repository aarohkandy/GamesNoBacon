// Golden hour on the waterfront. The direction here matches the disc in
// the sky and the glitter path on the bay. Keep the full boardwalk shadowed.
export const sunset = [-87, 24.64, -109]

export function bayLighting(scene, key, hemi, rim) {
  scene.fog.color.setHex(0xe0bfa7)
  scene.fog.density = .00307
  scene.background.setHex(0x95afc9)
  scene.environmentIntensity = .66
  key.position.set(...sunset).multiplyScalar(1.52)
  key.color.setHex(0xffd198)
  key.intensity = 4.8
  const camera = key.shadow.camera
  Object.assign(camera, { left:-144, right:163, top:104, bottom:-49, near:2, far:423 })
  camera.updateProjectionMatrix()
  key.shadow.radius = 1.25
  hemi.color.setHex(0xc7ddff)
  hemi.groundColor.setHex(0xcdb199)
  hemi.intensity = 1.65
  rim.color.setHex(0xffe6cd)
  rim.intensity = .58
}

export function bayPreview(camera, time) {
  // A slow dolly from the launch basin toward the wheelhouse. Keep the
  // bridge tower and the ferry stack visible to the right of the menu.
  const t = .5-.5*Math.cos(time*.112)
  camera.position.set(18-9*t+2.3*Math.sin(time*.112),10-3.1*t,-77-12.8*t)
  camera.lookAt(-34-3*t,3+2.5*t,-111+4*t)
}
