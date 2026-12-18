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
  if (id === 'tape') return [[-.008,.053,-.12,.012],[-.004,.054,-.134,.006]]
  const y = .032 - id*.022
  const s = [.022,.005,-.009,-.029][id]
  const z = [-.132,-.142,-.133,-.114][id]
  const r = .013 - id*.00051
  return [
    [-.026,y,-.013,r],[-.019,y,-.038,r*1.1],[-.016,y+.31*s,z*.54,r],
    [-.012,y+.66*s,z*.76,r*.94],[-.006,y+s,z+.007,r*.83],[-.004,y+s,z,r*.47],
  ]
}

// The fingertip bends under its upper guard. The thumb rotates across the
// palm, meeting the pad just beyond the side of the module. Profiles are
// in left-glove space and use the same stations as the neutral grip.
function contact(id) {
  if (id === 'thumb') return [
    [.018,.003,.038,.018],[.029,.027,.031,.021],[.037,.046,.015,.018],
    [.043,.055,-.007,.016],[.044,.059,-.033,.014],[.042,.059,-.048,.008],
  ]
  if (id === 'index' || id === 0) return [
    [-.038,.04,-.014,.013],[-.034,.044,-.045,.015],[-.018,.054,-.075,.012],
    [.01,.059,-.086,.011],[.03,.059,-.077,.01],[.042,.059,-.063,.008],
  ]
  if (id === 'tape') return [[.03,.059,-.078,.011],[.042,.059,-.062,.006]]
  if (id === 'guard') return [
    [-.04,.044,-.046,.012],[-.029,.051,-.067,.011],[-.022,.055,-.077,.009]
  ]
  if (id === 'emitter') return [
    [.03,.059,-.078,.011],[.039,.059,-.068,.01],[.042,.059,-.062,.006]
  ]
}

function palmShape(geometry, fingers, side, shape) {
  const src = geometry.attributes
  const positions = new THREE.BufferAttribute(new Float32Array(src.position.count*3),3)
  const normals = new THREE.BufferAttribute(new Float32Array(src.normal.count*3),3)
  for (const { start, sides, id, hand } of fingers) {
    if (hand !== side) continue
    const path = shape(id)
    if(!path) continue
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
  // The field grip needs only a wave. Wrist equipment lets the remaining
  // three fingers stay open independently as the thumb and index close.
  const fingersOnly = id => id>=1 && id<=3 ? extended(id) : null
  const openPair = id => id===0 || id==='thumb' || id==='tape' ? extended(id) : null
  const wrist = fingers.some(finger=>finger.id==='emitter')
  if (wrist) geometry.userData.digits = fingers
  const poses = wrist ? [fingersOnly, openPair, contact] : [extended]
  const shapes = poses.flatMap(pose=>[-1,1].map(side=>palmShape(geometry,fingers,side,pose)))
  geometry.morphTargetsRelative = true
  geometry.morphAttributes.position = shapes.map(shape=>shape.positions)
  geometry.morphAttributes.normal = shapes.map(shape=>shape.normals)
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
