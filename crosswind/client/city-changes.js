// What a Blackwater change looks like. The server owns whether it happened
// (game.city mask and hit points); this file only watches and draws.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { CHANGES } from '../shared/changes.js'
import { scanMaps } from './materials.js'
import { buildBlaze, fireOut } from './fires.js'
import { flood } from './footing.js'

const list = CHANGES.storm
const index = Object.fromEntries(list.map((c, i) => [c.id, i]))
const targets = Object.fromEntries(list.map(c => [c.id, c.trigger.shoot]))
const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b)
const hash = i => Math.abs(Math.sin(i * 91.7 + 3.1) * 43758.5453) % 1
const LONG_AGO = -1e9

function paint(scan, color, gain = 1, extra = {}) {
  const maps = scanMaps(scan)
  const material = new THREE.MeshStandardMaterial({ map: maps.map, normalMap: maps.normalMap,
    roughnessMap: maps.roughnessMap, color, ...extra })
  material.color.multiplyScalar(gain)
  return material
}

function canvasTexture(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'), w, h)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

// Collect primitives and merge them by material: one draw per material.
function kit() {
  const parts = new Map()
  const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), euler = new THREE.Euler()
  const one = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3()
  function add(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    geo.applyMatrix4(matrix.compose(at.set(x, y, z), turn.setFromEuler(euler.set(rx, ry, rz)), one))
    if (!parts.has(mat)) parts.set(mat, [])
    parts.get(mat).push(geo.index ? geo.toNonIndexed() : geo)
  }
  function box(mat, w, h, d, x, y, z, rx, ry, rz) {
    const geo = new THREE.BoxGeometry(w, h, d)
    const uv = geo.getAttribute('uv')
    const faces = [[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]]
    for (let i = 0; i < uv.count; i++) {
      const [u, v] = faces[i >> 2]
      uv.setXY(i, uv.getX(i) * u / 1.7 + hash(w + x) , uv.getY(i) * v / 1.7 + hash(h + z))
    }
    add(geo, mat, x, y, z, rx, ry, rz)
  }
  function cyl(mat, top, bottom, h, x, y, z, rx, ry, rz, sides = 18) {
    add(new THREE.CylinderGeometry(top, bottom, h, sides), mat, x, y, z, rx, ry, rz)
  }
  function build() {
    return [...parts].map(([mat, geos]) => [mergeGeometries(geos), mat])
  }
  function group(name) {
    const root = new THREE.Group()
    root.name = 'Change / ' + name
    for (const [geo, mat] of build()) {
      const mesh = new THREE.Mesh(geo, mat)
      mesh.castShadow = mesh.receiveShadow = true
      root.add(mesh)
    }
    return root
  }
  return { add, box, cyl, build, group }
}

// The brass-and-red tag that says "this can be shot".
function makeTags(scene) {
  const face = canvasTexture(128, 192, (g, w, h) => {
    const brass = g.createLinearGradient(0, 0, w, h)
    brass.addColorStop(0, '#f6d98a'); brass.addColorStop(.5, '#b98d3e'); brass.addColorStop(1, '#e8c573')
    g.fillStyle = brass; g.fillRect(0, 0, w, h)
    g.strokeStyle = '#4a3512'; g.lineWidth = 6; g.strokeRect(7, 7, w - 14, h - 14)
    g.fillStyle = '#20160a'; g.beginPath(); g.arc(w / 2, 26, 9, 0, 7); g.fill()
    for (const [r, c] of /** @type {Array<[number,string]>} */ ([[50,'#c3261b'],[34,'#f2e4c4'],[19,'#c3261b']])) {
      g.fillStyle = c; g.beginPath(); g.arc(w / 2, 112, r, 0, 7); g.fill()
    }
  })
  const plate = new THREE.MeshStandardMaterial({ map: face, metalness: .45, roughness: .34,
    emissiveMap: face, emissive: 0xffffff, emissiveIntensity: .42 })
  const wire = new THREE.MeshStandardMaterial({ color: 0xc59a48, metalness: .8, roughness: .3 })
  const lead = new THREE.MeshStandardMaterial({ color: 0x08080a, metalness: .7, roughness: .5 })
  const spots = /** @type {Array<[string, number, number, number]>} */ ([
    ['hydrant', -6.36, .95, 13.2], ['chandlery', -13.9, 1.0, 8.95],
    ['crane', 23.2, 4.78, 18.12], ['fusebox', -6.62, 1.42, 5.6]
  ])
  return Object.fromEntries(spots.map(([id, x, y, z]) => {
    const tag = new THREE.Group()
    tag.position.set(x, y, z)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.035, .008, 6, 14), wire)
    const card = new THREE.Mesh(new THREE.BoxGeometry(.2, .3, .016), plate)
    card.position.y = -.18
    tag.add(ring, card)
    const holes = [[-.05,-.12],[.055,-.22],[-.03,-.27],[.04,-.09]].map(([hx, hy]) => {
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .022, 8), lead)
      hole.rotation.x = Math.PI / 2
      hole.position.set(hx, hy, 0)
      hole.visible = false
      tag.add(hole)
      return hole
    })
    scene.add(tag)
    return [id, { tag, holes, hurt: LONG_AGO }]
  }))
}

