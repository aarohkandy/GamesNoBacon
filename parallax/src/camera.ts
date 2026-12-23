import type { Capture, InferenceMessage } from './inference-protocol'
import { FrameClock, type DeliveredFrame } from './camera-timing'

const TARGET_FPS = 24
const FRAME_TIMEOUT = 4000
const INITIALIZATION_TIMEOUT = 60000 // a busy laptop loads the models slowly

function cameraError(error: unknown): Error {
  if (error instanceof DOMException) {
    switch (error.name) {
      case 'NotAllowedError':
      case 'SecurityError':
        return new Error('Camera access was denied. Allow camera access in your browser and macOS Privacy settings, or play with the keyboard.')
      case 'NotFoundError':
      case 'OverconstrainedError':
        return new Error('No camera was found. Connect a camera or play with the keyboard.')
      case 'NotReadableError':
      case 'AbortError':
        return new Error('The camera is busy or disconnected. Close other camera apps, then try again.')
    }
  }
  return error instanceof Error ? error : new Error('Camera unavailable. You can still play with the keyboard.')
}

/** No device or model access occurs before an explicit call to start(). */
export class LocalCamera {
  private session?: AbortController
  private clock?: FrameClock
  get underLoad() { return this.clock?.underLoad ?? false }
  get limitRendering() { return this.clock?.limitRendering ?? false }

  constructor(
    private readonly video: HTMLVideoElement,
    private readonly onFrame: (frame: DeliveredFrame) => void,
    private readonly onError: (message: string) => void,
    // Campaign (BLACKOUT) cadence: 30 fps, 640 px, hands on every frame, no pose gate.
    readonly options: { campaign?: boolean; body?: boolean; gpu?: boolean } = {},
  ) {}

  stop() {
    this.session?.abort()
    this.session = undefined
    this.clock = undefined
  }

