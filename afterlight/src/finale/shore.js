// Outer harbor. Each rescue site uses a tangential local frame. +Z points
// toward the searchlight and (0, 3.9, 0) is the front of its signal fixture.
import * as T from 'three'
import { createStorm } from '../harbor/storm.js'
import { createWater } from '../harbor/water.js'

const rad = Math.PI / 180
const iron = 0x333f40
const tar = 0x1c262a
const rope = 0x665343
const brass = 0xb37a42
const ivory = 0xe1d5b6
const amber = [3.8, 1.53, .39]
const red = [3.8, .073, .021]
const warm = [[1.28, .55, .18], [.87, .39, .12], [1.54, .84, .39], [.73, .84, .72]]
const axis = new T.Vector3(0, 1, 0)
const rotation = (x, y, z) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z))
const cartesian = (a, distance) => [Math.sin(a) * distance, 0, -Math.cos(a) * distance]
const tint = c => Array.isArray(c) ? new T.Color().fromArray(c) : new T.Color(c)
const mix = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f)

function randomStream(seed) {
  return () => {
    seed = Math.imul(seed, 1664525) + 1013904223 | 0
    return (seed >>> 0) / 4294967296
  }
}

// Reuse the channel simulation and mirror with the open-roadstead lights.
// The maritime signal on the bridge belongs only in the earlier passage.
function atmosphere(scene, options) {
  const water = createWater(scene, options)
  const sea = scene.getObjectByName('South channel · water')
  if (!(sea instanceof T.Mesh)) throw Error('Missing harbor water surface')
  const shader = sea.material.fragmentShader
  const begin = shader.indexOf('float lamps(')
  const end = shader.indexOf('void main()', begin)
  if (begin < 0 || end < 0) throw Error('Missing harbor reflection model')
  sea.material.fragmentShader = shader.slice(0, begin) + /* glsl */ `
    float lamps(vec3 V, vec2 slope) {
      vec2 direction = normalize(seaPoint.xz - cameraPosition.xz);
      float bearing = atan(direction.x, -direction.y);
      float station = clamp(floor(bearing / .663225 + .5), -1., 1.) * .663225;
      vec2 shore = vec2(sin(station), -cos(station));
      vec2 side = vec2(-shore.y, shore.x);
      float energy = 0.;
      for(int i = -1; i <= 1; ++i) {
        vec2 p = shore * 65. + side * 12. * float(i);
        energy += 2.45 * glint(vec3(p.x, i == 0 ? 3.9 : 5.4, p.y), V, slope);
      }
      return energy;
    }
  ` + shader.slice(end).replace('smoothstep(17.9, 20.2, abs(uv.x))', 'smoothstep(49., 68., length(uv))')
  const storm = createStorm(scene, options)
  const lamps = []
  const squall = scene.getObjectByName('Bellweather / coastal squall')
  squall.traverse(part => {
    if (part.name.startsWith('Signal ') || part.name === 'Bow spray') {
      part.visible = false
      lamps.push(part)
    }
  })
  return {
    update(t) {
      storm.update(options.motion === false ? 0 : t, 0, 0, 0)
      for (const lamp of lamps) lamp.visible = false
      // Keep a real clock for reprojection when the player pans the lamp.
      water.update(t, 0, 0, 0)
    },
    dispose() {
      storm.dispose()
      water.dispose()
    },
  }
}

