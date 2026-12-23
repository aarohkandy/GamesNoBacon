// Port Meridian, the last place: stone pier, the great Fresnel lamp, black harbour, fog, the town
// across the water and the Morrow. Environment only; lamp-set.js stages people, words and camera.
// Coordinates are those of lamp-set.js's `set` group: pier head at z=-7.2, pier x in [-4.7, 4.7],
// deck y=0, lamp at (2.1, 0, -4.2), the Morrow out toward -Z.
//
//   const harbour = createHarbour(set)     set = a Group already inside the render scene
//   harbour.lamp(level 0..1, spread 0..1, yaw?)   spread 0 = narrow, 1 = wide; yaw 0 = -Z, + = left;
//                                                 omit yaw and the beam finds the Morrow
//   harbour.ship.position / .rotation      move the Morrow (bow = +Z)
//   harbour.shipLit(k 0..1)                her forty windows
//   harbour.houses.light(count), .total    town windows; the first 27 are the bright earned ones
//   harbour.update(dt, eye)                every frame; eye = world camera position (pose works)
//   harbour.board()                        her deck at dawn: only sky and sea remain
//   harbour.dispose()
// Sky, sea and dawn follow scene.fog's colour and density, so set those and nothing else.
import * as THREE from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { batch, at, block, rand, stoneMaterial, metalMaterial, NOISE } from './meridian-stone.js'
import { createGreatLamp, LENS_Y } from './meridian-lamp.js'
import { createMorrow } from './meridian-ferry.js'
import { textured } from './blackout-textures.js'

const SEA = -1.5
export const LAMP = Object.freeze({ x: 2.1, y: LENS_Y, z: -4.2 })

function sky(shared) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(520, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: shared,
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float dawn, clock; uniform vec3 haze; varying vec3 d;
      ${NOISE}
      void main(){
        vec3 r=normalize(d);
        float h=max(r.y,0.);
        vec2 p=r.xz/(h+.22)*1.6 + vec2(clock*.006,0.);
        float cloud=smoothstep(.35,.85,mFbm(p)+.25*mFbm(p*3.1));
        vec3 c=mix(haze*2.1, haze*.45, smoothstep(.0,.4,h));
        c += haze*1.7*cloud*smoothstep(.02,.16,h)*(1.-h*.6);
        // The moon behind the overcast: the source of the cold light on the stones.
        float moon=max(0., dot(r, normalize(vec3(-.42,.34,-.84))));
        c += vec3(.55,.66,.9) * (pow(moon,900.)*.5 + pow(moon,40.)*.06) * (1.-cloud*.7) * (1.-dawn);
        float east=pow(max(0.,dot(normalize(vec3(r.x,0.,r.z)), vec3(.34,0.,-.94))),3.);
        float low=exp(-h*9.);
        c += dawn*(vec3(.075,.092,.125)*(1.-h*.7) + vec3(.34,.2,.11)*low*east) * (1.-cloud*.55*(1.-low));
        c = mix(c, haze, smoothstep(.03,-.01,r.y));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }))
  mesh.name = 'Meridian / sky'
  mesh.frustumCulled = false
  mesh.renderOrder = -10
  return mesh
}

