// Automatic render size. When frames cost too much for half a second the picture is drawn a step smaller,
// and a step larger again only after a long quiet. A change waits for a moment nobody can see it: while the
// view moves, or as a burst ends, and never during one.
export const STEPS = [1, .85, .72] // of the width and of the height

export function createAutoSize() {
  let step = 0, over = 0, quiet = 0, patience = 5, sinceUp = Infinity, bursting = false
  return {
    get scale() { return STEPS[step] },
    /** One frame: `gpu` ms of GPU time, or null where the browser cannot tell and the frame interval must do.
     * True when the scale has changed. */
    update(dt, gpu, { burst = false, moving = false } = {}) {
      const ended = bursting && !burst
      bursting = burst
      // A loading hitch or a hidden tab says nothing about what a frame costs.
      if (!(dt > 0) || dt > .1) return false
      sinceUp += dt
      // With a timer: GPU over 13 ms is slow, and going up needs room for 1.4 times the pixels.
      // Without: the display holds frames to its own rate, so only a missed refresh shows.
      const slow = gpu === null ? dt > .0185 : gpu > 13
      const calm = gpu === null ? dt < .0175 : gpu < 9.5
      over = slow ? over + dt : Math.max(0, over - dt)
      quiet = calm ? quiet + dt : 0
      if (burst || !(moving || ended)) return false
      if (over >= .5 && step < STEPS.length - 1) {
        // Going up did not hold: wait longer before trying again, so the size never pumps.
        if (sinceUp < 5) patience = Math.min(60, patience * 3)
        step++
      } else if (quiet >= patience && step > 0) {
        step--
        sinceUp = 0
      } else return false
      over = quiet = 0
      return true
    }
  }
}

/** GPU time of whatever is drawn between begin() and end(), one measurement in flight; ms stays null
 * without the timer extension. */
export function createGpuTimer(gl) {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
  let query = null, open = false, ms = null
  return {
    get ms() { return ms },
    begin() {
      if (!ext) return
      if (query && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
        if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) ms = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6
        gl.deleteQuery(query)
        query = null
      }
      if (query) return
      query = gl.createQuery()
      gl.beginQuery(ext.TIME_ELAPSED_EXT, query)
      open = true
    },
    end() {
      if (!open) return
      gl.endQuery(ext.TIME_ELAPSED_EXT)
      open = false
    }
  }
}
