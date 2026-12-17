import * as THREE from 'three'

const UP = new THREE.Vector3(0, 1, 0)
const TEAM = { a: new THREE.Color(0xff7228), b: new THREE.Color(0x10dedc) }

export function createTrail(event, firstPerson) {
  const src = new THREE.Vector3(event.x, event.y, event.z)
  const dest = new THREE.Vector3(event.tx, event.ty, event.tz)
  const distance = src.distanceTo(dest)
  if (!Number.isFinite(distance) || distance < .001) return null
  const dir = dest.clone().sub(src).normalize()
  if (!firstPerson) {
    const side = new THREE.Vector3().crossVectors(dir, UP).normalize()
    const up = new THREE.Vector3().crossVectors(side, dir)
    const reach = Math.min(distance / 2, .53)
    src.addScaledVector(dir, reach).addScaledVector(side, reach * .26).addScaledVector(up, reach * -.28)
  }
  return {
    src, dest, dir, color: TEAM[event.team], hit: event.hit != null, head: event.head, age: 0,
    firstPerson, owner: event.id, width: event.gun === 'prism' ? .033 : .019,
    travel: Math.min(.108, .021 + distance * .00145)
  }
}

// The hands have a fixed field of view. Project their animated fingertip back
// through the current world lens after recoil and zoom. Leave the simulation's
// destination and incoming direction intact for impact placement.
export function drawTrail(batch, s, start, end, view, camera, tip, a, b) {
  const local = s.firstPerson && camera && tip && view.alive && (s.owner == null || s.owner === view.id)
  let flare = s.width * (s.hit && end === 1 ? 9 : 4)
  if (local) {
    const depth = -a.copy(s.dest).applyMatrix4(camera.matrixWorldInverse).z
    if (depth <= camera.near) return
    const scale = 1 / camera.projectionMatrix.elements[5]
    flare = Math.min(flare, depth * scale * .053)
    if (start === 0) {
      const launchDepth = Math.max(camera.near, Math.min(.56, depth / 2))
      s.src.set(2 * tip.x - 1, 1 - 2 * tip.y, 0).applyMatrix4(camera.projectionMatrixInverse)
      s.src.multiplyScalar(-launchDepth / s.src.z).applyMatrix4(camera.matrixWorld)
    }
  }
  a.lerpVectors(s.src, s.dest, start)
  b.lerpVectors(s.src, s.dest, end)
  const alpha = 1 - Math.max(0, s.age - s.travel) / .055
  batch.add(a, b, s.width, local ? -1 : 0, s.color, alpha)
  batch.add(b, b, flare, 1, s.color, alpha)
}
