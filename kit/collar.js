// One closed piece of neck clothing per person, fitted at load to whatever body and head are there.
// fitCollar(model, who) adds one SkinnedMesh (neck + upper chest, front of the top edge partly on the head) and hides the old scarf and collar.
// Call it in the bind pose. createFace (skin.js) does.
import * as THREE from 'three'

const TAU = Math.PI * 2, SEG = 96, UP_TILT = THREE.MathUtils.degToRad(25)
const { clamp, smoothstep, lerp } = THREE.MathUtils

// heights are metres below the head bone, at front / back; `out` is how far the piece reaches, front / side / back
const STYLES = {
  sil: { colour: [.020, .052, .032], knit: 0, top: [.108, .066], lip: .015, wall: .042, out: [.125, .125, .115], folds: .0015, roll: .0042 },
  mara: { colour: [.055, .075, .095], knit: 2, top: [.122, .085], lip: .006, wall: .03, out: [.13, .135, .12], folds: .003, wraps: true },
  teo: { colour: [.155, .014, .011], knit: 0, top: [.112, .072], lip: .012, wall: .03, out: [.125, .13, .118], folds: .0018, roll: .003 },
  ines: { colour: [.010, .017, .045], knit: 1, top: [.108, .062], lip: .005, wall: .05, out: [.135, .135, .12], folds: .001, notch: .016, buttons: true },
  oda: { colour: [.078, .074, .070], knit: 2, top: [.125, .082], lip: .014, wall: .028, out: [.18, .195, .175], folds: .0055, point: .025 }
}
const SKIP = /hair|brow|lash|eye|teeth|tooth|tongue|mouth|scarf|jumper_collar|shoe|boot|trousers|pencil|lead|wood|skirt|collar_fit/i

// ---- one material for all of them: knit, felt or twill in the fragment shader
let shared
function material() {
  if (shared) return shared
  const m = new THREE.MeshStandardMaterial({ name: 'collar_fit', vertexColors: true, roughness: .93, metalness: 0, side: THREE.DoubleSide, envMapIntensity: .25 })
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
  if (c.z < .5) { float rib = abs(sin(c.x*3.14159265*92.)); float st = abs(sin((p.y*3.14159265)/.0042 + rib*1.6)); h = rib*.75 + st*.25; }
  else if (c.z < 1.5) h = cNoise(p*900.)*.55 + cNoise(p*2400.)*.25;
  else h = .5 + .5*sin((p.x + p.y*1.3)*2300. + 6.*cNoise(p*300.))*(.12 + .22*cNoise(p*700.)) + .34*(cNoise(p*1300.) - .5);
  return mix(.5, h, fade);
}
` + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
float ch = cHeight(vCloth);
{ vec2 p = vec2(vCloth.x*.46, vCloth.y);
  float heather = cNoise(p*650.), worn = cNoise(p*38.), stain = cNoise(p*11.);
  diffuseColor.rgb *= (.74 + .52*ch) * (.82 + .36*heather) * (.88 + .24*stain);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.3,.59,.11)))*1.5 + .008, smoothstep(.62,.85,worn)*.3); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
  float hx = dFdx(ch)*.0011, hy = dFdy(ch)*.0011;
  vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
  float det = dot(dpx, r1);
  normal = normalize(abs(det)*normal - sign(det)*(hx*r1 + hy*r2)); }`)
  }
  m.customProgramCacheKey = () => 'collar-1'
  return (shared = m)
}

