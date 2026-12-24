// The ending of a place: something large comes to life because of what the player just did.
// campaign.js (the deed, Osei's choice) and plays/ (wind, talk, stay) start it; each place's frame reads since().
// All of it is light in meshes of its own, built with the town and black or nothing until then: no lamp is added,
// nothing baked is touched, no shader is built in play.

export const finale = { id: /** @type {string | null} */ (null), t: 0 }
export function startFinale(id, sound) {
  if (finale.id === id) return
  finale.id = id
  finale.t = 0
  sound?.finale?.(id)
}
export function endFinale() { finale.id = null }
/** Seconds into this place's ending, 0 before it. Call once a frame. */
export const since = (id, dt) => finale.id === id ? (finale.t += dt) : 0

/** 0 until `from`, then up to 1 over `over` seconds with the stutter of a lamp catching. */
export function catching(t, from, over = .45) {
  const k = (t - from)/over
  if (k <= 0) return 0
  if (k >= 1) return 1
  return k < .5 && Math.sin(k*40) < 0 ? k*.4 : k
}

let disc = null
function soft(T) {
  if (disc) return disc
  const n = 64, data = new Uint8Array(n*n*4)
  for (let i = 0; i < n*n; i++) {
    const d = Math.hypot((i % n + .5)/n - .5, (Math.floor(i/n) + .5)/n - .5)*2
    data.set([255, 255, 255, 255*Math.max(0, 1 - d)**2.2], i*4)
  }
  disc = new T.DataTexture(data, n, n)
  disc.magFilter = disc.minFilter = T.LinearFilter
  disc.needsUpdate = true
  return disc
}

/**
 * Many small lights that come on one after another: one draw for the things, one for their glow.
 * items: { at: [x,y,z], delay, colour: [r,g,b] (above 1 blooms), scale?, yaw?, pitch?, roll? }.
 * shape: the geometry of one thing. dark: [r,g,b] to show the thing unlit beforehand; without it, nothing shows.
 * glow: metres across the halo (0 none). face: a point every thing turns toward.
 * @param {any} T
 * @param {string} name
 * @param {any[]} items
 * @param {{ shape: any, dark?: number[] | null, glow?: number, halo?: number, face?: number[] | null, over?: number }} how
 */
export function glints(T, name, items, how) {
  const { shape, dark = null, glow = 0, halo = .5, face = null, over = .45 } = how
  const group = new T.Group()
  group.name = 'finale ' + name
  const body = new T.InstancedMesh(shape, new T.MeshBasicMaterial({ side: T.DoubleSide, fog: false, vertexColors: !!shape.attributes.color }), items.length)
  body.name = 'finale ' + name + ' things'
  body.frustumCulled = false
  const o = new T.Object3D(), c = new T.Color(), none = new T.Matrix4().makeScale(0, 0, 0)
  const whole = items.map((item, i) => {
    o.position.set(...item.at)
    o.rotation.set(item.pitch || 0, item.yaw || 0, item.roll || 0, 'YXZ')
    if (face) { o.lookAt(...face); o.rotateZ(item.roll || 0) }
    o.scale.setScalar(item.scale || 1)
    o.updateMatrix()
    body.setMatrixAt(i, dark ? o.matrix : none)
    body.setColorAt(i, dark ? c.setRGB(...dark) : c.setRGB(0, 0, 0))
    return o.matrix.clone()
  })
  group.add(body)
  let halos = null
  if (glow) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(items.flatMap(item => item.at), 3))
    g.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(items.length*3), 3))
    halos = new T.Points(g, new T.PointsMaterial({ size: glow, map: soft(T), vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }))
    halos.name = 'finale ' + name + ' glow'
    halos.frustumCulled = false
    halos.userData.skipDeckReflection = true
    group.add(halos)
  }
  let last = 0
  function update(t) {
    if (!t && !last) return
    last = t
    items.forEach((item, i) => {
      const k = catching(t, item.delay, over), [r, g, b] = item.colour
      // a small flare as it catches, then it burns with a slight life of its own
      const shine = k*(1 + .7*Math.max(0, 1 - Math.abs(t - item.delay - over)/.5)) * (.93 + .07*Math.sin(t*7 + i*2.4))
      body.setMatrixAt(i, k > 0 || dark ? whole[i] : none)
      if (k > 0) body.setColorAt(i, c.setRGB(r*shine, g*shine, b*shine))
      else body.setColorAt(i, c.setRGB(...(dark || [0, 0, 0])))
      halos?.geometry.attributes.color.setXYZ(i, r*shine*halo, g*shine*halo, b*shine*halo)
    })
    body.instanceMatrix.needsUpdate = true
    body.instanceColor.needsUpdate = true
    if (halos) halos.geometry.attributes.color.needsUpdate = true
  }
  return { group, update }
}

