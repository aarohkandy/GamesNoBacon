// Sky, fog, environment and sun/moon fill for an arena. render.js calls this once.
import * as THREE from 'three'
import { mapId } from '../shared/arena.js'
import { powerSites } from '../shared/power.js'
import { textured } from './blackout-textures.js'
import { lampState } from './blackout-light.js'
import { MOODS } from './blackout-moods.js'
import { buildDeckPlaces } from './blackout-places.js'
import { NOISE } from './meridian-stone.js'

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
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 3.8, 1.7) }))
    lamp.position.set(x, y, z)
    stage.add(lamp)
  }
  const generator = new THREE.PMREMGenerator(renderer)
  const target = generator.fromScene(stage, .02, .1, 60, { size: 128 })
  stage.traverse(node => { if (node instanceof THREE.Mesh) { node.geometry.dispose(); node.material.dispose() } })
  generator.dispose()
  return target.texture
}

// The night over the ship: cloud with the moon behind it, thicker and paler towards the horizon.
const MOON = new THREE.Vector3(-.35, .5, -.8).normalize()
function skyDome(scene) {
  const uniforms = { base: { value: new THREE.Color() }, moon: { value: MOON } }
  const dome = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false, depthTest: false,
    vertexShader: `varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix*vec4(mat3(viewMatrix)*position, 1.); }`,
    fragmentShader: `uniform vec3 base, moon; varying vec3 d;
    ${NOISE}
    void main(){
      vec3 r = normalize(d);
      float up = max(r.y, 0.), near = max(dot(r, moon), 0.);
      // The air near the sea holds what light there is; overhead is nearly empty.
      vec3 c = mix(base*2.6, base*.35, smoothstep(0., .5, up));
      vec2 q = r.xz/(up + .17);
      float body = smoothstep(.36, .74, mFbm(q*1.15)*.72 + mFbm(q*3.9 + 7.)*.28) * smoothstep(.02, .16, up);
      c = mix(c, base*(1.1 + 9.*pow(near, 6.)), body*.85);
      c += vec3(.16, .19, .25)*pow(near, 40.)*(1. - body*.75) + base*3.*pow(near, 5.)*(1. - body);
      c = mix(base*2.6, c, smoothstep(-.02, .13, r.y));
      gl_FragColor = vec4(c, 1.);
    }`
  }))
  dome.name = 'Night sky'
  dome.frustumCulled = false
  dome.renderOrder = -10
  dome.visible = false
  scene.add(dome)
  return { dome, base: uniforms.base.value }
}

// Aphelion on its emergency circuit: caged work lamps where the campaign stops to fight, each
// behind or beside where the crew step out, so floor, walls and a standing body read unlit.
// [x, y, z, warm]  warm 0 = sodium, 1 = tungsten bulkhead
export const emergency = [
  [3.15,3.7,21.9,0], [-23.25,3.4,18.6,0], [6.6,3.3,11.4,1],                        // arrival
  [-26.3,3.4,1.4,0], [-33.4,3.1,-3,1], [-30.6,3.4,7.4,0],                          // turbine walk
  [-26,3.3,-18.1,0], [-31,3.1,-16,1], [-22.35,4.7,-17.4,0],                        // turbine plant
  [-12,3.3,-5.25,0], [-15.8,3.1,-10.2,1],                                          // turbine aisle
  [5.6,3.3,-6.75,0], [-3.35,3.2,-6.5,1], [-2.9,3.4,-13.25,0], [-1.5,2.9,-20.75,1], // flight deck
  [-10.6,3.2,-17.2,0],                                                             // under the stairs
  [23.4,3.2,-4.85,0], [23,3.4,4.5,1], [18,3.7,-6.75,0], [25,3.3,-16.4,1],          // port meridian
  [12.25,3.4,-10.5,0], [12.25,3.2,-15.8,1], [23,4.7,-18.9,0]
]
// Real lights are few and follow the player; every fixture always glows. The count never
// changes (no shader rebuilds) and a lamp reaches zero before its light moves on.
// Every lamp is worked out on every pixel, lit or not. The streets keep the nearest few; the rest are glow and
// baked pools.
const LIT = mapId === 'ridge' ? 5 : 8, POWER = 100


