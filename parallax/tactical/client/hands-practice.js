// The practice yard (hands.html): try the hand gestures on your own webcam in the dark Rain District.
// Camera frames never leave this tab. Nothing is recorded, saved or sent.
// Tune from the address bar: ?closed=1.25&open=1.45&flat=1.6&rise=0.3&z=1  Keys: H panel, C relearn, F flashes, M mouse.
import * as THREE from 'three'
import { createRenderer } from './render.js'
import { setReducedFlashes } from './flash.js'
import { createCrew } from './crew.js'
import { createMouseSource } from './mouse-light.js'
import { createCameraSource } from './fist.ts'
import { TIERS, idleHand } from './light-events.js'

const DEG = Math.PI / 180
const query = new URLSearchParams(location.search)
const eye = new THREE.Vector3(-3, 1.55, 29)
const pose = { x: eye.x, y: eye.y, z: eye.z, yaw: -.54, pitch: 0, roll: 0 }

document.head.insertAdjacentHTML('beforeend', `<style>
  body{overflow:hidden;font:14px/1.5 ui-monospace,Menlo,monospace;color:#d9d4c8;cursor:crosshair}
  #scene{position:fixed;inset:0;width:100vw;height:100vh;display:block}
  #panel{position:fixed;left:16px;top:16px;background:#000b;padding:12px 14px;white-space:pre;pointer-events:none}
  #map{position:fixed;right:16px;top:16px;width:240px;height:180px;background:#000b;pointer-events:none}
  #start{position:fixed;left:50%;bottom:12%;transform:translateX(-50%);text-align:center;background:#000c;padding:18px 24px;max-width:560px}
  button{font:inherit;color:#111;background:#e8b36a;border:0;padding:10px 18px;margin:8px 6px 0;cursor:pointer}
  .dot{position:fixed;width:26px;height:26px;margin:-13px;border-radius:50%;border:2px solid #d9d4c8;pointer-events:none;box-sizing:border-box}
  #veil{position:fixed;inset:0;pointer-events:none;box-shadow:inset 0 0 220px #ff5a14;opacity:0}
  [hidden]{display:none!important}
</style>`)
document.body.insertAdjacentHTML('beforeend', `<div id="veil"></div><pre id="panel"></pre><canvas id="map" width="240" height="180"></canvas>
<div class="dot" hidden></div><div class="dot" hidden></div>
<div id="start"><div>Close your fist: light gathers. Throw it open: it bursts.<br>Hold a flat palm up: shield. Both fists together, then open: the big one.<br>
Your camera stays on this computer. Nothing is recorded or sent.</div>
<button id="camera">Use my camera</button><button id="mouse">Use the mouse</button><div id="note" role="status"></div></div>`)

/** @returns {any} */
const $ = selector => document.querySelector(selector)
const canvas = $('#scene')
const panel = $('#panel'), map = $('#map'), pen = map.getContext('2d')
const startBox = $('#start'), note = $('#note'), veil = $('#veil')
const dots = /** @type {any[]} */ ([...document.querySelectorAll('.dot')])
const renderer = createRenderer(canvas, query.get('quality') || 'medium')
const { scene, camera, flash } = renderer.world
let reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
setReducedFlashes(reduced)

// Targets: the night crew, walking in slowly. A new group comes when the last one is down.
const forward = new THREE.Vector3(-Math.sin(pose.yaw), 0, -Math.cos(pose.yaw))
const side = new THREE.Vector3(Math.cos(pose.yaw), 0, -Math.sin(pose.yaw))
const at = (right, ahead, y = 0) => new THREE.Vector3(eye.x, y, eye.z).addScaledVector(side, right).addScaledVector(forward, ahead)
const crew = createCrew(scene, flash)
function muster() {
  crew.reset()
  for (const [type, right, ahead] of [['prybar', -2.6, 8], ['visor', .4, 11], ['thrower', 3.2, 12]]) {
    const p = at(Number(right), Number(ahead))
    crew.spawn(type, p.x, p.z)
  }
}
let quiet = 0
crew.ready.then(muster)

const yawDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b))
function aimAt(point) {
  const dx = point.x - eye.x, dz = point.z - eye.z
  return { yaw: -yawDiff(Math.atan2(-dx, -dz), pose.yaw), pitch: Math.atan2(point.y - eye.y, Math.hypot(dx, dz)) }
}
const direction = aim => new THREE.Vector3(Math.sin(aim.yaw) * Math.cos(aim.pitch), Math.sin(aim.pitch), -Math.cos(aim.yaw) * Math.cos(aim.pitch))
  .applyAxisAngle(THREE.Object3D.DEFAULT_UP, pose.yaw)
const targets = () => crew.members().filter(m => m.state !== 'sit' && m.state !== 'fade')
  .map(m => aimAt(new THREE.Vector3(m.x, 1.2, m.z)))

let source = null, kind = 'none', busy = false, lastTrigger = 'none yet', latency = null, note2 = '', veilUntil = 0, hits = 0
const latencies = []

function overrides(config) {
  for (const [key, name] of [['closed', 'closed'], ['open', 'open'], ['flat', 'flat'], ['rise', 'rise'], ['z', 'zWeight']]) {
    const value = Number(query.get(key) ?? NaN)
    if (Number.isFinite(value)) config[name] = value
  }
}
function useMouse(why = '') {
  source?.dispose()
  source = createMouseSource()
  kind = 'mouse'
  note2 = why
  startBox.hidden = true
}
async function useCamera() {
  if (busy) return
  busy = true
  note.textContent = 'Starting the camera and the hand model...'
  try {
    const next = await createCameraSource({ targets })
    overrides(next.detector.config)
    source?.dispose()
    source = next
    kind = 'camera'
    note2 = ''
    startBox.hidden = true
  } catch (error) {
    useMouse((error.message || 'Camera unavailable.') + ' Using the mouse.')
  }
  busy = false
}
$('#camera').addEventListener('click', useCamera)
$('#mouse').addEventListener('click', () => useMouse())
addEventListener('keydown', e => {
  if (e.repeat) return
  if (e.code === 'KeyH') for (const node of [panel, map]) node.hidden = !node.hidden
  if (e.code === 'KeyC' && kind === 'camera') source.detector.profile = null
  if (e.code === 'KeyF') setReducedFlashes(reduced = !reduced)
  if (e.code === 'KeyM') useMouse()
})

function act(event) {
  const hand = event.hand
  if (event.type === 'shield') {
    crew.shield(event.on, direction(event.aim))
    if (event.on) lastTrigger = `shield (${hand})`
    return
  }
  if (event.type === 'fizzle') { lastTrigger = `fizzle (${hand} hand lost or half open too long)`; return }
  if (event.type === 'close') {
    if (crew.tryCatch(direction(event.aim), kind === 'camera' ? .4 : .3)) {
      source.fill?.(hand)
      lastTrigger = `caught the lamp (${hand})`
    }
    return
  }
  if (event.type !== 'burst') return
  latency = performance.now() - event.t
  latencies.push(latency)
  if (latencies.length > 100) latencies.shift()
  const rule = TIERS[event.tier]
  const dir = direction(event.aim)
  const origin = eye.clone().addScaledVector(side, hand === 'left' ? -.22 : hand === 'right' ? .22 : 0).addScaledVector(dir, .35)
  origin.y -= .18
  const full = flash.burst?.({ origin, dir, cone: rule.cone, range: rule.range, big: event.tier === 'big' })
  const struck = crew.burst({ origin, dir, cone: rule.cone, range: rule.range, tier: event.tier })
  hits += struck
  lastTrigger = `${event.tier.toUpperCase()} burst (${hand}), held ${event.charge.toFixed(2)} s, hit ${struck}${full === false ? ', flash rate-limited' : ''}`
}

