// What a change to each city looks like. The server owns whether it happened
// (game.city mask and hit points); this file only watches and draws.
import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { CHANGES, inZone } from '../shared/changes.js'
import { scanMaps } from './materials.js'
import { buildBlaze, fireOut } from './fires.js'
import { flood } from './footing.js'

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
function makeTags(scene, spots) {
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
  return Object.fromEntries(spots.map(([id, x, y, z, size = 1]) => {
    const tag = new THREE.Group()
    tag.position.set(x, y, z)
    tag.scale.setScalar(size)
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
  function puff(x, y, z, n, color, size, spread, life = 2.4, alpha = .5, rise = 0) {
    for (let i = 0; i < n; i++) {
      const p = puffs[next++ % count]
      const a = Math.random() * Math.PI * 2
      p.sprite.position.set(x + (Math.random() - .5) * spread, y + Math.random() * .3, z + (Math.random() - .5) * spread * .5)
      p.v.set(Math.cos(a) * spread * .35, .15 + Math.random() * .35 + rise * (.7 + Math.random() * .6), Math.sin(a) * spread * .35)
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
    flood.zone = open ? CHANGES.storm[0].zone : null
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

// A boarded shopfront that burns through: walls at z0 and z1, `w` wide about `cx`.
function buildShop(scene, sparks, puffs, shop) {
  const { cx, z0, z1, w, ceiling } = shop
  const d = z1 - z0, zc = (z0 + z1) / 2, k = w / 2.6, deep = d / 3.6
  const x = dx => cx + dx * k
  const brick = paint(...shop.wall)
  const planks = shop.plank || 0x8a8f86
  const plank = paint('timber', planks, 2.4)
  const iron = paint('rust', 0x34373a, 1.3, { metalness: .6 })
  const board = canvasTexture(1024, 144, (g, w, h) => {
    g.fillStyle = '#132c31'; g.fillRect(0, 0, w, h)
    g.strokeStyle = '#d9c48d'; g.lineWidth = 8; g.strokeRect(12, 12, w - 24, h - 24)
    g.fillStyle = '#e8dcb4'; g.font = '700 76px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'
    g.fillText(shop.sign, w / 2, h / 2 + 4)
    for (let i = 0; i < 700; i++) {
      g.fillStyle = 'rgba(20,10,5,' + hash(i) * .25 + ')'
      g.fillRect(hash(i + 1) * w, hash(i + 2) * h, hash(i + 3) * 14, 2 + hash(i + 4) * 4)
    }
  })
  const sign = new THREE.MeshStandardMaterial({ map: board, roughness: .4, emissive: 0xffffff,
    emissiveMap: board, emissiveIntensity: .06 })
  const wall = kit()
  wall.box(brick, w + .02, shop.high, d - .1, cx, shop.high / 2, zc)
  for (const [z, s] of [[z1, 1], [z0, -1]]) {
    // Stone lintel, sill and jambs round a boarded opening.
    wall.box(brick, w + .02, .28, .16, cx, 3.12, z + s * .02)
    for (const at of [x(-1.18), x(1.18)]) wall.box(brick, .24, 2.98, .14, at, 1.49, z + s * .02)
    wall.box(iron, 2.2 * k, .1, .08, cx, .07, z + s * .1)
  }
  const solid = wall.group(shop.name + ' wall')
  const boards = kit()
  for (const [z, s] of [[z1, 1], [z0, -1]]) {
    for (let i = 0; i < 11; i++) {
      boards.box(plank, (shop.plank ? .15 : .19) * k, 2.86 - hash(i + s + 2) * .08, .06, x(-1 + i * .2), 1.54, z + s * (.02 + hash(i * 3 + s) * .025),
        0, 0, (hash(i + 31) - .5) * .012)
    }
    for (const y of [.62, 2.35]) boards.box(iron, 2.18 * k, .09, .03, cx, y, z + s * .085)
    boards.box(plank, 2.5 * k, .17, .05, cx, 1.5, z + s * .09, 0, 0, s * .34)
    boards.box(iron, .16, .2, .05, x(.28), 1.22, z + s * .13)
  }
  const shutters = boards.group(shop.name + ' boards')
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(2.3, .32), sign)
  plate.position.set(cx, 3.5, z1 + .04 + (shop.proud || 0))
  scene.add(solid, shutters, plate)

  const soot = new THREE.MeshBasicMaterial({ map: sootTexture(), transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -3 })
  const char = paint('timber', 0x3a2e26, 1.4, { roughness: .95 })
  const ash = shop.daylight ? paint('concrete', 0x8a8278, 2.2) : paint('concrete', 0x2a2724, 1.1)
  const scorched = paint('brick', 0x8a6a5a, shop.daylight ? 2.4 : 1)
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, .75, .07), toneMapped: false })
  const burnt = kit()
  // Linings stand just inside the two walls so the passage reads as gutted.
  for (const side of [-1, 1]) {
    const at = x(1.24 * side)
    burnt.box(scorched, .1, ceiling, d + .02, at, ceiling / 2, zc)
    for (let i = 0; .35 + i * .72 < d; i++) {
      burnt.box(char, .09, ceiling - 1.2 + hash(i + at) * 1.1, .14, at - side * .08, (ceiling - .8) / 2, z0 + .35 + i * .72)
    }
  }
  burnt.box(char, w, .14, d + .06, cx, ceiling + .02, zc)
  for (let i = 0; i < 4 * deep; i++) burnt.box(char, w - .05, .17, .2, cx, ceiling - .12, z0 + .5 + i * .9, 0, 0, (hash(i + 5) - .5) * .09)
  burnt.box(ash, w - .05, .024, d + .1, cx, .105, zc)
  burnt.box(char, .2, .2, 2.7, x(-.98), .55, zc - .3, .38, .1, 0)
  burnt.box(char, .17, .17, 2.1, x(.98), .42, zc + .4, -.31, -.14, 0)
  for (let i = 0; i < 70 * deep; i++) {
    const side = i % 2 ? -1 : 1
    burnt.box(i % 3 ? char : ash, .05 + hash(i) * .22, .03 + hash(i + 1) * .07, .06 + hash(i + 2) * .3,
      cx + side * (1.24 * k - hash(i + 3) * hash(i + 4) * .9), .13, z0 + .1 + hash(i + 5) * (d - .2), 0, hash(i + 6) * 6, 0)
  }
  // Snapped board ends still nailed to the frame.
  for (const [z, s] of [[z1, 1], [z0, -1]]) {
    for (let i = 0; i < 11; i++) {
      const h = .1 + hash(i * 7 + s) * .42
      burnt.box(char, .17 * k, h, .06, x(-1 + i * .2), 2.98 - h / 2, z + s * .03, 0, 0, (hash(i + 8) - .5) * .2)
    }
  }
  for (let i = 0; i < 46 * deep; i++) {
    burnt.box(glow, .015 + hash(i + 40) * .05, .012, .012 + hash(i + 41) * .03,
      cx + (hash(i + 42) - .5) * (w - .2), .13 + hash(i + 43) * .02, z0 + .2 + hash(i + 44) * (d - .4), 0, hash(i) * 6, 0)
  }
  const shell = burnt.group('burned passage')
  for (const [z, turn] of [[z1 + .11, 0], [z0 - .11, Math.PI]]) {
    const stain = new THREE.Mesh(new THREE.PlaneGeometry(4, 3.6), soot)
    stain.position.set(cx, 3.55, z)
    stain.rotation.y = turn
    shell.add(stain)
  }
  scene.add(shell)

  // A way through must read as burnt out, not as a corridor: a charred doorframe, the cask's bent hoops,
  // and coals that stay alight until the round ends.
  let ruin = null, coals = null, coalGlow = null, lit = null
  if (shop.daylight) {
    const black = paint('timber', 0x3a2a1e, 2, { roughness: .92 })
    const hoop = paint('rust', 0x8a6a54, 2.6, { metalness: .45 })
    const frame = kit()
    for (const [z, s] of [[z1, 1], [z0, -1]]) {
      for (const side of [-1, 1]) {
        frame.box(black, .2, 2.95, .22, cx + side * 1.13, 1.47, z + s * .15, 0, 0, side * .012)
      }
      frame.box(black, 2.46, .26, .22, cx, 3, z + s * .15, 0, 0, .03)
      // What the fire left of the boards: a few stubs, no two alike, each split at the end.
      for (let i = 0; i < 4; i++) {
        const side = hash(i * 5 + s + 2) < .5 ? -1 : 1, len = .1 + hash(i + 17 + s) * .5, high = .06 + hash(i + 23) * .15
        const y = .25 + i * .66 + hash(i * 3 + s) * .34, tilt = (hash(i + 3 + s) - .5) * .5
        frame.box(black, len, high, .045, cx + side * (1.04 - len / 2), y, z + s * .17, 0, 0, tilt)
        for (let k = 0; k < 2; k++) {
          const sliver = .05 + hash(i * 7 + k + s) * .16
          frame.box(black, sliver, high * (.18 + hash(i + k) * .2), .03, cx + side * (1.04 - len - sliver / 2 + .02),
            y + (k - .5) * high * .66 - side * (len / 2) * Math.sin(tilt), z + s * .17, 0, 0, tilt + (hash(i + k + 31) - .5) * .5)
        }
      }
      for (let i = 0; i < 5; i++) {
        const len = .08 + hash(i + 50 + s) * .42, wide = .07 + hash(i + 61) * .13
        frame.box(black, wide, len, .045, cx - .82 + i * .41 + (hash(i + s + 9) - .5) * .2, 2.9 - len / 2, z + s * .16, 0, 0, (hash(i + 9) - .5) * .4)
      }
    }
    const bent = () => {
      const ring = new THREE.TorusGeometry(.34, .025, 6, 40)
      const at = ring.getAttribute('position')
      for (let i = 0; i < at.count; i++) at.setXYZ(i, at.getX(i), at.getY(i) * .72, at.getZ(i) + Math.max(0, at.getX(i)) ** 2 * 2)
      ring.computeVertexNormals()
      return ring
    }
    frame.add(bent(), hoop, cx + .45, .05, z1 + .9, -Math.PI / 2, 0, .5)
    frame.add(bent(), hoop, cx - .72, .28, z1 + .42, -.35, .7, 0)
    ruin = frame.group('burnt doorframe')
    coalGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, .46, .03), toneMapped: false })
    const dull = new THREE.MeshBasicMaterial({ color: new THREE.Color(.34, .12, .012), toneMapped: false })
    const embers = kit()
    for (let i = 0; i < 260; i++) {
      const z = z1 + 1.15 - hash(i + 71) ** 1.2 * (d + 1.2)
      embers.add(new THREE.IcosahedronGeometry(.012 + hash(i + 70) ** 2 * .045, 0).scale(1.4, .45, 1), i % 3 ? dull : coalGlow,
        cx + (hash(i + 72) - .5) * (w - .4), (z > z1 ? .018 : .128) + hash(i + 73) * .012, z, 0, hash(i) * 6, 0)
    }
    coals = embers.group('embers')
    for (const o of coals.children) o.castShadow = o.receiveShadow = false
    ruin.visible = coals.visible = false
    scene.add(ruin, coals)
  }

  const [whole, husk] = shop.vessel(scene, iron)
  whole.position.set(cx, 0, z1 + .45)
  husk.position.copy(whole.position)

  // [x, y, z, width, height, heat] about the doorway at (-13.9, 0, 8.3).
  const blaze = buildBlaze({ x: cx, z: z1 + .2, size: .62 }, [
    [0, .75, .28, 1, 1.9, 1.05], [-.85, .05, -.1, 1, 2.9, 1], [.8, .05, -.12, 1.1, 2.6, 1], [0, 1.4, -.1, 1.3, 2.3, .96],
    [-.4, .05, .25, .8, 1.3, .95], [.55, .05, .3, .7, 1.1, .9], [-.9, .05, -1.4, .9, 2.4, .94], [.85, .05, -1.9, .9, 2.2, .92],
    [0, .05, -2.4, 1.2, 2.5, .96], [-.55, .05, -3.2, .9, 2, .9], [.6, .05, -3.6, 1, 2.3, .92], [0, .05, -.9, .8, 1.3, .86]
  ].map(([rx, y, z, rw, rh, heat]) => [rx * k, y, z < -.5 ? z * deep : z, rw, rh, heat]),
  [[0, .12, -1.6 * deep, w, 4.2 * deep, .8]])
  scene.add(blaze.root)
  const light = new THREE.PointLight(0xffa459, 0, 11, 2)
  scene.add(light)
  let smokeAt = 0
  return function update(age, t, dt, pending, game) {
    // The server finishes a fire when a round ends, so no longer pending means burnt out.
    const started = age > 0, open = age >= 12 || (started && !!game && !pending), burning = started && !open
    if (ruin) {
      if (!started) lit = null
      else if (lit === null && game) lit = game.ledger?.find(e => e.change === 'bond')?.round ?? game.round
      ruin.visible = open
      coals.visible = open && game?.round === lit
      coalGlow.color.setRGB(1.3, .46, .03).multiplyScalar(.8 + .2 * Math.sin(t * 3.1) * Math.sin(t * 7.3))
    }
    solid.visible = !open
    // The boards char, sag and give way through the last third of the burn.
    shutters.visible = !open && age < 10.5
    plate.visible = !open && age < 8
    shutters.position.y = -Math.max(0, age - 7.5) * .16
    plank.color.set(planks).multiplyScalar(2.4 * (1 - .92 * smooth(.5, 7, age)))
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
        // Thin brown-grey rags that climb and open out; stacked dark sprites read as a black ball.
        puffs.puff(cx + (Math.random() - .5) * 1.4, 2.7 + Math.random() * 1.3, z1 + .45, 1, Math.random() < .4 ? 0x4a3d32 : 0x2c2723,
          .7 + Math.random() * .8, .9, 3.8, .2, 2.4)
        sparks.burst(cx + (Math.random() - .5) * 2, 1 + Math.random(), z1 + .3, 4, 1.6, 2.2)
      }
    }
    if (open) {
      // It smoulders for the rest of the match.
      smokeAt -= dt
      if (smokeAt < 0) {
        smokeAt = 1.3
        puffs.puff(cx, .2, z0 + 1.1, 1, 0x6f6a66, .8, 1.6, 4, .2)
      }
    }
    const flicker = 1 + .16 * Math.sin(t * 9.3) + .1 * Math.sin(t * 17.7)
    // Once it is open, the light moves to the far mouth: a bright exit reads as a way through.
    // (The bonded store opens by day: its far mouth is daylight, low enough to rake the floor.)
    light.position.set(cx, burning ? 1.7 : shop.daylight ? 1.9 : 2.7, burning ? z1 + .8 : shop.daylight ? z0 + .7 : z0 - 1)
    light.color.set(!open ? 0xffa459 : shop.daylight ? 0xfff0da : 0xaec4ee)
    light.intensity = burning ? 70 * flicker * smooth(0, 1, age) : open ? shop.daylight ? 40 : 22 : 0
    glow.color.setRGB(4.2, .75, .07).multiplyScalar(.75 + .25 * flicker)
  }
}

