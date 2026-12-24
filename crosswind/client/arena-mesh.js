import * as THREE from 'three'
import { makeSurfaces, groundOcclusion } from './arena-surfaces.js'
import { northern } from './scenery-mesh.js'

// The architecture is static. Batch the many mouldings and boards into one
// indexed mesh per material instead of submitting thousands of little meshes.
export function district(low, maps = makeSurfaces(low), occlusion = groundOcclusion) {
  const batches = new Map()
  const tones = new Map()
  function quad(kind, colour, a, b, c, d, uv = null) {
    let batch = batches.get(kind)
    if (!batch) {
      batch = { positions: [], normals: [], colours: [], indices: [], uvs: [] }
      batches.set(kind, batch)
    }
    const lit = kind === 'graphics' || kind === 'glow' || kind === 'lightPool' || kind === 'weather' || kind === 'grime'
    const key = colour + (lit ? 'k' : '')
    let tone = tones.get(key)
    if (!tone) {
      tone = new THREE.Color(colour)
      // Painted boards and lamps keep their own colour.
      if (!lit) northern(tone)
      tones.set(key, tone)
    }
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
    const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const inv = 1 / Math.hypot(nx, ny, nz)
    if (!Number.isFinite(inv)) return
    nx *= inv
    ny *= inv
    nz *= inv
    const scale = kind === 'timber' || kind === 'metal' || kind === 'fitting' ? .5 : .25
    const flat = Math.abs(ny) > .7
    const side = Math.abs(nx) > Math.abs(nz)
    const i = batch.positions.length / 3
    batch.indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
    let j = 0
    for (const [x, y, z] of [a, b, c, d]) {
      const ao = (flat || y >= .84 ? 1 : .61 + y * .46) * (ny < -.6 ? .72 : 1)
      batch.positions.push(x, y, z)
      batch.normals.push(nx, ny, nz)
      batch.colours.push(tone.r * ao, tone.g * ao, tone.b * ao)
      if (uv) batch.uvs.push(uv[j++], uv[j++])
      else batch.uvs.push((side && !flat ? -z : x) * scale, (flat ? -z : y) * scale)
    }
  }

  // A local frame runs rightwards along a facade, up, then outwards.
  function frame(x, z, nx = 0, nz = 1) {
    const p = (u, y, v) => [x + u * nz + v * nx, y, z - u * nx + v * nz]
    function solid(u, y, v, w, h, depth, color, kind = 'flat') {
      const left = u - w * .5, right = u + w * .5
      const bottom = y - h * .5, top = y + h * .5
      const front = v + depth * .5, back = v - depth * .5
      const a = p(left, bottom, front), b = p(right, bottom, front)
      const c = p(right, top, front), d = p(left, top, front)
      const e = p(left, bottom, back), f = p(right, bottom, back)
      const g = p(right, top, back), k = p(left, top, back)
      quad(kind, color, a, b, c, d)
      quad(kind, color, f, e, k, g)
      quad(kind, color, e, a, d, k)
      quad(kind, color, b, f, g, c)
      quad(kind, color, d, c, g, k)
      if (bottom > .012) quad(kind, color, e, f, b, a)
    }
    function face(u, y, v, w, h, color, kind = 'flat', uv = null) {
      const l = u - w / 2, r = u + w / 2, lo = y - h / 2, hi = y + h / 2
      quad(kind, color, p(l, lo, v), p(r, lo, v), p(r, hi, v), p(l, hi, v), uv)
    }
    function top(u, y, v, w, depth, color, kind = 'flat', uv = null) {
      const l = u - w / 2, r = u + w / 2, lo = v - depth / 2, hi = v + depth / 2
      quad(kind, color, p(l, y, hi), p(r, y, hi), p(r, y, lo), p(l, y, lo), uv)
    }
    return { p, solid, face, top, quad }
  }
  function build(atlas, grime) {
    const group = new THREE.Group()
    group.name = 'Cape Solis / built environment'
    for (const [name, data] of batches) {
      const geo = new THREE.BufferGeometry()
      const set = (key, source, size) => geo.setAttribute(key, new THREE.Float32BufferAttribute(source, size))
      set('position', data.positions, 3)
      set('normal', data.normals, 3)
      set('uv', data.uvs, 2)
      set('color', data.colours, 3)
      geo.setIndex(data.indices)
      const overlay = name === 'weather' || name === 'lightPool' || name === 'grime'
      const paint = new THREE.MeshStandardMaterial({
        vertexColors: true,
        // Dawn damp: the quay holds a film of water.
        roughness: name === 'metal' || name === 'fitting' ? .5 : name === 'paving' ? .5 : name === 'rail' ? .3 : .9,
        metalness: name === 'metal' || name === 'fitting' ? .23 : name === 'rail' ? .85 : 0,
        map: name === 'grime' ? grime : name === 'graphics' || overlay ? atlas : maps[name === 'fitting' ? 'metal' : name] || null,
        transparent: overlay,
        depthWrite: !overlay,
        alphaTest: name === 'graphics' ? .42 : 0
      })
      if (name === 'paving') {
        const lightUV = []
        for (let n = 0; n < data.positions.length; n += 3) {
          lightUV.push((data.positions[n] + 38) / 76, (38 - data.positions[n + 2]) / 76)
        }
        set('uv1', lightUV, 2)
        paint.aoMap = occlusion()
      }
      if (name === 'lightPool') {
        paint.emissive.set(0xffc87c)
        paint.emissiveIntensity = .44
        paint.blending = THREE.AdditiveBlending
      }
      if (name === 'glow') {
        paint.emissive.set(0xffdaa1)
        paint.emissiveIntensity = 1.7
        // A pane painted dark burns low (the lanterns by day); everything paler burns in full.
        paint.onBeforeCompile = shader => {
          shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
            '#include <emissivemap_fragment>\n totalEmissiveRadiance *= min(1., vColor.r * 1.3);')
        }
        paint.customProgramCacheKey = () => 'solis-glow'
      }
      const mesh = new THREE.Mesh(geo, paint)
      mesh.name = 'Solis / ' + name
      mesh.castShadow = !overlay && !['paving', 'graphics', 'glow', 'flags', 'gutter', 'rail', 'fitting'].includes(name)
      if (name === 'grime') mesh.renderOrder = -1
      mesh.receiveShadow = true
      group.add(mesh)
    }
    batches.clear()
    return group
  }
  return { frame, build }
}
