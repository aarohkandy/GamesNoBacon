// Five seconds, as part of the night: open palms, closed fists, one throw. It learns this player's hands
// (how open is open, how closed is a fist) so the rules fit them. createCalibration() is the logic alone;
// runCalibration() is that with the screen Iri talks you through. Skipping leaves the defaults.

export const STEPS = [
  { id: 'palms', title: 'Show me your hands.', line: 'Open. Palms to me, at chest height.' },
  { id: 'fists', title: 'Now close them.', line: 'Tight, knuckles up. Feel it gather.' },
  { id: 'throw', title: 'Let it go.', line: 'Throw one hand open, all at once.' }
]
const HOLD = 550, ALONE = 1400, PATIENCE = 9000
const median = values => [...values].sort((a, b) => a - b)[values.length >> 1]

/** step({ left, right, burst }, t): each hand is { o, size } as the detector reads it, or null when unseen. */
export function createCalibration() {
  let index = 0, since = -1, began = -1, held = [], F = null, O = null
  const sizes = []

  function next() {
    index++
    since = began = -1
    held = []
  }

  return {
    get step() { return STEPS[index]?.id ?? 'done' },
    get index() { return index },
    /** 0..1 towards the current step, for the ring. */
    progress(t) { return since < 0 ? 0 : Math.min(1, (t - since) / HOLD) },
    /** {F, O} once both were learned and they differ enough to mean something. */
    get profile() { return F !== null && O !== null && O - F > .4 ? { F, O } : null },
    get size() { return sizes.length ? median(sizes) : 0 },
    push(frame, t) {
      const id = this.step
      if (id === 'done') return id
      if (began < 0) began = t
      const hands = [frame.left, frame.right].filter(Boolean)
      if (id === 'throw') {
        if (frame.burst) next()
      } else {
        const good = hands.filter(h => id === 'palms' ? h.o >= 1.5 : h.o <= Math.min(1.45, (O ?? 1.9) - .35))
        // both hands, or one alone once it is plain the other is not coming
        if (good.length === 2 || good.length === 1 && t - began > ALONE) {
          if (since < 0) since = t
          held.push(...good.map(h => h.o))
          if (id === 'palms') sizes.push(...good.map(h => h.size))
          if (t - since >= HOLD) {
            if (id === 'palms') O = median(held)
            else F = median(held)
            next()
          }
        } else {
          since = -1
          held = []
        }
      }
      // nobody is kept waiting by a step that will not come
      if (this.step === id && t - began > PATIENCE) next()
      return this.step
    },
    skip() { index = STEPS.length }
  }
}

const STYLE = `
#calibrate{position:fixed;inset:0;z-index:95;display:grid;place-content:center;justify-items:center;gap:18px;background:radial-gradient(120% 90% at 50% 45%,#0b0d12e8,#020203fa);color:#eee8da;text-align:center;font-family:Space,system-ui,sans-serif;transition:opacity .5s;cursor:default}
#calibrate.gone{opacity:0;pointer-events:none}
#calibrate h2{margin:0;font:500 clamp(28px,3.6vw,52px)/1.1 Space,system-ui,sans-serif;letter-spacing:-.01em}
#calibrate p{margin:0;color:#b9b2a3;font-size:clamp(15px,1.4vw,20px)}
#calibrate canvas{width:min(62vw,720px);aspect-ratio:4/3;border-radius:6px;background:#000;box-shadow:0 30px 90px #000c}
#calibrate ol{display:flex;gap:10px;list-style:none;margin:0;padding:0}
#calibrate li{width:46px;height:3px;background:#eee8da24;border-radius:2px;overflow:hidden}
#calibrate li b{display:block;height:100%;width:0;background:#e8a35c}
#calibrate .who{font:600 12px/1 Space,system-ui,sans-serif;letter-spacing:.32em;text-transform:uppercase;color:#e8a35c}
#calibrate button{font:inherit;font-size:13px;letter-spacing:.12em;text-transform:uppercase;color:#b9b2a3;background:none;border:1px solid #eee8da33;border-radius:2px;padding:9px 18px;cursor:pointer}
#calibrate button:hover,#calibrate button:focus-visible{color:#fff;border-color:#eee8da99}`

