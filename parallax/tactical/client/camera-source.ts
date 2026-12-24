// The webcam as a light-events.js input source: camera, worker, mouse fallback and help around the
// detector in fist.ts. Frames never leave the page.
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore -- the .ts ending lets Node load the detector without a build
import { createFistDetector, type FistOptions, type Frame, type LightEvent, type LightState, type Side } from './fist.ts'
// no DOM until it is called, so this one is safe for Node too
import { personLight } from './camera-light.js'

export type CameraStatus = {
  stream: 'asking' | 'on' | 'denied' | 'missing' | 'busy' | 'frozen'
  model: 'loading' | 'ready' | 'failed'
}
const NO_PICTURE = ['denied', 'missing', 'busy']
const FROZEN_AFTER = 2500 // ms a live picture may stand still
const AWAY_AFTER = 800    // ms without a camera before the mouse has the hands
const REST = .09          // s: how slowly a resting hand is allowed to drift to a new reading

/** A hand at rest is held steadier than the detector's predictor holds it; a real move goes straight through.
 *  Only what is drawn and aimed with between shots: shots carry the detector's own aim. */
export function createSteady() {
  const shown: Partial<Record<Side, { x: number; y: number; yaw: number; pitch: number }>> = {}
  return (light: LightState, dt: number): LightState => {
    const out = { ...light }
    for (const side of ['left', 'right'] as const) {
      const hand = light[side]
      if (!hand.present || !hand.at) { delete shown[side]; continue }
      const { x, y, size } = hand.at, { yaw, pitch } = hand.aim
      let was = shown[side]
      if (!was) was = shown[side] = { x, y, yaw, pitch }
      else {
        // how far off, in hand sizes (x is a fraction of a 4:3 picture's width, size of its height)
        const off = Math.hypot((x - was.x) * 4 / 3, y - was.y) / (size || .1)
        const k = Math.max(1 - Math.exp(-dt / REST), Math.min(1, Math.max(0, (off - .08) / .17)))
        was.x += (x - was.x) * k
        was.y += (y - was.y) * k
        was.yaw += (yaw - was.yaw) * k
        was.pitch += (pitch - was.pitch) * k
      }
      out[side] = { ...hand, at: { x: was.x, y: was.y, size }, aim: { yaw: was.yaw, pitch: was.pitch } }
    }
    return out
  }
}

/** The webcam as an input source. Asks for the camera; rejects with a readable message.
 *  With onSource the source is handed over before the camera starts, `status` says how far it is, and a
 *  camera that will not start is told there instead of rejecting; restart() tries again.
 *  Campaign cadence: 30 fps, hands on every frame, in a window of a 1280 px picture that follows the body
 *  (src/follow.ts). Leaning on the body is only done when asked for (?lean=1). A player with no saved hands is first taken through a five second calibration, and the
 *  mouse takes over the moment it is used.
 *  Frames stay in this page and its worker: nothing is recorded, saved or sent. */
