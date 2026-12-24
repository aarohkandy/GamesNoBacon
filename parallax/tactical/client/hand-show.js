// The lesson's picture: a plain person seen from the front (you, as your mirrored camera shows you) doing the one
// thing asked, and what it does to the world. A throw and a block are told in two frames, before above and after
// below, both always on show, so that one still picture explains them; the one being told moves.
// The same card for the practice page, the camera check and the first lesson. It never decides that a step is
// done: the caller does, and calls yes().
import { OPEN, missing, picture, words } from './hand-help.js'

const HELP_AFTER = 5000, YES_FOR = 1400
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const ease = k => k * k * (3 - 2 * k)
/** 0 before a, 1 after b */
const span = (t, a, b) => ease(clamp((t - a) / (b - a)))
/** Which drawing an act (hand-help.js ACTS) gets. */
const SCENE = { raise: 'show', onLamp: 'hold', rest: 'hold', atIt: 'lamp', atThem: 'man', shield: 'block' }
// where a drawing jumps to when the player has done it: its pay-off
const PAYOFF = { man: 2300, lamp: 2300, block: 2300, show: 900, hold: 2300 }

function glow(pen, x, y, r, alpha, colour = '255,190,110') {
  if (alpha <= .005 || r <= 0) return
  const g = pen.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, `rgba(255,244,220,${alpha})`)
  g.addColorStop(.3, `rgba(${colour},${alpha * .7})`)
  g.addColorStop(1, `rgba(${colour},0)`)
  pen.globalCompositeOperation = 'lighter'
  pen.fillStyle = g
  pen.fillRect(x - r, y - r, r * 2, r * 2)
  pen.globalCompositeOperation = 'source-over'
}

let openPath = null
/** An open hand, fingers spread, its palm at (x, y), h tall. mirror: the thumb on the other side. */
function hand(pen, x, y, h, mirror = false, alpha = 1) {
  openPath ??= new Path2D(OPEN)
  pen.save()
  pen.translate(x, y)
  pen.scale((mirror ? -1 : 1) * h / 58, h / 58)
  pen.translate(-25, -35)
  pen.lineJoin = 'round'
  pen.lineWidth = 2.4
  pen.strokeStyle = '#4a2c1c'
  pen.fillStyle = `rgba(248,206,168,${alpha})`
  pen.stroke(openPath)
  pen.fill(openPath)
  pen.restore()
}

/** You, from the front: head, body to `foot`, two arms. Each arm is [elbow x, y, hand x, y] from the shoulder on,
 *  and its hand is open unless it hangs. */
function person(pen, cx, left, right, foot = 204) {
  pen.save()
  pen.fillStyle = pen.strokeStyle = '#8796ba'
  pen.lineCap = pen.lineJoin = 'round'
  pen.beginPath()
  pen.arc(cx, 58, 27, 0, 7)
  pen.fill()
  pen.beginPath()
  pen.moveTo(cx - 40, 116)
  pen.quadraticCurveTo(cx - 40, 90, cx - 12, 89)
  pen.lineTo(cx + 12, 89)
  pen.quadraticCurveTo(cx + 40, 90, cx + 40, 116)
  pen.lineTo(cx + 30, foot)
  pen.lineTo(cx - 30, foot)
  pen.fill()
  // a dark edge, so an arm in front of the body is still an arm
  for (const [side, [ex, ey, hx, hy]] of /** @type {const} */ ([[-1, left], [1, right]])) {
    for (const [colour, width] of /** @type {const} */ ([['#1a2236', 23], ['#8796ba', 17]])) {
      pen.strokeStyle = colour
      pen.lineWidth = width
      pen.beginPath()
      pen.moveTo(cx + side * 33, 104)
      pen.lineTo(ex, ey)
      pen.lineTo(hx, hy)
      pen.stroke()
    }
  }
  pen.restore()
}
/** Arm hanging at the side, or between it (up 0) and somewhere else (up 1). */
const arm = (cx, side, up = 0, to = [0, 0, 0, 0]) => [cx + side * 50, 148, cx + side * 56, 190].map((v, i) => v + (to[i] - v) * up)

/** A man coming at you, a crowbar raised over his head, his eyes on you. lit 0..1: struck by light, he reels back and
 *  covers them. Red, so he is nobody's neighbour. */
