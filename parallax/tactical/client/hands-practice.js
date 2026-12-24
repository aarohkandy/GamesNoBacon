// The practice yard (hands.html): the three things your hands do, one at a time, in the dark Rain District.
// Camera frames never leave this tab. Nothing is recorded, saved or sent.
// hands.html?record is the ten minute practice: one button, one instruction at a time, then how it went.
// hands.html?qa shows our own tools: the number line, the dots window, the panel (H) and "Record my practice".
// Tune from the address bar: ?closed=1.25&open=1.45&flat=1.6&rise=0.3&z=1  Keys: C relearn, F flashes, M mouse.
import * as THREE from 'three'
import { createRenderer } from './render.js'
import { setReducedFlashes } from './flash.js'
import { createCrew } from './crew.js'
import { createMouseSource } from './mouse-light.js'
import { createCameraSource } from './fist.ts'
import { startCamera, judgeTake, withMirror } from './camera-start.js'
import { createCoach } from './hand-show.js'
import { DARK } from './hand-help.js'
import { createSound } from './sound.js'
import { TIERS, idleHand } from './light-events.js'

const DEG = Math.PI / 180
const query = new URLSearchParams(location.search)
const qa = query.has('qa')
const eye = new THREE.Vector3(-3, 1.55, 29)
const pose = { x: eye.x, y: eye.y, z: eye.z, yaw: -.54, pitch: 0, roll: 0 }

document.head.insertAdjacentHTML('beforeend', `<style>
  body{overflow:hidden;font:14px/1.5 ui-monospace,Menlo,monospace;color:#d9d4c8;cursor:crosshair}
  #scene{position:fixed;inset:0;width:100vw;height:100vh;display:block}
  #panel{position:fixed;left:200px;top:16px;background:#000b;padding:12px 14px;white-space:pre;pointer-events:none}
  #map{position:fixed;left:16px;top:16px;width:168px;height:126px;background:#000b;pointer-events:none;border:1px solid #d9d4c833}
  #coach{position:fixed;left:50%;bottom:4%;transform:translateX(-50%);text-align:center;pointer-events:none;width:min(92vw,760px);font:500 clamp(20px,2.6vw,32px)/1.3 system-ui,sans-serif;color:#f2ecdf;text-shadow:0 1px 3px #000,0 0 18px #000}
  #coach small{display:block;font:14px/1.6 ui-monospace,Menlo,monospace;letter-spacing:.14em;text-transform:uppercase;color:#e8b36a;min-height:1.6em}
  #coach.done small{color:#9fe0a0}
  #start{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);text-align:center;background:#05070bee;border:1px solid #e8b36a55;border-radius:10px;padding:34px 40px;width:min(86vw,640px);box-sizing:border-box;font-family:system-ui,sans-serif}
  #start b{display:block;font-size:clamp(24px,2.6vw,36px);line-height:1.3;color:#f4efe3;text-wrap:balance;margin-bottom:14px}
  #start p{margin:14px 0 0;color:#b8bfc9;font-size:15px}
  #lede{position:fixed;left:50%;top:22px;transform:translateX(-50%);width:max-content;max-width:92vw;text-align:center;pointer-events:none;font:500 clamp(18px,1.9vw,27px)/1.35 system-ui,sans-serif;color:#f4efe3;text-shadow:0 1px 3px #000,0 0 18px #000}
  #play{position:fixed;left:50%;bottom:14%;transform:translateX(-50%);font:600 20px/1 system-ui,sans-serif;padding:15px 30px}
  body.cam-lit #lede{top:calc(var(--lit) + 6px)}
  button{font:inherit;color:#111;background:#e8b36a;border:0;padding:10px 18px;margin:8px 6px 0;cursor:pointer}
  .dot{position:fixed;width:44px;height:44px;margin:-22px;border-radius:50%;pointer-events:none;box-sizing:border-box}
  .dot::before{content:'';position:absolute;inset:0;border-radius:50%;background:conic-gradient(var(--c,#d9d4c8) var(--fill,1turn),#d9d4c833 0);-webkit-mask:radial-gradient(farthest-side,#0000 calc(100% - 4px),#000 0);mask:radial-gradient(farthest-side,#0000 calc(100% - 4px),#000 0)}
  .dot::after{content:'';position:absolute;inset:19px;border-radius:50%;background:var(--c,#d9d4c8)}
  #veil{position:fixed;inset:0;pointer-events:none;box-shadow:inset 0 0 220px #ff5a14;opacity:0}
  #timing{position:fixed;left:16px;bottom:10px;font-size:12px;color:#d9d4c8;background:#000a;padding:3px 8px;pointer-events:none}
  #dots{position:fixed;left:16px;top:152px;width:168px;margin:0;font-size:12px;text-align:left;line-height:1.4;padding:9px 12px}
  [hidden]{display:none!important}
</style>`)
document.body.insertAdjacentHTML('beforeend', `<div id="veil"></div><pre id="panel" hidden></pre><div id="coach" role="status" hidden><small></small><span></span></div><canvas id="map" width="240" height="180" hidden></canvas>
<div class="dot" hidden></div><div class="dot" hidden></div><div id="timing" hidden></div>
<button id="dots" hidden><b>Record my practice</b><br>Ten minutes of prompts. Saves tracked points and times only, never the picture, to a file on this computer. Stop any time.</button>
<div id="lede" hidden>Your hands are the controller. You throw light at people to stop them.</div>
<button id="play" hidden>Play the game</button>
<div id="start"><b>Your hands are the controller. You throw light at people to stop them.</b>
<button id="camera">Use my camera</button><button id="mouse">Use the mouse instead</button><p>Your camera stays on this computer. Nothing is recorded or sent.</p><div id="note" role="status"></div></div>`)

