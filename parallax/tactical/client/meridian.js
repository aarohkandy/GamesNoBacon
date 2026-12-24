// Port Meridian, the last place: stone pier, the great Fresnel lamp, black harbour, fog, the town
// across the water and the Morrow. Environment only; lamp-set.js stages people, words and camera.
// Coordinates are those of lamp-set.js's `set` group: pier head at z=-7.2, pier x in [-4.7, 4.7],
// deck y=0, lamp at (2.1, 0, -4.2), the Morrow out toward -Z.
//
//   const harbour = createHarbour(set)     set = a Group already inside the render scene
//   harbour.lamp(level 0..1, spread 0..1, yaw?)   spread 0 = narrow, 1 = wide; yaw 0 = -Z, + = left;
//                                                 omit yaw and the beam finds the Morrow
//   harbour.fill(k 0..1)                  the lens's rings light from the bottom up: how long you have held
//   harbour.ferry                          her lamps: raise(k) at the rail, flare(k) while she is only a light
//   harbour.aim(lance 0..1, metres, tint)  the beam as a ribbon that ends on her; tint = how warm the lamp is
//   harbour.reach(k, from, to)             while it waits: its light leans from the glass toward `to`
//   harbour.flash(at, k)                   a throw answered on water, house fronts and the ring
//   harbour.ship.position / .rotation      move the Morrow (bow = +Z)
//   harbour.shipLit(k 0..1)                her forty windows
//   harbour.houses.light(count), .total    town windows; the first 27 are the bright earned ones
//   harbour.update(dt, eye)                every frame; eye = world camera position (pose works)
//   harbour.sunrise(k 0..1)                night to full dawn; the sun rises as k does
//   harbour.board()                        her deck at dawn: sky, sea, sunrise and the town remain
//   harbour.dispose()
// The night follows scene.fog's colour and density. The dawn has its own palette (meridian-dawn.js):
// drive it with sunrise(k); without that a bright fog colour switches it on.
import * as THREE from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { batch, at, block, rand, stoneMaterial, metalMaterial, NOISE } from './meridian-stone.js'
import { createGreatLamp, createReach, LENS_Y, BEAM } from './meridian-lamp.js'
import { createMorrow } from './meridian-ferry.js'
import { textured } from './blackout-textures.js'
import { DAWN, SUN, RIM, rims, catchSun, createDawnLife } from './meridian-dawn.js'
import { createRing, ARCH, RING } from './meridian-ring.js'

const SEA = -1.5
// The far quay's lamps: metres from the harbour's middle, their height, and the angle between two of them.
const QUAY_RANGE = 55.9, QUAY_HIGH = 2.9, QUAY_STEP = .17
export const LAMP = Object.freeze({ x: 2.1, y: LENS_Y, z: -4.2 })