function canvasMap(w, h, painter) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  painter(canvas.getContext('2d'))
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function palette(high) {
  const materials = new Map()
  const textures = new Set()
  const loader = new T.TextureLoader()
  for (const [name, file, unit] of [
    ['stone', 'city-stone', 4.15], ['brick', 'city-brick', 5.7],
    ['iron', 'city-steel', 3.69], ['timber', 'boat-deck', 3.18],
    ['enamel', 'boat-enamel', 3.3], ['plaster', 'city-lime', 5.4],
  ]) {
    const map = loader.load(new URL('../../assets/models/' + file + '.jpg', import.meta.url).href)
    map.wrapS = map.wrapT = T.MirroredRepeatWrapping
    map.anisotropy = high ? 6 : 2
    map.colorSpace = T.SRGBColorSpace
    textures.add(map)
    const metal = name === 'iron' || name === 'enamel'
    const mat = new T.MeshStandardMaterial({
      map, bumpMap: high ? map : null, bumpScale: metal ? .029 : .063,
      roughness: metal ? .44 : .76, metalness: metal ? .4 : .04,
    })
    // All cuboids share a unit mesh. Reconstruct metres in each face's UV
    // axes so a thirty-metre wall has the same stone scale as a short pier.
    mat.onBeforeCompile = shader => {
      shader.uniforms.metresPerTile = { value: Number(unit) }
      shader.vertexShader = 'uniform float metresPerTile;\nvarying vec3 quay;\n' + shader.vertexShader.replace('#include <uv_vertex>', `
        #include <uv_vertex>
        quay = position;
        #ifdef USE_INSTANCING
          quay = (instanceMatrix * vec4(position,1.)).xyz;
          vec3 sizeM = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          vec2 span = vec2(mix(sizeM.x, sizeM.z, abs(normal.x)), mix(sizeM.y, sizeM.z, abs(normal.y)));
          vMapUv = vMapUv * max(vec2(.18), span / metresPerTile) + instanceMatrix[3].xy * .072;
          #ifdef USE_BUMPMAP
            vBumpMapUv = vMapUv;
          #endif
        #endif
      `)
      // Local spill on damp masonry around the two practical lamps. Using
      // the site's own frame keeps the lamp pools attached to the geometry.
      shader.fragmentShader = 'varying vec3 quay;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 source = vec3(sign(quay.x)*12.25, 5.45, .42);
        vec3 delta = source - quay;
        float squareRange = dot(delta,delta);
        float spill = (1. - smoothstep(10.,56.,squareRange)) * 13. / (squareRange + 2.);
        outgoingLight += diffuseColor.rgb * vec3(1.,.388,.082) * spill;
        #include <opaque_fragment>
      `)
    }
    mat.customProgramCacheKey = () => 'shore-scale'
    materials.set(name, mat)
  }
  materials.set('paint', new T.MeshStandardMaterial({ roughness: .61, metalness: .25 }))
  materials.set('cloth', new T.MeshLambertMaterial({ side: T.DoubleSide }))
  materials.set('light', new T.MeshBasicMaterial({ side: T.DoubleSide }))
  const window = canvasMap(128, 192, ctx => {
    const grad = ctx.createLinearGradient(0, 0, 46, 192)
    grad.addColorStop(0, '#9f917a')
    grad.addColorStop(.47, '#fff2d6')
    grad.addColorStop(1, '#534c42')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 128, 192)
    ctx.fillStyle = '#0d1418'
    for (const x of [0, 61, 122]) ctx.fillRect(x, 0, 6, 192)
    for (const y of [0, 43, 125, 186]) ctx.fillRect(0, y, 128, 6)
    ctx.fillStyle = '#4b34287a'
    ctx.fillRect(6, 6, 24, 179)
    ctx.fillRect(100, 6, 22, 179)
  })
  materials.set('window', new T.MeshBasicMaterial({ map: window, side: T.DoubleSide }))
  textures.add(window)
  for (const [id, label] of [['baths', 'S A L T   B A T H S'], ['ship', 'M E R C Y'], ['pier', 'D O C K   N I N E']]) {
    const sign = canvasMap(1024, 128, ctx => {
      ctx.fillStyle = '#19272a'
      ctx.fillRect(0, 0, 1024, 128)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = '#ffd298'
      ctx.font = 'bold 94px Georgia, serif'
      ctx.fillText(label, 512, 66, 952)
      ctx.fillRect(4, 4, 1016, 3)
      ctx.fillRect(4, 121, 1016, 3)
    })
    textures.add(sign)
    materials.set(id, new T.MeshBasicMaterial({ map: sign }))
  }
  /** @type {[string, T.BufferGeometry][]} */
  const parts = [
    ['block', new T.BoxGeometry()],
    ['tube', new T.CylinderGeometry(1, 1, 1, high ? 10 : 7)],
    ['column', new T.CylinderGeometry(1, 1, 1, high ? 34 : 18)],
    ['spire', new T.CylinderGeometry(.23, 1, 1, 12)],
    ['gable', new T.CylinderGeometry(1, 1, 1, 3)],
    ['taper', new T.CylinderGeometry(.7, 1, 1, 8)],
    ['sphere', new T.SphereGeometry(1, 7, 5)],
    ['dome', new T.SphereGeometry(1, high ? 44 : 24, 12, 0, Math.PI * 2, 0, Math.PI / 2)],
    ['disk', new T.CircleGeometry(1, 18)],
    ['arch', new T.CircleGeometry(1, 20, 0, Math.PI)],
    ['ring', new T.TorusGeometry(1, .079, 6, 20)],
    ['plane', new T.PlaneGeometry()],
  ]
  return { materials, textures, shapes: new Map(parts) }
}

// A site is frustum-culled independently. Mesh count depends on the number of
// surface families, not on the number of windows, people or cable segments.
function site(root, name, angle, radius, lib, high, seed) {
  const frame = new T.Group()
  frame.name = name
  frame.rotation.y = -angle
  frame.position.fromArray(cartesian(angle, radius))
  root.add(frame)
  const random = randomStream(seed)
  const pick = list => list[Math.floor(random() * list.length)]
  const batches = new Map()
  const lights = []
  const animated = []
  function add(shape, m, p, scale, color, q = null) {
    const k = shape + '/' + m
    if (!batches.has(k)) batches.set(k, { shape, m, items: [] })
    const matrix = new T.Matrix4().compose(new T.Vector3(...p), q || new T.Quaternion(), new T.Vector3(...scale))
    const item = { matrix, color: tint(color), motion: null }
    batches.get(k).items.push(item)
    return item
  }
  const block = (p, scale, color, m = 'paint', q = null) => add('block', m, p, scale, color, q)
  const pane = (p, w, h, color, m = 'light', q = null) => add('plane', m, p, [w, h, 1], color, q)
  function rod(a, b, r, color = iron, shape = 'tube', m = 'paint') {
    const dir = new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a))
    const len = dir.length()
    if (len < .001) return
    const q = new T.Quaternion().setFromUnitVectors(axis, dir.normalize())
    return add(shape, m, mix(a, b, .5), [r, len, r], color, q)
  }
  function light(p, r = .15, color = amber, halo = 2.8) {
    add('sphere', 'light', p, [r, r, r], color)
    lights.push([p, halo, color])
  }
  function wire(a, b, sag, divisions, bulbs = false, thickness = .043) {
    let last = a
    for (let j = 1; j <= divisions; j++) {
      const s = j / divisions
      const p = mix(a, b, s)
      p[1] -= 4 * sag * s * (1 - s)
      rod(last, p, thickness, tar)
      if (bulbs && j < divisions) light(p, .081, amber, 1.47)
      last = p
    }
  }
  function railing(a, b, count, color = iron, h = 1.02) {
    for (let i = 0; i <= count; i++) {
      const foot = mix(a, b, i / count)
      rod(foot, [foot[0], foot[1] + h, foot[2]], .047, color)
    }
    for (const dy of [.41 * h, h]) {
      rod([a[0], a[1] + dy, a[2]], [b[0], b[1] + dy, b[2]], .042, color)
    }
  }
  function figure(p, gesture = 0, coat = null, gloves = false) {
    const [x, y, z] = p
    const h = .88 + random() * .20
    const fabric = coat || pick([0x54392c, 0x4c504c, 0x806e4a, 0x1f292c, 0x59382b, 0x223d4b, 0x262b2a])
    const skin = pick([0xbd8359, 0x704531, 0xd0a07b, 0x986642])
    const d = (a, b, c) => [x + a * h, y + b * h, z + c * h]
    for (const k of [-1, 1]) {
      rod(d(k * .17, .04, -.06 * k), d(k * .108, .81, 0), .082, tar)
      const elbow = d(k * .33, gesture === k || gesture === 2 ? 1.56 : 1.05, .06)
      const hand = gesture === k || gesture === 2 ? d(k * .49, 1.96, .1) : d(k * .22, .87, .18)
      rod(d(k * .17, 1.34, 0), elbow, .085, fabric)
      const arm = rod(elbow, hand, .066, fabric)
      if (gesture || gloves) {
        const palm = add('sphere', 'cloth', hand, [.075, .11, .068], gloves ? ivory : skin)
        if (gesture === k || gesture === 2) {
          const swing = { pivot: new T.Vector3().fromArray(elbow), phase: x * 2.71 + z + k, scale: k * .43 }
          arm.motion = palm.motion = swing
        }
      }
    }
    add('taper', 'cloth', d(0, .98, 0), [.274, h * .82, .187], fabric)
    add('sphere', 'cloth', d(0, 1.36, 0), [.255, .136, .178], fabric)
    add('sphere', 'cloth', d(0, 1.566, .038), [.143, .181, .15], skin)
    add('sphere', 'cloth', d(0, 1.66, .001), [.158, .123, .168], pick([tar, 0x594534, 0x4b4f4e]))
  }
  function finish() {
    for (const [key, { shape, m, items }] of batches) {
      const mesh = new T.InstancedMesh(lib.shapes.get(shape), lib.materials.get(m), items.length)
      mesh.name = name + ' / ' + key
      items.forEach(({ matrix, color, motion }, i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, color)
        if (motion) animated.push({ mesh, matrix, i, ...motion })
      })
      mesh.computeBoundingSphere()
      frame.add(mesh)
    }
    batches.clear()
    if (lights.length) frame.add(halos(lights, lib))
  }
  const transform = new T.Matrix4()
  const delta = new T.Vector3()
  function update(t) {
    for (const { mesh, matrix, i, pivot, phase, scale } of animated) {
      transform.makeRotationZ(scale * Math.sin(t * 3.42 + phase))
      delta.copy(pivot).applyMatrix4(transform).negate().add(pivot)
      transform.setPosition(delta).multiply(matrix)
      mesh.setMatrixAt(i, transform)
      mesh.instanceMatrix.needsUpdate = true
    }
  }
  return { frame, add, block, rod, light, pane, wire, railing, figure, pick, random, finish, high, lib, update }
}

function halos(lights, lib) {
  const positions = [], color = [], size = [], uv = [], index = []
  for (const [p, width, rgb] of lights) {
    const i = size.length
    for (let n = 0; n < 4; n++) {
      positions.push(...p)
      color.push(...rgb)
      size.push(width)
    }
    uv.push(0, 0, 1, 0, 1, 1, 0, 1)
    index.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('tint', new T.Float32BufferAttribute(color, 3))
  geometry.setAttribute('size', new T.Float32BufferAttribute(size, 1))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  lib.shapes.set('mist' + lib.shapes.size, geometry)
  if (!lib.materials.has('aura')) {
    lib.materials.set('aura', new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: `
        attribute float size;
        attribute vec3 tint;
        varying vec4 lit;
        varying vec2 coords;
        void main(){
          vec4 p = modelViewMatrix * vec4(position,1.);
          lit=vec4(tint*.43,exp(-dot(p.xyz,p.xyz)*.000051));
          p.xy += (uv-.5) * size;
          coords=uv*2.-1.;
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader: `
        varying vec4 lit;
        varying vec2 coords;
        void main(){
          float r=length(coords);
          gl_FragColor=vec4(lit.rgb,lit.a*.61*exp(-4.5*r)*(1.-smoothstep(.64,1.,r)));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }))
  }
  const mesh = new T.Mesh(geometry, lib.materials.get('aura'))
  mesh.renderOrder = 3
  mesh.name = 'Light in sea mist'
  return mesh
}

// A single woven surface, pinned on the left edge. The upper and lower hems
// travel with the folds, leaving a continuous silhouette against the sky.
function bedsheet(s, side, x) {
  const geo = new T.PlaneGeometry(1, 1, s.high ? 21 : 13, 6)
  const { position, uv } = geo.attributes
  if (position instanceof T.BufferAttribute) position.setUsage(T.DynamicDrawUsage)
  const colors = new Float32Array(position.count * 3)
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i), v = uv.getY(i)
    const shade = (u < .03 || v < .03 || v > .97 ? .77 : 1) * (.93 + .07 * v)
    colors.set([shade, shade * .98, shade * .92], i * 3)
  }
  geo.setAttribute('color', new T.BufferAttribute(colors, 3))
  const mat = new T.MeshStandardMaterial({
    vertexColors: true, roughness: .86, emissive: 0x272e2e, side: T.DoubleSide,
  })
  const cloth = new T.Mesh(geo, mat)
  cloth.name = 'Salt Baths / linen signal'
  cloth.position.set(x, 16.18, -4.35)
  s.frame.add(cloth)
  s.lib.shapes.set('linen' + side, geo)
  s.lib.materials.set('linen' + side, mat)
  const drape = t => {
    const phase = side * 1.43 + t * 3.64 + .46 * Math.sin(1.26 * t)
    for (let i = 0; i < position.count; i++) {
      const u = uv.getX(i), v = uv.getY(i) - .5
      const roll = u * 9.65 - phase + .61 * v
      const twist = u * 15.2 - phase * 1.42 - v * 1.9
      const breeze = .47 * Math.sin(roll) + .13 * Math.cos(twist)
      position.setXYZ(i, 3.14 * u + u * (.089 * Math.cos(roll) + .17 * v),
        1.68 * v - .39 * u + (.14 + .21 * u) * u * Math.sin(roll - .9)
          + .35 * u * Math.sin(phase * .66) + .052 * u * Math.cos(twist),
        (.31 + .69 * u) * breeze * Math.min(1, u * 5) + .54 * v * u)
    }
    position.needsUpdate = true
    geo.computeVertexNormals()
  }
  drape(0)
  return drape
}

function baths(s) {
  const { add, block, rod, pane, light, wire, railing, figure, high } = s
  // The old barge is permanently sunk beneath a brick and travertine facade.
  block([0, 5.9, -11.68], [34.38, 13.8, 15.8], 0xd4b7a7, 'brick')
  block([0, 1.16, -11.26], [35, 2.42, 16.5], 0xaeb1a9, 'stone')
  for (const y of [2.24, 10.98, 12.78]) block([0, y, -11.36], [35.5, .41, 16.5], ivory, 'stone')
  for (let j = -4; j <= 4; j++) {
    const x = j * 3.82
    const spring = 7.7 + (j === 0 ? .85 : 0)
    const w = j === 0 ? 1.68 : 1.44
    const color = j % 3 ? warm[Math.abs(j) % 3] : [1.94, .98, .37]
    const p = [x, spring, -3.727]
    add('arch', 'light', p, [w, w, 1], color)
    pane([x, (spring + 2.59) * .5, -3.72], w * 2, spring - 2.59, color, 'window')
    for (let k = 0; k < 12; k++) {
      const a = k * Math.PI / 12, b = a + Math.PI / 12
      const arc = t => [x + Math.cos(t) * (w + .1), spring + Math.sin(t) * (w + .1), -3.55]
      rod(arc(a), arc(b), .154, ivory)
      if (k % 3 === 0) {
        rod(p, [x + Math.cos(a) * w, spring + Math.sin(a) * w, -3.66], .046, tar)
      }
    }
    for (const side of [-1, 1]) {
      const col = x + side * 1.86
      block([col, 6.28, -3.57], [.36, 8.84, .64], ivory, 'stone')
      block([col, 7.65, -3.43], [.61, .34, .79], ivory, 'stone')
    }
    if (Math.abs(j) === 2) {
      pane([x, 6.1, -3.525], 2.41, 2.41, [.94, 1.26, 1.14])
      pane([x, 6.1, -3.475], .68, 1.99, red)
      pane([x, 6.1, -3.47], 2, .68, red)
      light([x, 8.71, -3.39], .095, amber, 4)
    }
  }
  pane([0, 11.86, -3.07], 12.18, 1.35, [1.6, 1, .74], 'baths')
  // A patinated copper hemisphere with raised seams and a glazed lantern.
  const drum = (y, radius, h, c, m = 'paint') => add('column', m, [0, y, -10.9], [radius, h, radius], c)
  drum(13.93, 7.88, 2.3, 0xa59e90, 'stone')
  drum(15.1, 8.12, .47, 0x766a46)
  for (let i = 0; i < 24; i++) {
    const a = i * Math.PI / 12
    const pos = [7.92 * Math.sin(a), 13.91, -10.9 + 7.92 * Math.cos(a)]
    pane(pos, 1.13, 1.55, i % 4 === 0 ? warm[3] : warm[1], 'window', rotation(0, a, 0))
  }
  add('dome', 'iron', [0, 15.23, -10.9], [7.89, 6.38, 7.89], 0x8fb6ab)
  const seams = high ? 20 : 12
  for (let i = 0; i < seams; i++) {
    const a = Math.PI * 2 * i / seams
    const rib = t => [7.99 * Math.cos(t) * Math.cos(a), 15.23 + 6.41 * Math.sin(t), -10.9 + 7.99 * Math.cos(t) * Math.sin(a)]
    for (let j = 0; j < 9; j++) rod(rib(j * Math.PI / 18), rib((j + 1) * Math.PI / 18), .086, brass)
  }
  drum(21.58, 1.9, .54, iron)
  drum(22.54, 1.43, 1.59, [2.8, 1.04, .23], 'light')
  drum(23.34, 1.7, .29, iron)
  for (let j = 0; j < 8; j++) {
    const a = j * Math.PI / 4
    rod([1.46 * Math.cos(a), 21.72, -10.9 + 1.46 * Math.sin(a)], [1.46 * Math.cos(a), 23.39, -10.9 + 1.46 * Math.sin(a)], .091)
  }
  add('dome', 'iron', [0, 23.46, -10.9], [1.65, 1.33, 1.65], 0x81a192)
  rod([0, 24.47, -10.9], [0, 26.11, -10.9], .065, brass)
  light([0, 22.63, -9.31], .15, amber, 6.23)
  // Roof patients wave white bedsheets. The goods lift is suspended below.
  const sheets = []
  for (const side of [-1, 1]) {
    const x = side * 12.48
    block([x, 13.38, -10.61], [7.87, 1.39, 11.38], 0xa8b0a6, 'iron')
    block([x + side * 2.73, 15.1, -11], [1.03, 4.13, 1.28], ivory, 'brick')
    rod([x, 13.35, -4.35], [x, 17.2, -4.35], .057, brass)
    sheets.push(bedsheet(s, side, x))
    for (let i = 0; i < 4; i++) figure([x + (i - 2) * .88, 13.1, -4.16], i % 3 ? 1 : -1, i % 2 ? ivory : 0x617777)
    railing([side * 4.28, 12.96, -3.22], [side * 17.3, 12.96, -3.22], 10)
    wire([x, 14.53, -4.31], [side * 3.18, 13.86, -1.46], 2.31, 8, true)
    const post = side * 3.03
    block([post, 7.22, -1.64], [.33, 15.52, .44], 0x726048, 'iron')
    rod([post, .1, -3.25], [post, 14.21, -3.25], .147)
    for (let j = 0; j < 5; j++) {
      const y = .22 + j * 2.79
      rod([post, y, -1.64], [post, y + 2.79, -3.25], .084)
      rod([post, y, -3.25], [post, y + 2.79, -1.64], .061)
    }
    rod([side * 2.38, 5.31, -.8], [side * 2.38, 14.59, -1.44], .043, rope)
    light([x, 5.45, -2.87], .194, amber, 5)
  }
  block([0, 14.79, -1.57], [6.73, .49, 1.44], 0x807156, 'iron')
  block([0, 2.09, -1.67], [5.44, .41, 2.72], 0xa59078, 'timber')
  block([0, 5.68, -1.76], [5.44, .27, 2.73], 0x95846b, 'iron')
  for (const x of [-2.56, 2.56]) rod([x, 2.23, -.45], [x, 5.65, -.45], .082)
  railing([-2.55, 2.26, -.408], [2.55, 2.26, -.408], 6, iron, .93)
  rod([0, 2.32, -.49], [0, 4.08, -.49], .098, brass)
  block([.04, 3.91, -.45], [.73, .64, .21], ivory, 'enamel')
  figure([1.72, 2.27, -1.17], 1, ivory)
  figure([-1.63, 2.29, -1.38], -1, 0x807861)
  block([-.29, 2.93, -1.18], [2.42, .22, .76], ivory, 'cloth')
  add('sphere', 'cloth', [-1.11, 3.17, -1.11], [.19, .175, .164], 0xb4886d)
  for (const x of [-1.18, .61]) rod([x, 2.27, -1.04], [x, 2.91, -1.04], .057, iron)
  for (const side of [-1, 1]) {
    const x = side * 1.17
    for (const y of [2.69, 3.68, 4.67]) {
      block([x, y, -2.28], [2.13, .126, .78], ivory, 'cloth')
      add('sphere', 'cloth', [x - side * .12, y + .16, -2.24], [.78, .166, .36], 0xb6bdb3)
      add('sphere', 'cloth', [x + side * .81, y + .19, -2.21], [.151, .154, .137], 0xab7554)
      rod([x - .99, y - .054, -1.89], [x + .99, y - .054, -1.89], .056, iron)
    }
    rod([side * 2.21, 2.27, -1.89], [side * 2.21, 4.89, -1.89], .046)
  }
  for (let i = 0; i < 11; i++) {
    const x = -16 + i * 3.23
    rod([x, -.57, -2.53], [x, 2.1, -2.53], .186, rope)
    add('ring', 'paint', [x, 1.13, -2.19], [.61, .61, .61], tar)
  }
  return sheets
}

function thread(s) {
  const { add, block, rod, pane, light, wire, railing, figure, high, random } = s
  // Freight cables bear a walk of lashed skiffs. The last two are missing.
  const towers = [-13.4, 13.4]
  const cableY = x => 6.39 + .051 * x * x
  for (const x of towers) {
    const side = Math.sign(x)
    block([x, .65, -3.38], [4.62, 3.24, 7.21], 0xa9a99f, 'stone')
    block([x, 2.23, -3.38], [4.96, .48, 7.42], ivory, 'stone')
    for (const z of [-.82, -5.6]) {
      block([x, 9.3, z], [1.26, 14.16, 1.3], 0xaa6951, 'iron')
      block([x, 16.47, z], [1.8, .56, 1.83], 0xbeb099, 'stone')
      for (const dx of [-.52, .52]) rod([x + dx, 2.41, z + .69], [x + dx, 16.31, z + .69], .083, brass)
      wire([x, 16.16, z], [x + side * 12.1, 2.11, z - 1.1], 1.41, 10, false, .133)
    }
    block([x, 14.97, -3.25], [1.51, .65, 5.45], 0x858885, 'iron')
    for (let i = 0; i < 6; i++) {
      const y = 4.44 + i * 1.67
      rod([x, y, -.86], [x, y + 1.67, -5.55], .117, brass)
      rod([x, y, -5.55], [x, y + 1.67, -.86], .117, iron)
    }
    rod([x, 16.51, -.81], [x, 17.94, -.81], .12, iron)
    light([x, 18.06, -.81], .206, red, 4.2)
    light([x, 5.38, .01], .19, amber, 4.44)
    for (let j = 0; j < 3; j++) {
      const px = x + side * (3.94 + j * 2.61)
      rod([px, -.89, -.28], [px, 2.22, -.28], .23, rope)
    }
    block([x + side * 4.53, 1.65, -3.18], [9.4, .84, 5.74], 0xb29077, 'timber')
    railing([x + side * 1.08, 2.09, -.46], [x + side * 9.2, 2.09, -.46], 9, iron)
  }
  for (const z of [-1.08, -5.44]) {
    for (let i = 0; i < 32; i++) {
      const x = -13.4 + 26.8 * i / 32, nx = x + 26.8 / 32
      rod([x, cableY(x), z], [nx, cableY(nx), z], .105, iron)
      if (i % 2 || (x > .82 && x < 6.29)) continue
      rod([x, cableY(x), z], [x, 1.81, z], .038, rope)
      if (i % 4 === 0 && z > -2) light([x, cableY(x) - .25, z], .1, amber, 1.88)
    }
  }
  for (const [start, end] of [[-13.12, .81], [6.33, 13.41]]) {
    block([(start + end) / 2, 1.97, -3.19], [end - start, .32, 4.21], 0xaf8a69, 'timber')
    for (const z of [-1.07, -5.37]) railing([start, 2.09, z], [end, 2.09, z], Math.ceil((end - start) / 1.44), iron, .87)
    const count = Math.round((end - start) / 2.33)
    const pitch = (end - start) / count
    for (let j = 0; j < count; j++) {
      const x = start + (j + .5) * pitch
      const c = j % 2 ? 0x7e5133 : 0x7a8670
      add('taper', 'timber', [x, .51, -2.99], [pitch * .45, 2.11, 3.56], c, rotation(Math.PI, 0, 0))
      add('sphere', 'timber', [x, 1.44, -3], [pitch * .485, .25, 3.75], 0x917452)
      block([x, 1.01, .629], [.145, 1.12, .141], iron)
      if (j % 2 === 0) add('ring', 'paint', [x, .82, .81], [.43, .43, .43], tar)
    }
    const columns = Math.round((end - start) / .73)
    for (let i = 0; i < columns; i++) {
      const x = start + .23 + i * .73
      for (let row = 0; row < (high ? 3 : 2); row++) {
        const v = -1.63 - row * 1.16 - random() * .37
        const gesture = (i + row) % 4 ? 0 : i % 3 ? 1 : -1
        figure([x + random() * .16, 2.12, v], gesture)
        if (!row && i % 5 === 1) light([x - .22, 3.22, v + .31], .105, amber, 2.36)
      }
    }
  }
  // Splintered ends, loose deck boards and a snapped hanging stay.
  for (let j = 0; j < 6; j++) {
    const side = j % 2 === 0 ? 1 : -1
    const x = side > 0 ? .97 : 6.19
    const tilt = random() * .62
    block([x, 1.88 - tilt * .51, -1.76 - j * .52], [1.92, .13, .3], 0x9c7652, 'timber', rotation(0, 0, -side * tilt))
  }
  wire([2.51, cableY(2.51), -1.08], [2.22, .11, -1.67], .58, 7)
  wire([6.38, 2.86, -1], [4.79, .04, -.7], .68, 6)
  for (const x of [2.8, 4.3]) block([x, .096, -.24], [1.27, .12, .32], 0x99805d, 'timber', rotation(.1, x, .08))
  rod([0, 1.2, -.53], [0, 4.29, -.53], .116, brass)
  block([0, 3.92, -.41], [.73, .71, .21], ivory, 'enamel')
  pane([-13.44, 7.63, -.15], 1.21, .64, amber, 'window')
}

// A rounded stem and a flared counter stern. Bevelled section lines keep the
// black hull readable under the player's moving searchlight.
function shipHull(s) {
  const positions = [], uv = [], indices = []
  const n = s.high ? 72 : 44
  const sections = [[-1.6, .67], [-.22, .87], [.69, .95], [2.55, 1], [5.67, 1]]
  for (let j = 0; j < sections.length; j++) {
    const [height, beam] = sections[j]
    for (let i = 0; i <= n; i++) {
      const a = 2 * i / n - 1
      const t = Math.PI * a
      const u = Math.cos(t)
      const v = Math.sin(t)
      const x = u * (u < 0 ? 18.7 : 17.43) * (.78 + .22 * beam)
      const y = height + (.25 + .75 * j / 4) * (u < 0 ? 1.68 : .91) * Math.abs(u) ** 6
      const z = -5.58 + 4.62 * beam * Math.sign(v) * Math.pow(Math.abs(v), .61)
      positions.push(x, y, z)
      uv.push(i / n * 18, height * .31)
      if (i < n && j < sections.length - 1) {
        const k = i + j * (n + 1)
        indices.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2)
      }
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setIndex(indices)
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.computeVertexNormals()
  const material = s.lib.materials.get('enamel').clone()
  material.color.set(0x677780)
  material.side = T.DoubleSide
  material.metalness = .54
  material.roughness = .4
  const hull = new T.Mesh(geometry, material)
  hull.name = 'Mercy / riveted hull'
  s.lib.shapes.set('hull', geometry)
  s.lib.materials.set('hull', material)
  s.frame.add(hull)
}

function mercy(s) {
  const { add, pane, block, rod, light, railing, wire, figure, high } = s
  shipHull(s)
  const radius = x => x < 0 ? 18.7 : 17.43
  const front = x => -5.58 + 4.62 * (1 - (x / radius(x)) ** 2) ** .305
  const deck = x => 5.67 + (x < 0 ? 1.68 : .91) * (x / radius(x)) ** 6
  for (let j = 0; j < 36; j++) {
    const x = -18.57 + j * .995
    const q = x + .995
    const p0 = [x, deck(x), front(x)], p1 = [q, deck(q), front(q)]
    rod(p0, p1, .142, ivory)
    rod([x, deck(x) + .97, front(x)], [q, deck(q) + .97, front(q)], .043, iron)
    rod(p0, [x, deck(x) + .97, front(x)], .041, iron)
    rod([x, 1.18, front(x) - .11], [q, 1.18, front(q) - .11], .134, 0x9d422a)
    if (j % 3 === 1) rod([x, 1.24, front(x) - .08], p0, .059, brass)
  }
  // Passengers can be seen behind the barred circular windows of the hull.
  for (let j = -7; j <= 7; j++) {
    if (!j) continue
    const x = j * 2.16
    const v = front(x) + .094
    const y = 3.84 + deck(x) - 5.67
    const yaw = Math.atan((front(x - .16) - front(x + .16)) / .32)
    const rot = rotation(0, yaw, 0)
    add('disk', 'light', [x, y, v], [.531, .531, 1], j % 3 ? warm[2] : warm[1], rot)
    add('ring', 'paint', [x, y, v + .026], [.588, .588, .65], brass, rot)
    for (const dx of [-.23, 0, .23]) {
      const u = x + dx * Math.cos(yaw)
      const z = v + .092 - dx * Math.sin(yaw)
      rod([u, y - .48, z], [u, y + .48, z], .032, tar)
    }
    if (j % 3) add('sphere', 'cloth', [x - .1, y - .07, v + .032], [.146, .18, .054], 0x5a3b2d)
  }
  // Distress lamp bracket, clear of the deck rail and search beam.
  block([0, 3.87, -.654], [1.16, 1.44, .64], 0x9a8067, 'iron')
  block([0, 3.93, -.303], [.74, .74, .072], ivory, 'enamel')
  block([-.15, 5.73, -5.53], [28.5, .28, 7.07], 0xbba182, 'timber')
  block([.26, 7.36, -5.53], [25.54, 3.07, 6.56], 0xafaba0, 'enamel')
  block([.26, 9.03, -5.53], [26.3, .38, 7.42], 0xcfc4a6, 'enamel')
  for (let j = -6; j <= 6; j++) {
    const x = j * 1.9 + .23
    pane([x, 7.58, -2.21], 1.67, 1.91, warm[j % 3 ? 0 : 2], 'window')
    block([x, 6.58, -2.17], [1.72, .097, .19], 0x726855)
    for (const dx of [-.44, .44]) rod([x + dx, 6.63, -2.01], [x + dx, 8.55, -2.01], .037, tar)
    figure([x, 5.91, -1.79], j % 3 === 1 ? 2 : j % 2 ? 1 : -1, 0x474a44, true)
    if (high && j % 2 === 0) figure([x + .66, 5.89, -1.78], j < 0 ? 1 : -1, 0x604738, true)
  }
  railing([-12.76, 9.18, -2.01], [13.25, 9.18, -2.01], 20, ivory)
  block([-6.63, 10.36, -5.06], [7.44, 2.49, 5.19], ivory, 'enamel')
  for (let i = 0; i < 5; i++) pane([-9.41 + i * 1.39, 10.58, -2.409], 1.24, 1.49, warm[i % 3], 'window')
  block([-6.63, 11.71, -5.06], [7.92, .26, 5.68], iron)
  pane([-6.67, 11.23, -2.32], 5.7, .651, [1.4, 1.15, .69], 'ship')
  for (const side of [-1, 1]) {
    const x = side * 12.05
    light([x, 5.65, front(x) + .14], .17, amber, 3.84)
    const mast = side * 14.11
    const top = side < 0 ? 18.65 : 15.34
    rod([mast, 5.79, -5.34], [mast, top, -5.34], .139, 0x725644)
    rod([mast - 2.16, top - 1.54, -5.34], [mast + 2.16, top - 1.54, -5.34], .092, rope)
    light([mast, top, -5.34], .169, side < 0 ? red : amber, 3.14)
    wire([mast, top - .43, -5.34], [side * 3.7, 9.16, -2.14], 1.03, 6, false, .039)
    wire([mast, top - 1.44, -5.34], [side * 17.31, 6.69, -5.46], .53, 6, false, .046)
    wire([mast, top - 1.44, -5.34], [0, 13.43, -5.77], 1.84, 9, true)
    wire([side * 16.65, 6.16, -4.48], [side * 18.88, 2.68, -1.38], .82, 6, false, .156)
    rod([side * 18.88, -.48, -1.38], [side * 18.88, 3.11, -1.38], .357, rope)
    rod([side * 18.88, 2.78, -1.38], [side * 18.88, 3.09, -1.38], .381, ivory)
  }
  // Overlapping bands and a service ladder give the funnel scale.
  for (const [y, r, h, color] of [[11.95, 1.85, 5.77, 0x994e35], [14.72, 1.89, 1.73, tar],
    [13.69, 1.91, .34, ivory], [15.66, 1.99, .25, iron]]) {
    add('column', 'paint', [2.41, y, -5.71], [r, h, r], color)
  }
  for (const x of [2.01, 2.76]) rod([x, 9.13, -3.7], [x, 15.71, -3.7], .041, iron)
  for (let j = 0; j < 14; j++) rod([2.01, 9.62 + j * .44, -3.63], [2.76, 9.62 + j * .44, -3.63], .041, iron)
  for (const x of [5.73, 10.54]) {
    rod([x, 9.18, -3.63], [x, 11.89, -3.63], .13, ivory)
    rod([x, 11.89, -3.63], [x, 12.04, -1.52], .133, ivory)
    rod([x, 12.04, -1.52], [x, 9.93, -1.52], .043, rope)
  }
  add('sphere', 'timber', [8.14, 9.93, -1.65], [3.68, .71, .77], 0x87715e)
  block([8.14, 10.27, -1.65], [5.96, .18, 1.21], 0x9c6a4f, 'timber')
  block([13.88, 9.95, -13.11], [10.71, 1.66, .63], 0x8f846d, 'iron')
  pane([13.88, 9.95, -12.75], 10.07, 1.22, [1.35, 1, .91], 'pier')
  for (const x of [9.15, 18.61]) rod([x, 0, -13.11], [x, 10.9, -13.11], .136, iron)
  return smoke(s)
}

function smoke(s) {
  const n = s.high ? 23 : 14
  const positions = [], uv = [], index = []
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 4; k++) positions.push(i / n, 0, 0)
    const a = i * 4
    index.push(a, a + 1, a + 2, a, a + 2, a + 3)
    uv.push(0, 0, 1, 0, 1, 1, 0, 1)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(index)
  const seconds = { value: 0 }
  const mat = new T.ShaderMaterial({
    uniforms: { seconds }, transparent: true, depthWrite: false,
    vertexShader: `
      uniform float seconds;
      varying vec2 coords;
      varying float age;
      varying float rotationAngle;
      void main(){
        age = fract(position.x + seconds * .098);
        float phase = position.x * 38.;
        vec3 center = vec3(2.41 - 15.1*age*age + sin(phase)*age, 15.96+age*12.9,
          -5.71 - 2.6*age + cos(phase*1.7)*age);
        vec4 p = modelViewMatrix * vec4(center,1.);
        coords = uv * 2.-1.;
        p.xy += coords*(1.63 + 6.24*age);
        rotationAngle = phase + age*1.34;
        gl_Position = projectionMatrix*p;
      }`,
    fragmentShader: `
      varying vec2 coords;
      varying float age;
      varying float rotationAngle;
      void main(){
        float a=atan(coords.y,coords.x);
        float radius=length(coords) + .066*sin(5.*a+rotationAngle) + .047*cos(8.*a+rotationAngle);
        float alpha=(1.-smoothstep(.07,.95,radius))*smoothstep(0.,.09,age)*(1.-smoothstep(.21,1.,age));
        gl_FragColor=vec4(mix(vec3(.019,.025,.026),vec3(.09,.14,.16),age),alpha*.55);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new T.Mesh(geo, mat)
  mesh.name = 'Mercy / funnel smoke'
  mesh.frustumCulled = false
  s.frame.add(mesh)
  s.lib.shapes.set('smoke', geo)
  s.lib.materials.set('smoke', mat)
  return seconds
}

// Two banks of salt haze sit behind the landing sites. Their height and
// density vary around the bay, leaving the near silhouettes clear.
function saltHaze(s, radius, h, alpha) {
  const geometry = new T.CylinderGeometry(radius, radius, h, 64, 6, true)
  const pos = geometry.attributes.position
  const color = new Float32Array(pos.count * 4)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), v = pos.getY(i) / h + .5
    const bank = .84 + .17 * Math.cos(x * .14 + z * .12) + .1 * Math.sin(z * .42 + v * 4)
    pos.setY(i, v * h * bank - 2)
    color.set([.096, .182, .202, alpha * bank * (1 - v) ** 1.7], i * 4)
  }
  geometry.setAttribute('color', new T.BufferAttribute(color, 4))
  const material = new T.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, side: T.BackSide, fog: false,
  })
  const veil = new T.Mesh(geometry, material)
  veil.name = 'Drift above the seawall'
  s.lib.materials.set('haze' + radius, material)
  s.lib.shapes.set('haze' + radius, geometry)
  s.frame.add(veil)
}

