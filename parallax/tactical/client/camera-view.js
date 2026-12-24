// The camera check you see, and the small mirror in play. camera-check.js has the rules; this draws them:
// one sentence about the game, your own picture mirrored, a ring on each hand the game sees, a lamp
// to hold your palm on, and beside it the one thing to do, drawn moving (hand-show.js).
// Nothing here records, saves or sends a picture.
import { createCheck, createFresh, TARGET } from './camera-check.js'
import { createAdvice, createRings, DARK } from './hand-help.js'
import { createCoach } from './hand-show.js'
import { createScreenLight } from './camera-light.js'

const PALE = '255,232,200', GOLD = '255,212,150', AMBER = '255,192,116', NIGHT = '4,6,11'
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))

/** An open hand, palm to the camera, one unit tall around its middle. thumb: +1 to the right, -1 to the left. */
function handShape(pen, x, y, size, thumb) {
  const s = size / 100
  pen.save()
  pen.translate(x, y)
  pen.scale(s * thumb, s)
  pen.beginPath()
  // wrist, heel, thumb, then the four fingers and back down the outer edge: one outline
  pen.moveTo(-17, 50)
  pen.lineTo(14, 50)
  pen.bezierCurveTo(15, 38, 24, 30, 31, 18)
  pen.lineTo(43, -1)
  pen.bezierCurveTo(48, -10, 37, -16, 31, -8)
  pen.lineTo(21, 7)
  pen.lineTo(21, -36)
  pen.bezierCurveTo(21, -45, 9, -45, 9, -36)
  pen.lineTo(8, -7)
  pen.lineTo(6, -46)
  pen.bezierCurveTo(6, -55, -6, -55, -6, -46)
  pen.lineTo(-7, -7)
  pen.lineTo(-10, -41)
  pen.bezierCurveTo(-11, -50, -23, -48, -22, -39)
  pen.lineTo(-20, -3)
  pen.lineTo(-25, -25)
  pen.bezierCurveTo(-27, -33, -38, -31, -36, -22)
  pen.lineTo(-30, 14)
  pen.bezierCurveTo(-28, 30, -18, 36, -17, 50)
  pen.closePath()
  pen.restore()
}

function glow(pen, x, y, radius, colour, alpha, mode = 'lighter', mid = .45) {
  if (alpha <= .003 || radius <= 0) return
  if (mode === 'soft-light') mode = 'screen', alpha *= .35
  const g = pen.createRadialGradient(x, y, 0, x, y, radius)
  g.addColorStop(0, `rgba(${colour},${alpha})`)
  g.addColorStop(mid, `rgba(${colour},${alpha * .38})`)
  g.addColorStop(1, `rgba(${colour},0)`)
  pen.globalCompositeOperation = mode
  pen.fillStyle = g
  pen.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  pen.globalCompositeOperation = 'source-over'
}

/** How much light a hand is holding, 0..1. */
const held = h => h.shield ? 0 : clamp(Math.max(h.closing ?? 0, h.charge > .15 ? .75 + h.charge * .25 : 0))

/** A speck of light: a soft warm dot, never a line. */
function mote(pen, x, y, size, alpha) {
  glow(pen, x, y, size * 3, AMBER, alpha * .5)
  pen.fillStyle = `rgba(${PALE},${alpha})`
  pen.beginPath()
  pen.arc(x, y, size, 0, 7)
  pen.fill()
}

/** The light in a real hand. It lies on the skin, gathers into a small hot core as the hand closes. */
function handLight(pen, W, H, h, warm, now, seed) {
  // at is in fractions of the mirrored picture, size in picture heights: the same for every camera shape
  const at = h.cam ?? h.at, x = at.x * W, y = at.y * H, s = Math.max(at.size, .05) * H
  // the light falls on the player: skin, sleeves and the room near the hand
  glow(pen, x, y, s * (2.4 + warm * 1.4), GOLD, .5 + warm * .45, 'soft-light', .5)
  glow(pen, x, y, s * (1.25 - warm * .3), AMBER, .2 + warm * .16)
  // the core: small and hot, only as the fist gathers; the knuckles stay readable round it
  glow(pen, x, y, s * .55, AMBER, warm * warm * .95, 'screen', .45)
  glow(pen, x, y, s * .2, GOLD, warm * warm * .85, 'lighter', .5)
  if (warm < .12 || W < 360 || still()) return // too small to read in the corner mirror
  pen.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 16; i++) {
    // specks drawn in from round the hand, each on its own slow spiral
    const k = (now / (900 + (i % 5) * 140) + i * .618 + seed) % 1
    const a = i * 2.4 + seed * 3 + k * 2.2, r = s * (.25 + (1 - k) * (.8 + (i % 3) * .2))
    mote(pen, x + Math.cos(a) * r, y + Math.sin(a) * r * .85, Math.max(.7, s * (.008 + (i % 4) * .004)), Math.sin(k * Math.PI) * warm * .85)
  }
  pen.globalCompositeOperation = 'source-over'
}

/** The throw: the light leaves the hand and lights the whole picture for a moment. */
function flash(pen, W, H, x, y, age) {
  const k = age / 700
  if (k >= 1) return
  const fade = (1 - k) * (1 - k)
  if (still()) return glow(pen, x, y, H * .7, GOLD, .45 * (1 - k), 'lighter', .5)
  const spread = 1 - (1 - k) ** 3
  glow(pen, x, y, H * (.45 + spread * .9), GOLD, fade, 'soft-light', .6)
  glow(pen, x, y, H * (.15 + spread * .7), AMBER, .55 * fade, 'lighter', .5)
  glow(pen, x, y, H * .09 * (1 + k), PALE, .95 * fade, 'lighter', .5)
  // embers thrown out with it, falling a little as they die
  pen.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 24; i++) {
    const a = i * 2.39996 + (i % 5) * .5, far = H * spread * (.08 + ((i * i * .3719) % 1) * .38)
    mote(pen, x + Math.cos(a) * far, y + Math.sin(a) * far + H * .1 * k * k, H * (.002 + (i % 3) * .0012), 1 - k)
  }
  pen.globalCompositeOperation = 'source-over'
}

