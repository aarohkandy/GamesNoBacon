import { expect, it, vi } from 'vitest'
import type { InferenceMessage } from '../src/inference-protocol'

it('reports the size of each actual inference bitmap and closes it locally', async () => {
  const packets: InferenceMessage[] = []
  const worker = {
    postMessage: (message: InferenceMessage) => packets.push(message),
    onmessage: undefined as ((message: { data: { image: unknown; time: number } }) => void) | undefined,
  }
  vi.stubGlobal('self', worker)
  vi.stubGlobal('fetch', vi.fn())
  vi.doMock('@mediapipe/tasks-vision', () => ({
    FilesetResolver: { forVisionTasks: async () => ({ wasmLoaderPath: '/vision/wasm/mock' }) },
    PoseLandmarker: { createFromOptions: async () => ({
      detectForVideo: () => ({ landmarks: [], close() {} }),
    }) },
    HandLandmarker: { createFromOptions: async () => ({}) },
  }))
  try {
    await import('../src/inference.worker')
    await vi.waitFor(() => expect(packets.shift()).toEqual({ type: 'ready' }))
    let time = 0
    for (const [width, height] of [[1920, 1080], [640, 360], [960, 720]]) {
      const image = { width, height, close: vi.fn() }
      time += 50
      worker.onmessage?.({ data: { image, time } })
      expect(image.close).toHaveBeenCalledOnce()
      expect(packets.shift()).toEqual({
        type: 'frame', frame: { time, poses: [], hands: [], sourceWidth: width, sourceHeight: height },
      })
    }
  } finally {
    vi.doUnmock('@mediapipe/tasks-vision')
    vi.unstubAllGlobals()
  }
})