function makeSparks(scene, count = 1100) {
  const pos = new Float32Array(count * 6), col = new Float32Array(count * 6)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage))
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage))
  const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }))
  lines.frustumCulled = false
  lines.layers.set(1)
  scene.add(lines)
  const sparks = Array.from({ length: count }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1 }))
  let next = 0
  function burst(x, y, z, n, speed, up = 1) {
    for (let i = 0; i < n; i++) {
      const s = sparks[next++ % count]
      const a = Math.random() * Math.PI * 2, r = speed * (.25 + Math.random())
      s.p.set(x, y, z)
      s.v.set(Math.cos(a) * r, (Math.random() - .35) * speed * up, Math.sin(a) * r)
      s.life = s.max = .5 + Math.random() * 1.1
    }
  }
  function step(dt) {
    let live = false
    sparks.forEach((s, i) => {
      const o = i * 6
      if (s.life <= 0) { pos.fill(0, o, o + 6); col.fill(0, o, o + 6); return }
      live = true
      s.life -= dt
      s.v.y -= 9.8 * dt
      s.p.addScaledVector(s.v, dt)
      if (s.p.y < .03) { s.p.y = .03; s.v.y *= -.32; s.v.x *= .6; s.v.z *= .6 }
      const f = Math.max(0, s.life / s.max)
      pos[o] = s.p.x; pos[o+1] = s.p.y; pos[o+2] = s.p.z
      pos[o+3] = s.p.x - s.v.x * .028; pos[o+4] = s.p.y - s.v.y * .028; pos[o+5] = s.p.z - s.v.z * .028
      col[o] = 7 * f; col[o+1] = 3.6 * f * f; col[o+2] = 1.1 * f * f * f
      col[o+3] = col[o] * .2; col[o+4] = col[o+1] * .2; col[o+5] = col[o+2] * .2
    })
    lines.visible = live
    geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true
  }
  return { burst, step, clear: () => { for (const s of sparks) s.life = 0 } }
}

// Soft dust and steam sprites.
function makePuffs(scene, count = 48) {
  const soft = canvasTexture(128, 128, g => {
    for (let i = 0; i < 46; i++) {
      const a = hash(i) * 7, r = hash(i + 50) * 38
      const x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r
      const blob = g.createRadialGradient(x, y, 0, x, y, 26)
      blob.addColorStop(0, 'rgba(255,255,255,.2)'); blob.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = blob; g.fillRect(0, 0, 128, 128)
    }
  })
  const puffs = Array.from({ length: count }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, transparent: true, depthWrite: false }))
    sprite.visible = false
    sprite.layers.set(1)
    scene.add(sprite)
    return { sprite, v: new THREE.Vector3(), age: 0, life: 0, size: 1, alpha: 1 }
  })
  let next = 0
  function puff(x, y, z, n, color, size, spread, life = 2.4, alpha = .5) {
    for (let i = 0; i < n; i++) {
      const p = puffs[next++ % count]
      const a = Math.random() * Math.PI * 2
      p.sprite.position.set(x + (Math.random() - .5) * spread, y + Math.random() * .3, z + (Math.random() - .5) * spread * .5)
      p.v.set(Math.cos(a) * spread * .35, .15 + Math.random() * .35, Math.sin(a) * spread * .35)
      p.sprite.material.color.set(color)
      p.sprite.material.rotation = Math.random() * 6
      p.age = 0
      p.life = life * (.7 + Math.random() * .6)
      p.size = size * (.7 + Math.random() * .6)
      p.alpha = alpha
    }
  }
  function step(dt) {
    for (const p of puffs) {
      p.sprite.visible = p.age < p.life
      if (!p.sprite.visible) continue
      p.age += dt
      const f = p.age / p.life
      p.sprite.position.addScaledVector(p.v, dt)
      p.v.multiplyScalar(Math.exp(-1.4 * dt))
      p.sprite.scale.setScalar(p.size * (.5 + 1.3 * Math.sqrt(f)))
      p.sprite.material.opacity = p.alpha * smooth(0, .08, f) * (1 - f)
    }
  }
  return { puff, step, clear: () => { for (const p of puffs) p.life = 0 } }
}