// Condensate falling through each lamp's pool.
function drips(scene, eachFrame) {
  const count = 16, position = [], phase = []
  let seed = 977
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  for (const [x, y, z] of emergency) for (let i = 0; i < count; i++) {
    const dx = (random() - .5) * 2.6, dz = (random() - .5) * 2.6, p = random()
    // Two ends of one short streak.
    for (const tail of [0, 1]) { position.push(x + dx, y - .1, z + dz); phase.push(p, tail) }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('phase', new THREE.Float32BufferAttribute(phase, 2))
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { clock: { value: 0 } },
    vertexShader: `uniform float clock; attribute vec2 phase; varying float glow;
      void main(){
        vec3 p = position;
        float fall = fract(clock*(.34+phase.x*.22) + phase.x*7.);
        float t = fall*sqrt(2.*p.y/9.8);
        p.y -= 4.9*t*t - phase.y*(.02+t*.09);
        glow = (1.-phase.y*.8) * smoothstep(0.,.08,fall) * clamp(1.4 - (position.y-p.y)*.28, .15, 1.);
        gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: 'varying float glow; void main(){ gl_FragColor = vec4(vec3(.5,.3,.13)*glow, 1.); }'
  })
  const lines = new THREE.LineSegments(geometry, material)
  lines.name = 'Emergency lamp / drips'
  lines.frustumCulled = false
  lines.userData.skipDeckReflection = true
  lines.onBeforeRender = (_renderer, _scene, camera) => {
    material.uniforms.clock.value = performance.now() / 1000
    eachFrame(camera)
  }
  scene.add(lines)
}

function sodiumLamps(scene, moon, hemi) {
  const colours = [new THREE.Color(0xffc084), new THREE.Color(0xffd3a0)]
  const glass = [new THREE.MeshBasicMaterial({ color: new THREE.Color(3.5, 2, .9) }), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.3, 1.5) })]
  const iron = new THREE.MeshStandardMaterial({ color: 0x14110e, roughness: .45, metalness: .7 })
  const bulbShape = new THREE.CapsuleGeometry(.055, .22, 4, 10).rotateZ(Math.PI / 2)
  // A half-round tin hood, open underneath, with three wire guards and the conduit it hangs from.
  const hoodShape = new THREE.CylinderGeometry(.13, .13, .48, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2)
  const guard = new THREE.TorusGeometry(.105, .007, 5, 14, Math.PI).rotateZ(Math.PI).rotateY(Math.PI / 2)
  const bar = new THREE.CylinderGeometry(.006, .006, .42, 5).rotateZ(Math.PI / 2)
  const conduit = new THREE.CylinderGeometry(.018, .018, 1.5, 8)
  for (const [x,y,z,warm] of emergency) {
    const fixture = new THREE.Group()
    fixture.name = 'Emergency lamp'
    fixture.position.set(x, y, z)
    const part = (geometry, material, px = 0, py = 0, pz = 0) => {
      const mesh = new THREE.Mesh(geometry, material)
      mesh.position.set(px, py, pz)
      fixture.add(mesh)
    }
    part(hoodShape, iron, 0, .02)
    part(bulbShape, glass[warm], 0, -.03)
    for (const k of [-.15, 0, .15]) part(guard, iron, k, -.01)
    part(bar, iron, 0, -.115)
    part(conduit, iron, 0, .89)
    scene.add(fixture)
  }
  const lights = Array.from({ length: LIT }, () => {
    const light = new THREE.PointLight(0xffc084, 0, 18, 1.6)
    light.name = 'Emergency lamp'
    scene.add(light)
    return light
  })
  const ahead = new THREE.Vector3()
  // The air of the campaign place that is up (blackout-moods.js): sky, fog, fill and the key lamp.
  const calm = { sky: /** @type {any} */ (scene.background).getHex(), fog: scene.fog.color.getHex(), density: /** @type {any} */ (scene.fog).density, hemi: hemi.intensity, moon: moon.intensity }
  let mood = null, seen = -1, built = null
  const sky = skyDome(scene)
  // frame.js draws rain and halos with no background, and this can run inside that pass.
  const backdrop = /** @type {any} */ (scene.background)
  function air(deck) {
    seen = lampState.version
    built = deck
    const next = MOODS[lampState.place]?.map === 'cape' ? MOODS[lampState.place] : null
    deck?.show(next ? lampState.place : null, lampState.woken)
    if (!next && !mood) return
    mood = next
    const lit = lampState.woken
    const tint = mood ? lit ? mood.litSky : mood.sky : calm.sky
    sky.dome.visible = !!mood
    sky.base.set(tint)
    backdrop.set(tint)
    scene.fog.color.set(mood ? tint : calm.fog).multiplyScalar(mood ? 1.7 : 1)
    ;/** @type {any} */ (scene.fog).density = mood?.density ?? calm.density
    hemi.intensity = mood ? lit ? mood.litHemi : mood.hemi : calm.hemi
    moon.intensity = mood ? lit ? mood.litMoon : mood.moon : calm.moon
  }
  function follow(camera) {
    const deck = scene.userData.deck
    if (lampState.version !== seen || deck !== built) air(deck)
    deck?.time(performance.now() / 1000)
    camera.getWorldDirection(ahead)
    const x = camera.position.x + ahead.x * 7, z = camera.position.z + ahead.z * 7
    const order = emergency.map(e => ({ e, d: Math.hypot(e[0] - x, e[2] - z) })).sort((a, b) => a.d - b.d)
    // A place's key lamp takes one of the same few lights, so their number never changes.
    const key = mood?.key, taken = key ? 1 : 0
    const scale = (lampState.woken ? mood?.litDim : mood?.dim) ?? 1
    lights.forEach((light, i) => {
      if (i < taken) {
        light.position.set(key.at[0], key.at[1] - .3, key.at[2])
        light.color.set(lampState.woken ? key.woken : key.colour)
        light.intensity = key.power
        return
      }
      const { e: [px, py, pz, warm], d } = order[i - taken]
      light.position.set(px, py - .3, pz)
      light.color.copy(colours[warm])
      light.intensity = POWER * scale * THREE.MathUtils.clamp((order[LIT - taken].d - d) / 3, 0, 1)
    })
  }
  follow({ position: new THREE.Vector3(0, 1.55, 29), getWorldDirection: v => v.set(0, 0, -1) })
  drips(scene, camera => {
    // The floor's mirror camera draws the same lamps; only the eye above deck steers them.
    if (camera.position.y > 0) follow(camera)
  })
}

const shipRoots = ['Arena scenery', 'Aphelion / launch deck', 'Tern /', 'Shortwave /', powerSites.cape.name]
const offRoots = ['Aphelion / fuel transfer', 'Kestrel /', 'Swift 07 /']
const dead = new WeakSet()
const starts = (node, names) => names.some(name => node.name.startsWith(name))

// The deck keeps its wet shader; paint goes grey and scuffed and worn iron scans break up the plate.
function darkDeck(material) {
  const before = material.onBeforeCompile
  const { map, roughnessMap } = textured('iron')
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    Object.assign(shader.uniforms, { ironColor: { value: map }, ironRough: { value: roughnessMap } })
    shader.fragmentShader = 'uniform sampler2D ironColor, ironRough;\n' + NOISE + shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      {
        vec3 scan = texture2D(ironColor, floorXZ/2.6).rgb;
        float grey = dot(diffuseColor.rgb, vec3(.21,.72,.07));
        // Boots have walked most of the painted markings off.
        float paint = smoothstep(.16,.42,grey);
        grey = mix(grey, .09, paint*smoothstep(.34,.58,mFbm(floorXZ*2.3)));
        grey *= 1. - paint*.35;
        diffuseColor.rgb = vec3(grey)*.55*mix(vec3(1.), scan*4., .75);
        float rust = smoothstep(.55,.78,mFbm(floorXZ*.62+17.));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.045,.017,.007)*(.5+mNoise(floorXZ*23.)), rust*.7);
        // Wet steel plate, not a mirror.
        roughnessFactor = clamp(roughnessFactor*mix(.6, 1.6, texture2D(ironRough, floorXZ/2.6).g) + rust*.3, .34, 1.);
      }
      #include <normal_fragment_maps>`)
  }
  material.customProgramCacheKey = () => 'blackout-deck'
  material.needsUpdate = true
}

