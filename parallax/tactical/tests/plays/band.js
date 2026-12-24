// The headless player's baton: hold on each of the four in turn and lift a little, then enjoy it and let go.
let now = -1, t = 0, party = 0

export function drive({ playing, dt }) {
  if (!playing?.spots) return now = -1, t = party = 0, null
  let i = playing.players.findIndex(p => !p.on)
  if (i < 0) {
    party += dt
    // a little conducting once they all play, then the button comes up for good
    if (party > 8) return { at: playing.spots[1] }
    i = Math.floor(party / 2) % 4
  }
  t = i === now ? t + dt : 0
  now = i
  const s = playing.spots[i]
  return { at: { x: s.x, y: s.y + Math.min(.9, Math.max(0, t - .5) * .8), z: s.z }, fist: true }
}
