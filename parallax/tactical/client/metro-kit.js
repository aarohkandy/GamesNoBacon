import * as THREE from 'three'

// Local architecture coordinates: u across the shop face, y up, v toward the street.
// Every rigid detail is merged into a material batch, including curved profiles.
export function streetscape(low) {
  const batches = new Map()
  const colors = new Map()
  function quad(surface, color, a, b, c, d, uv = null) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
    const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const length = Math.hypot(nx, ny, nz)
    if (length < .000001) return
    let data = batches.get(surface)
    if (!data) {
      data = {p:[], n:[], c:[], t:[], i:[]}
      batches.set(surface, data)
    }
    if (!colors.has(color)) colors.set(color, new THREE.Color(color))
    const tint = colors.get(color)
    const start = data.p.length / 3
    const side = Math.abs(nx) > Math.abs(nz)
    const flat = Math.abs(ny) > length * .7
    const physical = ['shell', 'steel', 'trim', 'concrete', 'brick', 'planks', 'mortar'].includes(surface)
    const rate = surface === 'shell' ? .29 : surface==='brick' ? .591 : surface==='mortar' ? .43 : .62
    let idx = 0
    for (const [x, y, z] of [a, b, c, d]) {
      data.p.push(x, y, z)
      data.n.push(nx / length, ny / length, nz / length)
      const ambient = physical ? (.44 + .56 * Math.min(1, Math.max(0, y * 1.3))) * (ny < -.6 * length ? .67 : 1) : 1
      data.c.push(tint.r * ambient, tint.g * ambient, tint.b * ambient)
      if (uv) data.t.push(uv[idx++], uv[idx++])
      else data.t.push((side && !flat ? z : x) * rate, (flat ? -z : y) * rate)
    }
    // Caps and tapered leaves specify a triangle by repeating corner C.
    // Keep four vertices per panel for shaders that index panel attributes,
    // while skipping the second triangle when it has no area.
    data.i.push(start, start + 1, start + 2)
    if (c[0] !== d[0] || c[1] !== d[1] || c[2] !== d[2]) {
      data.i.push(start, start + 2, start + 3)
    }
  }
  function frame(x = 0, z = 0, nx = 0, nz = 1) {
    const p = (u, y, v) => [x + u*nz + v*nx, y, z - u*nx + v*nz]
    function box(u, y, v, w, h, depth, color, surface = 'steel') {
      const l = u - w/2, r = u + w/2, hi = y+h/2, lo = y-h/2, f = v+depth/2, k = v-depth/2
      const a = p(l,lo,f), b = p(r,lo,f), c = p(r,hi,f), d = p(l,hi,f)
      const e = p(l,lo,k), j = p(r,lo,k), g = p(r,hi,k), t = p(l,hi,k)
      quad(surface,color,a,b,c,d)
      quad(surface,color,j,e,t,g)
      quad(surface,color,e,a,d,t)
      quad(surface,color,b,j,g,c)
      quad(surface,color,d,c,g,t)
      if (lo > .01) quad(surface,color,e,j,b,a)
    }
    function face(u,y,v,w,h,color,surface='steel',uv=null) {
      const l=u-w/2, r=u+w/2, hi=y+h/2, lo=y-h/2
      quad(surface,color,p(l,lo,v),p(r,lo,v),p(r,hi,v),p(l,hi,v),uv)
    }
    function beam(u1,y1,u2,y2,v,w,depth,color,surface='steel') {
      const length = Math.hypot(y2-y1,u2-u1)
      if (length<.001) return
      const du=(y2-y1)*w/(2*length), dy=(u1-u2)*w/(2*length)
      const edge = d => [p(u1+du,y1+dy,d),p(u2+du,y2+dy,d),p(u2-du,y2-dy,d),p(u1-du,y1-dy,d)]
      const near = edge(v+depth/2), far = edge(v-depth/2)
      quad(surface,color,near[0],near[1],near[2],near[3])
      quad(surface,color,far[3],far[2],far[1],far[0])
      for(let n=0;n<4;n++)quad(surface,color,far[n],far[(n+1)%4],near[(n+1)%4],near[n])
    }
    function pipe(u,y,v,r,h,color,surface='trim',sides=low ? 6 : 9) {
      const circle = (i,t) => p(u+Math.sin(i*2*Math.PI/sides)*r,t,v+Math.cos(i*2*Math.PI/sides)*r)
      for(let i=0;i<sides;i++) {
        const hi=y+h/2,lo=y-h/2
        quad(surface,color,circle(i,lo),circle(i+1,lo),circle(i+1,hi),circle(i,hi))
        if(i>0&&i<sides-1)quad(surface,color,circle(0,hi),circle(i,hi),circle(i+1,hi),circle(i+1,hi))
      }
    }
    return { p, box, face, beam, pipe, quad }
  }
  function finish(name, materials) {
    const collection = new THREE.Group()
    collection.name = name
    for (const [key, data] of batches) {
      const geo = new THREE.BufferGeometry()
      const attr = (n,a,k) => geo.setAttribute(n,new THREE.Float32BufferAttribute(a,k))
      attr('position',data.p,3)
      attr('normal',data.n,3)
      attr('color',data.c,3)
      attr('uv',data.t,2)
      geo.setIndex(data.i)
      geo.computeBoundingSphere()
      const mat = materials[key]
      if (!mat) throw new Error('Missing Rain District material '+key)
      const object = new THREE.Mesh(geo,mat)
      object.name = name+' / '+key
      object.receiveShadow = mat.isMeshStandardMaterial
      object.castShadow = key==='shell'||key==='concrete'||key==='steel'||key==='brick'||key==='mortar'
      if(key==='trim'||key==='grille')object.userData.skipDeckReflection=true
      collection.add(object)
    }
    batches.clear()
    return collection
  }
  return {frame,finish}
}

export function eachFace(box,kit,draw) {
  for (const [nx,nz] of [[0,1],[1,0],[0,-1],[-1,0]]) {
    const width=nx?box.d:box.w, depth=nx?box.w:box.d
    const x=box.x+nx*depth/2,z=box.z+nz*depth/2
    if(Math.max(Math.abs(x),Math.abs(z))>36.05)continue
    draw(kit.frame(x,z,nx,nz),width,nx,nz)
  }
}
