// Run with node tests/camera-smoke.mjs. Chrome supplies a moving test pattern.
// No physical camera, network downloads or running game server are required.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { build, preview } from 'vite'

await mkdir('.cache', { recursive: true })
const temp = await mkdtemp('.cache/camera-')
let browser, server
try {
  const entry = join(temp, 'index.html')
  const output = join(temp, 'out')
  await writeFile(entry, `<!doctype html><link rel="icon" href="data:,"><video muted playsinline></video>
    <script type="module">
      import { LocalCamera } from '/src/camera.ts'
      const video = document.querySelector('video')
      window.framesSeen = []
      window.errors = []
      window.controller = new LocalCamera(video, frame => {
        framesSeen.push({ frame, latency: performance.now() - frame.capturedAt })
      }, message => errors.push(message))
    </script>`)
  await build({
    logLevel: 'error',
    build: { outDir: output, rollupOptions: { input: entry } },
    worker: { format: 'es' },
  })
  server = await preview({
    logLevel: 'error',
    build: { outDir: output },
    preview: {
      host: '127.0.0.1', port: 0,
      headers: {
        'Content-Security-Policy': "default-src 'self'; connect-src 'self'; script-src 'self' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; object-src 'none'; base-uri 'none'",
        'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
        'X-Content-Type-Options': 'nosniff',
      },
    },
  })
  const origin = server.resolvedUrls.local[0]
  browser = await chromium.launch({
    channel: 'chrome',
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
      '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
  })
  const page = await browser.newPage()
  const requests = []
  const issues = []
  page.on('request', request => requests.push(request.url()))
  page.on('pageerror', error => issues.push(error.message))
  page.on('console', msg => {
    if (msg.type() === 'error' && !msg.text().startsWith('INFO: Created TensorFlow Lite')) {
      issues.push(msg.text())
      console.error(msg.text())
    }
  })
  await page.goto(new URL(entry, origin).href)
  await page.waitForFunction(() => Boolean(window.controller))
  assert.equal(await page.evaluate(() => document.querySelector('video').srcObject), null)
  assert.ok(requests.every(url => !url.includes('/vision/')), 'Models must be lazy')

  const denial = await page.evaluate(async () => {
    const devices = navigator.mediaDevices
    const original = devices.getUserMedia
    try {
      devices.getUserMedia = () => Promise.reject(new DOMException('denied', 'NotAllowedError'))
      return await controller.start().catch(error => error.message)
    } finally {
      devices.getUserMedia = original
    }
  })
  assert.match(denial, /denied/i)
  const cancellation = await page.evaluate(async () => {
    const devices = navigator.mediaDevices
    const original = devices.getUserMedia
    let finish
    try {
      devices.getUserMedia = () => new Promise(resolve => { finish = resolve })
      const pending = controller.start().catch(error => error.name)
      controller.stop()
      const status = await pending
      const stream = await original.call(devices, { video: true })
      finish(stream)
      await new Promise(resolve => setTimeout(resolve, 10))
      return [status, stream.getVideoTracks()[0].readyState, !document.querySelector('video').srcObject]
    } finally {
      devices.getUserMedia = original
    }
  })
  assert.deepEqual(cancellation, ['AbortError', 'ended', true])
  assert.ok(requests.every(url => !url.includes('/vision/')), 'No models on denied or cancelled access')
  await page.evaluate(() => controller.start())
  await page.waitForFunction(() => framesSeen.length >= 12 || errors.length > 0, null, { timeout: 20000 })
  const beforeHiding = await page.evaluate(() => {
    document.querySelector('video').hidden = true
    return framesSeen.length
  })
  await page.waitForFunction(n => framesSeen.length > n + 3, beforeHiding, { timeout: 5000 })
  const { frames, errors, state, released } = await page.evaluate(() => {
    const video = document.querySelector('video')
    const track = video.srcObject?.getVideoTracks()[0]
    controller.stop()
    controller.stop()
    return { frames: framesSeen, errors, state: track?.readyState, released: !video.srcObject }
  })
  assert.deepEqual(errors, [])
  assert.deepEqual(issues, [])
  assert.equal(state, 'ended')
  assert.ok(released)
  assert.ok(frames.length >= 12)
  for (const [i, { frame, latency }] of frames.entries()) {
    assert.ok(Array.isArray(frame.poses) && Array.isArray(frame.hands))
    assert.ok(i === 0 || frame.time > frames[i - 1].frame.time)
    assert.ok(frame.capturedAt <= frame.time)
    assert.ok(latency >= frame.time - frame.capturedAt)
    if (frame.time - frame.capturedAt > 500) assert.deepEqual([frame.poses, frame.hands], [[], []])
  }
  for (const asset of ['hand_landmarker.task', 'pose_landmarker_lite.task', '.wasm']) {
    assert.ok(requests.some(url => url.endsWith(asset)), 'Missing local resource ' + asset)
  }
  const disconnected = await page.evaluate(async () => {
    await controller.start()
    const video = document.querySelector('video')
    const track = video.srcObject.getVideoTracks()[0]
    track.dispatchEvent(new Event('ended'))
    return { state: track.readyState, message: window.errors[0], released: !video.srcObject }
  })
  assert.equal(disconnected.state, 'ended')
  assert.match(disconnected.message, /disconnected/i)
  assert.ok(disconnected.released)
  assert.deepEqual(issues, [])
  assert.deepEqual(requests.filter(url => !url.startsWith(origin)), [])
  const sample = frames.slice(2).map(item => item.latency).sort((a, b) => a - b)
  console.log('Passed camera denial, cancellation, local models, monotonic fake frames, hidden mirror, disconnect and cleanup.')
  console.log('Median fake-frame round trip:', sample[Math.floor(sample.length / 2)].toFixed(1), 'ms')
} finally {
  await browser?.close()
  await server?.close()
  await rm(temp, { recursive: true, force: true })
}
