// End-to-end camera QA against the production game and its packaged MediaPipe worker.
// Public MediaPipe sample images are downloaded into .cache and are never committed.
// Run with the game serving at http://localhost:4783 or set TACTICAL_URL to a loopback host.
// Free roam: node tests/fixture.browser.mjs
// Tactical: TACTICAL=1 node tests/fixture.browser.mjs
// Add CAMERA_TIMING=1 for per-result frame age, cadence and subject counts.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const root = resolve(import.meta.dirname, '..')
const fixtureDir = resolve(root, '.cache/fixtures')
const videoPath = resolve(fixtureDir, 'camera-sequence.y4m')
const host = new URL(process.env.TACTICAL_URL || 'http://localhost:4783/')
assert.ok(host.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(host.hostname),
  'The fake-camera test requires a local HTTP game server')
const origin = host.origin
const tactical = process.env.TACTICAL === '1'
const mode = tactical ? 'Tactical' : 'Free roam'

function localRequest(request) {
  const url = new URL(request)
  return url.protocol === 'data:' || url.origin === origin ||
    (url.protocol === 'blob:' && url.origin === 'null')
}

const fixtures = [
  {
    name: 'walking_pair.jpg',
    url: 'https://raw.githubusercontent.com/google-ai-edge/mediapipe-samples/main/examples/pose_landmarker/ios/PoseLandmarker/images/walking_pair.jpg',
    sha256: '662f032dd4a4a1b936c4dc807f76279e9c574ed03a95e6771be9ea17d0374abb',
  },
]

const hash = bytes => createHash('sha256').update(bytes).digest('hex')

async function acquireFixture(fixture) {
  const path = resolve(fixtureDir, fixture.name)
  let bytes
  try {
    bytes = await readFile(path)
  } catch {
    const response = await fetch(fixture.url, { redirect: 'error' })
    assert.equal(response.status, 200, `Could not download ${fixture.name}`)
    bytes = Buffer.from(await response.arrayBuffer())
    await writeFile(path, bytes)
  }
  assert.equal(hash(bytes), fixture.sha256, `${fixture.name} checksum changed`)
  return path
}

function makeVideo(pair) {
  // A generous blank lead-in makes model initialization timing irrelevant.
  // The later sequence proves lock, ambiguity, loss, refusal to auto-reassign,
  // and explicit recovery. Twelve fps is sufficient for the 24 fps sampler.
  const graph = [
    '[0:v]setsar=1,format=yuv420p[blank]',
    // The right-hand walker is a neutral, fully clothed, front-facing pose.
    // Crop coordinates are fixed to Google's checksum-pinned 370 x 334 sample.
    '[1:v]crop=185:334:185:0,scale=960:720:force_original_aspect_ratio=decrease,pad=960:720:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,format=yuv420p[single]',
    // Test the original touching pair first. The lite detector can merge them
    // into one pose. Then let the same two people stand farther apart, retaining
    // each full body while inserting background at the point their hands meet.
    '[2:v]split=3[original][a][b]',
    '[original]trim=duration=1.5,setpts=PTS-STARTPTS,scale=960:720:force_original_aspect_ratio=decrease,pad=960:720:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,format=yuv420p[touching]',
    '[a]trim=duration=4.5,setpts=PTS-STARTPTS,crop=132:334:88:0,pad=188:334:0:0:color=black[left]',
    '[b]trim=duration=4.5,setpts=PTS-STARTPTS,crop=132:334:220:0[right]',
    '[left][right]hstack,scale=960:720:force_original_aspect_ratio=decrease,pad=960:720:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,format=yuv420p[pair]',
    '[3:v]setsar=1,format=yuv420p[loss]',
    '[4:v]crop=185:334:185:0,scale=960:720:force_original_aspect_ratio=decrease,pad=960:720:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,format=yuv420p[return]',
    '[blank][single][touching][pair][loss][return]concat=n=6:v=1:a=0[out]',
  ].join(';')
  execFileSync('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y', '-filter_complex_threads', '1',
    '-f', 'lavfi', '-i', 'color=c=0x101820:size=960x720:rate=12:d=12',
    '-threads', '1', '-loop', '1', '-framerate', '12', '-t', '8', '-i', pair,
    '-threads', '1', '-loop', '1', '-framerate', '12', '-t', '6', '-i', pair,
    '-f', 'lavfi', '-i', 'color=c=0x101820:size=960x720:rate=12:d=5',
    '-threads', '1', '-loop', '1', '-framerate', '12', '-t', '12', '-i', pair,
    '-filter_complex', graph, '-map', '[out]', '-threads', '1', '-pix_fmt', 'yuv420p', '-f', 'yuv4mpegpipe', videoPath,
  ], { stdio: 'inherit' })
}

