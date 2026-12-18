// Clockwise on the projected watch face. The compass reads only public
// objectives and the same walkable waypoint as the exploration ribbon.
export function bearingToObjective(game, view, sites) {
  if (!view.alive || view.waiting || game.riding) return
  const distance = p => Math.hypot(p.x - view.x, p.z - view.z)
  let target
  if (game.mode === 'explore') {
    target = game.trail?.find(p => distance(p) > .37) || game.destination
  } else if (game.phase === 'live' || game.phase === 'buy') {
    target = game.device
    if (!target) {
      for (const site of sites) {
        if (distance(site) <= site.r) return
        if (!target || distance(site) < distance(target)) target = site
      }
    }
  }
  if (!target || distance(target) <= .3) return
  const angle = Math.atan2(target.x - view.x, view.z - target.z) + view.yaw
  return Math.atan2(Math.sin(angle), Math.cos(angle))
}
