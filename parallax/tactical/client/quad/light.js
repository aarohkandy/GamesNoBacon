export const sun = [-62,25,-128]
export function campusLighting(scene,key,hemi,rim) {
  scene.fog.color.setHex(0xd8c6b5)
  scene.fog.density=.0049
  scene.background.setHex(0x94badf)
  scene.environmentIntensity=.48
  key.position.set(...sun)
  key.color.setHex(0xffcf98)
  key.intensity=4.27
  Object.assign(key.shadow.camera, {left:-81,right:81,top:74,bottom:-63,near:1,far:263})
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.radius=1.15
  hemi.color.setHex(0xc2dcff)
  hemi.groundColor.setHex(0xd7b6a5)
  hemi.intensity=1.51
  rim.position.set(-38,48,96)
  rim.color.setHex(0xfff0db)
  rim.intensity=1.29
}
export function campusPreview(camera,t){
  const sweep=Math.sin(t*.068)
  camera.position.set(-2.1+1.1*sweep,1.68+.16*Math.cos(t*.09),24.2-1.8*sweep)
  camera.lookAt(-6,7,-8)
}