await mkdir(fixtureDir, { recursive: true })
const [pair] = await Promise.all(fixtures.map(acquireFixture))
makeVideo(pair)

const health = await fetch(origin).catch(() => null)
assert.equal(health?.status, 200, `Start Parallax on ${origin} before running this test`)

let browser
try {
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: [
      '--mute-audio',
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      `--use-file-for-fake-video-capture=${videoPath}`,
      '--enable-unsafe-swiftshader',
      '--autoplay-policy=no-user-gesture-required',
    ],
  })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  if (process.env.CAMERA_TIMING === '1') {
    // Test-only observer. The game handles each original message first. Never
    // inspect or record camera pixels, landmarks or identifying information.
    await page.addInitScript(() => {
      window.Worker = class extends Worker {
        constructor(...args) {
          super(...args)
          let previous = 0
          queueMicrotask(() => this.addEventListener('message', ({ data }) => {
            if (data?.type !== 'frame') return
            const now = performance.now()
            const video = document.querySelector('#px-lens video')
            const state = window.__PARALLAX_TEST__.snapshot()
            console.log('Camera timing ' + JSON.stringify({
              video: video.currentTime.toFixed(2), ageMs: Math.round(now - data.frame.time),
              gapMs: previous ? Math.round(now - previous) : null,
              detected: data.frame.poses.length, accepted: state.subjects, status: state.tracking,
            }))
            previous = now
          }))
        }
      }
    })
    page.on('console', message => {
      if (message.text().startsWith('Camera timing ')) console.log(message.text())
    })
  }
  const requests = []
  const sockets = []
  page.on('websocket', socket => sockets.push(socket.url()))
  const problems = []
  page.on('request', request => requests.push(request.url()))
  page.on('pageerror', error => problems.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error' && !message.text().startsWith('INFO: Created TensorFlow Lite')) {
      problems.push(message.text())
    }
  })

  const response = await page.goto(origin + (tactical ? '/?qa=1' : '/roam.html?qa=1'))
  assert.equal(response.status(), 200)
  await page.waitForFunction(() => window.__PARALLAX_TEST__?.snapshot, null, { timeout: 60_000 })
  const initial = await page.evaluate(() => window.__PARALLAX_TEST__.snapshot())
  assert.equal(initial.camera, 'inactive')
  assert.equal(initial.tracking, 'idle')
  assert.ok(requests.every(url => !url.includes('/vision/')), 'Models must wait for explicit start')
  await page.locator('[data-do="camera"]:visible').click()

  const time = () => page.locator('#px-lens video').evaluate(video => video.currentTime)
  const state = () => page.evaluate(() => window.__PARALLAX_TEST__.snapshot())
  // Read the lock and selected subject atomically. A second remote read can
  // come after the 285 ms play watchdog has already revoked a valid lock.
  const waitForLock = async () => {
    const handle = await page.waitForFunction(() => {
      const sample = window.__PARALLAX_TEST__.snapshot()
      return sample.tracking === 'tracking' && sample
    }, null, { timeout: 7_000 })
    try { return await handle.jsonValue() }
    finally { await handle.dispose() }
  }
  const waitForTime = seconds => page.waitForFunction(
    seconds => document.querySelector('#px-lens video')?.currentTime >= seconds,
    seconds,
    { timeout: 45_000 },
  )

  await page.waitForFunction(() => window.__PARALLAX_TEST__.snapshot().camera === 'active', null, { timeout: 30_000 })
  assert.ok(await time() < 12, 'Model startup consumed the complete blank lead-in')
  await page.waitForTimeout(350)
  // Tactical snapshots also include hand, stride and eye diagnostics.
  assert.partialDeepStrictEqual(await state(), {
    camera: 'active', calibrated: false, subjects: 0, primaryIsCenter: false,
    tracking: 'idle', cameraMotionActive: false, cameraActionActive: false,
    fallbackPlayable: true,
  })

  // The single official pose image must pass through the real model repeatedly
  // and hold the same player long enough for the game's one-second lock.
  await waitForTime(13)
  await page.waitForFunction(() => window.__PARALLAX_TEST__.snapshot().subjects === 1, null, { timeout: 5_000 })
  let locked
  try {
    locked = await waitForLock()
  } catch (error) {
    const diagnostic = await page.evaluate(() => ({
      snapshot: window.__PARALLAX_TEST__.snapshot(),
      hint: document.querySelector('#px-setup-hint, #px-motion [data-part="hint"]')?.textContent,
      screen: window.__PARALLAX_TEST__.game().screen,
      videoTime: document.querySelector('#px-lens video')?.currentTime,
    }))
    throw new Error(`Neutral fixture did not calibrate: ${JSON.stringify(diagnostic)}`, { cause: error })
  }
  assert.equal(locked.calibrated, true)
  assert.equal(locked.primaryIsCenter, true)
  if (tactical) {
    await page.waitForFunction(() => window.__PARALLAX_TEST__.game().screen === 'play', null, { timeout: 8_000 })
    const match = await page.evaluate(() => window.__PARALLAX_TEST__.game())
    assert.equal(match.roster, 10)
    assert.equal(match.mode, 'solo')
    assert.equal(await page.locator('#px-motion').getAttribute('data-torso'), 'true')
    await page.keyboard.press('KeyV')
    assert.equal(await page.locator('#px-motion').getAttribute('data-mirror'), 'false')
    await page.keyboard.press('KeyV')
    assert.equal(await page.locator('#px-motion').getAttribute('data-mirror'), 'true')
  }

  // Require several two-subject detections, not one transient model result.
  await waitForTime(21)
  const crossing = await state()
  assert.equal(crossing.tracking, 'lost', 'A merged or displaced body must not inherit the lock')
  assert.equal(crossing.cameraMotionActive, false)
  assert.equal(crossing.cameraActionActive, false)
  let twoPoseSamples = 0
  while (await time() < 25.5) {
    if ((await state()).subjects === 2) twoPoseSamples++
    // Longer than the freshness watchdog, so one result cannot be counted twice.
    await page.waitForTimeout(300)
  }
  assert.ok(twoPoseSamples >= 3, `Expected repeated two-person inference, saw ${twoPoseSamples}`)
  const ambiguous = await state()
  assert.equal(ambiguous.tracking, 'lost')
  assert.equal(ambiguous.cameraMotionActive, false)
  assert.equal(ambiguous.cameraActionActive, false)

  await waitForTime(28)
  await page.waitForFunction(() => window.__PARALLAX_TEST__.snapshot().subjects === 0, null, { timeout: 4_000 })
  const lost = await state()
  assert.equal(lost.tracking, 'lost')
  assert.equal(lost.cameraMotionActive, false)
  assert.equal(lost.cameraActionActive, false)

  // A returning body cannot silently take the locked identity after prolonged loss.
  await waitForTime(33)
  await page.waitForFunction(() => window.__PARALLAX_TEST__.snapshot().subjects === 1, null, { timeout: 5_000 })
  await page.waitForTimeout(1_150)
  assert.equal((await state()).tracking, 'lost')

  // Explicit calibration allows the same fixture to regain control.
  await page.keyboard.press(tactical ? 'KeyL' : 'KeyC')
  const relocked = await waitForLock()
  assert.equal(relocked.calibrated, true)
  assert.equal(relocked.subjects, 1)
  assert.equal(relocked.primaryIsCenter, true)

  // Switching to keyboard must stop the track and clear the video element.
  await page.evaluate(() => {
    window.__fixtureTrack = document.querySelector('#px-lens video').srcObject.getVideoTracks()[0]
  })
  if (!tactical) await page.keyboard.press('Escape')
  const fallback = page.locator(tactical ? '[data-motion="keyboard"]' : '[data-do="keyboard"]:visible')
  await fallback.waitFor({ state: 'visible', timeout: 4_000 })
  assert.equal((await state()).fallbackPlayable, true)
  await fallback.click({ timeout: 4_000 })
  await page.waitForFunction(() => window.__PARALLAX_TEST__.snapshot().camera === 'inactive')
  const cleanup = await page.evaluate(() => ({
    readyState: window.__fixtureTrack.readyState,
    sourceCleared: document.querySelector('#px-lens video').srcObject === null,
    snapshot: window.__PARALLAX_TEST__.snapshot(),
  }))
  assert.equal(cleanup.readyState, 'ended')
  assert.equal(cleanup.sourceCleared, true)
  assert.equal(cleanup.snapshot.fallbackPlayable, true)
  assert.equal(cleanup.snapshot.camera, 'inactive')

  assert.deepEqual(problems, [])
  assert.ok(requests.some(url => url.endsWith('/vision/pose_landmarker_lite.task')))
  assert.ok(requests.some(url => url.endsWith('/vision/hand_landmarker.task')))
  assert.deepEqual(requests.filter(url => !localRequest(url)), [])
  const matchSocket = origin.replace('http:', 'ws:') + '/match'
  if (tactical) assert.ok(sockets.includes(matchSocket), 'Tactical match must connect locally')
  assert.deepEqual(sockets.filter(url => url !== matchSocket), [])
  console.log(mode + ' passed blank idle, real pose lock, repeated two-person rejection, prolonged loss, explicit relock, keyboard fallback, local-only requests and track cleanup.')
} finally {
  await browser?.close()
}