/** @returns {any} */
const $ = selector => document.querySelector(selector)
const canvas = $('#scene')
const panel = $('#panel'), map = $('#map'), pen = map.getContext('2d')
const startBox = $('#start'), note = $('#note'), veil = $('#veil'), coach = $('#coach')
const sound = createSound()
const timing = $('#timing'), dotsButton = $('#dots'), lede = $('#lede'), play = $('#play')
play.addEventListener('click', () => location.assign('/'))
const coachCard = createCoach(document.body, { onSkip: () => next(), onMouse: () => useMouse() })
const dots = /** @type {any[]} */ ([...document.querySelectorAll('.dot')])
const renderer = createRenderer(canvas, query.get('quality') || 'low') // tracking comes first on this page
const { scene, camera, flash } = renderer.world
let reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
setReducedFlashes(reduced)

// Targets: the night crew, walking in slowly. A new group comes when the last one is down.
const forward = new THREE.Vector3(-Math.sin(pose.yaw), 0, -Math.cos(pose.yaw))
const side = new THREE.Vector3(Math.cos(pose.yaw), 0, -Math.sin(pose.yaw))
const at = (right, ahead, y = 0) => new THREE.Vector3(eye.x, y, eye.z).addScaledVector(side, right).addScaledVector(forward, ahead)
const crew = createCrew(scene, flash)
/** One man to hold your palm on, or one who throws a lamp at you to block. */
function muster() {
  crew.reset()
  const [type, right, ahead] = stepName() === 'shield' ? ['thrower', .2, 11] : ['prybar', 0, 8]
  const p = at(Number(right), Number(ahead))
  crew.spawn(type, p.x, p.z)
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

// One thing at a time, drawn big by hand-show.js. A step is passed by doing it, never by waiting.
const STEPS = ['raise', 'atThem', 'shield']
let step = 0, held = 0, shot = false, blocked = false, praised = false, savedUntil = 0, handSide = 'right'
function stepName() { return STEPS[step] ?? '' }
function next() {
  step++
  held = 0
  shot = blocked = praised = false
  if (step < STEPS.length) crew.ready.then(muster)
}
function guide(light, events, dt, now) {
  play.hidden = step < STEPS.length
  if (step >= STEPS.length) {
    coach.hidden = false
    say('', 'That is all of it.')
    return coachCard.hide()
  }
  coach.hidden = true
  const camera = kind === 'camera', there = ['left', 'right'].filter(s => light[s].present)
  if (camera && there.length === 1) handSide = there[0]
  const act = stepName()
  // the answer is read before the next thing is asked
  if (praised) {
    if (coachCard.praising) coachCard.show(act, { camera, side: handSide, now }) // the card plays the pay-off
    else next()
    return
  }
  held = act === 'raise' && there.length || act === 'shield' && (light.left.shield || light.right.shield) ? held + dt : 0
  if (events.some(e => e.type === 'burst' && (!camera || e.by === 'lock'))) shot = true
  const done = act === 'raise' ? held > .8 : act === 'atThem' ? shot : held > .7 || blocked
  coachCard.show(act, { camera, side: handSide, now, helpNow: camera && luma < 45 ? DARK : '',
    state: { seen: there.length > 0, both: there.length === 2, open: there.some(s => (light[s].open ?? 1) > .5) } })
  if (done) {
    praised = true
    coachCard.yes(now)
  }
}

// Saving hand dots: the player is told what to do on a clock, so the file says what was meant even when
// the tracker missed it. Points, times and what the rules made of them: never a picture. Nothing is kept
// until the button is pressed; pressing it again (or ten minutes) stops and saves a file on this computer.
const PROMPTS = [['Get ready: show one hand', 4],
  ...['toward the screen', 'to the left', 'to the right', 'up', 'down'].flatMap(way =>
    [1, 2, 3].map(n => [`Throw ${way} (${n} of 3): fist, hold, throw it open`, 3.5])),
  ...['Left', 'Right'].flatMap(name => [1, 2, 3].map(n => [`${name} hand only (${n} of 3): fist, hold, throw`, 3.5])),
  ...[1, 2].map(n => [`Shield ${n} of 2: flat palm up, hold it still`, 3.5]),
  ...[1, 2].map(n => [`Big one ${n} of 2: both fists together, hold, throw both open`, 6]),
  ['REST, do not throw: talk with your hands', 20], ['REST, do not throw: scratch your face, rest your chin', 15],
  ['REST, do not throw: type, drink, stretch', 15], ['REST, do not throw: wave, point, hold still fists', 15]]
const LONGEST = 10 * 60 * 1000
let take = null
function toggleTake() {
  dotsButton.blur()
  if (kind !== 'camera') return
  coachCard.hide()
  if (take) return void saveTake()
  beginTake(performance.now())
  dotsButton.innerHTML = '<b>Stop and save</b><br>Recording numbers only.'
}
/** Ends the recording: marks, timing and tracked points. */
function endTake() {
  const data = { marks: take.marks, timing: { ...source.stats }, screen: [innerWidth, innerHeight], frames: source.recorded() }
  take = null
  return data
}
function download(data) {
  const body = JSON.stringify(data, (_, v) => typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v)
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([body], { type: 'application/json' })), download: `hand-dots-${Date.now()}.json` })
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10000)
  return link
}
function beginTake(now) {
  source.record()
  take = { i: 0, started: now, until: now + Number(PROMPTS[0][1]) * 1000, marks: [{ t: now, prompt: PROMPTS[0][0] }] }
}
function saveTake() {
  const link = download(endTake())
  dotsButton.innerHTML = DOTS_LABEL
  savedUntil = performance.now() + 5000
  say('Saved', `${link.download} is in your downloads folder. Numbers only.`)
}
function runTake(now) {
  if (now - take.started >= LONGEST) return saveTake()
  stepTake(now)
  const left = Math.ceil((LONGEST - (now - take.started)) / 1000)
  coach.hidden = false
  coachCard.hide()
  say(`Recording numbers only  ·  ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} left`, PROMPTS[take.i][0])
}
function stepTake(now) {
  if (now >= take.until) {
    // round and round: the first prompt is only for the start
    take.i = take.i + 1 < PROMPTS.length ? take.i + 1 : 1
    take.until = now + Number(PROMPTS[take.i][1]) * 1000
    take.marks.push({ t: now, prompt: PROMPTS[take.i][0] })
  }
}
const DOTS_LABEL = dotsButton.innerHTML
dotsButton.addEventListener('click', toggleTake)

