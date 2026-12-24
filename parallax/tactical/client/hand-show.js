// The lesson's picture: our own first-person hand (public/hands/, rendered from the model in the game) doing
// the one thing asked, big and moving, on the side where the player's hand would be, with four words at most.
// The same card for the practice page, the camera check and the first lesson. It never decides that a step is
// done: the caller does, and calls yes().
import { missing, picture, words } from './hand-help.js'

const HELP_AFTER = 5000, YES_FOR = 1400
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const ease = k => k * k * (3 - 2 * k)
/** 0 before a, 1 after b */
const span = (t, a, b) => ease(clamp((t - a) / (b - a)))
const images = {}
const image = name => images[name] ??= Object.assign(new Image(), { src: `/hands/${name}.webp` })

/** Which drawing an act (hand-help.js ACTS) gets. */
const SCENE = { raise: 'show', rest: 'lamp', atIt: 'lamp', atThem: 'man', open: 'man', shield: 'block', give: 'reach' }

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

/** The hand with the middle of its palm at (x, y), h tall. mirror: the left one. */
function hand(pen, x, y, h, mirror = false) {
  const picture = image('palm')
  if (!picture.complete || !picture.naturalWidth) return
  const w = h * .8
  pen.save()
  pen.translate(x, y)
  if (mirror) pen.scale(-1, 1)
  pen.drawImage(picture, -.45 * w, -.42 * h, w, h)
  pen.restore()
}

