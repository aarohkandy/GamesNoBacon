import { FilesetResolver, HandLandmarker, PoseLandmarker } from '@mediapipe/tasks-vision'
import type { Capture, Feed, InferenceMessage } from './inference-protocol'
import type { Landmark } from './tracking'
import { HandCadence } from './camera-timing'
import { createFollow, toPicture, type Box, type Sighting } from './follow'
import { createLightNet, NET_H, NET_W } from './light-net.js'
import { LIGHT_NET } from './light-net-weights.js'
import { createDarkFix, personLuma } from './dark-picture.js'

// The browser worker is the only place where inference runs. Permit reads of
// packaged assets, blocking even the SDK's optional diagnostics transport.
const fetchAsset = globalThis.fetch.bind(globalThis)
globalThis.fetch = async (input, init) => {
  const request = new Request(input, init)
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith('/vision/')) {
    throw new Error('Only local, read-only vision assets are permitted')
  }
  return fetchAsset(request, { redirect: 'error' })
}

function send(message: InferenceMessage, transfer: Transferable[] = []) {
  self.postMessage(message, { transfer })
}

function report(error: unknown) {
  send({ type: 'error', message: error instanceof Error ? error.message : String(error) })
}

type Picture = ImageBitmap | OffscreenCanvas

// The campaign runs the body in a worker of its own, so the hands never wait for it.
const role = self.name || '' // '' (both, as the first camera mode wants), 'hands', 'hands-gpu' or 'body'