// Ballistic water, looped on the GPU. Each drop is a short streak along its path.
function spray(scene, n, origin, velocity, jitter, life, seed) {
  const geo = new THREE.BufferGeometry()
  const data = new Float32Array(n * 8), tail = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 4; k++) data[i * 8 + k] = data[i * 8 + 4 + k] = hash(i * 4 + k + seed)
    tail[i * 2 + 1] = 1
  }
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3))
  geo.setAttribute('seed', new THREE.BufferAttribute(data, 4))
  geo.setAttribute('tail', new THREE.BufferAttribute(tail, 1))
  const uniforms = { time: { value: 0 }, amount: { value: 1 },
    origin: { value: new THREE.Vector3(...origin) }, velocity: { value: new THREE.Vector3(...velocity) },
    jitter: { value: new THREE.Vector3(...jitter) }, life: { value: life } }
  const lines = new THREE.LineSegments(geo, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `
      attribute vec4 seed;
      attribute float tail;
      uniform float time, life, amount;
      uniform vec3 origin, velocity, jitter;
      varying float fade;
      void main(){
        float age = max(0., fract(seed.x + time / life) * life - tail * (.014 + .02 * seed.w));
        vec3 v = velocity * (.9 + .2 * seed.y) + jitter * (seed.yzw - .5) * 2.;
        vec3 p = origin + v * age;
        p.y -= 4.9 * age * age;
        fade = amount * step(.09, p.y) * (1. - .55 * age / life) * (1. - tail) * (.45 + .55 * seed.z);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      varying float fade;
      void main(){
        if (fade < .004) discard;
        gl_FragColor = vec4(.5, .62, .76, fade * .85);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  lines.frustumCulled = false
  lines.layers.set(1)
  scene.add(lines)
  return { lines, uniforms }
}

// Ankle water that shares the road's mirror, so the street stands in it.
function waterSheet(scene) {
  const road = /** @type {THREE.Mesh|undefined} */ (scene.getObjectByName('Blackwater / avenue'))
  const street = { uniforms: {}, vertexShader: '', fragmentShader: '' }
  // The mirror's uniforms only exist on the road shader; borrow them from it.
  if (road) /** @type {any} */ (road.material).onBeforeCompile(street)
  const uniforms = { ...street.uniforms, time: { value: 0 }, spread: { value: 0 } }
  const geo = new THREE.PlaneGeometry(17, 12)
  geo.rotateX(-Math.PI / 2)
  geo.translate(0, .092, 13)
  const water = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `
      uniform mat4 streetProjector;
      varying vec3 at;
      varying vec4 mirrored;
      void main(){
        at = (modelMatrix * vec4(position, 1.)).xyz;
        mirrored = streetProjector * vec4(at.x, 0., at.z, 1.);
        gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
      }`,
    fragmentShader: `
      uniform sampler2D streetGlass, streetGrain;
      uniform float mirrorValid, time, spread;
      varying vec3 at;
      varying vec4 mirrored;
      float wave(vec2 p){
        float n = texture2D(streetGrain, p * .046 + vec2(time * .021, time * .008)).r
          + .55 * texture2D(streetGrain, p * .113 - vec2(time * .033, -time * .019)).g;
        float a = distance(p, vec2(-2.9, 13.2)), b = distance(p, vec2(-6.4, 13.2));
        n += .11 * sin(a * 17. - time * 12.) * exp(-a * .62) + .05 * sin(b * 24. - time * 9.) * exp(-b * .9);
        return n;
      }
      void main(){
        vec2 p = at.xz;
        float rough = texture2D(streetGrain, p * .031).b;
        float reach = 1. - smoothstep(spread - 1.4, spread, distance(p, vec2(-6.6, 13.2)) + rough * 1.6);
        float edge = smoothstep(0., .45, 8.5 - abs(p.x)) * smoothstep(0., .9, min(p.y - 7., 19. - p.y) - rough * .7 + .5);
        float cover = reach * edge;
        if (cover < .01) discard;
        float e = .045, h = wave(p);
        vec3 n = normalize(vec3((h - wave(p + vec2(e, 0.))) * .5, e * 6., (h - wave(p + vec2(0., e))) * .5));
        vec3 eye = normalize(cameraPosition - at);
        float fresnel = .03 + .97 * pow(1. - clamp(dot(n, eye), 0., 1.), 4.);
        vec2 uv = mirrored.xy / max(.001, mirrored.w) * .5 + .5 + n.xz * .08;
        vec3 sheen = textureLod(streetGlass, clamp(uv, .001, .999), 1.1).rgb * mirrorValid + vec3(.008, .012, .017);
        vec3 color = mix(vec3(.007, .009, .008), sheen * .9, clamp(.2 + fresnel * 1.6 + (rough - .5) * .5, 0., .92));
        float hit = 1. - smoothstep(.15, 1.15, distance(p, vec2(-2.9, 13.2)));
        float foam = hit * smoothstep(.5, .85, texture2D(streetGrain, p * .4 + time * .35).r + hit * .3);
        float rim = smoothstep(.55, .95, cover) - smoothstep(.95, 1., cover);
        color += vec3(.32, .38, .44) * (foam + rim * .12);
        gl_FragColor = vec4(color, min(1., cover * 1.4) * mix(.8, .97, fresnel));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  water.name = 'Change / flood'
  water.layers.set(1) // the mirror camera must not see the surface that samples it
  water.renderOrder = -2
  water.visible = false
  scene.add(water)
  return { water, uniforms }
}

function buildHydrant(scene) {
  const red = paint('rust', 0xb3261a, 2.2, { metalness: .35, roughness: .55 })
  const iron = paint('rust', 0x3a3d40, 1.4, { metalness: .6 })
  const brass = new THREE.MeshStandardMaterial({ color: 0xc19a4e, metalness: .85, roughness: .3 })
  const body = kit()
  body.cyl(iron, .22, .24, .09, 0, .045, 0)
  body.cyl(red, .15, .17, .12, 0, .15, 0)
  body.cyl(red, .12, .14, .46, 0, .43, 0)
  body.cyl(red, .17, .17, .07, 0, .68, 0)
  body.add(new THREE.SphereGeometry(.15, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2), red, 0, .7, 0)
  body.cyl(brass, .045, .05, .11, 0, .87, 0, 0, 0, 0, 6)
  body.cyl(red, .075, .075, .38, 0, .52, 0, Math.PI / 2)
  for (const s of [-1, 1]) body.cyl(brass, .09, .09, .06, 0, .52, s * .21, Math.PI / 2)
  body.cyl(red, .1, .1, .14, .14, .5, 0, 0, 0, Math.PI / 2)
  for (let i = 0; i < 8; i++) body.cyl(brass, .018, .018, .03, Math.cos(i * .785) * .2, .1, Math.sin(i * .785) * .2)
  const root = body.group('standpipe')
  const lid = kit()
  lid.cyl(brass, .105, .105, .07, 0, 0, 0, 0, 0, Math.PI / 2)
  lid.cyl(iron, .032, .032, .05, .055, 0, 0, 0, 0, Math.PI / 2, 6)
  const cap = lid.group('standpipe cap')
  root.position.set(-6.6, 0, 13.2)
  scene.add(root, cap)
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-6.38, .5, 13.2),
    new THREE.Vector3(-4.7, 2.02, 13.2), new THREE.Vector3(-2.9, .09, 13.2))
  const tube = new THREE.TubeGeometry(curve, 30, .085, 9, false)
  const around = tube.getAttribute('position'), mid = new THREE.Vector3(), v = new THREE.Vector3()
  for (let i = 0; i < around.count; i++) {
    const f = Math.floor(i / 10) / 30
    curve.getPointAt(f, mid)
    v.fromBufferAttribute(around, i).sub(mid).multiplyScalar(.6 + 1.5 * f).add(mid)
    around.setXYZ(i, v.x, v.y, v.z)
  }
  const core = new THREE.Mesh(tube, new THREE.MeshStandardMaterial({ color: 0x9fc0dc, roughness: .08,
    metalness: .1, transparent: true, opacity: .42, depthWrite: false, emissive: 0x1c2c40 }))
  core.layers.set(1)
  scene.add(core)
  const sprays = [
    spray(scene, 3200, [-6.38, .5, 13.2], [4.15, 3.55, 0], [.22, .3, .26], .86, 3),
    spray(scene, 900, [-2.9, .12, 13.2], [.9, 1.7, 0], [1.5, 1, 1.6], .42, 977),
    spray(scene, 250, [-6.45, .5, 13.2], [1.2, 1.1, 0], [.9, 1.1, 1.1], .5, 4111)
  ]
  const sheet = waterSheet(scene)
  return function update(age, t) {
    const open = age > 0
    core.visible = sheet.water.visible = open
    for (const s of sprays) {
      s.lines.visible = open
      s.uniforms.time.value = t
      s.uniforms.amount.value = smooth(0, .5, age)
    }
    // The cap shoots across the road and lies where it lands.
    const fly = Math.min(Math.max(0, age), .62)
    cap.position.set(-6.38 + (open ? fly * 4.4 : 0), open ? Math.max(.06, .5 + 2.3 * fly - 5 * fly * fly) : .5, 13.2 + fly * .9)
    cap.rotation.set(fly * 17, 0, open && fly >= .62 ? Math.PI / 2 : fly * 9)
    core.material.opacity = .56 * smooth(0, .3, age)
    sheet.uniforms.time.value = t % 600
    sheet.uniforms.spread.value = open ? Math.min(20, 1.5 + age * 3.2) : 0
    fireOut[0] = open ? smooth(1.9, 2.8, age) : 0
    flood.zone = open ? list[index.hydrant].zone : null
  }
}