function draw(light) {
  const hands = [light.left, light.right]
  const th = kind === 'camera' ? source.detector.thresholds() : null
  const open = kind === 'camera' ? source.detector.openness() : null
  pen.clearRect(0, 0, 240, 180)
  hands.forEach((hand, i) => {
    // Camera frame as a mirror: dots only, no picture.
    for (const [j, p] of (hand.landmarks ?? []).entries()) {
      pen.fillStyle = j % 4 === 0 && j ? '#fff' : i ? '#e8b36a' : '#8fb6e8'
      pen.fillRect((1 - p.x) * 240 - 1.5, p.y * 180 - 1.5, 3, 3)
    }
    const dot = dots[i]
    dot.hidden = !hand.present || (kind === 'mouse' && i === 0 && !hand.charge && !hand.shield)
    if (dot.hidden) return
    const point = eye.clone().addScaledVector(direction(hand.aim), 10).project(camera)
    dot.style.left = (point.x + 1) / 2 * innerWidth + 'px'
    dot.style.top = (1 - point.y) / 2 * innerHeight + 'px'
    const glow = Math.min(1, hand.charge / 1.5)
    dot.style.transform = `scale(${hand.shield ? 3 : 1 + glow})`
    dot.style.borderColor = hand.shield ? '#9fd0ff' : hand.charge ? '#ff3a18' : '#d9d4c8'
    dot.style.background = hand.charge ? `rgba(255,58,24,${.15 + glow * .6})` : 'none'
  })
  const sorted = [...latencies].sort((a, b) => a - b)
  const hand = (name, h) => `${name}  ${h.present ? (open?.[name] != null ? 'open ' + open[name].toFixed(2) : h.open > .5 ? 'open' : 'closed') : 'not seen'}` +
    `${h.charge ? '  gathering ' + h.charge.toFixed(1) + ' s' : ''}${h.shield ? '  SHIELD' : ''}${h.joined ? '  JOINED' : ''}`
  panel.textContent = [
    `input        ${kind}${note2 ? ' - ' + note2 : ''}${source?.stats?.error ? ' - ' + source.stats.error : ''}`,
    `hands seen   ${hands.filter(h => h.present).length}`,
    hand('left', light.left),
    hand('right', light.right),
    th ? `fist below   ${th.closed.toFixed(2)}   open above ${th.open.toFixed(2)}   ${source.calibration ? 'learned from you' : 'defaults'}` : '',
    `last         ${lastTrigger}`,
    `capture→fire ${latency === null ? '-' : Math.round(latency) + ' ms (p95 ' + Math.round(sorted[Math.floor(sorted.length * .95)]) + ', n ' + sorted.length + ')'}`,
    kind === 'camera' ? `tracking     ${source.stats.fps.toFixed(0)} frames/s, ${Math.round(source.stats.ageMs)} ms each` : '',
    `targets hit  ${hits}${light.lean ? '   leaning ' + (light.lean < 0 ? 'left' : 'right') : ''}`,
    kind === 'camera' && light.lostMs > 1500 ? 'Show me your hands.' : '',
    '',
    kind === 'mouse' ? 'hold left = fist · right = shield · space = second fist' : 'C relearn my hands · M mouse',
    `H hide this · F flashes ${reduced ? 'reduced' : 'full'}`,
  ].filter((line, i) => line || i === 10).join('\n')
}

let last = performance.now()
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000)
  last = now
  const idle = { left: idleHand(), right: idleHand(), lean: 0, lostMs: 0 }
  const { events, light } = source ? source.update(dt, now) : { events: [], light: idle }
  for (const event of events) act(event)
  // Slowed right down: this is a place to learn the hands, not to lose.
  for (const event of crew.update(dt, { player: eye, slow: /** @type {any} */ (2.5) })) {
    if (event.type === 'hit' || event.type === 'lamp-hit') {
      lastTrigger = event.type === 'hit' ? 'one reached you' : 'the lamp got through (raise a flat palm)'
      veilUntil = now + 500
      if (event.type === 'hit') muster()
    } else if (event.type === 'blocked') lastTrigger = 'shield blocked the lamp'
  }
  quiet = source && !crew.alive() ? quiet + dt : 0
  if (quiet > 6) muster()
  veil.style.opacity = now < veilUntil ? '.6' : '0'
  pose.roll = THREE.MathUtils.damp(pose.roll, -light.lean * 5 * DEG, 14, dt)
  renderer.walk({ ...pose, x: eye.x + side.x * light.lean * .25, z: eye.z + side.z * light.lean * .25 }, dt, light)
  if (source) draw(light)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
addEventListener('pagehide', () => source?.dispose())

// Local QA only: lets a test feed made-up landmarks to the camera path.
if (query.has('qa') && ['localhost', '127.0.0.1'].includes(location.hostname)) {
  /** @type {any} */ (window).__HANDS__ = { get source() { return source }, get state() { return { kind, lastTrigger, latency, hits, render: renderer.stats() } } }
}