function man(pen, x, y, s, lit) {
  pen.save()
  pen.translate(x, y + s)
  pen.rotate(.45 * lit)
  pen.translate(0, -s)
  pen.fillStyle = pen.strokeStyle = `rgb(${168 + 80 * lit},${78 + 52 * lit},${70 + 20 * lit})`
  pen.lineCap = pen.lineJoin = 'round'
  pen.beginPath()
  pen.arc(0, -s * .72, s * .2, 0, 7)
  pen.fill()
  // broad shoulders, narrow hips
  pen.beginPath()
  pen.moveTo(-s * .4, -s * .47)
  pen.lineTo(s * .4, -s * .47)
  pen.lineTo(s * .22, s * .28)
  pen.lineTo(-s * .22, s * .28)
  pen.fill()
  pen.lineWidth = s * .17
  pen.beginPath()
  for (const side of [-1, 1]) {
    pen.moveTo(side * s * .13, s * .28)
    pen.lineTo(side * s * .34, s * .98)
  }
  // one arm swung up with the bar; the other out at you, or thrown across the eyes
  const fist = [s * (.66 - .16 * lit), -s * (.86 - .8 * lit)]
  pen.moveTo(s * .34, -s * .42)
  pen.lineTo(s * .62, -s * .42 + s * .2 * lit)
  pen.lineTo(fist[0], fist[1])
  pen.moveTo(-s * .34, -s * .42)
  pen.lineTo(-s * .62, -s * .12 - s * .34 * lit)
  pen.lineTo(-s * (.66 - .6 * lit), s * .08 - s * .8 * lit)
  pen.stroke()
  // the crowbar
  pen.strokeStyle = '#dfe6f4'
  pen.lineWidth = s * .09
  pen.beginPath()
  pen.moveTo(fist[0] + s * .1, fist[1] + s * .22)
  pen.lineTo(fist[0] - s * .22, fist[1] - s * .44)
  pen.lineTo(fist[0] - s * .4, fist[1] - s * .42)
  pen.stroke()
  if (lit < .5) {
    pen.fillStyle = '#fff1d8'
    for (const side of [-1, 1]) pen.fillRect(side * s * .08 - s * .025, -s * .75, s * .05, s * .035)
  }
  pen.restore()
}

function lantern(pen, x, y, s, lit) {
  glow(pen, x, y, s * (1.6 + lit * 2.4), .25 + lit * .7)
  pen.fillStyle = `rgb(${70 + 185 * lit},${58 + 150 * lit},${48 + 60 * lit})`
  pen.beginPath()
  pen.roundRect(x - s * .42, y - s * .55, s * .84, s * 1.1, s * .25)
  pen.fill()
  pen.fillStyle = pen.strokeStyle = '#8a6b48'
  pen.fillRect(x - s * .55, y - s * .76, s * 1.1, s * .22)
  pen.fillRect(x - s * .55, y + s * .52, s * 1.1, s * .26)
  pen.lineWidth = s * .1
  pen.beginPath()
  pen.arc(x, y - s * .76, s * .4, Math.PI, 0)
  pen.stroke()
}

/** A streak of light from (x0, y0) to its bright head at (x1, y1). */
function streak(pen, x0, y0, x1, y1, width, colour) {
  const g = pen.createLinearGradient(x0, y0, x1, y1)
  g.addColorStop(0, `rgba(${colour},0)`)
  g.addColorStop(1, `rgba(${colour},.95)`)
  pen.strokeStyle = g
  pen.lineCap = 'round'
  pen.lineWidth = width
  pen.beginPath()
  pen.moveTo(x0, y0)
  pen.lineTo(x1, y1)
  pen.stroke()
}

/** Something breaking into light: rays and sparks round (x, y). */
function burst(pen, x, y, r, alpha) {
  if (alpha <= 0) return
  glow(pen, x, y, r * 1.5, alpha * .7)
  pen.strokeStyle = `rgba(255,232,180,${alpha})`
  pen.lineCap = 'round'
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6 + .2, far = r * (i % 2 ? 1.25 : 1.65)
    pen.lineWidth = i % 2 ? 3 : 5
    pen.beginPath()
    pen.moveTo(x + Math.cos(a) * r * .75, y + Math.sin(a) * r * .75)
    pen.lineTo(x + Math.cos(a) * far, y + Math.sin(a) * far)
    pen.stroke()
  }
}

/** The two frames: draw(0) is before, draw(1) after. The one not being told is quieter. */
function frames(pen, told, draw) {
  for (const i of [0, 1]) {
    pen.save()
    pen.translate(0, i * 216)
    pen.beginPath()
    pen.rect(0, 0, 400, 204)
    pen.clip()
    pen.globalAlpha = told === i ? 1 : .62
    draw(i)
    pen.restore()
  }
  // and then
  pen.fillStyle = '#ffb765'
  pen.fillRect(16, 209, 368, 2)
  pen.beginPath()
  pen.moveTo(182, 199)
  pen.lineTo(218, 199)
  pen.lineTo(200, 222)
  pen.fill()
}

