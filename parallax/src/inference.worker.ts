import { FilesetResolver, HandLandmarker, PoseLandmarker } from '@mediapipe/tasks-vision'
import type { Capture, InferenceMessage } from './inference-protocol'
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

async function initialize() {
  const runtime = await FilesetResolver.forVisionTasks('/vision/wasm', true)
  const pose = await PoseLandmarker.createFromOptions(runtime, {
    baseOptions: { modelAssetPath: '/vision/pose_landmarker_lite.task', delegate: 'CPU' },
    runningMode: 'VIDEO',
    numPoses: 2,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
    outputSegmentationMasks: false,
  })
  // Initializing a task consumes the loader's global ModuleFactory. A distinct
  // module URL runs its initializer again while reusing the same WASM binary.
  const makeHands = (delegate: 'CPU' | 'GPU') => HandLandmarker.createFromOptions({
    ...runtime, wasmLoaderPath: runtime.wasmLoaderPath + '?hands-' + delegate,
  }, {
    baseOptions: { modelAssetPath: '/vision/hand_landmarker.task', delegate },
    runningMode: 'VIDEO',
    numHands: 2,
    minHandDetectionConfidence: 0.45,
    minHandPresenceConfidence: 0.45,
    minTrackingConfidence: 0.5,
  })
  // The campaign times the GPU against the CPU on the player's own machine for the
  // first two seconds, taking turns, and keeps whichever is faster there.
  type Runner = { name: string; task: HandLandmarker; times: number[] }
  const runners: Runner[] = [{ name: 'CPU', task: await makeHands('CPU'), times: [] }]
  // The GPU one joins when (and if) it is ready; play never waits for it.
  const addGpu = () => void makeHands('GPU').then(
    task => { runners.unshift({ name: 'GPU', task, times: [] }) },
    error => console.warn('GPU hand tracking unavailable, using the CPU', error))
  let turn = 0, trialFrom = 0
  const median = (list: number[]) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? Infinity
  function keep(winner: Runner) {
    for (const other of runners) if (other !== winner) other.task.close()
    runners.splice(0, runners.length, winner)
  }
  function track(image: ImageBitmap, time: number) {
    // only once the CPU one is answering: if the GPU stalls, the page restarts on the CPU within seconds
    if (turn === 10 && self.name === 'campaign') addGpu()
    const runner = runners[turn++ % runners.length]
    const start = performance.now()
    let found
    try {
      found = runner.task.detectForVideo(image, time)
    } catch (error) {
      if (runners.length < 2) throw error
      console.warn(runner.name + ' hand tracking failed', error)
      keep(runners.find(r => r !== runner)!)
      return undefined
    }
    const ms = performance.now() - start
    runner.times.push(ms)
    trialFrom ||= start
    // the first runs compile shaders and do not count
    if (runners.length > 1 && start - trialFrom > 2000 && runners.every(r => r.times.length > 8)) {
      keep(runners.reduce((a, b) => median(a.times.slice(3)) <= median(b.times.slice(3)) ? a : b))
    }
    return { landmarks: found.landmarks, worldLandmarks: found.worldLandmarks, tracker: runner.name, ms }
  }

  const cadence = new HandCadence()
  let count = 0
  self.onmessage = ({ data }: MessageEvent<Capture>) => {
    const { image, time, campaign, body: wantBody = true } = data
    try {
      // Browser negotiation and adaptive resizing can change the input size.
      // Read the actual bitmap before either model consumes it.
      const { width: sourceWidth, height: sourceHeight } = image
      // Campaign: hands never wait on a pose, and pose (for lean) only runs every 4th frame.
      const body = wantBody && (!campaign || count++ % 4 === 0) ? pose.detectForVideo(image, time) : undefined
      try {
        const poses = body?.landmarks ?? []
        const found = campaign || cadence.shouldRun(poses, time) ? track(image, time) : undefined
        send({ type: 'frame', frame: { time, sourceWidth, sourceHeight, poses, hands: found?.landmarks ?? [],
          world: found?.worldLandmarks, tracker: found?.tracker, ms: found?.ms } })
      } finally {
        body?.close()
      }
    } catch (error) {
      report(error)
    } finally {
      image.close()
    }
  }
  // Run the hands once now, so the first real picture is not the one that waits for the model to compile.
  // Only a warm-up: if it cannot run, the first real frame reports what is wrong.
  try {
    const blank = new OffscreenCanvas(64, 48)
    blank.getContext('2d')
    runners[0].task.detectForVideo(blank, 0)
  } catch (error) {
    console.warn('Hand warm-up skipped', error)
  }
  send({ type: 'ready' })
}

initialize().catch(report)