// Too dark a picture is the commonest reason a hand is lost.
const probe = Object.assign(document.createElement('canvas'), { width: 32, height: 24 }).getContext('2d', { willReadFrequently: true })
let luma = 255, lumaAt = 0
function checkLight(now) {
  if (kind !== 'camera' || now - lumaAt < 700 || !source.video.videoWidth) return
  lumaAt = now
  probe.drawImage(source.video, 0, 0, 32, 24)
  const pixels = probe.getImageData(0, 0, 32, 24).data
  let sum = 0
  for (let i = 0; i < pixels.length; i += 4) sum += pixels[i] * .21 + pixels[i + 1] * .72 + pixels[i + 2] * .07
  luma = sum / (32 * 24)
  const s = source.stats
  timing.textContent = `tracker ${s.tracker || '...'} ${Math.round(s.trackMs)} ms  ·  ${Math.round(s.fps)} hand frames/s  ·  picture ${Math.round(1000 / s.drawMs)}/s  ·  hand data ${Math.round(s.drawnAgeMs)} ms old`
}

function say(head, line) {
  if (coach.lastChild.textContent !== line) coach.lastChild.textContent = line
  if (coach.firstChild.textContent !== head) coach.firstChild.textContent = head
}

function overrides(config) {
  for (const [key, name] of [['closed', 'closed'], ['open', 'open'], ['flat', 'flat'], ['rise', 'rise'], ['z', 'zWeight']]) {
    const value = Number(query.get(key) ?? NaN)
    if (Number.isFinite(value)) config[name] = value
  }
}
function useMouse(why = '') {
  take = null
  source?.dispose()
  source = createMouseSource()
  kind = 'mouse'
  note2 = why
  startBox.hidden = true
  dotsButton.hidden = timing.hidden = true
  lede.hidden = false
  if (step === 0) next() // there is no hand to show
  listenUp()
}
function listenUp() {
  sound.unlock()
  sound.scene('rain')
}
async function useCamera() {
  if (busy) return
  busy = true
  note.textContent = 'Starting the camera and the hand model...'
  listenUp() // inside the click, so the browser allows sound
  try {
    const created = await createCameraSource({ targets, gpu: query.get('gpu') !== '0', calibrate: query.get('calibrate') === '1', help: false })
    overrides(created.detector.config)
    source?.dispose()
    source = withMirror(created) // your own picture, big while learning: a hand that is seen lights up
    kind = 'camera'
    note2 = ''
    startBox.hidden = true
    lede.hidden = false
    dotsButton.hidden = timing.hidden = !qa
  } catch (error) {
    useMouse((error.message || 'Camera unavailable.') + ' Using the mouse.')
  }
  busy = false
}
$('#camera').addEventListener('click', useCamera)
$('#mouse').addEventListener('click', () => useMouse())
addEventListener('keydown', e => {
  if (e.repeat || query.has('record')) return
  if (qa && e.code === 'KeyH') for (const node of [panel, map]) node.hidden = !node.hidden
  if (e.code === 'KeyC' && kind === 'camera') source.calibrate()
  if (e.code === 'KeyF') setReducedFlashes(reduced = !reduced)
  if (e.code === 'KeyM') useMouse()
})

