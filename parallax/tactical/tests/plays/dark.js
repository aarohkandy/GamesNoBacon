// The headless player in the dark: point the open hand at a man and send light; at the child, the same.
let t = 0
export function drive({ playing, pose, dt }) {
  const man = [...playing.men].sort((a, b) => Math.hypot(a.x - pose.x, a.z - pose.z) - Math.hypot(b.x - pose.x, b.z - pose.z))[0]
  const child = playing.child
  const who = man || child
  if (!who) return null
  t = (t + dt) % .5
  // a moment to look before the first of them
  return { at: { x: who.x, y: who === child ? .7 : 1.2, z: who.z }, fist: t > .25 }
}