/** The lamp on the check screen: a small storm lantern. lit 0..1. */
function lantern(pen, x, y, s, lit) {
  glow(pen, x, y, s * (3 + lit * 4), GOLD, .5 + lit * .45, 'soft-light', .5)
  glow(pen, x, y, s * (1.6 + lit), AMBER, .34 + lit * .4)
  pen.fillStyle = `rgba(${AMBER},${.3 + lit * .45})`
  pen.beginPath()
  pen.roundRect(x - s * .46, y - s * .62, s * .92, s * 1.24, s * .3)
  pen.fill()
  glow(pen, x, y + s * .08, s * .5, PALE, .95, 'lighter', .5)
  // cap, base and handle in dark brass
  pen.fillStyle = pen.strokeStyle = 'rgb(58,42,28)'
  pen.fillRect(x - s * .6, y - s * .84, s * 1.2, s * .26)
  pen.fillRect(x - s * .6, y + s * .58, s * 1.2, s * .3)
  pen.lineWidth = Math.max(1.5, s * .12)
  pen.beginPath()
  pen.arc(x, y - s * .84, s * .44, Math.PI, 0)
  pen.stroke()
}

/** The video, mirrored, filling the canvas (which has the camera's own shape). */
function mirrored(pen, video, W, H, shade) {
  pen.save()
  pen.translate(W, 0)
  pen.scale(-1, 1)
  pen.drawImage(video, 0, 0, W, H)
  pen.fillStyle = `rgba(0,0,0,${shade})`
  pen.fillRect(0, 0, W, H)
  pen.restore()
}

/** The corners and sides fall into the night, so the player is the lit thing in it. */
function dusk(pen, W, H) {
  const g = pen.createRadialGradient(W / 2, H * .46, Math.min(W, H) * .34, W / 2, H * .46, Math.hypot(W, H) * .56)
  g.addColorStop(0, `rgba(${NIGHT},0)`)
  g.addColorStop(1, `rgba(${NIGHT},.82)`)
  pen.globalCompositeOperation = 'source-atop'
  pen.fillStyle = g
  pen.fillRect(0, 0, W, H)
  pen.globalCompositeOperation = 'source-over'
}

/** No frame round the picture: its edges go out into the night. Painted over, not rubbed out: rubbing out has a
 *  shader of its own, built (over 100 ms) the first time it is used. */
function feather(pen, W, H, depth = .11) {
  const d = Math.min(W, H) * depth
  for (const [x0, y0, x1, y1, x, y, w, h] of [[0, 0, d, 0, 0, 0, d, H], [W, 0, W - d, 0, W - d, 0, d, H], [0, 0, 0, d, 0, 0, W, d], [0, H, 0, H - d, 0, H - d, W, d]]) {
    const g = pen.createLinearGradient(x0, y0, x1, y1)
    for (let k = 0; k <= 1; k += .25) g.addColorStop(k, `rgba(10,16,28,${1 - k * k * (3 - 2 * k)})`)
    pen.fillStyle = g
    pen.fillRect(x, y, w, h)
  }
}

/** A small reading of how light the picture is, a few times a second at most. */
function lightMeter(video, every) {
  const probe = Object.assign(document.createElement('canvas'), { width: 32, height: 24 }).getContext('2d', { willReadFrequently: true })
  let luma = 255, looked = -Infinity
  return now => {
    if (now - looked >= every && video.videoWidth) {
      looked = now
      probe.drawImage(video, 0, 0, 32, 24)
      const p = probe.getImageData(0, 0, 32, 24).data
      let sum = 0
      for (let i = 0; i < p.length; i += 4) sum += p[i] * .21 + p[i + 1] * .72 + p[i + 2] * .07
      luma = sum / 768
    }
    return luma
  }
}