function paraffinDrum(scene, iron) {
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
    scene.add(g)
    return g
  }
  const whole = drum(drumPaint, false), husk = drum(drumChar, true)
  const label = new THREE.Mesh(new THREE.CylinderGeometry(.304, .304, .18, 32, 1, true),
    new THREE.MeshStandardMaterial({ map: stencil, transparent: true, roughness: .6, emissive: 0xffffff, emissiveMap: stencil, emissiveIntensity: .08 }))
  label.position.y = .46
  label.rotation.y = -Math.PI / 4
  whole.add(label)
  return [whole, husk]
}

function stencilPaint(lines) {
  const stamp = canvasTexture(256, 192, (g, w, h) => {
    g.fillStyle = 'rgba(25,14,8,.88)'; g.textAlign = 'center'; g.font = '800 34px "Courier New", monospace'
    g.fillText(lines[0], w / 2, 66); g.fillText(lines[1], w / 2, 108)
    g.font = '700 22px "Courier New", monospace'; g.fillText(lines[2], w / 2, h - 36)
  })
  return new THREE.MeshStandardMaterial({ map: stamp, transparent: true, roughness: .8,
    polygonOffset: true, polygonOffsetFactor: -2 })
}

// One crate, instanced. Base at the origin, 1.06 x .79 x .86.
function crateMeshes(scene, count, wood, batten, iron, stencil, brace = true) {
  const k = kit()
  const W = 1.06, H = .79, D = .86
  k.box(wood, W - .05, H - .05, D - .05, 0, H / 2, 0)
  for (const y of [.035, H - .035]) {
    for (const z of [-D / 2 + .03, D / 2 - .03]) k.box(batten, W, .07, .06, 0, y, z)
    for (const x of [-W / 2 + .03, W / 2 - .03]) k.box(batten, .06, .07, D, x, y, 0)
  }
  for (const x of [-W / 2 + .035, W / 2 - .035]) for (const z of [-D / 2 + .035, D / 2 - .035]) k.box(batten, .075, H, .075, x, H / 2, z)
  for (const s of [-1, 1]) {
    // Under a net the diagonal braces would read as more lattice.
    if (brace) k.box(batten, 1.12, .09, .018, 0, H / 2, s * (D / 2 - .012), 0, 0, s * .6)
    k.add(new THREE.PlaneGeometry(.74, .55), stencil, 0, H / 2, s * (D / 2 + .004), 0, s > 0 ? 0 : Math.PI, 0)
  }
  k.box(iron, .05, H + .01, D + .012, -.27, H / 2, 0)
  k.box(iron, .05, H + .01, D + .012, .27, H / 2, 0)
  return k.build().map(([geo, mat]) => {
    const mesh = new THREE.InstancedMesh(geo, mat, count)
    mesh.castShadow = mat !== stencil
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    scene.add(mesh)
    return mesh
  })
}

function buildCrane(scene, sparks, puffs) {
  const iron = paint('rust', 0x565c60, 1.6, { metalness: .65 })
  const rope = paint('timber', 0xa38a60, 2)
  const wood = paint('timber', 0xc69c6c, 2.6)
  const batten = paint('timber', 0x80603f, 2.3)
  const stencil = stencilPaint(['BLACKWATER', 'DOCK  CO.', 'LOT 47 - 18 CWT'])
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
  const work = new THREE.PointLight(0xffc084, 24, 11, 2)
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

  const crates = []
  for (let layer = 0; layer < 3; layer++) for (let col = 0; col < 4; col++) for (let row = 0; row < 2; row++) {
    const i = crates.length
    crates.push({ x: 21.63 + col * 1.075, z: 17.47 + row * .88, y: layer * .8, layer,
      yaw: (hash(i + 3) - .5) * (layer === 2 ? .24 : .09), tilt: layer === 2 ? (hash(i + 9) - .5) * .13 : 0 })
  }
  const meshes = crateMeshes(scene, crates.length, wood, batten, iron, stencil)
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

// A rope or rod between two points, into a kit.
function cord(into, mat, a, b, r) {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b)
  const geo = new THREE.CylinderGeometry(r, r, from.distanceTo(to), 6)
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()))
  into.add(geo, mat, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
}