// Black harbour water: a mirror broken by wind ripple, so every lamp becomes a long trembling stroke.
function sea(shared) {
  const water = new Reflector(new THREE.PlaneGeometry(1100, 1100), {
    textureWidth: 960, textureHeight: 540, multisample: 0, clipBias: .003,
    shader: {
      name: 'MeridianSea',
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, clock: { value: 0 }, haze: { value: null }, density: { value: .01 } },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vWorld;
        void main(){
          vUv=textureMatrix*vec4(position,1.);
          vec4 w=modelMatrix*vec4(position,1.); vWorld=w.xyz;
          gl_Position=projectionMatrix*viewMatrix*w;
        }`,
      fragmentShader: `uniform sampler2D tDiffuse; uniform float clock, density; uniform vec3 haze; varying vec4 vUv; varying vec3 vWorld;
        ${NOISE}
        float height(vec2 p){
          return sin(p.x*.23+p.y*.51+clock*.9)*.055 + sin(-p.x*.71+p.y*.37+clock*1.4)*.026
            + mNoise(p*1.3+vec2(clock*.5,clock*.21))*.05 + mNoise(p*3.7-vec2(clock*.6,-clock*.34))*.018;
        }
        void main(){
          vec3 eye=cameraPosition-vWorld;
          float far=length(eye);
          vec2 p=vWorld.xz;
          float e=.09;
          vec2 slope=vec2(height(p+vec2(e,0.))-height(p-vec2(e,0.)), height(p+vec2(0.,e))-height(p-vec2(0.,e)))/(2.*e);
          slope *= 1./(1.+far*.012);
          vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
          vec2 uv=vUv.xy/vUv.w;
          float reach=clamp(9./(far+6.),.025,.3);
          vec3 refl=vec3(0.); float total=0.;
          float jitter=mHash(gl_FragCoord.xy+fract(clock)*17.);
          for(int i=0;i<7;i++){
            float k=(float(i)+jitter)/7.-.5, w=1.-abs(k)*1.5;
            vec2 q=uv+vec2(slope.x*.16, slope.y*.3 + k*reach*(.35+abs(slope.y)*5.));
            refl+=texture2D(tDiffuse,clamp(q,.001,.999)).rgb*w; total+=w;
          }
          refl/=total;
          float cosine=clamp(dot(n,normalize(eye)),0.,1.);
          float fresnel=.035+.965*pow(1.-cosine,4.);
          vec3 c=mix(vec3(.0007,.0017,.0016), refl, clamp(fresnel*1.25,0.,1.));
          c=mix(haze, c, exp(-density*density*far*far*.55));
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    }
  })
  const uniforms = /** @type {THREE.ShaderMaterial} */ (water.material).uniforms
  uniforms.haze.value = shared.haze.value
  water.rotation.x = -Math.PI / 2
  water.position.set(0, SEA, -150)
  water.userData.skipDeckReflection = true
  water.name = 'Meridian / sea'
  return water
}