// Break up the radial grid. Freight sheds, terrace houses, engine houses
// and municipal offices sit on independently turned parcels of land.
function terrace(s, a, radius, w, h, tier, j) {
  const { block, pane, add, rod, wire, railing, light, high } = s
  const roll = randomStream(30719 + tier * 65089 + j * 22739)
  const kind = (j * 3 + tier * 2 + Math.floor(roll() * 2)) % 5
  const yaw = a + (roll() - .5) * .52
  const q = rotation(0, -yaw, 0)
  const x0 = Math.sin(a) * radius, z0 = -Math.cos(a) * radius
  const p = (x, y, z) => [x0 + Math.cos(yaw) * x - Math.sin(yaw) * z, y, z0 + Math.sin(yaw) * x + Math.cos(yaw) * z]
  const wall = (x, y, z, width, height, depth, color, mat = 'paint') => block(p(x, y, z), [width, height, depth], color, mat, q)
  const brick = [0xe29b7c, 0xbc7b64, 0xbe9d89]
  const stucco = [0x8cafa2, 0xb89978, 0x78848a, 0xbab8a6]
  const finish = kind === 0 || kind === 2 ? 'brick' : kind === 3 ? 'stone' : 'plaster'
  const colors = finish === 'brick' ? brick : stucco
  const masonry = colors[Math.floor(roll() * colors.length)]
  const trim = kind % 2 ? 0xb4a28c : 0x697675
  const front = 6.31
  wall(0, h / 2, 0, w, h, 12.6, masonry, finish)
  wall(0, h + .09, 0, w + .53, .38, 13.02, trim, 'stone')
  wall(0, 2.25, front, w, .51, .59, 0x706358, 'stone')
  const factory = kind === 0 || kind === 2
  const cols = Math.max(2, Math.floor(w / (factory ? 4.69 : kind === 3 ? 2.46 : 3.37)))
  const pitch = w / cols
  const rows = Math.max(1, Math.floor((h - 1.57) / (factory ? 5.63 : 3.76)))
  const level = (h - 1.55) / rows
  const occupied = .081 + roll() * (tier ? .21 : .31)
  for (let i = 0; i < cols; i++) {
    const x = (i + .5 - cols / 2) * pitch
    if (factory || kind === 3) {
      wall(x - pitch / 2 + .17, h / 2, front + .11, .38, h, .51, trim, 'stone')
    }
    for (let floor = 0; floor < rows; floor++) {
      const y = h - (floor + .53) * level
      const width = pitch * (factory ? .67 : kind === 3 ? .43 : .39)
      const height = Math.min(level * .54, factory ? 3.42 : 2.23)
      const lit = roll() < occupied
      const shade = lit ? warm[Math.floor(roll() * warm.length)] : [.022, .044, .053]
      const intensity = (tier ? .23 : .49) * (.56 + roll() * .8)
      const c = shade.map(v => v * intensity)
      if (!high && !lit && tier && floor % 2 === 0) continue
      pane(p(x, y, front + .043), width, height, c, 'window', q)
      if (kind === 0) {
        add('arch', 'light', p(x, y + height * .5, front + .04), [width / 2, width * .27, 1], c, q)
        rod(p(x, y + height * .5, front + .07), p(x, y + height * .5 + width * .27, front + .07), .059, iron)
      }
      if (!tier && high) {
        wall(x, y - height * .51, front + .14, width + .28, .145, .34, trim)
        if (kind === 1 && floor < 2) {
          for (const side of [-1, 1]) wall(x + side * width * .736, y, front + .08, width * .4, height, .12, 0x344c45, 'timber')
        }
      }
    }
  }
  if (kind === 0 || kind === 1) {
    const peak = kind === 0 ? 2.42 : 4.27
    add('gable', 'iron', p(0, h + peak / 3, 0), [(w + .76) / Math.sqrt(3), 13.1, peak * 2 / 3], 0x586e70,
      q.clone().multiply(rotation(-Math.PI / 2, 0, 0)))
    if (kind === 1) {
      add('disk', 'light', p(0, h + 1.33, 6.58), [.57, .57, 1], [.24, .102, .031], q)
      add('ring', 'paint', p(0, h + 1.33, 6.62), [.62, .62, 1], trim, q)
    }
  } else if (kind === 3) {
    for (let i = 0; i < 3; i++) {
      const span = w * (.73 - .17 * i)
      wall(0, h + .89 + 1.57 * i, 0, span, 1.67, 10 - i * 2, masonry, 'stone')
      wall(0, h + 1.66 + 1.57 * i, 0, span + .41, .18, 10.31 - i * 2, trim)
    }
    rod(p(0, h + 4, 0), p(0, h + 10.34, 0), .073, iron)
    light(p(0, h + 10.42, 0), .14, red, 1.55)
  } else if (kind === 2) {
    const x = w * .29, top = h + 3.69 + roll() * 6.4
    rod(p(x, h, -2), p(x, top, -2), 1.32, 0xb78168, 'taper', 'brick')
    rod(p(x, top - .42, -2), p(x, top, -2), 1.14, iron)
    wall(-.18 * w, h + .93, 0, w * .42, 2.3, 8.61, 0x657677, 'iron')
  } else {
    const x = -w * .14
    for (const side of [-1, 1]) rod(p(x + side * 1.83, h, 0), p(x + side * 1.23, h + 3.82, 0), .158, iron)
    add('tube', 'timber', p(x, h + 4.47, 0), [2.34, 3.9, 2.34], 0x906144)
    for (const y of [3, 4.7, 6.34]) add('tube', 'paint', p(x, h + y, 0), [2.42, .16, 2.42], iron)
    add('spire', 'iron', p(x, h + 6.84, 0), [2.59, 1.05, 2.59], 0x586867)
  }
  if (!tier && kind === 4) {
    const y = h - level
    wall(0, y, front + .94, w * .91, .19, 2.06, 0x3b4b48)
    railing(p(-.44 * w, y, front + 1.98), p(.44 * w, y, front + 1.98), 9, iron)
  }
  if (!tier && high) {
    rod(p(w * .46, 1.21, front + .23), p(w * .46, h + .34, front + .23), .1, iron)
    wire(p(-w * .49, h - .3, front + .61), p(w * .5, h - 1.04, front + .56), 1.28, 6)
  }
}

