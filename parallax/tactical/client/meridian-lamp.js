// The great lamp: a beehive Fresnel lens in its lantern on a granite plinth, and the beam it throws.
// Local origin = pier deck under the lens; the beam leaves toward -Z.
import * as THREE from 'three'
import { batch, at, block, rand, stoneMaterial, metalMaterial } from './meridian-stone.js'

export const LENS_Y = 2.75
const HALF = .95, WIDE = .82
const profile = y => WIDE * Math.pow(Math.max(0, 1 - Math.pow(y / (HALF * 1.18), 2)), .55)
const WARM = new THREE.Color(1, .72, .42)

function glassMaterial(power) {
  const material = new THREE.MeshStandardMaterial({
    color: 0x6d8578, metalness: .55, roughness: .05, envMapIntensity: 2.4,
    transparent: true, opacity: .5, depthWrite: false, side: THREE.DoubleSide
  })
  material.onBeforeCompile = shader => {
    shader.uniforms.lampPower = power
    shader.fragmentShader = 'uniform float lampPower;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      {
        float facing = abs(dot(normal, normalize(vViewPosition)));
        float spark = pow(facing, 14.) * 5. + pow(1.-facing, 3.) * .7 + .12;
        totalEmissiveRadiance += vec3(1.,.66,.34) * spark * lampPower * 3.2;
        diffuseColor.a = clamp(diffuseColor.a + spark*lampPower*.6, 0., 1.);
      }`)
  }
  return material
}

function beamMaterial(shared) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: shared,
    vertexShader: `varying vec3 vN, vView; varying float vAlong; varying vec2 vAround;
      void main(){
        vAlong = position.y; vAround = position.xz;
        vec4 mv = modelViewMatrix*vec4(position,1.);
        vN = normalize(normalMatrix*normal); vView = -mv.xyz;
        gl_Position = projectionMatrix*mv;
      }`,
    fragmentShader: `uniform float lampPower, clock; varying vec3 vN, vView; varying float vAlong; varying vec2 vAround;
      void main(){
        float core = pow(abs(dot(normalize(vN), normalize(vView))), 2.2);
        float fall = pow(1.-vAlong, 1.7) * smoothstep(0.,.015,vAlong);
        float a = atan(vAround.y, vAround.x);
        float drift = .72 + .16*sin(a*7.+clock*.31) + .12*sin(a*17.-clock*.47+vAlong*31.) + .08*sin(vAlong*70.-clock*1.7);
        gl_FragColor = vec4(vec3(1.,.74,.46)*core*fall*drift*lampPower*.34, 1.);
        #include <colorspace_fragment>
      }`
  })
}

export function createGreatLamp() {
  const group = new THREE.Group()
  group.name = 'Great lamp'
  const random = rand(7411)
  const stone = batch(), iron = batch(), brass = batch(), copper = batch()

  // Plinth: three courses of curved ashlar, each stone its own block.
  const courses = [[1.78, .42], [1.66, .4], [1.56, .4]]
  let y = 0
  for (const [radius, height] of courses) {
    const stones = 13, turn = random() * 6.28
    for (let i = 0; i < stones; i++) {
      const a = turn + i / stones * Math.PI * 2, w = radius * Math.PI * 2 / stones - .035
      const tone = new THREE.Color().setScalar(.62 + random() * .3)
      stone.add(block(w, height - .03, .42, random), at(Math.sin(a) * (radius - .2), y + height / 2, Math.cos(a) * (radius - .2), a), tone)
    }
    y += height
  }
  stone.add(new THREE.CylinderGeometry(1.74, 1.68, .17, 40), at(0, y + .06, 0), 0x8c8a86)
  stone.add(new THREE.CylinderGeometry(1.25, 1.25, 1.2, 24), at(0, .6, 0), 0x55524e)
  const floor = y + .145

  // Gallery rail and glazing bars.
  const rod = (a, b, r, into, tint) => {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), mid = from.clone().add(to).multiplyScalar(.5)
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize())
    into.add(new THREE.CylinderGeometry(r, r, from.distanceTo(to), 7), new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)), tint)
  }
  for (let i = 0; i < 20; i++) {
    const a = i / 20 * Math.PI * 2, x = Math.sin(a) * 1.62, z = Math.cos(a) * 1.62
    rod([x, floor, z], [x, floor + .62, z], .018, iron)
    iron.add(new THREE.SphereGeometry(.034, 8, 6), at(x, floor + .64, z))
  }
  for (const h of [.32, .6]) iron.add(new THREE.TorusGeometry(1.62, .022, 6, 64), at(0, floor + h, 0, 0, Math.PI / 2))
  const eaves = 4.05
  for (let i = 0; i < 8; i++) {
    const a = (i + .5) / 8 * Math.PI * 2, x = Math.sin(a) * 1.24, z = Math.cos(a) * 1.24
    rod([x, floor, z], [x, eaves, z], .034, iron)
    iron.add(new THREE.BoxGeometry(.13, .1, .13), at(x, floor + .05, z, a))
  }
  for (const h of [floor + .02, eaves, eaves - .16]) iron.add(new THREE.TorusGeometry(1.24, .04, 8, 8), at(0, h, 0, Math.PI / 8, Math.PI / 2))
  // Copper cap, weathered green, with ribs and a ventilator.
  copper.add(new THREE.CylinderGeometry(1.48, 1.52, .1, 8), at(0, eaves + .07, 0, Math.PI / 8))
  copper.add(new THREE.SphereGeometry(1.4, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), at(0, eaves + .12, 0, Math.PI / 8, 0, 0, 1, .55, 1))
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + Math.PI / 8
    let last = null
    for (let k = 0; k <= 5; k++) {
      const t = k / 5 * Math.PI / 2, r = Math.cos(t) * 1.42
      const next = [Math.sin(a) * r, eaves + .13 + Math.sin(t) * .78, Math.cos(a) * r]
      if (last) rod(last, next, .03, copper)
      last = next
    }
  }
  copper.add(new THREE.CylinderGeometry(.2, .24, .28, 12), at(0, eaves + 1, 0))
  copper.add(new THREE.SphereGeometry(.19, 12, 9), at(0, eaves + 1.24, 0))
  rod([0, eaves + 1.3, 0], [0, eaves + 1.8, 0], .02, iron)

  // Clockwork column under the lens.
  brass.add(new THREE.CylinderGeometry(.34, .46, .12, 24), at(0, floor + .06, 0))
  brass.add(new THREE.CylinderGeometry(.19, .24, LENS_Y - HALF - floor - .1, 16), at(0, (floor + LENS_Y - HALF) / 2, 0))
  brass.add(new THREE.TorusGeometry(.42, .03, 8, 32), at(0, LENS_Y - HALF - .26, 0, 0, Math.PI / 2))
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2
    rod([0, LENS_Y - HALF - .26, 0], [Math.sin(a) * .42, LENS_Y - HALF - .26, Math.cos(a) * .42], .014, brass)
  }
  brass.add(new THREE.CylinderGeometry(.66, .6, .09, 32), at(0, LENS_Y - HALF - .03, 0))

  // Lens frame: eight curved standards and the belt rings.
  for (let i = 0; i < 8; i++) {
    const a = (i + .5) / 8 * Math.PI * 2
    let last = null
    for (let k = 0; k <= 14; k++) {
      const v = -HALF + k / 14 * HALF * 2, r = profile(v) + .045
      const next = [Math.sin(a) * r, LENS_Y + v, Math.cos(a) * r]
      if (last) rod(last, next, .017, brass)
      last = next
    }
  }
  for (const v of [-HALF, -.3, .3, HALF]) brass.add(new THREE.TorusGeometry(profile(v) + .045, .028, 8, 48), at(0, LENS_Y + v, 0, 0, Math.PI / 2))
  brass.add(new THREE.CylinderGeometry(.06, profile(HALF) + .06, .16, 24), at(0, LENS_Y + HALF + .1, 0))
  brass.add(new THREE.SphereGeometry(.09, 12, 8), at(0, LENS_Y + HALF + .24, 0))

  group.add(
    stone.mesh(stoneMaterial({ tide: -3 }), 'Great lamp / plinth'),
    iron.mesh(metalMaterial(0x23211f, { roughness: .5 }), 'Great lamp / iron'),
    brass.mesh(metalMaterial(0xa47c43, { metalness: .95, roughness: .34, tarnish: 0x22200f, amount: .5 }), 'Great lamp / brass'),
    copper.mesh(metalMaterial(0x42604f, { metalness: .35, roughness: .6, tarnish: 0x2b170c, amount: .8 }), 'Great lamp / copper'))

  // The glass: stacked prisms. Belt rings bulge outward, crown rings are sharp wedges.
  const shared = { lampPower: { value: 0 }, clock: { value: 0 } }
  const prisms = batch()
  const rings = 26
  for (let i = 0; i < rings; i++) {
    const v0 = -HALF + i / rings * HALF * 2, v1 = v0 + HALF * 2 / rings - .012, mid = (v0 + v1) / 2
    const belt = Math.abs(mid) < .3
    const points = belt
      ? [[0, 0], [.035, .2], [.055, .5], [.035, .8], [0, 1]]
      : [[0, 0], [.065, mid > 0 ? .18 : .82], [0, 1]]
    prisms.add(new THREE.LatheGeometry(points.map(([bulge, t]) => {
      const v = v0 + (v1 - v0) * t
      return new THREE.Vector2(profile(v) + bulge - .012, v)
    }), 48), at(0, LENS_Y, 0))
  }
  const lens = prisms.mesh(glassMaterial(shared.lampPower), 'Great lamp / lens')
  lens.renderOrder = 2
  group.add(lens)

  const wick = new THREE.Mesh(new THREE.SphereGeometry(.085, 16, 12), new THREE.MeshBasicMaterial({ color: 0x050302 }))
  wick.position.y = LENS_Y
  wick.scale.y = 1.7
  const light = new THREE.PointLight(0xffc98a, 0, 34, 1.6)
  light.position.y = LENS_Y
  group.add(wick, light)

  // Beam: two nested open cones, unit length along +Y, turned to point along -Z.
  const cone = new THREE.CylinderGeometry(1, .06, 1, 40, 1, true).translate(0, .5, 0)
  const beamMat = beamMaterial(shared)
  const aim = new THREE.Group()
  aim.position.y = LENS_Y
  const tilt = new THREE.Group()
  tilt.rotation.x = -Math.PI / 2
  const beams = [1, .5].map(k => {
    const mesh = new THREE.Mesh(cone, beamMat)
    mesh.userData.k = k
    mesh.name = 'Great lamp / beam'
    mesh.renderOrder = 3
    mesh.frustumCulled = false
    tilt.add(mesh)
    return mesh
  })
  aim.add(tilt)
  group.add(aim)

  let power = 0, spread = 0, clock = 0
  // power 0..1, spread 0 = narrow beam .. 1 = wide, yaw in radians (0 = -Z, + = left).
  function set(p, s = spread, yaw = aim.rotation.y) {
    power = p
    spread = s
    aim.rotation.y = yaw
    shared.lampPower.value = p
    light.intensity = p * (34 + 30 * s)
    wick.material.color.copy(WARM).multiplyScalar(.012 + p * 26)
    const length = 190 - s * 90
    for (const beam of beams) {
      const half = THREE.MathUtils.degToRad(2.2 + s * 34) * beam.userData.k
      beam.visible = p > .001
      // Wide light spreads sideways over the harbour more than it climbs.
      beam.scale.set(Math.tan(half) * length, length, Math.tan(half) * length * (1 - s * .72))
    }
  }
  set(0, 0, 0)
  return { group, set, get power() { return power }, update(dt) { clock += dt; shared.clock.value = clock } }
}
