import { afterEach, expect, it, vi } from 'vitest'
import { LocalCamera } from '../src/camera'
import type { Capture, InferenceMessage } from '../src/inference-protocol'

afterEach(() => vi.unstubAllGlobals())

async function cameraFixture() {
  const sent: number[] = []
  let now = 1000
  let callback: () => void
  let reply: (data: InferenceMessage) => void
  const track = Object.assign(new EventTarget(), { readyState: 'live', muted: false, stop() {} })
  const video = {
    play: async () => {}, pause() {}, readyState: 4, currentTime: 0, videoWidth: 960, videoHeight: 720,
    requestVideoFrameCallback(fn: () => void) { callback = fn; return 1 },
    cancelVideoFrameCallback() {},
  }
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] }
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => stream } })
  vi.stubGlobal('performance', { now: () => now })
  vi.stubGlobal('window', Object.assign(new EventTarget(), { setTimeout, clearTimeout }))
  vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false }))
  vi.stubGlobal('OffscreenCanvas', class {})
  vi.stubGlobal('createImageBitmap', async () => ({ close() {} }))
  vi.stubGlobal('Worker', class {
    onmessage!: (event: { data: InferenceMessage }) => void
    constructor() {
      reply = data => this.onmessage({ data })
      queueMicrotask(() => reply({ type: 'ready' }))
    }
    postMessage({ time }: Capture) { sent.push(time) }
    terminate() {}
  })
  const camera = new LocalCamera(video as unknown as HTMLVideoElement, () => {}, message => { throw Error(message) })
  await camera.start()
  return {
    camera, sent, track,
    async expose(t: number, videoTime = t / 1000) {
      now = t
      video.currentTime = videoTime
      callback()
      await Promise.resolve()
    },
    async finish(t: number) {
      now = t
      reply({ type: 'frame', frame: { time: sent.at(-1)!, poses: [], hands: [] } })
      await Promise.resolve()
    },
  }
}

it('uses a fresh exposure that arrived just before worker completion, without resetting its age', async () => {
  const { camera, expose, finish, sent } = await cameraFixture()
  try {
    await expose(1000)
    await expose(1100)
    expect(sent).toEqual([1000])
    await finish(1104)
    expect(sent).toEqual([1000, 1100])
    await expose(1200)
    await finish(1209)
    expect(sent).toEqual([1000, 1100, 1200])
  } finally { camera.stop() }
})

it('keeps one inference in flight and discards superseded, stale and pre-mute exposures', async () => {
  const { camera, expose, finish, track, sent } = await cameraFixture()
  try {
    await expose(1000)
    await expose(1100)
    await expose(1200)
    await finish(1210)
    expect(sent).toEqual([1000, 1200])
    await expose(1300)
    await expose(1495, 1.3) // A second poll of the same frozen video frame.
    await finish(1500)
    expect(sent).toHaveLength(2)
    await expose(1600)
    await expose(1700)
    track.dispatchEvent(new Event('mute'))
    await finish(1708)
    await expose(1800)
    expect(sent).toEqual([1000, 1200, 1600, 1800])
  } finally { camera.stop() }
})