/**
 * A soft wash of their light on a floor or a wall: one flat card that only adds to what is there.
 * @param {any} T
 * @param {{ at: number[], turn: number[], size: number[], colour: number[], from: number, over?: number }} how
 */
export function pool(T, { at, turn, size, colour: [r, g, b], from, over = 2 }) {
  const mesh = new T.Mesh(new T.PlaneGeometry(size[0], size[1]), new T.MeshBasicMaterial({ color: 0, map: soft(T), transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false, side: T.DoubleSide }))
  mesh.name = 'finale pool'
  mesh.position.set(at[0], at[1], at[2])
  mesh.rotation.set(turn[0], turn[1], turn[2], 'YXZ')
  mesh.userData.skipDeckReflection = true
  function update(t) {
    const k = Math.max(0, Math.min(1, (t - from)/over))
    mesh.material.color.setRGB(r*k, g*k, b*k)
  }
  return { mesh, update }
}

/** Points that sag between two ends: for lanterns and bulbs on a wire. */
export function sag(a, b, n, drop) {
  return Array.from({ length: n }, (_, i) => {
    const u = (i + .5)/n
    return [a[0] + (b[0] - a[0])*u, a[1] + (b[1] - a[1])*u - drop*4*u*(1 - u), a[2] + (b[2] - a[2])*u]
  })
}

/**
 * Flares sent up one after another, each bursting into a slow falling ball of stars. One draw.
 * shots: { from: [x,y,z], to: [x,y,z], at: seconds, colour: [r,g,b] }.
 */
export function flares(T, shots, { stars = 90, size = .7, spread = 7 } = {}) {
  const TAIL = 14, each = stars + TAIL, n = shots.length*each
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(n*3), 3))
  g.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(n*3), 3))
  const points = new T.Points(g, new T.PointsMaterial({ size, map: soft(T), vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }))
  points.name = 'finale flares'
  points.frustumCulled = false
  points.userData.skipDeckReflection = true
  // the same directions every time: evenly round a ball
  const way = Array.from({ length: stars }, (_, i) => {
    const y = 1 - 2*(i + .5)/stars, r = Math.sqrt(1 - y*y), a = i*2.39996
    return [r*Math.cos(a), y, r*Math.sin(a), .75 + .25*((i*7919) % 13)/13]
  })
  const p = g.attributes.position, c = g.attributes.color
  let last = 0
  function update(t) {
    if (!t && !last) return
    last = t
    shots.forEach((shot, s) => {
      const age = t - shot.at, rise = .9, [r, gr, b] = shot.colour
      for (let i = 0; i < TAIL; i++) {
        const j = s*each + i, k = Math.min(1, (age - i*.035)/rise), up = 1 - (1 - Math.max(0, k))**2
        p.setXYZ(j, ...[0, 1, 2].map(a => shot.from[a] + (shot.to[a] - shot.from[a])*up))
        const v = age > 0 && k > 0 && k < 1 ? (1 - i/TAIL)*.9 : 0
        c.setXYZ(j, v*3, v*2, v)
      }
      const since = age - rise, open = since > 0 ? 1 - Math.exp(-since*2.6) : 0, left = since > 0 ? Math.max(0, 1 - since/2.8) : 0
      way.forEach(([x, y, z, far], i) => {
        const j = s*each + TAIL + i, reach = spread*open*far
        p.setXYZ(j, shot.to[0] + x*reach, shot.to[1] + y*reach - since*since*.45, shot.to[2] + z*reach)
        const v = left**1.4*(since < .15 ? 3 : 1)*(since > 1.2 && (i + Math.floor(t*14)) % 3 === 0 ? .25 : 1)
        c.setXYZ(j, r*v, gr*v, b*v)
      })
    })
    p.needsUpdate = c.needsUpdate = true
  }
  return { points, update }
}
