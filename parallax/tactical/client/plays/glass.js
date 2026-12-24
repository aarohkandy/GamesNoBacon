export const at = { place: 'orchid-row', stop: 0 }
export function create(ctx) {
  const spot = ctx.openSpot(ctx.here, [6, 5, 4, 3])
  const lamp = ctx.lamp(spot.x, .34, spot.z, 2)
  let t = 0, lit = 0, bursts = 0
  return {
    ghost: 'fist',
    look: { x: lamp.x, z: lamp.z },
    lamp,
    update(dt, { events }) {
      t += dt
      if (!lit && events.some(e => e.type === 'burst' && ctx.towards(lamp, e.aim, 18))) {
        lit = t
        lamp.glass.emissiveIntensity = 2.2
        ctx.keep('pia')
        ctx.say({ who: 'Iri', text: 'PROOF LIT' })
      }
      return lit ? t > lit + 2 : t > 40
    },
    goal: () => lit ? '' : 'Throw at the lamp.'
  }
}