// The pier: setts and flags underfoot, coursed ashlar down into the water, iron along the edges.
function pier() {
  const random = rand(1847)
  const stone = batch(), iron = batch(), rope = batch(), wood = batch()
  const tone = (base = .58, range = .38) => new THREE.Color().setScalar(base + random() * range)
  const north = -7.2, south = 26, width = 9.4

  // Flags: staggered courses across the pier, each stone settled a little differently.
  for (let z = north + .5; z < south; z += .74) {
    let x = -width / 2 + .46
    while (x < width / 2 - .5) {
      const w = Math.min(width / 2 - .46 - x, .72 + random() * .9)
      if (w < .3) break
      stone.add(block(w - .022, .2, .72, random, .009), at(x + w / 2, -.1 - random() * .016, z, (random() - .5) * .014, (random() - .5) * .012, (random() - .5) * .012), tone())
      x += w
    }
  }
  // Coping: long raised stones at each edge and across the head.
  for (let z = north + .5; z < south; z += 1.62) for (const side of [-1, 1])
    stone.add(block(.5, .34, 1.6, random), at(side * (width / 2 - .21), -.03, z + .4), tone(.72, .25))
  for (let x = -width / 2 + .7; x < width / 2; x += 1.3)
    stone.add(block(1.28, .34, .5, random), at(x, -.03, north + .14), tone(.72, .25))
  // Faces: ashlar courses to below the waterline.
  for (let row = 0; row < 5; row++) {
    const y = -.4 - row * .42
    for (let z = north + .4; z < south; z += 1.36) for (const side of [-1, 1])
      stone.add(block(.5, .4, 1.34, random, .03), at(side * (width / 2 - .2 + random() * .035), y, z + (row % 2) * .68), tone(.45, .35))
    for (let x = -width / 2 + .5 + (row % 2) * .6; x < width / 2; x += 1.2)
      stone.add(block(1.18, .4, .5, random, .03), at(x, y, north + .2 + random() * .03), tone(.45, .35))
  }
  stone.add(new THREE.BoxGeometry(width - .7, 2.6, south - north - .7), at(0, -1.5, (north + south) / 2), 0x34322f)

  // Cast iron bollards, waisted and capped, with a chain slung between some.
  const profile = [[.2, 0], [.19, .06], [.12, .14], [.11, .42], [.17, .5], [.18, .56], [.13, .62], [0, .64]].map(([x, y]) => new THREE.Vector2(x, y))
  const bollard = new THREE.LatheGeometry(profile, 20)
  const posts = [[-4.05, -6.4], [4.1, -.8], [4.1, 4.8], [4.1, 10.4], [-4.1, -1], [-4.1, 4.6], [-4.1, 14], [4.1, 19]]
  for (const [x, z] of posts) iron.add(bollard, at(x, .1, z, random() * 6), 0xffffff)
  const link = new THREE.TorusGeometry(.055, .014, 6, 10)
  for (const [a, b] of [[posts[1], posts[2]], [posts[2], posts[3]], [posts[4], posts[5]]]) {
    const n = Math.round(Math.abs(b[1] - a[1]) / .085)
    for (let i = 0; i <= n; i++) {
      const t = i / n
      iron.add(link, at(a[0] + (b[0] - a[0]) * t, .6 - Math.sin(t * Math.PI) * .34, a[1] + (b[1] - a[1]) * t, i % 2 ? Math.PI / 2 : 0, Math.PI / 2 * (i % 2), 0, 1, 1.4, 1))
    }
  }
  // Mooring rope coiled by the second bollard, and its tail over the edge.
  const coil = []
  for (let i = 0; i <= 200; i++) {
    const t = i / 200, a = t * Math.PI * 9, r = .18 + t * .26
    coil.push(new THREE.Vector3(-3.25 + Math.cos(a) * r, .04 + Math.sin(a * .37) * .012, -1.9 + Math.sin(a) * r))
  }
  coil.push(new THREE.Vector3(-3.8, .09, -1.3), new THREE.Vector3(-4.55, .14, -1.1), new THREE.Vector3(-4.82, -.7, -1))
  rope.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil), 700, .033, 6), at(0, 0, 0), 0x8a7351)

  // Fish boxes and a ladder down the seaward side.
  for (const [x, y, z, a] of [[-3.3, 0, 1.6, .2], [-3.36, .34, 1.64, -.12], [-3.2, 0, .7, 1.3], [3.3, 0, 7.4, .5]]) {
    for (let k = 0; k < 3; k++) for (const s of [-1, 1]) {
      wood.add(new THREE.BoxGeometry(.74, .085, .022), at(x + Math.sin(a) * s * .23, y + .06 + k * .11, z + Math.cos(a) * s * .23, a), tone(.4, .3))
      wood.add(new THREE.BoxGeometry(.022, .085, .46), at(x + Math.cos(a) * s * .36, y + .06 + k * .11, z - Math.sin(a) * s * .36, a), tone(.4, .3))
    }
    wood.add(new THREE.BoxGeometry(.7, .025, .44), at(x, y + .02, z, a), tone(.3, .2))
  }
  for (const s of [-.22, .22]) iron.add(new THREE.CylinderGeometry(.025, .025, 2.7, 8), at(-width / 2 - .08, -.7, -4 + s))
  for (let y = -1.7; y < .5; y += .28) iron.add(new THREE.CylinderGeometry(.018, .018, .44, 6), at(-width / 2 - .08, y, -4, Math.PI / 2))

  // Two hooded sodium lamps on iron posts.
  const lamps = [[-3.9, -3.4], [3.9, 8.6]]
  const glass = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 3.4, .6) })
  const extras = new THREE.Group()
  for (const [x, z] of lamps) {
    const s = -Math.sign(x)
    iron.add(new THREE.CylinderGeometry(.055, .1, 3.4, 12), at(x, 1.7, z))
    iron.add(new THREE.CylinderGeometry(.14, .2, .26, 12), at(x, .13, z))
    iron.add(new THREE.CylinderGeometry(.03, .03, .62, 8), at(x + s * .29, 3.36, z, 0, 0, Math.PI / 2))
    iron.add(new THREE.CylinderGeometry(.07, .26, .2, 18, 1, true), at(x + s * .58, 3.3, z))
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(.075, 12, 9), glass)
    bulb.position.set(x + s * .58, 3.2, z)
    const light = new THREE.PointLight(0xff8a2c, 26, 17, 1.7)
    light.position.set(x + s * .62, 3.05, z)
    extras.add(bulb, light)
  }

  const { map, normalMap, roughnessMap } = textured('planks')
  const group = new THREE.Group()
  group.name = 'Meridian / pier'
  group.add(stone.mesh(stoneMaterial(), 'Meridian / stone'),
    iron.mesh(metalMaterial(0x1d1b19, { roughness: .42, amount: .7 }), 'Meridian / iron'),
    rope.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, normalMap: textured('plaster').normalMap }), 'Meridian / rope'),
    wood.mesh(new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap, vertexColors: true, roughness: .75 }), 'Meridian / boxes'),
    extras)
  return group
}

