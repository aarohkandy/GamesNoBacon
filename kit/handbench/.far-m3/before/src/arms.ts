import * as THREE from 'three'
import { buildGlove } from './gloveModel'
import type { ProjectedHand } from './tracking'

export interface ArmsState {
  dt: number
  time: number
  speed: number
  aimX: number
  aimY: number
  left: ProjectedHand | null
  right: ProjectedHand | null
  webcam: boolean
  firing: boolean
}

const { clamp, lerp } = THREE.MathUtils
const verticalFov = 60
const viewHeight = 2 * Math.tan(THREE.MathUtils.degToRad(verticalFov / 2))
const up = new THREE.Vector3(0, 1, 0)

function flare() {
  // Additive falloff, generated once, also works offline with no image assets.
  const size = 64, data = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const x = (i % size + 0.5) / size * 2 - 1, y = (Math.floor(i / size) + 0.5) / size * 2 - 1
    const radius = Math.hypot(x, y)
    data.set([255, 255, 255, Math.round(255 * Math.max(0, 1 - radius) ** 2.8)], 4 * i)
  }
  const map = new THREE.DataTexture(data, size, size)
  map.magFilter = THREE.LinearFilter
  map.needsUpdate = true
  return new THREE.Sprite(new THREE.SpriteMaterial({
    color: 0x54fff3, map, blending: THREE.AdditiveBlending,
    depthWrite: false, depthTest: false, toneMapped: false, transparent: true,
  }))
}

class Arm {
  readonly glove: ReturnType<typeof buildGlove>
  private x: number
  private y: number
  private pinch = 0
  private reach = 0
  private roll = 0.52
  private pitch = -0.5
  private readonly axis = new THREE.Vector3()
  readonly tip = new THREE.Vector3()

  constructor(scene: THREE.Scene, private readonly side: number) {
    this.glove = buildGlove(side > 0)
    scene.add(this.glove.root)
    this.x = side > 0 ? 0.777 : 0.208
    this.y = side > 0 ? 0.867 : 0.94
  }

  update(state: ArmsState, aspect: number, stride: number, gait: number, flash: number) {
    const { dt, time, aimX, aimY } = state
    const right = this.side > 0
    const { root, hand, sleeve, cuff, pose, lights } = this.glove
    const tracked = state.webcam ? (right ? state.right : state.left) : null
    const k = 1 - Math.exp(-dt * 18)
    const motion = Math.sin(stride) * gait
    const phase = this.side * motion
    const bob = 0.007 * Math.sin(time * 1.77 + this.side) + 0.015 * phase
    const x0 = right ? 0.777 : 0.208, y0 = right ? 0.867 : 0.94
    this.x = lerp(this.x, tracked ? clamp(tracked.x, 0.028, 0.972) : x0 + motion * 0.011, k)
    this.y = lerp(this.y, tracked ? clamp(tracked.y, 0.095, 0.999) : y0 + bob, k)
    this.pinch = lerp(this.pinch, tracked?.pinch ? 1 : 0, 1 - Math.exp(-dt * 32))
    this.reach = lerp(this.reach, tracked ? 1 : 0, k)
    const depth = (right ? 511 : 546) + this.reach * 152 + phase * 17 - (right ? 33 * flash : 0)
    const height = depth * viewHeight
    // Project in screen space first, so the wrist stays under the same
    // landmark on displays with different aspect ratios and pixel scales.
    root.position.set((this.x - 0.5) * height * aspect, (0.5 - this.y) * height, -depth)
    const toAim = (this.x - aimX) * this.side
    const turn = clamp(Math.atan2(toAim * aspect, this.y - aimY + 0.3), -0.68, 1.33)
    const desiredRoll = right ? lerp(0.52, turn, this.reach * 0.72) : 0.45 - 0.25 * this.reach
    this.roll = lerp(this.roll, desiredRoll + phase * 0.036, k)
    this.pitch = lerp(this.pitch, (right ? -0.54 : -0.35) + this.reach * 0.17 + phase * 0.05, k)
    // As the wrist rises above eye level, point forward into the scene.
    const overhead = clamp((0.265 - this.y) / 0.17, 0, 1)
    const kick = right ? 0.24 * flash * (1 - overhead) : 0
    hand.rotation.set(this.pitch - 0.5 * overhead + kick, right ? 0.16 : 0.27, this.roll, 'ZXY')

    // A separate forearm joint follows an offscreen elbow. Only the soft
    // sleeve stretches. The wrist, armour and digits keep their dimensions.
    this.axis.set(this.side * root.position.x - 383 * aspect / 1.78, root.position.y + 414, 346 - depth)
    const length = this.axis.length()
    cuff.quaternion.setFromUnitVectors(up, this.axis.normalize())
    sleeve.scale.y = Math.max(0.72, (length - 30) / 370)
    lights.color.setScalar(right ? 1 + flash * 1.25 : 1)
    this.tip.copy(pose(this.pinch, gait + (right ? flash : 0), time)).add(root.position)
  }
}

export class Arms {
  /** Last rendered emitter location, normalized to the viewport's top left. */
  readonly tip = { x: 0.65, y: 0.63 }
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(verticalFov, 1, 1, 2000)
  private readonly left = new Arm(this.scene, -1)
  private readonly right = new Arm(this.scene, 1)
  private readonly spark = flare()
  private readonly size = new THREE.Vector2()
  private stride = 0
  private gait = 0
  private pulse = 0

  constructor() {
    const sky = new THREE.HemisphereLight(0xd6f0ff, 0x9a83b5, 1.52)
    const key = new THREE.DirectionalLight(0xffd8b4, 2.15)
    key.position.set(-0.85, 1, 0.7)
    const rim = new THREE.DirectionalLight(0x75e6ff, 2.04)
    rim.position.set(0.75, 0.7, -0.55)
    this.scene.add(sky, key, rim, this.spark)
  }

  render(renderer: THREE.WebGLRenderer, state: ArmsState) {
    renderer.getDrawingBufferSize(this.size)
    const aspect = this.size.x / Math.max(1, this.size.y)
    if (this.camera.aspect !== aspect) {
      this.camera.aspect = aspect
      this.camera.updateProjectionMatrix()
    }
    const { speed, dt } = state
    this.gait = lerp(this.gait, clamp(speed / 6, 0, 1), 1 - Math.exp(-dt * 9))
    this.stride += dt * (4.4 + Math.min(10, speed) * 0.84)
    this.pulse = state.firing ? 1 : this.pulse * Math.exp(-dt * 13.7)
    this.left.update(state, aspect, this.stride, this.gait, 0)
    this.right.update(state, aspect, this.stride, this.gait, this.pulse)
    const source = this.right.tip
    this.spark.position.copy(source)
    this.spark.scale.setScalar(41 + this.pulse * 154)
    this.spark.material.opacity = 0.67 + this.pulse * 0.32
    this.tip.x = 0.5 + source.x / (-source.z * viewHeight * aspect)
    this.tip.y = 0.5 - source.y / (-source.z * viewHeight)

    renderer.clearDepth()
    renderer.render(this.scene, this.camera)
  }
}
