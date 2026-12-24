// The headless player in the dark: look with a closed fist and let it go at a man; at the child, open slowly.
let held = 0
export function drive({ playing, dt }) {
  const man = playing.men[0], child = playing.child
  const who = man || child
  if (!who) { held = 0; return null }
  held += dt
  const at = { x: who.x, y: who === child ? .7 : 1.2, z: who.z }
  // Warm her: a second of looking, then let go with Shift, and wait for the hand to open.
  if (who === child) { held %= 3.4; return { at, fist: held < 1.2, shift: held < 1.5 } }
  held %= 1.6
  return { at, fist: held < 1.1 }
}