// Where water or ice ends, in canvas units 0..1: a rounded square for the flood, a circle for ice.
function shore(i, round) {
  const t = i / 90 * Math.PI * 2, c = Math.cos(t), sn = Math.sin(t)
  const reach = (round ? 1 : Math.min(1 / Math.abs(c), 1 / Math.abs(sn), 1.22)) * (.5 - 9 / 256) * (1 - hash(i % 90) * .09)
  return [.5 + c * reach, .5 + sn * reach]
}

// Water or ice lying on the ground: rippled, ragged at the edge.
function groundSheet(geo, look) {
  const ripple = canvasTexture(256, 256, (g, w, h) => {
    const image = g.createImageData(w, h), a = Math.PI * 2 / w
    const height = (x, y) => Math.sin(a * (3 * x + y)) + Math.sin(a * (2 * y - x) * 2) * .7 + Math.sin(a * (5 * x + 4 * y)) * .35
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (height(x + 1, y) - height(x, y)) * 4, dy = (height(x, y + 1) - height(x, y)) * 4
      const n = Math.hypot(dx, dy, 1)
      image.data.set([128 - dx / n * 127, 128 + dy / n * 127, 128 + 127 / n, 255], (y * w + x) * 4)
    }
    g.putImageData(image, 0, 0)
  })
  ripple.colorSpace = THREE.NoColorSpace
  ripple.wrapS = ripple.wrapT = THREE.RepeatWrapping
  ripple.repeat.set(3, 2)
  const ragged = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h)
    g.filter = 'blur(5px)'; g.fillStyle = '#fff'
    g.beginPath()
    for (let i = 0; i <= 90; i++) {
      const [u, v] = shore(i, look.round)
      g[i ? 'lineTo' : 'moveTo'](u * w, v * h)
    }
    g.fill()
  })
  ragged.colorSpace = THREE.NoColorSpace
  const material = new THREE.MeshStandardMaterial({ color: look.color, roughness: look.rough, metalness: look.metal,
    map: look.map || null, normalMap: ripple, normalScale: new THREE.Vector2(look.bump, look.bump), alphaMap: ragged,
    transparent: true, opacity: look.opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })
  const mesh = new THREE.Mesh(geo, material)
  mesh.receiveShadow = true
  mesh.renderOrder = -2
  mesh.visible = false
  return { mesh, ripple }
}

// The loading hatch in the roof of the Portico. Two shut plank leaves, a rope from their hasp along the vault
// to an iron cleat on the east wall, made fast with a red wedge. Shoot the wedge: the rope whips away, the
// leaves swing down and eight metres of crates fall out and shut the passage.
const VAULT = x => 2.77 + .89 * Math.sqrt(Math.max(0, 1 - (x / 4) ** 2))
const HATCH = { x: 0, z: 18.68, y: 3.63, half: 1.2, long: 1.3 }
const CLEAT = { x: 3.8, y: 2.2, z: 19 }
function buildNet(scene, sparks, puffs) {
  const iron = paint('rust', 0x565c60, 1.5, { metalness: .65 })
  const rope = paint('timber', 0xf0dcab, 5.5)
  const wood = paint('timber', 0xb4b2a6, 4)
  const batten = paint('timber', 0x8d877a, 3.4)
  const red = paint('timber', 0xb83a28, 3.2, { roughness: .7 })
  const stencil = stencilPaint(['CAPE SOLIS', 'BONDED', 'LOT 12 - 25 CWT'])
  const crates = []
  for (let layer = 0; layer < 3; layer++) for (let col = 0; col < 8; col++) for (let row = 0; row < 2; row++) {
    const i = crates.length
    crates.push({ x: -3.5 + col, z: 18.875 + row * .75, y: layer * .8, hung: layer === 2 && row === 0 && [3, 4].includes(col),
      yaw: (hash(i + 3) - .5) * .07 })
  }
  const meshes = crateMeshes(scene, crates.length, wood, batten, iron, stencil, false)

  // A leaf: planks across, three iron straps along, a hinge strap at its pivot edge. Built from the pivot
  // edge outwards (+x), so the right one is turned about y.
  const leaf = () => {
    const k = kit()
    const planks = 6, run = HATCH.long / planks
    for (let i = 0; i < planks; i++) k.box(i % 2 ? batten : wood, HATCH.half - .02, .05, run - .012, HATCH.half / 2, 0, -HATCH.long / 2 + run * (i + .5))
    for (const x of [.22, .6, .98]) k.box(iron, .1, .062, HATCH.long + .02, x, 0, 0)
    k.box(iron, .12, .066, HATCH.long, .03, 0, 0)
    for (const x of [.22, .6, .98]) for (const z of [-.55, 0, .55]) k.cyl(iron, .022, .022, .07, x, 0, z, 0, 0, 0, 6)
    return k.group('hatch leaf')
  }
  const leaves = [-1, 1].map(side => {
    const pivot = new THREE.Group()
    pivot.position.set(HATCH.x + side * HATCH.half, HATCH.y, HATCH.z)
    const one = leaf()
    one.rotation.y = side > 0 ? Math.PI : 0
    pivot.add(one)
    scene.add(pivot)
    return pivot
  })

  const fixed = kit()
  // Hasp and ring bolt where the leaves meet, the wedge under the rope on the cleat, the cleat and its plate.
  fixed.box(iron, .26, .05, .12, 0, 3.6, HATCH.z)
  fixed.add(new THREE.TorusGeometry(.07, .02, 6, 12), iron, 0, 3.56, HATCH.z, Math.PI / 2, 0, 0)
  fixed.box(iron, .06, .16, .3, 3.93, CLEAT.y, CLEAT.z)
  fixed.box(iron, .16, .05, .3, CLEAT.x + .05, CLEAT.y, CLEAT.z)
  for (const dz of [-.13, .13]) fixed.box(iron, .06, .08, .06, CLEAT.x + .13, CLEAT.y, CLEAT.z + dz)
  // The rope's end, made fast in figures of eight and left to hang.
  for (let n = 0; n < 3; n++) fixed.add(new THREE.TorusGeometry(.065, .018, 6, 10), rope, CLEAT.x + .06, CLEAT.y + .025, CLEAT.z + (n - 1) * .07, 0, Math.PI / 2, 0)
  cord(fixed, rope, [CLEAT.x + .06, CLEAT.y + .03, CLEAT.z + .15], [CLEAT.x + .02, CLEAT.y - .32, CLEAT.z + .28], .02)
  scene.add(fixed.group('hatch fittings'))
  // The red-painted wedge, driven in beside the cleat; its bullet marks are the marks the shots leave.
  const wedgeShape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(.3, 0), new THREE.Vector2(.3, .11)])
  const wedgeGeo = new THREE.ExtrudeGeometry(wedgeShape, { depth: .13, bevelEnabled: false })
  const wedge = new THREE.Mesh(wedgeGeo, red)
  // Its big face looks into the arch; it lies along z from the cleat towards the hatch's end of the wall.
  wedge.position.set(CLEAT.x + .02, CLEAT.y - .06, CLEAT.z - .12)
  wedge.rotation.set(0, Math.PI / 2, 0)
  wedge.castShadow = true
  scene.add(wedge)
  const bore = new THREE.MeshBasicMaterial({ color: 0x08080a })
  const marks = [[.08, .012], [.14, .02], [.2, .03], [.25, .045]].map(([u, v]) => {
    const mark = new THREE.Mesh(new THREE.CircleGeometry(.013, 8), bore)
    mark.position.set(CLEAT.x + .02 - .003, CLEAT.y - .06 + v, CLEAT.z - .12 - u)
    mark.rotation.y = -Math.PI / 2
    mark.visible = false
    scene.add(mark)
    return mark
  })
  // The stencilled board over the cleat.
  const board = new THREE.Mesh(new THREE.PlaneGeometry(.62, .22), new THREE.MeshStandardMaterial({ roughness: .85, map: canvasTexture(256, 96, (g, w, h) => {
    g.fillStyle = '#d7cdb0'; g.fillRect(0, 0, w, h)
    g.strokeStyle = '#3a2a1a'; g.lineWidth = 4; g.strokeRect(5, 5, w - 10, h - 10)
    g.fillStyle = '#2a1c10'; g.textAlign = 'center'; g.font = '800 34px "Courier New", monospace'
    g.fillText('STAND CLEAR', w / 2, 44); g.fillText('- LOAD -', w / 2, 82)
  }) }))
  board.position.set(3.96, CLEAT.y + .46, CLEAT.z)
  board.rotation.y = -Math.PI / 2
  scene.add(board)

  // The rope along the vault from the hasp to the wall, then down to the cleat: hugging the plaster, nothing hangs.
  const slung = kit()
  const path = [0, .8, 1.6, 2.4, 3.1, 3.6, 3.9].map(x => [x, VAULT(x) - .035, HATCH.z + (CLEAT.z - HATCH.z) * (x / 3.9) ** 2])
  path.push([3.88, CLEAT.y + .35, CLEAT.z], [CLEAT.x + .06, CLEAT.y + .05, CLEAT.z])
  for (let i = 0; i < path.length - 1; i++) cord(slung, rope, path[i], path[i + 1], .024)
  const sling = slung.group('hatch rope')
  const fallen = kit()
  // The parted hoist rope, lying where it fell.
  fallen.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-1.3, 2.47, 19.1], [-.4, 2.52, 19.55], [.3, 2.47, 19.2],
    [.5, 2.5, 19.9], [.66, 2.2, 20.2], [.5, 1.35, 20.24], [.72, .9, 20.2]].map(p => new THREE.Vector3(...p))), 60, .05, 6), rope, 0, 0, 0)
  for (let i = 0; i < 40; i++) {
    const side = i % 2 ? 1 : -1
    fallen.box(i % 5 ? wood : batten, .2 + hash(i) * .7, .025, .07 + hash(i + 1) * .08,
      -3.8 + hash(i + 2) * 7.6, .05, 19.25 + side * (.85 + hash(i + 4) * hash(i + 5) * 1.3), 0, hash(i + 6) * 6, 0)
  }
  const wreck = fallen.group('hatch down')
  scene.add(sling, wreck)
  const dummy = new THREE.Object3D()
  let state = '', landed = true
  return function update(age, t, dt, pending, game) {
    const falling = age > .5, hit = age > .92
    sling.visible = !falling
    wreck.visible = hit
    // The leaves creak against the rope, then let go and swing down on their hinges, and hang.
    const strain = age > 0 && !falling ? Math.sin(age * 55) * .02 * age * 2 : 0
    const open = 1.52 * smooth(.5, .95, age) + (age > .95 ? .09 * Math.sin((age - .95) * 9) * Math.exp(-(age - .95) * 2.5) : 0)
    leaves[0].rotation.z = -(open + strain)
    leaves[1].rotation.z = open + strain
    // Shots leave their marks on the wedge.
    const index = CHANGES.cape.findIndex(c => c.id === 'net'), left = game?.city?.hp?.[index], shots = left === undefined ? 0 : 1 - Math.max(0, left) / 60
    marks.forEach((m, n) => { m.visible = !falling && n < Math.ceil(shots * marks.length - .01) })
    wedge.visible = !falling
    const drop = falling ? 4.9 * (age - .5) ** 2 : 0
    const key = age > 2.5 ? 'rest' : age < -1 ? 'hung' : ''
    if (!key || key !== state) {
      state = key
      crates.forEach((c, i) => {
        // Out of the hatch, down to where they come to rest. The others turn up in the dust.
        const y = c.hung ? Math.max(c.y, 2.8 - drop) : c.y
        dummy.position.set(c.x + (hit ? (hash(i + 17) - .5) * .09 : 0), hit ? y : 2.8 - drop, c.z + (hit ? (hash(i + 11) - .5) * .07 : 0))
        dummy.rotation.set(0, hit ? c.yaw * 2.2 : 0, 0)
        dummy.scale.set(.93, 1, .86).multiplyScalar(hit || (c.hung && falling) ? 1 : 0)
        dummy.updateMatrix()
        for (const m of meshes) m.setMatrixAt(i, dummy.matrix)
      })
      for (const m of meshes) m.instanceMatrix.needsUpdate = true
    }
    if (hit && !landed && age < 2.2) {
      for (const x of [-3, 0, 3]) for (const z of [18.2, 20.4]) puffs.puff(x, .15, z, 4, 0x9a8c74, 2, 2.6, 2.6, .55)
      sparks.burst(0, .3, 20.1, 16, 3, .6)
    }
    landed = hit
  }
}

