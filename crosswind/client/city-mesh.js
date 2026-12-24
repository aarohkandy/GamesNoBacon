import * as THREE from 'three'

// A static masonry batch projects the scans in world metres. Architectural
// sections use local coordinates (along the wall, elevation, out to street).
export function masonryBatch(metres, dynamic = false) {
  let extra = false
  const batches = new Map()
  const colours = new Map()

  function quad(material, tint, a, b, c, d, uv = null, shade = null) {
    const x1 = b[0] - a[0], y1 = b[1] - a[1], z1 = b[2] - a[2]
    const x2 = d[0] - a[0], y2 = d[1] - a[1], z2 = d[2] - a[2]
    let nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2
    const length = Math.hypot(nx, ny, nz)
    if (length < 1e-8) return
    nx /= length
    ny /= length
    nz /= length
    if (!batches.has(material)) {
      batches.set(material, { pos: [], nor: [], col: [], uv: [], idx: [], extras: [] })
    }
    // One colour, or one for each corner where light falls across the piece.
    const hexes = Array.isArray(tint) ? tint : [tint, tint, tint, tint]
    for (const hex of hexes) if (!colours.has(hex)) colours.set(hex, new THREE.Color(hex))
    const data = batches.get(material)
    const base = data.pos.length / 3
    const indices = extra ? data.extras : data.idx
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
    const k = 1 / (metres[material] || 2)
    const alongZ = Math.abs(nx) > Math.abs(nz)
    const horizontal = Math.abs(ny) > .7
    const sky = ny < -.3 ? .52 : 1
    let i = 0
    for (const [x,y,z] of [a,b,c,d]) {
      const foot = y < .48 && !horizontal ? Math.max(.38, .38 + y * 1.29) : 1
      const brightness = (shade ? shade[i] : 1) * foot * sky
      const color = colours.get(hexes[i])
      data.pos.push(x, y, z)
      data.nor.push(nx, ny, nz)
      data.col.push(color.r * brightness, color.g * brightness, color.b * brightness)
      if (uv) data.uv.push(uv[2*i], uv[2*i+1])
      else data.uv.push((alongZ && !horizontal ? -z : x) * k, (horizontal ? -z : y) * k)
      i++
    }
  }

  // Record small fittings after all essential surfaces in the same index
  // buffer. Changing preset only adjusts drawRange and never rebuilds the map.
  function detail(draw) {
    const previous=extra
    if (dynamic) extra=true
    try {
      draw()
    } finally {
      extra=previous
    }
  }

  function frame(x, z, nx = 0, nz = 1) {
    const pt = (u, y, v) => [x + u*nz + v*nx, y, z - u*nx + v*nz]
    function plane(u, y, v, w, h, tint, mat, uv = null, ao = null) {
      if (w < .001 || h < .001) return
      const x0 = u-w/2, x1 = u+w/2, y0 = y-h/2, y1 = y+h/2
      quad(mat, tint, pt(x0,y0,v), pt(x1,y0,v), pt(x1,y1,v), pt(x0,y1,v), uv, ao)
    }
    function horizontal(u, y, v, w, d, tint, mat, up = true, uv = null) {
      const l = u-w/2, r = u+w/2, f = v+(up ? d : -d)/2, b = 2*v-f
      quad(mat, tint, pt(l,y,f), pt(r,y,f), pt(r,y,b), pt(l,y,b), uv)
    }
    // front is the exposed face; the back is open wherever it meets a wall.
    function relief(u, y, front, w, h, depth, tint, mat, back = false) {
      if (w < .0001 || h < .0001 || depth < .0001) return
      const x0 = u-w/2, x1 = u+w/2, y0 = y-h/2, y1 = y+h/2, v = front-depth
      const a = pt(x0,y0,front), b = pt(x1,y0,front), c = pt(x1,y1,front), d = pt(x0,y1,front)
      const e = pt(x0,y0,v), f = pt(x1,y0,v), g = pt(x1,y1,v), k = pt(x0,y1,v)
      const previous = extra
      if (dynamic && y0>3.95 && w<.18 && h<.45) extra=true
      quad(mat,tint,a,b,c,d)
      // Thin frame returns fall below a pixel in the low preset. Their front
      // faces stay intact, as do deep sills, doorways and closed solid walls.
      if (dynamic && !back && (depth<.119 || (y0>3.95 && depth<.25))) extra=true
      quad(mat,tint,e,a,d,k,null,[.7,1,1,.7])
      quad(mat,tint,b,f,g,c,null,[1,.7,.7,1])
      quad(mat,tint,d,c,g,k)
      if (y0 > .04) quad(mat,tint,e,f,b,a)
      if (back) quad(mat,tint,f,e,k,g)
      extra=previous
    }
    function beam(a, b, r, colour, mat, sides = 5) {
      const start = new THREE.Vector3(...pt(a[0],a[1],a[2]))
      const end = new THREE.Vector3(...pt(b[0],b[1],b[2]))
      const axis = end.clone().sub(start)
      if (axis.lengthSq() < 1e-9) return
      axis.normalize()
      const basis = Math.abs(axis.y) < .98 ? new THREE.Vector3(0,1,0) : new THREE.Vector3(0,0,1)
      const s = new THREE.Vector3().crossVectors(axis,basis).normalize()
      const t = new THREE.Vector3().crossVectors(axis,s)
      let lastS, lastE
      const previous=extra
      if (dynamic && r<.025 && a[1]>3.9) extra=true
      for (let i = 0; i <= sides; ++i) {
        const f = i * 2 * Math.PI / sides
        const off = s.clone().multiplyScalar(Math.cos(f)*r).addScaledVector(t,Math.sin(f)*r)
        const nextS = start.clone().add(off).toArray()
        const nextE = end.clone().add(off).toArray()
        if (i > 0) quad(mat,colour,lastS,nextS,nextE,lastE)
        lastS = nextS
        lastE = nextE
      }
      extra=previous
    }
    function child(u, v, angle = 0) {
      const [xx,,zz] = pt(u,0,v)
      return frame(xx,zz,nx * Math.cos(angle) + nz * Math.sin(angle),nz * Math.cos(angle) - nx * Math.sin(angle))
    }
    return { pt, plane, horizontal, relief, beam, child, quad, detail, x, z, nx, nz }
  }

  function finish(materials) {
    const group = new THREE.Group()
    group.name = 'Blackwater / architecture'
    for (const [name, data] of batches) {
      const geo = new THREE.BufferGeometry()
      if (dynamic) {
        geo.userData.essential = data.idx.length
        for (const index of data.extras) data.idx.push(index)
      }
      geo.setIndex(data.idx)
      for (const [key, array, size] of /** @type {Array<[string, number[], number]>} */ ([
        ['position',data.pos,3], ['normal',data.nor,3], ['color',data.col,3], ['uv',data.uv,2]
      ])) geo.setAttribute(key, new THREE.Float32BufferAttribute(array, size))
      if (!materials[name]) throw new Error('Missing city material ' + name)
      const mesh = new THREE.Mesh(geo, materials[name])
      mesh.name = 'Blackwater / ' + name
      mesh.castShadow = !['stain','sign','light','pane','glass','fixture','pool'].includes(name)
      mesh.receiveShadow = true
      group.add(mesh)
      batches.delete(name)
    }
    return group
  }
  return { frame, finish }
}

export const compass = [[0,1], [1,0], [0,-1], [-1,0]]
export function walls(b, frame, decorate) {
  for (const [nx,nz] of compass) {
    const width = nx ? b.d : b.w
    const x = b.x + nx * b.w / 2, z = b.z + nz * b.d / 2
    decorate(frame(x,z,nx,nz), width)
  }
}