function backdrop(s) {
  const { block, pane, rod, wire, light, random } = s
  saltHaze(s, 82, 26, .23)
  saltHaze(s, 118, 43, .47)
  for (let tier = 0; tier < 2; tier++) {
    const n = tier ? 36 : 28
    const baseRadius = tier ? 137 : 99
    const step = Math.PI * 1.31 / n
    for (let j = 0; j < n; j++) {
      const a = (j - n / 2) * step + (tier ? .047 : 0)
      const sn = Math.sin(a), cs = Math.cos(a)
      const q = rotation(0, -a, 0)
      const radius = baseRadius + random() * (tier ? 17.6 : 8.3)
      const h = tier ? 14.7 + random() * 16.3 + 4.8 * Math.sin(a * 4) : 7.8 + random() * 8.7
      const w = step * radius * (.73 + random() * .34)
      const p = (x, y, z) => [sn * (radius - z) + cs * x, y, -cs * (radius - z) + sn * x]
      if (!tier) {
        block(p(0, .61, 7.94), [step * radius * 1.15, 2.81, 11.51], 0x9c958b, 'stone', q)
        block(p(0, 2.02, 12.92), [step * radius * 1.13, .31, 1.56], ivory, 'stone', q)
        rod(p(-1, .82, 13.1), p(-1, 5.6, 13.1), .107, iron)
        light(p(-1, 5.71, 13.1), .144, amber, 3.51)
        if (j % 3 === 0) wire(p(-1, 5.4, 13), p(-1 + step * radius, 5.4, 13), .87, 5, true)
      }
      terrace(s, a, radius, w, h, tier, j)
    }
  }
  for (const a of [-70, -20.6, 22, 64]) {
    const q = a * rad
    const p = (x, y, z) => [Math.sin(q) * (83 - z) + Math.cos(q) * x, y, -Math.cos(q) * (83 - z) + Math.sin(q) * x]
    const head = p(0, 12.1, 0)
    const boom = p(11.1, 18.74, 2.14)
    const tip = p(-1.83, 21.66, 0)
    block(p(0, 1.18, 0), [5.56, 3.61, 6.39], 0x777f74, 'stone', rotation(0, -q, 0))
    block(p(0, 12.16, 0), [4.13, 2.63, 3.16], 0x96816a, 'iron', rotation(0, -q, 0))
    pane(p(.49, 12.74, 1.61), 2.53, 1.07, warm[1], 'window', rotation(0, -q, 0))
    for (const side of [-1, 1]) {
      rod(p(2.12 * side, 1.53, 1.7), head, .28)
      rod(p(2.12 * side, 1.53, -1.7), head, .28)
      rod(p(1.55 * side, 12.16, 0), tip, .16)
    }
    const crown = p(0, 13.94, 0)
    rod(head, boom, .174)
    rod(crown, boom, .122)
    for (let j = 0; j < 8; j++) {
      rod(mix(head, boom, j / 8), mix(crown, boom, (j + 1) / 8), .086)
    }
    wire(tip, boom, .45, 6)
    rod(boom, p(11.1, 9.76, 2.14), .037)
    rod(p(11.1, 9.76, 2.14), p(11.1, 9.03, 2.14), .178, brass)
    light(tip, .149, red)
  }
}