export async function createCameraSource(options: FistOptions & { body?: boolean; gpu?: boolean; calibrate?: boolean; help?: boolean; onSource?: (source: any) => void } = {}) { // eslint-disable-line @typescript-eslint/no-explicit-any
  // Loaded on demand: fist.ts re-exports this file, and Node tools that load the detector must not pull in DOM or worker code.
  const [{ LocalCamera }, { createMouseSource }, { createHelp, createRings }, { runCalibration }] = await Promise.all(
    [import('../../src/camera'), import('./mouse-light.js'), import('./hand-help.js'), import('./hand-calibrate.js')])
  personLight(null)
  const params = new URLSearchParams(location.search)
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  // Chrome only reports new frames for a video that is in the document.
  video.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:.01;pointer-events:none'
  const detector = createFistDetector({ screenAspect: () => innerWidth / innerHeight, ...options })
  let queue: LightEvent[] = []
  const listeners = new Set<(events: LightEvent[]) => void>()
  const stats = { fps: 0, ageMs: 0, error: '', tracker: '', trackMs: 0, drawnAgeMs: 0, drawMs: 16.7, span: null as number | null }
  const lean = options.body ?? params.get('lean') === '1'
  let captured = 0
  let lastFrame = 0
  // Tracked points and times only, for tuning; never a picture.
  let dots: object[] | null = null
  const feed = (frame: Frame) => {
    const events = detector.push(frame)
    dots?.push({ time: frame.time, hands: frame.hands, world: frame.world, seen: frame.seen, width: frame.sourceWidth, height: frame.sourceHeight, reach: frame.reach, events: events.map(e => e.type === 'burst' ? e.type + ':' + e.tier : e.type) })
    queue.push(...events)
    for (const listener of listeners) listener(events)
  }
  let disposed = false, failures = 0, retry = 0, opening = 0
  const status: CameraStatus = { stream: 'asking', model: 'loading' }
  // Without onSource the caller learns of trouble from stats.error (main.js pauses on it). With it, `status` is
  // the word, and play goes on with the mouse.
  const complain = (message: string) => { if (!options.onSource) stats.error = message }
  // the picture can arrive well before the hand model has loaded
  video.addEventListener('loadedmetadata', () => { if (status.stream !== 'frozen') status.stream = 'on' })
  /** Start, or start again. Rejects only for the latest try, and says why in `status`. */
  const open = async () => {
    const mine = ++opening
    if (status.stream !== 'frozen') status.stream = 'asking'
    status.model = 'loading'
    try {
      await camera.start().catch((error: Error) => {
        // denied, missing or busy stays an error; a tracker that would not start gets one more try on the CPU
        if (mine !== opening || NO_PICTURE.includes(error.name)) throw error
        camera.options.gpu = false
        return camera.start()
      })
    } catch (error) {
      if (mine !== opening) return
      const { name, message } = error as Error
      if (NO_PICTURE.includes(name)) status.stream = name as CameraStatus['stream']
      else status.model = 'failed'
      complain(message)
      throw error
    }
    if (mine !== opening) return
    status.stream = 'on'
    status.model = 'ready'
    stats.error = ''
  }
  // A stalled tracker or a dropped camera is started again by itself, on the CPU from then on.
  const recover = (message: string) => {
    complain(message)
    if (status.stream !== 'frozen') status.stream = /disconnected/i.test(message) ? 'missing' : status.stream
    status.model = 'loading'
    if (disposed || failures >= 6) {
      if (!disposed) status.model = 'failed'
      return
    }
    camera.options.gpu = false
    detector.reset()
    clearTimeout(retry)
    retry = window.setTimeout(() => { open().catch((error: Error) => recover(error.message)) }, 500 * ++failures)
  }
  const restart = () => {
    failures = 0
    clearTimeout(retry)
    detector.reset()
    status.stream = 'asking'
    return open().catch(() => {})
  }
  const camera: InstanceType<typeof LocalCamera> = new LocalCamera(video, frame => {
    failures = 0
    const now = performance.now()
    // the first interval is the first estimate: an average rising from nothing calls every camera slow at first
    if (lastFrame) stats.fps += (1000 / Math.max(1, now - lastFrame) - stats.fps) * (stats.fps ? .1 : 1)
    lastFrame = now
    stats.ageMs += (now - frame.capturedAt - stats.ageMs) * .1
    captured = frame.capturedAt
    stats.span = (frame as { span?: number | null }).span ?? null
    if (frame.tracker) stats.tracker = frame.tracker
    const { luma } = frame as { luma?: number }
    if (luma !== undefined) personLight(luma)
    if (frame.ms) stats.trackMs += (frame.ms - stats.trackMs) * .1
    // Events carry the capture time, so capture-to-fire latency is measurable.
    // the body is always watched, for the hands' window and where the head is; leaning on it only when asked for
    feed({ ...frame, time: frame.capturedAt, body: frame.poses[0], poses: lean ? frame.poses : [] })
  }, recover, { campaign: true, body: true,
    // ?gpu=1, ?feed=page and ?lean=1 are for comparing on a real machine
    gpu: options.gpu ?? params.get('gpu') === '1', page: params.get('feed') === 'page' })
  document.body.append(video)
  // A picture can stop moving without any error (another program takes the camera, a driver hangs).
  let seenTime = -1, movedAt = 0
  const watchdog = window.setInterval(() => {
    const now = performance.now()
    if (status.model !== 'ready' || document.hidden || video.currentTime !== seenTime) {
      seenTime = video.currentTime
      movedAt = now
    } else if (now - movedAt > FROZEN_AFTER && status.stream === 'on') {
      status.stream = 'frozen'
      recover('The camera picture stopped moving.')
    }
  }, 500)
  // a camera plugged back in is taken up again without being asked
  const plugged = () => { if (!disposed && (status.stream === 'missing' || status.stream === 'frozen' || status.model === 'failed')) void restart() }
  navigator.mediaDevices?.addEventListener?.('devicechange', plugged)

  // The mouse is always there. Pressing a button or Space hands the night to it for a few seconds.
  const mouse = createMouseSource({ targets: options.targets })
  const HAND_BACK = 4000
  let mouseUntil = -Infinity
  const take = (e: Event) => {
    if ((e.target as Element | null)?.closest?.('button, a, input, dialog, #calibrate')) return
    if (e.type === 'keydown' && (e as KeyboardEvent).code !== 'Space') return
    mouseUntil = performance.now() + HAND_BACK
  }
  for (const type of ['mousedown', 'mouseup', 'keydown', 'keyup']) addEventListener(type, take, true)
  const help = options.help === false ? null : createHelp(video)
  const rings = createRings()
  let helpAt = 0, goneAt = -1
  const steady = createSteady()
  // the light handed out last frame: a place may have taken a hand's light for itself
  let given: { light: LightState; left: number; right: number } | null = null

  const source: any = { // eslint-disable-line @typescript-eslint/no-explicit-any
    video, detector, stats, feed, status, restart,
    /** True while the camera is gone and the mouse has the hands. */
    away: false,
    /** The five second calibration again. */
    calibrate: () => runCalibration(source),
    /** Told of the events of every camera frame, as it arrives. Returns how to stop. */
    listen(listener: (events: LightEvent[]) => void) { listeners.add(listener); return () => { listeners.delete(listener) } },
    record() { dots = [] },
    /** Ends a recording and returns it. */
    recorded() { const out = dots ?? []; dots = null; return out },
    get mouse() { return performance.now() < mouseUntil },
    update(dt: number, now = performance.now()) {
      if (dt > 0) stats.drawMs += (dt * 1000 - stats.drawMs) * .05
      if (captured) stats.drawnAgeMs += (now - captured - stats.drawnAgeMs) * .05
      // a place wrote a small steady light over a hand (road.js, the carried flame): that hand does not shoot
      if (given) for (const side of ['left', 'right'] as const) {
        const c = given.light[side].charge
        detector.hold(side, c !== given[side] && c > 0 && c < 1.2)
      }
      given = null
      const events = queue
      queue = []
      const byMouse = mouse.update(dt, now)
      // a fist held on the button keeps the mouse in charge however long it is held
      if (byMouse.light.right.charge || byMouse.light.left.charge || byMouse.light.left.shield) mouseUntil = Math.max(mouseUntil, performance.now() + HAND_BACK)
      if (status.stream === 'on' && status.model === 'ready') goneAt = -1
      else if (goneAt < 0) goneAt = performance.now()
      source.away = goneAt >= 0 && performance.now() - goneAt > AWAY_AFTER
      if (source.away || performance.now() < mouseUntil) {
        help?.hide()
        rings.hide()
        return byMouse
      }
      const light = steady(detector.state(now), dt)
      if (events.some(e => e.type === 'fizzle')) help?.fizzled(now)
      given = { light, left: light.left.charge, right: light.right.charge }
      rings.show(light)
      if (now - helpAt > 200) {
        helpAt = now
        // a recovered camera is not yet a slow one
        help?.tick(light, stats.fps || 30, now, stats.span)
      }
      return { events, light }
    },
    fill(hand: Side | 'both') {
      if (source.away || performance.now() < mouseUntil) mouse.fill(hand)
      else detector.fill(hand)
    },
    reset() {
      detector.reset()
      mouse.reset()
      mouseUntil = -Infinity
      queue = []
    },
    /** {F, O} once this player's fist and open hand have been learned; save it. */
    get calibration() { return detector.profile },
    dispose() {
      disposed = true
      opening++
      clearTimeout(retry)
      clearInterval(watchdog)
      navigator.mediaDevices?.removeEventListener?.('devicechange', plugged)
      camera.stop()
      video.remove()
      help?.dispose()
      rings.dispose()
      source.lamp?.dispose()
      mouse.dispose()
      for (const type of ['mousedown', 'mouseup', 'keydown', 'keyup']) removeEventListener(type, take, true)
      listeners.clear()
      queue = []
    },
  }
  if (options.onSource) {
    options.onSource(source)
    if (!disposed) await open().catch(() => {})
    return source
  }
  try {
    await open()
  } catch (error) {
    source.dispose()
    throw error
  }
  if (options.calibrate ?? (!options.profile && params.get('calibrate') !== '0')) await runCalibration(source)
  return source
}
