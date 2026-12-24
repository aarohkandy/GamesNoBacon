import { cueRadio, pickRadio, troubleReached } from './clock-radio.js'

// A film's title card between two places: black, the hour, the place. A new place is built behind it, so
// whatever moves here is an opacity animation in clock-card.css, which the browser runs while the page is busy.
const LEAST = 1200, IN = 300, OUT = 500, RADIO = 1500

let up = 0
const eaten = new Set() // keys that went down on a card: their repeats are the card's as well
let skip = null // what Space, Enter or a press on the card does, where it does anything

// Registered as the module loads, ahead of the game's own listeners: a press on a card does nothing,
// now or later. Release events pass, so a key held from before the card is still let go.
function swallow(event) {
  if (event.type === 'keydown') {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    if (!up && !(event.repeat && eaten.has(event.code))) return
    eaten.add(event.code)
  } else if (!up) return
  event.preventDefault()
  event.stopImmediatePropagation()
  if (event.type === 'keydown' ? /^(Space|Enter)$/.test(event.code) && !event.repeat : event.type === 'pointerdown' && !event.button) skip?.()
}
if (typeof window !== 'undefined') {
  for (const type of ['keydown', 'pointerdown', 'click']) window.addEventListener(type, swallow, true)
  window.addEventListener('keyup', event => eaten.delete(event.code), true)
}

/** What is left of the night: the sea wall breaks at two. Nothing to say after that, or in a memory. */
export function timeLeft(time, place = '') {
  const [hour, minute] = time.split(':').map(Number)
  const left = 120 - hour * 60 - minute
  return hour < 2 && !/\bago\b/.test(place) ? `The sea wall breaks in ${left} minute${left === 1 ? '' : 's'}` : ''
}

const wait = ms => new Promise(done => setTimeout(done, ms))

/** The line over an ending's title: where and when that ending is, not where its route began. */
export const endingEyebrow = node => `${node.place} &nbsp; \u00b7 &nbsp; ${node.time}`

/**
 * Show the card for a change of place. It stands at least 1.2 s and then until `until` is done, however long,
 * since there is only black behind it; if `until` fails it goes and the console says why. The call returns when
 * it has faded away. Give the building as a function, `until: () => build()`, and it is started only once the
 * screen is black; a promise that is already running is waited for as it is.
 * A long wait is met with what is true of this night: after 3 s the time left, after 9 s what she last did.
 * If the place is not ready after 1.5 s the harbour radio speaks over the card (clock-radio.js), but only from the
 * scene 'recording' on in the story (`order`, the scene ids in story order; `scene`, this card's scene). Before
 * that the card is the time and the place only. The call does not wait for the radio, radioQuiet() does.
 * With `most` (ms) it is off the screen by then, ready or not; `press` is what a press on it does, and it goes.
 * @param {{most?:number, press?:() => void, time:string, place:string, scene?:string, order?:string[], did?:string[], visited?:string[],
 *   radio?:{context:AudioContext, level:number, onStart?:() => void, onEnd?:() => void},
 *   until?:Promise<unknown>|(() => unknown)}} options
 */
export async function clockCard({time, place, scene, order = [], did = [], visited = [], radio, until, most, press}) {
  const card = document.createElement('div')
  card.className = 'clock-card'
  card.setAttribute('role', 'status')
  const add = (tag, cls, text) => {
    if (text) card.appendChild(Object.assign(document.createElement(tag), {className:cls, textContent:text}))
  }
  add('time', 'cc-time', time)
  add('p', 'cc-place', place.replace(' \u00b7 ', '\u00a0\u00b7 ')) // on a narrow screen the dot ends the first line
  // timed by the stylesheet alone, so that they come even while the page cannot run a timer
  const [first, second] = [timeLeft(time, place), ...did].filter(Boolean)
  const foot = card.appendChild(Object.assign(document.createElement('div'), {className:'cc-foot'}))
  const under = (cls, text) => text && foot.appendChild(Object.assign(document.createElement('p'), {className:cls, textContent:text}))
  under('cc-line', first)
  under('cc-line cc-next', second)
  const line = (radio && troubleReached(order, scene) && pickRadio(time, place, visited)) || null
  let words = null
  if (line) {
    words = under('cc-radio', line.words)
    words.prepend(Object.assign(document.createElement('b'), {textContent:`Harbour radio \u00b7 ${line.who}`}))
  }
  // the fade at `most` is the stylesheet's too: a build can hold the page's timers past it
  if (most) { card.classList.add('cc-most'); card.style.setProperty('--most', most - OUT + 'ms') }
  ;(document.querySelector('#game') || document.body).append(card)
  up += 1
  let leave
  const left = new Promise(done => { leave = done })
  const mine = press && (() => { leave(); press() })
  if (mine) skip = mine
  try {
    const begun = performance.now()
    // the take is fetched and set on the audio clock before the building starts, since that may stall the page
    const cued = line && cueRadio(line, {...radio, delay:RADIO / 1000}).catch(error => console.warn('Afterlight radio', error))
    const work = typeof until === 'function' ? Promise.all([wait(IN + 60), Promise.race([cued, wait(800)])]).then(() => until()) : until
    const done = Promise.resolve(work).catch(error => console.warn('Afterlight clock card', error))
    const ready = done.then(async () => {
      const sent = await Promise.race([cued, wait(2000)]) // a take that will not load holds nothing up
      // ready before anything was said: nothing is said. Otherwise the line is heard out.
      if (performance.now() - begun < RADIO && sent?.cancel()) words.remove()
      else sent?.heard()
    })
    const stood = Promise.all([wait(LEAST), ready])
    await Promise.race([stood, left, ...most ? [wait(most - OUT)] : []])
    card.classList.add('cc-out')
    await wait(OUT)
  } finally {
    if (mine && skip === mine) skip = null
    card.remove()
    up -= 1
  }
}

