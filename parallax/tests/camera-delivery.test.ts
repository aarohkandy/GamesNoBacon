import { afterEach, expect, it, vi } from 'vitest'
import { LocalCamera } from '../src/camera'
import type { Capture, InferenceMessage } from '../src/inference-protocol'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

async function cameraFixture(onError: (message: string) => void = message => { throw Error(message) }) {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const sent: number[] = []
  const delivered: number[] = []
  let now = 1000
  let callback: () => void
  let reply: (data: InferenceMessage) => void
  const track = Object.assign(new EventTarget(), { readyState: 'live', muted: false, stop() { track.readyState = 'ended' } })
  const page = Object.assign(new EventTarget(), { hidden: false })
  const video = {
    srcObject: null,
    play: async () => {}, pause() {}, readyState: 4, currentTime: 0, videoWidth: 960, videoHeight: 720,
    requestVideoFrameCallback(fn: () => void) { callback = fn; return 1 },
    cancelVideoFrameCallback() {},
  }
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] }
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => stream } })
  vi.stubGlobal('performance', { now: () => now })
  vi.stubGlobal('window', Object.assign(new EventTarget(), { setTimeout, clearTimeout }))
  vi.stubGlobal('document', page)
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
  const camera = new LocalCamera(video as unknown as HTMLVideoElement, frame => delivered.push(frame.capturedAt), onError)
  await camera.start()
  return {
    camera, sent, track, video, delivered,
    hide(hidden: boolean) {
      page.hidden = hidden
      page.dispatchEvent(new Event('visibilitychange'))
    },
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

it.each(['no initial callback', 'frozen video', 'muted camera', 'unresponsive worker'])(
  'releases the stream and reports a visible stall once for %s', async failure => {
    const errors: string[] = []
    const { camera, track, video, expose, finish } = await cameraFixture(message => errors.push(message))
    try {
      if (failure !== 'no initial callback') {
        await expose(1000)
        await finish(1050)
      }
      if (failure === 'muted camera') {
        track.muted = true
        track.dispatchEvent(new Event('mute'))
      }
      if (failure === 'unresponsive worker') await expose(1100)
      vi.advanceTimersByTime(3999)
      if (failure === 'frozen video') await expose(5049, 1)
      expect(errors).toEqual([])
      expect(track.readyState).toBe('live')
      vi.advanceTimersByTime(1)
      expect(errors).toHaveLength(1)
      expect(track.readyState).toBe('ended')
      expect(video.srcObject).toBeNull()
      expect(vi.getTimerCount()).toBe(0)
      vi.advanceTimersByTime(12000)
      expect(errors).toHaveLength(1)
    } finally { camera.stop() }
  },
)

it('suspends the deadline while hidden and only accepts a fresh exposure after returning', async () => {
  const { camera, track, sent, delivered, video, expose, finish, hide } = await cameraFixture()
  try {
    await expose(1000)
    await expose(1100)
    hide(true)
    vi.advanceTimersByTime(12000)
    expect(track.readyState).toBe('live')
    video.currentTime = 13.1
    hide(false)
    await finish(13101)
    await expose(13102, 13.1)
    expect(sent).toEqual([1000])
    expect(delivered).toEqual([1100]) // Only the empty suspension event.
    vi.advanceTimersByTime(3500)
    await expose(16600)
    await finish(16640)
    vi.advanceTimersByTime(3500)
    expect(delivered).toEqual([1100, 16600])
    expect(track.readyState).toBe('live')
  } finally { camera.stop() }
})

it('starts a full new deadline on return even if the camera never sends another frame', async () => {
  const errors: string[] = []
  const { camera, hide, track } = await cameraFixture(message => errors.push(message))
  try {
    vi.advanceTimersByTime(3900)
    hide(true)
    vi.advanceTimersByTime(6000)
    hide(false)
    vi.advanceTimersByTime(3999)
    expect(errors).toEqual([])
    vi.advanceTimersByTime(1)
    expect(errors).toHaveLength(1)
    expect(track.readyState).toBe('ended')
  } finally { camera.stop() }
})

it('cancels the deadline and ignores late frames and visibility changes on exit', async () => {
  const { camera, hide, track, delivered, expose, finish } = await cameraFixture()
  await expose(1000)
  camera.stop()
  await finish(1100)
  hide(true)
  hide(false)
  expect(vi.getTimerCount()).toBe(0)
  vi.advanceTimersByTime(12000)
  expect(delivered).toEqual([])
  expect(track.readyState).toBe('ended')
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