const CX = 86, PALM_UP = [CX + 62, 150, CX + 84, 106], AT_FACE = side => [CX + side * 62, 122, CX + side * 25, 62]

/** Each scene, 400 x 420, t in seconds; loops. */
const SCENES = {
  // before: your open palm goes out at somebody and light gathers in it. after: it flies, and they reel
  palm(pen, t, target) {
    const k = t % 4, told = k < 1.6 ? 0 : 1
    frames(pen, told, i => {
      const up = i || !told ? span(k, 0, .45) : 1
      const [ex, ey, hx, hy] = arm(CX, 1, i ? 1 : up, PALM_UP)
      const charge = i || told ? 1 : .35 + .65 * span(k, .35, 1.4)
      // after: on its way, then there
      const fly = i && told ? span(k, 1.7, 2.25) : 1, struck = i ? (told ? span(k, 2.2, 2.4) : 1) : 0
      const tx = 302, ty = 100
      person(pen, CX, arm(CX, -1), [ex, ey, hx, hy])
      if (target === 'lamp') lantern(pen, tx, ty, 42, struck)
      else man(pen, tx + 12 * struck, ty, 58, struck)
      if (!i) glow(pen, hx, hy, 46 + 34 * charge, charge)
      hand(pen, hx, hy, 66)
      if (!i) {
        glow(pen, hx, hy - 2, 30 * charge, charge * .95)
        // specks drawn into the palm
        for (let n = 0; n < 9; n++) {
          const a = n * 2.4, q = 1 - (t * 1.4 + n * .137) % 1
          glow(pen, hx + Math.cos(a) * (24 + 46 * q), hy + Math.sin(a) * (24 + 46 * q), 8, (1 - q) * charge)
        }
        return
      }
      const x = hx + 20 + (tx - hx - 24) * fly, y = hy + (ty - 14 - hy) * fly
      glow(pen, hx, hy, 34, .55)
      if (fly > 0) streak(pen, hx + 14, hy, x, y, 18, '255,200,120')
      if (fly < 1) glow(pen, x, y, 34, 1)
      burst(pen, tx - 4, ty - 14, 30, struck * (told ? 1 - .45 * span(k, 3, 3.9) : 1))
    })
  },
  // before: they throw a lamp at you. after: both your hands are up in front of your face and it breaks on them
  block(pen, t) {
    const k = t % 4, told = k < 1.6 ? 0 : 1
    frames(pen, told, i => {
      const up = i ? (told ? span(k, 1.65, 2) : 1) : 0
      man(pen, 326, 100, 56, 0)
      person(pen, CX, arm(CX, -1, up, AT_FACE(-1)), arm(CX, 1, up, AT_FACE(1)))
      for (const side of [-1, 1]) if (up > .5) {
        const [, , hx, hy] = arm(CX, side, up, AT_FACE(side))
        hand(pen, hx, hy, 74, side < 0)
      }
      // the lamp: coming from them, nearer and bigger all the time
      const x = i ? 228 - 72 * (told ? span(k, 1.6, 2.15) : 1) : 232 - 70 * (told ? 1 : span(k, 0, 1.4))
      const hit = i && (!told || k >= 2.15)
      if (!hit) {
        streak(pen, x + 84, 46, x + 8, 62, 16, '255,120,60')
        glow(pen, x, 62, 44, .95, '255,120,60')
        lantern(pen, x, 62, i ? 24 : 20, 1)
      } else {
        burst(pen, 156, 58, 34, told ? 1 - .35 * span(k, 3, 3.9) : 1)
        for (let n = 0; n < 7; n++) {
          const a = -1.2 + n * .4, far = 46 + 70 * (told ? span(k, 2.15, 2.9) : .7)
          glow(pen, 156 + Math.cos(a) * far, 58 + Math.sin(a) * far, 10, .95, '255,140,70')
        }
      }
    })
  },
  // you, in the camera's picture, lifting an open hand: it is seen, and lights
  show(pen, t) {
    const k = t % 3.2
    const up = span(k, 0, .6) - span(k, 2.85, 3.2), seen = span(k, .65, .9) - span(k, 2.8, 3.05)
    const colour = `rgb(${150 + 105 * seen},${166 + 36 * seen},${200 - 80 * seen})`
    pen.strokeStyle = colour
    pen.lineWidth = 6
    pen.beginPath()
    pen.roundRect(24, 44, 352, 330, 16)
    pen.stroke()
    pen.fillStyle = colour
    pen.beginPath()
    pen.arc(200, 24, 9, 0, 7)
    pen.fill()
    pen.save()
    pen.beginPath()
    pen.rect(27, 47, 346, 324)
    pen.clip()
    pen.translate(40, 50)
    pen.scale(1.6, 1.6)
    const [ex, ey, hx, hy] = arm(CX, 1, up, PALM_UP)
    person(pen, CX, arm(CX, -1), [ex, ey, hx, hy])
    glow(pen, hx, hy, 80, seen * .85)
    hand(pen, hx, hy, 66)
    pen.restore()
  },
  // your open palm ON the lamp in your own picture, at your chest: a ring fills round it and the lamp lights
  hold(pen, t) {
    const k = t % 4
    const up = span(k, 0, .5), fill = span(k, .5, 2.2), lit = span(k, 2.15, 2.4)
    pen.save()
    pen.translate(-38, 34)
    pen.scale(1.78, 1.78)
    const [ex, ey, hx, hy] = arm(CX, 1, up, PALM_UP), [, , lx, ly] = PALM_UP
    person(pen, CX, arm(CX, -1), [ex, ey, hx, hy], 230)
    lantern(pen, lx, ly, 30, .4 + .6 * lit)
    hand(pen, hx, hy, 70, false, .5)
    glow(pen, lx, ly, 74, Math.max(fill * .45, lit))
    for (const [colour, width, part] of /** @type {const} */ ([['rgba(10,8,6,.55)', 9, 1], ['#ffe6c4', 5.5, Math.max(.06, fill)]])) {
      pen.strokeStyle = colour
      pen.lineWidth = width
      pen.lineCap = 'round'
      pen.beginPath()
      pen.arc(lx, ly, 47, -Math.PI / 2, -Math.PI / 2 + part * Math.PI * 2)
      pen.stroke()
    }
    pen.restore()
  }
}

