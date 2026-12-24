// Speech from the recordings in public/voice: the squad's calls, the telegrams read aloud, Sunday's
// broadcast. public/voice/lines.json: file -> [the words on screen, the words a recogniser heard in it].
// A line with no recording of exactly its words stays silent; an old wording never plays under a new one.
// Nobody has listened to any of it.

import { AGAIN } from './airtime.js'

// The strikers' figures are all men, so Nan Rue alone speaks with a woman's voice.
const STRIKERS = ['striker1', 'striker2'], COMPANY = ['company1', 'company2', 'company3']
// A call with a higher number breaks into one with a lower; otherwise the second man holds his tongue.
const URGENT = { lamp: 2, leaving: 2, cutter: 2, set: 1, together: 1, down: 1 }
const RATE = 24000 // enough for speech, and half the memory of the mixer's own rate

export const plain = text => String(text).toUpperCase().replace(/\s+/g, ' ').trim().replace(/\.$/, '')

export function createSpeech({ ctx, out, base, place, duck }) {
  const calls = new Map() // 'striker1_down' -> [{ text, buffer }], the on-screen wording first
  const files = new Map() // plain words -> file, for the lines that are shown as text
  const cache = new Map() // file -> Promise of a buffer
  const small = globalThis.OfflineAudioContext ? new OfflineAudioContext(1, 1, RATE) : ctx
  let manifest = {}, closed = false
  let call = null, quietUntil = 0, reading = null, wireless = null, page = null
  /** @type {any} */
  let timer
  const spoken = new Map() // the words of a line read aloud -> when, so that none is read again soon

  const decode = file => {
    if (!cache.has(file)) {
      cache.set(file, fetch(new URL('/voice/' + file + '.m4a', base))
        .then(res => {
          if (!res.ok) throw new Error('HTTP ' + res.status)
          return res.arrayBuffer()
        })
        .then(data => small.decodeAudioData(data))
        .catch(err => (console.warn('Voice not loaded.', file, err), null)))
    }
    return cache.get(file)
  }

  /** The list of lines, then every call, so that nothing is decoded once a match is on. */
  async function load() {
    const res = await fetch(new URL('/voice/lines.json', base))
    if (!res.ok) throw new Error('voice/lines.json: HTTP ' + res.status)
    manifest = await res.json()
    const wanted = []
    for (const [file, [text]] of Object.entries(manifest)) {
      const m = /^voice_(\w+?)_(\w+)_(\d)$/.exec(file)
      if (!m) files.set(plain(text), file)
      else if (m[1] !== 'striker4') wanted.push({ key: m[1] + '_' + m[2], n: +m[3], file, text })
    }
    // Before the calls are decoded: a briefing can be up while they still are. A click or a closed
    // dialog is looked at straight away, so that nothing talks on after the player has gone on.
    if (globalThis.document && !closed) {
      timer = setInterval(watch, 300)
      document.addEventListener('click', watch)
      document.addEventListener('close', watch, true)
    }
    await Promise.all(wanted.map(async line => {
      const buffer = await decode(line.file)
      if (!buffer) return
      const set = calls.get(line.key) ?? []
      set.push({ n: line.n, text: line.text, buffer })
      calls.set(line.key, set.sort((a, b) => a.n - b.n))
    }))
  }

  function start(buffer, to, amount, delay = 0) {
    const source = ctx.createBufferSource(), gain = ctx.createGain()
    source.buffer = buffer
    gain.gain.value = amount
    source.connect(gain).connect(to)
    source.start(ctx.currentTime + delay)
    return { source, gain, amount, until: ctx.currentTime + delay + buffer.duration }
  }
  function cut(voice, fade = 0.06) {
    if (!voice) return
    voice.gain.gain.setTargetAtTime(0, ctx.currentTime, fade / 3)
    voice.source.stop(ctx.currentTime + fade)
  }

  function speaker(id, side, name, line) {
    if (line === 'lamp') return 'abel'
    if (line === 'leaving') return 'soldier'
    let hash = 0
    for (const letter of String(id)) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0
    if (side === 'Company') return COMPANY[hash % COMPANY.length]
    return /^nan\b/i.test(name ?? '') ? 'striker3' : STRIKERS[hash % STRIKERS.length]
  }

  /**
   * A man calls out from where he stands. `any` means the caller writes up what is returned, so another
   * wording of the same call may be used; without it only the words already on screen are spoken.
   * Returns the words spoken, or undefined when nothing is.
   */
  function say({ id, line, side, name, at, wall = 0, any = false, shout = false, fresh = (_text) => true }) {
    const set = calls.get(speaker(id, side, name, line) + '_' + line)
    if (!set?.length || closed) return
    // A guard's shout before he shoots is the warning itself: it breaks in, at once and loud.
    const now = ctx.currentTime, urgent = shout ? 3 : URGENT[line] ?? 0
    if (call && now < call.until && urgent <= call.urgent) return
    // Never over a hit or a step that matters: wait for it, or keep quiet.
    const wait = shout ? 0 : Math.max(0, quietUntil - now)
    if (wait > 1) return
    // `fresh` leaves out what has been said lately (airtime.js).
    const open = (any ? set : set.slice(0, 1)).filter(t => fresh(t.text))
    const rest = open.filter(t => t !== call?.take)
    const take = any ? rest[Math.floor(Math.random() * rest.length)] ?? open[0] : open[0]
    if (!take) return
    cut(call)
    const spot = at ? place(at, wall) : null
    const voice = start(take.buffer, spot?.input ?? out, shout ? 1.15 : at ? 0.62 : 0.36, shout ? 0 : wait + 0.12)
    voice.source.onended = () => spot?.free()
    call = { ...voice, urgent, take }
    return take.text
  }

  /** Something that must be heard: a call in the air drops under it. */
  function quiet(seconds = 0.6) {
    const now = ctx.currentTime
    quietUntil = Math.max(quietUntil, now + seconds)
    if (!call || now >= call.until) return
    const g = call.gain.gain
    g.cancelScheduledValues?.(now)
    g.setTargetAtTime(call.amount * 0.2, now, 0.02)
    g.setTargetAtTime(call.amount, quietUntil, 0.1)
  }

  // One line after another, while `still()` holds. Lines without a recording pass in silence.
  async function read(list, still) {
    const mine = reading = { voice: null }
    for (const file of list) {
      const buffer = await decode(file)
      if (reading !== mine || closed || !still()) break
      const words = plain(manifest[file]?.[0] ?? file)
      if (!buffer || ctx.currentTime - spoken.get(words) < AGAIN) continue
      spoken.set(words, ctx.currentTime)
      mine.voice = start(buffer, out, 0.85, 0.3)
      duck(buffer.duration + 0.8)
      await new Promise(done => { mine.voice.source.onended = done })
      if (reading !== mine) break
    }
    if (reading === mine) reading = null
  }
  function stopReading() {
    cut(reading?.voice, 0.15)
    reading = null
  }

  // The telegram on the screen is read in the voice of the man who signed it: the whole letter once it
  // is opened, else the card's one sentence, if that was ever recorded.
  function watch() {
    const whole = document.querySelector('dialog.campaign[open] .telegram:not(.wire-big)')
    const open = whole && !whole.closest('[hidden]')
    const paper = open ? whole : document.querySelector('dialog.campaign[open] .wire-big')
    if (paper === page) return
    if (page) stopReading()
    page = paper
    if (!paper) return
    const list = [...paper.querySelectorAll(open ? 'p' : 'strong')]
      .map(p => files.get(plain(p.textContent)))
      .filter(Boolean)
    stopReading()
    if (list.length) read(list, () => paper.isConnected && !!paper.closest('dialog[open]') && !paper.closest('[hidden]'))
  }

  /** Monday morning: each line of the last letter as story.js types it. */
  function letter({ line, won, settled }) {
    const file = 'letter_final_' + (settled ? 'settled' : won ? 'won' : 'lost') + '_' + line
    if (!manifest[file]) return
    stopReading()
    read([file], () => true)
  }

  /** Sunday's three sentences as they go out. */
  async function broadcast({ text, cut: cutOff }) {
    if (cutOff) {
      // The set goes dead in the middle of a word: a breath of static and nothing.
      if (!wireless) return
      cut(wireless, 0.02)
      wireless = null
      const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.5), ctx.sampleRate), data = buffer.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2
      start(buffer, out, 0.09)
      return
    }
    const file = files.get(plain(text))
    if (!file) return
    const buffer = await decode(file)
    if (!buffer || closed) return
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = 1400
    band.Q.value = 0.55
    band.connect(out)
    cut(wireless)
    wireless = start(buffer, band, 0.9, 0.1)
    wireless.source.onended = () => band.disconnect()
    duck(buffer.duration + 0.5)
  }

  /** What the man beside you says about last night (remembers.js). */
  async function remember(file) {
    if (!file) return   // a line that is only read (remembers.js)
    const buffer = await decode(file)
    if (!buffer || closed) return
    cut(call)
    call = { ...start(buffer, out, 0.9, 0.05), urgent: 2 }
    duck(buffer.duration + 0.5)
  }

  /** Ahead of a Sunday match: its sentences are decoded before they are wanted. */
  function ready(prefix) {
    for (const file of Object.keys(manifest)) if (file.startsWith(prefix)) decode(file)
  }

  function dispose() {
    closed = true
    clearInterval(timer)
    globalThis.document?.removeEventListener('click', watch)
    globalThis.document?.removeEventListener('close', watch, true)
    stopReading()
  }

  return { load, say, quiet, letter, broadcast, remember, ready, stopReading, dispose }
}