// ---- where the body is, round the neck: polar bins about the line from the neck bone to the head bone
function survey(model, neck, head) {
  const inverse = model.matrixWorld.clone().invert(), at = bone => bone.getWorldPosition(new THREE.Vector3()).applyMatrix4(inverse)
  const N = at(neck), H = at(head)
  const axisZ = y => lerp(N.z, H.z, clamp((y - N.y) / (H.y - N.y), 0, 1))
  const BINS = 72, DY = .005, DR = .005, Y0 = H.y - .34, NY = 72, NR = 56
  const skin = new Float32Array(BINS * NY), cloth = new Float32Array(BINS * NY), top = new Float32Array(BINS * NR).fill(-1)
  const chin = [], worn = [] // worn: the clothes, whose own raised collars get tucked under the new piece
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

// The coats and jumpers keep their torn, raised necklines; pressed down here so they lie under the new piece.
// Vertices only move, so no new holes open.
function tuck({ worn, inverse, axisZ }, profiles, from) {
  const p = new THREE.Vector3(), down = new THREE.Vector3(), toLocal = new THREE.Matrix3()
  for (const { mesh, P, under: flesh } of worn) {
    let moved = null
    toLocal.setFromMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld).invert())
    for (let i = 0; i < P.length / 3; i++) {
      p.fromArray(P, i * 3)
      const z = p.z - axisZ(p.y), r = Math.hypot(p.x, z)
      const profile = profiles[((Math.round((Math.atan2(p.x, z) / TAU + .5) * SEG) % SEG) + SEG) % SEG]
      const drape = profile.slice(from, -3), reach = drape.at(-1)[0]
      if (r > reach + (flesh ? .06 : .025)) continue
      // the height of the new piece at this distance out
      let under = drape[0][1]
      for (let k = 1; k < drape.length; k++) if (r > drape[k - 1][0]) {
        const [r0, y0] = drape[k - 1], [r1, y1] = drape[k]
        under = lerp(y0, y1, clamp((r - r0) / Math.max(1e-5, r1 - r0), 0, 1))
      }
      const drop = p.y - (under - (flesh ? .032 : .012)) // skin stays well under the cloth that covered it
      if (drop <= 0) continue
      moved ??= mesh.geometry.clone()
      down.set(0, -drop, 0).applyMatrix3(toLocal)
      const position = moved.attributes.position
      position.setXYZ(i, position.getX(i) + down.x, position.getY(i) + down.y, position.getZ(i) + down.z)
    }
    if (moved) { moved.computeBoundingSphere(); mesh.geometry = moved }
  }
}

// round the circle, keeping the seam closed
function smooth(values, passes) {
  let v = values.slice()
  for (let n = 0; n < passes; n++) v = v.map((x, i) => (v[(i + SEG - 1) % SEG] + 2 * x + v[(i + 1) % SEG]) / 4)
  return v
}