export function createShore(scene, { renderer, quality, motion, camera, sound }) {
  const high = quality === 'high'
  const root = new T.Group()
  root.name = 'Outer harbor / distress signals'
  const oldFog = scene.fog
  const oldBackground = scene.background
  scene.fog = new T.FogExp2(0x284550, .0069)
  scene.background = new T.Color(0x284550)
  const skyFill = new T.HemisphereLight(0x98becd, 0x354448, .81)
  const moon = new T.DirectionalLight(0x96c4da, 1.23)
  moon.position.set(-61, 49, -27)
  root.add(skyFill, moon)
  const lib = palette(high)
  const outer = site(root, 'The upper harbor', 0, 0, lib, high, 29673)
  backdrop(outer)
  outer.finish()
  const west = site(root, 'Salt Baths', -38 * rad, 65, lib, high, 1203)
  const sheets = baths(west)
  west.finish()
  const center = site(root, 'The Thread', 0, 65, lib, high, 839)
  thread(center)
  center.finish()
  const east = site(root, 'The Mercy', 38 * rad, 65, lib, high, 61948)
  const exhaust = mercy(east)
  east.finish()
  scene.add(root)
  const weather = atmosphere(scene, { renderer, quality, motion, camera, sound })
  let disposed = false
  return {
    update(t) {
      if (disposed) return
      const time = motion === false ? 0 : t
      exhaust.value = time
      if (motion !== false) {
        for (const drape of sheets) drape(time)
        west.update(time)
        center.update(time)
        east.update(time)
      }
      weather.update(t)
    },
    dispose() {
      if (disposed) return
      disposed = true
      weather.dispose()
      root.removeFromParent()
      root.traverse(object => { if (object instanceof T.InstancedMesh) object.dispose() })
      root.clear()
      for (const geometry of lib.shapes.values()) geometry.dispose()
      for (const material of lib.materials.values()) material.dispose()
      for (const texture of lib.textures) texture.dispose()
      skyFill.dispose()
      moon.dispose()
      scene.fog = oldFog
      scene.background = oldBackground
    },
  }
}
