// Recorded human voices for the story. One person speaks at a time.
//
// const voice = createVoice({ fallback, duck })
//   fallback(text, who) -> seconds   used when a line has no take (sound.radio)
//   duck(seconds)                    lower the street a little while someone speaks
// voice.unlock()                     from a click or key
// voice.load(lines)                  optional: fetch [{who, text}] early (a place's lines)
// voice.listen({x, z}, yaw)          every frame, same pose as sound.listen
// voice.play(who, text, at) -> seconds   at = {x, z} of the speaker; ignored for Iri (radio)
// voice.seconds(who, text) -> length of the take, 0 when there is none
// voice.stop()   voice.setVolume(0..1)   voice.setMix({ voices })   voice.pause(on)   voice.dispose()
import { TAKES } from './voice-takes.js'

const RADIO = 'Iri'
const WARM = 4 // metres ahead, when nobody says where the speaker stands
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))

// FNV-1a of speaker and text: a reworded line gets a new name and is rendered again.
export function voiceKey(who, text) {
  let h = 0x811c9dc5
  for (const c of `${who}|${text}`) h = Math.imul(h ^ c.codePointAt(0), 0x01000193) >>> 0
  return h.toString(16).padStart(8, '0')
}

/** @param {{ context?: AudioContext, fallback?: (text: string, who: string) => number, duck?: (seconds: number) => void,
 *   takes?: Record<string, number>, fetch?: typeof fetch, base?: string }} [options] */
export function createVoice({ context, fallback, duck, takes = TAKES, fetch: get = (...a) => fetch(...a), base = '/audio/voices/' } = {}) {
  let ctx = context || null, out = null, current = null, volume = .8, slider = 1, turn = 0, closed = false
  const ear = { x: 0, z: 0, yaw: 0 }
  const buffers = new Map()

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

  function fetchTake(id) {
    let buffer = buffers.get(id)
    if (!buffer) {
      buffer = Promise.resolve(get(base + id + '.m4a'))
        .then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error('HTTP ' + r.status)))
        .then(data => ctx.decodeAudioData(data))
      buffers.set(id, buffer)
      // A failed take is tried again next time.
      buffer.catch(() => buffers.delete(id))
    }
    return buffer
  }

  function stop() {
    turn++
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
    seconds: (who, text) => takes[voiceKey(who, text)] || 0,
    unlock() { return open() ? ctx.resume() : Promise.resolve() },
    load(lines) {
      if (!open()) return Promise.resolve()
      const wanted = lines.map(l => l && voiceKey(l.who, l.text)).filter(id => takes[id])
      return Promise.allSettled(wanted.map(fetchTake))
    },
    listen(position, yaw = 0) { Object.assign(ear, { x: position.x, z: position.z, yaw }) },
    setVolume(value) { if (Number.isFinite(value)) { volume = clamp(value, 0, 1); level() } },
    setMix(next) { if (Number.isFinite(next?.voices)) { slider = clamp(next.voices, 0, 1); level() } },
    // Paused speech waits and goes on from the same word.
    pause(on) { if (ctx) (on ? ctx.suspend() : ctx.resume()) },
    dispose() {
      stop()
      closed = true
      buffers.clear()
      return ctx && !context && ctx.state !== 'closed' ? ctx.close() : Promise.resolve()
    }
  }
}
