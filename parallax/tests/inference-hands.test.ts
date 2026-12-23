import { expect, it, vi } from 'vitest'
import type { InferenceMessage } from '../src/inference-protocol'

it('uses the one-hand tracker while one hand is up, and still picks up the second within 300 ms', async () => {
  const packets: InferenceMessage[] = []
  const worker = {
    name: 'hands', postMessage: (message: InferenceMessage) => packets.push(message),
    onmessage: undefined as ((message: { data: unknown }) => void) | undefined,
  }
  let inView = 1
  vi.stubGlobal('self', worker)
  vi.stubGlobal('fetch', vi.fn())
  vi.doMock('@mediapipe/tasks-vision', () => ({
    FilesetResolver: { forVisionTasks: async () => ({ wasmLoaderPath: '/vision/wasm/mock' }) },
    PoseLandmarker: {},
    HandLandmarker: { createFromOptions: async (_: unknown, { numHands }: { numHands: number }) => ({
      detectForVideo: () => ({ landmarks: Array(Math.min(inView, numHands)).fill([]), worldLandmarks: [] }),
    }) },
  }))
  try {
    await import('../src/inference.worker')
    await vi.waitFor(() => expect(packets.shift()).toEqual({ type: 'ready' }))
    let time = 0
    const look = () => {
      time += 33
      worker.onmessage?.({ data: { image: { width: 480, height: 360, close() {} }, time, campaign: true, body: false } })
      const packet = packets.shift()
      return packet?.type === 'frame' ? { used: packet.frame.looked, found: packet.frame.hands.length } : { used: 0, found: -1 }
    }
    const alone = Array.from({ length: 60 }, look)
    expect(alone.slice(0, 15).every(frame => frame.used === 2)).toBe(true) // half a second before it believes it
    const settled = alone.slice(20)
    expect(settled.filter(frame => frame.used === 1).length).toBeGreaterThan(settled.length * .8)
    expect(settled.some(frame => frame.used === 2)).toBe(true) // and it keeps looking for the other hand
    for (let late = 0; late < 9; late++) { // wherever in the cycle the second hand comes up
      inView = 1
      for (let i = 0; i < 30 + late; i++) look()
      inView = 2
      const from = time
      while (look().found < 2 && time - from < 600) { /* next frame */ }
      expect(time - from).toBeLessThanOrEqual(300)
      expect(look()).toEqual({ used: 2, found: 2 })
    }
  } finally {
    vi.doUnmock('@mediapipe/tasks-vision')
    vi.unstubAllGlobals()
  }
})
