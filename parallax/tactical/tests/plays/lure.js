// Hold the button on the nearest of those still out, and keep it there.
export function drive({ playing, crew, pose }) {
  const next = playing.waiting?.[0]
  const m = next && crew.members().find(m => m.id === next.id)
  return m && m.state !== 'hidden' ? { at: { x: m.x, y: 1.1, z: m.z }, fist: true } : null
}
