// Hold the button on the nearest of those still out, and keep it there; when a man walks in, let go and click him.
let click = 0

export function drive({ playing, crew, dt }) {
  const man = playing.man
  if (man) {
    // two frames of empty hands first, so the letting go of a held lamp is not taken for a throw
    click = (click + dt) % .9
    return { at: { x: man.x, y: 1.2, z: man.z }, fist: click > .2 && click < .4 }
  }
  click = 0
  const next = playing.waiting?.[0]
  const m = next && crew.members().find(m => m.id === next.id)
  return m && m.state !== 'hidden' ? { at: { x: m.x, y: 1.1, z: m.z }, fist: true } : null
}