export function fitCollar(model, who) {
  const style = STYLES[who]
  const neck = model.getObjectByName('neck_01'), chest = model.getObjectByName('spine_03'), head = model.getObjectByName('head')
  if (!style || !neck || !chest || !head) return null
  model.traverse(o => { if (o.isMesh && (/^(scarf|jumper_collar)$/.test(o.name) || /^scarf_/.test(o.material.name ?? ''))) o.visible = false })
  model.updateMatrixWorld(true)
  const body = survey(model, neck, head), { H, N, axisZ } = body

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
  const limit = angles.map((t, i) => body.chinLimit[i] - .006 + .016 * front(t) ** 3)
  let height = wanted.map((h, i) => Math.max(Math.min(h, limit[i]), H.y - .165))
  height = smooth(height, 6).map((h, i) => Math.min(h, Math.max(limit[i], H.y - .165)))
  const neckR = smooth(angles.map((t, i) => Math.max(body.neckRadius(t, height[i] - .006), body.neckRadius(t, height[i] - .022))), 6)

  // ---- the profile at each angle: inner edge in the neck, rolled lip, wall, drape, hem buried in the body
  const LIP = 9, WALL = 8, DRAPE = 12
  const profiles = angles.map((t, i) => {
    const h = height[i], rn = neckR[i], lip = style.lip, points = []
    points.push([rn - .012, h - .036], [rn - .003, h - .017])
    const centre = rn + .002 + lip / 2
    for (let k = 0; k <= LIP; k++) {
      const a = Math.PI * (1 - k / LIP)
      points.push([centre + Math.cos(a) * lip / 2, h - lip / 2 + Math.sin(a) * lip / 2])
    }
    let r = centre + lip / 2
    const bottom = h - lip / 2 - style.wall
    for (let k = 1; k <= WALL; k++) {
      const s = k / WALL, y = lerp(h - lip / 2, bottom, s)
      const roll = (style.roll ?? 0) * Math.sin(Math.PI * clamp(s / .72, 0, 1)) - (style.roll ?? 0) * .2 * bump(s, .82, .12)
      const covered = Math.max(body.clothRadius(t, y), body.skinRadius(t, y))
      points.push([Math.max(centre + lip / 2 + s * s * .008 + roll, Math.min(covered + .005, rn + .045)), y])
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
  // even out spikes left by torn geometry underneath
  const rows = profiles[0].length
  for (let j = 2; j < rows; j++) {
    const rs = smooth(profiles.map(p => p[j][0]), 3), ys = smooth(profiles.map(p => p[j][1]), j > LIP + 2 ? 14 : 1)
    profiles.forEach((p, i) => { p[j] = [rs[i], ys[i]] })
  }
  const folds = style.folds
  const ripple = (t, s) => Math.sin(t * 5 + 1.3 + s * 7) * .55 + Math.sin(t * 11 - s * 15 + .7) * .3 + Math.sin(t * 3 + s * 23) * .35
  // how much of the head's turn a point takes: most at the front of the top edge
  const yields = (t, j) => .6 * front(t) ** 3 * (1 - smoothstep(j, LIP + 2, LIP + 2 + WALL))
  const rings = []
  const lengths = angles.map(() => 0)
  for (let j = 0; j < rows; j++) {
    const s = j / (rows - 1), envelope = smoothstep(s, .22, .45) * (1 - smoothstep(s, .86, 1))
    const ring = []
    for (let i = 0; i <= SEG; i++) {
      const q = i % SEG, t = theta(i), p = profiles[q]
      if (j && i < SEG) lengths[q] += Math.hypot(p[j][0] - p[j - 1][0], p[j][1] - p[j - 1][1])
      const w = ripple(theta(q), s) * folds * envelope
      ring.push(vertex(t, p[j][0] + w, p[j][1] + w * .6, i / SEG, lengths[q], base, style.knit, yields(t, j)))
    }
    rings.push(ring)
  }
  sheet(rings)

  tuck(body, profiles, LIP + 2 + WALL)

  // ---- Mara's scarf: twice round the neck, with one end left to hang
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
          const inner = Math.max(neckR[q], Math.min(body.clothRadius(t, y), .09))
          const thick = .0125 + wrap * .002 + .002 * Math.sin(t * 4 + phase) + .0012 * Math.sin(t * 9 - phase)
          const centre = inner + thick - .002 + wrap * .006
          const crease = .0022 * Math.sin(a * 3 + t * 6 + phase) + .0012 * Math.sin(a * 5 - t * 11)
          ring.push(vertex(theta(i), centre + Math.cos(a) * (thick * .85 + crease), y + Math.sin(a) * (thick * 1.25 + crease), i / SEG, a * .016 + wrap * .3, base, style.knit, (wrap ? .2 : .55) * front(t) ** 3))
        }
        turns.push(ring)
      }
      sheet(turns)
    }
    // the end: a flat band from under the lower wrap down the chest, a little to one side
    const LONG = 18, AROUND = 14, start = .55
    const band = []
    for (let k = 0; k <= LONG; k++) {
      const s = k / LONG, t = start - s * .16, q = Math.round((t / TAU + .5) * SEG) % SEG
      const r = lerp(neckR[q] + .022, .165, s), y0 = height[q] - .04
      const y = k ? Math.min(y0 - s * .2, body.surface(t, r) + .02) : y0
      band.push({ t, r, y: Math.min(y, k ? band[k - 1].y - .004 : y) })
    }
    const along = []
    band.forEach((p, k) => {
      const s = k / LONG, ring = []
      for (let i = 0; i <= AROUND; i++) {
        const a = i / AROUND * TAU, width = .03 * (1 - .12 * Math.sin(s * 9)) * (k === LONG ? .9 : 1), deep = k === LONG || !k ? .002 : .007
        const across = Math.cos(a) * width, out = Math.sin(a) * deep + .0025 * Math.sin(Math.cos(a) * 5 + s * 4)
        ring.push(vertex(p.t + across / Math.max(p.r, .07), p.r + out + .012, p.y + out * .5, i / AROUND * .14, s * .24))
      }
      along.push(ring)
    })
    for (let j = 0; j + 1 < along.length; j++) for (let i = 0; i < AROUND; i++)
      indices.push(along[j][i], along[j + 1][i], along[j][i + 1], along[j][i + 1], along[j + 1][i], along[j + 1][i + 1])
  }

  // ---- Ines's buttons, down a placket just off the middle
  if (style.buttons) {
    const horn = new THREE.Color(.16, .105, .045), dome = new THREE.SphereGeometry(.0062, 12, 8), dp = dome.attributes.position
    const q = Math.round((.11 / TAU + .5) * SEG), p = profiles[q], t = theta(q)
    for (const j of [LIP + 5, LIP + 2 + WALL, LIP + 6 + WALL]) {
      const [r, y] = p[j], start = positions.length / 3
      for (let v = 0; v < dp.count; v++) {
        const x = dp.getX(v), yy = dp.getY(v), z = dp.getZ(v) * .5
        vertex(t + x / r, r + z + .0035, y + yy, .5, 0, horn, 1)
      }
      for (const n of dome.index.array) indices.push(start + n)
    }
    dome.dispose()
  }

  // ---- skin it: the top rides the neck, the rest stays on the upper chest
  const count = positions.length / 3, skinIndex = new Uint16Array(count * 4), skinWeight = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    const h = follow[i] ?? 0, w = (1 - h) * .75 * smoothstep(positions[i * 3 + 1], N.y - .035, N.y + .045)
    skinIndex.set([0, 1, 2, 0], i * 4)
    skinWeight.set([w, 1 - w - h, h, 0], i * 4)
  }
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
  return mesh
}
