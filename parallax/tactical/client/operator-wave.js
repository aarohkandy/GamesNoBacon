import * as THREE from 'three'

const up = new THREE.Vector3(0,1,0)
const across = new THREE.Vector3(), axis = new THREE.Vector3(), high = new THREE.Vector3()
const point = new THREE.Vector3(), normal = new THREE.Vector3()
const open = new THREE.Quaternion(.5,.5,-.5,.5)
const roll = new THREE.Quaternion(), forward = new THREE.Vector3(0,0,1)
const { smoothstep } = THREE.MathUtils

// The open glove uses the same joint sections and triangle order as the
// curled grip. Splay the four fingers and lift the thumb clear of the palm.
function extended(id) {
  if (id === 'thumb') return [
    [.018,.003,.038,.018],[.024,.026,.032,.021],[.024,.048,.021,.018],
    [.021,.073,.006,.016],[.014,.087,-.014,.014],[.011,.091,-.023,.007],
  ]
  if (id === 'tape') return [[-.019,.036,-.052,.014],[-.018,.04,-.067,.014]]
  const y = .032 - id*.022
  const s = [.022,.005,-.009,-.029][id]
  const z = [-.132,-.142,-.133,-.114][id]
  const r = .013 - id*.00051
  return [
    [-.026,y,-.013,r],[-.019,y,-.038,r*1.1],[-.016,y+.31*s,z*.54,r],
    [-.012,y+.66*s,z*.76,r*.94],[-.006,y+s,z+.007,r*.83],[-.004,y+s,z,r*.47],
  ]
}

function palmShape(geometry, fingers, side) {
  const src = geometry.attributes
  const positions = new THREE.BufferAttribute(new Float32Array(src.position.count*3),3)
  const normals = new THREE.BufferAttribute(new Float32Array(src.normal.count*3),3)
  for (const { start, sides, id, hand } of fingers) {
    if (hand !== side) continue
    const path = extended(id)
    if (side > 0) for (const point of path) point[0] = -point[0]
    const centres = path.map(row => new THREE.Vector3().fromArray(row))
    for (let j=0; j<path.length; j++) {
      axis.subVectors(centres[Math.min(path.length-1,j+1)], centres[Math.max(0,j-1)]).normalize()
      across.crossVectors(up, axis).normalize()
      high.crossVectors(axis, across)
      for (let k=0; k<sides; k++) {
        const i = start+j*sides+k
        const a = (k+.5)*Math.PI*2/sides
        normal.copy(across).multiplyScalar(Math.cos(a)).addScaledVector(high, Math.sin(a))
        point.copy(centres[j]).addScaledVector(normal,path[j][3])
        positions.setXYZ(i, point.x-src.position.getX(i),point.y-src.position.getY(i),point.z-src.position.getZ(i))
        normals.setXYZ(i, normal.x-src.normal.getX(i),normal.y-src.normal.getY(i),normal.z-src.normal.getZ(i))
      }
    }
  }
  return {positions,normals}
}

export function fitWave(geometry, fingers) {
  // Hand shapes are shared by every rig. Only their two influences change
  // per player, so a wave and a local mirror can use the same skin batch.
  const left = palmShape(geometry,fingers,-1)
  const right = palmShape(geometry,fingers,1)
  geometry.morphTargetsRelative = true
  geometry.morphAttributes.position = [left.positions,right.positions]
  geometry.morphAttributes.normal = [left.normals,right.normals]
}

export function waveLift(state) {
  const t = state.wave
  if (!(t > 0 && t < 1.6) || !Number.isFinite(t) || state.waiting || state.alive === false ||
    state.grounded === false || state.aim || state.reload || state.interact || state.trigger ||
    state.fire || state.fireAge < .22) return 0
  return smoothstep(1.6 - t, 0, .36) * smoothstep(t, 0, .39)
}

// Raise the off hand around the end of the barrel. The wrist leads the
// elbow through two arcs. Keep the palm facing forward as the torso turns.
export function raisePalm(hand, remaining, lift, inverseSpine) {
  const t = 1.6-remaining
  const beat = (t-.31)*Math.PI*3.98
  const reach = Math.sin(beat) * lift
  point.set(-.377-.058*reach, .697+.011*Math.cos(2*beat), -.184+.024*Math.sin(beat-.7))
  hand.position.lerp(point,lift)
  hand.position.x -= .32*lift*(1-lift)
  roll.setFromAxisAngle(forward,.11+.3*Math.sin(beat+.48))
  roll.multiply(open).premultiply(inverseSpine)
  hand.quaternion.slerp(roll,lift)
}
