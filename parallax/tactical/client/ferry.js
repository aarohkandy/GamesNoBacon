// "Hold the rain, light the ferry road": South Quay's lamp after the lesson. Its timeline and its switch;
// campaign.js owns the world and calls in. `?ferry=0` is the lamp as it was before.
// The act is the open palm raised to the lamp (mouse: hold left). Rain hangs while the light gathers and falls
// when the hand goes down. It cannot fail: two plain shots, or twelve seconds of trying, light it too. Nothing passes
// for a player who does nothing.
import { ember } from './flash.js'
import { words } from './hand-help.js'

export const FERRY_MOMENT = true
export const ferryOn = (search = globalThis.location?.search || '') => FERRY_MOMENT && !/[?&]ferry=0\b/.test(search)

/** Where you stand, what you face (the line of dead posts going away), where the dead ferry lamp hangs (six metres
 *  down the road) and where Pia waits: 2.5 m off, left of the posts, near enough for her face to read. */
export const STAND = Object.freeze({ x: -17.5, z: 14.8 }), LOOK = Object.freeze({ x: -30, z: 6 })
export const LAMP = Object.freeze({ x: -22.98, z: 12.35 }), PIA_STAND = Object.freeze({ x: -20.05, z: 14.78 })
/** The wall lamp on the left-hand house: nearly out until the windows come, so the road is the only light. */
export const HOUSE = Object.freeze({ x: -24.6, z: 15.4 })
export const WALK = .6 // the slowest you are walked there, of the walking pace
export const GATHER = 1.5, FLIGHT = 1.5
// seconds after the light leaves the hand
export const WINDOWS = 4, EACH = .17, RAIN = 5, END = 9.5
const TRYING = 12, TRIES = 2

// A palm or pointer anywhere near the lamp, or as low as a hand rests, is "raised to the lamp" (radians off it).
const NEAR = [[0, 0], [.14, 0], [-.14, 0], [0, .14], [0, -.14], [-.2, -.22], [.1, -.22], [.4, -.22]]
export const around = aim => NEAR.map(([yaw, pitch]) => ({ yaw: aim.yaw + yaw, pitch: aim.pitch + pitch, gather: GATHER }))

// A hand still up: a fist or a held button, or an open hand the camera can see.
const raised = light => [light.left, light.right].some(h => h?.present && (h.charge > 0 || !!h.landmarks && h.open > .55))

/** miss(hand): a small throw that falls short, so a try is answered. launch(hand): throw at the lamp. land(): it takes; returns the windows now lit. answer(): the road is lit.
 *  end(): on with the night. sound(stage): 'hold' | 'drop' | 'throw' | 'land' | 'rain'.
 *  cue(beat): the moment as it is acted: 'palm' (each time the palm goes up) | 'road' (the lamp takes, the posts
 *  catch from here) | 'windows' (the first window comes on; EACH seconds apart after). */
export function createFerry({ miss, launch, land, answer, end, sound = _stage => {}, cue = _beat => {} }) {
  let k = 0, hand = 'right', flown = -1, hang = 0, trying = -1, tries = 0, quiet = 0, still = false
  let landed = false, fell = false, told = false, over = false, woke = false, windows = []

  function hold(on) {
    if (on === still) return
    still = on
    if (!on) ember.still = 0
    // once the light has left, the rain's fall is its own moment ('rain')
    if (on) sound('hold'), cue('palm')
    else if (flown < 0) sound('drop')
  }
  function go(by = hand) {
    if (flown >= 0) return
    flown = 0
    k = 0
    sound('throw')
    launch(by)
  }
  // A shot or a gather that did not get there: it is counted, and the second one lights the lamp anyway.
  function tried(by) {
    if (trying < 0) trying = 0
    if (++tries < TRIES) return false
    go(by)
    return true
  }

  return {
    pace: WALK,
    /** The dead lamp, hung by campaign.js when the walk starts. */
    lamps: /** @type {any[]} */ ([]),
    get flying() { return flown >= 0 },
    get gathering() { return flown < 0 ? k : 0 },
    get since() { return flown },
    /** True: this shot is the ferry's (the gathered light, or one sent after it has left), no ordinary throw.
     *  `near` = it was sent roughly at the lamp. */
    takes(event, near = true) {
      if (event.type !== 'burst') return false
      if (flown >= 0) return true
      // the open palm's own shot after a whole gather
      if (event.by === 'lock' && k >= .7) { go(event.hand); return true }
      if (!near) return false
      k = 0
      return tried(event.hand)
    },
    /** The one line on screen. */
    line(camera) {
      if (flown >= 0) return ''
      // said of the palm where hands play; the mouse's line names its button, never a hand
      if (k > 0) return words('ferryKeep', camera)
      return words('ferry', camera)
    },
    update(dt, light) {
      if (flown < 0) {
        const g = light.gathering?.() || null
        if (g) {
          k = Math.max(.001, g.k)
          hand = g.hand
          quiet = 0
          hang = .3
          if (trying < 0) trying = 0
        } else if (k > 0 && (quiet += dt) > .4) {
          // let go before the light was gathered: the hand went down early
          const far = k > .03
          k = quiet = 0
          // a click, or a hand taken away: no shot left it, so one leaves now
          if (far && !raised(light) && !tried(hand)) miss(hand)
        }
        if (!g && !raised(light)) hang -= dt
        if (trying >= 0) trying += dt
        if (trying >= TRYING) go()
      } else flown += dt
      if (flown >= 0 && !raised(light)) hang -= dt
      const held = hang > 0 && !fell && flown < RAIN
      hold(held)
      if (held) ember.still = .3
      if (flown < 0) return
      // once let go it stays let go
      if (!held && !fell) {
        fell = true
        sound('rain')
      }
      if (!told && flown >= RAIN) {
        told = true
        answer()
      }
      if (!landed && flown >= FLIGHT) {
        landed = true
        sound('land')
        cue('road')
        windows = land().map(w => w.mesh).sort((a, b) => Math.hypot(a.position.x - STAND.x, a.position.z - STAND.z) - Math.hypot(b.position.x - STAND.x, b.position.z - STAND.z))
        for (const mesh of windows) mesh.visible = false
      }
      if (!woke && flown >= WINDOWS) {
        woke = true
        cue('windows')
      }
      // one after another, nearest first, each catching with a blink
      windows.forEach((mesh, i) => {
        const t = flown - WINDOWS - i * EACH
        mesh.visible = t > .3 || t > 0 && Math.sin(t * 47) > 0
      })
      if (!over && flown >= END) {
        over = true
        end()
      }
    }
  }
}
