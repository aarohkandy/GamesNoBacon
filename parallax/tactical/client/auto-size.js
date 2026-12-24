// Automatic render size: the street is drawn a step smaller as soon as frames are missed (a machine without a
// fan is warm after some minutes), and a step larger again only after a long quiet. Only the street's own size
// changes, never the canvas, and lens.js keeps the buffers of each size: a change builds nothing and costs no frame.
export const STEPS = [1, .85, .72] // of the width and of the height

export function createAutoSize(start = 0) {
  let step = start, over = 0, time = 0, count = 0, late = 0, quiet = 0, patience = 20, sinceUp = Infinity
  return {
    get scale() { return STEPS[step] },
    /** One frame: `gpu` ms of GPU time, or null where the browser cannot tell; `frame` the seconds a frame is
     * meant to take (camera play is held to 30 a second). True when the scale has changed. */
    update(dt, gpu, { burst = false, frame = 1 / 60 } = {}) {
      // A loading hitch or a hidden tab says nothing about what a frame costs.
      if (!(dt > 0) || dt > .1) return false
      sinceUp += dt
      time += dt
      count++
      if (dt > frame * 1.35) late++
      over = gpu > 800 * frame ? over + dt : Math.max(0, over - dt)
      // Eight late frames are acted on at once, else two seconds are looked at together (one late in 25).
      // The first step down may also act on GPU time alone.
      const full = time >= 2
      const slow = late >= 8 || (full && late > count * .04) || (step === 0 && over >= .5)
      if (slow) quiet = 0
      else if (full) quiet = late > count * .01 || (step < 2 && gpu > 570 * frame) ? 0 : quiet + time
      const next = slow ? Math.min(step + 1, STEPS.length - 1) : quiet >= patience ? Math.max(0, step - 1) : step
      if (next === step) {
        if (full || slow) time = count = late = 0
        return false
      }
      if (burst) return false
      // Going up did not hold: wait longer before trying again, so the size never pumps.
      if (next > step && sinceUp < 15) patience = Math.min(180, patience * 3)
      if (next < step) sinceUp = 0
      step = next
      over = time = count = late = quiet = 0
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