async function initialize() {
  const runtime = await FilesetResolver.forVisionTasks('/vision/wasm', true)
  const pose = role === '' || role === 'body' ? await PoseLandmarker.createFromOptions(runtime, {
    baseOptions: { modelAssetPath: '/vision/pose_landmarker_lite.task', delegate: 'CPU' },
    runningMode: 'VIDEO',
    numPoses: 2,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
    outputSegmentationMasks: false,
  }) : undefined
  // Initializing a task consumes the loader's global ModuleFactory. A distinct
  // module URL runs its initializer again while reusing the same WASM binary.
  // The campaign's throws need a fist that is seen: a clenched hand in dim light scores low. Measured on the
  // hand bench, these find a fist far more often (and the detector's own rules weed out what is not a hand).
  const sure = role ? { detect: 0.25, presence: 0.25, track: 0.3 } : { detect: 0.45, presence: 0.45, track: 0.5 }
  const makeHands = (delegate: 'CPU' | 'GPU', numHands = 2, runningMode: 'VIDEO' | 'IMAGE' = 'VIDEO') => HandLandmarker.createFromOptions({
    ...runtime, wasmLoaderPath: runtime.wasmLoaderPath + '?hands-' + delegate + numHands + runningMode,
  }, {
    baseOptions: { modelAssetPath: '/vision/hand_landmarker.task', delegate },
    runningMode,
    numHands,
    minHandDetectionConfidence: sure.detect,
    minHandPresenceConfidence: sure.presence,
    minTrackingConfidence: sure.track,
  })
  // The GPU is only used when asked for: it is shared with the game's own drawing.
  let tracker = role === 'hands-gpu' ? 'GPU' as const : 'CPU' as const
  const hands = role === 'body' ? undefined : await makeHands(tracker).catch(error => {
    if (tracker === 'CPU') throw error
    console.warn('GPU hand tracking unavailable, using the CPU', error)
    tracker = 'CPU'
    return makeHands(tracker)
  })
  // With fewer hands in view than it may find, the model searches the whole picture for palms again on
  // every frame. So while only one hand is up, a one-hand tracker takes over, and the two-hand one looks
  // for the other hand a few times a second (soon enough for a burst with both fists).
  const ALONE = 500, LOOK = 250
  type Choice = { delegate: 'CPU' | 'GPU'; numHands: number }
  const loaded = new Map<string, HandLandmarker>()
  if (hands) loaded.set(tracker + 2, hands)
  const load = async ({ delegate, numHands }: Choice) => {
    if (!loaded.has(delegate + numHands)) loaded.set(delegate + numHands, await makeHands(delegate, numHands))
  }
  let forced: Choice | undefined // only for measuring on a real machine
  let alone = -1, looked = -Infinity
  function track(image: Picture, time: number, box: Box) {
    const one = loaded.get(tracker + 1)
    const single = !!one && alone >= 0 && time - alone >= ALONE && time - looked < LOOK
    if (!single) looked = time
    const by = forced?.delegate ?? tracker
    const hunting = forced?.numHands ?? (single ? 1 : 2)
    const task = forced ? loaded.get(by + hunting)! : single ? one : hands!
    const start = performance.now()
    const found = task.detectForVideo(image, time)
    const count = found.landmarks?.length ?? 0
    const landmarks = [...(found.landmarks ?? [])], worldLandmarks = [...(found.worldLandmarks ?? [])]
    if (close && !forced) lookAgain(image, time, landmarks, worldLandmarks, box)
    const ms = performance.now() - start
    if (count !== 1) alone = -1
    else if (alone < 0) alone = time
    return { landmarks, worldLandmarks, tracker: by, ms, looked: hunting }
  }

  // A hand seen a moment ago and not now is looked for once more in a close crop around where it was: the
  // model sees it twice as large there, which is what finds a clenched fist again.
  const LATELY = 1500, CROP = 256
  let close: HandLandmarker | undefined
  const patch = (role === 'hands' || role === 'hands-gpu') && typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(CROP, CROP) : undefined
  const pen = patch?.getContext('2d')
  let recent: { x: number; y: number; size: number; time: number }[] = []  // in pixels of the whole picture
  let rest = 0 // pictures to go before the next second look: it costs a whole second model
  function lookAgain(image: Picture, time: number, landmarks: Landmark[][], world: Landmark[][], box: Box) {
    const { width: w, height: h } = image
    const spot = (hand: Landmark[]) => ({
      x: [0, 5, 9, 13, 17].reduce((a, i) => a + hand[i].x * w, 0) / 5,
      y: [0, 5, 9, 13, 17].reduce((a, i) => a + hand[i].y * h, 0) / 5,
      size: Math.hypot((hand[9].x - hand[0].x) * w, (hand[9].y - hand[0].y) * h), time,
    })
    const near = (a: { x: number; y: number }, b: { x: number; y: number }, within: number) => Math.hypot(a.x - b.x, a.y - b.y) < within * w
    const seen = landmarks.filter(hand => hand.length === 21).map(spot)
    const k = w / box.w  // the window moves, so what is remembered is kept in the picture's own pixels
    const lately = recent.filter(r => time - r.time <= LATELY).map(r => ({ x: (r.x - box.x) * k, y: (r.y - box.y) * k, size: r.size * k, time: r.time }))
      .filter(r => !seen.some(s => near(s, r, .15)))
    const lost = lately.filter(r => !seen.some(s => near(s, r, .12))).sort((a, b) => b.time - a.time)[0]
    if (rest) rest--
    else if (lost && landmarks.length < 2 && pen && patch) {
      rest = 2
      const side = Math.min(h, Math.max(.3 * w, lost.size * 4.5))
      const x0 = Math.max(0, Math.min(w - side, lost.x - side / 2)), y0 = Math.max(0, Math.min(h - side, lost.y - side / 2))
      pen.drawImage(image, x0, y0, side, side, 0, 0, CROP, CROP)
      const again = close!.detect(patch)
      if (again.landmarks.length) {
        const hand = again.landmarks[0].map(p => ({ ...p, x: (p.x * side + x0) / w, y: (p.y * side + y0) / h, z: (p.z ?? 0) * side / w }))
        if (!seen.some(s => near(s, spot(hand), .1))) {
          landmarks.push(hand)
          world.push(again.worldLandmarks[0])
          seen.push(spot(hand))
        }
      }
    }
    recent = [...lately, ...seen].map(r => ({ x: r.x / k + box.x, y: r.y / k + box.y, size: r.size / k, time: r.time }))
  }

  // The second pair of eyes: fist and open hand found in the whole picture, for when MediaPipe loses them.
  const net = patch ? createLightNet(Uint8Array.from(atob(LIGHT_NET), c => c.charCodeAt(0)).buffer) : undefined
  const small = net ? new OffscreenCanvas(NET_W, NET_H).getContext('2d', { willReadFrequently: true }) : undefined
  const grey = new Uint8Array(NET_W * NET_H)
  /** Centres in picture coords 0..1, size in picture heights, [fist, half, open]. */
  function glimpse(image: Picture) {
    if (!net || !small) return undefined
    // fitted inside, not stretched: a hand must keep its shape on a wide camera
    const scale = Math.min(NET_W / image.width, NET_H / image.height)
    const w = image.width * scale, h = image.height * scale, x = (NET_W - w) / 2, y = (NET_H - h) / 2
    small.fillStyle = '#777'
    small.fillRect(0, 0, NET_W, NET_H)
    small.drawImage(image, x, y, w, h)
    const { data } = small.getImageData(0, 0, NET_W, NET_H)
    for (let i = 0; i < grey.length; i++) grey[i] = (data[i * 4] * 77 + data[i * 4 + 1] * 150 + data[i * 4 + 2] * 29) >> 8
    return net.detect(grey).map(q => ({ x: (q.x - x) / w, y: (q.y - y) / h, size: q.size / h, p: q.p }))
  }

  // In a dark room the hand models are given a cleaned, lifted picture at half the size (dark-picture.js).
  const fix = patch ? createDarkFix() : undefined
  const sheet = (w: number, h: number) => new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!
  const probe = fix ? sheet(32, 24) : undefined, cleaned = fix ? sheet(2, 2) : undefined
  let luma = 255, pictures = 0
  function readable(image: ImageBitmap): Picture {
    if (!fix || !probe || !cleaned) return image
    if (pictures++ % 6 === 0) {
      probe.drawImage(image, 0, 0, 32, 24)
      luma = personLuma(probe.getImageData(0, 0, 32, 24).data, 32, 24)
    }
    if (!fix.judge(luma)) return image
    const w = image.width >> 1, h = image.height >> 1
    if (cleaned.canvas.width !== w || cleaned.canvas.height !== h) { cleaned.canvas.width = w; cleaned.canvas.height = h }
    cleaned.drawImage(image, 0, 0, w, h)
    const pixels = cleaned.getImageData(0, 0, w, h)
    fix.apply(pixels.data, w, h)
    cleaned.putImageData(pixels, 0, 0)
    return cleaned.canvas
  }

  // The campaign's hand models look at a window that follows the player (follow.ts); everything is sent on
  // in terms of the whole picture, so nothing downstream knows there was a window.
  const follow = role === 'hands' || role === 'hands-gpu' ? createFollow() : undefined
  type View = Sighting & { width: number; height: number }

  /** The window of the picture, cut at full size and brought to the size the models are given. */
  function cut(source: ImageBitmapSource, { box: { x, y, w, h } }: View) {
    const to = Math.min(inputWidth, w)
    return createImageBitmap(source, x, y, w, h, { resizeWidth: to, resizeHeight: Math.round(h * to / w), resizeQuality: w > 2 * to ? 'medium' : 'low' })
  }
  const look = (width: number, height: number, time: number): View => ({ ...follow!.next(width, height, time), width, height })

  const cadence = new HandCadence()
  function run(image: ImageBitmap, time: number, campaign: boolean, wantBody: boolean, view?: View) {
    try {
      // Browser negotiation and adaptive resizing can change the input size.
      // Read the actual bitmap before either model consumes it.
      const { width: sourceWidth, height: sourceHeight } = view ?? image
      const picture = readable(image)
      const body = wantBody ? pose?.detectForVideo(image, time) : undefined
      try {
        const poses = body?.landmarks ?? []
        const found = hands && (campaign || cadence.shouldRun(poses, time)) ? track(picture, time, view?.box ?? { x: 0, y: 0, w: picture.width, h: picture.height }) : undefined
        const before = performance.now()
        let seen = found && campaign ? glimpse(picture) : undefined
        if (found) found.ms += performance.now() - before // the page's tracking time is both pairs of eyes
        let marks: Landmark[][] = found?.landmarks ?? []
        if (view) {
          const { box, width, height } = view
          marks = marks.map(hand => toPicture(hand, box, width, height))
          seen = seen?.map(q => ({ ...q, x: (box.x + q.x * box.w) / width, y: (box.y + q.y * box.h) / height, size: q.size * box.h / height }))
          follow!.hands(marks, time)
        }
        send({ type: 'frame', frame: { time, sourceWidth, sourceHeight, poses, hands: marks,
          world: found?.worldLandmarks, seen, tracker: found?.tracker, ms: found?.ms, looked: found?.looked,
          reach: view?.reach, span: view?.span, luma: fix ? luma : undefined } })
      } finally {
        body?.close()
      }
    } catch (error) {
      report(error)
    } finally {
      image.close()
    }
  }

  let inputWidth = role === 'body' ? 320 : 480
  // The camera read here, newest frame only: what arrives while a model runs replaces the one before.
  async function pull({ frames, origin, body }: Feed) {
    const reader = frames.getReader()
    let last = 0, asked = -Infinity
    for (;;) {
      const { value: frame, done } = await reader.read()
      if (done) return
      // on the page's clock; MediaPipe wants each time later than the one before
      const time = last = Math.max(last + 1, performance.timeOrigin + performance.now() - origin)
      let image: ImageBitmap
      let view: View | undefined
      try {
        const { displayWidth: width, displayHeight: height } = frame
        if (body && time - asked >= body) {
          asked = time
          const small = await createImageBitmap(frame, { resizeWidth: 320, resizeHeight: Math.round(height * 320 / width), resizeQuality: 'low' })
          send({ type: 'body', image: small, time }, [small])
        }
        if (follow) image = await cut(frame, view = look(width, height, time))
        else image = await createImageBitmap(frame, width > inputWidth ? { resizeWidth: inputWidth, resizeHeight: Math.round(height * inputWidth / width), resizeQuality: 'low' } : {})
      } finally {
        frame.close()
      }
      run(image, time, true, false, view)
    }
  }

  self.onmessage = ({ data }: MessageEvent<Capture | Feed | { people: Landmark[][] } | { width: number } | { force: Choice | undefined }>) => {
    if ('people' in data) return void follow?.people(data.people)
    if ('frames' in data) return void pull(data).catch(report)
    if ('width' in data) return void (inputWidth = data.width)
    if ('force' in data) {
      const { force } = data
      return void (force ? load(force) : Promise.resolve()).then(() => { forced = force; send({ type: 'ready' }) }, report)
    }
    const { image, time, campaign = false, body = true } = data
    if (!follow || !campaign) return run(image, time, campaign, body)
    const view = look(image.width, image.height, time)
    // the whole picture, already the models' size: nothing to cut
    if (view.box.w === image.width && view.box.h === image.height && image.width <= inputWidth) return run(image, time, campaign, body, view)
    cut(image, view).then(window => run(window, time, campaign, body, view), report).finally(() => image.close())
  }
  if (role === 'hands' || role === 'hands-gpu') {
    await load({ delegate: tracker, numHands: 1 }).catch(error => console.warn('One-hand tracking unavailable', error))
    close = await makeHands(tracker, 1, 'IMAGE').catch(error => { console.warn('No second look for lost hands', error); return undefined })
  }
  // Run the hands once now, so the first real picture is not the one that waits for the model to compile.
  // Only a warm-up: if it cannot run, the first real frame reports what is wrong.
  try {
    const blank = new OffscreenCanvas(480, 360) // the size real pictures come in
    blank.getContext('2d')
    for (const task of loaded.values()) task.detectForVideo(blank, 0)
    close?.detect(blank)
    net?.detect(grey)
  } catch (error) {
    console.warn('Hand warm-up skipped', error)
  }
  send({ type: 'ready' })
}

initialize().catch(report)