/** A man in a coat with a crowbar. lit 0..1: struck by light, he leans back and covers his eyes. */
function man(pen, x, y, s, lit) {
  pen.save()
  pen.translate(x, y + s)
  pen.rotate(-.2 * lit)
  pen.translate(0, -s)
  pen.fillStyle = `rgb(${54 + 200 * lit},${68 + 140 * lit},${100 + 40 * lit})`
  pen.strokeStyle = pen.fillStyle
  pen.lineCap = 'round'
  pen.beginPath()
  pen.arc(0, -s * .72, s * .2, 0, 7)
  pen.fill()
  pen.beginPath()
  pen.moveTo(-s * .3, -s * .45)
  pen.lineTo(s * .3, -s * .45)
  pen.lineTo(s * .38, s * .35)
  pen.lineTo(-s * .38, s * .35)
  pen.fill()
  pen.lineWidth = s * .14
  pen.beginPath()
  for (const side of [-1, 1]) {
    pen.moveTo(side * s * .16, s * .3)
    pen.lineTo(side * s * .2, s * .95)
  }
  // arms: hanging, or thrown across the eyes
  pen.moveTo(-s * .28, -s * .4)
  pen.lineTo(-s * (.5 - .3 * lit), s * .1 - s * .85 * lit)
  pen.moveTo(s * .28, -s * .4)
  pen.lineTo(s * .5, s * .02)
  pen.stroke()
  // the crowbar
  pen.strokeStyle = '#aab4c8'
  pen.lineWidth = s * .06
  pen.beginPath()
  pen.moveTo(s * .46, -s * .2 + s * .3 * lit)
  pen.lineTo(s * .56, s * .6 + s * .2 * lit)
  pen.lineTo(s * .68, s * .62 + s * .2 * lit)
  pen.stroke()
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

/** Light leaving the palm for the target. k 0..1 along the way. */
function bolt(pen, x0, y0, x1, y1, k) {
  if (k <= 0 || k >= 1) return
  const at = q => [x0 + (x1 - x0) * q, y0 + (y1 - y0) * q]
  for (let i = 0; i < 7; i++) {
    const [x, y] = at(clamp(k - i * .07))
    glow(pen, x, y, 34 - i * 4, 1 - i * .13)
  }
}

/** Each scene, 400 x 420, t in seconds; loops. */
const SCENES = {
  // open palm on somebody: light gathers in it and leaves, again while it stays
  palm(pen, t, target) {
    const T = 3.2, k = t % T
    const up = span(k, 0, .7) - span(k, 2.75, 3.15)
    const x = 262, y = 560 - 275 * up
    const charge = span(k, .75, 1.25) * (1 - span(k, 1.25, 1.35)) + span(k, 1.65, 2.05) * (1 - span(k, 2.05, 2.15))
    const struck = Math.max(span(k, 1.4, 1.55) - span(k, 1.85, 2.1) * .5, span(k, 2.3, 2.45)) - span(k, 2.6, 3)
    const tx = 100, ty = 105
    if (target === 'lamp') lantern(pen, tx, ty, 52, clamp(struck))
    else man(pen, tx, ty + 10, 74, clamp(struck))
    // where the palm points
    if (up > .9) {
      pen.strokeStyle = `rgba(255,214,150,${.25 + .5 * charge})`
      pen.lineWidth = 3
      pen.setLineDash([2, 12])
      pen.lineCap = 'round'
      pen.beginPath()
      pen.moveTo(x - 38, y - 52)
      pen.lineTo(tx + 34, ty + 42)
      pen.stroke()
      pen.setLineDash([])
    }
    glow(pen, x - 8, y - 14, 80 + 90 * charge, charge)
    hand(pen, x, y, 390)
    glow(pen, x - 6, y - 20, 46 * charge, charge * .5)
    bolt(pen, x - 20, y - 40, tx, ty, span(k, 1.25, 1.45))
    bolt(pen, x - 20, y - 40, tx, ty, span(k, 2.1, 2.3))
    glow(pen, tx, ty, 110, clamp(struck) * .5)
  },
  // both hands up in front of your face: the lamp thrown at you breaks between them
  block(pen, t) {
    const T = 3, k = t % T
    const up = span(k, .15, .75) - span(k, 2.45, 2.95)
    const y = 540 - 275 * up
    const fly = span(k, .1, 1.45), hit = k > 1.45 ? 1 - span(k, 1.45, 2.3) : 0
    man(pen, 200, 62, 40, 0)
    // the wall of light between the hands
    if (up > .75) {
      glow(pen, 200, y - 36, 130, .28 + .55 * hit)
      pen.strokeStyle = `rgba(255,222,170,${.55 + .45 * hit})`
      pen.lineWidth = 5
      for (const r of [96, 96 + 70 * (1 - hit)]) {
        pen.beginPath()
        pen.ellipse(200, y - 30, r, r * .9, 0, 0, 7)
        pen.stroke()
        if (!hit) break
      }
    }
    if (k > .1 && k <= 1.45) {
      const x = 200 + Math.sin(fly * 3) * 16, fy = 62 + (y - 95) * fly
      glow(pen, x, fy, 28 + 44 * fly, .9, '255,120,60')
    }
    hand(pen, 92, y, 330, true)
    hand(pen, 308, y, 330)
    for (let i = 0; hit && i < 16; i++) {
      const a = i * 2.4, far = (1 - hit) * (90 + (i % 4) * 30)
      glow(pen, 200 + Math.cos(a) * far, y - 40 + Math.sin(a) * far, 12, hit, '255,140,70')
    }
  },
  // your open hand, into the camera's picture: it lights
  show(pen, t) {
    const T = 2.8, k = t % T
    const up = span(k, .2, 1.1) - span(k, 2.3, 2.75), seen = span(k, 1.15, 1.4) - span(k, 2.25, 2.5)
    pen.strokeStyle = `rgb(${150 + 105 * seen},${166 + 36 * seen},${200 - 80 * seen})`
    pen.lineWidth = 5
    pen.beginPath()
    pen.roundRect(40, 34, 320, 240, 16)
    pen.stroke()
    pen.beginPath()
    pen.moveTo(8, 300)
    pen.lineTo(392, 300)
    pen.stroke()
    pen.fillStyle = seen > .5 ? '#ffc074' : '#96a6c8'
    pen.beginPath()
    pen.arc(200, 20, 8, 0, 7)
    pen.fill()
    const y = 540 - 360 * up
    glow(pen, 190, y - 10, 160, seen * .8)
    hand(pen, 200, y, 380)
  },
  // hold the open hand out to them, and it answers
  reach(pen, t) {
    const T = 3.6, k = t % T
    const out = span(k, .2, 1.4) - span(k, 3.1, 3.55), lit = span(k, 1.6, 2.6) - span(k, 3.1, 3.55)
    // a child, and the little lamp she holds
    man(pen, 92, 150, 62, 0)
    lantern(pen, 138, 180, 30, lit)
    const x = 380 - 100 * out, y = 520 - 230 * out
    for (let i = 0; i < 7 && out > .9; i++) {
      const q = (k * .8 + i / 7) % 1
      glow(pen, x - 30 + (150 - x + 30) * q, y - 50 + (180 - y + 50) * q, 16, (1 - q) * .8 * span(k, 1.3, 1.7))
    }
    glow(pen, x - 8, y - 14, 90, out * .5)
    hand(pen, x, y, 360)
  }
}

const STYLE = `
.coach{position:fixed;z-index:97;bottom:clamp(14px,3vh,34px);width:clamp(260px,27vw,400px);display:grid;justify-items:center;gap:8px;text-align:center;font-family:Space,system-ui,sans-serif;color:#f4efe3;pointer-events:none}
.coach[hidden],.coach [hidden]{display:none!important}
.coach.right{right:clamp(12px,2vw,36px)}
.coach.left{left:clamp(12px,2vw,36px)}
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
  image('palm')

  const coach = {
    box,
    /** True while "Yes, that." is up: the caller may wait before the next step. */
    get praising() { return performance.now() < yesUntil },
    /** act: of ACTS, or '' for nothing. state: what the camera has of the player, for the help sentence.
     *  side: the hand it has seen. camera: false shows the drawn mouse instead. */
    show(act, { camera = true, side = 'right', state = {}, now = performance.now(), words: said = '', help: better = '', helpNow = '' } = {}) {
      if (now < yesUntil) return paint(now)
      box.classList.remove('yes')
      if (!act) { box.hidden = true; key = ''; return }
      const next = act + camera
      if (next !== key) {
        key = next
        since = now
        seen = false
      }
      // hand seen: answered at once, once a step
      if (camera && state.seen && !seen) { seen = true; note([660]) }
      box.hidden = false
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
      key = ''
      box.classList.add('yes')
      put(title, 'Yes, that.')
      help.hidden = true
      skip.hidden = true
      note([660, 990], .09)
    },
    hide() { box.hidden = true; key = ''; yesUntil = 0 },
    dispose() { box.remove() }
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
