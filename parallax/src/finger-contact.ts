import type { FingerCurls } from './tracking'

// A fingertip that crosses the other in projection may still be well in
// front of it. Treat a strong depth disagreement as lost contact. An open
// hand in the image is still required before the next shot can arm.
export function fingertipGap(gap: number, depth = 0) {
  if (!Number.isFinite(gap) || !Number.isFinite(depth)) return
  if (gap < .54 && Math.abs(depth) > .24 && Math.hypot(gap,depth) > .42) return
  return gap
}

export class TriggerContact {
  private armed = false
  private pressed = false
  private pending = -Infinity

  get ready() { return this.armed }

  reset() {
    this.armed = this.pressed = false
    this.pending = -Infinity
  }

  update(gap: number | undefined, curls: FingerCurls | undefined, time: number) {
    if (gap === undefined) {
      this.reset()
      return false
    }
    if (gap >= .54) this.armed = true
    const age = time - this.pending
    this.pending = -Infinity
    if (this.armed && !this.pressed && gap < .33 && gap > .12 && curls) {
      // During an opening fist or a palm turn the finger model can place
      // the index over a still-straight thumb for a single exposure.
      // Confirm only these cases. A clear pinch engages immediately.
      const [thumb,index,middle] = curls
      if (thumb < .29 && (index < .45 || middle > .5) && !(age > 0 && age < 160)) {
        this.pending = time
        return false
      }
    }
    this.pressed = this.armed && gap < (this.pressed ? .54 : .33)
    return this.pressed
  }
}