function sootTexture() {
  return canvasTexture(256, 256, g => {
    for (let i = 0; i < 180; i++) {
      const rise = hash(i + 7)
      const x = 128 + (hash(i) - .5) * (110 + 120 * rise), y = 235 - rise * rise * 205
      const r = 18 + 30 * hash(i + 99)
      const blob = g.createRadialGradient(x, y, 0, x, y, r)
      blob.addColorStop(0, 'rgba(0,0,0,' + (.2 * (1 - rise * .6)) + ')'); blob.addColorStop(1, 'rgba(0,0,0,0)')
      g.fillStyle = blob; g.fillRect(0, 0, 256, 256)
    }
  })
}

function buildChandlery(scene, sparks, puffs) {
  const brick = paint('brick', 0xb88a76, 1.3)
  const plank = paint('timber', 0x8a8f86, 2.4)
  const iron = paint('rust', 0x34373a, 1.3, { metalness: .6 })
  const board = canvasTexture(1024, 144, (g, w, h) => {
    g.fillStyle = '#132c31'; g.fillRect(0, 0, w, h)
    g.strokeStyle = '#d9c48d'; g.lineWidth = 8; g.strokeRect(12, 12, w - 24, h - 24)
    g.fillStyle = '#e8dcb4'; g.font = '700 76px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'
    g.fillText('SHIP CHANDLER', w / 2, h / 2 + 4)
    for (let i = 0; i < 700; i++) {
      g.fillStyle = 'rgba(20,10,5,' + hash(i) * .25 + ')'
      g.fillRect(hash(i + 1) * w, hash(i + 2) * h, hash(i + 3) * 14, 2 + hash(i + 4) * 4)
    }
  })
  const sign = new THREE.MeshStandardMaterial({ map: board, roughness: .4, emissive: 0xffffff,
    emissiveMap: board, emissiveIntensity: .06 })
  const wall = kit()
  wall.box(brick, 2.62, 4.15, 3.5, -13.9, 2.075, 6.3)
  for (const [z, s] of [[8.1, 1], [4.5, -1]]) {
    // Stone lintel, sill and jambs round a boarded opening.
    wall.box(brick, 2.62, .28, .16, -13.9, 3.12, z + s * .02)
    for (const x of [-15.08, -12.72]) wall.box(brick, .24, 2.98, .14, x, 1.49, z + s * .02)
    wall.box(iron, 2.2, .1, .08, -13.9, .07, z + s * .1)
  }
  const solid = wall.group('chandlery wall')
  const boards = kit()
  for (const [z, s] of [[8.1, 1], [4.5, -1]]) {
    for (let i = 0; i < 11; i++) {
      boards.box(plank, .19, 2.86 - hash(i + s + 2) * .08, .06, -14.9 + i * .2, 1.54, z + s * (.02 + hash(i * 3 + s) * .025),
        0, 0, (hash(i + 31) - .5) * .012)
    }
    for (const y of [.62, 2.35]) boards.box(iron, 2.18, .09, .03, -13.9, y, z + s * .085)
    boards.box(plank, 2.5, .17, .05, -13.9, 1.5, z + s * .09, 0, 0, s * .34)
    boards.box(iron, .16, .2, .05, -13.62, 1.22, z + s * .13)
  }
  const shutters = boards.group('chandlery shutters')
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(2.3, .32), sign)
  plate.position.set(-13.9, 3.5, 8.14)
  scene.add(solid, shutters, plate)

  const soot = new THREE.MeshBasicMaterial({ map: sootTexture(), transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -3 })
  const char = paint('timber', 0x3a2e26, 1.4, { roughness: .95 })
  const ash = paint('concrete', 0x2a2724, 1.1)
  const scorched = paint('brick', 0x8a6a5a, 1)
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, .75, .07), toneMapped: false })
  const burnt = kit()
  // Linings stand just inside the two walls so the passage reads as gutted.
  for (const x of [-15.14, -12.66]) {
    burnt.box(scorched, .1, 3.4, 3.62, x, 1.7, 6.3)
    for (let i = 0; i < 5; i++) burnt.box(char, .09, 2.2 + hash(i + x) * 1.1, .14, x + (x < -14 ? .08 : -.08), 1.3, 4.85 + i * .72)
  }
  burnt.box(char, 2.6, .14, 3.66, -13.9, 3.47, 6.3)
  for (let i = 0; i < 4; i++) burnt.box(char, 2.55, .17, .2, -13.9, 3.3, 5 + i * .9, 0, 0, (hash(i + 5) - .5) * .09)
  burnt.box(ash, 2.55, .024, 3.7, -13.9, .105, 6.3)
  burnt.box(char, .2, .2, 2.7, -14.88, .55, 6.0, .38, .1, 0)
  burnt.box(char, .17, .17, 2.1, -12.92, .42, 6.7, -.31, -.14, 0)
  for (let i = 0; i < 70; i++) {
    const side = i % 2 ? -1 : 1
    burnt.box(i % 3 ? char : ash, .05 + hash(i) * .22, .03 + hash(i + 1) * .07, .06 + hash(i + 2) * .3,
      -13.9 + side * (1.24 - hash(i + 3) * hash(i + 4) * .9), .13, 4.6 + hash(i + 5) * 3.4, 0, hash(i + 6) * 6, 0)
  }
  // Snapped board ends still nailed to the frame.
  for (const [z, s] of [[8.1, 1], [4.5, -1]]) {
    for (let i = 0; i < 11; i++) {
      const h = .1 + hash(i * 7 + s) * .42
      burnt.box(char, .17, h, .06, -14.9 + i * .2, 2.98 - h / 2, z + s * .03, 0, 0, (hash(i + 8) - .5) * .2)
    }
  }
  for (let i = 0; i < 46; i++) {
    burnt.box(glow, .015 + hash(i + 40) * .05, .012, .012 + hash(i + 41) * .03,
      -13.9 + (hash(i + 42) - .5) * 2.4, .13 + hash(i + 43) * .02, 4.7 + hash(i + 44) * 3.2, 0, hash(i) * 6, 0)
  }
  const shell = burnt.group('burned passage')
  for (const [z, turn] of [[8.21, 0], [4.39, Math.PI]]) {
    const stain = new THREE.Mesh(new THREE.PlaneGeometry(4, 3.6), soot)
    stain.position.set(-13.9, 3.55, z)
    stain.rotation.y = turn
    shell.add(stain)
  }
  scene.add(shell)

  const drumPaint = paint('rust', 0x2f6b74, 2.2, { metalness: .45 })
  const drumChar = paint('rust', 0x241c18, 1.2, { metalness: .5 })
  const stencil = canvasTexture(512, 96, (g, w, h) => {
    g.fillStyle = '#e4d6a8'; g.font = '800 58px "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'
    for (const x of [w * .25, w * .75]) g.fillText('PARAFFIN', x, h / 2)
  })
  function drum(mat, ruptured) {
    const k = kit()
    k.cyl(mat, .3, .3, ruptured ? .72 : .9, 0, ruptured ? .36 : .45, 0)
    for (const y of ruptured ? [.04, .34, .68] : [.03, .31, .61, .88]) k.add(new THREE.TorusGeometry(.305, .018, 6, 24), iron, 0, y, 0, Math.PI / 2)
    if (!ruptured) k.cyl(iron, .05, .05, .05, .15, .92, .05)
    else for (let i = 0; i < 7; i++) k.box(mat, .11, .2 + hash(i) * .1, .012, Math.cos(i * .9) * .29, .76, Math.sin(i * .9) * .29, Math.sin(i * .9) * .5, -i * .9 + Math.PI / 2, 0)
    const g = k.group('paraffin drum')
    g.position.set(-13.9, 0, 8.55)
    scene.add(g)
    return g
  }
  const whole = drum(drumPaint, false), husk = drum(drumChar, true)
  const label = new THREE.Mesh(new THREE.CylinderGeometry(.304, .304, .18, 32, 1, true),
    new THREE.MeshStandardMaterial({ map: stencil, transparent: true, roughness: .6, emissive: 0xffffff, emissiveMap: stencil, emissiveIntensity: .08 }))
  label.position.y = .46
  label.rotation.y = -Math.PI / 4
  whole.add(label)

  // [x, y, z, width, height, heat] about the doorway at (-13.9, 0, 8.3).
  const blaze = buildBlaze({ x: -13.9, z: 8.3, size: .62 }, [
    [0, .75, .28, 1, 1.9, 1.05], [-.85, .05, -.1, 1, 2.9, 1], [.8, .05, -.12, 1.1, 2.6, 1], [0, 1.4, -.1, 1.3, 2.3, .96],
    [-.4, .05, .25, .8, 1.3, .95], [.55, .05, .3, .7, 1.1, .9], [-.9, .05, -1.4, .9, 2.4, .94], [.85, .05, -1.9, .9, 2.2, .92],
    [0, .05, -2.4, 1.2, 2.5, .96], [-.55, .05, -3.2, .9, 2, .9], [.6, .05, -3.6, 1, 2.3, .92], [0, .05, -.9, .8, 1.3, .86]
  ], [[0, .12, -1.6, 2.6, 4.2, .8]])
  scene.add(blaze.root)
  const light = new THREE.PointLight(0xffa459, 0, 11, 2)
  scene.add(light)
  let smokeAt = 0
  return function update(age, t, dt) {
    const started = age > 0, burning = started && age < 12, open = age >= 12
    solid.visible = !open
    // The boards char, sag and give way through the last third of the burn.
    shutters.visible = !open && age < 10.5
    plate.visible = !open && age < 8
    shutters.position.y = -Math.max(0, age - 7.5) * .16
    plank.color.set(0x8a8f86).multiplyScalar(2.4 * (1 - .92 * smooth(.5, 7, age)))
    shell.visible = open
    whole.visible = !started
    husk.visible = started
    blaze.root.visible = burning
    if (burning) {
      blaze.tick(t)
      blaze.root.scale.y = .35 + .65 * smooth(0, 1.8, age) * (1 - .65 * smooth(9.5, 12, age))
      smokeAt -= dt
      if (smokeAt < 0) {
        smokeAt = .28
        puffs.puff(-13.9, 2.6, 8.6, 1, 0x17130f, 2.2, 1.6, 3.4, .55)
        sparks.burst(-13.9 + (Math.random() - .5) * 2, 1 + Math.random(), 8.4, 4, 1.6, 2.2)
      }
    }
    if (open) {
      // It smoulders for the rest of the match.
      smokeAt -= dt
      if (smokeAt < 0) {
        smokeAt = 1.3
        puffs.puff(-13.9, .2, 5.6, 1, 0x6f6a66, .8, 1.6, 4, .2)
      }
    }
    const flicker = 1 + .16 * Math.sin(t * 9.3) + .1 * Math.sin(t * 17.7)
    // Once it is open, the light moves to the far mouth: a bright exit reads as a way through.
    light.position.set(-13.9, burning ? 1.7 : 2.7, burning ? 8.9 : 3.5)
    light.color.set(open ? 0xaec4ee : 0xffa459)
    light.intensity = burning ? 70 * flicker * smooth(0, 1, age) : open ? 22 : 0
    glow.color.setRGB(4.2, .75, .07).multiplyScalar(.75 + .25 * flicker)
  }
}