// A wheel on a post lets the harbour into the yard west of it.
function buildSluice(scene, puffs) {
  const iron = paint('rust', 0x3a3d40, 1.5, { metalness: .65 })
  const red = paint('rust', 0xa8392a, 2, { metalness: .4, roughness: .55 })
  const brass = new THREE.MeshStandardMaterial({ color: 0xc19a4e, metalness: .85, roughness: .3 })
  const plate = canvasTexture(256, 160, (g, w, h) => {
    g.fillStyle = '#e9e0c4'; g.fillRect(0, 0, w, h)
    g.strokeStyle = '#1d3a4a'; g.lineWidth = 8; g.strokeRect(10, 10, w - 20, h - 20)
    g.fillStyle = '#1d3a4a'; g.textAlign = 'center'; g.font = '800 56px Georgia, serif'
    g.fillText('SLUICE', w / 2, 80); g.font = '700 21px Georgia, serif'; g.fillText('TURN TO FLOOD', w / 2, 124)
  })
  const post = kit()
  post.cyl(iron, .12, .15, 1.1, 16.6, .55, 13)
  post.cyl(iron, .22, .24, .07, 16.6, .035, 13)
  post.cyl(brass, .05, .05, .3, 16.42, 1.15, 13, 0, 0, Math.PI / 2)
  const oak = paint('timber', 0xaeb0a8, 3.6, { roughness: .9 })
  for (const z of [12.4, 13.6]) post.box(oak, .14, 1.78, .13, 17.02, .89, z)
  post.box(oak, .17, .15, 1.36, 17.02, 1.74, 13)
  for (let i = 0; i < 9; i++) post.box(iron, 1.1, .025, .06, 15.75, .03, 12.5 + i * .125)
  scene.add(post.group('sluice post'))
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(.46, .29), new THREE.MeshStandardMaterial({ map: plate, roughness: .3 }))
  sign.position.set(16.44, .66, 13)
  sign.rotation.y = -Math.PI / 2
  const spokes = kit()
  spokes.add(new THREE.TorusGeometry(.38, .035, 8, 28), red, 0, 0, 0)
  for (let i = 0; i < 3; i++) spokes.box(red, .74, .04, .04, 0, 0, 0, 0, 0, i * Math.PI / 3)
  spokes.cyl(brass, .08, .08, .1, 0, 0, 0, Math.PI / 2)
  spokes.cyl(brass, .025, .025, .16, .36, 0, -.08, Math.PI / 2)
  const wheel = spokes.group('sluice wheel')
  const axle = new THREE.Group()
  axle.position.set(16.28, 1.15, 13)
  axle.rotation.y = Math.PI / 2
  axle.add(wheel)
  const lift = kit()
  for (let i = 0; i < 4; i++) lift.box(oak, .08, .2, 1.08, 0, -.32 + i * .213, 0)
  for (const y of [-.25, .1]) lift.box(iron, .1, .07, 1.12, 0, y, 0)
  lift.cyl(brass, .018, .018, .9, 0, .85, 0)
  const gate = lift.group('sluice gate')
  scene.add(sign, axle, gate)
  // Scale grows from the gate's side of the yard.
  const zone = CHANGES.cape.find(c => c.id === 'sluice').zone
  const wide = 16.6 - zone.minX
  const geo = new THREE.PlaneGeometry(wide, zone.maxZ - zone.minZ)
  geo.rotateX(-Math.PI / 2)
  geo.translate(-wide / 2, 0, 0)
  // Clear shallow water. Colour and cover come from the depth, which runs out to nothing at the shore,
  // with a thin band of wet stone beyond it and foam only where it pours in.
  const across = zone.maxZ - zone.minZ
  const shoreline = Array.from({ length: 97 }, (_, i) => {
    const a = i / 96 * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a)
    const gate = Math.exp(-(Math.atan2(sn, c) ** 2) * 9) * .065
    const reach = Math.min(1 / Math.abs(c), 1 / Math.abs(sn), 1.2) *
      (.43 + gate - .022 * Math.sin(a * 5 + 1) - .016 * Math.sin(a * 11) - .014 * hash(i % 96))
    return [(.5 + c * reach) * wide, (.5 + sn * reach) * across]
  })
  const pool = canvasTexture(320, 192, (g, w, h) => {
    const image = g.createImageData(w, h)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const px = (x + .5) / w * wide, pz = (y + .5) / h * across
      let near = 1e9, inside = false
      for (let i = 0; i < 96; i++) {
        const [ax, az] = shoreline[i], [bx, bz] = shoreline[i + 1]
        const dx = bx - ax, dz = bz - az
        const u = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)))
        near = Math.min(near, (px - ax - dx * u) ** 2 + (pz - az - dz * u) ** 2)
        if ((az > pz) !== (bz > pz) && px < ax + (pz - az) / dz * dx) inside = !inside
      }
      const depth = inside ? Math.sqrt(near) : -Math.sqrt(near)
      const fill = smooth(0, 1.7, depth)
      const wet = depth > 0 ? .34 * (1 - smooth(0, .3, depth)) : .34 * (1 - smooth(.08, .42, -depth))
      const cover = .76 * fill ** .75
      const alpha = wet + cover * (1 - wet)
      const mix = alpha ? cover * (1 - wet) / alpha : 0
      const red = 24 + ((112 - 86 * fill) - 24) * mix, green = 18 + ((138 - 66 * fill) - 18) * mix, blue = 12 + ((134 - 48 * fill) - 12) * mix
      image.data.set([red, green, blue, alpha * 255], (y * w + x) * 4)
    }
    g.putImageData(image, 0, 0)
    // Foam at the sluice mouth, thinning downstream.
    for (let i = 0; i < 240; i++) {
      const out = hash(i + 5) ** 1.7 * 2.3, a = (hash(i + 6) - .5) * 2.4
      const x = (wide - .9 - Math.cos(a) * out) / wide * w, y = (4 + Math.sin(a) * out * .75) / across * h
      const r = (.6 + hash(i + 7) * 2.2) * (1 - out / 3)
      const fleck = g.createRadialGradient(x, y, 0, x, y, r)
      fleck.addColorStop(0, 'rgba(232,240,234,' + (.85 - out * .28) + ')'); fleck.addColorStop(1, 'rgba(232,240,234,0)')
      g.fillStyle = fleck; g.fillRect(x - r, y - r, r * 2, r * 2)
    }
  })
  const water = groundSheet(geo, { color: 0xffffff, map: pool, opacity: 1, rough: .05, metal: .1, bump: .16 })
  water.mesh.material.alphaMap = null
  water.mesh.material.envMapIntensity = 2.4
  water.mesh.position.set(16.6, .035, (zone.minZ + zone.maxZ) / 2)
  water.mesh.name = 'Change / sluice flood'
  // Leaves carried off from the gate show which way it runs.
  const leaf = new THREE.CircleGeometry(.075, 6)
  leaf.scale(1.5, .7, 1)
  leaf.rotateX(-Math.PI / 2)
  const leaves = new THREE.InstancedMesh(leaf, new THREE.MeshStandardMaterial({ roughness: .55, side: THREE.DoubleSide }), 120)
  const tint = new THREE.Color(), float = new THREE.Object3D()
  for (let i = 0; i < leaves.count; i++) leaves.setColorAt(i, tint.set([0x9a7a22, 0x6e7a2c, 0x8a4a1c, 0xb09a3a][i % 4]))
  leaves.frustumCulled = false
  leaves.visible = false
  const timber = paint('timber', 0x8d6c48, 2.2)
  const afloat = kit()
  for (const [i, [x, z]] of [[13.2, 12.4], [11.6, 14.2], [10.4, 11.9], [8.2, 13.6], [13.6, 14.4], [11.3, 10.3], [6.4, 11]].entries()) {
    afloat.box(timber, .9 + hash(i) * .7, .09, .17 + hash(i + 2) * .08, x, .02, z, 0, hash(i + 4) * 6, (hash(i + 6) - .5) * .06)
    if (i % 3 === 0) afloat.box(timber, .62, .14, .46, x + .5, .03, z + .35, 0, hash(i + 8) * 6, .05)
  }
  const flotsam = afloat.group('flotsam')
  // Walls that stand in the flood are dark to a hand above it, with a ragged tide line.
  const tide = canvasTexture(512, 64, (g, w, h) => {
    g.fillStyle = 'rgba(10,8,6,.72)'
    g.beginPath(); g.moveTo(0, h)
    for (let x = 0; x <= w; x += 8) g.lineTo(x, 8 + hash(x) * 16)
    g.lineTo(w, h); g.fill()
  })
  const damp = new THREE.MeshStandardMaterial({ map: tide, transparent: true, depthWrite: false, roughness: .12, polygonOffset: true, polygonOffsetFactor: -4 })
  const tides = new THREE.Group()
  tides.name = 'Change / tide line'
  // South house face, then the planter's three wet sides.
  for (const [x, z, yaw, width] of [[9, 14.88, Math.PI, 10], [11.55, 10.42, 0, 3.6], [9.73, 9.7, -Math.PI / 2, 1.4], [13.37, 9.7, Math.PI / 2, 1.4]]) {
    const band = new THREE.Mesh(new THREE.PlaneGeometry(width, .26), damp)
    band.position.set(x, .13, z)
    band.rotation.y = yaw
    tides.add(band)
  }
  // Rings spread from whatever stands in the water: legs, the drifting timber, the sluice itself.
  const ringShape = new THREE.RingGeometry(.88, 1, 40)
  ringShape.rotateX(-Math.PI / 2)
  const rings = Array.from({ length: 36 }, () => {
    const ring = new THREE.Mesh(ringShape, new THREE.MeshStandardMaterial({ color: 0xc5ddd4, roughness: .1, transparent: true, depthWrite: false }))
    ring.visible = false
    scene.add(ring)
    return ring
  })
  scene.add(tides)
  scene.add(water.mesh, flotsam, leaves)
  const sprays = [spray(scene, 2200, [16.2, .2, 13], [-3.4, 2.5, 0], [.5, .5, .8], .72, 61),
    spray(scene, 600, [15.4, .1, 13], [-1.2, 1.5, 0], [1.2, .9, 1.6], .4, 1999)]
  return function update(age, t, dt, pending, game) {
    const open = age > 0
    const turned = open ? smooth(0, 1.4, age) : 0
    wheel.rotation.z = turned * 9
    gate.position.set(17.02, .46 + turned * .72, 13)
    water.mesh.visible = open
    water.mesh.scale.set(smooth(0, 3.5, age) * .97 + .03, 1, .25 + .75 * smooth(0, 2.5, age))
    const level = .014 + .022 * smooth(0, 3.5, age)
    water.mesh.position.y = level
    flotsam.visible = leaves.visible = age > 2.5
    flotsam.position.set(Math.sin(t * .23) * .25, level - .012 + Math.sin(t * 1.4) * .008, 0)
    if (leaves.visible) {
      for (let i = 0; i < leaves.count; i++) {
        const run = (hash(i + 1) * 11 + t * (.2 + hash(i + 2) * .22)) % 11
        float.position.set(15.7 - run, level + .007, zone.minZ + .9 + hash(i + 3) * (across - 1.8) + Math.sin(t * .7 + i) * .1)
        float.rotation.set(0, t * .25 + i * 2.3, 0)
        float.scale.setScalar(.6 + hash(i + 4) * .8)
        float.updateMatrix()
        leaves.setMatrixAt(i, float.matrix)
      }
      leaves.instanceMatrix.needsUpdate = true
    }
    tides.visible = age > 2
    const wading = (game?.players || []).filter(p => p.alive && p.y < .5 && inZone(zone, p))
    const stirred = age > 2.5 ? [...wading.map(p => [p.x, p.z]), [15.9, 13], [13.2, 12.4], [11.6, 14.2], [10.4, 11.9]] : []
    rings.forEach((ring, i) => {
      const spot = stirred[i >> 1]
      ring.visible = !!spot
      if (!spot) return
      const phase = (t * .7 + (i & 1) * .5 + (i >> 1) * .37) % 1
      ring.position.set(spot[0], level + .006, spot[1])
      ring.scale.setScalar(.24 + phase * .8)
      ring.material.opacity = .75 * (1 - phase)
    })
    water.ripple.offset.set(t * .06 % 1, t * .025 % 1)
    for (const s of sprays) {
      s.lines.visible = open
      s.uniforms.time.value = t
      s.uniforms.amount.value = open ? smooth(.2, .9, age) * (1 - .75 * smooth(5, 9, age)) : 0
    }
    if (open && age < 3 && dt && Math.random() < dt * 5) puffs.puff(15.6, .1, 13, 1, 0xc4d4d8, .9, 1, 1.4, .3)
  }
}

