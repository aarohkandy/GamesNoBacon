// The headless player's hands in a situation. tests/plays/<kind>.js exports drive(state) -> input or null:
// what is held THIS frame. { at: {x,y?,z}, fist, space, shield, shift } (left button, Space, right button, Shift).
import { readdirSync } from 'node:fs'

export const drivers = Object.fromEntries(await Promise.all(readdirSync(new URL('.', import.meta.url))
  .filter(f => f.endsWith('.js') && f !== 'drive.js' && !f.endsWith('.test.js'))
  .map(async f => [f.slice(0, -3), await import('./' + f)])))

/** Turns what should be held into the downs and ups that changed. Returns true while anything is held. */
export function hands({ send, screen }) {
  let held = { fist: false, space: false, shield: false, shift: false }
  return (input, pose) => {
    const next = { fist: !!input?.fist, space: !!input?.space, shield: !!input?.shield, shift: !!input?.shift }
    const where = input?.at ? screen(pose, input.at) : {}
    if (input?.at) send('mousemove', where)
    if (next.shift !== held.shift && next.shift) send('keydown', { code: 'ShiftLeft' })
    if (next.fist !== held.fist) send(next.fist ? 'mousedown' : 'mouseup', { button: 0, shiftKey: next.shift, ...where })
    if (next.shield !== held.shield) send(next.shield ? 'mousedown' : 'mouseup', { button: 2, ...where })
    if (next.space !== held.space) send(next.space ? 'keydown' : 'keyup', { code: 'Space' })
    if (next.shift !== held.shift && !next.shift) send('keyup', { code: 'ShiftLeft' })
    held = next
    return next.fist || next.space || next.shield
  }
}