function buildCrane(scene, sparks, puffs) {
  const iron = paint('rust', 0x565c60, 1.6, { metalness: .65 })
  const rope = paint('timber', 0xa38a60, 2)
  const wood = paint('timber', 0xc69c6c, 2.6)
  const batten = paint('timber', 0x80603f, 2.3)
  const stamp = canvasTexture(256, 192, (g, w, h) => {
    g.fillStyle = 'rgba(25,14,8,.88)'; g.textAlign = 'center'; g.font = '800 34px "Courier New", monospace'
    g.fillText('BLACKWATER', w / 2, 66); g.fillText('DOCK  CO.', w / 2, 108)
    g.font = '700 22px "Courier New", monospace'; g.fillText('LOT 47 - 18 CWT', w / 2, h - 36)
  })
  const stencil = new THREE.MeshStandardMaterial({ map: stamp, transparent: true, roughness: .8,
    polygonOffset: true, polygonOffsetFactor: -2 })
  // Wall jib off the tall block east of Dock Lane.
  const jib = kit()
  jib.box(iron, 2.85, .2, .12, 23.95, 6.6, 17.9)
  jib.box(iron, .08, 1.9, .5, 25.33, 5.9, 17.9)
  jib.box(iron, 2.35, .11, .09, 24.48, 5.82, 17.9, 0, 0, -.68)
  jib.add(new THREE.TorusGeometry(.17, .045, 8, 22), iron, 23.2, 6.36, 17.9)
  jib.cyl(iron, .04, .04, .2, 23.2, 6.36, 17.9, Math.PI / 2)
  jib.cyl(iron, .17, .17, .34, 25.2, 1.25, 17.9, Math.PI / 2)
  jib.cyl(rope, .014, .014, 5.2, 25.19, 4.05, 17.9)
  jib.cyl(rope, .014, .014, 2.0, 24.2, 6.73, 17.9, 0, 0, Math.PI / 2)
  scene.add(jib.group('crane jib'))
  const bulkhead = kit()
  bulkhead.box(iron, .06, .34, .22, 25.32, 3.6, 19.45)
  bulkhead.box(iron, .46, .05, .05, 25.1, 3.74, 19.45)
  bulkhead.cyl(iron, .07, .2, .14, 24.88, 3.66, 19.45)
  for (let i = 0; i < 6; i++) bulkhead.cyl(iron, .008, .008, .2, 24.88 + Math.cos(i * 1.047) * .085, 3.5, 19.45 + Math.sin(i * 1.047) * .085)
  bulkhead.add(new THREE.TorusGeometry(.085, .009, 6, 16), iron, 24.88, 3.41, 19.45, Math.PI / 2)
  scene.add(bulkhead.group('dock lamp'))
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(.06, 12, 8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.1, 1.3), toneMapped: false }))
  bulb.position.set(24.88, 3.52, 19.45)
  const work = new THREE.PointLight(0xffb567, 24, 11, 2)
  work.position.set(24.5, 3.3, 19.8)
  scene.add(bulb, work)
  const link = new THREE.TorusGeometry(.075, .022, 7, 14)
  const chainOf = (from, to) => {
    const k = kit()
    for (let y = from, i = 0; y >= to; y -= .115, i++) k.add(link.clone().scale(1, 1.25, 1), iron, 0, y, 0, 0, i % 2 ? Math.PI / 2 : 0, 0)
    const g = k.group('chain')
    g.position.set(23.2, 0, 17.9)
    scene.add(g)
    return g
  }
  const whole = chainOf(6.2, 4.62), stump = chainOf(6.2, 5.5)

  const slings = kit()
  slings.add(new THREE.TorusGeometry(.13, .035, 8, 18, Math.PI * 1.55), iron, 23.2, 4.47, 17.9, 0, 0, -.9)
  const hook = new THREE.Vector3(23.2, 4.36, 17.9), end = new THREE.Vector3(), mid = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0), turn = new THREE.Quaternion()
  function cord(a, b, r) {
    const geo = new THREE.CylinderGeometry(r, r, a.distanceTo(b), 6)
    geo.applyQuaternion(turn.setFromUnitVectors(up, mid.copy(b).sub(a).normalize()))
    mid.copy(a).add(b).multiplyScalar(.5)
    slings.add(geo, rope, mid.x, mid.y, mid.z)
  }
  for (const x of [21.35, 25.05]) {
    for (const z of [17.0, 18.82]) {
      const top = new THREE.Vector3(x, 3.93, z)
      cord(hook, top, .024)
      cord(top, end.set(x, 2.3, z), .024)
    }
    cord(new THREE.Vector3(x, 2.28, 17.0), end.set(x, 2.28, 18.82), .024)
  }
  const sling = slings.group('slings')
  scene.add(sling)

  // One crate, instanced. Base at the origin.
  const k = kit()
  const W = 1.06, H = .79, D = .86
  k.box(wood, W - .05, H - .05, D - .05, 0, H / 2, 0)
  for (const y of [.035, H - .035]) {
    for (const z of [-D / 2 + .03, D / 2 - .03]) k.box(batten, W, .07, .06, 0, y, z)
    for (const x of [-W / 2 + .03, W / 2 - .03]) k.box(batten, .06, .07, D, x, y, 0)
  }
  for (const x of [-W / 2 + .035, W / 2 - .035]) for (const z of [-D / 2 + .035, D / 2 - .035]) k.box(batten, .075, H, .075, x, H / 2, z)
  for (const s of [-1, 1]) {
    k.box(batten, 1.12, .09, .018, 0, H / 2, s * (D / 2 - .012), 0, 0, s * .6)
    k.add(new THREE.PlaneGeometry(.74, .55), stencil, 0, H / 2, s * (D / 2 + .004), 0, s > 0 ? 0 : Math.PI, 0)
  }
  k.box(iron, .05, H + .01, D + .012, -.27, H / 2, 0)
  k.box(iron, .05, H + .01, D + .012, .27, H / 2, 0)
  const crates = []
  for (let layer = 0; layer < 3; layer++) for (let col = 0; col < 4; col++) for (let row = 0; row < 2; row++) {
    const i = crates.length
    crates.push({ x: 21.63 + col * 1.075, z: 17.47 + row * .88, y: layer * .8, layer,
      yaw: (hash(i + 3) - .5) * (layer === 2 ? .24 : .09), tilt: layer === 2 ? (hash(i + 9) - .5) * .13 : 0 })
  }
  const meshes = k.build().map(([geo, mat]) => {
    const mesh = new THREE.InstancedMesh(geo, mat, crates.length)
    mesh.castShadow = mat !== stencil
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    scene.add(mesh)
    return mesh
  })
  const debris = kit()
  for (let i = 0; i < 46; i++) {
    const s = i % 2 ? 1 : -1
    debris.box(i % 5 ? wood : batten, .2 + hash(i) * .7, .025, .07 + hash(i + 1) * .08,
      21.2 + hash(i + 2) * 4, .11 + hash(i + 3) * .03, 17.9 + s * (.98 + hash(i + 4) * hash(i + 5) * 1.2), 0, hash(i + 6) * 6, (hash(i + 7) - .5) * .1)
  }
  const planks = debris.group('splinters')
  scene.add(planks)
  const dummy = new THREE.Object3D()
  let state = '', landed = true
  return function update(age, t) {
    const falling = age > .5
    const hit = age > 1.19
    whole.visible = sling.visible = !falling
    stump.visible = falling
    planks.visible = hit
    // Half a second of creak, then free fall.
    const creak = age > 0 && !falling ? Math.sin(age * 55) * .035 * age * 2 : 0
    const sway = falling ? 0 : Math.sin(t * .83) * .018
    whole.rotation.z = creak * .02
    stump.rotation.z = falling ? Math.sin(age * 4.2) * .18 * Math.exp(-age * .5) : 0
    sling.position.set(sway + creak, 0, creak * .5)
    const drop = falling ? 4.9 * (age - .5) ** 2 : 0
    const key = age > 3.5 ? 'rest' : age < -1 ? 'hung' : ''
    if (!key || key !== state) {
      state = key
      crates.forEach((c, i) => {
        const extra = c.layer === 2
        const from = 2.33 + c.layer * .8
        let y = Math.max(c.y, from - drop)
        if (y <= c.y) y += Math.abs(Math.sin((age - 1.2) * 13)) * .11 * c.layer * Math.exp(-(age - 1.2) * 4.5)
        const done = falling ? smooth(from - .1, c.y, y) : 0
        dummy.position.set(c.x + (falling ? 0 : sway + creak), falling ? y : from, c.z + (falling ? 0 : creak * .5))
        dummy.rotation.set(0, c.yaw * done, c.tilt * done)
        // The third tier only exists once the dust hides its arrival.
        dummy.scale.setScalar(extra && !hit ? 0 : 1)
        dummy.updateMatrix()
        for (const m of meshes) m.setMatrixAt(i, dummy.matrix)
      })
      for (const m of meshes) m.instanceMatrix.needsUpdate = true
    }
    if (hit && !landed && age < 2.5) {
      puffs.puff(23.2, .15, 19.1, 9, 0x8d8272, 2, 4.2, 2.8, .6)
      puffs.puff(23.2, .15, 16.8, 9, 0x8d8272, 2, 4.2, 2.8, .6)
      sparks.burst(23.2, .3, 18.9, 20, 3, .6)
    }
    landed = hit
  }
}

