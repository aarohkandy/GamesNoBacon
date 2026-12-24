// What a round's event puts in the street (shared/round-events.js). Changes to the city draw
// themselves (city-changes.js) and the tram is the tram; the flare, the crate and the lit site are
// the story nights' own pieces (night-things.js) worked from g.city.round. Built at load, plain
// materials and sprites, no lights: only shown, moved and hidden in play.
import { flare, crate, beacon } from './night-things.js'
import { CRATE_DROP, CRATE_FALL } from '../shared/round-events.js'

// `soft` is night-things' round glow texture.
export function buildRoundThings(scene, soft, ground) {
  const things = { flare: flare(soft, .4), crate: crate(soft, scene), post: beacon(soft, ground) }
  for (const [id, thing] of Object.entries(things)) {
    thing.group.name = 'Round event / ' + id
    thing.group.visible = false
    scene.add(thing.group)
  }
  return (time, game) => {
    const r = game?.city?.round
    for (const [id, thing] of Object.entries(things)) {
      const mine = r?.id === id || (id === 'crate' && r?.id === 'dressings')
      const on = mine && (id === 'post' ? game.phase !== 'finished' : r.phase === 'warn' || r.phase === 'on')
      thing.group.visible = on
      if (!on) { thing.off?.(); continue }
      if (id === 'flare') thing.update(time, { phase: game.phase, deed: { phase: r.phase === 'on' ? 'lit' : 'warn' } })
      if (id === 'post') thing.update(time, { site: r.site, device: game.device, deed: { left: 99 } })
      if (id !== 'crate') continue
      thing.group.position.set(r.x, ground(r.x, r.z), r.z)
      const fallen = r.phase === 'on' ? (game.time - r.since) / CRATE_FALL : 0
      thing.update(time, { phase: 'live', deed: { taken: !!r.taken, height: CRATE_DROP * Math.max(0, 1 - fallen) } })
    }
  }
}
