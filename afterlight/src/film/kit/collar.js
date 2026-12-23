// One closed piece of neck clothing per person, fitted at load to whatever body and head are there.
// fitCollar(model, who) adds one SkinnedMesh (neck + upper chest, front of the top edge partly on the head) and hides the old scarf and collar.
// Call it in the bind pose. createFace (skin.js) does.
import * as THREE from 'three'

const TAU = Math.PI * 2, SEG = 96, UP_TILT = THREE.MathUtils.degToRad(25)
const { clamp, smoothstep, lerp } = THREE.MathUtils

// heights are metres below the head bone, at front / back; `out` is how far the piece reaches, front / side / back
const STYLES = {
  sil: { colour: [.020, .052, .032], knit: 0, top: [.108, .066], lip: .0095, wall: .042, out: [.12, .122, .112], folds: .0015, roll: .0025 },
  mara: { colour: [.055, .075, .095], knit: 2, top: [.122, .085], lip: .006, wall: .03, out: [.13, .135, .12], folds: .003, wraps: true, belt: .016 },
  teo: { colour: [.105, .024, .017], lift: .005, knit: 0, top: [.112, .072], lip: .0085, wall: .03, out: [.122, .128, .116], folds: .002, roll: .002 },
  ines: { colour: [.010, .017, .045], lift: .005, knit: 1, top: [.108, .062], lip: .005, wall: .05, out: [.135, .135, .12], folds: .001, notch: .016, buttons: true },
  oda: { colour: [.078, .074, .070], knit: 2, top: [.125, .082], lip: .009, wall: .024, out: [.15, .158, .14], folds: .006, point: .035, bands: true }
}
const SKIP = /hair|brow|lash|eye|teeth|tooth|tongue|mouth|scarf|jumper_collar|shoe|boot|trousers|pencil|lead|wood|skirt|collar_fit/i