function rumCask(scene, iron) {
  const oak = paint('timber', 0x9a6a40, 2)
  const charred = paint('timber', 0x2a1d14, 1.3)
  const stamp = canvasTexture(256, 96, (g, w, h) => {
    g.fillStyle = 'rgba(30,14,6,.9)'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 62px Georgia, serif'
    g.fillText('R U M', w / 2, h / 2)
  })
  function cask(mat, broken) {
    const k = kit()
    const profile = (broken ? [[.25, 0], [.31, .22], [.33, .42], [.32, .5]] : [[0, 0], [.25, 0], [.31, .22], [.33, .46], [.31, .7], [.25, .92], [0, .92]])
      .map(([r, y]) => new THREE.Vector2(r, y))
    const staves = new THREE.LatheGeometry(profile, 20)
    k.add(staves, mat)
    for (const [r, y] of broken ? [[.27, .07], [.325, .34]] : [[.27, .07], [.325, .28], [.325, .66], [.27, .86]]) {
      k.add(new THREE.TorusGeometry(r, .014, 6, 28), iron, 0, y, 0, Math.PI / 2)
    }
    if (broken) for (let i = 0; i < 9; i++) k.box(mat, .09, .12 + hash(i) * .22, .02, Math.cos(i * .7) * .31, .55, Math.sin(i * .7) * .31, 0, -i * .7 + Math.PI / 2, (hash(i + 2) - .5) * .5)
    const g = k.group('rum cask')
    scene.add(g)
    return g
  }
  const whole = cask(oak, false), husk = cask(charred, true)
  husk.traverse(o => { if (o instanceof THREE.Mesh) o.material.side = THREE.DoubleSide })
  const label = new THREE.Mesh(new THREE.CylinderGeometry(.335, .335, .16, 24, 1, true, -.8, 1.6),
    new THREE.MeshStandardMaterial({ map: stamp, transparent: true, roughness: .7 }))
  label.position.y = .47
  whole.add(label)
  return [whole, husk]
}

// Painted iron that has stood outdoors: grime runs, and rust weeping from the chips.
function enamel(colour, roughness = .55) {
  const map = canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = colour; g.fillRect(0, 0, w, h)
    for (let i = 0; i < 260; i++) {
      g.fillStyle = 'rgba(28,22,18,' + (.04 + hash(i) * .09) + ')'
      g.fillRect(hash(i + 1) * w, hash(i + 2) * h, 2 + hash(i + 3) * 9, 20 + hash(i + 4) * 130)
    }
    for (let i = 0; i < 70; i++) {
      const x = hash(i + 11) * w, y = hash(i + 12) * h, r = 2 + hash(i + 13) ** 3 * 14
      g.fillStyle = 'rgba(112,62,30,.3)'; g.fillRect(x, y, r * .5, r * 4)
      g.fillStyle = '#5a3420'; g.beginPath(); g.arc(x, y, r * .6, 0, 7); g.fill()
    }
  })
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  return new THREE.MeshStandardMaterial({ map, roughness, metalness: .15, normalMap: scanMaps('rust').normalMap })
}

// Frostline's lamps: warm, well short of orange.
function lantern(into, x, y, z, intensity, reach) {
  const iron = new THREE.MeshBasicMaterial({ color: 0x0c0e0f, side: THREE.DoubleSide })
  // An open shade and a cap: nothing flat for the bulb to whiten.
  into.add(new THREE.CylinderGeometry(.05, .13, .08, 16, 1, true), iron, x, y + .07, z)
  into.add(new THREE.SphereGeometry(.052, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), iron, x, y + .11, z)
  for (let i = 0; i < 4; i++) into.cyl(iron, .006, .006, .13, x + Math.cos(i * 1.571 + .7) * .07, y - .03, z + Math.sin(i * 1.571 + .7) * .07)
  into.add(new THREE.TorusGeometry(.07, .007, 6, 16), iron, x, y - .095, z, Math.PI / 2)
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(.04, 12, 8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.2, .82) }))
  bulb.position.set(x, y - .02, z)
  const light = new THREE.PointLight(0xffc084, intensity, reach, 2)
  // The light stands a little clear of the lamp, or the wall behind burns flat white.
  light.position.set(x + .08, y - .42, z + .24)
  return [bulb, light]
}