// Port Meridian across the water: roofs against the haze, and every window that can come back on.
function town() {
  const random = rand(2114)
  const stone = batch()
  const spots = []
  const arcs = [[-1.7, -.26], [.2, 1.7], [2.1, 4.18]]
  for (const [from, to] of arcs) {
    for (let a = from; a < to;) {
      const range = 56 + random() ** 1.5 * 66
      const w = 6 + random() * 9, h = 5 + random() ** 2 * 13, d = 7
      const x = Math.sin(a) * range, z = -Math.cos(a) * range - 6, turn = -a + (random() - .5) * .3
      const tint = new THREE.Color().setScalar(.04 + random() * .05)
      stone.add(new THREE.BoxGeometry(w, h, d), at(x, SEA + 1.2 + h / 2, z, turn), tint)
      // Pitched roof and chimneys, so no two skylines read as a row of boxes.
      const roof = new THREE.CylinderGeometry(d * .62, d * .62, w + .3, 3, 1)
      stone.add(roof, at(x, SEA + 1.2 + h + d * .14, z, turn, 0, Math.PI / 2, .48, 1, 1), tint)
      for (let k = 0; k < 2; k++) if (random() < .6)
        stone.add(new THREE.BoxGeometry(.7, 1.9, .7), at(x + Math.cos(turn) * (random() - .5) * w * .7, SEA + 1.2 + h + 1.9, z - Math.sin(turn) * (random() - .5) * w * .7, turn), tint)
      const nx = Math.sin(turn), nz = Math.cos(turn), ux = nz, uz = -nx
      for (let row = 1.5; row < h - 1; row += 2.3) for (let u = -w / 2 + 1.2; u < w / 2 - 1; u += 1.9)
        if (random() < .55) spots.push([x + ux * u + nx * (d / 2 + .06), SEA + 1.2 + row, z + uz * u + nz * (d / 2 + .06), turn])
      a += (w + .6 + random() * 3) / range
    }
    // Quay wall under the houses.
    for (let a = from; a < to; a += .055) stone.add(new THREE.BoxGeometry(3.6, 1.7, 4), at(Math.sin(a) * 58, SEA - .1, -Math.cos(a) * 58 - 6, -a), 0x0c0c0c)
  }
  // A church tower, the thing you steer by.
  stone.add(new THREE.BoxGeometry(4.4, 26, 4.4), at(-52, 11, -66, .75), 0x101010)
  stone.add(new THREE.ConeGeometry(3.4, 10, 4), at(-52, 29, -66, .75 + Math.PI / 4), 0x101010)

  const group = new THREE.Group()
  group.name = 'Meridian / town'
  const shells = stone.mesh(new THREE.MeshLambertMaterial({ vertexColors: true }), 'Meridian / houses')
  const windows = new THREE.InstancedMesh(new THREE.PlaneGeometry(.62, .94), new THREE.MeshBasicMaterial({ fog: false, toneMapped: true }), spots.length)
  const dummy = new THREE.Object3D()
  spots.forEach(([x, y, z, turn], i) => {
    dummy.position.set(x, y, z)
    dummy.rotation.set(0, turn, 0)
    dummy.updateMatrix()
    windows.setMatrixAt(i, dummy.matrix)
  })
  // The 27 earned windows are spread across the whole harbour, the front arcs first.
  const order = spots.map((_, i) => ({ i, k: random() + (spots[i][2] > 20 ? 2 : 0) })).sort((a, b) => a.k - b.k)
  const rank = new Int32Array(spots.length)
  order.forEach((o, r) => { rank[o.i] = r })
  const seeds = spots.map(() => [random(), random()])
  const colour = new THREE.Color()
  let shown = -1
  function light(count) {
    count = Math.min(spots.length, Math.floor(count))
    if (count === shown) return
    shown = count
    spots.forEach((_, i) => {
      const [a, b] = seeds[i]
      // An unlit window is wet glass: barely there.
      if (rank[i] >= count) colour.setRGB(.0016, .0022, .0032)
      else colour.setRGB(1, .5 + b * .16, .16 + b * .12).multiplyScalar(rank[i] < 27 ? 1.6 : .2 + a * .55)
      windows.setColorAt(i, colour)
    })
    windows.instanceColor.needsUpdate = true
  }
  light(0)
  group.add(shells, windows)
  return { group, total: spots.length, light }
}