const STYLE = `
body:has(#story-pause:not([hidden])) .coach{display:none}
.coach{position:fixed;z-index:97;bottom:clamp(14px,3vh,34px);width:clamp(260px,min(31vw,52vh),460px);display:grid;justify-items:center;gap:8px;text-align:center;font-family:Space,system-ui,sans-serif;color:#f4efe3;pointer-events:none}
.coach[hidden],.coach [hidden]{display:none!important}
.coach.right{right:clamp(12px,2vw,36px)}
.coach.left{left:clamp(12px,2vw,36px)}
body.learning #cam-mirror .why{display:none}
body.cam-lit .coach.right{right:calc(var(--lit) + 8px)}
body.cam-lit .coach.left{left:calc(var(--lit) + 8px)}
.coach .stage{width:100%;aspect-ratio:400/420;border-radius:16px;background:radial-gradient(90% 90% at 50% 40%,#1a2740e8,#070a12ee);border:2px solid #ffb76555;box-shadow:0 8px 40px #000a}
.coach canvas{display:block;width:100%;height:100%;border-radius:14px}
.coach .drawn{display:grid;place-items:center;height:100%}
.coach .drawn svg{height:52%}
.coach h2{margin:0;font:600 clamp(24px,2.3vw,36px)/1.15 Space,system-ui,sans-serif;text-shadow:0 2px 6px #000,0 0 22px #000;text-wrap:balance}
.coach p{margin:0;font:500 clamp(17px,1.35vw,21px)/1.35 Space,system-ui,sans-serif;color:#ffd9a6;background:#05070be0;padding:7px 14px;border-radius:4px;text-wrap:balance}
.coach .ways{display:flex;gap:14px;pointer-events:auto}
.coach button{font:500 15px/1 Space,system-ui,sans-serif;color:#f4efe3;background:#05070bd8;border:1px solid #f4efe34a;border-radius:3px;padding:11px 16px;margin:0;cursor:pointer}
.coach.yes .stage{border-color:#9fe0a0;box-shadow:0 0 40px #9fe0a088}
.coach.yes h2{color:#b6f0b0}
`

let audio = null
/** A small soft note or two, so that something answers at once even where the game is not yet playing. */
function note(pitches, level = .07) {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
    pitches.forEach((pitch, i) => {
      const at = audio.currentTime + i * .13, tone = audio.createOscillator(), loud = audio.createGain()
      tone.frequency.value = pitch
      loud.gain.setValueAtTime(0, at)
      loud.gain.linearRampToValueAtTime(level, at + .02)
      loud.gain.exponentialRampToValueAtTime(.0005, at + .6)
      tone.connect(loud).connect(audio.destination)
      tone.start(at)
      tone.stop(at + .65)
    })
  } catch {
    // no sound on this machine: the picture and the words still answer
  }
}

