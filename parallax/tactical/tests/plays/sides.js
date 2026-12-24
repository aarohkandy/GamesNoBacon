// Two sides at Port Meridian: palm to whoever threw the lamp that lands first, a click at the nearest crowbar.
let click = 0

export function drive({ playing, dt }) {
  if (!playing) return null
  const lamp = playing.threats.filter(f => f.left > 0).sort((a, b) => a.left - b.left)[0]
  if (lamp) return { at: { x: lamp.x, y: 1.4, z: lamp.z }, shield: true }
  const lit = playing.lanterns.filter(l => !l.out)
  const near = m => Math.min(9, ...lit.map(l => Math.hypot(l.x - m.x, l.z - m.z)))
  const man = playing.walkers.sort((a, b) => near(a) - near(b))[0]
  const who = man || playing.men[0]
  if (!who) return { at: { x: 21, y: 1, z: -2 } }
  click = (click + dt) % .9
  return { at: { x: who.x, y: 1.2, z: who.z }, fist: click > .2 && click < .5 }
}
