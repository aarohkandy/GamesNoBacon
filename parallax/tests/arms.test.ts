import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { Arms, type ArmsState } from '../src/arms'

const idle: ArmsState = {
  dt: 1 / 60, time: 0, speed: 0, webcam: false, left: null, right: null,
  aimX: 0.5, aimY: 0.5, firing: false,
}

function harness() {
  const arms = new Arms()
  let scene!: THREE.Scene, camera!: THREE.Camera
  let cleared = false
  const size = new THREE.Vector2(1920, 1080)
  const renderer = {
    getDrawingBufferSize: (v: THREE.Vector2) => v.copy(size),
    clearDepth: () => { cleared = true },
    render: (s: THREE.Scene, c: THREE.Camera) => {
      expect(cleared).toBe(true)
      cleared = false
      scene = s
      camera = c
      s.updateMatrixWorld(true)
      c.updateMatrixWorld(true)
    },
  } as THREE.WebGLRenderer
  function frame(patch: Partial<ArmsState> = {}, count = 1) {
    for (let i = 0; i < count; i++) arms.render(renderer, { ...idle, ...patch })
  }
  function world(name: string) {
    const obj = scene.getObjectByName(name)
    if (!obj) throw new Error('No glove part named ' + name)
    return obj.getWorldPosition(new THREE.Vector3())
  }
  function project(name: string) {
    const pt = world(name).project(camera)
    return { x: (pt.x + 1) / 2, y: (1 - pt.y) / 2 }
  }
  return { arms, frame, world, project, size, scene: () => scene }
}

describe('first-person glove overlay', () => {
  it('exports the true screen position of the articulated index tip after resizing and firing', () => {
    const { arms, frame, project, size } = harness()
    for (const [w, h] of [[1920, 1080], [1440, 900], [1024, 768], [2560, 1080]]) {
      size.set(w, h)
      for (let i = 0; i < 16; i++) {
        frame({ time: i / 60, firing: i === 3, speed: i > 6 ? 5 : 0 })
        const tip = project('Tag emitter')
        expect(arms.tip.x).toBeCloseTo(tip.x, 6)
        expect(arms.tip.y).toBeCloseTo(tip.y, 6)
        expect(tip.y).toBeGreaterThan(0.55)
        expect(tip.x).toBeGreaterThan(0.55)
      }
    }
  })

  it('tracks mirrored wrist landmarks, closes a pinch, and eases back to neutral on loss', () => {
    const { frame, project, world } = harness()
    const left = { x: 0.21, y: 0.4, pinch: false }
    const right = { x: 0.69, y: 0.28, pinch: false }
    const separation = () => world('Tag emitter').distanceTo(world('Right thumb'))
    frame({ webcam: true, left, right }, 40)
    for (const [name, point] of [['Left wrist', left], ['Right wrist', right]] as const) {
      expect(project(name).x).toBeCloseTo(point.x, 4)
      expect(project(name).y).toBeCloseTo(point.y, 4)
    }
    expect(separation()).toBeGreaterThan(45)
    frame({ webcam: true, left, right: { ...right, pinch: true } }, 30)
    expect(separation()).toBeLessThan(20)
    frame({ webcam: true })
    expect(project('Right wrist').y).toBeGreaterThan(right.y)
    expect(project('Right wrist').y).toBeLessThan(0.7)
    frame({ webcam: true }, 45)
    expect(project('Left wrist').y).toBeGreaterThan(0.9)
    expect(project('Right wrist').y).toBeGreaterThan(0.8)
    expect(separation()).toBeGreaterThan(45)
  })

  it('keeps the emitter visible when the player reaches toward the top edge', () => {
    const { frame, project } = harness()
    for (const x of [0.06, 0.5, 0.94]) {
      const right = { x, y: 0.095, pinch: false }
      frame({ webcam: true, right, aimX: x, aimY: 0.08 }, 40)
      const tip = project('Tag emitter')
      expect(tip.x).toBeGreaterThan(0)
      expect(tip.x).toBeLessThan(1)
      expect(tip.y).toBeGreaterThan(0)
    }
  })

  it('batches the two skeletons into four skinned meshes and one flare', () => {
    const { frame, scene } = harness()
    frame()
    let skin = 0, sprites = 0, triangles = 0
    scene().traverse(obj => {
      if (obj instanceof THREE.SkinnedMesh) {
        skin++
        triangles += (obj.geometry.index?.count ?? 0) / 3
      }
      if (obj instanceof THREE.Sprite) sprites++
    })
    expect(skin).toBe(4)
    expect(sprites).toBe(1)
    expect(triangles).toBeGreaterThan(0)
    expect(triangles).toBeLessThan(20000)
  })
})