const STYLE = `
#calibrate.cam{position:fixed;inset:0;z-index:95;display:flex;flex-direction:column;align-items:center;gap:clamp(8px,1.6vh,18px);padding:clamp(14px,2.6vh,30px) 24px clamp(12px,2.2vh,24px);box-sizing:border-box;background:radial-gradient(120% 85% at 50% 35%,#0d1421,rgb(${NIGHT}) 70%);color:#f4efe3;text-align:center;font-family:Space,system-ui,sans-serif;cursor:default;overflow:hidden;transition:opacity .45s;outline:none}
#calibrate.cam.gone{opacity:0;pointer-events:none}
#calibrate.cam .rain{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#calibrate.cam .view{position:relative;flex:1;min-height:0;width:100%;display:grid;place-items:center}
#calibrate.cam .picture{display:block}
#calibrate.cam .under{position:relative;display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:8px 22px}
#calibrate.cam .hand{display:flex;align-items:center;gap:8px;padding:6px 14px;border-radius:20px;border:1px dashed #a9b8d066;color:#aeb8c8;font-size:15px}
#calibrate.cam .hand i{width:10px;height:10px;border-radius:50%;border:1px solid currentColor}
#calibrate.cam .hand.seen{border-style:solid;color:#e4ecfa;border-color:#c9d8f599}
#calibrate.cam .hand.seen i{background:currentColor}
#calibrate.cam .hand.good{color:rgb(${AMBER});border-color:rgb(${AMBER})}
#calibrate.cam .private{color:#e4e0d6;font-size:15px}
#calibrate.cam .words{position:relative;display:grid;line-height:1.2;justify-items:center;gap:clamp(5px,.9vh,10px);min-height:clamp(128px,19vh,166px);align-content:start}
#calibrate.cam h2{margin:0;font:500 clamp(28px,3.3vw,48px)/1.08 Space,system-ui,sans-serif;letter-spacing:-.015em;text-wrap:balance;text-shadow:0 2px 24px #000}
#calibrate.cam p{margin:0;color:#c3c9d1;font-size:clamp(16px,1.35vw,20px);line-height:1.4;max-width:36em;text-wrap:balance}
#calibrate.cam .fill{display:grid;justify-items:center;gap:5px;color:rgb(${AMBER});font-size:14px;transition:opacity .2s}
#calibrate.cam .bar{width:min(340px,70vw);height:9px;background:#f4efe324;border-radius:5px;overflow:hidden}
#calibrate.cam .lede{position:relative;margin:0;color:#f4efe3;font-size:clamp(18px,1.9vw,27px);text-shadow:0 2px 18px #000}
#calibrate.cam .coach{width:clamp(240px,min(23vw,44vh),400px);bottom:clamp(64px,10vh,100px)}
#calibrate.cam.stepping .words :is(h2,p){position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
#calibrate.cam.stepping .words{min-height:clamp(30px,5vh,46px)}
#calibrate.cam .hand{display:none}
#calibrate.cam .bar b{display:block;height:100%;width:100%;transform-origin:0 50%;transform:scaleX(0);background:rgb(${AMBER});box-shadow:0 0 10px rgb(${AMBER})}
#calibrate.cam .note{color:#aab2bf;font-size:14px}
#calibrate.cam .foot{position:relative;width:100%;display:grid;justify-items:center;gap:7px}
#calibrate.cam .ways{display:flex;gap:18px;justify-content:center;align-items:center;min-height:42px}
#calibrate.cam .cost{color:#98a1ae;font-size:13px;min-height:1.3em}
#calibrate.cam button{font:500 15px/1 Space,system-ui,sans-serif;color:#f4efe3;background:#f4efe314;border:0;border-radius:3px;padding:13px 22px;cursor:pointer}
#calibrate.cam button:hover{background:#f4efe326}
#calibrate.cam button:focus-visible{outline:2px solid rgb(${AMBER});outline-offset:2px}
#calibrate.cam .mouse{background:none;color:#a9b0bc;text-decoration:underline;text-underline-offset:5px;text-decoration-color:#a9b0bc55;padding:13px 6px}
#calibrate.cam .mouse:hover{color:#f4efe3;background:none}
#calibrate.cam.help{background:radial-gradient(90% 75% at 50% 45%,#ffe9c9,#fff6e8 70%);color:#1a1206}
#calibrate.cam.help :is(.rain,.cost,.coach p){display:none}
#calibrate.cam.help .view{width:64%}
#calibrate.cam.help :is(.lede,h2,p,.private,.note,.cost,.fill){color:#1a1206;text-shadow:none}
#calibrate.cam.help button{color:#f4efe3;background:#1c1710}
#calibrate.cam.help .mouse{color:#1a1206;background:none;text-decoration-color:#1a120688}
#calibrate .sr,#cam-mirror .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media (prefers-reduced-motion:reduce){#calibrate.cam,#calibrate.cam .bar,#cam-mirror,#cam-mirror *{transition:none}}
#cam-mirror{position:fixed;left:clamp(14px,2vw,40px);bottom:clamp(16px,3vh,40px);z-index:55;display:grid;justify-items:start;gap:8px;pointer-events:none;font-family:Space,system-ui,sans-serif;color:#f4efe3}
#cam-mirror canvas{display:block;opacity:.9;transition:opacity .3s}
#cam-mirror.off canvas,#cam-mirror.off .why{display:none}
#cam-mirror .tip{font-size:14px;color:#f4efe3;text-shadow:0 1px 6px #000,0 0 2px #000;opacity:0;transition:opacity .6s}
#cam-mirror .tip.on{opacity:.9}
#cam-mirror.lost canvas{opacity:1}
#cam-mirror .why{display:grid;gap:7px;max-width:270px;padding:9px 13px 10px;border-radius:3px;background:rgba(${NIGHT},.88);font-size:15px;line-height:1.35;opacity:0;transition:opacity .3s}
#cam-mirror.lost .why{position:fixed;left:50%;bottom:22%;transform:translateX(-50%);width:max-content;max-width:min(88vw,620px);padding:16px 28px;text-align:center;font-size:clamp(20px,2vw,28px);border:1px solid rgb(${AMBER})}
#cam-mirror .why.on{opacity:1}
#cam-mirror.away canvas{opacity:.3}
/* the pause menu has its own words where the mirror sits */
body:has(#story-pause:not([hidden])) #cam-mirror{display:none}
#cam-mirror .why i{height:6px;background:#f4efe322;border-radius:2px;overflow:hidden}
#cam-mirror .why b{display:block;height:100%;transform-origin:0 50%;transform:scaleX(0);background:rgb(${AMBER})}
@media (max-height:520px){#cam-mirror{bottom:8px}}
`
function style() {
  if (document.getElementById('cam-style')) return
  const sheet = document.createElement('style')
  sheet.id = 'cam-style'
  sheet.textContent = STYLE
  document.head.append(sheet)
}

