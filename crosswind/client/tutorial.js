// Match 1 teaches by doing: one enamel plate at a time, cleared by the act itself.
// The step index lives in the campaign save, so each plate is shown once.
import { RULES } from '../shared/game.js'
import { keyName } from './input.js'

const kbd = action => '<kbd>' + keyName(action) + '</kbd>'
const STEPS = [
  { id: 'buy', text: () => 'Press ' + kbd('stores') + ' and buy the armour waistcoat.' },
  { id: 'stop', text: 'Stop walking before you shoot.' },
  { id: 'head', text: 'Aim for the cap: a head hit does far more harm than the body.' },
  { id: 'pull', text: 'The gun climbs. Pull the mouse down as you fire.' },
  { id: 'wire', text: () => 'The brass plates marked A and B are the sites. Hold ' + kbd('use') + ' on one to set the strike wire.' },
  { id: 'guard', text: 'It is in. Now hold the site: they need ' + RULES.unlink + ' seconds to cut it.' },
  { id: 'tram', text: () => 'Hold ' + kbd('use') + ' at the tram box in the middle lane.' },
  { id: 'stay', text: 'It will stay there.' }
]

export function createTutorial() {
  let burst = null, since = null, seen = new Set()

  function done(id, state, me) {
    const mine = state.events.filter(e => e.type === 'shot' && e.id === me.id)
    switch (id) {
      // Passing up the purchase is allowed; the plate does not follow you into the street.
      case 'buy': return me.armor > 0 || !!me.primary || state.phase !== 'buy'
      case 'stop': return mine.length > 0 && Math.hypot(me.vx, me.vz) < .6
      case 'head': return mine.some(e => e.head && e.hit)
      case 'pull':
        for (const e of mine) {
          if (!burst || e.time - burst.time > .45) burst = { shots: 0, pitch: me.pitch }
          burst.shots++
          burst.time = e.time
          if (burst.shots >= 3 && burst.pitch - me.pitch > .012) return true
        }
        return false
      // Anyone's plant teaches it; the lesson is where and how long.
      case 'wire': return !!state.device
      case 'guard':
        if (state.device) since ??= state.round
        return since != null && (state.phase === 'end' || state.round > since)
      case 'tram': return !!state.tram && state.tram.shift > 0
      // Shown until the player has seen the tram still there next round.
      case 'stay':
        if (state.phase !== 'buy') { since ??= state.round; return false }
        return since != null && state.round > since
    }
  }

  // Returns the next step index and the plate to show (or null).
  return function update(step, state, me) {
    const current = STEPS[step]
    if (!current) return { step, text: null }
    seen.add(state.round)
    // Never hold the rest of the lesson hostage to one head shot or one spray.
    const stuck = ['head', 'pull', 'wire', 'guard'].includes(current.id) && seen.size > 2
    const acting = current.id === 'buy' || (me.alive && state.phase === 'live') || current.id === 'stay'
    if (stuck || ((acting || ['tram', 'wire', 'guard'].includes(current.id)) && done(current.id, state, me))) {
      burst = since = null
      seen = new Set()
      return { step: step + 1, text: null }
    }
    const visible = current.id === 'buy' ? state.phase === 'buy'
      : current.id === 'guard' ? state.phase === 'live' && !!state.device && me.alive
      : current.id === 'stay' || (me.alive && state.phase === 'live')
    return { step, text: visible ? typeof current.text === 'function' ? current.text() : current.text : null }
  }
}
