// What the hand models are given when the room is dark. A webcam at night is mostly grain, and brightening it
// alone brightens the grain: MediaPipe then finds FEWER hands (dark bench, 30% of hands down to 13%). Halving
// the picture and averaging what stands still with the frames before takes the grain out first; then the colour
// cast is evened out and the whole lifted (30% up to 60%). A normally lit picture is not touched.
// Pure arithmetic on pixel arrays: runs in the inference worker and in node.

/** personLuma (0..255): dark below `on`, lit again above `off`. Measured on the bench: dark and dim rooms
 *  34..57, lit by the screen 60..73, by a lamp 89 and up, daylight 108 and up. */
export const DARK = { on: 80, off: 95 }

/** How light the player is, from a small sample of the picture (RGBA): the lighter parts (the 75th
 *  percentile: face and hands, not a dark shirt) of the middle and lower picture only, so that a bright window
 *  or lamp beside or behind them does not count the room as lit. */
export function personLuma(data, width, height) {
  const count = new Uint32Array(256)
  let n = 0
  for (let y = Math.floor(height * .3); y < height; y++) {
    for (let x = Math.floor(width * .2); x < Math.ceil(width * .8); x++, n++) {
      const i = (y * width + x) * 4
      count[(data[i] * 54 + data[i + 1] * 184 + data[i + 2] * 18) >> 8]++
    }
  }
  let luma = 0
  for (let seen = count[0]; seen * 4 < n * 3; seen += count[++luma]);
  return luma
}

const STILL = .5          // the weight of a new frame where nothing moved; a move goes straight through
const MOVE = [3, 12]      // grey levels of change: grain below the first, surely a move that far above it
const NEUTRAL = .7        // how far a colour cast is taken back to grey
const GAIN = 1.5

export function createDarkFix() {
  let past, moved, line, width = 0, height = 0, dark = false
  return {
    /** Is the picture dark enough to work on? Call with personLuma() now and then. */
    judge(luma) {
      dark = dark ? luma < DARK.off : luma < DARK.on
      if (!dark) width = 0
      return dark
    },
    get dark() { return dark },
    /** RGBA pixels (already halved), improved in place. */
    apply(data, w, h) {
      const n = w * h
      const fresh = w !== width || h !== height
      if (fresh) {
        width = w
        height = h
        past = new Float32Array(n * 3)
        moved = new Float32Array(n)
        line = new Float32Array(Math.max(w, h))
        for (let p = 0; p < n; p++) for (let c = 0; c < 3; c++) past[p * 3 + c] = data[p * 4 + c]
      } else {
        for (let p = 0; p < n; p++) {
          const i = p * 4, j = p * 3
          moved[p] = (data[i] - past[j] + data[i + 1] - past[j + 1] + data[i + 2] - past[j + 2]) / 3
        }
        // the change averaged over 5 x 5: grain cancels, a hand that moved does not
        blur(moved, line, w, h, w, 1)
        blur(moved, line, h, w, 1, w)
        for (let p = 0; p < n; p++) {
          const a = Math.min(1, Math.max(STILL, STILL + (Math.abs(moved[p]) - MOVE[0]) / MOVE[1]))
          const i = p * 4, j = p * 3
          past[j] += a * (data[i] - past[j])
          past[j + 1] += a * (data[i + 1] - past[j + 1])
          past[j + 2] += a * (data[i + 2] - past[j + 2])
        }
      }
      let r = 0, g = 0, b = 0
      for (let j = 0; j < n * 3; j += 3) { r += past[j]; g += past[j + 1]; b += past[j + 2] }
      const grey = (r + g + b) / 3
      const gr = GAIN * (1 + (grey / Math.max(r, 1) - 1) * NEUTRAL)
      const gg = GAIN * (1 + (grey / Math.max(g, 1) - 1) * NEUTRAL)
      const gb = GAIN * (1 + (grey / Math.max(b, 1) - 1) * NEUTRAL)
      for (let p = 0; p < n; p++) {
        const i = p * 4, j = p * 3
        data[i] = past[j] * gr       // a Uint8ClampedArray clips at 255 by itself
        data[i + 1] = past[j + 1] * gg
        data[i + 2] = past[j + 2] * gb
      }
      return data
    },
  }
}

/** A running 5-wide average along `count` values `step` apart, on each of `lines` lines `next` apart. */
function blur(values, line, count, lines, next, step) {
  for (let l = 0; l < lines; l++) {
    const at = l * next
    for (let k = 0; k < count; k++) line[k] = values[at + k * step]
    let sum = line[0] * 3 + line[1] + line[2]
    for (let k = 0; k < count; k++) {
      values[at + k * step] = sum / 5
      sum += line[Math.min(count - 1, k + 3)] - line[Math.max(0, k - 2)]
    }
  }
}
