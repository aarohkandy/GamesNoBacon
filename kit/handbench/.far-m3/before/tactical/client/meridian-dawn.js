// The sunrise over Port Meridian: the palette sky, sea and town share, and what moves at dawn
// (chimney smoke, gulls). meridian.js drives it with one number, dawn 0..1.
// The colours are solved for the screen: ACES at exposure 1.4 behind the lens white balance.
import * as THREE from 'three'
import { rand, NOISE } from './meridian-stone.js'

export const SUN = Object.freeze({ x: .6, z: -.79 })
// sunNear: 1 toward the sun, .58 at 20 degrees off, .07 at 45. Gold lives only where it is high.
export const DAWN = `
float sunNear(vec3 d){ vec2 flat_ = d.xz / max(length(d.xz), 1e-4); return exp((dot(flat_, vec2(.605,-.796)) - 1.)*9.); }
vec3 dawnAir(vec3 d){ return mix(vec3(.147,.11,.152), vec3(1.09,.25,.045), sunNear(d)); }
`

/** Thin warm edges on the sides the low sun catches: quads collected while the town is built. */
export function rims() {
  const positions = [], colours = []
  /** @param {number[]} a @param {number[]} b @param {number[]} normal  out of the wall, toward the harbour */
  function add(a, b, normal, width = .2) {
    const along = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const across = along.clone().cross(new THREE.Vector3(...normal)).normalize().multiplyScalar(width / 2)
    const near = Math.exp((((a[0] * SUN.x + a[2] * SUN.z) / (Math.hypot(a[0], a[2]) || 1)) - 1) * 4)
    const k = .1 + .9 * near
    const corner = (p, s) => [p[0] + across.x * s, p[1] + across.y * s, p[2] + across.z * s]
    for (const p of [corner(a, -1), corner(b, -1), corner(b, 1), corner(a, -1), corner(b, 1), corner(a, 1)]) {
      positions.push(...p)
      colours.push(1.11 * k, .24 * k, .05 * k)
    }
  }
  function mesh() {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3))
    const out = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }))
    out.name = 'Meridian / sun edges'
    return out
  }
  return { add, mesh }
}

// The people at her rail: the rising sun runs a warm edge along hair, shoulders and cheek, and the
// blue of the sky fills the rest just enough to tell one coat from another. One shared strength, so a
// material that outlives the ending is left exactly as it was (0).
export const RIM = { value: 0 }
/** @param {THREE.Object3D} root */
export function catchSun(root) {
  root.traverse((/** @type {any} */ node) => {
    for (const material of [node.material].flat()) {
      if (!material?.isMeshStandardMaterial || material.userData.catchSun) continue
      material.userData.catchSun = true
      // Pale hair takes the sky's blue several times as strongly as a coat: it gets a weak warm fill,
      // and stays a warm grey under the blue light of the sky.
      const hair = /hair/i.test(material.name + node.name)
      const fill = hair
        ? 'diffuseColor.rgb *= mix(vec3(1.), vec3(.68,.56,.46), sunRim);\n totalEmissiveRadiance += sunRim * (diffuseColor.rgb*vec3(.07,.055,.045) + vec3(.0006,.0008,.0015))*above;'
        : 'totalEmissiveRadiance += sunRim * (diffuseColor.rgb*.8 + .006)*vec3(.1,.15,.27)*above;'
      const before = material.onBeforeCompile, key = material.customProgramCacheKey()
      material.onBeforeCompile = (shader, renderer) => {
        before.call(material, shader, renderer)
        shader.uniforms.sunRim = RIM
        shader.fragmentShader = 'uniform float sunRim;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          {
            float edge = pow(1. - clamp(abs(dot(normal, normalize(vViewPosition))), 0., 1.), 2.2);
            float sunward = smoothstep(-.25, .65, dot(normal, normalize((viewMatrix*vec4(.66,.42,-.62,0.)).xyz)));
            float above = .65 + .35*dot(normal, normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz));
            totalEmissiveRadiance += sunRim * vec3(1.5,.5,.13)*edge*sunward;
            ${fill}
          }`)
      }
      material.customProgramCacheKey = () => key + (hair ? ' catch-sun hair' : ' catch-sun')
      material.needsUpdate = true
    }
  })
}

// Two plumes: soft puffs that rise, lean on the wind, widen and thin out.
function smoke(sources, shared) {
  const each = 24
  const geometry = new THREE.InstancedBufferGeometry()
  const quad = new THREE.PlaneGeometry(1, 1)
  geometry.index = quad.index
  geometry.setAttribute('position', quad.attributes.position)
  geometry.setAttribute('uv', quad.attributes.uv)
  const from = [], seed = []
  sources.forEach((source, s) => {
    for (let i = 0; i < each; i++) {
      from.push(...source)
      seed.push(i / each + s * .37)
    }
  })
  geometry.setAttribute('from', new THREE.InstancedBufferAttribute(new Float32Array(from), 3))
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(seed), 1))
  geometry.instanceCount = seed.length
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, uniforms: { dawn: shared.dawn, clock: shared.clock },
    vertexShader: `uniform float clock; attribute vec3 from; attribute float seed; varying vec2 q; varying float age, id; varying vec3 toward;
      void main(){
        age=fract(seed+clock*.04); id=seed; q=uv;
        vec3 at=from + vec3(-age*age*9. + sin(age*11.+seed*31.)*.5*age, age*12., sin(seed*17.+clock*.2)*age*.8);
        vec4 w=modelMatrix*vec4(at,1.);
        toward=w.xyz-cameraPosition;
        vec4 v=viewMatrix*w;
        v.xy+=position.xy*(.8+age*4.2);
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader: `uniform float dawn; varying vec2 q; varying float age, id; varying vec3 toward;
      ${NOISE}
      ${DAWN}
      void main(){
        float soft=max(0., 1.-length(q-.5)*2.);
        float a=soft*soft*(.55+.9*mFbm(q*3.+id*19.))*smoothstep(0.,.07,age)*(1.-age)*.75*dawn;
        gl_FragColor=vec4(mix(vec3(.2,.155,.19), vec3(.62,.27,.16), sunNear(toward)), min(a,.7));
        #include <colorspace_fragment>
      }`
  }))
  mesh.name = 'Meridian / smoke'
  mesh.frustumCulled = false
  return mesh
}

