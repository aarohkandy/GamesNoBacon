// The saloon: a scanned-quality model (public/dress/car/car.glb, credited in ATTRIBUTION.md), fitted to the
// server's car box with the bonnet toward +z. One body, three lives: burnt out, standing in the rain, and dry.
import * as T from 'three'
import { streetHeight } from './rainstreet-height.js'
import { fires } from '../shared/storm.js'
import { fireOut } from './fires.js'
import { scanMaps } from './materials.js'

/** Metres beyond which the light car is drawn instead. */
export const FAR = 26
const coats = [0x3a3f4a, 0x40563f, 0x6e2f24, 0x2b3f63]

// A burnt-out shell, surfaced with the scanned rusting sheet the ironwork already uses, projected
// from three sides so its water runs hang down the panels. Near the fire the paint is gone to rust
// and dull steel; further off it survives as blistered, smoke-dulled lacquer.
function burn(source, heat, part, coat) {
  const material = source.clone()
  material.name = 'burnt ' + source.name
  Object.assign(material, { transparent: false, opacity: 1, envMapIntensity: 1, side: T.DoubleSide })
  material.color.set(0xffffff)
  material.customProgramCacheKey = () => 'burnt-car-4'
  material.onBeforeCompile = shader => {
    const scan = scanMaps('rust')
    Object.assign(shader.uniforms, heat, { carScan: { value: scan.map }, carSurface: { value: scan.aoMap },
      carCoat: { value: new T.Color(coat).multiplyScalar(.4) }, carBody: { value: part === 'paint' ? 1 : 0 } })
    shader.vertexShader = 'varying vec3 vCar, vCarNormal;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvCar = position; vCarNormal = objectNormal;')
    shader.fragmentShader = `varying vec3 vCar, vCarNormal; uniform float carHeat, carBody; uniform vec3 carFire, carCoat;
      uniform sampler2D carScan, carSurface;
      float carHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float carNoise(vec3 p) {
        vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(mix(carHash(i), carHash(i + vec3(1,0,0)), f.x), mix(carHash(i + vec3(0,1,0)), carHash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(carHash(i + vec3(0,0,1)), carHash(i + vec3(1,0,1)), f.x), mix(carHash(i + vec3(0,1,1)), carHash(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
      // The scan over 1.3 metres of body, from whichever side the panel faces.
      vec3 carSheet(sampler2D sheet, vec3 w) {
        vec3 p = vCar / 1.3;
        return texture2D(sheet, p.zy).rgb * w.x + texture2D(sheet, p.xz + .37).rgb * w.y + texture2D(sheet, p.xy + .71).rgb * w.z;
      }
      // A thin groove: 1 on the line, fading inside a few millimetres.
      float carSeam(float d) { return 1. - smoothstep(.005, .012, abs(d)); }
    ` + shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        float cavity = .3 + .7 * diffuseColor.r;
        vec3 side3 = pow(abs(normalize(vCarNormal)), vec3(4.));
        side3 /= side3.x + side3.y + side3.z;
        vec3 flake = carSheet(carScan, side3), surface = carSheet(carSurface, side3);
        float grain = dot(flake, vec3(.3, .6, .1));
        float up = max(0., vCarNormal.y);
        float cooked = 1.2 - .4 * length((vCar - carFire) * vec3(1., .9, .62)) + .25 * up
          + (carNoise(vCar * 2.3) - .5) * .5 + (carNoise(vCar * 8.) - .5) * .2 + (grain - .09) * 1.6;
        float bare = smoothstep(.3, .42, cooked);
        // A burnt shell is dull: heat-grey steel first, brown rust where the paint boiled off,
        // and soft drifts of pale ash. No hard-edged patches.
        float rustHere = smoothstep(.3, .75, carNoise(vCar * 2.7 + 4.) * .7 + carNoise(vCar * 11.) * .3);
        vec3 rust = mix(vec3(dot(flake, vec3(.3, .6, .1))), flake, .5) * vec3(.62, .5, .44);
        vec3 steel = vec3(.042, .037, .033) * (.75 + grain * 2.);
        vec3 ash = vec3(.15, .14, .125) * (.7 + grain * 2.);
        float ashed = smoothstep(.55, .85, carNoise(vCar * 1.7 + 9.) * .75 + carNoise(vCar * 23.) * .25) * (.35 + .5 * up);
        vec3 burnt = mix(mix(steel, rust, rustHere * .8), ash, ashed);
        float blister = smoothstep(.6, .8, carNoise(vCar * 34.) * .65 + carNoise(vCar * 81.) * .35);
        vec3 lacquer = mix(carCoat * (.6 + .7 * grain * 3.), vec3(.014, .011, .009), max(blister * .8, smoothstep(.12, .3, cooked)));
        vec3 skin = mix(lacquer, burnt, bare);
        // Smoke: up from the window openings over the pillars and roof edge, blown back.
        float soot = smoothstep(.95, 1.3, vCar.y + (carNoise(vCar * vec3(5., 2., 5.)) - .5) * .4) * (1. - .6 * up);
        skin = mix(skin, vec3(.012, .010, .009), soot * .7);
        // Charred where the fire sits now; it dies back as the fire is drowned.
        float char = (1. - smoothstep(.45, 1.5, length((vCar - carFire) * vec3(1., 1.2, .8)) + (carNoise(vCar * 6.) - .5) * .5));
        skin = mix(skin, vec3(.01, .008, .007), char * (.45 + .3 * carHeat));
        // Shut lines of the doors, bonnet hinge and sides, the boot lid.
        float side = step(.55, abs(vCar.x)) * step(.36, vCar.y) * step(vCar.y, 1.2);
        float seam = side * max(carSeam(vCar.z - .62), carSeam(vCar.z + .66));
        seam = max(seam, step(.55, abs(vCar.x)) * step(-.66, vCar.z) * step(vCar.z, .62) * carSeam(vCar.y - .37));
        seam = max(seam, step(.66, vCar.z) * step(.62, vCar.y) * up * carSeam(vCar.x));
        seam = max(seam, step(.66, vCar.z) * step(vCar.z, 2.05) * carSeam(vCar.y - .79) * step(.25, abs(vCar.x)));
        seam = max(seam, step(vCar.z, -1.45) * step(.55, vCar.y) * carSeam(abs(vCar.x) - .42));
        seam *= carBody;
        // Rubber burns black, bright work goes dull and brown.
        float scorched = 1. - carBody;
        skin = mix(skin, mix(vec3(.008), burnt * .7, smoothstep(.04, .2, diffuseColor.r)), scorched);
        diffuseColor.rgb = skin * cavity * (1. - .85 * seam);
        float carRelief = bare * grain * .012 + (1. - bare) * blister * .004 - seam * .006;
      `)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(mix(mix(.38, .85, blister), clamp(surface.g * .95, .4, 1.), bare), .93, soot);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(.1, .25 + .5 * surface.b, bare) * (1. - .8 * soot);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          // Bumps from the height's screen slope, so flakes and blisters catch the flame.
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1);
          vec3 grad = sign(det) * (dFdx(carRelief) * r1 + dFdy(carRelief) * r2);
          normal = normalize(abs(det) * normal - grad);
        }`)
  }
  return material
}