export function createHarbour(set) {
  const group = new THREE.Group()
  group.name = 'Meridian'
  const shared = { dawn: { value: 0 }, clock: { value: 0 }, haze: { value: new THREE.Color(0x070b12) } }
  const dome = sky(shared)
  const water = sea(shared)
  const dock = pier()
  const great = createGreatLamp()
  great.group.position.set(LAMP.x, 0, LAMP.z)
  const across = town()
  const morrow = createMorrow()
  morrow.group.position.set(-9, SEA, -88)
  morrow.group.rotation.y = .5
  group.add(dome, water, dock, great.group, across.group, morrow.group)
  set.add(group)
  const sea_ = /** @type {THREE.ShaderMaterial} */ (water.material).uniforms
  let clock = 0

  return {
    group, houses: across, ship: morrow.group, shipLit: morrow.setWindows,
    lamp(level, spread = 0, yaw = Math.atan2(LAMP.x - morrow.group.position.x, LAMP.z - morrow.group.position.z)) {
      great.set(level, spread, yaw)
    },
    update(dt, eye) {
      clock += dt
      shared.clock.value = sea_.clock.value = clock
      great.update(dt)
      let root = set
      while (root.parent) root = root.parent
      if (root.fog) {
        shared.haze.value.copy(root.fog.color)
        sea_.density.value = /** @type {THREE.FogExp2} */ (root.fog).density
      }
      const h = shared.haze.value
      shared.dawn.value = THREE.MathUtils.clamp((h.r + h.g + h.b) / 3 / .16 - .08, 0, 1)
      if (eye) dome.position.set(eye.x - set.position.x, 0, eye.z - set.position.z)
    },
    board() {
      for (const part of [dock, great.group, across.group, morrow.group]) part.visible = false
    },
    dispose() {
      set.remove(group)
      water.dispose()
      // Scan textures are shared with the arena (blackout-textures.js) and stay.
      group.traverse((/** @type {any} */ node) => {
        node.geometry?.dispose()
        node.material?.dispose?.()
      })
    }
  }
}