/** Thin slanted rain behind everything. One still picture of it when motion is to be kept down. */
function rain(canvas) {
  const pen = canvas.getContext('2d')
  const drops = Array.from({ length: 150 }, (_, i) => ({ x: (i * .6180339) % 1, y: (i * .754877) % 1, z: .35 + ((i * .5698) % 1) * .65 }))
  let drawn = -Infinity
  return now => {
    const W = canvas.clientWidth, H = canvas.clientHeight
    const resized = canvas.width !== W || canvas.height !== H
    if (!resized && (still() || now - drawn < 40)) return
    drawn = now
    if (resized) { canvas.width = W; canvas.height = H }
    pen.clearRect(0, 0, W, H)
    pen.lineWidth = 1
    for (const d of drops) {
      const y = ((d.y + (still() ? 0 : now * .00045 * d.z)) % 1) * (H + 60) - 30, x = d.x * (W + 80) - y * .12
      pen.strokeStyle = `rgba(170,195,225,${.05 + d.z * .1})`
      pen.beginPath()
      pen.moveTo(x, y)
      pen.lineTo(x - 3 * d.z, y + 26 * d.z)
      pen.stroke()
    }
  }
}

// 'skip' and 'defaults' do the same thing, so they are one button with one name
const ACTIONS = { retry: 'Try again', defaults: 'Play without setup', skip: 'Play without setup' }
const HAND_WORDS = { unseen: 'not seen yet', open: 'open', closed: 'fist', half: 'half closed', far: 'seen, too far', near: 'seen, too close', side: 'seen, at the edge', top: 'seen, too high', low: 'seen, too low' }
const FILLING = { find: 'Holding still', fists: 'Holding your fists' }
/** @returns {'mac' | 'windows' | 'system'} */
const platform = () => /Mac/.test(globalThis.navigator?.platform ?? '') ? 'mac' : /Win/.test(globalThis.navigator?.platform ?? '') ? 'windows' : 'system'

/**
 * The full screen check. `source` is the camera source from fist.ts: video, detector, listen, stats.
 * Optional, and used when present: source.status = { stream, model } while the camera is still starting,
 * and source.restart() to ask for the camera again.
 * @returns {Promise<{ profile: { F: number, O: number } | null, choice: 'hands' | 'mouse' | 'defaults' }>}
 */
