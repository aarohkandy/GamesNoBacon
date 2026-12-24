// Match 1 teaches by doing: one enamel plate at a time, cleared by the act itself.
// The step index lives in the campaign save, so each plate is shown once.
import { RULES } from '../shared/game.js'
import { keyName } from './input.js'

const kbd = action => '<kbd>' + keyName(action) + '</kbd>'
const STEPS = [
  { id: 'buy', text: () => 'Press ' + kbd('stores') + ' and buy the armour waistcoat.' },
  { id: 'stop', text: 'Stop walking before you shoot.' },
  { id: 'head', text: 'Aim for the cap: a head hit does far more harm than a body hit.' },
  { id: 'pull', text: 'The gun climbs. Pull the mouse down as you fire.' },
  { id: 'wire', text: () => 'The brass plates marked A and B are the sites. Hold ' + kbd('use') + ' on one to set the strike wire. The others leave that to you.' },
  { id: 'guard', text: 'It is in. Now hold the site: they need ' + RULES.unlink + ' seconds to cut it.' },
  // Tonight the tram box is dead: the driver has the key and leaves by the clock.
  { id: 'tram', text: 'When either side needs one more round, the last tram leaves by itself. It will not wait for you.' },
  { id: 'stay', text: 'Whatever breaks tonight stays broken for the rest of the week.' }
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
      // Each of these two is read between rounds and cleared when the next one starts.
      case 'tram':
      case 'stay':
        if (state.phase !== 'buy') return since != null
        if (state.round > 1) since ??= state.round
        return false
    }
  }

  // Returns the next step index and the plate to show (or null).
  return function update(step, state, me) {
    const current = STEPS[step]
    if (!current) return { step, text: null }
    seen.add(state.round)
    // Never hold the rest of the lesson hostage to one head shot or one spray.
    const stuck = ['head', 'pull', 'wire', 'guard'].includes(current.id) && seen.size > 2
    const between = current.id === 'tram' || current.id === 'stay'
    const acting = current.id === 'buy' || (me.alive && state.phase === 'live') || between
    if (stuck || ((acting || ['wire', 'guard'].includes(current.id)) && done(current.id, state, me))) {
      burst = since = null
      seen = new Set()
      return { step: step + 1, text: null }
    }
    const visible = current.id === 'buy' ? state.phase === 'buy'
      : current.id === 'guard' ? state.phase === 'live' && !!state.device && me.alive
      : between ? state.phase === 'buy' && state.round > 1
      : me.alive && state.phase === 'live'
    return { step, text: visible ? typeof current.text === 'function' ? current.text() : current.text : null }
  }
}