function buildFusebox(scene, sparks, puffs) {
  const casing = paint('rust', 0x4f6259, 2, { metalness: .5 })
  const iron = paint('rust', 0x2c3033, 1.4, { metalness: .65 })
  const brass = new THREE.MeshStandardMaterial({ color: 0xc19a4e, metalness: .85, roughness: .3 })
  const porcelain = new THREE.MeshStandardMaterial({ color: 0xe8e2d2, roughness: .25 })
  const black = paint('rust', 0x0b0908, 1, { metalness: .2 })
  const danger = canvasTexture(256, 128, (g, w, h) => {
    g.fillStyle = '#a5201a'; g.fillRect(0, 0, w, h)
    g.strokeStyle = '#f0e6cf'; g.lineWidth = 7; g.strokeRect(9, 9, w - 18, h - 18)
    g.fillStyle = '#f0e6cf'; g.textAlign = 'center'; g.font = '800 50px Georgia, serif'
    g.fillText('DANGER', w / 2, 62); g.font = '700 28px Georgia, serif'; g.fillText('AVENUE LAMPS', w / 2, 102)
  })
  const enamel = new THREE.MeshStandardMaterial({ map: danger, roughness: .3, emissive: 0xffffff, emissiveMap: danger, emissiveIntensity: .1 })
  const body = kit()
  body.cyl(iron, .07, .09, 1.1, 0, .55, 0)
  body.cyl(iron, .15, .17, .08, 0, .04, 0)
  body.box(casing, .04, .72, .52, -.11, 1.4, 0)
  for (const s of [-1, 1]) body.box(casing, .24, .72, .03, .01, 1.4, s * .25)
  for (const y of [1.06, 1.76]) body.box(casing, .28, .05, .55, .01, y, 0)
  body.cyl(iron, .022, .022, 3.4, -.09, 3.1, .12)
  for (let i = 0; i < 6; i++) body.cyl(porcelain, .035, .045, .07, -.05, 1.22 + (i % 3) * .2, i < 3 ? -.09 : .09, 0, 0, Math.PI / 2)
  const root = body.group('fusebox')
  const lid = kit()
  lid.box(casing, .04, .68, .48, 0, 0, .24)
  lid.box(brass, .05, .12, .03, .035, -.02, .42)
  lid.add(new THREE.PlaneGeometry(.38, .19), enamel, .024, .12, .24, 0, Math.PI / 2, 0)
  const door = lid.group('fusebox door')
  door.position.set(.14, 1.4, -.24)
  const burn = kit()
  burn.box(black, .02, .62, .46, -.082, 1.4, 0)
  for (let i = 0; i < 6; i++) burn.box(black, .12, .012, .012, -.02, 1.15 + i * .1, (hash(i) - .5) * .3, hash(i + 1) * 3, hash(i + 2), hash(i + 3))
  const scorch = burn.group('fusebox scorch')
  root.add(door, scorch)
  root.position.set(-6.9, 0, 5.6)
  scene.add(root)
  // Lamp heads that shed sparks as the avenue dies.
  const heads = [-25, -10, 4.9, 21.6].flatMap(z => [[-5.12, 4.45, z], [5.12, 4.65, z]])
  let fired = true, next = 0, wave = 3
  return function update(age, t, dt) {
    const blown = age > 0
    scorch.visible = blown
    door.rotation.y = blown ? 2.2 * smooth(0, .18, age) + Math.sin(age * 9) * .25 * Math.exp(-age * 1.6) : 0
    // The avenue's bulbs burst and rain down in three quick volleys.
    if (!blown) wave = 0
    else if (wave < 3 && age < 1 && age > wave * .22) {
      wave++
      for (const [x, y, z] of heads) sparks.burst(x, y, z, 34, 1.5, .7)
    }
    if (!blown) fired = false
    else if (!fired && age < 1) {
      fired = true
      sparks.burst(-6.7, 1.45, 5.6, 110, 4.5, 1.2)
      for (const [x, y, z] of heads) puffs.puff(x, y - .2, z, 1, 0x3a3734, .8, .2, 2.5, .5)
      puffs.puff(-6.7, 1.5, 5.6, 8, 0x2b2926, .9, .7, 3, .7)
    }
    next -= dt
    if (blown && age < 5 && next < 0) {
      next = .35 + Math.random() * .7
      sparks.burst(-6.82, 1.3, 5.6, 9, 1.4, .6)
    }
  }
}