/** show() once a drawn frame with what is being asked; yes() when the player has done it. */
export function createCoach(root = document.body, { onSkip = null, onMouse = null } = {}) {
  if (!document.getElementById('coach-style')) {
    const sheet = document.createElement('style')
    sheet.id = 'coach-style'
    sheet.textContent = STYLE
    document.head.append(sheet)
  }
  const box = document.createElement('div')
  box.className = 'coach right'
  box.hidden = true
  box.innerHTML = `<div class="stage" aria-hidden="true"><canvas width="800" height="840"></canvas><div class="drawn" hidden></div></div><h2 role="status"></h2><p hidden></p><div class="ways"><button type="button" class="skip" hidden>Skip this</button><button type="button" class="mouse" hidden>Use the mouse instead</button></div>`
  root.append(box)
  const q = s => /** @type {HTMLElement} */ (box.querySelector(s))
  const canvas = /** @type {HTMLCanvasElement} */ (q('canvas')), pen = canvas.getContext('2d')
  const title = q('h2'), help = q('p'), drawn = q('.drawn'), skip = q('.skip'), mouse = q('.mouse')
  if (onSkip) skip.addEventListener('click', () => { skip.blur(); onSkip() })
  if (onMouse) mouse.addEventListener('click', () => { mouse.blur(); onMouse() })
  let key = '', since = 0, yesUntil = 0, seen = false, drawing = ''
  const put = (el, text) => { if (el.textContent !== text) el.textContent = text }

  const coach = {
    box,
    /** True while "Yes, that." is up: the caller may wait before the next step. */
    get praising() { return performance.now() < yesUntil },
    /** act: of ACTS, or '' for nothing. state: what the camera has of the player, for the help sentence.
     *  side: the hand it has seen. camera: false shows the drawn mouse instead. */
    show(act, { camera = true, side = 'right', state = /** @type {{ seen?: boolean; both?: boolean; open?: boolean; dark?: boolean }} */ ({}), now = performance.now(), words: said = '', help: better = '', helpNow = '' } = {}) {
      if (now < yesUntil) return paint(now)
      box.classList.remove('yes')
      if (!act) return coach.hide()
      const next = act + camera
      if (next !== key) {
        key = next
        since = now
        seen = false
      }
      // hand seen: answered at once, once a step
      if (camera && state.seen && !seen) { seen = true; note([660]) }
      box.hidden = false
      document.body.classList.add('learning') // the small mirror grows while something is being learned
      box.classList.toggle('left', side === 'left')
      box.classList.toggle('right', side !== 'left')
      put(title, said || words(act, camera))
      const late = now - since >= HELP_AFTER
      const line = camera ? helpNow || (late ? better || missing(act, state) : '') : ''
      put(help, line)
      help.hidden = !line
      skip.hidden = !onSkip || !late
      mouse.hidden = !onMouse || !camera
      drawn.hidden = camera
      canvas.hidden = !camera
      if (!camera && drawn.dataset.act !== act) { drawn.dataset.act = act; drawn.innerHTML = picture(act, false) }
      drawing = camera ? SCENE[act] ?? 'man' : ''
      paint(now)
    },
    /** The player did it. */
    yes(now = performance.now()) {
      if (box.hidden || now < yesUntil) return
      yesUntil = now + YES_FOR
      // the drawing jumps to the pay-off: the hit, the block, the hand lighting
      since = now - (PAYOFF[drawing] ?? 0)
      key = ''
      box.classList.add('yes')
      put(title, 'Yes, that.')
      help.hidden = true
      skip.hidden = true
      note([660, 990], .09)
    },
    hide() {
      box.hidden = true
      key = ''
      yesUntil = 0
      document.body.classList.remove('learning')
    },
    dispose() {
      coach.hide()
      box.remove()
    }
  }

  function paint(now) {
    if (!drawing) return
    pen.setTransform(2, 0, 0, 2, 0, 0)
    pen.clearRect(0, 0, 400, 420)
    // the left hand: the same picture the other way round
    if (box.classList.contains('left')) pen.transform(-1, 0, 0, 1, 400, 0)
    const t = now / 1000 - since / 1000
    if (drawing === 'man' || drawing === 'lamp') SCENES.palm(pen, t, drawing)
    else SCENES[drawing](pen, t)
  }
  return coach
}
