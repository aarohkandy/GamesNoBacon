// Golden hour on the waterfront. The direction here matches the disc in
// the sky and the glitter path on the bay. Keep the full boardwalk shadowed.
export const sunset = [-87, 24.64, -109]

export function bayLighting(scene, key, hemi, rim) {
  scene.fog.color.setHex(0xe7c2a7)
  scene.fog.density = .00342
  scene.background.setHex(0x95afc9)
  scene.environmentIntensity = .66
  key.position.set(...sunset).multiplyScalar(1.52)
  key.color.setHex(0xffd198)
  key.intensity = 4.8
  const camera = key.shadow.camera
  Object.assign(camera, { left:-135, right:78, top:53, bottom:-49, near:2, far:350 })
  camera.updateProjectionMatrix()
  key.shadow.radius = 1.25
  hemi.color.setHex(0xc7ddff)
  hemi.groundColor.setHex(0xcdb199)
  hemi.intensity = 1.65
  rim.color.setHex(0xffe6cd)
  rim.intensity = .58
}

export function bayPreview(camera, time) {
  const pan = Math.sin(time*.061)
  camera.position.set(-34.3+pan*2.5, 4.51+Math.cos(time*.09)*.25, -10.4+pan*1.34)
  camera.lookAt(-55, 6.5, -43)
}
