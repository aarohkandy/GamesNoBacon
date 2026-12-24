// The great lamp: a beehive Fresnel lens in its lantern on a granite plinth, and the beam it throws.
// Local origin = pier deck under the lens; the beam leaves toward -Z.
import * as THREE from 'three'
import { batch, at, block, rand, stoneMaterial, metalMaterial } from './meridian-stone.js'

export const LENS_Y = 2.75
const HALF = .95, WIDE = .82
const profile = y => WIDE * Math.pow(Math.max(0, 1 - Math.pow(y / (HALF * 1.18), 4)), .7)
const WARM = new THREE.Color(1, .72, .42)

// Clear crown glass: the pier shows through it, and only the ring edges and the glint that
// faces you carry the core's light.
const RINGS = 12
function glassMaterial(power, filled) {
  const material = new THREE.MeshStandardMaterial({
    color: 0x8fb3a4, metalness: .25, roughness: .04, envMapIntensity: 1.1,
    transparent: true, opacity: .16, depthWrite: false, side: THREE.DoubleSide
  })
  material.onBeforeCompile = shader => {
    shader.uniforms.lampPower = power
    shader.uniforms.lampFill = filled
    shader.vertexShader = 'varying float vRing;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>\n vRing = (position.y - ${LENS_Y - HALF}) / ${(HALF * 2 / RINGS).toFixed(5)};`)
    shader.fragmentShader = 'uniform float lampPower, lampFill; varying float vRing;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      {
        float facing = min(1., abs(dot(normal, normalize(vViewPosition))));
        float edge = pow(abs(fract(vRing)*2.-1.), 9.);
        float glint = pow(facing, 40.);
        float belt = 1. - .6*abs(vRing/${RINGS}.*2.-1.);
        totalEmissiveRadiance += vec3(1.,.64,.3) * (edge*.16 + glint*.55*belt + pow(1.-facing, 4.)*.06) * lampPower;
        // Your held light rising in the lens, ring by ring.
        float full = step(.001, lampFill) * (1. - smoothstep(-.5, .5, vRing - lampFill*${RINGS}.));
        float brim = step(.001, lampFill) * step(lampFill, .999) * exp(-pow((vRing - lampFill*${RINGS}.)*2.2, 2.));
        totalEmissiveRadiance += vec3(1.,.55,.18) * (full*(.16 + edge*.5) + brim*1.6);
        diffuseColor.a = clamp(diffuseColor.a*.5 + edge*.34 + glint*.16*lampPower + pow(1.-facing, 3.)*.3 + full*.22 + brim*.5, 0., 1.);
      }`)
  }
  material.customProgramCacheKey = () => 'great-lamp-glass'
  return material
}

// The beam has no surface of its own: it is seen only on what it hits (rain, mist, water, walls).
// lampOn(v) = how much of the lamp reaches a point v metres from the lens.
export const BEAM = `uniform vec3 beamDir; uniform float beamHalf, lampPower;
  float lampOn(vec3 v){
    float far = max(length(v), .01);
    float a = acos(clamp(dot(v/far, beamDir), -1., 1.));
    return lampPower * (exp(-a*a/(beamHalf*beamHalf)) / (1.+far*.018) + 2.5/(1.+far*far*.6));
  }`

const lit = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }

function rain(shared, random) {
  const count = 2600, position = [], tail = []
  for (let i = 0; i < count; i++) {
    const x = (random() - .5) * 90, y = random() * 20, z = 14 - random() * random() * 80
    for (const end of [0, 1]) { position.push(x, y, z); tail.push(end) }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('tail', new THREE.Float32BufferAttribute(tail, 1))
  const lines = new THREE.LineSegments(geometry, new THREE.ShaderMaterial({ ...lit, uniforms: shared,
    vertexShader: `${BEAM}
      uniform float clock, calm; attribute float tail; varying vec3 glow;
      void main(){
        vec3 p = position;
        p.y = mod(p.y - clock*8.5, 20.) - 1.4 + tail*.34;
        p.x += tail*.03;
        float on = min(lampOn(p - vec3(0., ${LENS_Y}, 0.)), 1.5);
        vec4 mv = modelViewMatrix*vec4(p,1.);
        glow = (vec3(1.,.7,.4)*on*.42 + vec3(.012,.017,.028)) * (1.-tail*.8) * smoothstep(.4, 2.5, -mv.z) * (1.-calm);
        gl_Position = projectionMatrix*mv;
      }`,
    fragmentShader: 'varying vec3 glow; void main(){ gl_FragColor = vec4(glow, 1.);\n#include <colorspace_fragment>\n}' }))
  lines.name = 'Great lamp / rain'
  lines.frustumCulled = false
  return lines
}

function mist(shared, random) {
  const count = 150, centre = []
  for (let i = 0; i < count; i++) {
    const a = (random() - .5) * 3.6, far = 7 + random() * 75
    centre.push(Math.sin(a) * far, .4 + random() * random() * 7, -Math.cos(a) * far, 2.5 + random() * 3 + far * .06)
  }
  const geometry = new THREE.InstancedBufferGeometry()
  const quad = new THREE.PlaneGeometry(2, 2)
  geometry.index = quad.index
  geometry.setAttribute('position', quad.attributes.position)
  geometry.setAttribute('centre', new THREE.InstancedBufferAttribute(new Float32Array(centre), 4))
  geometry.instanceCount = count
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ ...lit, uniforms: shared,
    vertexShader: `${BEAM}
      uniform float clock, lance, hush; uniform vec3 tint; attribute vec4 centre; varying vec2 uvq; varying vec3 glow; varying float height;
      void main(){
        vec3 c = centre.xyz + vec3(sin(clock*.07+centre.z)*1.5, 0., cos(clock*.05+centre.x)*1.1);
        vec3 world = (modelMatrix*vec4(c,1.)).xyz;
        // Looking straight down the beam every puff would pile into one disc: thin them there.
        float along = abs(dot(normalize(world - cameraPosition), beamDir));
        float on = lampOn(c - vec3(0., ${LENS_Y}, 0.)) * (1. - .85*pow(max(along, 0.), 6.));
        glow = vec3(1.,.68,.38)*tint*on*.11*(1. - .75*lance)*(1. - .8*hush);
        uvq = position.xy;
        vec4 mv = viewMatrix*vec4(world,1.);
        mv.xy += position.xy*centre.w*vec2(1., .55);
        height = c.y + position.y*centre.w*.55;
        glow *= smoothstep(2., 9., -mv.z);
        gl_Position = projectionMatrix*mv;
      }`,
    fragmentShader: `varying vec2 uvq; varying vec3 glow; varying float height;
      void main(){
        float soft = max(0., 1. - dot(uvq,uvq));
        gl_FragColor = vec4(glow*soft*soft*smoothstep(-1.5, .6, height), 1.);
        #include <colorspace_fragment>
      }` }))
  mesh.name = 'Great lamp / mist'
  mesh.frustumCulled = false
  mesh.renderOrder = 3
  return mesh
}

// Mist placed in the beam's own frame (distance, then across it), so even the narrow beam has a shaft.
function shaft(shared, random) {
  const count = 70, seat = []
  for (let i = 0; i < count; i++) seat.push(1.6 + 85 * Math.pow((i + random()) / count, 1.5), random() * 2 - 1, random() * 2 - 1, .7 + random() * .6)
  const geometry = new THREE.InstancedBufferGeometry()
  const quad = new THREE.PlaneGeometry(2, 2)
  geometry.index = quad.index
  geometry.setAttribute('position', quad.attributes.position)
  geometry.setAttribute('seat', new THREE.InstancedBufferAttribute(new Float32Array(seat), 4))
  geometry.instanceCount = count
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ ...lit, uniforms: shared,
    vertexShader: `uniform vec3 beamDir, tint; uniform float beamHalf, lampPower, clock, lance, hush; attribute vec4 seat; varying vec2 uvq; varying vec3 glow;
      void main(){
        float spreadAt = tan(beamHalf), w = seat.x*spreadAt + .3;
        vec3 side = normalize(cross(beamDir, vec3(0.,1.,0.)));
        vec3 c = vec3(0., ${LENS_Y}, 0.) + beamDir*seat.x + (side*seat.y + vec3(0.,.35,0.)*seat.z)*w*.7;
        vec3 world = (modelMatrix*vec4(c,1.)).xyz;
        float along = abs(dot(normalize(world - cameraPosition), beamDir));
        float drift = .75 + .25*sin(seat.x*.9 - clock*1.3 + seat.y*5.);
        vec4 mv = viewMatrix*vec4(world,1.);
        mv.xy += position.xy*min(w, 7.)*seat.w;
        glow = vec3(1.,.68,.38) * lampPower * drift * .038 * min(1., .13/spreadAt + .25) / (1.+seat.x*.022)
          * (1. - .85*pow(max(along, 0.), 8.)) * smoothstep(1.5, 8., -mv.z)
          * smoothstep(3., 16., seat.x) // no ball of glow hugging the lantern
          * (1. - .85*lance) * (1. - .85*hush);
        glow *= tint;
        uvq = position.xy;
        gl_Position = projectionMatrix*mv;
      }`,
    fragmentShader: `varying vec2 uvq; varying vec3 glow;
      void main(){
        float soft = max(0., 1. - dot(uvq,uvq));
        gl_FragColor = vec4(glow*soft*soft, 1.);
        #include <colorspace_fragment>
      }` }))
  mesh.name = 'Great lamp / shaft'
  mesh.frustumCulled = false
  mesh.renderOrder = 3
  return mesh
}

// The beam as the wet air shows it: one ribbon turned to the eye, thin and bright at the glass, wide and faint
// out over the water, broken by what is left of the rain.
function beam(shared) {
  const geometry = new THREE.PlaneGeometry(1, 2, 48, 6)
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ ...lit, side: THREE.DoubleSide, forceSinglePass: true, uniforms: shared,
    vertexShader: `uniform vec3 beamDir; uniform float beamHalf, lance; varying float along, across, end_;
      void main(){
        along = position.x + .5; across = position.y;
        float far = 1.3 + along*along*95.;
        along = far;
        vec3 origin = (modelMatrix*vec4(0., ${LENS_Y}, 0., 1.)).xyz;
        vec3 world = origin + beamDir*far;
        vec3 view = world - cameraPosition;
        vec3 side = normalize(cross(beamDir, view));
        world += side*across*mix(.55 + far*tan(beamHalf)*.75, .3 + far*.04, lance);
        // Seen end on there is no ribbon to see.
        end_ = 1. - smoothstep(.985, .999, abs(dot(normalize(view), beamDir)));
        gl_Position = projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader: `uniform float lampPower, clock, beamHalf, lance, reach, hush; uniform vec3 tint; varying float along, across, end_;
      void main(){
        // On the boat it is a ribbon with a bright thread in it, and it stops at her.
        float edge = mix(exp(-across*across*5.), exp(-across*across*40.)*2.4 + exp(-across*across*5.)*.55, lance) * (1. - abs(across));
        float drift = .82 + .18*sin(along*.55 - clock*1.7 + across*3.) * sin(along*.17 - clock*.6);
        float fade = exp(-along/55.) * smoothstep(1.3, 4., along) * (1. - smoothstep(75., 96., along));
        float thin = clamp(.14/(beamHalf+.06), .3, 1.);
        fade = mix(fade, smoothstep(1.3, 3., along) * (1. - smoothstep(reach - 3., reach + 1.5, along)), lance);
        gl_FragColor = vec4(vec3(1.,.7,.38)*tint * edge*drift*fade*thin*end_*lampPower*lampPower*.42*(1. + .7*lance)*(1. - .9*hush), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }))
  mesh.name = 'Great lamp / beam'
  mesh.frustumCulled = false
  mesh.renderOrder = 3
  return mesh
}

// What the lamp does while it waits: its own light leans out of the glass toward your hands.
export function createReach() {
  const uniforms = { from: { value: new THREE.Vector3() }, to: { value: new THREE.Vector3() }, k: { value: 0 }, clock: { value: 0 } }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 2, 40, 1), new THREE.ShaderMaterial({ ...lit, side: THREE.DoubleSide, forceSinglePass: true, uniforms,
    vertexShader: `uniform vec3 from, to; uniform float clock; varying float t, across;
      void main(){
        t = position.x + .5; across = position.y;
        vec3 a = (modelMatrix*vec4(from,1.)).xyz, b = (modelMatrix*vec4(to,1.)).xyz;
        vec3 world = mix(a, b, t);
        world.y += sin(t*3.14159)*.45 + sin(t*9. - clock*2.)*.04*sin(t*3.14159);
        world += normalize(cross(b - a, world - cameraPosition))*across*mix(.55, .08, t);
        gl_Position = projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader: `uniform float k, clock; varying float t, across;
      void main(){
        // Beads of light running from the glass to you.
        float flow = .35 + .65*pow(.5 + .5*sin(t*22. - clock*5.), 3.);
        float a = exp(-across*across*5.) * (1. - abs(across)) * smoothstep(0., .08, t) * (1. - smoothstep(.82, 1., t)) * flow;
        gl_FragColor = vec4(vec3(1.,.62,.24)*a*k*1.5, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }))
  mesh.name = 'Great lamp / reach'
  mesh.frustumCulled = false
  mesh.renderOrder = 4
  mesh.visible = false
  return { mesh, uniforms }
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

  // Brass between the glass rings, and a ceiling that stays dark under the copper.
  for (let i = 1; i < RINGS; i++) {
    const v = -HALF + i * HALF * 2 / RINGS
    brass.add(new THREE.TorusGeometry(profile(v), .014, 6, 48), at(0, LENS_Y + v, 0, 0, Math.PI / 2))
  }
  const ceiling = new THREE.Mesh(new THREE.CircleGeometry(1.47, 8).rotateX(Math.PI / 2).rotateY(Math.PI / 8),
    new THREE.MeshBasicMaterial({ color: 0x0c0806 }))
  ceiling.position.y = eaves - .02
  group.add(ceiling)

  group.add(
    stone.mesh(stoneMaterial({ tide: -3 }), 'Great lamp / plinth'),
    iron.mesh(metalMaterial(0x23211f, { roughness: .5 }), 'Great lamp / iron'),
    brass.mesh(metalMaterial(0xa47c43, { metalness: .95, roughness: .34, tarnish: 0x22200f, amount: .5 }), 'Great lamp / brass'),
    copper.mesh(metalMaterial(0x161f1a, { metalness: .3, roughness: .7, tarnish: 0x1c0f08, amount: .8 }), 'Great lamp / copper'))

  // The glass: stacked prisms. Belt rings bulge outward, crown rings are sharp wedges.
  const filled = { value: 0 }
  const shared = { lampPower: { value: 0 }, clock: { value: 0 }, beamDir: { value: new THREE.Vector3(0, 0, -1) }, beamHalf: { value: .07 }, calm: { value: 0 },
    lance: { value: 0 }, hush: { value: 0 }, reach: { value: 90 }, tint: { value: new THREE.Color(1, 1, 1) } }
  const prisms = batch()
  const step = HALF * 2 / RINGS
  for (let i = 0; i < RINGS; i++) {
    const v0 = -HALF + i * step + .016, v1 = -HALF + (i + 1) * step - .016, mid = (v0 + v1) / 2
    const points = Math.abs(mid) < .3
      ? [[0, 0], [.045, .2], [.065, .5], [.045, .8], [0, 1]]
      : [[0, 0], [.08, mid > 0 ? .18 : .82], [0, 1]]
    prisms.add(new THREE.LatheGeometry(points.map(([bulge, t]) => {
      const v = v0 + (v1 - v0) * t
      return new THREE.Vector2(profile(v) + bulge - .012, v)
    }), 48), at(0, LENS_Y, 0))
  }
  const lens = prisms.mesh(glassMaterial(shared.lampPower, filled), 'Great lamp / lens')
  lens.renderOrder = 2
  group.add(lens)

  const wick = new THREE.Mesh(new THREE.SphereGeometry(.075, 16, 12), new THREE.MeshBasicMaterial({ color: 0x050302 }))
  wick.position.y = LENS_Y
  wick.scale.y = 1.7
  const light = new THREE.PointLight(0xffc98a, 0, 34, 1.6)
  light.position.y = LENS_Y
  group.add(wick, light)

  const scatter = rand(9173)
  const haze = mist(shared, scatter), ray = shaft(shared, scatter), lance = beam(shared)
  group.add(rain(shared, scatter), haze, ray, lance)

  let power = 0, spread = 0, clock = 0, heading = 0
  // A wide lamp turns slowly, so the town and the water light up where it passes.
  function aim() {
    const yaw = heading + Math.sin(clock * .23) * .75 * Math.min(1, spread * 1.6)
    shared.beamDir.value.set(-Math.sin(yaw), -.015, -Math.cos(yaw)).normalize()
  }
  // power 0..1, spread 0 = narrow beam .. 1 = wide, yaw in radians (0 = -Z, + = left).
  function set(p, s = spread, yaw = heading) {
    power = p
    spread = s
    heading = yaw
    shared.lampPower.value = p
    haze.visible = ray.visible = lance.visible = p > .001 // nothing to light, nothing to pay for
    shared.beamHalf.value = THREE.MathUtils.degToRad(4 + s * 24)
    light.intensity = p * (23 + 12 * s)
    light.color.set(0xffc98a).multiply(shared.tint.value)
    wick.material.color.copy(WARM).multiply(shared.tint.value).multiplyScalar(.012 + p * 45)
    aim()
  }
  set(0, 0, 0)
  const fill = k => { filled.value = THREE.MathUtils.clamp(k, 0, 1) }
  return { group, set, fill, uniforms: shared, get power() { return power }, update(dt) { clock += dt; shared.clock.value = clock; aim() } }
}
