// Automatic render size. When frames cost too much for half a second the picture is drawn a step smaller,
// and a step larger again only after a long quiet. A change waits for a moment nobody can see it: while the
// view moves, or as a burst ends, and never during one.
export const STEPS = [1, .85, .72] // of the width and of the height

/** @param {number} [start] the step to begin on: each change of size rebuilds every picture buffer, a visible hitch. */
export function createAutoSize(start = 0) {
  let step = start, over = 0, lost = 0, quiet = 0, patience = 5, sinceUp = Infinity, bursting = false
  return {
    get scale() { return STEPS[step] },
    /** One frame: `gpu` ms of GPU time, or null where the browser cannot tell; `frame` the seconds a frame is
     * meant to take (camera play is held to 30 a second). True when the scale has changed. */
    update(dt, gpu, { burst = false, moving = false, frame = 1 / 60 } = {}) {
      const ended = bursting && !burst
      bursting = burst
      // A loading hitch or a hidden tab says nothing about what a frame costs.
      if (!(dt > 0) || dt > .1) return false
      sinceUp += dt
      const missed = dt > frame * 1.12
      // The first step down may act on GPU time alone (over 13 ms). The smallest size looks soft, so it
      // takes two seconds of frames that really were late.
      const slow = gpu === null ? missed : gpu > 13
      over = slow ? over + dt : Math.max(0, over - dt)
      lost = missed ? lost + dt : Math.max(0, lost - dt)
      // Full size needs room for 1.4 times the pixels; getting off the smallest only needs frames on time.
      const calm = !missed && (step === 2 || gpu === null || gpu < 9.5)
      quiet = calm ? quiet + dt : 0
      if (burst || !(moving || ended)) return false
      if (step === 0 ? over >= .5 : step === 1 && lost >= 2) {
        // Going up did not hold: wait longer before trying again, so the size never pumps.
        if (sinceUp < 5) patience = Math.min(60, patience * 3)
        step++
      } else if (quiet >= patience && step > 0) {
        step--
        sinceUp = 0
      } else return false
      over = lost = quiet = 0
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
