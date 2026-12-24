// A film's title card between two places: black, the hour, the place. A new place is built behind it, so
// whatever moves here is an opacity animation in clock-card.css, which the browser runs while the page is busy.
const LEAST = 1200, IN = 300, OUT = 500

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
 * @param {{time:string, place:string, did?:string[], until?:Promise<unknown>|(() => unknown)}} options
 */
export async function clockCard({time, place, did = [], until}) {
  const card = document.createElement('div')
  card.className = 'clock-card'
  card.setAttribute('role', 'status')
  const add = (tag, cls, text) => {
    if (text) card.appendChild(Object.assign(document.createElement(tag), {className:cls, textContent:text}))
  }
  add('time', 'cc-time', time)
  add('p', 'cc-place', place)
  // timed by the stylesheet alone, so that they come even while the page cannot run a timer
  const [first, second] = [timeLeft(time, place), ...did].filter(Boolean)
  add('p', 'cc-line', first)
  add('p', 'cc-line cc-next', second)
  ;(document.querySelector('#game') || document.body).append(card)
  up += 1
  try {
    const work = typeof until === 'function' ? wait(IN + 60).then(until) : until
    const done = Promise.resolve(work).catch(error => console.warn('Afterlight clock card', error))
    await Promise.all([wait(LEAST), done])
    card.classList.add('cc-out')
    await wait(OUT)
  } finally {
    card.remove()
    up -= 1
  }
}
