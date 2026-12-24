// Recoil with weight. One spring each for the shove back, the muzzle's climb and the wrench to one
// side: a round gives the spring a blow, the spring carries the gun past rest once and settles. A
// burst adds blow on blow, so it climbs and fights back instead of starting over at every round.

// A blow's strength for a peak of exactly `peak`: the impulse response of a damped spring.
function spring(w, z) {
  const wd = w * Math.sqrt(1 - z * z), tp = Math.atan2(wd, z * w) / wd
  const gain = wd / (Math.exp(-z * w * tp) * Math.sin(wd * tp))
  let x = 0, v = 0
  return {
    blow(peak) { v += peak * gain },
    step(dt, limit = Infinity) {
      for (let left = dt; left > 0; left -= 1 / 300) {
        const h = Math.min(left, 1 / 300)
        v -= (w * w * x + 2 * z * w * v) * h
        x += v * h
      }
      if (x > limit) x = limit
      return x
    },
    stop() { x = v = 0 }
  }
}

// kick: [metres back, radians up, how quickly it comes home] as in weapon-view's table.
export function createKick() {
  let made, back, rise, side, roll, flip = 1, last = [0, 0, 0]
  function build(decay) {
    if (decay === made) return
    made = decay
    const w = 14 + 1.5 * decay
    back = spring(w * 1.1, .55)
    rise = spring(w * .66, .5)
    side = spring(w * .8, .34)
    roll = spring(w * .9, .3)
  }
  return {
    fire([metres, radians, decay]) {
      build(decay)
      last = [metres, radians]
      // Never twice the same way: mostly to and fro, sometimes the same side again.
      flip = Math.random() < .72 ? -flip : flip
      back.blow(metres * 1.25 * (.9 + Math.random() * .2))
      rise.blow(radians * 1.2 * (.85 + Math.random() * .3))
      side.blow(flip * radians * (.16 + Math.random() * .22))
      roll.blow(-flip * radians * (.45 + Math.random() * .5))
    },
    step(dt) {
      if (made === undefined) return { back: 0, rise: 0, side: 0, roll: 0 }
      const h = Math.min(dt, .25)
      return {
        back: back.step(h, last[0] * 2.1), rise: rise.step(h, last[1] * 2.3),
        side: side.step(h), roll: roll.step(h)
      }
    },
    reset() { for (const s of [back, rise, side, roll]) s?.stop() }
  }
}