// Worked steel: every plate its own age. Rust blooms from the seams, condensate runs in
// streaks that catch the sodium, grime banks up at the foot of each wall.
function weather(material) {
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vShip, vShipN;\n' + shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nvShip = (modelMatrix*vec4(transformed,1.)).xyz; vShipN = mat3(modelMatrix)*objectNormal;')
    shader.fragmentShader = 'varying vec3 vShip, vShipN;\n' + NOISE + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        bool flatPlate = abs(vShipN.y) > .7;
        vec2 q = flatPlate ? vShip.xz : vec2(vShip.x + vShip.z, vShip.y);
        float age = mHash(floor(q/vec2(1.45,1.12)) + 3.);
        diffuseColor.rgb *= .78 + .38*age + .18*mNoise(q*7.);
        // Worked steel is never pale: pale plates read as camouflage once rust sits on them.
        diffuseColor.rgb *= min(1., .17/max(.001, dot(diffuseColor.rgb, vec3(.21,.72,.07))));
        float bloom = mFbm(q*1.15 + 11.) + .22*mNoise(q*19.) - .11;
        float rust = smoothstep(.6, .78, bloom);
        float weep = smoothstep(.56,.8,mNoise(vec2(q.x*7.3, q.y*.55))) * smoothstep(.4,.62,mNoise(q*.8+29.));
        rust = max(rust, flatPlate ? 0. : weep*.75);
        // Two plates in three are plain dull paint, so doors, signs and people stand out.
        float calm = step(.34, mHash(floor(q/vec2(2.9,2.4)) + 19.));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.052,.05,.048)*(.85+.3*age), calm*.85);
        rust *= 1. - calm*.9;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.11,.05,.024)*(.6+.8*mNoise(q*31.)), rust*.4);
        float wet = flatPlate ? smoothstep(.45,.7,mFbm(q*.7)) : smoothstep(.6,.82,mNoise(vec2(q.x*13., q.y*.34+5.)))*smoothstep(.32,.6,mNoise(q*.55+2.));
        float foot = smoothstep(.85, .04, vShip.y + mNoise(q*3.3)*.34);
        wet *= 1. - calm*.8;
        diffuseColor.rgb *= (1. - .38*wet) * (1. - .6*foot*(1.-float(flatPlate)));`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor *= (1. - rust*.85) * (1. - calm*.75);
        roughnessFactor = mix(clamp(roughnessFactor + rust*.35, 0., 1.), .24, wet*(1.-rust*.6));
        roughnessFactor = mix(roughnessFactor, .92, calm*.7);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(mix(normal, nonPerturbedNormal, calm*.8));')
  }
  material.customProgramCacheKey = () => 'blackout-hull'
}

// Stencilled signs keep their words and lose their colour: old paint, flaking.
function fadePaint(material) {
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vSign;\n' + shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nvSign = (modelMatrix*vec4(transformed,1.)).xyz;')
    shader.fragmentShader = 'varying vec3 vSign;\n' + NOISE + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        float grey = dot(diffuseColor.rgb, vec3(.21,.72,.07));
        vec2 q = vec2(vSign.x + vSign.z, vSign.y);
        float flake = smoothstep(.42,.62,mFbm(q*4.6) + .2*mNoise(q*37.) - .1);
        diffuseColor.rgb = vec3(1.,.94,.84) * mix(grey*.6, .012, flake);
      }`)
  }
  material.customProgramCacheKey = () => 'blackout-paint'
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
        material.emissiveMap = null
        if (root.name === 'Aphelion / launch deck') darkDeck(material)
        else if (material.map?.isCanvasTexture) { fadePaint(material); material.roughness = .7; material.metalness = .1; material.needsUpdate = true }
        else if (!material.transparent && !material.alphaTest) {
          const { map, normalMap, roughnessMap } = textured('iron')
          Object.assign(material, { map, normalMap, roughnessMap, metalnessMap: null, metalness: .4, roughness: .8 })
          material.normalScale.set(1.05, 1.05)
          material.color.setScalar(2.5)
          weather(material)
          material.needsUpdate = true
        } else material.color.multiplyScalar(.45)
      }
    })
  }
  scene.userData.deck = buildDeckPlaces(scene.getObjectByName('Arena scenery') || scene)
  scene.userData.blackout = true
}