export function showCheck(source, { profile = null, root = document.body } = {}) {
  style()
  const box = document.createElement('div')
  box.id = 'calibrate' // the same id as before: clicks here never hand the night to the mouse
  box.className = 'cam'
  box.tabIndex = -1
  box.setAttribute('role', 'dialog')
  box.setAttribute('aria-modal', 'true')
  box.setAttribute('aria-labelledby', 'cam-title')
  box.setAttribute('aria-describedby', 'cam-line')
  box.innerHTML = `<canvas class="rain" aria-hidden="true"></canvas>
    <p class="lede">Your hands are the controller. You throw light at people to stop them.</p>
    <div class="view"><canvas class="picture" role="img" aria-label="Your camera picture, mirrored"></canvas></div>
    <div class="under"><span class="hand" data-side="left"><i></i><span></span></span><span class="private">The picture stays on this device.</span><span class="hand" data-side="right"><i></i><span></span></span></div>
    <div class="words"><div aria-live="polite" aria-atomic="true"><h2 id="cam-title"></h2><p id="cam-line"></p></div>
      <div class="fill"><span></span><div class="bar" role="progressbar" aria-labelledby="cam-title" aria-valuemin="0" aria-valuemax="100"><b></b></div></div>
      <span class="note"></span></div>
    <span class="sr" role="status"></span>
    <div class="foot"><div class="ways"><span class="choices"></span><button type="button" class="mouse">Use the mouse instead</button></div><span class="cost"></span></div>`
  const q = selector => /** @type {HTMLElement} */ (box.querySelector(selector))
  const title = q('h2'), line = q('#cam-line'), bar = q('.bar'), fill = q('.bar b'), seenText = q('.sr'), ways = q('.choices')
  const gauge = q('.fill'), filling = q('.fill span'), note = q('.note'), cost = q('.cost')
  const chips = ['left', 'right'].map(side => { const chip = q(`[data-side="${side}"]`); return { side, chip, text: /** @type {HTMLElement} */ (chip.querySelector('span')) } })
  const view = q('.view'), canvas = /** @type {HTMLCanvasElement} */ (q('.picture')), pen = canvas.getContext('2d')
  const weather = rain(/** @type {HTMLCanvasElement} */ (q('.rain')))
  const coach = createCoach(box)
  const rings = createRings(box) // the game's own closing ring

  const before = /** @type {HTMLElement | null} */ (document.activeElement)
  const hushed = [...root.children].filter(el => el instanceof HTMLElement && !el.inert)
  for (const el of hushed) /** @type {HTMLElement} */ (el).inert = true
  root.append(box)
  box.focus()

  const check = createCheck({ profile })
  const detector = source.detector
  const video = source.video
  detector.profile = profile // a newcomer's hands are learned afresh
  // the lamp here is something to throw at, though the night has not listed it: judge a throw as at a thing in play
  const config = detector.config, farGate = config?.farGate
  if (config) config.farGate = config.gate
  const meter = lightMeter(video, 300)
  const lamp = source.lamp ??= createScreenLight(root) // the source takes it down
  lamp.hold(true) // learning: the page is the lamp
  const fresh = createFresh()
  /** @type {'site' | 'mac' | 'windows' | 'system'} */
  let blocked = 'site'
  const whoBlocks = () => globalThis.navigator?.permissions?.query({ name: /** @type {PermissionName} */ ('camera') })
    .then(p => { blocked = p.state === 'granted' ? platform() : 'site' }, () => {})
  whoBlocks()
  let burst = false, turnedUntil = 0, defaults = false
  const flashes = []
  const last = { left: { x: .28, y: .55 }, right: { x: .72, y: .55 } }
  const stop = source.listen(events => {
    for (const e of events) {
      if (e.type === 'fizzle') turnedUntil = performance.now() + 2500
      // the check judges the resting hand itself, on its own lamp: a shot at something unseen is not a throw
      if (e.type !== 'burst' || e.by === 'lock') continue
      burst = true
      for (const side of e.hand === 'both' ? ['left', 'right'] : [e.hand]) flashes.push({ side, t: performance.now(), ...last[side] })
    }
  })

  return new Promise(resolve => {
    let timer = 0, shown = '', actions = '', readyAt = 0, moved = 0, movedAt = performance.now(), then = performance.now(), stage = '', side = 'right'
    const gathered = { left: 0, right: 0 }

    function finish(choice, learned) {
      if (box.classList.contains('gone')) return
      cancelAnimationFrame(timer)
      stop()
      lamp.hold(false)
      coach.dispose()
      removeEventListener('keydown', key, true)
      // skipping leaves a saved player their own hands
      detector.profile = choice === 'hands' ? learned : profile
      if (config) config.farGate = farGate
      source.reset?.()
      box.classList.add('gone')
      setTimeout(() => {
        rings.dispose()
        box.remove()
        for (const el of hushed) /** @type {HTMLElement} */ (el).inert = false
        before?.focus?.()
        resolve({ profile: choice === 'hands' ? learned : null, choice })
      }, still() ? 0 : 450)
    }
    function act(name) {
      if (name === 'retry') {
        movedAt = performance.now()
        source.restart?.()
        whoBlocks()
        detector.profile = profile
        check.retry()
      } else {
        defaults = true
        detector.profile = null
        check.useDefaults()
      }
      box.focus()
    }
    // the game behind hears none of these keys
    function key(e) {
      e.stopPropagation()
      if (e.code === 'Escape') { e.preventDefault(); finish('mouse') }
      if (e.code !== 'Tab') return
      const stops = [...box.querySelectorAll('button')], i = stops.indexOf(/** @type {any} */ (document.activeElement))
      e.preventDefault()
      stops[i < 0 ? (e.shiftKey ? stops.length - 1 : 0) : (i + (e.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus()
    }
    addEventListener('keydown', key, true)
    q('.mouse').addEventListener('click', () => finish('mouse'))
    // the mouse works beside the hands: a click anywhere but on a button does the step
    let clicked = false
    box.addEventListener('click', e => { if (!/** @type {Element} */ (e.target).closest?.('button')) clicked = true })

    function input(now) {
      let stream = source.status?.stream ?? (video.videoWidth ? 'on' : 'asking')
      // the clock for a frozen picture starts when there is a picture to freeze
      if (stream !== 'on' || video.currentTime !== moved || document.hidden) { moved = video.currentTime; movedAt = now }
      if (stream === 'on' && video.videoWidth && now - movedAt > 2500) stream = 'frozen'
      const light = detector.state(now)
      const fps = source.stats?.fps || 30
      const seen = side => {
        const s = fresh(side, detector.seen(side), now, fps)
        return s && light[side].present ? { o: s.o, size: s.S } : null
      }
      const luma = meter(now)
      const out = { stream, model: source.status?.model ?? 'ready', luma, aspect: (video.videoWidth || 4) / (video.videoHeight || 3), lit: lamp.tick(luma, now), fps, blocked, canRetry: !!source.restart, span: source.stats?.span,
        light, seen: { left: seen('left'), right: seen('right') }, burst, turned: now < turnedUntil, pass: clicked }
      burst = false
      clicked = false
      return out
    }

    const put = (el, text) => { if (el.textContent !== text) el.textContent = text }
    function words(v) {
      const next = v.title + '\n' + v.line
      if (next !== shown) {
        shown = next
        title.textContent = v.title
        line.textContent = v.line
      }
      // retry is for a camera or tracking that is away; while it works, the check is already watching
      const offered = v.actions.filter(a => a in ACTIONS && (a !== 'retry' || v.stage === 'trouble' || v.stage === 'waking'))
      const asked = offered.filter((a, i) => offered.findIndex(b => ACTIONS[b] === ACTIONS[a]) === i).join()
      if (asked !== actions) {
        actions = asked
        const lost = ways.contains(document.activeElement)
        ways.replaceChildren(...(asked ? asked.split(',') : []).map(name => {
          const b = document.createElement('button')
          b.type = 'button'
          b.textContent = ACTIONS[name]
          b.addEventListener('click', () => act(name))
          return b
        }))
        // Try again may be offered to the keyboard; skipping never is, so no stray Enter skips the learning
        if (asked.includes('retry') && (lost || document.activeElement === box)) /** @type {HTMLElement} */ (ways.firstElementChild).focus()
        else if (lost) box.focus()
      }
      put(cost, !/defaults|skip/.test(asked) ? '' : v.actions.includes('defaults') ? 'Still watching. Or play now with untuned hands.' : 'Skips the tuning. Your hands still work.')
      const progress = v.stage === 'ready' ? 1 : clamp(v.progress)
      fill.style.transform = `scaleX(${progress})`
      gauge.style.opacity = FILLING[v.stage] && progress > .02 ? '1' : '0'
      if (FILLING[v.stage]) put(filling, FILLING[v.stage])
      gauge.style.display = v.stage === 'palm' ? 'none' : ''
      line.hidden = !v.line
      bar.setAttribute('aria-valuenow', String(Math.round(progress * 100)))
      put(note, v.note)
      const watching = ['find', 'palm'].includes(v.stage)
      for (const { side, chip, text } of chips) {
        const state = v.hands[side]
        chip.style.visibility = watching ? '' : 'hidden'
        chip.className = 'hand' + (state === 'unseen' ? '' : v.good[side] ? ' seen good' : ' seen')
        put(text, `${side === 'left' ? 'Left' : 'Right'} hand: ${HAND_WORDS[state]}`)
      }
      const found = ['left', 'right'].filter(side => v.good[side])
      put(seenText, found.length === 2 ? 'Both hands found.' : found.length ? `Your ${found[0]} hand is found.` : '')
    }

    /** A ring on a hand the game sees, so "seen" is never a guess. */
    function ring(w, h, at, good) {
      const x = at.x * w, y = at.y * h, r = Math.max(at.size, .06) * h * 1.1
      pen.save()
      pen.strokeStyle = good ? `rgb(${AMBER})` : '#dbe6fa'
      pen.lineWidth = good ? 3 : 2
      if (!good) pen.setLineDash([7, 6])
      pen.beginPath()
      pen.arc(x, y, r, 0, 7)
      pen.stroke()
      pen.restore()
    }

    function picture(v, light, now, dt) {
      const vw = video.videoWidth || 4, vh = video.videoHeight || 3
      const W = view.clientWidth, H = view.clientHeight, scale = Math.min(W / vw, H / vh)
      const w = Math.max(1, Math.round(vw * scale)), h = Math.max(1, Math.round(vh * scale)), sharp = Math.min(devicePixelRatio || 1, 1.5)
      if (canvas.width !== Math.round(w * sharp) || canvas.height !== Math.round(h * sharp)) {
        canvas.width = Math.round(w * sharp)
        canvas.height = Math.round(h * sharp)
        canvas.style.width = w + 'px'
        canvas.style.height = h + 'px'
      }
      pen.setTransform(sharp, 0, 0, sharp, 0, 0)
      pen.clearRect(0, 0, w, h)
      const live = video.videoWidth > 0 && !['denied', 'missing', 'busy'].includes(v.fault)
      if (live) {
        mirrored(pen, video, w, h, .06)
        // night air over the room
        pen.fillStyle = 'rgba(46,72,128,.2)'
        pen.fillRect(0, 0, w, h)
        dusk(pen, w, h) // before any light, so no hand's light is greyed by it
      }
      const dim = Math.max(gathered.left, gathered.right)
      if (live && dim > .05) { pen.fillStyle = `rgba(${NIGHT},${dim * .28})`; pen.fillRect(0, 0, w, h) }

      const lamped = live && (v.stage === 'palm' || v.stage === 'ready')
      if (lamped) lantern(pen, TARGET.x * w, TARGET.y * h, h * .07, v.stage === 'ready' ? 1 : v.restP)

      // light only where a hand is being seen right now
      for (const [i, side] of ['left', 'right'].entries()) {
        const hand = light[side], here = live && v.hands[side] !== 'unseen' && hand.at
        // light gathers in the palm that is on the lamp
        const want = here ? Math.max(held(hand), side === v.restHand ? v.restP : 0) : 0
        gathered[side] = here ? gathered[side] + (want - gathered[side]) * (still() ? 1 : clamp(dt / 120)) : 0
        if (!here) continue
        const on = hand.cam ?? hand.at
        last[side] = { x: on.x, y: on.y }
        if (v.hands[side] !== 'low') handLight(pen, w, h, hand, gathered[side], now, i * .37)
      }
      while (flashes.length && now - flashes[0].t > 700) flashes.shift()
      for (const f of flashes) flash(pen, w, h, f.x * w, f.y * h, now - f.t)
      if (live) feather(pen, w, h, .05)
      // the hand on the lamp wears the closing ring instead of its own
      for (const side of ['left', 'right']) if (live && side !== v.restHand && v.hands[side] !== 'unseen' && light[side].at) ring(w, h, light[side].cam ?? light[side].at, v.good[side])
    }

    /** The game's ring (hand-help.js) closing on the lamp. It takes an aim, so the lamp's place on screen is turned into one. */
    function closing(v) {
      const at = canvas.getBoundingClientRect(), tall = Math.tan(36 * Math.PI / 180)
      const yaw = Math.atan((2 * (at.left + TARGET.x * at.width) / innerWidth - 1) * tall * innerWidth / innerHeight)
      const pitch = Math.atan((1 - 2 * (at.top + TARGET.y * at.height) / innerHeight) * Math.cos(yaw) * tall)
      const lock = side => ({ lock: v.restHand === side ? { p: v.restP, aim: { yaw, pitch } } : null })
      rings.show(/** @type {any} */ ({ left: lock('left'), right: lock('right') }))
    }

    /** The one thing to do, drawn and said beside the picture. */
    function lesson(v, seen, now) {
      // the step before is answered first, then the next one comes
      if (stage && v.stage !== stage && (v.stage === 'palm' || v.stage === 'ready') && !defaults && !v.auto) coach.yes(now)
      stage = v.stage
      const act = v.stage === 'find' ? 'raise' : v.stage === 'palm' ? 'onLamp' : ''
      box.classList.toggle('stepping', !v.help && (!!act || coach.praising))
      // a step that is not working: the whole page is a lamp on the player's face
      box.classList.toggle('help', v.help)
      box.dataset.stage = v.stage
      const there = ['left', 'right'].filter(s => v.hands[s] !== 'unseen')
      if (there.length === 1) side = there[0]
      if (v.stage === 'trouble') return coach.hide()
      coach.show(act, { now, side, helpNow: !v.help && v.fault === 'dark' ? DARK : '',
        // the check's own words for what is wrong, said once the step has waited
        help: !v.help && v.fault && !['slow', 'dark'].includes(v.fault) ? `${v.title} ${v.line}`.trim() : '',
        state: { seen: there.length > 0, both: there.length === 2, open: there.some(s => v.hands[s] === 'open'), dark: seen.luma < 45 } })
    }

    function frame() {
      const now = performance.now(), dt = now - then
      then = now
      const seen = input(now)
      const v = check.push(seen, now)
      if (v.profile && !defaults) detector.profile = v.profile // the throw is judged by the player's own hands
      weather(now)
      words(v)
      lesson(v, seen, now)
      picture(v, seen.light, now, dt)
      closing(v)
      if (v.mouse) return finish('mouse')
      if (v.stage === 'ready') {
        // the palm's light has gone to the lamp: show it arrive
        if (!readyAt && !defaults) flashes.push({ side: 'right', t: now, ...TARGET })
        readyAt ||= now
        // long enough to read it and to see the light out
        if (now - readyAt > (defaults ? 500 : 1400)) return finish(defaults || !v.profile ? 'defaults' : 'hands', v.profile)
      } else readyAt = 0
      timer = requestAnimationFrame(frame)
    }
    timer = requestAnimationFrame(frame)
  })
}

/** The advice rules of hand-help.js, said in a few words. */
/** @type {[RegExp, string][]} */
const SHORT = [[/slow/, 'Camera is slow. The mouse works too.'], [/cannot see/, "I can't see your hand. Lift it up."],
  [/palm/, 'Turn your palm to the camera.'], [/inside/, 'Bring your hand back into the picture.'], [/closer/, 'Come a little closer.'], [/back/, 'Move your hand back a little.']]

/** A small mark for one hand, no words: dashed when unseen, pale when seen, rays when thrown. */
function mark(pen, x, y, size, thumb, state) {
  if (state === 'thrown') {
    glow(pen, x, y, size * .62, GOLD, .9)
    pen.strokeStyle = `rgb(${PALE})`
    pen.lineWidth = 2
    pen.beginPath()
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4
      pen.moveTo(x + Math.cos(a) * size * .22, y + Math.sin(a) * size * .22)
      pen.lineTo(x + Math.cos(a) * size * .55, y + Math.sin(a) * size * .55)
    }
    pen.stroke()
    return
  }
  pen.save()
  handShape(pen, x, y, size, thumb)
  if (state === 'seen') {
    pen.shadowColor = `rgb(${AMBER})`
    pen.shadowBlur = 8
    pen.fillStyle = `rgb(${PALE})`
    pen.fill()
  } else {
    pen.fillStyle = `rgba(${NIGHT},.75)`
    pen.fill()
    pen.lineJoin = 'round'
    pen.strokeStyle = 'rgba(190,204,228,.8)'
    pen.lineWidth = 1.4
    pen.setLineDash([3, 3])
    pen.stroke()
    pen.setLineDash([])
  }
  pen.restore()
}

/**
 * The corner mirror for play. tick() once a drawn frame with the light the game is using; V hides it.
 * It says why the hands are lost, so the source is made with help: false beside it.
 */
export function createMirror(source, root = document.body) {
  style()
  const box = document.createElement('div')
  box.id = 'cam-mirror'
  box.innerHTML = `<div class="why"><span></span><i><b></b></i></div><div class="tip">G: screen light off / on</div><canvas role="img" aria-label="Your camera, mirrored"></canvas><span class="sr" role="status"></span>`
  const why = /** @type {HTMLElement} */ (box.querySelector('.why')), text = why.querySelector('span')
  const fill = /** @type {HTMLElement} */ (why.querySelector('b')), said = box.querySelector('.sr')
  const canvas = box.querySelector('canvas'), pen = canvas.getContext('2d')
  root.append(box)
  const video = source.video
  const advise = createAdvice()
  const meter = lightMeter(video, 900)
  const lamp = source.lamp ??= createScreenLight(root)
  const fresh = createFresh()
  const tip = /** @type {HTMLElement} */ (box.querySelector('.tip'))
  let drawn = -Infinity, turnedUntil = 0, lost = false, back = 0, reason = '', goneAt = -1, tipAt = -1, darkSaid = false
  const toldDark = new Set() // places where "It's dark" has had its one saying
  const thrown = { left: null, right: null }
  const stop = source.listen?.(events => {
    const now = performance.now()
    for (const e of events) {
      if (e.type === 'fizzle') turnedUntil = now + 2500
      if (e.type === 'burst') for (const side of e.hand === 'both' ? ['left', 'right'] : [e.hand]) thrown[side] = { t: now }
    }
  })
  const toggle = () => { box.classList.toggle('off') }
  const key = e => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target?.closest?.('input, textarea, select')) return
    if (e.code === 'KeyV') toggle()
    if (e.code === 'KeyG') lamp.toggle()
  }
  addEventListener('keydown', key)

  return {
    tick(light, fps, t) {
      if (t - drawn < 80) return // a dozen pictures a second is plenty for a glance
      const dt = Math.min(200, t - drawn)
      drawn = t
      const present = light.left.present || light.right.present
      const luma = meter(t)
      lamp.show(!source.away)
      if (!source.away && video.videoWidth) lamp.tick(luma, t)
      lamp.hand(present, light.lostMs, source.asking) // campaign.js says whether it is waiting for hands
      // the key is told once, the first time the screen lights up in play, for eight seconds
      if (tipAt < 0 && document.body.classList.contains('cam-lit')) tipAt = t
      tip.classList.toggle('on', tipAt >= 0 && t - tipAt < 8000)
      let line = advise({ luma, fps: fps || 30, light, turned: !present && t < turnedUntil }, t)
      line = line && (SHORT.find(([match]) => match.test(line))?.[1] ?? line)
      // gone for a moment, not a blink between two frames
      if (!present && light.lostMs > 900) { lost = true; back = 0 } else if (lost && present) {
        back += dt
        if (back >= 700) { lost = false; back = 0; reason = '' }
      }
      // a reason already put right is not why the hands go next time
      if (line || present) reason = line
      // the camera itself has gone: said large for a few seconds, then quietly in the corner until it is back
      if (!source.away) goneAt = -1
      else if (goneAt < 0) goneAt = t
      box.classList.toggle('away', goneAt >= 0)
      if (goneAt >= 0) lost = false
      let words = goneAt >= 0 ? 'Camera stopped. You have the mouse: hold the button, then let go.' : lost ? back > 0 ? 'Hold still. Finding you again.' : reason || (lamp.lit ? DARK : "I can't see your hand. Lift it up.") : line
      // "It's dark" only once no hand has been seen for a few seconds: never over a working hand
      if (words === DARK && (present || light.lostMs < 3000 || !darkSaid && toldDark.has(source.place))) words = lost ? "I can't see your hand. Lift it up." : ''
      darkSaid = words === DARK
      if (darkSaid) toldDark.add(source.place)
      if (words) {
        if (text.textContent !== words) text.textContent = said.textContent = words
      } else if (said.textContent) said.textContent = ''
      why.classList.toggle('on', !!words)
      fill.parentElement.style.display = lost && back > 0 ? '' : 'none'
      fill.style.transform = `scaleX(${clamp(back / 700)})`
      box.classList.toggle('lost', lost || goneAt >= 0 && t - goneAt < 6000)
      if (box.classList.contains('off') || !video.videoWidth) return

      const shape = video.videoWidth / video.videoHeight
      const big = document.body.classList.contains('learning')
      let w = Math.round(big ? clamp(innerWidth * .23, 230, 400) : clamp(innerWidth * .165, 176, 264)), h = Math.round(w / shape)
      const tall = Math.round(innerHeight * (big ? .36 : .27))
      if (h > tall) { h = tall; w = Math.round(h * shape) }
      const sharp = Math.min(devicePixelRatio || 1, 1.5)
      const size = clamp(w * .17, 30, 42), strip = Math.round(size * 1.2) + 6
      if (canvas.width !== Math.round(w * sharp) || canvas.height !== Math.round((h + strip) * sharp)) {
        canvas.width = Math.round(w * sharp)
        canvas.height = Math.round((h + strip) * sharp)
        canvas.style.width = w + 'px'
        canvas.style.height = h + strip + 'px'
      }
      pen.setTransform(sharp, 0, 0, sharp, 0, 0)
      pen.clearRect(0, 0, w, h + strip)
      // light falls on the picture, not on the strip under it
      pen.save()
      pen.beginPath()
      pen.rect(0, 0, w, h)
      pen.clip()
      // dim while all is well, brighter when the player has to look
      mirrored(pen, video, w, h, lost ? .15 : .45)
      pen.fillStyle = 'rgba(46,72,128,.18)'
      pen.fillRect(0, 0, w, h)
      const states = {}
      for (const [i, side] of /** @type {const} */ (['left', 'right']).entries()) {
        const hand = light[side], flung = thrown[side] && t - thrown[side].t < 500
        const reading = source.detector?.seen(side)
        // a source with no readings to check is taken at its word
        const here = hand.present && (!source.detector || !!fresh(side, reading, t, fps))
        const warm = here ? Math.max(held(hand), hand.lock?.p ?? 0) : 0
        states[side] = flung ? 'thrown' : !here ? 'unseen' : 'seen'
        if (here && hand.at) {
          const on = hand.cam ?? hand.at
          thrown[side] && Object.assign(thrown[side], { x: on.x, y: on.y })
          handLight(pen, w, h, hand, warm, t, i * .37)
          // while learning, a hand that is seen is marked as plainly as can be
          if (big) {
            pen.strokeStyle = `rgb(${AMBER})`
            pen.lineWidth = 3
            pen.beginPath()
            pen.arc(on.x * w, on.y * h, Math.max(on.size, .06) * h * 1.2, 0, 7)
            pen.stroke()
          }
        }
        if (flung && thrown[side].x !== undefined) flash(pen, w, h, thrown[side].x * w, thrown[side].y * h, t - thrown[side].t)
      }
      pen.restore()
      feather(pen, w, h)
      // one mark and one word per hand under its side of the picture
      pen.fillStyle = `rgba(${NIGHT},.82)`
      pen.fillRect(0, h, w, strip)
      for (const [side, x, thumb] of /** @type {const} */ ([['left', w * .27, 1], ['right', w * .73, -1]])) {
        mark(pen, x, h + size * .62, size, thumb, states[side])
      }
      canvas.setAttribute('aria-label', `Your camera. Left hand ${states.left === 'unseen' ? 'not seen' : states.left}, right hand ${states.right === 'unseen' ? 'not seen' : states.right}.`)
    },
    toggle,
    dispose() {
      stop?.()
      removeEventListener('keydown', key)
      box.remove()
    }
  }
}
