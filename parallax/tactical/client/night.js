// Sky, fog, environment and sun/moon fill for an arena. render.js calls this once.
import * as THREE from 'three'
import { powerSites } from '../shared/power.js'
import { textured } from './blackout-textures.js'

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

// Aphelion's emergency circuit: five hooded sodium lamps and nothing else.
// ponytail: unshadowed (fragment samplers are nearly spent); bake them like blackout-light.js if leaks show.
const emergency = [[3.15,3.7,21.9], [-23.25,3.4,18.6], [-2.9,3.4,-13.25], [-22.35,4.7,-17.4], [23,4.7,-18.9]]
function sodiumLamps(scene) {
  const glass = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 2.3, .45) })
  const hood = new THREE.MeshStandardMaterial({ color: 0x0c0b0a, roughness: .5, metalness: .6 })
  const bulbShape = new THREE.BoxGeometry(.34, .09, .16), hoodShape = new THREE.BoxGeometry(.46, .1, .28)
  for (const [x,y,z] of emergency) {
    const lamp = new THREE.PointLight(0xff9a45, 44, 16, 1.8)
    lamp.position.set(x, y - .2, z)
    const bulb = new THREE.Mesh(bulbShape, glass), cap = new THREE.Mesh(hoodShape, hood)
    bulb.position.set(x, y, z)
    cap.position.set(x, y + .09, z)
    bulb.name = cap.name = 'Emergency lamp'
    scene.add(lamp, bulb, cap)
  }
}

const shipRoots = ['Arena scenery', 'Aphelion / launch deck', 'Tern /', 'Shortwave /', powerSites.cape.name]
const offRoots = ['Aphelion / fuel transfer', 'Kestrel /', 'Swift 07 /']
const dead = new WeakSet()
const starts = (node, names) => names.some(name => node.name.startsWith(name))

// The deck keeps its wet shader; paint goes grey and worn iron scans break up the plate.
function darkDeck(material) {
  const before = material.onBeforeCompile
  const { map, roughnessMap } = textured('iron')
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    Object.assign(shader.uniforms, { ironColor: { value: map }, ironRough: { value: roughnessMap } })
    shader.fragmentShader = 'uniform sampler2D ironColor, ironRough;\n' + shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      {
        vec3 scan = texture2D(ironColor, floorXZ/2.6).rgb;
        float grey = dot(diffuseColor.rgb, vec3(.21,.72,.07));
        diffuseColor.rgb = vec3(grey)*.55*mix(vec3(1.), scan*4., .75);
        roughnessFactor = clamp(roughnessFactor*mix(.5, 1.5, texture2D(ironRough, floorXZ/2.6).g), .08, 1.);
      }
      #include <normal_fragment_maps>`)
  }
  material.customProgramCacheKey = () => 'blackout-deck'
  material.needsUpdate = true
}

// Power out on the finished ship: no self-lit surface, no blue paint, wet dark steel.
// Runs on the built scene, so geometry and collision are exactly the 5v5 ship.
export function blackoutShip(scene) {
  for (const root of [...scene.children]) {
    if (starts(root, offRoots)) { root.removeFromParent(); continue }
    if (!starts(root, shipRoots)) continue
    root.traverse(node => {
      const colour = node.geometry?.attributes.color
      if (colour && !dead.has(colour)) {
        dead.add(colour)
        for (let i = 0; i < colour.count; i++) {
          const r = colour.getX(i), g = colour.getY(i), b = colour.getZ(i)
          if (b <= r) continue
          const grey = r*.21 + g*.72 + b*.07
          colour.setXYZ(i, grey, grey*.97, grey*.93)
        }
        colour.needsUpdate = true
      }
      for (const material of [node.material].flat()) {
        if (!material || dead.has(material)) continue
        dead.add(material)
        if (!material.isMeshStandardMaterial) { material.visible = false; continue }
        material.emissive.set(0)
        if (root.name === 'Aphelion / launch deck') darkDeck(material)
        else if (!material.transparent && !material.alphaTest) {
          const { map, normalMap, roughnessMap } = textured('iron')
          Object.assign(material, { map, normalMap, roughnessMap, metalnessMap: null, emissiveMap: null, metalness: .55, roughness: .62 })
          material.normalScale.set(1, 1)
          material.color.setScalar(2.2)
          material.needsUpdate = true
        } else material.color.multiplyScalar(.45)
      }
    })
  }
  scene.userData.blackout = true
}

export function setNight(scene, renderer, city) {
  renderer.toneMappingExposure = city ? 1.4 : 1.25
  scene.background = new THREE.Color(city ? 0x0d131f : 0x000000)
  scene.fog = new THREE.FogExp2(city ? 0x141c2a : 0x000000, city ? .016 : .035)
  scene.environment = nightImage(renderer)
  scene.environmentIntensity = city ? 1.25 : .7
  // City: cloud glow from above, weak enough that the lamps own the street.
  // Ship: a trace of the same, so silhouettes survive between lamps.
  const key = new THREE.DirectionalLight(city ? 0x9db4e6 : 0xa8a6a6, city ? .7 : .14)
  key.position.set(-47, 78, 33)
  key.castShadow = true
  Object.assign(key.shadow.camera, { left: -51, right: 51, top: 56, bottom: -56, near: 1, far: 202 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias = -.00016
  key.shadow.normalBias = .028
  key.shadow.radius = 1.55
  const hemi = new THREE.HemisphereLight(city ? 0x7a92c6 : 0x8a8a90, city ? 0x3a2e26 : 0x241a12, city ? 1.15 : .22)
  scene.add(key, key.target, hemi)
  if (city) {
    const rim = new THREE.DirectionalLight(0x6f8fc4, .38)
    rim.position.set(36, 17, 38)
    scene.add(rim)
  } else sodiumLamps(scene)
  return { key }
}