// A new story opens as the start of the film: five stills the game rendered (South Quay, her lantern, what is in it,
// the tower, then the first walk's own opening frame), one sentence each, over the harbour's rain. The stylesheet's
// delays alone chain them, so they go on while the lane is built and the page stands still; no timer moves a picture.
export const OPENING = [
  ['harbour', 'One in the morning, in a harbour city where the water keeps rising.'],
  ['lantern', 'This lantern holds a dead woman\u2019s last ninety seconds, for her husband.'],
  ['kitchen', 'Inside is what she remembered: her own kitchen, on a bright day.'],
  ['tower', 'The tower clock is counting down. At two, the sea wall breaks.'],
  ['walk', 'You are Mara Venn, a night courier. Take the lantern to her husband.'],
]
const STEP = 5000, HOLD = 2900 // STEP is the stylesheet's too; a sentence comes .4 s in and then stands 2.5 s
const STILL = name => new URL(`../assets/art/open-${name}.webp`, import.meta.url).href
// fetched and decoded with the title, so that they are there while nothing else can be
const PICTURES = typeof Image === 'undefined' ? [] : OPENING.map(([name]) => Object.assign(new Image(), {src:STILL(name), alt:''}))
const frame = () => new Promise(done => requestAnimationFrame(done))

/** Stands until `until()` is done, its frame is drawn and the sentence up has stood 2.5 s. Space or a press goes on. */
export async function openingCard(until) {
  const card = document.createElement('div')
  card.className = 'clock-card cc-face'
  card.setAttribute('role', 'status')
  OPENING.forEach(([name, words], i) => {
    const shot = card.appendChild(document.createElement('figure'))
    shot.className = 'op-' + name
    shot.style.setProperty('--i', i)
    // the picture's own band: it is pushed and rained on inside it, never out over the black bars
    const band = Object.assign(document.createElement('div'), {className:'cc-band'})
    band.append(PICTURES[i]) // the preloaded one itself: nothing is fetched again while the card stands
    shot.append(band, Object.assign(document.createElement('figcaption'), {textContent:words}))
  })
  ;(document.querySelector('#game') || document.body).append(card)
  up += 1
  // how far the film has run, by the clock its animations go by
  const film = card.animate([], {duration:1e9})
  const at = () => Number(film.currentTime ?? 0)
  const shown = () => Math.min(OPENING.length - 1, Math.floor(at() / STEP))
  let ready = false, gone = false, nudge = () => {}
  skip = () => {
    if (ready) gone = true // the next picture is the game
    else if (shown() < OPENING.length - 1) {
      const on = (shown() + 1) * STEP - at()
      for (const run of card.getAnimations({subtree:true})) run.currentTime = Number(run.currentTime ?? 0) + on
    }
    nudge()
  }
  try {
    // painted before the building starts, since that may stall the page
    await Promise.all([wait(IN + 60), Promise.race([Promise.all(PICTURES.map(picture => picture.decode())), wait(1000)]).catch(() => {})])
    try {
      await until()
      for (let i = 0; i < 3; i++) await Promise.race([frame(), wait(1000)]) // its first picture is drawn under the card
    } catch (error) { console.warn('Afterlight opening', error) }
    ready = true
    for (let short; !gone && (short = HOLD - (at() - shown() * STEP)) > 0;) {
      await Promise.race([wait(short), new Promise(done => { nudge = done })])
    }
    card.classList.add('cc-out')
    await wait(OUT)
  } finally {
    skip = null
    card.remove()
    up -= 1
  }
}

/** The card as a picture to play over, for a place that will not come: the words and choices go on on top of it. */
export function standCard(into, time, place) {
  const card = into.appendChild(Object.assign(document.createElement('div'), {className:'clock-card cc-stand'}))
  card.style.cssText = 'position:absolute;z-index:auto;animation:none;pointer-events:none'
  card.append(Object.assign(document.createElement('time'), {className:'cc-time', textContent:time}),
    Object.assign(document.createElement('p'), {className:'cc-place', textContent:place}))
}
