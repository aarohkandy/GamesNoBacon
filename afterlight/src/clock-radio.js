// The harbour radio over the clock card, so that a long change of place is never silent. Only takes the game
// already has (voiceCatalog), only what could be on the air at that hour, each once in a night.
import { dialogueId } from './dialogue-id.js'
import { voiceCatalog } from './voice-catalog.js'

// [from, to (minutes after one o'clock), who, words, the scene that speaks them]. Best first; the public
// announcement last, since everyone has heard it.
export const radioLines = [
  [40, 60, 'Gatekeeper', 'I can feel the sea on the other side of this wheel. Who’s giving the orders tonight?'],
  [40, 60, 'Pilot station', 'The crossing’s full of little boats, going round by the sound of engines.', 'spire-bells'],
  [40, 60, 'Bridge watchman', 'Two boats tore loose. There’s a hole in the bridge and people are jumping.'],
  [25, 60, 'Bram, market porter', 'Tide’s backing up behind the market shutters.', 'spire-calls'],
  [25, 55, 'Nurse', 'Thirty on the fever ward. Every bed’s on wheels. I know the way.', 'spire-jack'],
  [0, 55, 'Hospital porter', 'The lift’s stuck between floors. I’ve got twelve beds up here. Can you get underneath us?'],
  [0, 40, 'Nurse', 'There’s a whole ward up there. If I can just get to them before the stairs go.'],
  [16, 50, 'Woman', 'I’ve got a bathtub and a paddle. Count me in.', 'answer'],
  [20, 40, 'Pilot station', 'We’re out by the... can anyone... our lamp’s going.', 'static'],
  [30, 60, 'Loudspeaker', 'The water is in the street. The water is in the street.', 'stairs'],
  [0, 60, 'Loudspeaker', 'The sea wall breaks at two. Get to high ground.'],
]

const KEY = 'afterlight.radio.v1'
const read = () => { try { return new Set(JSON.parse(localStorage.getItem(KEY)) || []) } catch { return new Set() } }
let playing = Promise.resolve()

/** Resolved once nothing is on the air: the next spoken line waits for it, so no word is cut or talked over. */
export const radioQuiet = () => playing

// The radio speaks over a card only once the city's trouble has been reached: the scene 'recording' and every
// scene after it in the story. Before that a card is the time and the place, and nothing else.
export const TROUBLE_SCENE = 'recording'

/** Whether `scene` is the trouble scene or comes after it, given the scene ids in story order. */
export function troubleReached(order, scene) {
  const at = order.indexOf(TROUBLE_SCENE)
  return at >= 0 && order.indexOf(scene) >= at
}

/** The line for this hour, or nothing: after two, in a memory, or when all that fit have been heard. */
export function pickRadio(time, place = '', visited = [], heard = read()) {
  const [hour, minute] = time.split(':').map(Number), now = minute
  if (hour !== 1 || /\bago\b/.test(place)) return
  for (const [from, to, who, words, scene] of radioLines) {
    const id = dialogueId(who, words)
    if (now >= from && now < to && voiceCatalog[id] > 0 && !heard.has(id) && !visited.includes(scene))
      return {id, who, words, seconds:voiceCatalog[id]}
  }
}

/**
 * Have `line` ready and on the audio clock, `delay` seconds from now: it then starts while the page is busy
 * building. `cancel()` takes it back if it has not started; once it has, it is heard to the end.
 * @param {any} line
 * @param {{context:any, level:any, delay:number, onStart?:() => void, onEnd?:() => void}} options
 */
export async function cueRadio(line, {context, level, delay, onStart, onEnd}) {
  const data = await (await fetch('./assets/voices/' + line.id + '.m4a')).arrayBuffer()
  const buffer = await context.decodeAudioData(data)
  if (context.state === 'suspended') await Promise.race([context.resume(), new Promise(done => setTimeout(done, 200))])
  const source = context.createBufferSource(), low = context.createBiquadFilter(), high = context.createBiquadFilter()
  const gain = context.createGain()
  source.buffer = buffer
  high.type = 'highpass'
  high.frequency.value = 420
  low.type = 'lowpass'
  low.frequency.value = 2600
  source.connect(high).connect(low).connect(gain).connect(context.destination)
  const at = context.currentTime + Math.max(0, delay)
  // in from silence over 20 ms, so the set never starts at full level
  gain.gain.setValueAtTime(0, at)
  gain.gain.linearRampToValueAtTime(level, at + .02)
  let finish, timers = []
  playing = new Promise(done => { finish = done })
  const end = () => {
    timers.forEach(clearTimeout)
    source.disconnect()
    gain.disconnect()
    onEnd?.()
    finish()
  }
  source.onended = end
  source.start(at)
  timers = [
    setTimeout(() => onStart?.(), Math.max(0, delay) * 1000),
    // a context that never runs must not hold the story
    setTimeout(end, (Math.max(0, delay) + buffer.duration + 1.5) * 1000),
  ]
  return {
    /** True if it was taken back before a word of it was said. */
    cancel() {
      if (context.currentTime >= at) return false
      source.onended = null
      source.stop()
      end()
      return true
    },
    heard() {
      const heard = read()
      heard.add(line.id)
      try { localStorage.setItem(KEY, JSON.stringify([...heard])) } catch { /* private window */ }
    },
  }
}

/** A new night: everything may be heard again. */
export function forgetRadio() {
  try { localStorage.removeItem(KEY) } catch { /* private window */ }
}