// A few gulls, wheeling slowly: one geometry, rewritten each frame.
function gulls(shared) {
  const random = rand(77)
  const flock = [[4, 8.5, -31, 5], [13, 11, -44, 8], [-7, 10, -39, 6], [15, 6.5, -27, 4], [1, 14, -56, 9]]
    .map(([x, y, z, radius]) => ({ x, y, z, radius, phase: random() * 6.28, speed: (.6 + random() * .5) / radius * (random() < .5 ? -1 : 1) }))
  // Per wing: root front, root back, elbow, tip. [out, lift, forward], lift scaled by the beat.
  const root = [0, 0, .15], tail = [0, 0, -.15], elbow = [.45, 1.1, .06], tip = [.98, .75, -.2]
  const shape = [root, tail, elbow, elbow, tail, tip]
  const positions = new Float32Array(flock.length * shape.length * 2 * 3)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage))
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0x1c1826, fog: false, transparent: true, side: THREE.DoubleSide }))
  mesh.name = 'Meridian / gulls'
  mesh.frustumCulled = false
  function update() {
    const clock = shared.clock.value
    let n = 0
    for (const g of flock) {
      const a = g.phase + clock * g.speed
      const x = g.x + Math.cos(a) * g.radius, z = g.z + Math.sin(a) * g.radius, y = g.y + Math.sin(a * 1.7) * .8
      const way = Math.sign(g.speed), fx = -Math.sin(a) * way, fz = Math.cos(a) * way
      // Beat for a while, then glide.
      const lift = .12 + Math.sin(clock * 6 + g.phase * 3) * .34 * Math.max(0, Math.sin(clock * .5 + g.phase))
      for (const side of [-1, 1]) for (const [out, up, ahead] of shape) {
        positions[n++] = x + fz * out * side + fx * ahead
        positions[n++] = y + up * lift
        positions[n++] = z - fx * out * side + fz * ahead
      }
    }
    geometry.attributes.position.needsUpdate = true
    mesh.material.opacity = shared.dawn.value
  }
  return { mesh, update }
}

/** @param {number[][]} chimneys two chimney tops  @param {{dawn:{value:number},clock:{value:number}}} shared */
export function createDawnLife(chimneys, shared) {
  const group = new THREE.Group()
  group.name = 'Meridian / morning'
  const birds = gulls(shared)
  group.add(smoke(chimneys, shared), birds.mesh)
  group.visible = false
  return {
    group,
    update() {
      group.visible = shared.dawn.value > .01
      if (group.visible) birds.update()
    }
  }
}
