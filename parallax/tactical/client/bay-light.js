// Golden hour on the waterfront. The direction here matches the disc in
// the sky and the glitter path on the bay. Keep the full boardwalk shadowed.
export const sunset = [-87, 31, -109]

export function bayLighting(scene, key, hemi, rim) {
  scene.fog.color.setHex(0xe7c2a7)
  scene.fog.density = .0032
  scene.background.setHex(0x95afc9)
  scene.environmentIntensity = .48
  key.position.set(...sunset)
  key.color.setHex(0xffd198)
  key.intensity = 4.8
  const camera = key.shadow.camera
  Object.assign(camera, { left:-76, right:76, top:52, bottom:-49, near:1, far:240 })
  camera.updateProjectionMatrix()
  key.shadow.radius = 1.25
  hemi.color.setHex(0xc7ddff)
  hemi.groundColor.setHex(0xd3a68c)
  hemi.intensity = 1.29
  rim.color.setHex(0xffe6cd)
  rim.intensity = .39
}

export function bayPreview(camera, time) {
  const pan = Math.sin(time*.061)
  camera.position.set(-34.3+pan*2.5, 4.51+Math.cos(time*.09)*.25, -10.4+pan*1.34)
  camera.lookAt(-55, 6.5, -43)
}