// Rain stands on the paint: dark, sharp highlights, chrome picking up every lamp.
function wet(source, part, coat) {
  const material = source.clone()
  material.name = 'wet ' + source.name
  if (part === 'paint') {
    material.color.set(coat)
    Object.assign(material, { roughnessMap: null, metalnessMap: null, roughness: .16, metalness: .35, envMapIntensity: 1 })
  } else if (part === 'glass') {
    material.color.set(0x8fa0a8)
    Object.assign(material, { opacity: .55, envMapIntensity: 1, depthWrite: false })
  } else {
    material.roughness = .62
    material.envMapIntensity = 1
  }
  return material
}

// The same body before the rain: a softer shine.
function parked(source, part, coat) {
  const material = wet(source, part, coat)
  material.name = 'parked ' + source.name
  if (part === 'paint') material.roughness = .36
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
  const heat = { carHeat: { value: fire < 0 ? 0 : 1 }, carFire: { value: new T.Vector3(0, 9, 0) } }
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
      o.material = look === 'burnt' ? burn(o.material, heat, part, coats[v.tone % 4]) : (look === 'wet' ? wet : parked)(o.material, part, coats[v.tone % 4])
      // Fire takes the glass first.
      if (look === 'burnt' && part === 'glass') o.visible = false
      o.name = `Saloon / ${look} ${part}`
      o.castShadow = part !== 'glass'
      o.receiveShadow = true
      if (look === 'burnt') o.onBeforeRender = () => {
        heat.carHeat.value = fire >= 0 ? 1 - fireOut[fire] : 0
      }
    })
    lod.addLevel(copy, low ? 0 : distance)
  }
  holder.add(lod)
  return holder
}
