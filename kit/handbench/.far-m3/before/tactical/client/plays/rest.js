// Hands down, listen: lines four seconds apart, then the street wakes. Nothing to do and nothing to fail.
// It has no `at` of its own: a situation places it with { place, stop, use: 'rest', lines, seconds? }.
export function create(ctx, { lines = [], seconds = lines.length * 4 + 3 } = {}) {
  let t = 0, said = 0
  return {
    restful: true,
    update(dt) {
      t += dt
      if (said < lines.length && t >= said * 4 + .5) ctx.say(lines[said++])
      if (t < Math.min(seconds, 75)) return false
      ctx.setLampMask()
      ctx.windows(5)
      ctx.sound.wake?.()
      return true
    },
    goal: () => 'Hands down. Listen.'
  }
}