// ---- one material for all of them: knit, felt or twill in the fragment shader
let shared
function material() {
  if (shared) return shared
  const m = new THREE.MeshStandardMaterial({ name: 'collar_fit', vertexColors: true, roughness: .93, metalness: 0, side: THREE.DoubleSide, envMapIntensity: .12 })
  m.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec3 aCloth;\nvarying vec3 vCloth;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCloth = aCloth;')
    shader.fragmentShader = `varying vec3 vCloth;
float cHash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float cNoise(vec2 p){ vec2 i=floor(p), f=fract(p); f*=f*(3.-2.*f);
  return mix(mix(cHash(i),cHash(i+vec2(1,0)),f.x), mix(cHash(i+vec2(0,1)),cHash(i+vec2(1,1)),f.x), f.y); }
// height of the yarn, 0..1, faded out before it can alias
float cHeight(vec3 c){
  vec2 p = vec2(c.x*.46, c.y); // u goes once round (about .46 m), v is metres
  float fade = 1. - smoothstep(.0012, .0032, length(fwidth(p)));
  float h;
  if (c.z < .5) { float warp = cNoise(p*90.) + .5*cNoise(p*230.);
    float rib = abs(sin(c.x*3.14159265*184. + 1.4*warp)); float st = abs(sin((p.y*3.14159265)/.0022 + rib*1.6 + 2.5*warp));
    h = mix(.5, rib*.6 + st*.4, .45 + .55*cNoise(p*140.)) + .28*(cNoise(p*700.) - .5); }
  else if (c.z < 1.5) h = cNoise(p*900.)*.55 + cNoise(p*2400.)*.25;
  else h = .5 + .5*sin((p.x + p.y*1.3)*2300. + 6.*cNoise(p*300.))*(.12 + .22*cNoise(p*700.)) + .34*(cNoise(p*1300.) - .5);
  return mix(.5, h, fade);
}
` + shader.fragmentShader
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
reflectedLight.directSpecular *= .2; reflectedLight.indirectSpecular *= .3; // wool, not satin`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float ch = cHeight(vCloth);
{ vec2 p = vec2(vCloth.x*.46, vCloth.y);
  float heather = cNoise(p*650.), worn = cNoise(p*38.), stain = cNoise(p*11.);
  diffuseColor.rgb *= (.82 + .36*ch) * (.82 + .36*heather) * (.88 + .24*stain);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.3,.59,.11)))*1.5 + .008, smoothstep(.62,.85,worn)*.12); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
  float hx = dFdx(ch)*.0007, hy = dFdy(ch)*.0007;
  vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
  float det = dot(dpx, r1);
  normal = normalize(abs(det)*normal - sign(det)*(hx*r1 + hy*r2)); }`)
  }
  m.customProgramCacheKey = () => 'collar-2'
  return (shared = m)
}

// ---- where the body is, round the neck: polar bins about the line from the neck bone to the head bone
function survey(model, neck, head) {
  const inverse = model.matrixWorld.clone().invert(), at = bone => bone.getWorldPosition(new THREE.Vector3()).applyMatrix4(inverse)
  const N = at(neck), H = at(head)
  const axisZ = y => lerp(N.z, H.z, clamp((y - N.y) / (H.y - N.y), 0, 1))
  const BINS = 72, DY = .005, DR = .005, Y0 = H.y - .34, NY = 72, NR = 56
  const skin = new Float32Array(BINS * NY), cloth = new Float32Array(BINS * NY), top = new Float32Array(BINS * NR).fill(-1)
  const chin = [], worn = [] // worn: the clothes, whose own raised collars get pressed under the new piece
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), p = new THREE.Vector3()
  model.traverse(o => {
    if (!o.isMesh || !o.visible) return
    const name = o.name + ' ' + (o.material.name ?? '')
    if (SKIP.test(name)) return
    const isSkin = /skin_/.test(name), isHead = /skin_(face|head)|head_skin/.test(name)
    const position = o.geometry.attributes.position, count = position.count, P = new Float32Array(count * 3)
    if (!isHead) worn.push({ mesh: o, P, under: isSkin }) // the body's cut skin, and the clothes
    for (let i = 0; i < count; i++) {
      o.getVertexPosition(i, p).applyMatrix4(o.matrixWorld).applyMatrix4(inverse).toArray(P, i * 3)
      if (isHead && p.y < H.y - .025 && p.y > H.y - .097 && p.z > H.z + .03) chin.push(p.clone())
    }
    const index = o.geometry.index?.array, n = index ? index.length : count
    for (let t = 0; t < n; t += 3) {
      const i = index ? index[t] : t, j = index ? index[t + 1] : t + 1, k = index ? index[t + 2] : t + 2
      a.fromArray(P, i * 3); b.fromArray(P, j * 3); c.fromArray(P, k * 3)
      if (Math.max(a.y, b.y, c.y) < Y0 || Math.min(a.y, b.y, c.y) > H.y || Math.min(Math.abs(a.x), Math.abs(b.x), Math.abs(c.x)) > .28) continue
      const steps = clamp(Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / .004), 1, 48)
      for (let u = 0; u <= steps; u++) for (let v = 0; u + v <= steps; v++) {
        p.set(0, 0, 0).addScaledVector(a, u / steps).addScaledVector(b, v / steps).addScaledVector(c, 1 - (u + v) / steps)
        const z = p.z - axisZ(p.y), r = Math.hypot(p.x, z)
        const q = ((Math.round(Math.atan2(p.x, z) / TAU * BINS) % BINS) + BINS) % BINS
        const y = Math.floor((p.y - Y0) / DY), ri = Math.floor(r / DR)
        if (y >= 0 && y < NY) {
          if (isHead && r < .11) skin[q * NY + y] = Math.max(skin[q * NY + y], r)
          if (!isSkin && r < .14) cloth[q * NY + y] = Math.max(cloth[q * NY + y], r)
        }
        if (ri < NR && p.y < H.y - .085 && !isSkin) top[q * NR + ri] = Math.max(top[q * NR + ri], p.y)
      }
    }
  })

  const bin = theta => ((Math.round(theta / TAU * BINS) % BINS) + BINS) % BINS
  // largest radius near (theta, y), 0 where there is nothing
  const radius = (grid, theta, y, spread = 2) => {
    const q = bin(theta), y0 = Math.floor((y - Y0) / DY)
    let best = 0
    for (let i = -1; i <= 1; i++) for (let k = -spread; k <= spread; k++) {
      const yy = clamp(y0 + k, 0, NY - 1)
      best = Math.max(best, grid[((q + i + BINS) % BINS) * NY + yy])
    }
    return best
  }
  const neckRadius = (theta, y) => {
    // the head mesh's neck at this height; it ends near the base, so look just above there, then below
    for (let step = 0; step < .09; step += .005) {
      const r = radius(skin, theta, y + step, 1) || radius(skin, theta, y - step, 1)
      if (r > .025) return Math.min(r, .095)
    }
    return .058
  }
  // height of the shoulder or chest at this angle and distance out; holes are filled from the neighbours
  const surface = (theta, r) => {
    const q = bin(theta), ri = clamp(Math.floor(r / DR), 0, NR - 1)
    for (let reach = 1; reach < 12; reach++) {
      let best = -1
      for (let i = -reach; i <= reach; i++) for (let k = -1; k <= 1; k++) best = Math.max(best, top[((q + i + BINS) % BINS) * NR + clamp(ri + k * reach, 0, NR - 1)])
      if (best > 0) return best
    }
    return H.y - .19
  }

  // the lowest the chin and jaw come when the head tips 25 degrees forward about the head bone
  const low = new Float32Array(SEG).fill(9), cos = Math.cos(UP_TILT), sin = Math.sin(UP_TILT)
  for (const v of chin) {
    const y = H.y + (v.y - H.y) * cos - (v.z - H.z) * sin, z = H.z + (v.y - H.y) * sin + (v.z - H.z) * cos
    const theta = Math.atan2(v.x, z - axisZ(y)), r = Math.hypot(v.x, z - axisZ(y))
    if (r < .035 || r > .13) continue
    const s = Math.round((theta / TAU + .5) * SEG)
    for (let i = -3; i <= 3; i++) { const q = ((s + i) % SEG + SEG) % SEG; low[q] = Math.min(low[q], y) }
  }
  return { N, H, axisZ, worn, inverse, neckRadius, skinRadius: (theta, y) => Math.min(.09, radius(skin, theta, y, 1)), surface, clothRadius: (theta, y) => radius(cloth, theta, y), chinLimit: low }
}

// The head mesh stops at the base of the neck in a stepped edge. Its open rim is drawn down and in,
// far below every collar, so no pose can show where the skin ends. Also returns what the neck skin
// hangs from (neck, upper chest, head), for the collar to copy. Call after the meshes are surveyed.
function extendNeck(model, headBone) {
  model.updateMatrixWorld(true)
  const inverse = model.matrixWorld.clone().invert(), H = headBone.getWorldPosition(new THREE.Vector3()).applyMatrix4(inverse)
  const meshes = []
  model.traverse(o => { if (o.isSkinnedMesh && /^skin_(\w+_)?(face|head)(_|$)/.test(o.material.name ?? '')) meshes.push(o) })
  const p = new THREE.Vector3(), keys = [], edges = new Map(), weights = []
  for (const mesh of meshes) {
    const count = mesh.geometry.attributes.position.count, names = mesh.skeleton.bones.map(b => b.name)
    const J = mesh.geometry.attributes.skinIndex, W = mesh.geometry.attributes.skinWeight
    const k = []
    for (let i = 0; i < count; i++) {
      mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse)
      k.push(Math.round(p.x * 5000) + ',' + Math.round(p.y * 5000) + ',' + Math.round(p.z * 5000))
      if (p.y < H.y - .03 && p.y > H.y - .2) {
        const w = [0, 0, 0]
        for (let n = 0; n < 4; n++) {
          const name = names[J.getComponent(i, n)] ?? ''
          w[name === 'neck_01' ? 0 : /^(head|jaw)$/.test(name) ? 2 : 1] += W.getComponent(i, n)
        }
        const sum = w[0] + w[1] + w[2] || 1
        weights.push({ x: p.x, y: p.y, z: p.z, w: w.map(v => v / sum) })
      }
    }
    keys.push(k)
    const index = mesh.geometry.index.array
    for (let t = 0; t < index.length; t += 3) for (let e = 0; e < 3; e++) {
      const a = k[index[t + e]], b = k[index[t + (e + 1) % 3]]
      if (a === b) continue
      const id = a < b ? a + '|' + b : b + '|' + a
      edges.set(id, (edges.get(id) ?? 0) + 1)
    }
  }
  const rim = new Set()
  for (const [id, n] of edges) if (n === 1) for (const k of id.split('|')) rim.add(k)
  const toLocal = new THREE.Matrix3(), d = new THREE.Vector3()
  meshes.forEach((mesh, m) => {
    let geometry = null
    toLocal.setFromMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld).invert())
    for (let i = 0; i < keys[m].length; i++) {
      if (!rim.has(keys[m][i])) continue
      mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse)
      if (p.y > H.y - .092) continue // eyes, nostrils and mouth are open rims too
      geometry ??= movable(mesh.geometry)
      const z = H.z - .012 // about the middle of the neck
      d.set(p.x * -.14, Math.min(-.035, H.y - .19 - p.y), (z - p.z) * .14).applyMatrix3(toLocal)
      const position = geometry.attributes.position
      position.setXYZ(i, position.getX(i) + d.x, position.getY(i) + d.y, position.getZ(i) + d.z)
    }
    if (geometry) mesh.geometry = geometry
  })
  return weights
}

// a copy of the geometry whose positions can be moved: the shipped heads are quantised, and would clip
// Every coat vertex under the new piece (its outer edge less 1 cm) lies 8 mm below its surface, fading over
// 3 cm to nothing at the edge, and there it moves with the new piece. Nothing is cut, and nothing outside the
// footprint is touched, so the shoulders stay whole.
// With lapels on top (Mara), only the coat's neck opening gives way in front.
function press({ worn, inverse, axisZ }, profiles, first, weightAt, lapels) {
  const p = new THREE.Vector3(), delta = new THREE.Vector3(), toLocal = new THREE.Matrix3()
  for (const { mesh, P, under: flesh } of worn) {
    let geometry = null, indices, weights
    toLocal.setFromMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld).invert())
    const slots = mesh.skeleton && ['neck_01', 'spine_03', 'head'].map(name => mesh.skeleton.bones.findIndex(b => b.name === name))
    for (let i = 0; i < P.length / 3; i++) {
      p.fromArray(P, i * 3)
      const z = p.z - axisZ(p.y), r = Math.hypot(p.x, z), theta = Math.atan2(p.x, z)
      const profile = profiles[((Math.round((theta / TAU + .5) * SEG) % SEG) + SEG) % SEG]
      const last = profile.length - 4
      let edge = profile[last][0] - .01
      if (lapels && !flesh) edge = lerp(profile[0][0] + .062, edge, smoothstep(Math.abs(theta), 1, 1.7))
      const f = 1 - smoothstep(r, edge - .03, edge)
      if (f <= 0) continue
      // the nearest point of the outer surface, and how far below it (towards the neck or the body) we are
      let best = 1e9, cr = 0, cy = 0, nr = 0, ny = -1, row = first
      for (let k = first; k < last; k++) {
        const [r0, y0] = profile[k], [r1, y1] = profile[k + 1], dr = r1 - r0, dy = y1 - y0, l = dr * dr + dy * dy
        if (l < 1e-10) continue
        const t = clamp(((r - r0) * dr + (p.y - y0) * dy) / l, 0, 1), qr = r0 + dr * t, qy = y0 + dy * t, d = (r - qr) ** 2 + (p.y - qy) ** 2
        if (d < best) { best = d; cr = qr; cy = qy; nr = dy / Math.sqrt(l); ny = -dr / Math.sqrt(l); row = k }
      }
      const depth = (flesh ? .02 : .008)
      if ((r - cr) * nr + (p.y - cy) * ny >= depth) continue // already well under
      const y = lerp(p.y, Math.min(p.y, cy + ny * depth), f), radius = lerp(r, Math.max(.02, cr + nr * depth), f)
      if (!geometry) {
        geometry = movable(mesh.geometry)
        if (mesh.isSkinnedMesh) {
          const own = geometry.attributes.skinIndex, share = geometry.attributes.skinWeight, n = own.count
          indices = new Uint16Array(n * 4); weights = new Float32Array(n * 4)
          for (let v = 0; v < n; v++) for (let k = 0; k < 4; k++) { indices[v * 4 + k] = own.getComponent(v, k); weights[v * 4 + k] = share.getComponent(v, k) }
          geometry.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4))
          geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4))
        }
      }
      delta.set(radius * Math.sin(theta) - p.x, y - p.y, axisZ(y) + radius * Math.cos(theta) - p.z).applyMatrix3(toLocal)
      const position = geometry.attributes.position
      position.setXYZ(i, position.getX(i) + delta.x, position.getY(i) + delta.y, position.getZ(i) + delta.z)
      if (indices && slots.every(k => k >= 0)) {
        const mix = new Map()
        for (let k = 0; k < 4; k++) mix.set(indices[i * 4 + k], (mix.get(indices[i * 4 + k]) ?? 0) + weights[i * 4 + k] * (1 - f))
        weightAt(radius * Math.sin(theta), y, axisZ(y) + radius * Math.cos(theta), row).forEach((w, k) => mix.set(slots[k], (mix.get(slots[k]) ?? 0) + w * f))
        const top = [...mix].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, e) => a + e[1], 0) || 1
        for (let k = 0; k < 4; k++) { indices[i * 4 + k] = top[k]?.[0] ?? 0; weights[i * 4 + k] = (top[k]?.[1] ?? 0) / sum }
      }
    }
    if (geometry) { geometry.computeBoundingSphere(); mesh.geometry = geometry }
  }
}
// The belt and the top of the coat skirt stood off the body like a hoop. In the rest pose both come in to the
// torso plus about 1 cm, fading to nothing 25 cm down the skirt, and take the torso's skin weights there.
function fitWaist(model, ease = 0) {
  const inverse = model.matrixWorld.clone().invert(), delta = new THREE.Vector3(), toLocal = new THREE.Matrix3()
  const torso = [], belts = [], skirts = []
  const points = o => Array.from({ length: o.geometry.attributes.position.count }, (_, i) => o.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(o.matrixWorld).applyMatrix4(inverse))
  const bonesOf = (o, i) => [0, 1, 2, 3].map(k => [o.skeleton.bones[o.geometry.attributes.skinIndex.getComponent(i, k)].name, o.geometry.attributes.skinWeight.getComponent(i, k)])
  model.traverse(o => {
    if (!o.isSkinnedMesh) return
    if (/^(coat_belt|belt_buckle|suit_belt)$/.test(o.name)) belts.push({ o, P: points(o) })
    else if (o.name === 'coat_skirt') skirts.push({ o, P: points(o) })
    else if (/^outfit/.test(o.name) && !/trousers/.test(o.material.name)) points(o).forEach((v, i) => {
      if (v.y < .7 || v.y > 1.3) return
      const own = bonesOf(o, i), main = own.reduce((a, b) => b[1] > a[1] ? b : a)[0]
      if (!/arm|hand|thumb|index|middle|ring|pinky/.test(main)) torso.push({ v, own })
    })
  })
  if (!torso.length || !(belts.length || skirts.length)) return
  const BINS = SEG, AXIS = .035
  const angle = v => Math.atan2(v.x, v.z - AXIS), radius = v => Math.hypot(v.x, v.z - AXIS)
  const bin = t => ((Math.round(t / TAU * BINS) % BINS) + BINS) % BINS
  // one value per direction: the extreme of the vertices there, holes filled from the neighbours, evened out
  const ring = (list, pick) => {
    const raw = new Array(BINS).fill(null)
    for (const v of list) { const q = bin(angle(v)), r = radius(v); raw[q] = raw[q] === null ? r : pick(raw[q], r) }
    const full = raw.map((r, q) => { for (let d = 0; d < BINS; d++) for (const n of [raw[(q + d) % BINS], raw[(q - d + BINS) % BINS]]) if (n !== null) return n; return 0 })
    return smooth(full, 3)
  }
  const around = y => ring(torso.filter(t => t.v.y > y - .012 && t.v.y < y + .045).map(t => t.v), Math.max) // the torso just above the seam is what shows
  const nearest = v => { let best = 1e9, own = null; for (const t of torso) { const d = t.v.distanceToSquared(v); if (d < best) { best = d; own = t.own } } return own }
  // move each vertex in by pull(v) and give it that much of the torso's skin weights
  const draw = ({ o, P }, pull, share) => {
    const geometry = movable(o.geometry), n = P.length, indices = new Uint16Array(n * 4), weights = new Float32Array(n * 4)
    const slot = new Map(o.skeleton.bones.map((b, k) => [b.name, k]))
    toLocal.setFromMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, o.matrixWorld).invert())
    P.forEach((v, i) => {
      const f = share(v), mix = new Map()
      for (const [name, w] of bonesOf(o, i)) mix.set(slot.get(name), (mix.get(slot.get(name)) ?? 0) + w * (1 - f))
      if (f > 0) for (const [name, w] of nearest(v)) if (slot.has(name)) mix.set(slot.get(name), (mix.get(slot.get(name)) ?? 0) + w * f)
      const top = [...mix].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, e) => a + e[1], 0) || 1
      for (let k = 0; k < 4; k++) { indices[i * 4 + k] = top[k]?.[0] ?? 0; weights[i * 4 + k] = (top[k]?.[1] ?? 0) / sum }
      const r = radius(v), t = angle(v), inward = Math.min(pull(v), Math.max(0, r - .03))
      delta.set(-inward * Math.sin(t), 0, -inward * Math.cos(t)).applyMatrix3(toLocal)
      const position = geometry.attributes.position
      position.setXYZ(i, position.getX(i) + delta.x, position.getY(i) + delta.y, position.getZ(i) + delta.z)
    })
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4))
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4))
    geometry.computeBoundingSphere(); o.geometry = geometry
  }
  const at = (values, v) => values[bin(angle(v))]
  const band = belts.find(b => /belt$/.test(b.o.name) && b.o.name !== 'belt_buckle')
  if (band) {
    const y = band.P.reduce((a, v) => a + v.y, 0) / band.P.length
    const body = around(y + .02), inner = ring(band.P, Math.min)
    const margin = (skirts.length ? .025 : .009) + ease // over a coat skirt it has that to cover as well; a thick coat needs more
    for (const belt of belts) draw(belt, v => Math.max(0, at(inner, v) - at(body, v) - margin), () => 1)
  }
  for (const skirt of skirts) {
    const top = Math.max(...skirt.P.map(v => v.y)), body = around(top), outer = ring(skirt.P.filter(v => v.y > top - .035), Math.max)
    const fade = v => 1 - smoothstep(top - v.y, .08, .25) // whole under the belt, gone 25 cm down
    draw(skirt, v => Math.max(0, at(outer, v) - at(body, v) - .006) * fade(v), fade)
  }
}
// The woven cloth of acting/cloth.js read as hammered clay: its weave and creases at 40 percent, the weave
// tile 2.5 times finer, and the baked folds a little softer.
function calmCloth(model) {
  model.traverse(o => {
    const material = o.isMesh && o.material
    if (!material || !String(material.customProgramCacheKey?.()).startsWith('cloth-1') || material.userData.calmed) return
    material.userData = { ...material.userData, calmed: true }
    material.normalScale?.multiplyScalar(.7)
    const before = material.onBeforeCompile
    material.onBeforeCompile = (shader, renderer) => {
      before.call(material, shader, renderer)
      const { uCloth, uGrain } = shader.uniforms
      if (!uCloth || !uGrain) return
      shader.uniforms.uCloth = { value: new THREE.Vector4(uCloth.value.x, uCloth.value.y, uCloth.value.z * .4, uCloth.value.w * .4) }
      shader.uniforms.uGrain = { value: new THREE.Vector2(uGrain.value.x * 2.5, uGrain.value.y) }
    }
    material.needsUpdate = true
  })
}
function movable(source) {
  const geometry = source.clone(), a = geometry.attributes.position
  if (!(a.array instanceof Float32Array) || a.isInterleavedBufferAttribute) {
    const out = new Float32Array(a.count * 3)
    for (let i = 0; i < a.count; i++) out.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3)
    geometry.setAttribute('position', new THREE.BufferAttribute(out, 3))
  }
  return geometry
}

// round the circle, keeping the seam closed
function smooth(values, passes) {
  let v = values.slice()
  for (let n = 0; n < passes; n++) v = v.map((x, i) => (v[(i + SEG - 1) % SEG] + 2 * x + v[(i + 1) % SEG]) / 4)
  return v
}

// those textures are plain red: keep their light and dark, give them a new colour
const SHIRT = [.082, .070, .057], RED_MEAN = .0694
function dyed(from, colour, tag) {
  const material = from.clone(), tint = colour.map(c => (c / RED_MEAN).toFixed(3)).join(',')
  material.userData = { ...from.userData }
  material.onBeforeCompile = (shader, renderer) => {
    from.onBeforeCompile.call(material, shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
diffuseColor.rgb = dot(diffuseColor.rgb, vec3(.3,.59,.11)) * vec3(${tint});`)
  }
  material.customProgramCacheKey = () => from.customProgramCacheKey() + tag
  return material
}
// Teo's shirt, dungarees and scarf were one red. The shirt is its own piece of the outfit mesh (the second
// largest by vertices), so it gets its own dull grey-brown and the dungarees a quieter red-brown.
function twoCloths(model) {
  const outfits = []
  model.traverse(o => {
    if (o.isSkinnedMesh && o.name === 'outfit') outfits.push(o)
    else if (o.isMesh && /^suit_(sleeves|collar)/.test(o.name)) o.material = dyed(o.material, SHIRT, '-shirt') // the long sleeves
  })
  for (const o of outfits) {
    const source = o.geometry, position = source.attributes.position, index = source.index.array
    const seen = new Map(), parent = new Int32Array(position.count)
    const root = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i }
    for (let i = 0; i < position.count; i++) {
      const key = `${position.getX(i).toFixed(4)},${position.getY(i).toFixed(4)},${position.getZ(i).toFixed(4)}`
      if (!seen.has(key)) seen.set(key, i)
      parent[i] = i
    }
    const weld = i => seen.get(`${position.getX(i).toFixed(4)},${position.getY(i).toFixed(4)},${position.getZ(i).toFixed(4)}`)
    const join = (a, b) => { parent[root(a)] = root(b) }
    for (let i = 0; i < position.count; i++) join(i, weld(i))
    for (let t = 0; t < index.length; t += 3) { join(index[t], index[t + 1]); join(index[t + 1], index[t + 2]) }
    const sizes = new Map()
    for (let i = 0; i < position.count; i++) sizes.set(root(i), (sizes.get(root(i)) ?? 0) + 1)
    const [, shirt] = [...sizes].sort((a, b) => b[1] - a[1])
    if (!shirt || shirt[1] < 400) continue
    const parts = [[], []]
    for (let t = 0; t < index.length; t += 3) parts[root(index[t]) === shirt[0] ? 1 : 0].push(index[t], index[t + 1], index[t + 2])
    const part = list => {
      const geometry = new THREE.BufferGeometry()
      for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute)
      geometry.morphAttributes = source.morphAttributes
      geometry.setIndex(list)
      geometry.computeBoundingSphere()
      return geometry
    }
    const shirtMesh = new THREE.SkinnedMesh(part(parts[1]), dyed(o.material, SHIRT, '-shirt'))
    shirtMesh.name = 'outfit_shirt'
    shirtMesh.position.copy(o.position); shirtMesh.quaternion.copy(o.quaternion); shirtMesh.scale.copy(o.scale)
    shirtMesh.castShadow = o.castShadow; shirtMesh.receiveShadow = o.receiveShadow; shirtMesh.frustumCulled = o.frustumCulled
    o.parent.add(shirtMesh)
    shirtMesh.bind(o.skeleton, o.bindMatrix)
    o.geometry = part(parts[0])
    o.material = dyed(o.material, [.112, .040, .027], '-dungarees')
  }
}

