// Parallax's side of the getting-ready page (kit/first-start.js): the nine places and the great lamp as three
// loads, each place entered the way play enters it (a night on a save that is thrown away) and drawn.
import { firstStart } from '../../../kit/first-start.js'
import { createCampaign, freshSave } from './campaign.js'
import { loadDeckCast } from './close-up.js'
import { idleHand } from './light-events.js'
import { PLACES } from './places.js'

export const GREAT = 'great-lamp'
const on = map => PLACES.filter(place => place.map === map)
// seconds: about what each load takes on an M3 Pro that has never seen it.
const LOADS = /** @type {[string, string, number, { id: string, name: string }[]][]} */ ([
  ['ridge', 'Rain District', 20, on('ridge')],
  ['cape', 'Aphelion', 10, on('cape')],
  ['cape', 'The harbour', 18, [{ id: GREAT, name: 'The great lamp' }]]
])

export const loads = path => LOADS.map(([map, sub, seconds, places]) => ({
  url: `${path}?arena=${map}&prepare=${places.map(place => place.id)}`, seconds,
  places: places.map(({ id, name }) => ({ id, name, sub }))
}))

export const getReady = () => firstStart({
  name: 'parallax', build: import.meta.url, loads: loads(globalThis.location?.pathname),
  title: 'Parallax', kicker: 'Carry it home', picture: '/title.jpg',
  line: 'Every street is lit once now, so that none of them keeps you waiting in the dark later. Only this first time.'
})

/** A save just before place number `place` (PLACES.length: the great lamp), everybody helped. Never written to disk. */
export function nightAt(place) {
  const save = freshSave()
  Object.assign(save, { place, seenIntro: place > 0, osei: 'give', windows: save.windows.map((_, i) => i < place ? 7 : 0) })
  for (const name in save.kept) save.kept[name] = true
  let text = JSON.stringify(save)
  return { getItem: () => text, setItem: (_key, value) => { text = value } }
}

// The player's album is left alone.
const NO_PHOTOS = /** @type {any} */ ({ take() {}, clear() {}, show() {} })
const hands = (fists = false) => {
  const hand = () => ({ ...idleHand(), ...(fists && { present: true, open: 0, charge: 1 }) })
  return { left: hand(), right: hand(), lean: 0, lostMs: 0 }
}

/** In a preparation frame: enter one place of the night and draw it, as play does. */
export function lookRound({ renderer, crew, keepLampCount, titleFrame, titleLight }) {
  const { scene, flash } = renderer.world
  return async (id, nextFrame) => {
    // The title is the first thing seen on this map.
    if (id === PLACES[0].id) {
      for (let i = 0; i < 4; i++) { titleFrame(1 / 60); await nextFrame() }
      titleLight(false)
    }
    const great = id === GREAT
    if (great) {
      await loadDeckCast().catch(error => console.warn('nobody on deck', error))
      // Her horn must not sound from a page nobody is looking at.
      globalThis.AudioContext = undefined
    }
    let light = hands(), events = [], view = /** @type {any} */ (null)
    const source = { update: () => { const out = { events, light }; events = []; return out } }
    const before = new Set(scene.children)
    const run = createCampaign({
      places: PLACES, storage: nightAt(great ? PLACES.length : PLACES.findIndex(place => place.id === id)),
      photos: NO_PHOTOS, crew, flash, source
    })
    const draw = async (dt = 1 / 60) => {
      view = run.update(dt, performance.now())
      renderer.walk(view.pose, Math.min(dt, .05), view.light)
      await nextFrame()
    }
    try {
      keepLampCount()
      await draw()
      await renderer.settle(view.pose)
      for (let i = 0; i < 3; i++) await draw()
      if (!great) return
      // Through the ending with hands that do what it asks: fists held, then thrown open. The ferry comes, her
      // people come aboard, and the deck is made ready where play makes it ready.
      for (let i = 0, deck = 0; i < 700 && deck < 20; i++) {
        const phase = run.state.phase
        light = hands(phase === 'lamp-join')
        if (phase === 'lamp-open') events = [{ type: 'burst', tier: 'big', aim: { yaw: 0, pitch: 0 } }]
        await draw(.2)
        if (run.state.phase !== 'lamp-deck') continue
        if (!deck) await renderer.settle(view.pose)
        deck += .2
      }
      if (run.state.phase !== 'lamp-deck') throw new Error('The ending stopped at ' + run.state.phase)
    } finally {
      run.dispose()
      // A night leaves a lamp of its own behind; how many lamps there are is part of every shader.
      for (const thing of [...scene.children]) if (/** @type {any} */ (thing).isPointLight && !before.has(thing)) scene.remove(thing)
      keepLampCount()
      crew.reset()
      flash.reset()
    }
  }
}
