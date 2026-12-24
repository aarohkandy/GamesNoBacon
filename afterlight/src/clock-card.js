import { cueRadio, pickRadio, troubleReached } from './clock-radio.js'

// A film's title card between two places: black, the hour, the place. A new place is built behind it, so
// whatever moves here is an opacity animation in clock-card.css, which the browser runs while the page is busy.
const LEAST = 1200, IN = 300, OUT = 500, RADIO = 1500

let up = 0
const eaten = new Set() // keys that went down on a card: their repeats are the card's as well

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

/**
 * Show the card for a change of place. It stands at least 1.2 s and then until `until` is done, however long,
 * since there is only black behind it; if `until` fails it goes and the console says why. The call returns when
 * it has faded away. Give the building as a function, `until: () => build()`, and it is started only once the
 * screen is black; a promise that is already running is waited for as it is.
 * A long wait is met with what is true of this night: after 3 s the time left, after 9 s what she last did.
 * If the place is not ready after 1.5 s the harbour radio speaks over the card (clock-radio.js), but only from the
 * scene 'recording' on in the story (`order`, the scene ids in story order; `scene`, this card's scene). Before
 * that the card is the time and the place only. The call does not wait for the radio, radioQuiet() does.
 * @param {{time:string, place:string, scene?:string, order?:string[], did?:string[], visited?:string[],
 *   radio?:{context:AudioContext, level:number, onStart?:() => void, onEnd?:() => void},
 *   until?:Promise<unknown>|(() => unknown)}} options
 */
export async function clockCard({time, place, scene, order = [], did = [], visited = [], radio, until}) {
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
  ;(document.querySelector('#game') || document.body).append(card)
  up += 1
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
    await Promise.all([wait(LEAST), ready])
    card.classList.add('cc-out')
    await wait(OUT)
  } finally {
    card.remove()
    up -= 1
  }
}

// A new story opens on her face: who she is and what she carries, in one line. The picture is a still the game
// rendered of her (fetched with the page, so it is there at once); the lane is built behind it.
const FACE = new URL('../assets/art/mara-opening.jpg', import.meta.url).href, READ = 4500
export const OPENING = 'Mara Venn, a night courier, is carrying a dead woman\u2019s last ninety seconds to her husband.'
if (typeof Image !== 'undefined') new Image().src = FACE

/** Stands until the line can be read and `until()` is done; `until` is called once the screen is covered. */
export async function openingCard(until) {
  const card = document.createElement('div')
  card.className = 'clock-card cc-face'
  card.setAttribute('role', 'status')
  card.append(Object.assign(document.createElement('img'), {src:FACE, alt:''}),
    Object.assign(document.createElement('p'), {textContent:OPENING}))
  ;(document.querySelector('#game') || document.body).append(card)
  up += 1
  try {
    await wait(IN + 60)
    await Promise.all([wait(READ), Promise.resolve(until()).catch(error => console.warn('Afterlight opening', error))])
    card.classList.add('cc-out')
    await wait(OUT)
  } finally {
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