function sky(shared) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(520, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: shared,
    // Drawn after everything solid, at the far plane: only the sky that shows is shaded.
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=(projectionMatrix*modelViewMatrix*vec4(position,1.)).xyww; }',
    fragmentShader: `uniform float dawn, clock; uniform vec3 haze; varying vec3 d;
      ${NOISE}
      ${DAWN}
      float streaks(float az, float h){
        return smoothstep(.56,.8, mFbm(vec2(az*2.6+clock*.004, h*19.)) + .28*mFbm(vec2(az*8.-clock*.006, h*52.)) - .1);
      }
      vec3 night(vec3 r, float h, float farRidge, float nearRidge){
        vec2 p=r.xz/(h+.22)*1.6 + vec2(clock*.002,0.);
        float cloud=smoothstep(.5,.95,mFbm(p)+.25*mFbm(p*3.1));
        // Ink overhead, the storm gone: only torn rags of it left, and stars.
        vec3 c=mix(haze*4.2, haze*.9, smoothstep(.0,.5,h));
        c = mix(c, haze*3., cloud*smoothstep(.02,.25,h)*.7);
        vec2 sky=vec2(atan(r.x,-r.z)*260., r.y*300.);
        vec2 cell=floor(sky); float pick=mHash(cell);
        float star=step(.984,pick)*smoothstep(.42,.08,length(fract(sky)-.5-(vec2(mHash(cell+3.),mHash(cell+7.))-.5)*.5));
        c += vec3(.55,.62,.8)*star*(.05+.7*pow(mHash(cell+11.),6.))*smoothstep(.05,.2,h)*(1.-cloud);
        // The last of the storm's light low over the open sea, so roofs, hills and the dark ring have an edge against it.
        c += vec3(.014,.017,.03)*exp(-h*9.)*smoothstep(.2,-.9,r.z);
        c = mix(c, haze*2.6, 1.-smoothstep(farRidge-.002,farRidge+.002,r.y));
        c = mix(c, haze*1.3, 1.-smoothstep(nearRidge-.0015,nearRidge+.0015,r.y));
        return mix(c, haze*2.6, smoothstep(.006,-.012,r.y));
      }
      // Deep blue overhead, through violet and rose, to gold where the sun comes up.
      vec3 morning(vec3 r, float h, float az, float farRidge, float nearRidge){
        float near=sunNear(r);
        vec3 air=dawnAir(r);
        vec3 c=mix(air, mix(vec3(.3,.095,.11), vec3(.62,.17,.12), near), smoothstep(.035,.13,h));
        c=mix(c, vec3(.09,.035,.066), smoothstep(.12,.3,h));
        c=mix(c, vec3(.008,.008,.018), smoothstep(.24,.55,h));
        // Low bars of cloud, lit from below: bright where the cloud ends downward.
        float band=smoothstep(.07,.12,h)*(1.-smoothstep(.27,.4,h));
        float body=streaks(az,h);
        float under=clamp((body-streaks(az,h-.016))*1.7, 0., 1.)*band;
        c=mix(c, mix(vec3(.107,.071,.108), c, .25), body*band);
        c=mix(c, mix(vec3(.3,.11,.13), vec3(.82,.11,.06), near), under);
        // The sun itself, climbing from behind the ridge. No halo card: only the sky warming near it.
        float sun=max(0., dot(r, normalize(vec3(.6, mix(-.03,.14,smoothstep(.05,1.,dawn)), -.79))));
        c += vec3(1.,.34,.07)*(pow(sun,400.)*.5+pow(sun,60.)*.09);
        c = mix(c, vec3(1.815,.444,.068), smoothstep(.99958,.99968,sun)*(1.-body*band*.5));
        c = mix(c, mix(air, vec3(.092,.083,.142), .78), 1.-smoothstep(farRidge-.002,farRidge+.002,r.y));
        c = mix(c, mix(air, vec3(.052,.045,.08), .86), 1.-smoothstep(nearRidge-.0015,nearRidge+.0015,r.y));
        return mix(c, air*.8, smoothstep(.006,-.012,r.y));
      }
      void main(){
        vec3 r=normalize(d);
        float h=max(r.y,0.);
        // Distant hills: a far ridge in the haze and a nearer, darker one.
        float az=atan(r.x,-r.z);
        float farRidge=.07+.13*mFbm(vec2(az*2.3,1.7))+.015*mFbm(vec2(az*11.,4.));
        float nearRidge=.02+.085*mFbm(vec2(az*3.9+9.,5.2))+.01*mFbm(vec2(az*19.,2.));
        vec3 c=vec3(0.);
        if(dawn<1.) c=night(r,h,farRidge,nearRidge);
        if(dawn>0.) c=mix(c, morning(r,h,az,farRidge,nearRidge), smoothstep(0.,1.,dawn));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }))
  mesh.name = 'Meridian / sky'
  mesh.frustumCulled = false
  mesh.renderOrder = 10
  return mesh
}

// Black harbour water: a mirror broken by wind ripple, so every lamp becomes a long trembling stroke.
function sea(shared) {
  const water = new Reflector(new THREE.PlaneGeometry(1100, 1100), {
    textureWidth: 720, textureHeight: 405, multisample: 0, clipBias: .003,
    shader: {
      name: 'MeridianSea',
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, clock: { value: 0 }, haze: { value: null }, density: { value: .01 }, flash: { value: 0 }, flashAt: { value: null },
        lampAt: { value: null }, home: { value: null }, dawn: { value: 0 }, ringLit: { value: 0 }, ringSeat: { value: null }, ringSize: { value: 1 }, lampPower: { value: 0 }, beamDir: { value: null }, beamHalf: { value: .07 } },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vWorld;
        void main(){
          vUv=textureMatrix*vec4(position,1.);
          vec4 w=modelMatrix*vec4(position,1.); vWorld=w.xyz;
          gl_Position=projectionMatrix*viewMatrix*w;
        }`,
      fragmentShader: `uniform sampler2D tDiffuse; uniform float clock, density, dawn, ringLit, ringSize, flash; uniform vec3 haze, lampAt, home, ringSeat, flashAt; varying vec4 vUv; varying vec3 vWorld;
        ${NOISE}
        ${BEAM}
        ${DAWN}
        ${ARCH}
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
          // The wind drops as the lamp takes: the sea goes to glass.
          slope *= (1.-.6*ringLit)/(1.+far*.012);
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
          c=mix(mix(haze*mix(2.,1.,min(1.,haze.b*6.)), c, exp(-density*density*far*far*.55)),
            mix(dawnAir(-eye)*.8, c, exp(-far*far*.000018)), dawn);
          // The beam on the chop: a long broken path running out to whatever it points at.
          vec3 to=vWorld-lampAt;
          float chop=pow(clamp(.5+dot(slope, normalize(eye.xz))*7.+(mNoise(p*vec2(2.1,2.6)+clock*.8)-.5)*1.6, 0., 1.), 3.);
          c+=vec3(1.,.64,.32)*min(lampOn(to),1.2)*(.012+chop*.5)*smoothstep(3.,14.,length(to));
          // A thrown light: the water under it takes it and runs with it.
          vec2 hit_ = vWorld.xz - home.xz - flashAt.xz;
          float near_ = dot(hit_, hit_);
          c+=vec3(1.,.55,.2)*flash*(exp(-near_/90.)*.7 + exp(-near_/1600.)*.16)*(.25 + chop*2.2);
          if(dawn>0.){
            // One gold road from under the sun to your feet; blue lies in the troughs beside it.
            vec2 view=normalize(-eye.xz), sunward=vec2(.605,-.796);
            float off=atan(view.x*sunward.y-view.y*sunward.x, dot(view,sunward));
            float glint=smoothstep(.32,.7, chop*.6 + mNoise(p*vec2(1.7,3.1)+clock*vec2(.35,.8))*.55);
            float road=exp(-pow((off+slope.x*.45)/(.075+.05*mNoise(vec2(far*.23-clock*.3,1.))), 2.));
            c=mix(c, c*vec3(.55,.74,1.2)+vec3(.002,.008,.024), dawn*(1.-glint)*(1.-road*.6)*.8);
            c=mix(c, vec3(1.48,.26,.03), dawn*road*(.1+.88*glint)*smoothstep(3.,14.,far));
            // Her wake, trailing back to the pier we left.
            vec2 from=vec2(-2.6,-6.), run=vec2(-14.5,-45.)-from, at=(vWorld-home).xz-from;
            float t=clamp(dot(at,run)/dot(run,run), 0., 1.);
            float gap=length(at-run*t), wide=mix(.7,4.6,t);
            float side=(at.x*run.y-at.y*run.x)/length(run), along=t*length(run);
            // Lace drawn out along her course, thinning with distance.
            float lace=smoothstep(.4,.9, mFbm(vec2(along*.9-clock*.9, side*3.2)));
            float arm=exp(-pow((gap-wide)/(.24+t*.45), 2.));
            float centre=1.-smoothstep(wide*.15,wide*.8,gap);
            float foam=(arm*.8+centre*.65)*lace*(1.-t*.7)*smoothstep(0.,.05,t);
            c=mix(c, mix(vec3(.17,.15,.25), vec3(.7,.28,.08), road), foam*dawn*.55);
          }
          // The ring's other half, standing in the water: traced, so it is whole and trembles with the sea.
          // (a gentler sea than the mirror's: at four hundred metres the full chop would grind the circle to noise)
          vec3 ray=reflect(-normalize(eye), normalize(vec3(-slope.x*.16, 1., -slope.y*.16)));
          if(ray.z<-.05 && ringLit>0.){
            vec3 from_=vWorld-home;
            vec3 hit=from_+ray*((ringSeat.z-from_.z)/ray.z);
            vec2 q=hit.xy-ringSeat.xy;
            float off_=length(q)-${RING - 6}.*ringSize;
            c+=vec3(1.,.52,.2)*(exp(-off_*off_/60.)*.55+exp(-off_*off_/900.)*.07)*step(archStep(q), ringLit)*mix(1.,.8,dawn);
          }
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
  // The mirror is the dearest pass here. A still or slowly moving view takes it every second frame
  // (the stored matrix keeps a flat sea's reflection in place), and what nobody can make out in
  // rippled water is left out of it. Lights are never hidden: their count is part of every shader.
  const mirror = { every: 2, skip: /** @type {THREE.Object3D[]} */ ([]), held: 0 }
  water.userData.mirror = mirror
  const draw = water.onBeforeRender, from = new THREE.Matrix4(), seen = []
  water.onBeforeRender = function (...args) {
    const at = args[2].matrixWorld.elements, was = from.elements
    const still = at.every((v, i) => Math.abs(v - was[i]) < (i > 11 ? .06 : .012))
    if (still && ++mirror.held < mirror.every) return
    mirror.held = 0
    from.copy(args[2].matrixWorld)
    mirror.skip.forEach((o, i) => { seen[i] = o.visible; o.visible = false })
    draw.apply(this, args)
    mirror.skip.forEach((o, i) => { o.visible = seen[i] })
  }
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
  for (const [x, y, z, a] of [[-3.75, 0, 1.6, .2], [-3.8, .34, 1.64, -.12], [-3.7, 0, .7, 1.3], [3.3, 0, 7.4, .5]]) {
    for (let k = 0; k < 3; k++) for (const s of [-1, 1]) {
      wood.add(new THREE.BoxGeometry(.74, .085, .022), at(x + Math.sin(a) * s * .23, y + .06 + k * .11, z + Math.cos(a) * s * .23, a), tone(.4, .3))
      wood.add(new THREE.BoxGeometry(.022, .085, .46), at(x + Math.cos(a) * s * .36, y + .06 + k * .11, z - Math.sin(a) * s * .36, a), tone(.4, .3))
    }
    wood.add(new THREE.BoxGeometry(.7, .025, .44), at(x, y + .02, z, a), tone(.3, .2))
  }
  for (const s of [-.22, .22]) iron.add(new THREE.CylinderGeometry(.025, .025, 2.7, 8), at(-width / 2 - .08, -.7, -4 + s))
  for (let y = -1.7; y < .5; y += .28) iron.add(new THREE.CylinderGeometry(.018, .018, .44, 6), at(-width / 2 - .08, y, -4, Math.PI / 2))

  // Two hooded sodium lamps on iron posts.
  const lamps = [[-4.05, 2.9], [3.9, 8.6], [-3.9, 16.4]] // the third lights the backs of those waiting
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
  const edges = rims()
  const spots = []
  const chimneys = []
  const arcs = [[-1.7, -.26], [.2, 1.7], [2.1, 4.18]]
  // A unit gable: ridge along X, eaves at y=0, apex at y=1.
  const cube = new THREE.BoxGeometry(1, 1, 1)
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
      if (paint < .22) tint.setRGB(.14, .072, .05) // brick red
      else if (paint < .42) tint.setRGB(.21, .14, .065) // ochre render
      stone.add(new THREE.BoxGeometry(w, h + 3, d), at(x, base + h / 2 - 1.5, z, turn), tint)
      // Slate roofs and chimneys, so no two skylines read as a row of boxes.
      const peak = 2 + random() * 2.6, endOn = random() < .6
      // Most show the street a pointed gable; the rest a long slate slope.
      if (endOn) stone.add(gable, at(x, base + h, z, turn + Math.PI / 2, 0, 0, d + .5, peak + .6, w + .5), tint)
      stone.add(gable, endOn ? at(x, base + h + .25, z, turn + Math.PI / 2, 0, 0, d + .9, peak + .6, w + .9)
        : at(x, base + h, z, turn, 0, 0, w + .7, peak, d + .9), 0x262a31)
      // The corner the low sun catches, and the roof line above it.
      const nx = Math.sin(turn), nz = Math.cos(turn), ux = nz, uz = -nx
      const lit = Math.sign(ux * SUN.x + uz * SUN.z) || 1, out = [nx, 0, nz]
      const on = (u, y, depth = d / 2 + .04) => [x + ux * u + nx * depth, y, z + uz * u + nz * depth]
      edges.add(on(lit * (w / 2 - .1), base + .8), on(lit * (w / 2 - .1), base + h), out)
      if (endOn) edges.add(on(lit * (w / 2 + .42), base + h + .28, d / 2 + .47), on(0, base + h + peak + .84, d / 2 + .47), out, .17)
      else edges.add(on(0, base + h + peak - .06, 0), on(lit * (w / 2 + .35), base + h + peak - .06, 0), out, .17)
      for (let k = 0; k < 3; k++) if (random() < .75) {
        const u = (random() - .5) * w * .8
        const roof = endOn ? (peak + .6) * (1 - Math.abs(u) / (w / 2 + .25)) : peak
        const cx = x + Math.cos(turn) * u, cz = z - Math.sin(turn) * u, tall = 1.4 + random() * 1.2
        stone.add(new THREE.BoxGeometry(.75, tall, .75), at(cx, base + h + roof + tall / 2 - .5, cz, turn), 0x2a1d19)
        stone.add(new THREE.BoxGeometry(.95, .16, .95), at(cx, base + h + roof + tall - .5, cz, turn), 0x4a4642)
        chimneys.push([cx, base + h + roof + tall - .2, cz])
      }
      for (let row = 1.1 + random() * .7; row < h - .9; row += 1.9 + random() * .9)
        for (let u = -w / 2 + .9 + random() * .6; u < w / 2 - .8; u += 1.4 + random() * 1.1) {
          if (random() > .55) continue
          const y = base + row + (random() - .5) * .3
          const wide = .62 + random() * .72, tall = .7 + random() * .75, deep = d / 2
          spots.push([x + ux * u + nx * (deep + .06), y, z + uz * u + nz * (deep + .06), turn, wide, tall])
          const trim = (du, dv, bw, bh, out_, paint_) => stone.add(cube, at(x + ux * (u + du) + nx * (deep + out_ / 2), y + dv, z + uz * (u + du) + nz * (deep + out_ / 2), turn, 0, 0, bw, bh, out_), paint_)
          const fw = .66 * wide, fh = .98 * tall
          trim(0, -fh / 2 - .07, fw + .28, .13, .26, 0x77736c) // sill, proud enough to catch the lamps
          trim(0, fh / 2 + .11, fw + .24, .2, .16, 0x5d5952)
          for (const s of [-1, 1]) trim(s * (fw / 2 + .06), 0, .11, fh, .13, 0x35332f)
        }
      const front = (du, y, bw, bh, deep, paint_) => stone.add(cube, at(x + ux * du + nx * (d / 2 + deep / 2), y, z + uz * du + nz * (d / 2 + deep / 2), turn, 0, 0, bw, bh, deep), paint_)
      front(0, base + h - .12, w + .3, .26, .34, 0x55514b) // cornice
      front(0, base + .35, w + .06, .7, .14, 0x26252a) // plinth
      front((random() - .5) * w * .5, base + 1.15, 1.15, 2.3, .1, 0x16100c) // the street door
      front((random() < .5 ? -1 : 1) * (w / 2 - .2), base + h / 2, .14, h, .2, 0x0e0f11) // downpipe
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
  cube.dispose()
  // The lamps along the far quay (the wall shader below lights by them): posts, and bulbs the water doubles.
  const bulbs = []
  for (const [from, to] of arcs) for (let k = Math.ceil((from - .08) / QUAY_STEP); k * QUAY_STEP <= to + .08; k++) {
    const x = Math.sin(k * QUAY_STEP) * QUAY_RANGE, z = -Math.cos(k * QUAY_STEP) * QUAY_RANGE - 6
    stone.add(new THREE.CylinderGeometry(.06, .1, QUAY_HIGH - ground, 6), at(x, (QUAY_HIGH + ground) / 2, z), 0x101214)
    stone.add(new THREE.CylinderGeometry(.06, .34, .22, 8), at(x, QUAY_HIGH + .24, z), 0x101214)
    bulbs.push([x, QUAY_HIGH, z])
  }
  const lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(.15, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.65, .6), fog: false }), bulbs.length)
  bulbs.forEach(([x, y, z], i) => lamps.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, y, z)))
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
  {
    const nx = Math.sin(.75), nz = Math.cos(.75), ux = nz, uz = -nx
    const on = (u, y, depth) => [-52 + ux * u + nx * depth, y, -66 + uz * u + nz * depth]
    edges.add(on(2.18, 1, 2.33), on(2.18, 19.4, 2.33), [nx, 0, nz], .24)
    edges.add(on(1.84, 20.2, 1.98), on(1.84, 24.4, 1.98), [nx, 0, nz], .2)
    edges.add(on(1.9, 25.2, .8), on(.05, 35.7, .1), [nx, 0, nz], .18)
  }

  const group = new THREE.Group()
  group.name = 'Meridian / town'
  const wall = new THREE.MeshLambertMaterial({ vertexColors: true, fog: false })
  const scans = { brickScan: { value: textured('brick').map }, plasterScan: { value: textured('plaster').map } }
  wall.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, beam, scans)
    shader.vertexShader = 'varying vec3 vAt, vOut;\n' + shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n vAt = (modelMatrix*vec4(transformed,1.)).xyz; vOut = normalize(mat3(modelMatrix)*objectNormal);')
    shader.fragmentShader = `uniform sampler2D brickScan, plasterScan; uniform vec3 haze, lampAt, home, flashAt; uniform float dawn, clock, flash; varying vec3 vAt, vOut;\n${BEAM}\n${NOISE}\n${DAWN}\n` + shader.fragmentShader
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        vec3 to = vAt - lampAt;
        float facing = max(0., dot(normalize(vOut), -normalize(to)));
        // Weathering a couple of metres across, and the damp that climbs from the water: no two walls one flat colour.
        vec3 from = vAt - home;
        diffuseColor.rgb *= (.66 + .7*mNoise(vec2(from.x*.8 + from.z*.6, from.y*1.7)*.55)) * (.72 + .28*smoothstep(0., 3.5, from.y));
        // Scanned masonry laid in metres along each face: brick where the paint is warm, old render elsewhere.
        {
          vec3 face = normalize(vOut);
          if (abs(face.y) < .7) {
            vec2 along = normalize(vec2(-face.z, face.x));
            vec2 uvw = vec2(dot(from.xz, along), from.y);
            float warm = step(1.8*vColor.b, vColor.r);
            vec3 scan = mix(texture2D(plasterScan, uvw/3.1).rgb, texture2D(brickScan, uvw/2.4).rgb, warm);
            float grey = dot(scan, vec3(.333));
            diffuseColor.rgb *= mix(.3 + grey*2.6, .35 + grey*5., warm);
            // Rain streaks under the eaves and sills.
            diffuseColor.rgb *= 1. - .35*smoothstep(.55, .85, mNoise(vec2(uvw.x*2.6, uvw.y*.22)));
          } else if (from.y > 1.5) {
            // Slate courses on the roofs.
            diffuseColor.rgb *= .75 + .4*mHash(floor(vec2(from.x*1.6 + from.z*1.1, from.y*3.4))) - .25*step(.82, fract(from.y*3.4));
          }
        }
        // The nearest quay lamp: its own pool on the flags and up the front beside it, falling off as it should.
        float bearing = floor(atan(from.x, -(from.z + 6.))/${QUAY_STEP} + .5)*${QUAY_STEP};
        vec3 bulb = vec3(sin(bearing)*${QUAY_RANGE}, ${QUAY_HIGH}, -cos(bearing)*${QUAY_RANGE} - 6.) - from;
        float away2 = dot(bulb, bulb);
        totalEmissiveRadiance += vec3(1.,.55,.2) * diffuseColor.rgb * (.15 + .85*max(0., dot(normalize(vOut), bulb*inversesqrt(away2))))
          * 27./(5. + away2) * (.55 + .45*min(1., lampPower)) * (1. - .85*dawn);
        totalEmissiveRadiance += vec3(1.,.62,.3) * lampOn(to) * (.12 + facing) * diffuseColor.rgb * 4.5;
        vec3 thrown_ = flashAt - from;
        totalEmissiveRadiance += vec3(1.,.6,.28) * flash * (.2 + max(0., dot(normalize(vOut), normalize(thrown_)))) * diffuseColor.rgb * 14. / (1. + dot(thrown_, thrown_)/600.);
      }`)
      // A thinner haze than the scene's, so the far shore keeps its shape. At dawn: three depths,
      // the quay row dark, mist lying in the valley behind it, the hills blue beyond.
      .replace('#include <fog_fragment>', `{
        vec3 away = vAt - cameraPosition;
        float d2 = dot(away, away);
        vec3 dark = mix(haze*mix(3.,1.,min(1.,haze.b*6.)), gl_FragColor.rgb, exp(-d2*.00005));
        vec3 rel = vAt - home;
        float range = length(rel.xz - vec2(0.,-6.));
        vec3 air = dawnAir(away);
        vec3 day = mix(gl_FragColor.rgb*.42, air*.45, 1.-exp(-d2*.000028));
        day = mix(day, mix(air*.6, vec3(.092,.083,.142), .84), smoothstep(138.,152.,range));
        float mist = smoothstep(68.,92.,range) * (1.-smoothstep(1., 8.+6.*mNoise(rel.xz*.055), rel.y))
          * (.55 + .6*mNoise(rel.xz*.085 + vec2(clock*.05, 0.)));
        day = mix(day, mix(vec3(.152,.142,.208), vec3(.46,.2,.125), sunNear(away)), clamp(mist,0.,1.)*.85);
        gl_FragColor.rgb = mix(dark, day, dawn);
      }`)
  }
  const shells = stone.mesh(wall, 'Meridian / houses')
  // Each pane: a dark frame, lamplight stronger low in the room, some with a cross bar or a half-drawn blind.
  const glazing = new THREE.MeshBasicMaterial({ fog: false, toneMapped: true })
  glazing.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float style; varying float vStyle; varying vec2 vPane;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vPane = uv*2. - 1.; vStyle = style;')
    shader.fragmentShader = 'varying float vStyle; varying vec2 vPane;\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec2 q = vPane, soft = fwidth(q);
        float frame = smoothstep(.84 - soft.x, .98 + soft.x, max(abs(q.x), abs(q.y)));
        float cross = 1. - min(smoothstep(.07, .07 + soft.x*1.5, abs(q.x)), smoothstep(.055, .055 + soft.y*1.5, abs(q.y - .12)));
        float room = .5 + .62*exp(-1.3*length(q - vec2(fract(vStyle*7.3)*.8 - .4, -.35)));
        float blind = step(.78, vStyle) * step(.25, q.y);
        float hang = fract(vStyle*13.7);
        // Curtains drawn back, their folds; a table or a dresser; now and then someone looking out.
        float curtain = smoothstep(.34, .5, abs(q.x) - .16*(q.y+1.)*step(.5, hang)) * step(.25, hang);
        float low = step(q.y, -.45 - .3*fract(vStyle*5.1)) * step(abs(q.x - (fract(vStyle*3.3) - .5)), .42);
        vec2 who = q - vec2(fract(vStyle*9.1)*.8 - .4, -.2);
        float person = step(.86, fract(vStyle*4.7)) * max(1. - smoothstep(.17, .21, length(who*vec2(1.3, 1.))), step(who.y, -.2) * step(abs(who.x), .3));
        diffuseColor.rgb *= mix(vec3(1.), vec3(.55, .28, .2)*(.7 + .3*sin(q.x*23.)), curtain);
        diffuseColor.rgb *= room * (1. - .9*frame) * (1. - .75*cross) * (1. - .55*blind) * (1. - .7*low) * (1. - .85*person);
      }`)
  }
  const pane_ = new THREE.PlaneGeometry(.66, .98)
  pane_.setAttribute('style', new THREE.InstancedBufferAttribute(Float32Array.from(spots, (_, i) => i * .6180339 % 1), 1))
  const windows = new THREE.InstancedMesh(pane_, glazing, spots.length)
  const dummy = new THREE.Object3D()
  spots.forEach(([x, y, z, turn, wide, tall], i) => {
    dummy.position.set(x, y, z)
    dummy.scale.set(wide, tall, 1)
    dummy.rotation.set(0, turn, 0)
    dummy.updateMatrix()
    windows.setMatrixAt(i, dummy.matrix)
  })
  // Roughly nearest the pier first, so a rising count runs out from the quay, and loosely enough that the
  // first few are spread all round the harbour: whichever way you turn, someone is home.
  const order = spots.map(([x, , z], i) => ({ i, k: Math.hypot(x - LAMP.x, z - LAMP.z) + random() * 30 })).sort((a, b) => a.k - b.k)
  const rank = new Int32Array(spots.length)
  order.forEach((o, r) => { rank[o.i] = r })
  const seeds = spots.map(() => [random(), random()])
  const colour = new THREE.Color()
  const glow = new Float32Array(spots.length)
  let wanted = 0, reached = 0, settled = false, dayGlass = 0 // unlit panes mirror the dawn sky
  const paint = i => {
    const [a, b] = seeds[i]
    // An unlit window is wet glass: barely there.
    const warm = (rank[i] < 27 ? 1.5 : .16 + a * .75) * glow[i]
    const pane = .004 + dayGlass * (.05 + a * .05)
    windows.setColorAt(i, colour.setRGB(pane + warm, pane * 1.2 + warm * (.34 + b * .24), pane * 1.6 + warm * (.06 + b * b * .24)))
  }
  spots.forEach((_, i) => paint(i))
  // The windows the night lost: that many, next after the earned ones, stay black when the town wakes.
  let lostFrom = 0, lost = 0
  function keepDark(from, n) { lostFrom = from; lost = n; settled = false }
  function light(count) {
    count = Math.min(spots.length, Math.floor(count))
    if (count !== wanted) settled = false
    wanted = count
  }
  // Each window comes up over half a second: a town waking, never a flash.
  function update(dt) {
    if (settled) return
    reached = wanted > reached && !dayGlass ? Math.min(wanted, reached + dt * spots.length / 4) : wanted
    settled = reached === wanted
    spots.forEach((_, i) => {
      const target = rank[i] < reached && !(rank[i] >= lostFrom && rank[i] < lostFrom + lost) ? 1 : 0
      if (glow[i] === target) return
      glow[i] = target > glow[i] ? Math.min(target, glow[i] + dt * 2) : Math.max(target, glow[i] - dt * 2)
      paint(i)
      settled = false
    })
    windows.instanceColor.needsUpdate = true
  }
  const sunEdges = edges.mesh()
  sunEdges.visible = false
  group.add(shells, windows, sunEdges, lamps)
  // The two chimneys that smoke: one either side of the harbour mouth, in sight of her rail.
  const smoking = [-.42, .46].map(a => chimneys.reduce((best, c) => {
    const score = p => Math.abs(Math.atan2(p[0], -p[2]) - a) + Math.hypot(p[0], p[2]) * .004
    return score(c) < score(best) ? c : best
  }))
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
  function sunlit(k) {
    sunEdges.visible = k > .01
    sunEdges.material.color.setScalar(k * k)
  }
  return { group, total: spots.length, light, keepDark, update, scatter, sunlit, smoking }
}

// Everyone who had a lamp, coming down to the water as the ring lights: a figure and its flame, far off.
function quayFolk() {
  const random = rand(404), count = 46
  const seat = [], own = []
  let knot = 0
  for (let i = 0; i < count; i++) {
    // In knots of two and three, not a row of posts, on both sides of the harbour mouth.
    if (i % 3 === 0) knot = (random() < .5 ? -1 : 1) * (.24 + random() * .8)
    const a = knot + (i % 3) * .017 + (random() - .5) * .006
    const range = 56.9 + random() * 1.6
    seat.push(Math.sin(a) * range, SEA + 1.36, -Math.cos(a) * range - 6, 1. + random() * .28)
    own.push(random(), random())
  }
  const geometry = new THREE.InstancedBufferGeometry()
  const quad = new THREE.PlaneGeometry(2.4, 2.4).translate(0, 1, 0)
  geometry.index = quad.index
  geometry.setAttribute('position', quad.attributes.position)
  geometry.setAttribute('seat', new THREE.InstancedBufferAttribute(new Float32Array(seat), 4))
  geometry.setAttribute('own', new THREE.InstancedBufferAttribute(new Float32Array(own), 2))
  geometry.instanceCount = count
  const lit = { value: 0 }
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: { lit }, transparent: true, depthWrite: false, fog: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec4 seat; attribute vec2 own; uniform float lit; varying vec2 q; varying float come, side, pick;
      void main(){
        come=smoothstep(own.x*.8, own.x*.8+.12, lit); side=own.y<.5?-1.:1.; pick=own.y;
        vec4 v=modelViewMatrix*vec4(seat.xyz,1.);
        q=position.xy;
        v.xy+=position.xy*seat.w;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader: `varying vec2 q; varying float come, side, pick;
      void main(){
        float head=1.-smoothstep(.1,.14,length((q-vec2(0.,1.56))*vec2(1.15,1.)));
        float coat=step(0.,q.y)*step(q.y,1.42)*(1.-smoothstep(0.,.03, abs(q.x) - mix(.2,.27, smoothstep(.5,1.3,q.y))*(q.y<.55?.62:1.)));
        float body=max(head,coat)*come;
        vec2 lamp=q-vec2(.36*side, .72+.5*step(.7,fract(pick*7.)));
        float d=dot(lamp,lamp);
        vec3 flame=vec3(1.,.55,.18)*(3.5*exp(-d*170.)+.16*exp(-d*7.))*come*smoothstep(1.3,.5,sqrt(d));
        // The side of the coat by the lamp takes its light.
        vec3 cloth=vec3(.006,.005,.006)+vec3(.3,.12,.035)*exp(-d*3.);
        gl_FragColor=vec4(cloth*body+flame, body);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  mesh.name = 'Meridian / quay folk'
  mesh.frustumCulled = false
  return { mesh, lit }
}

