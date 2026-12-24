// From "Continue with your hands" to a ready player, in one call:
//   const source = await startCamera({ profile, onProfile, onMouse, receiver, targets })
// The camera check (camera-view.js) runs while the camera and the hand model wake, says one thing at a time
// and always offers the mouse. Then the small mirror stays in the corner. null means: play with the mouse.
import { createCameraSource } from './camera-source.ts'
import { showCheck, createMirror } from './camera-view.js'
import { createFistDetector } from './fist.ts'

/** profile: a saved {F, O} or null. onProfile(p) keeps a newly learned one. onMouse() when the player takes
 *  the mouse instead. Anything else goes to createCameraSource.
 *  @param {any} [settings]
 *  @returns {Promise<any>} the camera source, or null */
export function startCamera({ profile = null, onProfile, onMouse, root = document.body, ...options } = {}) {
  return new Promise((resolve, reject) => {
    createCameraSource({
      ...options, profile, help: false, calibrate: false,
      onSource(source) {
        showCheck(source, { profile, root }).then(({ profile: learned, choice }) => {
          if (choice === 'mouse') {
            source.dispose()
            onMouse?.()
            return resolve(null)
          }
          if (learned && learned !== profile) onProfile?.(learned)
          resolve(withMirror(source, root))
        }).catch(reject)
      }
    }).catch(reject)
  })
}

/** The corner mirror for as long as the source lives: drawn by the same update() the game already calls. */
export function withMirror(source, root = document.body) {
  const mirror = createMirror(source, root)
  const { update, dispose } = source
  source.update = (dt, now = performance.now()) => {
    const out = update(dt, now)
    mirror.tick(source.detector.state(now), source.stats.fps || 30, now)
    return out
  }
  source.dispose = () => {
    mirror.dispose()
    dispose()
  }
  return source
}

const TUNED = { F: [.6, 1.4], O: [1.55, 2.1] } // what a fist and an open hand can sensibly read

/** How a practice recording went (numbers only, see hands-practice.js), replayed through the detector: with the
 *  standard settings and with the player's own. `best` is the profile worth keeping, or null.
 *  @param {{ marks: { t: number, prompt: string }[], frames: any[], screen: number[] }} data */
export function judgeTake(data) {
  const prompts = data.marks.map((mark, i) => ({ ...mark, end: data.marks[i + 1]?.t ?? data.frames.at(-1)?.time ?? mark.t }))
  const throwing = prompts.filter(p => /throw|big one/i.test(p.prompt) && !/^REST/.test(p.prompt) && p.end > p.t + 2000)
  const resting = prompts.filter(p => /^REST/.test(p.prompt))
  const readings = []
  // The palm shoots only what it rests on, so the replay has something everywhere. What is counted is the big
  // one (a fist held and opened, what the take asks for), not the palm's own shots.
  const aspect = data.screen[0] / data.screen[1], tan = Math.tan(36 * Math.PI / 180), everywhere = []
  for (let i = 0; i <= 16; i++) for (let j = 0; j <= 10; j++) {
    const yaw = Math.atan((i / 8 - 1) * tan * aspect)
    everywhere.push({ yaw, pitch: Math.atan((1 - j / 5) * tan * Math.cos(yaw)) })
  }
  function replay(profile) {
    const detector = createFistDetector({ profile, screenAspect: () => aspect, targets: () => everywhere })
    const events = []
    let next = 0
    for (const f of data.frames) {
      events.push(...detector.push({ ...f, sourceWidth: f.width, sourceHeight: f.height }))
      while (throwing[next] && f.time > throwing[next].end) next++
      if (!profile && throwing[next] && f.time >= throwing[next].t) readings.push(...Object.values(detector.openness()).filter(o => o !== null))
    }
    const shots = events.filter(e => e.type === 'burst' && e.by !== 'lock')
    const during = (p, extra) => shots.filter(e => e.t >= p.t && e.t < p.end + extra)
    return {
      caught: throwing.filter(p => during(p, 500).length).length,
      false: resting.reduce((sum, p) => sum + during(p, 0).length, 0)
    }
  }
  const standard = replay(null)
  readings.sort((a, b) => a - b)
  const at = q => readings[Math.floor((readings.length - 1) * q)]
  const clamp = (v, /** @type {number[]} */ [lo, hi]) => Math.min(hi, Math.max(lo, v))
  // prompted throws are half fist, half open hand: the quarter points are one of each
  const own = readings.length > 60 && at(.8) - at(.2) > .4 ? { F: clamp(at(.2), TUNED.F), O: clamp(at(.8), TUNED.O) } : null
  const mine = own && replay(own)
  // more throws caught is worth it, unless it brings more than half as many shots nobody meant
  const better = !!mine && mine.caught - standard.caught > 2 * Math.max(0, mine.false - standard.false)
  return {
    throws: throwing.length,
    restMinutes: resting.reduce((sum, p) => sum + p.end - p.t, 0) / 60000,
    standard, own: mine, best: better ? own : null
  }
}
