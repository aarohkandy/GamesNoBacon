// The saloon: a scanned-quality model (public/dress/car/car.glb, credited in ATTRIBUTION.md), fitted to the
// server's car box with the bonnet toward +z. One body, three lives: burnt out, standing in the rain, and dry.
import * as T from 'three'
import { streetHeight } from './rainstreet-height.js'
import { fires } from '../shared/storm.js'
import { fireOut } from './fires.js'

/** Metres beyond which the light car is drawn instead. */
export const FAR = 26
const coats = [0x3a3f4a, 0x40563f, 0x6e2f24, 0x2b3f63]

// Burnt paint: char, then rust where it ran hottest, pale ash lying on whatever faces up, and the
// last of the fire working in the cracks near the flames.
function burn(source, heat, part) {
  const material = source.clone()
  material.name = 'burnt ' + source.name
  Object.assign(material, { transparent: false, opacity: 1, envMapIntensity: .5, side: T.DoubleSide })
  material.color.set(0xffffff)
  material.customProgramCacheKey = () => 'burnt-car-' + part
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, heat)
    shader.vertexShader = 'varying vec3 vCar; varying float vUpward;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvCar = position; vUpward = objectNormal.y;')
    shader.fragmentShader = `varying vec3 vCar; varying float vUpward; uniform float carHeat, carTime; uniform vec3 carFire;
      float carHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float carNoise(vec3 p) {
        vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(mix(carHash(i), carHash(i + vec3(1,0,0)), f.x), mix(carHash(i + vec3(0,1,0)), carHash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(carHash(i + vec3(0,0,1)), carHash(i + vec3(1,0,1)), f.x), mix(carHash(i + vec3(0,1,1)), carHash(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
    ` + shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        float blotch = carNoise(vCar * 2.3) * .6 + carNoise(vCar * 7.) * .28 + carNoise(vCar * 23.) * .12;
        float scale = smoothstep(.46, .66, blotch);
        float drift = smoothstep(.52, .76, carNoise(vCar * 5.3 + 9.)) * smoothstep(.45, .95, vUpward);
        float relief = .45 + .55 * diffuseColor.r;
        diffuseColor.rgb = mix(vec3(.016, .014, .013), vec3(.145, .052, .019) * (.6 + .8 * carNoise(vCar * 17.)), scale);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.17, .16, .148), drift * .8) * relief;
      `)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = .88 - .26 * scale;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = .34 * (1. - drift);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float near = 1. - smoothstep(.35, 1.45, length((vCar - carFire) * vec3(1., 1.5, .8)));
        float crack = smoothstep(.6, .74, carNoise(vCar * 13. + vec3(0., -carTime * .35, 0.)));
        totalEmissiveRadiance += vec3(1.5, .34, .035) * crack * near * carHeat * (.85 + .2 * sin(carTime * 7. + vCar.z * 9.));
      `)
  }
  return material
}

// Rain stands on the paint: dark, sharp highlights, chrome picking up every lamp.
function wet(source, part, coat) {
  const material = source.clone()
  material.name = 'wet ' + source.name
  if (part === 'paint') {
    material.color.set(coat)
    Object.assign(material, { roughnessMap: null, metalnessMap: null, roughness: .16, metalness: .35, envMapIntensity: 2.2 })
  } else if (part === 'glass') {
    material.color.set(0x8fa0a8)
    Object.assign(material, { opacity: .55, envMapIntensity: 2.4, depthWrite: false })
  } else {
    material.roughness = .62
    material.envMapIntensity = 1.6
  }
  return material
}

// The same body before the rain: a softer shine.
function parked(source, part, coat) {
  const material = wet(source, part, coat)
  material.name = 'parked ' + source.name
  if (part === 'paint') Object.assign(material, { roughness: .36, envMapIntensity: 1.2 })
  return material
}

/**
 * One car from the loaded model, standing on its box.
 * @param {T.Object3D} model @param {any} v the server's vehicle @param {'burnt'|'wet'|'parked'} look
 */
export function saloon(model, v, look, low = false) {
  const holder = new T.Group()
  holder.name = `Saloon / ${look}`
  holder.position.set(v.x, streetHeight(v.x, v.z), v.z)
  // The model is fitted to a 2.05 x 1.44 x 4.75 box with its bonnet toward +z.
  holder.rotation.y = v.yaw + Math.PI
  holder.scale.set(v.w / 2.05, v.h / 1.44, v.d / 4.75)
  const fire = fires.findIndex(f => Math.hypot(f.x - v.x, f.z - v.z) < 1)
  const heat = { carHeat: { value: fire < 0 ? 0 : 1 }, carTime: { value: 0 }, carFire: { value: new T.Vector3(0, 9, 0) } }
  if (fire >= 0) {
    const spot = fires[fire], turn = holder.rotation.y
    const dx = spot.x - v.x, dz = spot.z - v.z
    heat.carFire.value.set(dx * Math.cos(turn) - dz * Math.sin(turn), spot.y + .12, dx * Math.sin(turn) + dz * Math.cos(turn))
  }
  const lod = new T.LOD()
  for (const [name, distance] of /** @type {const} */ ([['near', 0], ['far', FAR]])) {
    if (low && name === 'near') continue
    const copy = model.getObjectByName(name).clone()
    copy.position.set(0, 0, 0)
    copy.traverse(o => {
      if (!(o instanceof T.Mesh)) return
      const part = /** @type {T.Material} */ (o.material).name
      o.material = look === 'burnt' ? burn(o.material, heat, part) : (look === 'wet' ? wet : parked)(o.material, part, coats[v.tone % 4])
      // Fire takes the glass first.
      if (look === 'burnt' && part === 'glass') o.visible = false
      o.name = `Saloon / ${look} ${part}`
      o.castShadow = part !== 'glass'
      o.receiveShadow = true
      if (look === 'burnt') o.onBeforeRender = () => {
        heat.carTime.value = performance.now() / 1000
        heat.carHeat.value = fire >= 0 ? 1 - fireOut[fire] : 0
      }
    })
    lod.addLevel(copy, low ? 0 : distance)
  }
  holder.add(lod)
  return holder
}