export function createHarbour(set) {
  const group = new THREE.Group()
  group.name = 'Meridian'
  const shared = { dawn: { value: 0 }, clock: { value: 0 }, haze: { value: new THREE.Color(0x070b12) }, flash: { value: 0 }, flashAt: { value: new THREE.Vector3() } }
  const dome = sky(shared)
  const water = sea(shared)
  const dock = pier()
  const great = createGreatLamp()
  great.group.position.set(LAMP.x, 0, LAMP.z)
  const home = { value: set.position } // the set's origin in the world, for things drawn in its coordinates
  const beam = { ...great.uniforms, lampAt: { value: new THREE.Vector3() }, haze: shared.haze, dawn: shared.dawn, clock: shared.clock, home, flash: shared.flash, flashAt: shared.flashAt }
  const across = town(beam)
  const life = createDawnLife(across.smoking, shared)
  const aphelion = createRing(shared)
  const folk = quayFolk()
  let answered = 0
  let driven = false
  const morrow = createMorrow()
  morrow.group.position.set(-9, SEA, -88)
  morrow.group.rotation.y = .5
  const waiting = createReach()
  group.add(dome, water, dock, great.group, across.group, morrow.group, life.group, aphelion.group, folk.mesh, waiting.mesh)
  set.add(group)
  // The great lamp's beam on her hull: it finds the Morrow only while it is pointing at her.
  const found = new THREE.SpotLight(0xffd9a0, 0, 70, .2, .7, 1.4)
  found.position.set(LAMP.x, LENS_Y, LAMP.z)
  group.add(found, found.target)
  group.traverse(o => { if (/^(Great lamp \/ (rain|mist|shaft|beam)|Meridian \/ (smoke|gulls|rope|boxes))$/.test(o.name)) water.userData.mirror.skip.push(o) })
  const sea_ = /** @type {THREE.ShaderMaterial} */ (water.material).uniforms
  Object.assign(sea_, { dawn: shared.dawn, flash: shared.flash, flashAt: shared.flashAt, home, lampAt: beam.lampAt, lampPower: beam.lampPower, beamDir: beam.beamDir, beamHalf: beam.beamHalf, ringLit: aphelion.lit, ringSeat: { value: aphelion.group.position } })
  let clock = 0

  return {
    group, houses: across, ship: morrow.group, shipLit: morrow.setWindows, ferry: morrow,
    /** Leave `object` out of the water's mirror: too small there to be worth drawing twice. */
    dry: object => { water.userData.mirror.skip.push(object) },
    aim(lance, metres, tint, hush = 0) {
      great.uniforms.hush.value = hush
      great.uniforms.lance.value = lance
      great.uniforms.reach.value = metres
      great.uniforms.tint.value.copy(tint)
    },
    reach(k, from, to) {
      waiting.mesh.visible = k > .001
      waiting.uniforms.k.value = k
      if (from) waiting.uniforms.from.value.copy(from)
      if (to) waiting.uniforms.to.value.copy(to)
    },
    flash(at_, k) {
      shared.flashAt.value.copy(at_)
      shared.flash.value = k
    },
    lamp(level, spread = 0, yaw = Math.atan2(LAMP.x - morrow.group.position.x, LAMP.z - morrow.group.position.z)) {
      great.set(level, spread, yaw)
      const ship = morrow.group.position, dx = ship.x - LAMP.x, dz = ship.z - LAMP.z
      const on = Math.max(0, (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / Math.hypot(dx, dz)) ** 40
      found.target.position.set(ship.x, SEA + 3, ship.z)
      // Far off it is a pencil; alongside, the great lamp's whole face is on her, stem to stern.
      const near = THREE.MathUtils.smoothstep(-Math.hypot(dx, dz), -40, -17)
      found.angle = .2 + .55 * near
      // Brighter as she comes near, so she stands in it beside the pier.
      found.intensity = level * on * (1 - shared.dawn.value) * (16 + 90 * THREE.MathUtils.smoothstep(-Math.hypot(dx, dz), -70, -16) + 70 * near)
    },
    fill: great.fill,
    sunrise(k) {
      driven = true
      shared.dawn.value = RIM.value = THREE.MathUtils.clamp(k, 0, 1)
      // Whoever stands on her deck: the caller's groups beside this one that hold a body or a blanket.
      for (const other of set.children) if (other !== group) for (const thing of other.children) {
        let person = thing.geometry?.type === 'LatheGeometry'
        thing.traverse((/** @type {any} */ node) => { person ||= node.isSkinnedMesh })
        if (!person) continue
        catchSun(thing)
        if (!water.userData.mirror.skip.includes(thing)) water.userData.mirror.skip.push(thing)
      }
    },
    update(dt, eye) {
      clock += dt
      shared.clock.value = sea_.clock.value = waiting.uniforms.clock.value = clock
      shared.flash.value *= Math.exp(-dt * 2.4)
      great.update(dt)
      across.update(dt)
      // The beam finds her, and after a breath the ring answers.
      if (great.power > .85) answered += dt
      if (answered > 2) aphelion.lit.value = Math.min(1, aphelion.lit.value + dt / 11)
      great.uniforms.calm.value = Math.min(1, aphelion.lit.value * 1.3)
      folk.lit.value = aphelion.lit.value
      great.group.getWorldPosition(beam.lampAt.value).y += LENS_Y
      let root = set
      while (root.parent) root = root.parent
      if (root.fog) {
        // Once the sun is coming up the night haze is held: the caller's fog is turning to day.
        if (!driven || shared.dawn.value === 0) shared.haze.value.copy(root.fog.color)
        sea_.density.value = /** @type {THREE.FogExp2} */ (root.fog).density
      }
      const h = shared.haze.value
      if (!driven) shared.dawn.value = THREE.MathUtils.clamp((h.r + h.g + h.b) / 3 / .16 - .08, 0, 1)
      across.sunlit(shared.dawn.value)
      life.update()
      if (eye) dome.position.set(eye.x - set.position.x, 0, eye.z - set.position.z)
    },
    board() {
      great.set(0)
      across.scatter()
      // Seen from her deck: smaller and further round, so the whole arch is in the frame and the sun comes up inside it.
      aphelion.group.scale.setScalar(.64)
      aphelion.group.position.set(150, 2, -400)
      sea_.ringSize.value = .64
      aphelion.lit.value = 1
      for (const part of [dock, great.group, morrow.group]) part.visible = false // the town stays, across the water
    },
    dispose() {
      RIM.value = 0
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
