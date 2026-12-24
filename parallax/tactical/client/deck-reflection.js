import * as THREE from 'three'

// A reflected eye with the deck itself as the near plane. The camera is
// independent of the main view, including its roll, FOV and parent transform.
const up = new THREE.Vector3(0, 1, 0)
export function makeMirror() {
  const eye = new THREE.PerspectiveCamera()
  eye.name = 'Deck reflection'
  const plane = new THREE.Plane(), clip = new THREE.Vector4(), corner = new THREE.Vector4()
  const gaze = new THREE.Vector3(), rot = new THREE.Quaternion()
  const project = new THREE.Matrix4()
  function align(source) {
    source.updateWorldMatrix(true, false)
    eye.position.setFromMatrixPosition(source.matrixWorld)
    if (eye.position.y <= .005) return false
    rot.setFromRotationMatrix(source.matrixWorld)
    gaze.set(0, 0, -1).applyQuaternion(rot)
    const halfHeight = Math.atan(1 / source.projectionMatrix.elements[5])
    if (gaze.y >= Math.sin(halfHeight + .08)) return false
    eye.position.y *= -1
    eye.up.copy(up).applyQuaternion(rot).reflect(up)
    eye.lookAt(gaze.reflect(up).add(eye.position))
    eye.near = source.near
    eye.far = source.far
    eye.aspect = source.aspect
    eye.fov = source.fov
    eye.layers.mask = source.layers.mask
    eye.layers.enable(1) // cheap copies of people, seen only in the wet ground
    eye.updateMatrixWorld()
    const p = eye.projectionMatrix.copy(source.projectionMatrix)
    p.elements[8] *= -1
    p.elements[12] *= -1
    // Choose the far clip corner opposite our plane and keep it fixed.
    // Replace the near-plane equation with the world waterline in eye space.
    plane.set(up, -.008).applyMatrix4(eye.matrixWorldInverse)
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
    corner.set(Math.sign(clip.x), Math.sign(clip.y), 1, 1)
      .applyMatrix4(eye.projectionMatrixInverse.copy(p).invert())
    const dot = clip.dot(corner)
    if (dot < 1e-5) return false
    clip.multiplyScalar(2 / dot)
    const e = p.elements
    e[2] = clip.x - e[3]
    e[6] = clip.y - e[7]
    e[10] = clip.z - e[11]
    e[14] = clip.w - e[15]
    eye.projectionMatrixInverse.copy(p).invert()
    project.multiplyMatrices(p, eye.matrixWorldInverse)
    return true
  }
  return { eye, project, align }
}

// A loose lit thing under 35 cm across cannot be told apart in the wet ground: not worth a draw.
// Flames and lamps (unlit or glowing materials) stay, they are what a puddle shows.
function tiny(obj) {
  if (!obj.isMesh || obj.isInstancedMesh || obj.isSkinnedMesh || !obj.material?.isMeshStandardMaterial || obj.material.emissive.getHex()) return false
  if (!obj.geometry.boundingSphere) obj.geometry.computeBoundingSphere()
  return obj.geometry.boundingSphere.radius * obj.matrixWorld.getMaxScaleOnAxis() < .35
}