export function buildCityChanges(scene) {
  const sparks = makeSparks(scene), puffs = makePuffs(scene), tags = makeTags(scene)
  const hydrant = buildHydrant(scene)
  const chandlery = buildChandlery(scene, sparks, puffs)
  const crane = buildCrane(scene, sparks, puffs)
  const fusebox = buildFusebox(scene, sparks, puffs)
  const since = list.map(() => Infinity)
  let seen = null, hp = [], last = 0

  // Returns how dark the avenue is (0 or 1) for the lamps.
  return function update(game, t, camera) {
    const dt = Math.min(.1, Math.max(0, t - last))
    last = t
    const mask = game?.city?.mask ?? 0
    // Bits only ever clear when a new match begins.
    if (!game || (seen !== null && seen & ~mask)) {
      seen = null
      hp = []
      since.fill(Infinity)
      sparks.clear()
      puffs.clear()
    }
    list.forEach((c, i) => {
      if (!(mask & 1 << i)) since[i] = Infinity
      // Already true when we first looked: show the aftermath, not the event.
      else if (since[i] === Infinity) since[i] = seen === null ? LONG_AGO : t
    })
    if (game) seen = mask
    const age = id => since[index[id]] === Infinity ? -10 : Math.max(.001, t - since[index[id]])

    list.forEach((c, i) => {
      const item = tags[c.id], target = targets[c.id]
      const left = game?.city?.hp?.[i] ?? target.hp
      if (hp[i] !== undefined && left < hp[i]) {
        item.hurt = t
        sparks.burst(target.x, target.y, target.z, 18, 2.6)
      }
      hp[i] = left
      const { tag, holes } = item
      tag.visible = !(mask & 1 << i)
      const damage = 1 - Math.max(0, left) / target.hp
      holes.forEach((h, n) => { h.visible = n < Math.ceil(damage * holes.length - .01) })
      const ring = Math.max(0, 1 - (t - item.hurt) / 1.2)
      tag.rotation.set(Math.sin((t - item.hurt) * 17) * ring * .5,
        Math.atan2(camera.position.x - tag.position.x, camera.position.z - tag.position.z) + Math.sin(t * 1.3 + i) * .3,
        Math.sin(t * 2.1 + i * 2) * .07 + damage * .42)
    })
    hydrant(age('hydrant'), t)
    chandlery(age('chandlery'), t, dt)
    crane(age('crane'), t)
    fusebox(age('fusebox'), t, dt)
    sparks.step(dt)
    puffs.step(dt)
    return age('fusebox') > .15 ? 1 : 0
  }
}