export function setNight(scene, renderer, city) {
  renderer.toneMappingExposure = city ? 2.05 : 1.6
  scene.background = new THREE.Color(city ? 0x0d131f : 0x222d42)
  scene.fog = new THREE.FogExp2(city ? 0x141c2a : 0x1b2233, city ? .016 : .019)
  scene.environment = nightImage(renderer)
  // Nothing is lit from everywhere: the lamps, the windows and one moon with shadows do the work.
  scene.environmentIntensity = city ? .1 : .2
  const key = new THREE.DirectionalLight(city ? 0x9db4e6 : 0xaab4c8, city ? .3 : .8)
  // On the ship the moon is ahead of you, so whoever stands there has its edge on them.
  if (city) key.position.set(-47, 78, 33)
  else key.position.copy(MOON).multiplyScalar(100)
  key.castShadow = true
  Object.assign(key.shadow.camera, { left: -51, right: 51, top: 56, bottom: -56, near: 1, far: 202 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias = -.00016
  key.shadow.normalBias = .028
  key.shadow.radius = 1.55
  const hemi = new THREE.HemisphereLight(city ? 0x7a92c6 : 0x93a0b8, city ? 0x3a2e26 : 0x3d3026, city ? .02 : .05)
  scene.add(key, key.target, hemi)
  if (!city) sodiumLamps(scene, key, hemi)
  return { key }
}