export function fitCollar(model, who) {
  const style = STYLES[who]
  const neck = model.getObjectByName('neck_01'), chest = model.getObjectByName('spine_03'), head = model.getObjectByName('head')
  if (!style || !neck || !chest || !head) return null
  model.traverse(o => { if (o.isMesh && (/^(scarf|jumper_collar)$/.test(o.name) || /^scarf_/.test(o.material.name ?? ''))) o.visible = false })
  model.updateMatrixWorld(true)
  if (globalThis.__scarf !== 'B4') { fitWaist(model, style.belt); calmCloth(model) }
  const body = survey(model, neck, head), { H, N, axisZ } = body
  const skinned = extendNeck(model, head) // after the survey, so the neck is measured as sculpted

  const positions = [], colours = [], cloth = [], indices = [], seams = []
  const base = new THREE.Color(...style.colour)
  const follow = []
  const vertex = (theta, r, y, u, v, colour = base, knit = style.knit, head = 0) => {
    follow.push(head)
    positions.push(r * Math.sin(theta), y, axisZ(y) + r * Math.cos(theta))
    colours.push(colour.r, colour.g, colour.b)
    cloth.push(u, v, knit)
    return positions.length / 3 - 1
  }
  // join rings of SEG + 1 vertices into a sheet; the first and last vertex of a ring are the same place
  const sheet = rings => {
    for (const ring of rings) seams.push([ring[0], ring[SEG]])
    for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i < SEG; i++)
      indices.push(rings[j][i], rings[j + 1][i], rings[j][i + 1], rings[j][i + 1], rings[j + 1][i], rings[j + 1][i + 1])
  }
  const theta = i => (i / SEG - .5) * TAU // 0 is the throat
  const angles = Array.from({ length: SEG }, (_, i) => theta(i))
  const front = t => .5 + .5 * Math.cos(t) // 1 at the throat, 0 at the nape
  const bump = (t, at, width) => Math.exp(-(((t - at) / width) ** 2))

  // ---- the top edge: as designed, never above where the chin comes down to
  const wanted = angles.map(t => H.y - lerp(style.top[1], style.top[0], front(t) ** 1.5) - (style.notch ?? 0) * bump(t, 0, .22))
  // the front of the top edge follows the head a little (below), so it may sit that much above the tipped chin
  const limit = angles.map((t, i) => body.chinLimit[i] - .004 + .008 * front(t) ** 3)
  let height = wanted.map((h, i) => Math.max(Math.min(h, limit[i]), H.y - .165))
  height = smooth(height, 6).map((h, i) => Math.min(h, Math.max(limit[i], H.y - .165)))
  const neckR = smooth(angles.map((t, i) => body.neckRadius(t, height[i] - .005)), 6)

  // ---- the profile at each angle: inner edge in the neck, rolled lip, wall, drape, hem buried in the body
  const LIP = 9, WALL = 8, DRAPE = 12
  const profiles = angles.map((t, i) => {
    const h = height[i], rn = neckR[i], lip = style.lip, points = []
    points.push([rn - .012, h - .036], [rn - .003, h - .017])
    const centre = rn + lerp(-.0012, .0012, front(t)) + lip / 2
    for (let k = 0; k <= LIP; k++) {
      const a = Math.PI * (1 - k / LIP)
      points.push([centre + Math.cos(a) * lip / 2, h - lip / 2 + Math.sin(a) * lip / 2])
    }
    let r = centre + lip / 2
    const bottom = h - lip / 2 - style.wall
    for (let k = 1; k <= WALL; k++) {
      const s = k / WALL, y = lerp(h - lip / 2, bottom, s)
      const roll = (style.roll ?? 0) * Math.sin(Math.PI * clamp(s / .72, 0, 1)) - (style.roll ?? 0) * .2 * bump(s, .82, .12)
      points.push([Math.max(centre + lip / 2 + s * s * .006 + roll, Math.min(body.skinRadius(t, y) + .003, rn + .02)), y])
      r = points.at(-1)[0]
    }
    const side = Math.abs(Math.sin(t)) ** 1.5
    let reach = lerp(Math.cos(t) > 0 ? style.out[0] : style.out[2], style.out[1], side) + (style.point ?? 0) * bump(t, .12, .42)
    reach = Math.max(reach, r + .025)
    let y = bottom
    for (let k = 1; k <= DRAPE; k++) {
      const s = k / DRAPE, rr = lerp(r, reach, s)
      // over whatever is under it, and always going down and out
      const onBody = body.surface(t, rr) + .009 + .004 * s
      const fall = lerp(bottom, body.surface(t, reach) + .012, Math.pow(s, .8))
      y = Math.min(y - .0012, Math.max(onBody, Math.min(fall, y)))
      points.push([rr, y])
    }
    points.push([reach + .004, y - .007], [reach - .004, y - .02], [reach - .025, y - .045])
    return points
  })
  // Mara's scarf runs under her lapels: in front it sinks below them, so their own clean edge is the border
  if (style.wraps) profiles.forEach((p, i) => { const fore = 1 - smoothstep(Math.abs(theta(i)), 1, 1.7); for (let j = 3 + LIP + WALL; j < p.length; j++) p[j][1] -= .016 * fore * smoothstep(p[j][0], neckR[i] + .03, neckR[i] + .055) })
  // even out spikes left by torn geometry underneath
  const rows = profiles[0].length
  for (let j = 2; j < rows; j++) {
    const rs = smooth(profiles.map(p => p[j][0]), 3), ys = smooth(profiles.map(p => p[j][1]), j > LIP + 2 ? 14 : 1)
    profiles.forEach((p, i) => { p[j] = [rs[i], ys[i]] })
  }
  const folds = style.folds
  const ripple = (t, s) => Math.sin(t * 5 + 1.3 + s * 7) * .55 + Math.sin(t * 11 - s * 15 + .7) * .3 + Math.sin(t * 3 + s * 23) * .35
  // how much a row moves with the neck skin beside it: all of it at the top edge, none on the drape
  const hugs = j => 1 - smoothstep(j, LIP + 4, LIP + 3 + WALL)
  // darker where the lip meets the neck; woven bands near the hem of the shawl
  const dark = base.clone().multiplyScalar(.45), band = base.clone().multiplyScalar(.5)
  const shade = j => j < 4 ? dark : style.bands && (j === rows - 8 || j === rows - 11 || j === rows - 12) ? band : base
  const rings = []
  const lengths = angles.map(() => 0)
  for (let j = 0; j < rows; j++) {
    const s = j / (rows - 1), envelope = smoothstep(s, .22, .45) * (1 - smoothstep(s, .86, 1))
    const ring = []
    for (let i = 0; i <= SEG; i++) {
      const q = i % SEG, t = theta(i), p = profiles[q]
      if (j && i < SEG) lengths[q] += Math.hypot(p[j][0] - p[j - 1][0], p[j][1] - p[j - 1][1])
      const w = ripple(theta(q), s) * folds * envelope * (1 - .85 * bump(theta(q), 0, .45)) // no dimple under the chin
      const off = (style.lift ?? 0) * smoothstep(j, LIP + 3, LIP + 7)
      ring.push(vertex(t, p[j][0] + w + off, p[j][1] + w * .6 + off, i / SEG, lengths[q], shade(j), style.knit, hugs(j)))
    }
    rings.push(ring)
  }
  sheet(rings)

  // ---- Mara's scarf: twice round the neck
  if (style.wraps) {
    const TUBE = 16
    for (let wrap = 0; wrap < 2; wrap++) {
      const phase = wrap * 2.4, turns = []
      for (let j = 0; j <= TUBE; j++) {
        const a = j / TUBE * TAU, ring = []
        for (let i = 0; i <= SEG; i++) {
          const q = i % SEG, t = theta(q)
          const lift = .009 * Math.sin(t + phase) * (wrap ? -1 : 1)
          let y = height[q] - .012 - wrap * .024 + lift
          y = Math.min(y, limit[q] - .012)
          const inner = Math.max(neckR[q], Math.min(body.skinRadius(t, y), neckR[q] + .012))
          const thick = .0125 + wrap * .002 + .002 * Math.sin(t * 4 + phase) + .0012 * Math.sin(t * 9 - phase)
          const centre = inner + thick - .002 + wrap * .006
          const crease = .0022 * Math.sin(a * 3 + t * 6 + phase) + .0012 * Math.sin(a * 5 - t * 11)
          ring.push(vertex(theta(i), centre + Math.cos(a) * (thick * .85 + crease), y + Math.sin(a) * (thick * 1.25 + crease), i / SEG, a * .016 + wrap * .3, base, style.knit, wrap ? .45 : .85))
        }
        turns.push(ring)
      }
      sheet(turns)
    }
  }

  // ---- Ines's buttons, down a placket just off the middle
  if (style.buttons) {
    const horn = new THREE.Color(.16, .105, .045), dome = new THREE.SphereGeometry(.0062, 12, 8), dp = dome.attributes.position
    const q = Math.round((.11 / TAU + .5) * SEG), p = profiles[q], t = theta(q)
    for (const j of [LIP + 5, LIP + 2 + WALL, LIP + 6 + WALL]) {
      const [r, y] = p[j], start = positions.length / 3
      for (let v = 0; v < dp.count; v++) {
        const x = dp.getX(v), yy = dp.getY(v), z = dp.getZ(v) * .5
        vertex(t + x / r, r + z + .0035 + (style.lift ?? 0), y + yy + (style.lift ?? 0), .5, 0, horn, 1)
      }
      for (const n of dome.index.array) indices.push(start + n)
    }
    dome.dispose()
  }

  // ---- skin it: the top rides the neck, the rest stays on the upper chest
  const count = positions.length / 3, skinIndex = new Uint16Array(count * 4), skinWeight = new Float32Array(count * 4)
  const weightAt = (x, y, z, h) => {
    const own = .75 * smoothstep(y, N.y - .035, N.y + .045)
    let w = [own, 1 - own, 0]
    if (h > 0) {
      let best = 1e9, near = null
      for (const v of skinned) {
        const d = (v.x - x) ** 2 + (v.y - y) ** 2 + (v.z - z) ** 2
        if (d < best) { best = d; near = v.w }
      }
      if (near) w = w.map((a, k) => lerp(a, near[k], h))
    }
    return w
  }
  for (let i = 0; i < count; i++) {
    skinIndex.set([0, 1, 2, 0], i * 4)
    skinWeight.set([...weightAt(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2], follow[i] ?? 0), 0], i * 4)
  }
  // the clothes underneath give way to the new piece
  press(body, profiles, 2 + (LIP >> 1), (x, y, z, row) => weightAt(x, y, z, hugs(row)), style.wraps)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3))
  geometry.setAttribute('aCloth', new THREE.Float32BufferAttribute(cloth, 3))
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4))
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const normal = geometry.attributes.normal, n = new THREE.Vector3(), m = new THREE.Vector3()
  for (const [a, b] of seams) {
    n.fromBufferAttribute(normal, a).add(m.fromBufferAttribute(normal, b)).normalize()
    normal.setXYZ(a, n.x, n.y, n.z); normal.setXYZ(b, n.x, n.y, n.z)
  }

  const mesh = new THREE.SkinnedMesh(geometry, material())
  mesh.name = 'collar_fit'
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  model.add(mesh)
  model.updateMatrixWorld(true)
  const bones = [neck, chest, head], inverses = bones.map(bone => bone.matrixWorld.clone().invert())
  mesh.bind(new THREE.Skeleton(bones, inverses), mesh.matrixWorld.clone())
  if (who === 'teo') twoCloths(model)
  mesh.userData.edge = { front: height[SEG / 2], back: height[0] } // model space; skin.js shades the neck above it
  return mesh
}
