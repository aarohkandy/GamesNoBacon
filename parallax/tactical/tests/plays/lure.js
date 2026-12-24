// Send light at the nearest of those still out, again and again; when a man walks in, at him.
let t = 0

export function drive({ playing, crew, dt }) {
  t = (t + dt) % .5
  const man = playing.man
  if (man) return { at: { x: man.x, y: 1.2, z: man.z }, fist: t > .25 }
  const next = playing.waiting?.[0]
  const m = next && crew.members().find(m => m.id === next.id)
  return m && m.state !== 'hidden' ? { at: { x: m.x, y: 1.1, z: m.z }, fist: t > .25 } : null
}