const snowPaint = () => new THREE.MeshStandardMaterial({ color: 0xcdd8e8, roughness: .92,
  normalMap: scanMaps('plaster').normalMap, normalScale: new THREE.Vector2(.7, .7) })

// The winch drops a steel curtain across the Gallery's south door.
function buildShutter(scene, puffs) {
  const steel = enamel('#8e9c96')
  const patch = enamel('#6f7f86', .7)
  const iron = enamel('#4c5254')
  const red = enamel('#9c3a28')
  const stripes = canvasTexture(512, 32, (g, w, h) => {
    g.fillStyle = '#d8a62a'; g.fillRect(0, 0, w, h)
    g.fillStyle = '#1b1712'
    for (let x = -h; x < w; x += 40) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h, 0); g.lineTo(x + h + 20, 0); g.lineTo(x + 20, h); g.fill() }
  })
  const hazard = new THREE.MeshStandardMaterial({ map: stripes, roughness: .55 })
  const plate = canvasTexture(512, 256, (g, w, h) => {
    g.fillStyle = '#10261f'; g.fillRect(0, 0, w, h)
    g.strokeStyle = '#efe6c8'; g.lineWidth = 10; g.strokeRect(12, 12, w - 24, h - 24)
    g.fillStyle = '#efe6c8'; g.textAlign = 'center'; g.textBaseline = 'middle'
    g.font = '800 82px Georgia, serif'; g.fillText('SHUTTER', w / 2, 78)
    g.font = '800 118px Georgia, serif'; g.fillText('HOLD E', w / 2, 180)
  })
  const fixed = kit()
  fixed.cyl(iron, .26, .26, 4.5, 20.7, 4.56, -.1, 0, 0, Math.PI / 2)
  for (const x of [18.55, 22.85]) {
    fixed.box(iron, .1, 4.85, .08, x, 2.42, .3)
    fixed.box(iron, .1, 4.85, .08, x, 2.42, -.5)
  }
  fixed.box(iron, .42, .5, .18, 17.6, 1.15, .39)
  // A caged lamp over the winch: you can see what it does, and what is under it.
  fixed.box(iron, .1, .1, .34, 18.15, 2.66, .46)
  const lit = lantern(fixed, 18.15, 2.56, .66, 5, 8)
  cord(fixed, iron, [17.6, 1.4, .36], [18.45, 4.6, .34], .016)
  cord(fixed, iron, [17.75, 1.4, .36], [18.6, 4.55, .34], .016)
  scene.add(fixed.group('shutter gear'))
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.08, .54), new THREE.MeshStandardMaterial({ map: plate, roughness: .75 }))
  sign.position.set(16.98, 1.86, .44)
  const spokes = kit()
  spokes.add(new THREE.TorusGeometry(.24, .028, 8, 24), red, 0, 0, 0)
  for (let i = 0; i < 3; i++) spokes.box(red, .46, .03, .03, 0, 0, 0, 0, 0, i * Math.PI / 3)
  spokes.cyl(iron, .05, .05, .16, 0, 0, -.06, Math.PI / 2)
  spokes.cyl(iron, .02, .02, .14, .22, 0, .06, Math.PI / 2)
  const wheel = spokes.group('shutter wheel')
  wheel.position.set(17.6, 1.15, .56)
  // Slats hang from the top, so the group stretches downward as it unrolls.
  const slats = kit()
  slats.box(iron, 4.3, 4.85, .56, 0, -2.425, 0)
  for (let i = 0; i < 27; i++) for (const z of [-.3, .3]) slats.box(steel, 4.3, .15, .05, 0, -.09 - i * .18, z)
  // A riveted patch, put on in a hurry and not quite level.
  slats.box(patch, 1.15, .62, .03, .85, -3.62, .34, 0, 0, .035)
  for (const x of [.34, .6, .86, 1.12, 1.36]) for (const y of [-3.38, -3.87]) slats.box(iron, .035, .035, .025, x, y + (x - .85) * .035, .365)
  const curtain = slats.group('gallery shutter')
  curtain.position.set(20.7, 4.85, -.1)
  const foot = kit()
  foot.box(hazard, 4.34, .18, .74, 0, 0, 0)
  for (const x of [-1.2, 1.2]) foot.box(iron, .3, .05, .09, x, .02, .4)
  const bar = foot.group('shutter foot')
  scene.add(sign, wheel, curtain, bar, ...lit)
  let landed = null
  return function update(age, t, dt, pending) {
    let bottom = 4.2
    if (age < 0) landed = null
    // It hangs at head height for as long as somebody stands beneath.
    else if (pending && landed === null) bottom = 4.2 - 2.1 * smooth(0, 1.2, age)
    else {
      if (landed === null) {
        landed = age > 30 ? age - 1 : age
        if (age < 30) for (const x of [19.2, 20.7, 22.2]) puffs.puff(x, .1, .55, 3, 0xd8e2ee, 1.1, 1.6, 1.8, .5)
      }
      const f = Math.min(1, (age - landed) / .14)
      bottom = 2.1 * (1 - f * f)
    }
    wheel.rotation.z = age > 0 && pending ? -age * 9 : 0
    curtain.scale.y = (4.85 - bottom) / 4.85
    bar.position.set(20.7, bottom + .09, -.1)
  }
}

// An engine's water column. Holed, it throws a fountain that freezes where it lands.
function buildColumn(scene, puffs) {
  const iron = enamel('#6d8a7c', .45)
  const red = enamel('#a83e2a')
  const canvas = paint('hessian_230', 0x6f6b5c, 1, { roughness: .72 })
  const brass = enamel('#8a6b32')
  const glass = new THREE.MeshStandardMaterial({ color: 0xcfe8fb, roughness: .08, metalness: .15, transparent: true, opacity: .82 })
  const body = kit()
  body.cyl(iron, .3, .34, .14, -4, .07, -8)
  body.cyl(iron, .2, .23, .5, -4, .39, -8)
  body.cyl(iron, .13, .15, 2.55, -4, 1.9, -8)
  for (const y of [.66, 2.15, 3.1]) body.cyl(iron, .19, .19, .09, -4, y, -8)
  body.add(new THREE.SphereGeometry(.17, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), iron, -4, 3.17, -8)
  body.cyl(iron, .1, .1, 1.15, -3.45, 2.96, -8, 0, 0, Math.PI / 2)
  body.cyl(iron, .13, .13, .12, -2.9, 2.93, -8)
  cord(body, iron, [-3.9, 2.45, -8], [-3.25, 2.92, -8], .035)
  const run = new THREE.CatmullRomCurve3([[-2.9, 2.88, -8], [-2.84, 2.5, -8], [-2.9, 2.08, -8.02], [-3.04, 1.86, -8.03], [-3.14, 1.8, -8]].map(p => new THREE.Vector3(...p)))
  const hose = new THREE.TubeGeometry(run, 24, .055, 9)
  const weave = hose.getAttribute('uv')
  for (let i = 0; i < weave.count; i++) weave.setXY(i, weave.getX(i) * run.getLength() / .27, weave.getY(i) * .35 / .27)
  body.add(hose, canvas)
  body.cyl(brass, .085, .085, .14, -2.9, 2.83, -8)
  body.cyl(brass, .045, .068, .16, -3.17, 1.8, -8, 0, 0, Math.PI / 2 - .12)
  body.add(new THREE.TorusGeometry(.2, .028, 8, 22), red, -3.72, 1.15, -8, 0, Math.PI / 2, 0)
  for (let i = 0; i < 3; i++) body.box(red, .03, .39, .03, -3.72, 1.15, -8, i * Math.PI / 3, 0, 0)
  body.cyl(iron, .04, .04, .24, -3.83, 1.15, -8, 0, 0, Math.PI / 2)
  // The lamp the drivers took water by. It lights the ice once there is ice.
  cord(body, iron, [-4, 3.16, -8], [-3.55, 3.42, -7.55], .03)
  scene.add(...lantern(body, -3.55, 3.3, -7.55, 10, 10))
  scene.add(body.group('water column'))
  const drip = kit()
  for (let i = 0; i < 16; i++) {
    const len = .16 + hash(i) * .5
    drip.add(new THREE.ConeGeometry(.025 + hash(i + 1) * .025, len, 7), glass, -3.9 + i * .066, 2.87 - len / 2, -8 + (hash(i + 2) - .5) * .12, Math.PI, 0, 0)
  }
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * Math.PI * 2, r = .26 + hash(i + 5) * .25
    drip.add(new THREE.IcosahedronGeometry(.09 + hash(i + 9) * .13, 0), glass, -4 + Math.cos(a) * r, .08, -8 + Math.sin(a) * r, hash(i) * 3, hash(i + 3) * 3, 0)
  }
  const icicles = drip.group('icicles')
  scene.add(icicles)
  const cracks = canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#c9dded'; g.fillRect(0, 0, w, h)
    for (let i = 0; i < 260; i++) {
      const blob = g.createRadialGradient(hash(i) * w, hash(i + 1) * h, 0, hash(i) * w, hash(i + 1) * h, 14 + hash(i + 2) * 44)
      blob.addColorStop(0, i % 3 ? 'rgba(90,135,170,.22)' : 'rgba(255,255,255,.4)'); blob.addColorStop(1, 'rgba(200,220,235,0)')
      g.fillStyle = blob; g.fillRect(0, 0, w, h)
    }
    // Rime where the spill froze first and thinnest.
    g.strokeStyle = 'rgba(250,253,255,.6)'
    g.lineWidth = 18
    g.beginPath()
    for (let i = 0; i <= 80; i++) {
      const a = i / 80 * Math.PI * 2, r = w * (.42 - hash(i % 80 + 5) * .045)
      g[i ? 'lineTo' : 'moveTo'](w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r)
    }
    g.stroke()
    g.strokeStyle = 'rgba(248,253,255,.75)'
    for (let i = 0; i < 34; i++) {
      let x = w / 2, y = h / 2, a = hash(i + 4) * Math.PI * 2
      g.lineWidth = .6 + hash(i + 8) * 1.4
      g.beginPath(); g.moveTo(x, y)
      for (let k = 0; k < 8; k++) {
        a += (hash(i * 9 + k) - .5) * 1.1
        x += Math.cos(a) * 30; y += Math.sin(a) * 30
        g.lineTo(x, y)
      }
      g.stroke()
    }
  })
  const zone = CHANGES.ridge.find(c => c.id === 'column').zone
  const geo = new THREE.CircleGeometry(zone.r / .9, 72)
  geo.rotateX(-Math.PI / 2)
  const ice = groundSheet(geo, { round: true, color: 0x6f94b4, map: cracks, opacity: .95, rough: .045, metal: .3, bump: .07 })
  ice.mesh.material.envMapIntensity = 2.2
  // A ridge of frozen spray marks where the sliding starts.
  const ridge = kit()
  const rime = snowPaint()
  for (let i = 0; i < 170; i++) {
    const a = i / 170 * Math.PI * 2 + hash(i) * .03, r = zone.r * (.985 + (hash(i + 1) - .5) * .045)
    ridge.add(lump(.06 + hash(i + 2) * .09).scale(1.2, .5, 1.2), rime, Math.cos(a) * r, .01, Math.sin(a) * r, 0, hash(i + 3) * 6, 0)
  }
  ice.mesh.add(ridge.group('ice ridge'))
  // It reflects the valley picture the whole map is lit by. A picture of its own, of the lit windows round
  // the yard, made every material compile a second time at load.
  if (scene.environment) ice.mesh.material.envMap = scene.environment
  ice.mesh.position.set(zone.x, .055, zone.z)
  ice.mesh.name = 'Change / ice'
  scene.add(ice.mesh)
  const sprays = [spray(scene, 2600, [-4, 2.3, -8], [0, 4.4, 0], [1.6, .9, 1.6], 1.05, 733),
    spray(scene, 500, [-3.12, 1.8, -8], [1.5, -.3, 0], [.4, .5, .5], .6, 2741)]
  function update(age, t, dt) {
    const open = age > 0
    icicles.visible = open && age > 1.5
    ice.mesh.visible = open
    ice.mesh.scale.setScalar(.12 + .88 * smooth(0, 3, age))
    for (const s of sprays) {
      s.lines.visible = open
      s.uniforms.time.value = t
      // The main rush gives way to a steady frozen dribble.
      s.uniforms.amount.value = open ? smooth(0, .4, age) * (1 - .8 * smooth(5, 10, age)) : 0
    }
    if (open && age < 4 && dt && Math.random() < dt * 6) puffs.puff(-4, 2.6, -8, 1, 0xdbe8f4, 1.3, 1.4, 2, .35)
  }
  return update
}

