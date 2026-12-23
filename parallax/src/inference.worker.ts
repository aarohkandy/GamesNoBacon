import { FilesetResolver, HandLandmarker, PoseLandmarker } from '@mediapipe/tasks-vision'
import type { Capture, Feed, InferenceMessage } from './inference-protocol'
import { HandCadence } from './camera-timing'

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

function send(message: InferenceMessage) {
  self.postMessage(message)
}

function report(error: unknown) {
  send({ type: 'error', message: error instanceof Error ? error.message : String(error) })
}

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
  const makeHands = (delegate: 'CPU' | 'GPU', numHands = 2) => HandLandmarker.createFromOptions({
    ...runtime, wasmLoaderPath: runtime.wasmLoaderPath + '?hands-' + delegate + numHands,
  }, {
    baseOptions: { modelAssetPath: '/vision/hand_landmarker.task', delegate },
    runningMode: 'VIDEO',
    numHands,
    minHandDetectionConfidence: 0.45,
    minHandPresenceConfidence: 0.45,
    minTrackingConfidence: 0.5,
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
  function track(image: ImageBitmap, time: number) {
    const one = loaded.get(tracker + 1)
    const single = !!one && alone >= 0 && time - alone >= ALONE && time - looked < LOOK
    if (!single) looked = time
    const by = forced?.delegate ?? tracker
    const hunting = forced?.numHands ?? (single ? 1 : 2)
    const task = forced ? loaded.get(by + hunting)! : single ? one : hands!
    const start = performance.now()
    const found = task.detectForVideo(image, time)
    const ms = performance.now() - start
    const count = found.landmarks?.length ?? 0
    if (count !== 1) alone = -1
    else if (alone < 0) alone = time
    return { landmarks: found.landmarks, worldLandmarks: found.worldLandmarks, tracker: by, ms, looked: hunting }
  }

  const cadence = new HandCadence()
  function run(image: ImageBitmap, time: number, campaign: boolean, wantBody: boolean) {
    try {
      // Browser negotiation and adaptive resizing can change the input size.
      // Read the actual bitmap before either model consumes it.
      const { width: sourceWidth, height: sourceHeight } = image
      const body = wantBody ? pose?.detectForVideo(image, time) : undefined
      try {
        const poses = body?.landmarks ?? []
        const found = hands && (campaign || cadence.shouldRun(poses, time)) ? track(image, time) : undefined
        send({ type: 'frame', frame: { time, sourceWidth, sourceHeight, poses, hands: found?.landmarks ?? [],
          world: found?.worldLandmarks, tracker: found?.tracker, ms: found?.ms, looked: found?.looked } })
      } finally {
        body?.close()
      }
    } catch (error) {
      report(error)
    } finally {
      image.close()
    }
  }

  let inputWidth = 480
  // The camera read here, newest frame only: what arrives while a model runs replaces the one before.
  async function pull({ frames, origin, every }: Feed) {
    const reader = frames.getReader()
    let last = 0
    for (;;) {
      const { value: frame, done } = await reader.read()
      if (done) return
      // on the page's clock; MediaPipe wants each time later than the one before
      const time = last = Math.max(last + 1, performance.timeOrigin + performance.now() - origin)
      let image: ImageBitmap
      try {
        const { displayWidth: width, displayHeight: height } = frame
        image = await createImageBitmap(frame, width > inputWidth ? { resizeWidth: inputWidth, resizeHeight: Math.round(height * inputWidth / width), resizeQuality: 'low' } : {})
      } finally {
        frame.close()
      }
      run(image, time, true, role === 'body')
      if (every) await new Promise(wait => setTimeout(wait, every))
    }
  }

  self.onmessage = ({ data }: MessageEvent<Capture | Feed | { width: number } | { force: Choice | undefined }>) => {
    if ('frames' in data) return void pull(data).catch(report)
    if ('width' in data) return void (inputWidth = data.width)
    if ('force' in data) {
      const { force } = data
      return void (force ? load(force) : Promise.resolve()).then(() => { forced = force; send({ type: 'ready' }) }, report)
    }
    const { image, time, campaign = false, body = true } = data
    run(image, time, campaign, body)
  }
  if (role === 'hands' || role === 'hands-gpu') await load({ delegate: tracker, numHands: 1 }).catch(error => console.warn('One-hand tracking unavailable', error))
  // Run the hands once now, so the first real picture is not the one that waits for the model to compile.
  // Only a warm-up: if it cannot run, the first real frame reports what is wrong.
  try {
    const blank = new OffscreenCanvas(480, 360) // the size real pictures come in
    blank.getContext('2d')
    for (const task of loaded.values()) task.detectForVideo(blank, 0)
  } catch (error) {
    console.warn('Hand warm-up skipped', error)
  }
  send({ type: 'ready' })
}

initialize().catch(report)
