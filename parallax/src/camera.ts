import type { Capture, Feed, InferenceMessage } from './inference-protocol'
import type { Landmark } from './tracking'
import { FrameClock, type DeliveredFrame } from './camera-timing'

const TARGET_FPS = 24
const BODY_EVERY = 500 // the body (the hands' window in follow.ts, and leaning) is looked at twice a second
const FRAME_TIMEOUT = 4000
const INITIALIZATION_TIMEOUT = 60000 // a busy laptop loads the models slowly

/** The error's name says why there is no picture: 'denied', 'missing' or 'busy'. Anything else is the tracking. */
const named = (name: string, message: string) => Object.assign(new Error(message), { name })

function cameraError(error: unknown): Error {
  if (error instanceof DOMException) {
    switch (error.name) {
      case 'NotAllowedError':
      case 'SecurityError':
        return named('denied', 'Camera access was denied. Allow camera access in your browser and macOS Privacy settings, or play with the keyboard.')
      case 'NotFoundError':
      case 'OverconstrainedError':
        return named('missing', 'No camera was found. Connect a camera or play with the keyboard.')
      case 'NotReadableError':
      case 'AbortError':
        return named('busy', 'The camera is busy or disconnected. Close other camera apps, then try again.')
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
    readonly options: { campaign?: boolean; body?: boolean; gpu?: boolean; page?: boolean } = {},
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
        // the campaign asks for a large picture: its hand models are given a window cut from it (follow.ts)
        width: { ideal: this.options.campaign ? 1280 : 960 }, height: { ideal: 720 }, frameRate: this.options.campaign ? { ideal: 60 } : { ideal: 30, max: 30 },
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
      if (!track || track.readyState !== 'live') throw named('missing', 'The camera disconnected. Try again.')
      // some cameras can only send the large picture slowly: a quick small one is worth more
      if (this.options.campaign && (track.getSettings?.().frameRate ?? 30) < 24) {
        await track.applyConstraints({ width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } }).catch(() => {})
        signal.throwIfAborted()
      }
      video.muted = true
      video.playsInline = true
      video.srcObject = stream
      signal.addEventListener('abort', () => {
        video.pause()
        video.srcObject = null
      }, { once: true })
      // Vite only bundles a worker whose options are literal, hence the two calls.
      const { campaign } = this.options
      const worker = !campaign ? new Worker(new URL('./inference.worker.ts', import.meta.url), { type: 'module' })
        : this.options.gpu === true ? new Worker(new URL('./inference.worker.ts', import.meta.url), { type: 'module', name: 'hands-gpu' })
        : new Worker(new URL('./inference.worker.ts', import.meta.url), { type: 'module', name: 'hands' })
      signal.addEventListener('abort', () => worker.terminate(), { once: true })

      // The body gets a worker of its own; without it there is no leaning, and play goes on.
      const body = campaign && this.options.body !== false
        ? new Worker(new URL('./inference.worker.ts', import.meta.url), { type: 'module', name: 'body' }) : undefined
      let poses: Landmark[][] = []
      let bodyReady = false, bodyBusy = false, bodySent = -Infinity
      if (body) {
        signal.addEventListener('abort', () => body.terminate(), { once: true })
        body.onerror = event => console.warn('Body tracking unavailable, no leaning', event.message)
        body.onmessage = ({ data }: MessageEvent<InferenceMessage>) => {
          if (data.type === 'ready') bodyReady = true
          else if (data.type === 'frame') {
            poses = data.frame.poses
            bodyBusy = false
            worker.postMessage({ people: poses }) // where the player is, for the hands' window
          }
          else if (data.type === 'error') console.warn('Body tracking stopped, no leaning', data.message)
        }
      }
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
        if (data.type === 'body') {
          // the hands' reader has a picture for the body; one at a time, and none if its model never came
          if (!body || !bodyReady || bodyBusy) return data.image.close()
          bodyBusy = true
          return body.postMessage({ image: data.image, time: data.time, campaign: true, body: true } satisfies Capture, [data.image])
        }
        if (data.type === 'error') {
          console.error('Local inference failed', data.message)
          return fail('Local tracking failed. Restart camera control or play with the keyboard.')
        }
        window.clearTimeout(frameTimer)
        busy = false
        answered = true
        if (streaming) watch()
        if (!track.muted && !document.hidden && data.frame.time > suspendedAt) {
          // each look at the body is used once
          const frame = poses.length ? { ...data.frame, poses } : data.frame
          poses = []
          this.onFrame(clock.deliver(frame, performance.now()))
        }
      }
      // Chrome can hand the camera's frames to a worker without the page's drawing loop in between.
      const Processor = (globalThis as { MediaStreamTrackProcessor?: new (init: { track: MediaStreamTrack; maxBufferSize: number }) => { readable: ReadableStream<VideoFrame> } }).MediaStreamTrackProcessor
      let streaming = false
      const watch = () => {
        window.clearTimeout(frameTimer)
        frameTimer = window.setTimeout(() => {
          if (track.muted || document.hidden) watch()
          else fail('Tracking stopped responding. Restart camera control.')
        }, answered ? FRAME_TIMEOUT : FRAME_TIMEOUT * 5)
      }
      // One reader of the camera: the hands' worker reads it and hands small pictures back for the body.
      const feed = () => {
        const copy = track.clone()
        signal.addEventListener('abort', () => copy.stop(), { once: true })
        const { readable } = new Processor!({ track: copy, maxBufferSize: 1 })
        const message: Feed = { frames: readable, origin: performance.timeOrigin, body: body ? BODY_EVERY : 0 }
        worker.postMessage(message, [readable])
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
        if (body && bodyReady && !bodyBusy && time - bodySent >= BODY_EVERY && !track.muted && !document.hidden && video.readyState >= 2) {
          bodySent = time
          bodyBusy = true
          createImageBitmap(video, { resizeWidth: 320, resizeHeight: Math.round(video.videoHeight * 320 / video.videoWidth), resizeQuality: 'low' })
            .then(image => signal.aborted ? image.close() : body.postMessage({ image, time, campaign: true, body: true } satisfies Capture, [image]))
            .catch(() => { bodyBusy = false })
        }
        if (busy || track.muted || document.hidden || video.readyState < 2 ||
            video.currentTime === lastVideoTime || time - lastSent < interval) return
        lastVideoTime = video.currentTime
        lastSent = time
        busy = true
        // the very first picture compiles the model, which can take far longer than the rest
        frameTimer = window.setTimeout(() => fail('Tracking stopped responding. Restart camera control.'), answered ? FRAME_TIMEOUT : FRAME_TIMEOUT * 5)
        const { videoWidth: width, videoHeight: height } = video
        // the campaign's worker cuts its window from the whole picture itself
        const size: ImageBitmapOptions = campaign ? {} : clock.bitmapOptions(width, height)
        createImageBitmap(video, size).then(image => {
          if (signal.aborted) return image.close()
          const capture: Capture = { image, time, campaign, body: !campaign && this.options.body }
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
      if (campaign && Processor && !this.options.page) {
        try {
          feed()
          streaming = true
          watch()
        } catch (error) {
          console.warn('Reading the camera in the worker is not possible here', error)
        }
      }
      if (!streaming) schedule()
    } catch (error) {
      if (signal.aborted) throw signal.reason
      this.stop()
      throw cameraError(error)
    }
  }
}
