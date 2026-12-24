// Recorded human voices for the story. One person speaks at a time.
//
// const voice = createVoice({ fallback, duck })
//   fallback(text, who) -> seconds   used when a line has no take (sound.radio: the radio's squelch only)
//   duck(seconds)                    lower the street a little while someone speaks
// voice.unlock()                     from a click or key
// voice.load(first)                  once the title is up: fetch the takes, those of `first` (any tree of
//                                    {who, text}, a place's) before the rest. Decoded only when spoken.
// voice.clock(dt) -> dt or 0         the subtitle's clock: it waits, so a caption never leaves before its take
// voice.cut(line)                    stop, if that line is the one being said
// voice.listen({x, z}, yaw)          every frame, same pose as sound.listen
// voice.play(who, text, at) -> seconds   at = {x, z} of the speaker; ignored for Iri (radio)
// voice.seconds(who, text) -> length of the take, 0 when there is none
// voice.stop()   voice.setVolume(0..1)   voice.setMix({ voices })   voice.pause(on)   voice.dispose()
import { TAKES } from './voice-takes.js'

const RADIO = 'Iri'
const WARM = 4 // metres ahead, when nobody says where the speaker stands
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
// How long ui.js leaves a subtitle up.
const captionSeconds = text => 1.8 + .3 * text.split(' ').length
// Every {who, text} anywhere in a place, a lesson or a list of them.
const spoken = node => !node || typeof node !== 'object' ? []
  : typeof node.who === 'string' && typeof node.text === 'string' ? [node] : Object.values(node).flatMap(spoken)

// FNV-1a of speaker and text: a reworded line gets a new name and is rendered again.
export function voiceKey(who, text) {
  let h = 0x811c9dc5
  for (const c of `${who}|${text}`) h = Math.imul(h ^ c.codePointAt(0), 0x01000193) >>> 0
  return h.toString(16).padStart(8, '0')
}

/** @param {{ context?: AudioContext, fallback?: (text: string, who: string) => number, duck?: (seconds: number) => void,
 *   takes?: Record<string, number>, fetch?: typeof fetch, base?: string }} [options] */
export function createVoice({ context, fallback, duck, takes = TAKES, fetch: get = url => fetch(url), base = '/audio/voices/' } = {}) {
  let ctx = context || null, out = null, current = null, volume = .8, slider = 1, turn = 0, closed = false
  const ear = { x: 0, z: 0, yaw: 0 }
  const files = new Map(), buffers = new Map()
  // What is being said, until when (audio clock), and how long its subtitle has left.
  let saying = null, ends = 0, caption = 0

  function open() {
    if (closed) return false
    if (!ctx) {
      const Context = globalThis.AudioContext
      if (!Context) return false
      ctx = new Context()
    }
    if (!out) {
      out = ctx.createGain()
      out.gain.value = volume * slider
      out.connect(ctx.destination)
    }
    return true
  }
  const level = () => out?.gain.setTargetAtTime(volume * slider, ctx.currentTime, .02)

  // The bytes of a take, fetched once. Needs no audio context, so it can run before the first click.
  function fetchFile(id) {
    let file = files.get(id)
    if (!file) {
      file = Promise.resolve(get(base + id + '.m4a'))
        .then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error('HTTP ' + r.status)))
      files.set(id, file)
      // A failed take is tried again next time.
      file.catch(() => files.delete(id))
    }
    return file
  }
  function fetchTake(id) {
    let buffer = buffers.get(id)
    if (!buffer) {
      // Decoding empties the bytes, so they are dropped with it.
      buffer = fetchFile(id).then(data => { files.delete(id); return ctx.decodeAudioData(data) })
      buffers.set(id, buffer)
      buffer.catch(() => buffers.delete(id))
    }
    return buffer
  }

  function stop() {
    turn++
    saying = null
    ends = 0
    if (!current) return
    const { source, gain } = current
    current = null
    gain.gain.setTargetAtTime(0, ctx.currentTime, .02)
    source.stop(ctx.currentTime + .1)
  }

  // Where someone else stands: side, distance, duller behind you.
  function place(position, to) {
    const sin = Math.sin(ear.yaw), cos = Math.cos(ear.yaw)
    const dx = position ? position.x - ear.x : -sin * WARM, dz = position ? position.z - ear.z : -cos * WARM
    const d = Math.hypot(dx, dz)
    const behind = d > .1 && (-sin * dx - cos * dz) / d < -.2
    const gain = ctx.createGain()
    gain.gain.value = (behind ? .85 : 1) / (1 + Math.max(0, d - 3) * .09)
    const pan = ctx.createStereoPanner()
    pan.pan.value = d > .1 ? clamp((cos * dx - sin * dz) / d, -1, 1) * .7 : 0
    const air = ctx.createBiquadFilter()
    air.type = 'lowpass'
    air.frequency.value = behind ? 3500 : clamp(16000 / (1 + Math.max(0, d - 2) * .15), 2500, 16000)
    air.connect(pan).connect(gain).connect(to)
    return air
  }

  // The radio colour is baked into Iri's files; others are placed where they stand.
  function start(buffer, who, position) {
    ends = ctx.currentTime + (buffer.duration || 0)
    const source = ctx.createBufferSource(), gain = ctx.createGain()
    source.buffer = buffer
    gain.connect(out)
    source.connect(who === RADIO ? gain : place(position, gain))
    source.start()
    current = { source, gain }
    source.onended = () => { if (current?.source === source) current = null }
  }

  function play(who, text, at) {
    if (!who || !text) return 0
    const id = voiceKey(who, text), seconds = takes[id]
    stop()
    if (!seconds || !open()) return fallback?.(text, who) || 0
    const mine = turn, asked = ctx.currentTime
    saying = text
    ends = asked + seconds
    caption = captionSeconds(text)
    duck?.(seconds)
    fetchTake(id).then(buffer => {
      // Too late to speak over the next one, or long after the words left the screen.
      if (mine === turn && !closed && ctx.currentTime - asked < 1.5) start(buffer, who, at)
    }, error => {
      console.warn('Parallax voice take unavailable.', id, error)
      if (mine === turn) fallback?.(text, who)
    })
    return seconds
  }

  return {
    play, stop,
    cut(line) { if (line && saying === line.text) stop() },
    clock(dt) {
      // A clock that does not run would hold the words for ever.
      const left = ctx?.state === 'running' ? ends - ctx.currentTime : 0
      if (left > 0 && left + .2 > caption) return 0
      caption -= dt
      return dt
    },
    seconds: (who, text) => takes[voiceKey(who, text)] || 0,
    unlock() { return open() ? ctx.resume() : Promise.resolve() },
    async load(first) {
      const wanted = new Set([...spoken(first).map(l => voiceKey(l.who, l.text)), ...Object.keys(takes)])
      // One at a time: the game's own files come first.
      for (const id of wanted) if (takes[id] && !closed && !buffers.has(id)) await fetchFile(id).catch(() => {})
    },
    listen(position, yaw = 0) { Object.assign(ear, { x: position.x, z: position.z, yaw }) },
    setVolume(value) { if (Number.isFinite(value)) { volume = clamp(value, 0, 1); level() } },
    setMix(next) { if (Number.isFinite(next?.voices)) { slider = clamp(next.voices, 0, 1); level() } },
    // Paused speech waits and goes on from the same word.
    pause(on) { if (ctx) (on ? ctx.suspend() : ctx.resume()) },
    dispose() {
      stop()
      closed = true
      files.clear()
      buffers.clear()
      return ctx && !context && ctx.state !== 'closed' ? ctx.close() : Promise.resolve()
    }
  }
}
