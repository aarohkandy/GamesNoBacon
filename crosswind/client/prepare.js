// Crosswind's side of the getting-ready page (kit/first-start.js): the ten matches as three loads, one
// per arena, and in each the nights that are played there. A night on the same arena is only switched
// to in play (nights.js), so switching and drawing it here is what play does.
import { firstStart } from '../../kit/first-start.js'
import { MATCHES } from '../shared/campaign.js'
import { setNight } from './nights.js'

// The title picture, from a real frame of the game; the build copies it in.
const picture = new URL('../preview.jpg', import.meta.url).href

// seconds: about what an arena takes on a machine that has never seen it (M3 Pro).
const ARENAS = /** @type {[string, string, number][]} */ ([['storm', 'Blackwater', 30], ['cape', 'Cape Solis', 17], ['ridge', 'Frostline', 18]])

const loads = ARENAS.map(([map, name, seconds]) => {
  const places = [{ id: 'quick', name: 'Quick match', sub: name },
    ...MATCHES.filter(m => m.map === map).map(m => ({ id: m.day, name: m.title, sub: m.day }))]
  // The morning after the week is staged on Blackwater, and is not a match of its own.
  const ids = [...places.map(p => p.id), ...(map === 'storm' ? ['Morning'] : [])]
  return { url: `${globalThis.location?.pathname}?arena=${map}&prepare=${ids.join()}`, seconds, places }
})

export const getReady = audio => firstStart({
  name: 'crosswind', build: import.meta.url, loads, picture,
  kicker: 'Blackwater Strike Committee', title: 'Crosswind',
  line: 'Setting every street and every night, so that none of them keeps you waiting later. Once only.',
  // The menu's song and its rain, from the first click.
  tick: () => audio.update({ phase: 'menu' }, .2),
  extraStyle: `
    #first-start { font-family: Archivo, system-ui, sans-serif; --fs-accent: #c09a52 }
    #first-start h1, #first-start button { font-family: Barlow, Archivo, sans-serif; font-weight: 800 }
  `
})

/** In a preparation frame: hold one night and draw it as the title does. */
export function lookRound(renderer) {
  return async (id, nextFrame) => {
    setNight(id)
    for (let i = 0; i < 4; i++) {
      renderer.draw(null, null, 1 / 60, { x: 0, y: 0 })
      await nextFrame()
    }
  }
}
