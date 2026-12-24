// The camera check you see, and the small mirror in play. camera-check.js has the rules; this draws them:
// your own picture, mirrored, with light where the game sees your hands, one title, one line, one bar.
// Nothing here records, saves or sends a picture.
import { createCheck } from './camera-check.js'
import { createAdvice } from './hand-help.js'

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

/** A hand made of soft light only: the shape is drawn far off the picture and just its blurred shadow lands. */
function softHand(pen, x, y, size, thumb, sharp, blur, colour) {
  const away = 4000
  pen.save()
  pen.globalCompositeOperation = 'screen' // it lights what is behind it and never hides the real hand
  pen.shadowColor = colour
  pen.shadowBlur = blur * sharp // shadows are measured in the canvas's own pixels
  pen.shadowOffsetX = away * sharp
  handShape(pen, x - away, y, size, thumb)
  pen.fillStyle = '#000'
  pen.fill()
  pen.restore()
}

function glow(pen, x, y, radius, colour, alpha, mode = 'lighter', mid = .45) {
  if (alpha <= .003 || radius <= 0) return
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
  const x = h.at.x * W, y = h.at.y * H, s = Math.max(h.at.size, .05) * H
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

/** The video, mirrored, filling the canvas (which has the camera's own shape). */
function mirrored(pen, video, W, H, tone) {
  pen.save()
  pen.filter = tone // where unsupported the picture is simply drawn as it is
  pen.translate(W, 0)
  pen.scale(-1, 1)
  pen.drawImage(video, 0, 0, W, H)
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

/** No frame round the picture: its edges go out into the night. */
function feather(pen, W, H, depth = .11) {
  const d = Math.min(W, H) * depth
  pen.globalCompositeOperation = 'destination-out'
  for (const [x0, y0, x1, y1, x, y, w, h] of [[0, 0, d, 0, 0, 0, d, H], [W, 0, W - d, 0, W - d, 0, d, H], [0, 0, 0, d, 0, 0, W, d], [0, H, 0, H - d, 0, H - d, W, d]]) {
    const g = pen.createLinearGradient(x0, y0, x1, y1)
    for (let k = 0; k <= 1; k += .125) g.addColorStop(k, `rgba(0,0,0,${1 - k * k * (3 - 2 * k)})`)
    pen.fillStyle = g
    pen.fillRect(x, y, w, h)
  }
  pen.globalCompositeOperation = 'source-over'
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
#calibrate.cam .words{position:relative;display:grid;line-height:1.2;justify-items:center;gap:clamp(6px,1.1vh,12px);min-height:clamp(96px,14vh,128px);align-content:start}
#calibrate.cam h2{margin:0 0 8px;font:500 clamp(28px,3.3vw,48px)/1.08 Space,system-ui,sans-serif;letter-spacing:-.015em;text-wrap:balance;text-shadow:0 2px 24px #000}
#calibrate.cam p{margin:0;color:#c3c9d1;font-size:clamp(16px,1.35vw,20px);line-height:1.4;max-width:36em;text-wrap:balance}
#calibrate.cam .bar{width:min(300px,60vw);height:3px;margin-top:4px;background:#f4efe31c;border-radius:2px;overflow:hidden;transition:opacity .3s}
#calibrate.cam .bar b{display:block;height:100%;width:100%;transform-origin:0 50%;transform:scaleX(0);background:rgb(${AMBER});box-shadow:0 0 10px rgb(${AMBER})}
#calibrate.cam .foot{position:relative;width:100%;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:14px;min-height:42px}
#calibrate.cam .private{justify-self:start;text-align:left;color:#8b93a0;font-size:13px}
#calibrate.cam .ways{display:flex;gap:12px;justify-content:center}
#calibrate.cam button{font:500 15px/1 Space,system-ui,sans-serif;color:#f4efe3;background:#f4efe30f;border:0;border-radius:3px;padding:13px 22px;cursor:pointer}
#calibrate.cam button:hover{background:#f4efe326}
#calibrate.cam button:focus-visible{outline:2px solid rgb(${AMBER});outline-offset:2px}
#calibrate.cam .mouse{grid-column:3;justify-self:end;background:none;color:#a9b0bc;text-decoration:underline;text-underline-offset:5px;text-decoration-color:#a9b0bc55;padding:13px 6px}
#calibrate.cam .mouse:hover{color:#f4efe3;background:none}
#calibrate .sr,#cam-mirror .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media (max-width:760px){#calibrate.cam .foot{grid-template-columns:1fr;justify-items:center;gap:6px}#calibrate.cam .mouse,#calibrate.cam .private{grid-column:1;justify-self:center;text-align:center}#calibrate.cam .private{order:3}}
@media (prefers-reduced-motion:reduce){#calibrate.cam,#calibrate.cam .bar,#cam-mirror,#cam-mirror *{transition:none}}
#cam-mirror{position:fixed;left:clamp(14px,2vw,40px);bottom:clamp(16px,3vh,40px);z-index:55;display:grid;justify-items:start;gap:8px;pointer-events:none;font-family:Space,system-ui,sans-serif;color:#f4efe3}
#cam-mirror canvas{display:block;opacity:.86;transition:opacity .3s}
#cam-mirror.off canvas{display:none}
#cam-mirror.lost canvas{opacity:1}
#cam-mirror .why{display:grid;gap:7px;max-width:270px;padding:9px 13px 10px;border-radius:3px;background:rgba(${NIGHT},.86);font-size:14px;line-height:1.35;opacity:0;transition:opacity .3s}
#cam-mirror .why.on{opacity:1}
#cam-mirror .why i{height:3px;background:#f4efe322;border-radius:2px;overflow:hidden}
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

const ACTIONS = { retry: 'Try again', defaults: 'Carry on anyway', skip: 'Skip' }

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
    <div class="view"><canvas class="picture" role="img" aria-label="Your camera picture, mirrored"></canvas></div>
    <div class="words"><div aria-live="polite" aria-atomic="true"><h2 id="cam-title"></h2><p id="cam-line"></p></div>
      <div class="bar" role="progressbar" aria-labelledby="cam-title" aria-valuemin="0" aria-valuemax="100"><b></b></div></div>
    <span class="sr" role="status"></span>
    <div class="foot"><span class="private">The picture stays on this device.</span><div class="ways"></div><button type="button" class="mouse">Use the mouse instead</button></div>`
  const q = selector => /** @type {HTMLElement} */ (box.querySelector(selector))
  const own = q('.private'), title = q('h2'), line = q('p'), bar = q('.bar'), fill = q('.bar b'), seenText = q('.sr'), ways = q('.ways')
  const view = q('.view'), canvas = /** @type {HTMLCanvasElement} */ (q('.picture')), pen = canvas.getContext('2d')
  const weather = rain(/** @type {HTMLCanvasElement} */ (q('.rain')))

  const before = /** @type {HTMLElement | null} */ (document.activeElement)
  const hushed = [...root.children].filter(el => el instanceof HTMLElement && !el.inert)
  for (const el of hushed) /** @type {HTMLElement} */ (el).inert = true
  root.append(box)
  box.focus()

  const check = createCheck({ profile })
  const detector = source.detector
  const video = source.video
  detector.profile = profile // a newcomer's hands are learned afresh
  const meter = lightMeter(video, 300)
  let burst = false, turnedUntil = 0, defaults = false
  const flashes = []
  const last = { left: { x: .28, y: .55 }, right: { x: .72, y: .55 } }
  const stop = source.listen(events => {
    for (const e of events) {
      if (e.type === 'fizzle') turnedUntil = performance.now() + 2500
      if (e.type !== 'burst') continue
      burst = true
      for (const side of e.hand === 'both' ? ['left', 'right'] : [e.hand]) flashes.push({ side, t: performance.now(), ...last[side] })
    }
  })

  return new Promise(resolve => {
    let timer = 0, shown = '', actions = '', readyAt = 0, moved = 0, movedAt = performance.now(), then = performance.now()
    const zone = { left: { warm: 0, on: 0 }, right: { warm: 0, on: 0 } }
    const gathered = { left: 0, right: 0 }

    function finish(choice, learned) {
      if (box.classList.contains('gone')) return
      cancelAnimationFrame(timer)
      stop()
      removeEventListener('keydown', key, true)
      // skipping leaves a saved player their own hands
      detector.profile = choice === 'hands' ? learned : profile
      source.reset?.()
      box.classList.add('gone')
      setTimeout(() => {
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

    function input(now) {
      if (video.currentTime !== moved || document.hidden) { moved = video.currentTime; movedAt = now }
      let stream = source.status?.stream ?? (video.videoWidth ? 'on' : 'asking')
      if (stream === 'on' && video.videoWidth && now - movedAt > 2500) stream = 'frozen'
      const light = detector.state(now)
      const seen = side => {
        const s = light[side].present ? detector.seen(side) : null
        return s ? { o: s.o, size: s.S } : null
      }
      const out = { stream, model: source.status?.model ?? 'ready', luma: meter(now), fps: source.stats?.fps || 30,
        light, seen: { left: seen('left'), right: seen('right') }, burst, turned: now < turnedUntil }
      burst = false
      return out
    }

    function words(v) {
      const next = v.title + '\n' + v.line
      if (next !== shown) {
        shown = next
        title.textContent = v.title
        line.textContent = v.line
        // said once: not in the corner while the line itself says it
        own.style.visibility = v.line.includes('stays on this device') ? 'hidden' : ''
      }
      const asked = v.actions.filter(a => a in ACTIONS).join()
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
        // a way out of trouble is offered to the keyboard; Skip never is, so no stray Enter skips the learning
        if (asked.includes('retry') && (lost || document.activeElement === box)) /** @type {HTMLElement} */ (ways.firstElementChild).focus()
        else if (lost) box.focus()
      }
      const progress = v.stage === 'ready' ? 1 : clamp(v.progress)
      fill.style.transform = `scaleX(${progress})`
      bar.style.opacity = ['asking', 'waking', 'trouble'].includes(v.stage) ? '0' : '1'
      bar.setAttribute('aria-valuenow', String(Math.round(progress * 100)))
      const found = ['left', 'right'].filter(side => v.good[side])
      const text = found.length === 2 ? 'Both hands found.' : found.length ? `Your ${found[0]} hand is found.` : ''
      if (seenText.textContent !== text) seenText.textContent = text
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
        mirrored(pen, video, w, h, 'saturate(.85) contrast(1.04) brightness(.94)')
        // night air over the room
        pen.fillStyle = 'rgba(46,72,128,.2)'
        pen.fillRect(0, 0, w, h)
        dusk(pen, w, h) // before any light, so no hand's light is greyed by it
      }
      const dim = Math.max(gathered.left, gathered.right)
      if (live && dim > .05) { pen.fillStyle = `rgba(${NIGHT},${dim * .28})`; pen.fillRect(0, 0, w, h) }

      // two places for two hands, at chest height
      const finding = ['asking', 'waking', 'find', 'trouble'].includes(v.stage)
      for (const side of ['left', 'right']) {
        const z = zone[side], ease = still() ? 1 : clamp(dt / 260)
        z.on += ((finding ? 1 : 0) - z.on) * ease
        z.warm += ((v.good[side] ? 1 : 0) - z.warm) * ease
        if (z.on < .02) continue
        const x = w * (side === 'left' ? .24 : .76), y = h * .6, size = Math.min(h * .4, w * .44), found = z.warm
        // once a real hand is in the picture its place steps back
        const strength = z.on * (v.fault !== 'dark' && light[side].present && found < .5 ? .45 : 1)
        glow(pen, x, y, size * .85, GOLD, found * z.on * .14, 'screen', .55)
        const colour = found > .5 ? AMBER : '176,200,238'
        softHand(pen, x, y, size, side === 'left' ? 1 : -1, sharp, size * .09, `rgba(${colour},${(found > .5 ? .34 : .42) * strength})`)
        pen.save()
        handShape(pen, x, y, size, side === 'left' ? 1 : -1)
        pen.lineJoin = 'round'
        pen.strokeStyle = `rgba(${found > .5 ? PALE : '222,233,250'},${(.3 - found * .2) * strength})`
        pen.lineWidth = 1.2
        pen.stroke()
        pen.restore()
      }

      // light where the game sees the real hands
      for (const [i, side] of ['left', 'right'].entries()) {
        const hand = light[side], here = live && hand.present && hand.at
        const want = here ? held(hand) : 0
        gathered[side] += (want - gathered[side]) * (still() ? 1 : clamp(dt / 120))
        if (!here) continue
        last[side] = { x: hand.at.x, y: hand.at.y }
        handLight(pen, w, h, hand, gathered[side], now, i * .37)
      }
      while (flashes.length && now - flashes[0].t > 700) flashes.shift()
      for (const f of flashes) flash(pen, w, h, f.x * w, f.y * h, now - f.t)
      if (live) feather(pen, w, h)
    }

    function frame() {
      const now = performance.now(), dt = now - then
      then = now
      const seen = input(now)
      const v = check.push(seen, now)
      if (v.profile && !defaults) detector.profile = v.profile // the throw is judged by the player's own hands
      weather(now)
      words(v)
      picture(v, seen.light, now, dt)
      if (v.stage === 'ready') {
        readyAt ||= now
        // long enough to read it and to see the last throw out
        if (now - readyAt > 800) return finish(defaults || !v.profile ? 'defaults' : 'hands', v.profile)
      } else readyAt = 0
      timer = requestAnimationFrame(frame)
    }
    timer = requestAnimationFrame(frame)
  })
}

/** The advice rules of hand-help.js, said in a few words. */
/** @type {[RegExp, string][]} */
const SHORT = [[/dark/, 'Put a lamp in front of you.'], [/slow/, 'Close other apps, or use the mouse.'], [/cannot see/, 'Lift your hands to your chest.'],
  [/palm/, 'Turn your palm to the camera.'], [/inside/, 'Bring your hand back into the picture.'], [/closer/, 'Come a little closer.'], [/back/, 'Move your hand back a little.']]

/** A small mark for one hand: hollow when unseen, pale when ready, a warm fist when closed, rays when thrown. */
function mark(pen, x, y, size, thumb, state) {
  if (state === 'closed') {
    glow(pen, x, y, size * .62, AMBER, .75)
    pen.fillStyle = `rgb(${PALE})`
    pen.beginPath()
    pen.roundRect(x - size * .28, y - size * .22, size * .56, size * .5, size * .16)
    for (let i = 0; i < 4; i++) pen.roundRect(x - size * .28 + i * size * .142, y - size * .33, size * .13, size * .22, size * .065)
    pen.fill()
    return
  }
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
  if (state === 'ready') {
    pen.shadowColor = `rgb(${AMBER})`
    pen.shadowBlur = 8
    pen.fillStyle = `rgb(${PALE})`
    pen.fill()
  } else {
    pen.fillStyle = `rgba(${NIGHT},.75)`
    pen.fill()
    pen.lineJoin = 'round'
    pen.strokeStyle = 'rgba(190,204,228,.6)'
    pen.lineWidth = 1.2
    pen.stroke()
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
  box.innerHTML = `<div class="why"><span></span><i><b></b></i></div><canvas role="img" aria-label="Your camera, mirrored"></canvas><span class="sr" role="status"></span>`
  const why = /** @type {HTMLElement} */ (box.querySelector('.why')), text = why.querySelector('span')
  const fill = /** @type {HTMLElement} */ (why.querySelector('b')), said = box.querySelector('.sr')
  const canvas = box.querySelector('canvas'), pen = canvas.getContext('2d')
  root.append(box)
  const video = source.video
  const advise = createAdvice()
  const meter = lightMeter(video, 900)
  let drawn = -Infinity, turnedUntil = 0, lost = false, back = 0, reason = ''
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
    if (e.code === 'KeyV' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target?.closest?.('input, textarea, select')) toggle()
  }
  addEventListener('keydown', key)

  return {
    tick(light, fps, t) {
      if (t - drawn < 80) return // a dozen pictures a second is plenty for a glance
      const dt = Math.min(200, t - drawn)
      drawn = t
      const present = light.left.present || light.right.present
      let line = advise({ luma: meter(t), fps: fps || 30, light, turned: t < turnedUntil }, t)
      line = line && (SHORT.find(([match]) => match.test(line))?.[1] ?? line)
      // gone for a moment, not a blink between two frames
      if (!present && light.lostMs > 900) { lost = true; back = 0 } else if (lost && present) {
        back += dt
        if (back >= 700) { lost = false; back = 0; reason = '' }
      }
      if (line) reason = line
      const words = lost ? reason || 'Show me your hands.' : line
      if (words) {
        if (text.textContent !== words) text.textContent = said.textContent = words
      } else if (said.textContent) said.textContent = ''
      why.classList.toggle('on', !!words)
      fill.parentElement.style.display = lost ? '' : 'none'
      fill.style.transform = `scaleX(${clamp(back / 700)})`
      box.classList.toggle('lost', lost)
      if (box.classList.contains('off') || !video.videoWidth) return

      const shape = video.videoWidth / video.videoHeight
      let w = Math.round(clamp(innerWidth * .165, 176, 264)), h = Math.round(w / shape)
      const tall = Math.round(innerHeight * .27)
      if (h > tall) { h = tall; w = Math.round(h * shape) }
      const sharp = Math.min(devicePixelRatio || 1, 1.5)
      const size = clamp(w * .15, 26, 38), strip = Math.round(size * 1.25)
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
      mirrored(pen, video, w, h, lost ? 'saturate(.8) brightness(.85)' : 'saturate(.55) brightness(.55)')
      pen.fillStyle = 'rgba(46,72,128,.18)'
      pen.fillRect(0, 0, w, h)
      const states = {}
      for (const [i, side] of ['left', 'right'].entries()) {
        const hand = light[side], flung = thrown[side] && t - thrown[side].t < 500
        const warm = hand.present ? held(hand) : 0
        states[side] = flung ? 'thrown' : !hand.present ? 'unseen' : warm > .5 ? 'closed' : 'ready'
        if (hand.present && hand.at) {
          thrown[side] && Object.assign(thrown[side], { x: hand.at.x, y: hand.at.y })
          handLight(pen, w, h, hand, warm, t, i * .37)
        }
        if (flung && thrown[side].x !== undefined) flash(pen, w, h, thrown[side].x * w, thrown[side].y * h, t - thrown[side].t)
      }
      pen.restore()
      feather(pen, w, h)
      // one mark per hand under its side of the picture, readable at a glance
      mark(pen, w / 2 - size * .8, h + strip / 2, size, 1, states.left)
      mark(pen, w / 2 + size * .8, h + strip / 2, size, -1, states.right)
      canvas.setAttribute('aria-label', `Your camera. Left hand ${states.left}, right hand ${states.right}.`)
    },
    toggle,
    dispose() {
      stop?.()
      removeEventListener('keydown', key)
      box.remove()
    }
  }
}
