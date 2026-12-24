// The headless player at the glasshouse: palm toward whoever is throwing, then one throw at each.
let held = 0
export function drive({ playing, dt }) {
  const man = playing.men[0]
  if (man) {
    held = (held + dt) % 1.4
    return { at: { x: man.x, y: 1.2, z: man.z }, fist: held < .9 }
  }
  held = 0
  const threat = playing.threat
  return threat ? { at: { x: threat.x, y: 1.4, z: threat.z }, shield: true } : null
}
