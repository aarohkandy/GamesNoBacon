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
 */
export function string(T, name, items, { shape, dark = null, glow = 0, halo = .5, face = null, over = .45 } = {}) {
  const group = new T.Group()
  group.name = 'finale ' + name
  const body = new T.InstancedMesh(shape, new T.MeshBasicMaterial({ side: T.DoubleSide, fog: false }), items.length)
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

/** Points that sag between two ends: for lanterns and bulbs on a wire. */
export function sag(a, b, n, drop) {
  return Array.from({ length: n }, (_, i) => {
    const u = (i + .5)/n
    return [a[0] + (b[0] - a[0])*u, a[1] + (b[1] - a[1])*u - drop*4*u*(1 - u), a[2] + (b[2] - a[2])*u]
  })
}