export function reflectionPass(scene, ground, uniforms) {
  const mirror = makeMirror()
  const size = new THREE.Vector2()
  const clipFromDeck = new THREE.Matrix4(), frustum = new THREE.Frustum()
  // Clipping a convex quad against six planes adds at most six vertices.
  const polygon = () => Array.from({ length: 10 }, () => new THREE.Vector3())
  const front = polygon(), back = polygon()
  function inView(camera) {
    if (!ground.visible || !ground.material.visible || !camera.layers.test(ground.layers)) return false
    // A camera looking skyward still passes a bounding-box test when different
    // frustum planes reject different corners. Clip the actual local XY deck.
    camera.updateWorldMatrix(true, false)
    ground.updateWorldMatrix(true, false)
    if (!ground.geometry.boundingBox) ground.geometry.computeBoundingBox()
    clipFromDeck.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(ground.matrixWorld)
    frustum.setFromProjectionMatrix(clipFromDeck)
    const { min, max } = ground.geometry.boundingBox
    front[0].copy(min)
    front[1].set(max.x, min.y, min.z)
    front[2].copy(max)
    front[3].set(min.x, max.y, max.z)
    let from = front, to = back, count = 4
    for (const plane of frustum.planes) {
      let out = 0, p = from[count - 1], d = plane.distanceToPoint(p)
      for (let i = 0; i < count; i++) {
        const q = from[i], e = plane.distanceToPoint(q)
        if ((d < 0) !== (e < 0)) to[out++].lerpVectors(p, q, d / (d - e))
        if (e >= 0) to[out++].copy(q)
        p = q
        d = e
      }
      if (!out) return false
      count = out
      const temp = from
      from = to
      to = temp
    }
    return true
  }
  const omit = [], hidden = []
  let last = -Infinity, lastScan = -Infinity, target = null, busy = false
  function dispose() {
    target?.dispose()
    target = null
    omit.length = hidden.length = 0
    uniforms.deckMirror.value = null
    uniforms.deckBlend.value = 0
    last = lastScan = -Infinity
  }
  function update(time, camera, renderer, quality) {
    if (busy) return
    const high = quality === 'high'
    if (!high && quality !== 'medium') {
      if (target) dispose()
      return
    }
    // Check visibility even between rate-limited captures. A rapid turn back
    // onto the deck must refresh immediately, reusing the allocated texture.
    if (!inView(camera)) {
      uniforms.deckBlend.value = 0
      last = -Infinity
      return
    }
    renderer.getDrawingBufferSize(size)
    const ratio = Math.min(high ? .5 : .333, (high ? 960 : 608) / Math.max(size.x, size.y, 1))
    const w = Math.max(1, Math.round(size.x * ratio)), h = Math.max(1, Math.round(size.y * ratio))
    if (!target) {
      const hdr = renderer.extensions.has('EXT_color_buffer_float') ||
        renderer.extensions.has('EXT_color_buffer_half_float')
      target = new THREE.WebGLRenderTarget(w, h, {
        type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType,
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter, generateMipmaps: true,
        samples: 0, depthBuffer: true, stencilBuffer: false
      })
      target.texture.name = 'Deck / reflected radiance'
      uniforms.deckMirror.value = target.texture
    }
    if (target.width !== w || target.height !== h) {
      target.setSize(w, h)
      last = -Infinity
    }
    // Persist the old projector between captures. Reflections stay attached to
    // the deck during a rapid turn without re-rendering the whole city at 60 Hz.
    if (time >= last && time - last < (high ? 1 / 45 : 1 / 25) - .001) return
    if (!mirror.align(camera)) {
      uniforms.deckBlend.value = 0
      last = -Infinity
      return
    }
    if (time < lastScan || time - lastScan >= 1) {
      omit.length = 0
      scene.traverse(obj => { if (obj.userData.skipDeckReflection || tiny(obj)) omit.push(obj) })
      lastScan = time
    }
    const prev = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel()
    const xr = renderer.xr.enabled, auto = renderer.shadowMap.autoUpdate, pending = renderer.shadowMap.needsUpdate
    try {
      busy = true
      ground.visible = false
      for (const obj of omit) if (obj.visible) { hidden.push(obj); obj.visible = false }
      renderer.xr.enabled = false
      renderer.shadowMap.autoUpdate = false
      renderer.shadowMap.needsUpdate = false
      renderer.setRenderTarget(target)
      renderer.state.buffers.depth.setMask(true)
      if (!renderer.autoClear) renderer.clear()
      renderer.render(scene, mirror.eye)
      uniforms.deckProject.value.copy(mirror.project)
      uniforms.deckBlend.value = 1
      last = time
    } finally {
      renderer.setRenderTarget(prev, face, mip)
      renderer.xr.enabled = xr
      renderer.shadowMap.autoUpdate = auto
      renderer.shadowMap.needsUpdate = pending
      for (const obj of hidden) obj.visible = true
      hidden.length = 0
      ground.visible = true
      busy = false
    }
  }
  ground.material.addEventListener('dispose', dispose)
  return update
}