function act(event) {
  const hand = event.hand
  if (event.type !== 'close') sound.event?.(event)
  if (event.type === 'shield') {
    crew.shield(event.on, direction(event.aim))
    if (event.on) lastTrigger = `shield (${hand})`
    return
  }
  if (event.type === 'fizzle') { lastTrigger = `fizzle (${hand} hand lost or half open too long)`; return }
  if (event.type === 'close') {
    if (crew.tryCatch(direction(event.aim), kind === 'camera' ? .4 : .3)) {
      source.fill?.(hand)
      sound.catch?.(event.aim.yaw)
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

let frames = 0
function draw(light) {
  const hands = [light.left, light.right]
  const th = kind === 'camera' ? source.detector.thresholds() : null
  const open = kind === 'camera' ? source.detector.openness() : null
  pen.clearRect(0, 0, 240, 180)
  // Your own picture, mirrored and dimmed, so you can frame yourself. It is drawn here and goes nowhere.
  const shape = kind === 'camera' && source.video.videoWidth ? source.video : null
  const tall = shape ? 240 * shape.videoHeight / shape.videoWidth : 180, top = (180 - tall) / 2
  const video = frames++ % 4 === 0 ? shape : null
  if (video?.videoWidth && qa) {
    pen.save()
    pen.globalAlpha = .55
    pen.scale(-1, 1)
    pen.drawImage(video, -240, top, 240, tall)
    pen.restore()
  }
  hands.forEach((hand, i) => {
    const lm = hand.landmarks
    if (lm) {
      pen.strokeStyle = pen.fillStyle = hand.charge ? '#ff5a30' : i ? '#e8b36a' : '#8fb6e8'
      pen.lineWidth = 2
      pen.beginPath()
      for (let finger = 0; finger < 5; finger++) {
        pen.moveTo((1 - lm[0].x) * 240, top + lm[0].y * tall)
        for (let j = 1; j <= 4; j++) pen.lineTo((1 - lm[finger * 4 + j].x) * 240, top + lm[finger * 4 + j].y * tall)
      }
      pen.stroke()
      for (const p of lm) pen.fillRect((1 - p.x) * 240 - 1.5, top + p.y * tall - 1.5, 3, 3)
    }
    const dot = dots[i]
    dot.hidden = !hand.present || (kind === 'mouse' && i === 0 && !hand.charge && !hand.shield) || kind === 'camera' && hand.shield && !qa
    if (dot.hidden) return
    const point = eye.clone().addScaledVector(direction(hand.aim), 10).project(camera)
    dot.style.left = (point.x + 1) / 2 * innerWidth + 'px'
    dot.style.top = (1 - point.y) / 2 * innerHeight + 'px'
    // The ring fills as the fist charges: a third lit is a spark, past half reaches far, closed is full.
    const glow = Math.min(1, hand.charge / TIERS.full.min)
    dot.style.transform = `scale(${hand.shield ? 2.2 : 1 + glow * .5})`
    dot.style.setProperty('--fill', (hand.charge ? glow : 1) + 'turn')
    // raised far enough to count: the mark warms. On a desk or lap it goes dark.
    dot.style.setProperty('--c', hand.shield ? '#9fd0ff' : glow >= 1 ? '#fff2d0' : hand.charge ? '#ff4a1c' : hand.ready ? '#ffb36b' : '#d9d4c8')
    dot.style.opacity = hand.ready === false && !hand.charge ? '.3' : '1'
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
    kind === 'mouse' ? 'hold left = fist · right = shield · space = second fist' : 'C calibrate my hands · M mouse',
    `H hide this · F flashes ${reduced ? 'reduced' : 'full'}`,
  ].filter((line, i) => line || i === 10).join('\n')
}

let last = performance.now()
function frame(now) {
  // with the camera on, draw at 30 as the game does: the hand model waits for the GPU behind every frame
  if (source && now - last < 1000 / 30 - 4) return void requestAnimationFrame(frame)
  const dt = Math.min(.05, (now - last) / 1000)
  last = now
  const idle = { left: idleHand(), right: idleHand(), lean: 0, lostMs: 0 }
  const { events, light } = source ? source.update(dt, now) : { events: [], light: idle }
  for (const event of events) act(event)
  sound.listen?.(pose, pose.yaw)
  sound.frame?.(light, dt)
  if (source) checkLight(now)
  source?.lamp?.hold?.(step < STEPS.length) // while learning, the page is the lamp
  if (take) runTake(now)
  else if (source && now >= savedUntil) guide(light, events, dt, now)
  // Slowed right down: this is a place to learn the hands, not to lose.
  const happened = crew.update(dt, { player: eye, slow: /** @type {any} */ (2.5) })
  sound.crew?.(happened)
  for (const event of happened) {
    if (event.type === 'hit' || event.type === 'lamp-hit') {
      lastTrigger = event.type === 'hit' ? 'one reached you' : 'the lamp got through (raise a flat palm)'
      veilUntil = now + 500
      if (event.type === 'hit') muster()
    } else if (event.type === 'blocked') {
      lastTrigger = 'shield blocked the lamp'
      blocked = true
    }
  }
  quiet = source && !crew.alive() ? quiet + dt : 0
  if (quiet > 6) muster()
  veil.style.opacity = now < veilUntil ? '.6' : '0'
  pose.roll = THREE.MathUtils.damp(pose.roll, -light.lean * 5 * DEG, 14, dt)
  renderer.walk({ ...pose, x: eye.x + side.x * light.lean * .25, z: eye.z + side.z * light.lean * .25 }, dt, light)
  if (source) draw(light)
  requestAnimationFrame(frame)
}
if (query.has('record')) recordPage()
else requestAnimationFrame(frame)
addEventListener('pagehide', () => { source?.dispose(); sound.dispose?.() })

// The owner's ten minutes: one link, one button, one instruction at a time, and at the end how it went.
// Nothing is kept before the button is pressed, and what is kept is numbers.
function recordPage() {
  for (const el of [startBox, coach, map, canvas]) el.hidden = true
  document.head.insertAdjacentHTML('beforeend', `<style>
    @font-face{font-family:Space;font-weight:400 700;src:url('/fonts/space-grotesk-latin.woff2') format('woff2')}
    #rec{position:fixed;inset:0;z-index:50;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2.4vh;padding:24px;box-sizing:border-box;text-align:center;font-family:Space,system-ui,sans-serif;color:#f4efe3;background:radial-gradient(120% 85% at 50% 35%,#0d1421,#04060b 70%);cursor:default}
    #rec h1{margin:0;font:500 clamp(32px,4.6vw,68px)/1.12 Space,system-ui,sans-serif;max-width:18em;text-wrap:balance}
    #rec p{margin:0;color:#c3c9d1;font-size:clamp(17px,1.6vw,24px);line-height:1.45;max-width:36em;text-wrap:balance}
    #rec .bar{width:min(520px,80vw);height:10px;border-radius:5px;background:#f4efe324;overflow:hidden}
    #rec .bar b{display:block;height:100%;background:#ffc074;transform-origin:0 50%}
    #rec button{font-size:18px;margin:0 6px;border-radius:3px}
    #rec button.quiet{background:#f4efe314;color:#f4efe3}
    #rec .ways{display:flex;flex-wrap:wrap;justify-content:center;gap:10px}
    #rec.rest h1{color:#9fd0ff}
  </style>`)
  const box = document.createElement('main')
  box.id = 'rec'
  box.setAttribute('aria-live', 'polite')
  document.body.append(box)
  const button = (label, press, quiet = false) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = label
    if (quiet) b.className = 'quiet'
    b.addEventListener('click', press)
    return b
  }
  function show(title, lines = [], buttons = []) {
    box.className = ''
    const h = Object.assign(document.createElement('h1'), { textContent: title })
    const ways = Object.assign(document.createElement('div'), { className: 'ways' })
    ways.append(...buttons)
    box.replaceChildren(h, ...lines.map(textContent => Object.assign(document.createElement('p'), { textContent })), ways)
  }

  async function start() {
    show('Starting your camera.')
    const next = await startCamera({ targets, onProfile: () => {} })
    if (!next) return show('This practice needs the camera.', [], [button('Try again', () => location.reload())])
    source = next
    kind = 'camera'
    run()
  }

  function run() {
    beginTake(performance.now())
    show('', ['', 'Only numbers are being kept, never the picture.'], [button('Stop and see how it went', finish, true)])
    const title = box.querySelector('h1'), count = box.querySelector('p')
    const bar = Object.assign(document.createElement('div'), { className: 'bar', innerHTML: '<b></b>' })
    title.after(bar)
    const tick = () => {
      if (!take) return
      const now = performance.now()
      source.update(.016, now)
      if (now - take.started >= LONGEST) return finish()
      stepTake(now)
      const [prompt, seconds] = PROMPTS[take.i]
      if (title.textContent !== prompt) title.textContent = String(prompt)
      box.classList.toggle('rest', /^REST/.test(String(prompt)))
      bar.firstElementChild.setAttribute('style', `transform:scaleX(${Math.max(0, (take.until - now) / (Number(seconds) * 1000))})`)
      const left = Math.ceil((LONGEST - (now - take.started)) / 1000)
      const text = source.away ? 'The camera has stopped. Waiting for it to come back.' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} left`
      if (count.textContent !== text) count.textContent = text
      requestAnimationFrame(tick)
    }
    tick()
  }

  function finish() {
    if (!take) return
    const data = endTake()
    source.dispose()
    source = null
    show('Working out how it went.')
    // one frame, so the line above is on screen before the replay
    setTimeout(() => results(data), 50)
  }

  function results(data) {
    const { throws, restMinutes, standard, own, best } = judgeTake(data)
    const save = button('Save the numbers file', () => { save.textContent = 'Saved to your downloads'; download(data) }, true)
    const again = button('Do it again', () => location.reload(), true)
    if (!throws) return show('Too short to tell.', ['Stay for a few throws before stopping.'], [again])
    const mistakes = n => !restMinutes ? '' : n ? ` While you rested it shot by mistake ${n} ${n === 1 ? 'time' : 'times'} in ${restMinutes.toFixed(1)} minutes.` : ' It never shot while you rested.'
    const share = (best ? own : standard).caught / throws
    const lines = [`With the standard settings it caught ${standard.caught} of your ${throws} throws.${mistakes(standard.false)}`]
    if (best) lines.push(`With settings fitted to your hands: ${own.caught} of ${throws}.${mistakes(own.false)}`)
    else lines.push('The standard settings suit your hands best.')
    if (data.timing.fps < 14) lines.push(`Your computer could only look ${Math.round(data.timing.fps)} times a second. Close other programs.`)
    const use = best && button('Use these settings', async () => {
      const { loadSave, writeSave } = await import('./campaign.js')
      writeSave(localStorage, { ...loadSave(localStorage), ...best })
      use.textContent = 'The game will use them'
      use.disabled = true
    })
    show(share >= .9 ? 'Your hands work well here.' : share >= .7 ? 'Most of your throws got through.' : 'Too many throws were missed.',
      share >= .9 ? lines : [...lines, 'More light in front of you, and hands at chest height, help most.'], [use, save, again].filter(Boolean))
  }

  show('Ten minutes of your hands.', ['Do what each line says. Only numbers are kept, never the picture.'], [button('Start', start)])
}

/** Where each drawn palm really is on screen (mean of wrist and knuckle bones), for the hand bench. */
function drawnPalms() {
  const tan = Math.tan(34 * DEG), point = new THREE.Vector3(), sum = { left: null, right: null }
  for (const [side, key] of [['left', 'l'], ['right', 'r']]) {
    const bones = ['hand', 'index_01', 'middle_01', 'ring_01', 'pinky_01'].map(name => renderer.world.overlay.getObjectByName(`${name}_${key}`))
    if (bones.some(b => !b) || !source?.detector?.state(performance.now())[side].present) continue
    let x = 0, y = 0
    for (const bone of bones) {
      bone.getWorldPosition(point)
      x += (point.x / (-point.z * tan * innerWidth / innerHeight) + 1) / 10
      y += (1 - point.y / (-point.z * tan)) / 10
    }
    sum[side] = { x, y }
  }
  return sum
}

// Local QA only: lets a test feed made-up landmarks to the camera path.
if (query.has('qa') && ['localhost', '127.0.0.1'].includes(location.hostname)) {
  /** @type {any} */ (window).__HANDS__ = { world: renderer.world, drawn: drawnPalms, get source() { return source }, get state() { return { kind, lastTrigger, latency, hits, step, render: renderer.stats() } } }
}