  async start(): Promise<void> {
    this.stop()
    if (!navigator.mediaDevices?.getUserMedia || !globalThis.createImageBitmap || !globalThis.OffscreenCanvas) {
      throw new Error('Use an up-to-date browser on localhost for camera play, or play with the keyboard.')
    }
    const session = new AbortController()
    const { signal } = session
    this.session = session
    const { video } = this
    // Permission dialogs are not abortable. Settle start() on cancellation and
    // immediately close any stream that arrives after the player has opted out.
    const cancelled = new Promise<never>((_, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
    })
    const permission = navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: 'user' },
        width: { ideal: this.options.campaign ? 640 : 960 }, height: { ideal: this.options.campaign ? 480 : 720 }, frameRate: this.options.campaign ? { ideal: 60 } : { ideal: 30, max: 30 },
      },
    }).then(stream => {
      const release = () => stream.getTracks().forEach(track => track.stop())
      if (signal.aborted) release()
      else signal.addEventListener('abort', release, { once: true })
      return stream
    })
    try {
      const stream = await Promise.race([permission, cancelled])
      signal.throwIfAborted()
      const track = stream.getVideoTracks()[0]
      if (!track || track.readyState !== 'live') throw new Error('The camera disconnected. Try again.')
      video.muted = true
      video.playsInline = true
      video.srcObject = stream
      signal.addEventListener('abort', () => {
        video.pause()
        video.srcObject = null
      }, { once: true })
      // Vite only bundles a worker whose options are literal, hence the two calls.
      const worker = this.options.campaign && this.options.gpu !== false
        ? new Worker(new URL('./inference.worker.ts', import.meta.url), { type: 'module', name: 'campaign' })
        : new Worker(new URL('./inference.worker.ts', import.meta.url), { type: 'module' })
      signal.addEventListener('abort', () => worker.terminate(), { once: true })

      const { campaign } = this.options
      // A little under the frame period, so timer jitter does not halve a 30 fps camera.
      const interval = campaign ? 1000 / 60 - 6 : 1000 / TARGET_FPS
      const clock = new FrameClock()
      this.clock = clock
      let suspendedAt = -Infinity
      let running = false
      let answered = false
      let busy = false
      let lastSent = -Infinity
      let frameTimer = 0
      let ready!: () => void
      let rejectStartup!: (error: Error) => void
      const models = new Promise<void>((resolve, reject) => {
        ready = resolve
        rejectStartup = reject
      })
      const fail = (message: string) => {
        if (signal.aborted) return
        if (!running) {
          rejectStartup(new Error(message))
          return
        }
        this.stop()
        this.onError(message)
      }
      track.addEventListener('ended', () => fail('Camera disconnected. Reconnect and calibrate again.'), { signal })
      window.addEventListener('pagehide', () => this.stop(), { signal })
      const suspend = () => {
        suspendedAt = performance.now()
        if (running) this.onFrame({ time: suspendedAt, capturedAt: suspendedAt, poses: [], hands: [] })
      }
      track.addEventListener('mute', suspend, { signal })
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) suspend()
      }, { signal })
      worker.onerror = event => {
        console.error('Local tracking worker failed', event.message)
        fail('Local tracking could not start. Reload the game or play with the keyboard.')
      }
      worker.onmessageerror = () => fail('Camera data could not be read. Restart camera control.')
      worker.onmessage = ({ data }: MessageEvent<InferenceMessage>) => {
        if (signal.aborted) return
        if (data.type === 'ready') return ready()
        if (data.type === 'error') {
          console.error('Local inference failed', data.message)
          return fail('Local tracking failed. Restart camera control or play with the keyboard.')
        }
        window.clearTimeout(frameTimer)
        busy = false
        answered = true
        if (!track.muted && !document.hidden && data.frame.time > suspendedAt) {
          this.onFrame(clock.deliver(data.frame, performance.now()))
        }
      }

      const timeout = new Promise<never>((_, reject) => {
        frameTimer = window.setTimeout(() => reject(new Error('Camera startup timed out. Retry or play with the keyboard.')), INITIALIZATION_TIMEOUT)
      })
      signal.addEventListener('abort', () => window.clearTimeout(frameTimer), { once: true })
      await Promise.race([Promise.all([video.play(), models]), timeout, cancelled])
      signal.throwIfAborted()
      window.clearTimeout(frameTimer)
      running = true

      // Keep at most one image in flight. Dropping intermediate frames instead
      // of queueing them avoids replaying old gestures when the CPU is busy.
      let callback = 0
      let lastVideoTime = -1
      const schedule = () => {
        callback = video.requestVideoFrameCallback
          ? video.requestVideoFrameCallback(sample)
          : requestAnimationFrame(sample)
      }
      const sample = () => {
        if (signal.aborted) return
        schedule()
        const time = performance.now()
        if (busy || track.muted || document.hidden || video.readyState < 2 ||
            video.currentTime === lastVideoTime || time - lastSent < interval) return
        lastVideoTime = video.currentTime
        lastSent = time
        busy = true
        // the very first picture compiles the model, which can take far longer than the rest
        frameTimer = window.setTimeout(() => fail('Tracking stopped responding. Restart camera control.'), answered ? FRAME_TIMEOUT : FRAME_TIMEOUT * 5)
        const { videoWidth: width, videoHeight: height } = video
        const size: ImageBitmapOptions = campaign && width > 480
          ? { resizeWidth: 480, resizeHeight: Math.round(height * 480 / width), resizeQuality: 'low' }
          : clock.bitmapOptions(width, height)
        createImageBitmap(video, size).then(image => {
          if (signal.aborted) return image.close()
          const capture: Capture = { image, time, campaign, body: this.options.body }
          worker.postMessage(capture, [image])
        }).catch(error => {
          if (signal.aborted) return
          console.error('Camera image capture failed', error)
          fail('Camera frames are unavailable. Restart camera control.')
        })
      }
      signal.addEventListener('abort', () => {
        if (video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(callback)
        else cancelAnimationFrame(callback)
      }, { once: true })
      schedule()
    } catch (error) {
      if (signal.aborted) throw signal.reason
      this.stop()
      throw cameraError(error)
    }
  }
}