// A loaded snow shed over Cliff Walk. Shoot the chain and it all comes down.
// A rounded lump: the normals of a ball, so even twenty faces shade soft.
function lump(radius, detail = 0) {
  const geo = new THREE.IcosahedronGeometry(radius, detail)
  geo.setAttribute('normal', geo.getAttribute('position').clone())
  geo.normalizeNormals()
  return geo
}

function buildDrift(scene, puffs) {
  const timber = paint('timber', 0x8a6a4c, 2.2)
  const iron = paint('rust', 0x33383b, 1.4, { metalness: .65 })
  const snow = snowPaint()
  // A heap: a subdivided box, rounded toward its edges and lumpy on top.
  const heap = (into, w, h, d, x, y, z, seed) => {
    let geo = new THREE.BoxGeometry(w, h, d, 22, 5, 10)
    const at = geo.getAttribute('position')
    for (let i = 0; i < at.count; i++) {
      const px = at.getX(i), py = at.getY(i), pz = at.getZ(i)
      const up = py / h + .5
      const edge = (1 - .5 * Math.abs(2 * px / w) ** 6) * (1 - .55 * Math.abs(2 * pz / d) ** 3)
      const lump = 1 + .16 * Math.sin(px * 4.1 + seed) * Math.sin(pz * 5.3 + seed * 2) + .09 * Math.sin(px * 11.3 + pz * 7.1)
      at.setXYZ(i, px, -h / 2 + up * h * edge * lump, pz * (1 + .12 * (1 - up) * Math.sin(px * 6 + seed)))
    }
    // Joined up, so the box's six faces shade as one mound.
    geo.deleteAttribute('normal')
    geo.deleteAttribute('uv')
    geo = /** @type {THREE.BoxGeometry} */ (mergeVertices(geo, 1e-3))
    geo.computeVertexNormals()
    const joined = geo.getAttribute('position')
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: joined.count }, (_, i) => [joined.getX(i) / 1.7, joined.getZ(i) / 1.7]).flat(), 2))
    into.add(geo, snow, x, y, z)
  }
  const fixed = kit()
  for (const x of [-33.7, -31.8]) {
    fixed.box(iron, .12, .5, .08, x, 3.45, -9.96)
    cord(fixed, timber, [x, 2.55, -9.98], [x, 3.62, -9.05], .07)
  }
  fixed.box(timber, 4.2, .16, .14, -32, 3.68, -9.93)
  scene.add(fixed.group('snow shed brackets'))
  const box = CHANGES.ridge.find(c => c.id === 'drift').boxes[0]
  const west = box.x - box.w / 2
  const pale = paint('timber', 0xb89a74, 2)
  const roof = kit()
  for (let i = 0; i < 9; i++) roof.box(timber, .43, .08, 2.25, -1.9 + i * .475, 0, 1.12, 0, (hash(i) - .5) * .03, 0)
  roof.box(timber, 4.2, .16, .12, 0, -.06, 2.2)
  for (const x of [-1.6, 0, 1.6]) roof.box(timber, .14, .12, 2.2, x, -.1, 1.1)
  const shed = roof.group('snow shed')
  shed.position.set(-32, 3.75, -10)
  const load = kit()
  heap(load, 4.15, .7, 2.3, 0, .38, 1.14, 1)
  for (let i = 0; i < 22; i++) {
    const len = .1 + hash(i + 3) * .35
    load.add(new THREE.ConeGeometry(.025, len, 6), snow, -1.95 + i * .186, -.12 - len / 2, 2.22, Math.PI, 0, 0)
  }
  const burden = load.group('snow load')
  shed.add(burden)
  // Splinters: pale new wood where a board has parted.
  const splinter = (k, x, y, z, way, seed) => {
    for (let n = 0; n < 5; n++) {
      const len = .05 + hash(seed + n) ** 2 * .17
      k.add(new THREE.ConeGeometry(.026, len, 4).scale(1.7, 1, .7), pale, x - .15 + n * .075, y, z + way * len / 2, way * Math.PI / 2, 0, 0)
    }
  }
  // What stays on the wall: the stubs of the boards.
  const torn = kit()
  for (let i = 0; i < 9; i++) {
    const len = .14 + hash(i + 40) * .32, x = -33.9 + i * .475
    torn.box(timber, .4, .08, len, x, 3.72, -9.98 + len / 2, .12 + hash(i + 41) * .3, 0, 0)
    splinter(torn, x, 3.68, -9.98 + len, 1, i + 50)
  }
  const stubs = torn.group('snapped stubs')
  // Every board snaps in two and comes down on its own, to lie tilted in the snow.
  const boards = []
  for (let i = 0; i < 9; i++) {
    const cut = .85 + hash(i + 30) * .7
    for (const [from, to] of [[.25, cut], [cut, 2.25]]) {
      const n = boards.length, len = to - from, k = kit()
      k.box(timber, .4, .09, len, 0, 0, 0)
      splinter(k, 0, 0, -len / 2, -1, n + 3)
      splinter(k, 0, 0, len / 2, 1, n + 9)
      const mesh = k.group('broken board')
      const rest = new THREE.Quaternion().setFromEuler(new THREE.Euler((hash(n + 9) - .5) * 1.1, hash(n + 11) * Math.PI, (hash(n + 13) - .5) * 1.2, 'YXZ'))
      boards.push({ mesh, rest, late: hash(n + 15) * .14,
        from: new THREE.Vector3(-33.9 + i * .475, 3.75, -10 + (from + to) / 2),
        to: new THREE.Vector3(-32 + ((n * .618) % 1 - .5) * 6.4, .62 + hash(n + 5) * .55, box.z + (hash(n + 7) - .5) * 1.5) })
      scene.add(mesh)
    }
  }
  const chain = kit()
  cord(chain, iron, [-32, 3.72, -7.78], [-32, 4.62, -9.98], .026)
  const stay = chain.group('snow shed chain')
  // The slide: a heap from the cliff wall to the bins, lumps over it, and thin powder round its foot.
  const down = kit()
  heap(down, box.w, .92, 1.5, box.x, .46, box.z, 4)
  for (let i = 0; i < 110; i++) {
    const size = .09 + hash(i + 2) ** 2 * .24, x = west + .2 + hash(i) * (box.w - .4), z = box.z + (hash(i + 1) - .5) * 1.7
    const crown = Math.max(0, 1 - ((z - box.z) / .85) ** 2)
    down.add(lump(size, 1).scale(1.3, .62, 1.15), snow, x, .08 + crown * (.52 + hash(i + 3) * .26), z, 0, hash(i + 4) * 3, 0)
  }
  // The shed's posts, snapped, standing out of the slide, and snow lying over the ends of its boards.
  for (const [x, lean, turn] of [[-33.4, .5, .2], [-31.1, -.34, -.3]]) {
    down.box(timber, .14, 1.05, .14, x, .62, box.z + .35, turn, 0, lean)
    splinter(down, x - Math.sin(lean) * .52, .62 + Math.cos(lean) * .52, box.z + .35 + Math.sin(turn) * .52, 1, 70)
  }
  for (const [i, b] of boards.entries()) if (i % 2) down.add(lump(.2 + hash(i) * .1, 1).scale(1.5, .42, 1.2), snow, b.to.x + (hash(i + 8) - .5) * .5, b.to.y - .02, b.to.z + (hash(i + 9) - .5) * .5, 0, hash(i) * 6, 0)
  for (let i = 0; i < 260; i++) {
    const side = i % 2 ? 1 : -1, far = hash(i + 62) * hash(i + 63)
    down.add(lump(.02 + hash(i + 60) * .06).scale(1.2, .5, 1), snow,
      west + hash(i + 61) * (box.w + .6), .03, box.z + side * (.75 + far * 2.1), 0, hash(i) * 6, 0)
  }
  const pile = down.group('snow drift')
  const sheet = new THREE.PlaneGeometry(box.w + 1.4, 4)
  sheet.rotateX(-Math.PI / 2)
  const powder = groundSheet(sheet, { color: 0xeef4ff, opacity: .88, rough: .95, metal: 0, bump: .5 })
  powder.mesh.position.set(box.x, .035, box.z)
  const clumps = new THREE.InstancedMesh(lump(.19, 1), snow, 160)
  clumps.frustumCulled = false
  scene.add(shed, stubs, stay, pile, powder.mesh, clumps)
  const dummy = new THREE.Object3D(), level = new THREE.Quaternion()
  let landed = true, settled = false, cloud = 0
  return function update(age, t, dt) {
    const falling = age > .5, hit = age > .95
    const creak = age > 0 && !falling ? Math.sin(age * 55) * .02 * age : 0
    shed.rotation.x = creak
    shed.visible = !falling
    stubs.visible = falling
    const still = age > 1.4
    if (!still || !settled) {
      settled = still
      for (const b of boards) {
        const k = Math.max(0, Math.min(1, (age - .5 - b.late) / .42))
        b.mesh.visible = falling
        b.mesh.position.lerpVectors(b.from, b.to, k)
        b.mesh.position.y = b.from.y + (b.to.y - b.from.y) * k * k
        b.mesh.quaternion.slerpQuaternions(level, b.rest, k)
      }
    }
    stay.visible = !(age > 0)
    pile.visible = powder.mesh.visible = hit
    clumps.visible = falling && !hit
    if (clumps.visible) {
      for (let i = 0; i < clumps.count; i++) {
        const time = age - .5 - hash(i + 7) * .1, spread = .55 + 1.1 * smooth(0, .45, time)
        dummy.position.set(-32 + (hash(i) - .5) * 4 * spread, Math.max(.2, 3.9 - 16 * Math.max(0, time) ** 2), -9.6 + hash(i + 1) * 1.8)
        dummy.rotation.set(time * 5 + i, time * 3, 0)
        dummy.scale.set(.5 + hash(i + 2), .35 + hash(i + 8) * .7, .5 + hash(i + 9))
        dummy.updateMatrix()
        clumps.setMatrixAt(i, dummy.matrix)
      }
      clumps.instanceMatrix.needsUpdate = true
    }
    // A rolling cloud of snow for as long as it is coming down, then a burst as it lands.
    cloud -= dt
    if (falling && age < 1.6 && cloud <= 0) {
      cloud = .06
      for (let n = 0; n < 4; n++) puffs.puff(-32 + (Math.random() - .5) * 7, hit ? .4 + Math.random() : 2.8 - (age - .5) * 3, -8.5, 1, 0xeef3fc, 2.3, 1.4, 1.8, .7)
    }
    if (hit && !landed && age < 2.3) {
      for (let x = west + .8; x < west + box.w; x += 1.7) puffs.puff(x, .3, -7.9, 4, 0xf2f6fc, 2.2, 2.4, 2.6, .65)
    }
    landed = hit
  }
}