/** Resolves when done or skipped. `source` is the camera source from fist.ts. */
export function runCalibration(source, root = document.body) {
  const style = document.createElement('style')
  style.textContent = STYLE
  const box = document.createElement('div')
  box.id = 'calibrate'
  box.setAttribute('role', 'dialog')
  box.setAttribute('aria-label', 'Show your hands to the camera')
  box.innerHTML = `<div class="who">Iri</div><h2></h2><p></p><canvas width="640" height="480"></canvas>
    <ol>${STEPS.map(() => '<li><b></b></li>').join('')}</ol><button type="button">Skip</button>`
  root.append(style, box)
  const title = box.querySelector('h2'), line = box.querySelector('p'), bars = [...box.querySelectorAll('li b')]
  const canvas = box.querySelector('canvas'), pen = canvas.getContext('2d')
  const calibration = createCalibration()
  // the rules are learned afresh from this player
  source.detector.profile = null
  let burst = false, shown = ''
  const stop = source.listen(events => { if (events.some(e => e.type === 'burst')) burst = true })

  return new Promise(resolve => {
    let timer = 0
    /** @type {ReturnType<typeof setTimeout> | null} */
    let ending = null
    const done = () => {
      if (ending) return
      cancelAnimationFrame(timer)
      stop()
      removeEventListener('keydown', key)
      const { profile } = calibration
      if (profile) source.detector.profile = profile
      box.classList.add('gone')
      ending = setTimeout(() => { box.remove(); style.remove(); resolve(profile) }, 500)
      source.reset()
    }
    const key = e => { if (e.code === 'Escape') done() }
    addEventListener('keydown', key)
    box.querySelector('button').addEventListener('click', done)

    const hand = side => {
      const seen = source.detector.seen(side)
      return seen && source.detector.state(performance.now())[side].present ? { o: seen.o, size: seen.S } : null
    }
    function frame(now) {
      const state = source.detector.state(performance.now())
      calibration.push({ left: hand('left'), right: hand('right'), burst }, now)
      // once the palms and fists are known, the throw step is judged by the player's own thresholds
      if (calibration.step === 'throw' && !source.detector.profile && calibration.profile) source.detector.profile = calibration.profile
      burst = false
      const step = STEPS[calibration.index]
      if (!step) return done()
      if (shown !== step.id) {
        shown = step.id
        title.textContent = step.title
        line.textContent = step.line
      }
      bars.forEach((bar, i) => { /** @type {HTMLElement} */ (bar).style.width = (i < calibration.index ? 100 : i === calibration.index ? calibration.progress(now) * 100 : 0) + '%' })
      draw(state)
      timer = requestAnimationFrame(frame)
    }
    // your own picture, mirrored and dim as the room, with light where the game sees your hands
    function draw(state) {
      const video = source.video, h = 640 * (video.videoHeight / video.videoWidth || .75), top = (480 - h) / 2
      if (video.videoWidth) {
        pen.save()
        pen.filter = 'saturate(.35) brightness(.7)'
        pen.translate(640, top)
        pen.scale(-1, 1)
        pen.drawImage(video, 0, 0, 640, h)
        pen.restore()
      }
      for (const hand of [state.left, state.right]) {
        const at = hand.cam ?? hand.at
        if (!hand.present || !at) continue
        const x = at.x * 640, y = top + at.y * h, r = at.size * h * 1.3
        const warm = Math.max(hand.closing ?? 0, hand.flare ?? 0, hand.charge ? .5 : 0)
        const glow = pen.createRadialGradient(x, y, 0, x, y, r * (1 + warm * .6))
        glow.addColorStop(0, `rgba(255,${190 - warm * 110 | 0},${130 - warm * 100 | 0},${.18 + warm * .55})`)
        glow.addColorStop(1, 'rgba(255,90,20,0)')
        pen.globalCompositeOperation = 'lighter'
        pen.fillStyle = glow
        pen.fillRect(x - r * 2, y - r * 2, r * 4, r * 4)
        pen.globalCompositeOperation = 'source-over'
        pen.strokeStyle = `rgba(238,232,218,${.35 + warm * .5})`
        pen.lineWidth = 1.5
        pen.beginPath()
        pen.arc(x, y, r, 0, 7)
        pen.stroke()
      }
    }
    timer = requestAnimationFrame(frame)
  })
}
