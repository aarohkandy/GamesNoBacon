// Bake short-range occlusion into the kit once per profile. A voxel holds a
// bit per rigid joint. A strap can shade its sleeve, but never leaves a dark
// silhouette on the chest when the animated arm swings away.
const cache = new Map()
const scale = 94
const rays = Array.from({length: 6}, (_,i) => [Math.cos(i*Math.PI/3), Math.sin(i*Math.PI/3)])
const cell = (x,y,z) => Math.floor(x) + Math.floor(y)*64 + Math.floor(z)*8192

function occlusion(geometry) {
  const { position, normal, skinIndex } = geometry.attributes
  const source = position.array, faces = geometry.index.array
  const points = new Float32Array(source.length)
  const occupied = new Uint32Array(64 * 128 * 64)
  const weights = new Float32Array(position.count)
  for (let i=0; i<points.length; i+=3) {
    points[i] = 32 + source[i]*scale
    points[i+1] = 54 + source[i+1]*scale
    points[i+2] = 32 + source[i+2]*scale
  }

  // Cover triangles in joint space, including large faces under the plates.
  for (let i=0; i<faces.length; i+=3) {
    const a = faces[i]*3, b = faces[i+1]*3, c = faces[i+2]*3
    const mask = 1 << skinIndex.getX(faces[i])
    const x = points[a], y = points[a+1], z = points[a+2]
    const dx = points[b]-x, dy = points[b+1]-y, dz = points[b+2]-z
    const ex = points[c]-x, ey = points[c+1]-y, ez = points[c+2]-z
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx),Math.abs(dy),Math.abs(dz),
      Math.abs(ex), Math.abs(ey), Math.abs(ez))))
    for (let j=0; j<=n; j++) {
      const u = j/n
      const cx = x+u*dx, cy = y+u*dy, cz = z+u*dz
      for (let k=0; k<=n-j; k++) {
        const v = k/n
        occupied[cell(cx+v*ex,cy+v*ey,cz+v*ez)] |= mask
      }
    }
  }

  for (let i=0; i<position.count; i++) {
    const mask = 1 << skinIndex.getX(i)
    const nx = normal.getX(i), ny = normal.getY(i), nz = normal.getZ(i)
    const x = points[3*i]+.58*nx, y = points[3*i+1]+.58*ny, z = points[3*i+2]+.58*nz
    // Orthonormal tangent frame. Offset each probe from the voxel surface.
    const sign = nz < 0 ? -1 : 1
    const a = -1/(sign+nz), b = nx*ny*a
    let coverage = 0
    for (const [u,v] of rays) {
      const dx = .64*nx + u*(1+sign*nx*nx*a) + v*b
      const dy = .64*ny + u*sign*b + v*(sign+ny*ny*a)
      const dz = .64*nz - u*sign*nx - v*ny
      for (let step=1; step<=5; step++) {
        if (occupied[cell(x+step*dx, y+step*dy, z+step*dz)] & mask) {
          coverage += 6-step
          break
        }
      }
    }
    weights[i] = 1 - .021*coverage
  }
  return weights
}

export function shadeKit(geometry, variant, wrist) {
  const key = variant*2 + Number(wrist)
  if (!cache.has(key)) cache.set(key, occlusion(geometry))
  const weights = cache.get(key)
  const colors = geometry.attributes.color.array
  for (let i=0; i<weights.length; i++) {
    colors[3*i] *= weights[i]
    colors[3*i+1] *= weights[i]
    colors[3*i+2] *= weights[i]
  }
  return geometry
}
