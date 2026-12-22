// Sky, fog, environment and sun/moon fill for an arena. render.js calls this once.
import * as THREE from 'three'
import { imageLight } from './lighting.js'

// The only reflections left in a blacked out city: a cool overcast dome, a
// brighter patch of cloud and a few distant sodium lamps.
function nightImage(renderer) {
  const stage = new THREE.Scene()
  const dome = new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; void main(){
      vec3 r = normalize(d);
      vec3 c = mix(vec3(.028,.034,.046), vec3(.1,.135,.2), smoothstep(-.05,.5,r.y));
      c = mix(vec3(.012,.012,.013), c, smoothstep(-.25,.02,r.y));
      c += vec3(.16,.2,.28)*pow(max(0., dot(r, normalize(vec3(-.35,.5,-.8)))), 6.);
      gl_FragColor = vec4(c, 1.);
    }`
  }))
  stage.add(dome)
  for (const [x, y, z] of [[-12,1.5,-9], [10,2.5,12], [15,1,-5]]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 2.6, .6) }))
    lamp.position.set(x, y, z)
    stage.add(lamp)
  }
  const generator = new THREE.PMREMGenerator(renderer)
  const target = generator.fromScene(stage, .02, .1, 60, { size: 128 })
  stage.traverse(node => { if (node instanceof THREE.Mesh) { node.geometry.dispose(); node.material.dispose() } })
  generator.dispose()
  return target.texture
}

export function setNight(scene, renderer, city) {
  renderer.toneMappingExposure = city ? 1.4 : 1.05
  scene.background = new THREE.Color(city ? 0x0d131f : 0x12253b)
  scene.fog = new THREE.FogExp2(city ? 0x141c2a : 0x294560, city ? .016 : .0084)
  scene.environment = city ? nightImage(renderer) : imageLight(renderer)
  scene.environmentIntensity = city ? 1.25 : .69
  // City: cloud glow from above, weak enough that the lamps own the street.
  const key = new THREE.DirectionalLight(city ? 0x9db4e6 : 0xffdbb2, city ? .7 : 3.45)
  if (city) key.position.set(-47, 78, 33)
  else key.position.set(-64, 45, -78)
  key.castShadow = true
  Object.assign(key.shadow.camera, { left: -51, right: 51, top: 56, bottom: -56, near: 1, far: 202 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias = -.00016
  key.shadow.normalBias = .028
  key.shadow.radius = 1.55
  const hemi = new THREE.HemisphereLight(city ? 0x7a92c6 : 0xc7e8ff, city ? 0x3a2e26 : 0x856953, city ? 1.15 : .91)
  const rim = new THREE.DirectionalLight(city ? 0x6f8fc4 : 0x79c6ff, city ? .38 : .59)
  rim.position.set(36, 17, 38)
  scene.add(key, key.target, hemi, rim)
  return { key }
}
