// The screen lights the player's hands. When the camera's picture is dim, the edges of the page glow warm
// white, like lamplight round the picture, and go away again once the picture is good. On a 13 inch screen at
// half a metre this is about 15 lux from where the camera sits: more than a dim room has, and it falls on the
// palms, which a lamp off to one side mostly does not.
// That full frame is for the camera check and for when the game is waiting for hands and has seen none for a few
// seconds. Otherwise it is a thin amber edge, so it does not cover the game. G puts it out (camera-view.js).
//   const light = createScreenLight(); light.tick(luma, now) -> lit; light.dispose()

/** Mean brightness of the camera picture (0..255): dim below `on`, good again above `off`. */
export const GLARE = { on: 100, off: 125, after: 700, gone: 3000, again: 20000 }

/** Asked for hands and none seen for this long: the full frame comes. */
const LOST = 3000

/** Below this the player is in the dark, and it is fair to say so: the screen glows long before that. */
const UNLIT = 75

// The tracker's reading of how light the player is (dark-picture.js personLuma). A low one counts for more
// than the whole picture's mean: a bright window behind them does not light their hands.
let person = null
export const personLight = luma => { person = luma ?? null }
export const personSeen = () => person

/** The rule alone: (luma, t) -> lit. A light that was needed again soon after it went out stays for good,
 *  so a picture that is only good because of the light cannot make it blink. */
export function createGlare() {
  let lit = false, since = -1, wentOut = -Infinity, stays = false
  return function glare(luma, t) {
    const change = lit ? !stays && luma > GLARE.off : luma < GLARE.on
    if (!change) since = -1
    else if (since < 0) since = t
    else if (t - since >= (lit ? GLARE.gone : GLARE.after)) {
      lit = !lit
      since = -1
      if (!lit) wentOut = t
      else if (t - wentOut < GLARE.again) stays = true
    }
    return lit
  }
}

// Under the night's own words (#story), which move in to sit inside it; over the camera check and the
// practice page, which make room.
const STYLE = `
body.cam-lit{--lit:6.5vmin}
#cam-lamp{position:fixed;inset:0;z-index:2;pointer-events:none;opacity:0;transition:opacity 1s}
body.cam-lit #cam-lamp{opacity:1;transition-duration:1.5s}
#cam-lamp::before,#cam-lamp::after{content:'';position:absolute;inset:0;transition:opacity 1.5s}
#cam-lamp::before{box-shadow:inset 0 0 calc(6.5vmin * .5) calc(6.5vmin * .8) #ffd6a6,inset 0 0 calc(6.5vmin * 1.2) calc(6.5vmin * .95) rgb(255 180 104 / .45)}
#cam-lamp::after{box-shadow:inset 0 0 2.4vw 1.4vw rgb(214 132 52 / .35);opacity:0}
#cam-lamp.thin::before{opacity:0;transition-duration:1s}
#cam-lamp.thin::after{opacity:1;transition-duration:1s}
body:has(#calibrate,#rec) #cam-lamp{z-index:96}
body:has(#story-pause:not([hidden])) #cam-lamp{opacity:0}
body.cam-lit #calibrate.cam,body.cam-lit #rec{padding:calc(var(--lit) - 1vmin) calc(var(--lit) + 8px);gap:6px}
body.cam-lit #calibrate.cam .words{min-height:clamp(96px,13vh,130px);gap:4px}
body.cam-lit #calibrate.cam .ways{min-height:34px}
body.cam-lit :is(#goal,#score-note){margin:var(--lit) 0 0 var(--lit)}
body.cam-lit #gesture{margin:0 var(--lit) var(--lit) 0}
body.cam-lit #captions{bottom:calc(var(--lit) + 2vh)}
body.cam-lit:not(:has(#rec)) #cam-mirror{margin:0 0 var(--lit) var(--lit)}
`

/** The frame on the page. tick() as often as the picture is measured. */
export function createScreenLight(root = document.body) {
  if (!document.getElementById('cam-lamp-style')) {
    const sheet = document.createElement('style')
    sheet.id = 'cam-lamp-style'
    sheet.textContent = STYLE
    document.head.append(sheet)
  }
  const frame = document.createElement('div')
  frame.id = 'cam-lamp'
  frame.setAttribute('aria-hidden', 'true')
  root.append(frame)
  const glare = createGlare()
  let lit = false, shown = true, held = false, off = false, full = false
  const paint = () => {
    frame.classList.toggle('thin', !full && !held)
    document.body.classList.toggle('cam-lit', (held || lit && !off) && shown)
  }
  paint()
  return {
    /** True when the screen is lighting a player who is still in the dark. */
    get lit() { return lit && (person ?? 0) < UNLIT },
    tick(luma, t) {
      // a player in the dark counts however bright the window behind them is
      const next = glare(person !== null && person < UNLIT ? Math.min(luma, person) : luma, t)
      if (next !== lit) {
        lit = next
        paint()
      }
      return lit
    },
    /** Once a drawn frame of play: is a hand seen, for how long none has been, and is the game asking for one. */
    hand(present, lostMs, asking) {
      const next = !!asking && !present && lostMs >= LOST
      if (next !== full) {
        full = next
        paint()
      }
    },
    /** The player's own switch, for play; the camera check is lit whatever it says. */
    toggle() {
      off = !off
      paint()
    },
    /** While the hands are being learned the page is the lamp, however the picture reads. tick() still says
     *  whether the picture is dim. */
    hold(on) {
      if (on !== held) {
        held = on
        paint()
      }
    },
    /** Put out while there is no camera to light the hands for. */
    show(on) {
      if (on !== shown) {
        shown = on
        paint()
      }
    },
    dispose() {
      frame.remove()
      document.body.classList.remove('cam-lit')
      lit = false
    }
  }
}