// Each map: where its brass tags hang, and one update(age, t, dt, pending) per change.
const MAPS = {
  storm: (scene, sparks, puffs) => ({
    tags: [['hydrant', -6.36, .95, 13.2], ['chandlery', -13.9, 1.0, 8.95], ['crane', 23.2, 4.78, 18.12], ['fusebox', -6.62, 1.42, 5.6]],
    parts: {
      hydrant: buildHydrant(scene),
      chandlery: buildShop(scene, sparks, puffs, { name: 'chandlery', cx: -13.9, z0: 4.5, z1: 8.1, w: 2.6, high: 4.15, ceiling: 3.4,
        wall: ['brick', 0xb88a76, 1.3], sign: 'SHIP CHANDLER', vessel: paraffinDrum }),
      crane: buildCrane(scene, sparks, puffs),
      fusebox: buildFusebox(scene, sparks, puffs)
    }
  }),
  cape: (scene, sparks, puffs) => ({
    tags: [['bond', -22.2, 1, 5.62]],
    parts: {
      net: buildNet(scene, sparks, puffs),
      sluice: buildSluice(scene, puffs),
      bond: buildShop(scene, sparks, puffs, { name: 'bonded store', cx: -22.2, z0: -2, z1: 4.75, w: 2.4, high: 3.2, ceiling: 3.15,
        wall: ['plaster', 0xd8d2c2, 1.15], sign: 'BONDED STORE No.2', plank: 0x52685c, vessel: rumCask, daylight: true })
    }
  }),
  ridge: (scene, sparks, puffs) => ({
    tags: [['column', -3.74, 1.72, -7.72, 1.3], ['drift', -32, 3.45, -7.66, 1.6]],
    parts: { shutter: buildShutter(scene, puffs), column: buildColumn(scene, puffs), drift: buildDrift(scene, puffs) }
  })
}

export function buildCityChanges(scene, map = 'storm') {
  const list = CHANGES[map]
  const sparks = makeSparks(scene), puffs = makePuffs(scene, 120)
  const { tags: spots, parts } = MAPS[map](scene, sparks, puffs)
  const tags = makeTags(scene, spots)
  const since = list.map(() => Infinity)
  const shower = list.map(() => 0)
  let seen = null, hp = [], last = 0

  // Returns true once the avenue is dark, for the lamps.
  function update(game, t, camera) {
    const dt = Math.min(.1, Math.max(0, t - last))
    last = t
    const mask = game?.city?.mask ?? 0
    const fuse = list.findIndex(c => c.kind === 'dark')
    // A campaign night of rationed current works the fuse bit as the lamps' own switch, on and off all
    // round. The box was broken before anybody arrived and stays that way: no second spark show.
    const night = game?.city?.lamps && fuse >= 0 ? 1 << fuse : 0
    // Otherwise bits only ever clear when a new match begins.
    if (!game || (seen !== null && seen & ~mask & ~night)) {
      seen = null
      hp = []
      since.fill(Infinity)
      sparks.clear()
      puffs.clear()
    }
    list.forEach((c, i) => {
      if (night & 1 << i) since[i] = LONG_AGO
      else if (!(mask & 1 << i)) since[i] = Infinity
      // Already true when we first looked: show the aftermath, not the event.
      else if (since[i] === Infinity) since[i] = seen === null ? LONG_AGO : t
    })
    if (game) seen = mask
    const age = i => since[i] === Infinity ? -10 : Math.max(.001, t - since[i])

    list.forEach((c, i) => {
      const item = tags[c.id], target = c.trigger.shoot
      if (item) {
        const left = game?.city?.hp?.[i] ?? target.hp
        if (hp[i] !== undefined && left < hp[i]) {
          item.hurt = t
          sparks.burst(target.x, target.y, target.z, 18, 2.6)
        }
        hp[i] = left
        const { tag, holes } = item
        tag.visible = !((mask | night) & 1 << i)
        const damage = 1 - Math.max(0, left) / target.hp
        holes.forEach((h, n) => { h.visible = n < Math.ceil(damage * holes.length - .01) })
        const ring = Math.max(0, 1 - (t - item.hurt) / 1.2)
        tag.rotation.set(Math.sin((t - item.hurt) * 17) * ring * .5,
          Math.atan2(camera.position.x - tag.position.x, camera.position.z - tag.position.z) + Math.sin(t * 1.3 + i) * .3,
          Math.sin(t * 2.1 + i * 2) * .07 + damage * .42)
      }
      parts[c.id]?.(age(i), t, dt, !!(game?.city?.pending & 1 << i), game)
      // Seen as it happens: what was shot off keeps throwing sparks long enough to turn a head towards it.
      shower[i] = age(i) > 0 && age(i) < 1.6 && target && c.id !== 'drift' ? shower[i] - dt : 0
      if (shower[i] < 0) {
        shower[i] = .16
        sparks.burst(target.x, target.y, target.z, age(i) < .2 ? 70 : 16, age(i) < .2 ? 4.5 : 3)
      }
    })
    sparks.step(dt)
    puffs.step(dt)
    return night ? !!(mask & night) : fuse >= 0 && age(fuse) > .15
  }
  return update
}
