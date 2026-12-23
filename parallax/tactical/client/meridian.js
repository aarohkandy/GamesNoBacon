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
//   harbour.board()                        her deck at dawn: sky, sea, sunrise and the town remain
//   harbour.dispose()
// Sky, sea and dawn follow scene.fog's colour and density, so set those and nothing else.
import * as THREE from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { batch, at, block, rand, stoneMaterial, metalMaterial, NOISE } from './meridian-stone.js'
import { createGreatLamp, LENS_Y, BEAM } from './meridian-lamp.js'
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
        float cloud=smoothstep(.3,.8,mFbm(p)+.25*mFbm(p*3.1));
        // Night lifts the sky well above the fog colour; a dawn fog is already bright enough.
        float night=1.-dawn;
        vec3 c=mix(haze*mix(1.5,6.5,night), haze*mix(.55,2.2,night), smoothstep(.0,.45,h));
        // The moon behind broken overcast: the source of the cold light on the stones.
        vec3 toMoon=normalize(vec3(-.3,.27,-.9));
        float moon=max(0., dot(r, toMoon));
        float disc=smoothstep(.99955,.99968,moon);
        c = mix(c, haze*mix(1.15,3.2,night), cloud*smoothstep(.0,.2,h));
        c += vec3(.5,.62,.9) * (disc*(1.-cloud*.8)*.9 + pow(moon,700.)*.1 + pow(moon,60.)*.035) * (1.-dawn);
        // Cloud edges near the moon catch it.
        c += vec3(.4,.5,.75) * cloud*(1.-cloud)*4. * (pow(moon,14.)*.09+.004) * (1.-dawn);
        // Distant hills: a far ridge in the haze and a nearer, darker one.
        float az=atan(r.x,-r.z);
        float farRidge=.07+.13*mFbm(vec2(az*2.3,1.7))+.015*mFbm(vec2(az*11.,4.));
        float nearRidge=.02+.085*mFbm(vec2(az*3.9+9.,5.2))+.01*mFbm(vec2(az*19.,2.));
        float east=pow(max(0.,dot(normalize(vec3(r.x,0.,r.z)), vec3(.6,0.,-.8))),3.);
        float low=exp(-h*9.);
        c += dawn*(vec3(.075,.092,.125)*(1.-h*.7) + vec3(.34,.2,.11)*low*east) * (1.-cloud*.55*(1.-low));
        c = mix(c, haze*mix(.85,3.3,night), 1.-smoothstep(farRidge-.002,farRidge+.002,r.y));
        c = mix(c, haze*mix(.6,1.7,night), 1.-smoothstep(nearRidge-.0015,nearRidge+.0015,r.y));
        // First sun, just clear of the far ridge.
        float sun=max(0., dot(r, normalize(vec3(.6,.128,-.79))));
        c += dawn*vec3(1.,.52,.2) * (smoothstep(.99976,.99984,sun)*9. + pow(sun,500.)*1.1 + pow(sun,40.)*.3 + pow(sun,7.)*.07);
        c = mix(c, haze*mix(1.,3.,night), smoothstep(.006,-.012,r.y));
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
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, clock: { value: 0 }, haze: { value: null }, density: { value: .01 },
        lampAt: { value: null }, dawn: { value: 0 }, lampPower: { value: 0 }, beamDir: { value: null }, beamHalf: { value: .07 } },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vWorld;
        void main(){
          vUv=textureMatrix*vec4(position,1.);
          vec4 w=modelMatrix*vec4(position,1.); vWorld=w.xyz;
          gl_Position=projectionMatrix*viewMatrix*w;
        }`,
      fragmentShader: `uniform sampler2D tDiffuse; uniform float clock, density, dawn; uniform vec3 haze, lampAt; varying vec4 vUv; varying vec3 vWorld;
        ${NOISE}
        ${BEAM}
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
          c=mix(haze*mix(2.,1.,min(1.,haze.b*6.)), c, exp(-density*density*far*far*.55));
          // The beam on the chop: a long broken path running out to whatever it points at.
          vec3 to=vWorld-lampAt;
          float chop=pow(clamp(.5+dot(slope, normalize(eye.xz))*7.+(mNoise(p*vec2(2.1,2.6)+clock*.8)-.5)*1.6, 0., 1.), 3.);
          c+=vec3(1.,.64,.32)*min(lampOn(to),1.2)*(.012+chop*.5)*smoothstep(3.,14.,length(to));
          float toSun=pow(max(0., dot(normalize(-eye.xz), normalize(vec2(.6,-.79)))), 120.);
          c+=vec3(1.,.5,.18)*dawn*toSun*(.05+chop*1.3)*smoothstep(6.,30.,far);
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
  const glass = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.9, .85) })
  const extras = new THREE.Group()
  for (const [x, z] of lamps) {
    const s = -Math.sign(x)
    iron.add(new THREE.CylinderGeometry(.055, .1, 3.4, 12), at(x, 1.7, z))
    iron.add(new THREE.CylinderGeometry(.14, .2, .26, 12), at(x, .13, z))
    iron.add(new THREE.CylinderGeometry(.03, .03, .62, 8), at(x + s * .29, 3.36, z, 0, 0, Math.PI / 2))
    iron.add(new THREE.CylinderGeometry(.07, .26, .2, 18, 1, true), at(x + s * .58, 3.3, z))
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(.075, 12, 9), glass)
    bulb.position.set(x + s * .58, 3.2, z)
    const light = new THREE.PointLight(0xffc084, 26, 17, 1.7)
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
function town(beam) {
  const random = rand(2114)
  const stone = batch()
  const spots = []
  const arcs = [[-1.7, -.26], [.2, 1.7], [2.1, 4.18]]
  // A unit gable: ridge along X, eaves at y=0, apex at y=1.
  const gable = new THREE.ExtrudeGeometry(new THREE.Shape([[-.5, 0], [.5, 0], [0, 1]].map(([x, y]) => new THREE.Vector2(x, y))), { depth: 1, bevelEnabled: false })
  gable.translate(0, 0, -.5).rotateY(Math.PI / 2)
  const ground = SEA + 1.2
  // The town climbs away from its quay, so every house stands on something.
  const rise = range => ground + Math.max(0, range - 60) / 72 * 6
  for (const [from, to] of arcs) {
    for (let a = from; a < to;) {
      const range = 60 + random() ** 1.5 * 62
      const w = 6 + random() * 9, h = 4 + random() ** 2 * 11, d = 7
      const x = Math.sin(a) * range, z = -Math.cos(a) * range - 6, turn = -a + (random() - .5) * .3
      const base = rise(range), paint = random(), tint = new THREE.Color().setScalar(.07 + random() * .09)
      if (paint < .22) tint.setRGB(.2, .072, .042) // brick red
      else if (paint < .42) tint.setRGB(.21, .14, .065) // ochre render
      stone.add(new THREE.BoxGeometry(w, h + 3, d), at(x, base + h / 2 - 1.5, z, turn), tint)
      // Slate roofs and chimneys, so no two skylines read as a row of boxes.
      const peak = 2 + random() * 2.6, endOn = random() < .6
      // Most show the street a pointed gable; the rest a long slate slope.
      if (endOn) stone.add(gable, at(x, base + h, z, turn + Math.PI / 2, 0, 0, d + .5, peak + .6, w + .5), tint)
      stone.add(gable, endOn ? at(x, base + h + .25, z, turn + Math.PI / 2, 0, 0, d + .9, peak + .6, w + .9)
        : at(x, base + h, z, turn, 0, 0, w + .7, peak, d + .9), 0x262a31)
      for (let k = 0; k < 3; k++) if (random() < .75) {
        const u = (random() - .5) * w * .8
        const roof = endOn ? (peak + .6) * (1 - Math.abs(u) / (w / 2 + .25)) : peak
        const cx = x + Math.cos(turn) * u, cz = z - Math.sin(turn) * u, tall = 1.4 + random() * 1.2
        stone.add(new THREE.BoxGeometry(.75, tall, .75), at(cx, base + h + roof + tall / 2 - .5, cz, turn), 0x2a1d19)
        stone.add(new THREE.BoxGeometry(.95, .16, .95), at(cx, base + h + roof + tall - .5, cz, turn), 0x4a4642)
      }
      const nx = Math.sin(turn), nz = Math.cos(turn), ux = nz, uz = -nx
      for (let row = 1.1 + random() * .7; row < h - .9; row += 1.9 + random() * .9)
        for (let u = -w / 2 + .9 + random() * .6; u < w / 2 - .8; u += 1.4 + random() * 1.1) {
          if (random() > .55) continue
          const y = base + row + (random() - .5) * .3
          spots.push([x + ux * u + nx * (d / 2 + .06), y, z + uz * u + nz * (d / 2 + .06), turn, .7 + random() * .6, .75 + random() * .6])
        }
      a += (w + .6 + random() * 3) / range
    }
    // The land the town stands on, its quay wall and the pale coping that draws the waterline.
    const land = new THREE.RingGeometry(56, 132, 48, 12, Math.PI / 2 - to, to - from).rotateX(-Math.PI / 2)
    const seat = land.attributes.position
    for (let i = 0; i < seat.count; i++) seat.setY(i, rise(Math.hypot(seat.getX(i), seat.getZ(i))) - .02)
    land.computeVertexNormals()
    stone.add(land, at(0, 0, -6), 0x17191b)
    for (let a = from; a < to; a += .05) {
      const x = Math.sin(a) * 56.5, z = -Math.cos(a) * 56.5 - 6
      stone.add(new THREE.BoxGeometry(3.4, 1.9, 1.4), at(x, SEA + .25, z, -a), 0x111213)
      stone.add(new THREE.BoxGeometry(3.4, .22, 1.7), at(x, ground + .08, z, -a), 0x6a6862)
      if (random() < .35) stone.add(new THREE.CylinderGeometry(.14, .18, .8, 6), at(x, ground + .55, z), 0x1a1a1a)
    }
  }
  gable.dispose()
  // The hills behind the town, one line all round the harbour.
  const crest = [], face = []
  for (let i = 0; i <= 126; i++) {
    const a = i / 126 * Math.PI * 2, x = Math.sin(a) * 160, z = -Math.cos(a) * 160 - 6
    const top = 15 + 7 * Math.sin(a * 3 + 1) + 4 * Math.sin(a * 7 + 4) + 1.6 * Math.sin(a * 19) + .7 * Math.sin(a * 47)
    crest.push(x, SEA, z, x, top, z)
    if (i < 126) face.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3)
  }
  const hills = new THREE.BufferGeometry()
  hills.setIndex(face)
  hills.setAttribute('position', new THREE.Float32BufferAttribute(crest, 3))
  hills.computeVertexNormals()
  stone.add(hills, at(0, 0, 0), 0x0d1210)
  // A church tower, the thing you steer by: shaft, cornice, belfry, pinnacles and spire.
  const tower = (geometry, y, turn = .75, dx = 0, dz = 0) => stone.add(geometry, at(-52 + dx, y, -66 + dz, turn), 0x232427)
  tower(new THREE.BoxGeometry(4.6, 21, 4.6), 9)
  tower(new THREE.BoxGeometry(5.6, .6, 5.6), 19.8)
  tower(new THREE.BoxGeometry(3.9, 4.4, 3.9), 22.3)
  tower(new THREE.BoxGeometry(4.6, .45, 4.6), 24.7)
  for (let i = 0; i < 4; i++) {
    const a = .75 + Math.PI / 4 + i * Math.PI / 2
    tower(new THREE.ConeGeometry(.35, 2.6, 6), 26.2, 0, Math.sin(a) * 2.9, Math.cos(a) * 2.9)
  }
  tower(new THREE.ConeGeometry(2.3, 11, 8), 30.4)

  const group = new THREE.Group()
  group.name = 'Meridian / town'
  const wall = new THREE.MeshLambertMaterial({ vertexColors: true, fog: false })
  wall.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, beam)
    shader.vertexShader = 'varying vec3 vAt, vOut;\n' + shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n vAt = (modelMatrix*vec4(transformed,1.)).xyz; vOut = normalize(mat3(modelMatrix)*objectNormal);')
    shader.fragmentShader = `uniform vec3 haze, lampAt; varying vec3 vAt, vOut;\n${BEAM}\n` + shader.fragmentShader
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        vec3 to = vAt - lampAt;
        float facing = max(0., dot(normalize(vOut), -normalize(to)));
        totalEmissiveRadiance += vec3(1.,.62,.3) * lampOn(to) * (.12 + facing) * diffuseColor.rgb * 4.5;
      }`)
      // A thinner haze than the scene's, so the far shore keeps its shape.
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb = mix(haze*mix(3.,1.,min(1.,haze.b*6.)), gl_FragColor.rgb, exp(-dot(vAt-cameraPosition, vAt-cameraPosition)*.00005));')
  }
  const shells = stone.mesh(wall, 'Meridian / houses')
  const windows = new THREE.InstancedMesh(new THREE.PlaneGeometry(.62, .94), new THREE.MeshBasicMaterial({ fog: false, toneMapped: true }), spots.length)
  const dummy = new THREE.Object3D()
  spots.forEach(([x, y, z, turn, wide, tall], i) => {
    dummy.position.set(x, y, z)
    dummy.scale.set(wide, tall, 1)
    dummy.rotation.set(0, turn, 0)
    dummy.updateMatrix()
    windows.setMatrixAt(i, dummy.matrix)
  })
  // Nearest the pier wakes first, so a rising count is a wave running out from the quay.
  const order = spots.map(([x, , z], i) => ({ i, k: Math.hypot(x - LAMP.x, z - LAMP.z) + random() * 7 })).sort((a, b) => a.k - b.k)
  const rank = new Int32Array(spots.length)
  order.forEach((o, r) => { rank[o.i] = r })
  const seeds = spots.map(() => [random(), random()])
  const colour = new THREE.Color()
  const glow = new Float32Array(spots.length)
  let wanted = 0, settled = false, dayGlass = 0 // unlit panes mirror the dawn sky
  const paint = i => {
    const [a, b] = seeds[i]
    // An unlit window is wet glass: barely there.
    const warm = (rank[i] < 27 ? 1.6 : .2 + a * .55) * glow[i]
    const pane = .004 + dayGlass * (.05 + a * .05)
    windows.setColorAt(i, colour.setRGB(pane + warm, pane * 1.2 + warm * (.5 + b * .16), pane * 1.6 + warm * (.16 + b * .12)))
  }
  spots.forEach((_, i) => paint(i))
  function light(count) {
    count = Math.min(spots.length, Math.floor(count))
    if (count !== wanted) settled = false
    wanted = count
  }
  // Each window comes up over half a second: a town waking, never a flash.
  function update(dt) {
    if (settled) return
    settled = true
    spots.forEach((_, i) => {
      const target = rank[i] < wanted ? 1 : 0
      if (glow[i] === target) return
      glow[i] = target > glow[i] ? Math.min(target, glow[i] + dt * 2) : Math.max(target, glow[i] - dt * 2)
      paint(i)
      settled = false
    })
    windows.instanceColor.needsUpdate = true
  }
  group.add(shells, windows)
  // At dawn the order is shuffled, so a falling count puts windows out one by one, all over town.
  function scatter() {
    for (let i = rank.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1)), held = rank[i]
      rank[i] = rank[j]
      rank[j] = held
    }
    dayGlass = 1
    spots.forEach((_, i) => paint(i))
    windows.instanceColor.needsUpdate = true
    settled = false
  }
  return { group, total: spots.length, light, update, scatter }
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
  const beam = { ...great.uniforms, lampAt: { value: new THREE.Vector3() }, haze: shared.haze }
  const across = town(beam)
  const morrow = createMorrow()
  morrow.group.position.set(-9, SEA, -88)
  morrow.group.rotation.y = .5
  group.add(dome, water, dock, great.group, across.group, morrow.group)
  set.add(group)
  const sea_ = /** @type {THREE.ShaderMaterial} */ (water.material).uniforms
  Object.assign(sea_, { dawn: shared.dawn, lampAt: beam.lampAt, lampPower: beam.lampPower, beamDir: beam.beamDir, beamHalf: beam.beamHalf })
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
      across.update(dt)
      great.group.getWorldPosition(beam.lampAt.value).y += LENS_Y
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
      great.set(0)
      across.scatter()
      for (const part of [dock, great.group, morrow.group]) part.visible = false // the town stays, across the water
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
