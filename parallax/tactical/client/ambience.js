import {createFlypastAudio} from './flypast-audio.js'

// Original room tone and score. Two independent mono loops keep the stereo field
// moving without synthesizing samples in the render loop.
const RATE = 16000
const TAU = 2 * Math.PI
const pitch = midi => 440 * 2 ** ((midi - 69) / 12)
const beat = 60 / 84

export function renderBed(id, side) {
  const rain=id==='ridge'||id===true
  let seed = side < 0 ? 75049 : 46919
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  const data = new Float32Array(RATE * (side < 0 ? 5.75 : 7.25))
  let low = 0, middle = 0, high = 0, drop = 0, phase = 0, resonance = 0
  const motor = TAU * (65.4 + side * 0.18)
  for (let i = 0; i < data.length; i++) {
    const t = i / RATE
    const white = random() * 2 - 1
    low += 0.024 * (white - low)
    middle += 0.145 * (white - middle)
    high += 0.68 * (white - high)
    const edge = Math.min(1, i / 1400, (data.length - 1 - i) / 1400)
    const swell = 0.84 + 0.13 * Math.sin(2.6 * t) + 0.09 * Math.sin(4.32 * t)
    if(id==='quad'){
      const gust=.76+.11*Math.sin(1.4*t+side*.3)+.16*Math.sin(2.31*t)
      data[i]=edge*gust*(.86*low+.56*middle+.083*(high-low))
    }else if(id==='bay'){
      const wash=.56+.16*Math.sin(1.04*t)+.25*Math.sin(2.5*t+side*.57)
      data[i]=edge*(wash*(.73*middle-.25*low+.21*high)+1.14*low)
    }else if (rain) {
      // Water striking the canopy has a short, pitched tail above the road spray.
      if (random() < 34 / RATE) {
        drop = 0.08 + 0.26 * random()
        resonance = TAU * (650 + 1850 * random()) / RATE
        phase = 0
      }
      phase += resonance
      drop *= 0.992
      data[i] = edge * (swell * (0.52 * high + 0.4 * middle - 0.58 * low) + drop * Math.sin(phase))
    } else {
      // Twin deck turbines beat against each other behind the ventilation ducts.
      const rotor = 0.14 * Math.sin(motor * t) + 0.073 * Math.sin(motor * 1.501 * t + side)
      const blades = Math.sin(7 * motor * t) * (0.018 + 0.012 * Math.cos(21 * t))
      data[i] = edge * (rotor + blades + swell * (0.85 * low + 0.66 * middle + 0.07 * high))
    }
  }
  return data
}

// A suspended C-minor progression. Each row holds a chord and two answering notes.
const bars = [
  [36, 55, 60, 62, 75, 74], [32, 51, 55, 60, 67, 0],
  [39, 55, 58, 65, 70, 74], [34, 53, 60, 62, 0, 0],
  [36, 55, 58, 63, 67, 72], [41, 56, 60, 67, 68, 67],
  [32, 55, 58, 63, 70, 0], [31, 50, 55, 62, 65, 62]
]

const accents = {
  start: [36, 43], link: [36, 55, 60], unlink: [48, 43, 36],
  kill: [48], eliminated: [36, 31], win: [36, 43, 52, 60], loss: [36, 34, 31]
}

export function createAmbience(ctx, output, id) {
  const rain=id==='ridge'
  const weather = ctx.createGain()
  const score = ctx.createGain()
  weather.gain.value = score.gain.value = 0
  weather.connect(output)
  score.connect(output)
  weather.gain.setTargetAtTime(0.04, ctx.currentTime, 0.6)
  const color = ctx.createPeriodicWave(new Float32Array(7), new Float32Array([0, 1, 0.36, 0.13, 0.085, 0.024, 0.019]))
  let bed
  for (const side of [-1, 1]) {
    const samples = renderBed(id, side)
    bed = ctx.createBuffer(1, samples.length, RATE)
    bed.getChannelData(0).set(samples)
    const loop = ctx.createBufferSource()
    loop.buffer = bed
    loop.loop = true
    const pan = ctx.createStereoPanner()
    pan.pan.value = side * 0.78
    loop.connect(pan).connect(weather)
    loop.start(ctx.currentTime, side < 0 ? 0.1 : 2.8)
  }

  const engine=id==='cape'?createFlypastAudio(ctx,output,bed):null
  let active = 0
  let phase = ''
  let urgent = false
  let nextEvent = ctx.currentTime + 6 + 4 * Math.random()
  let nextNote = 0, step = 0, direction = 1
  const cooldown = new Map()

  function voice(bus, at, midi, level, pan, attack, hold, release, bend = 1) {
    if (active >= 24) return
    const osc = ctx.createOscillator()
    osc.setPeriodicWave(color)
    const hz = pitch(midi)
    osc.frequency.setValueAtTime(hz * bend, at)
    if (bend !== 1) osc.frequency.exponentialRampToValueAtTime(hz, at + 0.11)
    const gain = ctx.createGain()
    const end = at + attack + hold + release
    gain.gain.setValueAtTime(0, at)
    gain.gain.linearRampToValueAtTime(level, at + attack)
    gain.gain.setValueAtTime(level, at + attack + hold)
    gain.gain.exponentialRampToValueAtTime(0.00001, end)
    const pos = ctx.createStereoPanner()
    pos.pan.value = pan
    osc.connect(gain).connect(pos).connect(bus)
    active++
    osc.onended = () => {
      active--
      osc.disconnect()
      gain.disconnect()
      pos.disconnect()
    }
    osc.start(at)
    osc.stop(end)
  }

  function passing(t) {
    const source = ctx.createBufferSource()
    const filter = ctx.createBiquadFilter()
    const pos = ctx.createStereoPanner()
    const gain = ctx.createGain()
    source.buffer = bed
    source.loop = true
    direction *= -1
    // Swell through the frame with a Doppler drop, or roll slowly over the district.
    const duration = rain ? 6.1 : 4.7
    source.playbackRate.setValueAtTime(rain ? 0.76 : 2.12, t)
    source.playbackRate.exponentialRampToValueAtTime(rain ? 0.38 : 1.65, t + 1.8)
    source.playbackRate.exponentialRampToValueAtTime(rain ? 0.29 : 0.91, t + 2.6)
    filter.frequency.value = rain ? 116 : 1150
    filter.Q.value = rain ? 1.7 : 0.65
    pos.pan.setValueAtTime(direction * (rain ? 0.38 : 0.92), t)
    pos.pan.linearRampToValueAtTime(-direction * (rain ? 0.22 : 0.92), t + duration)
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(rain ? 4 : 1.8, t + (rain ? 0.77 : 2.04))
    if (rain) {
      gain.gain.linearRampToValueAtTime(1.8, t + 1.22)
      gain.gain.linearRampToValueAtTime(3.4, t + 1.88)
    }
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration)
    source.connect(filter).connect(gain).connect(pos).connect(weather)
    source.onended = () => {
      source.disconnect()
      filter.disconnect()
      gain.disconnect()
      pos.disconnect()
    }
    source.start(t)
    source.stop(t + duration)
  }

  function update(nextPhase, device, flypast = null) {
    engine?.(nextPhase==='buy'?flypast:null)
    const now = ctx.currentTime
    const critical = nextPhase === 'live' && device?.remaining > 0
    const menu = nextPhase === 'menu'
    const playing = menu || nextPhase === 'buy'
    if (phase !== nextPhase || critical !== urgent) {
      weather.gain.setTargetAtTime(menu ? 0.065 : critical ? 0.019 : 0.035, now, 0.32)
      score.gain.setTargetAtTime(menu ? 1 : playing ? 0.26 : 0, now, playing ? 0.6 : 0.08)
      if (playing && phase !== 'menu' && phase !== 'buy') {
        nextNote = now
        step = Math.ceil(step / 8) * 8
      }
      phase = nextPhase
      urgent = critical
    }
    if ((rain||engine) && !critical && now >= nextEvent) {
      passing(now)
      nextEvent = now + 23 + 19 * Math.random()
    }
    if (!playing || now + 0.1 < nextNote) return
    // Skip a stale interval rather than scheduling a backlog after the tab resumes.
    const at = Math.max(nextNote, now + 0.005)
    const row = bars[Math.floor(step / 8) % bars.length]
    const index = step % 8
    if (index === 0) {
      for (let i = 0; i < 4; i++) {
        voice(score, at + i * 0.036, row[i], i ? 0.029 : 0.067, [0, -0.51, 0.23, 0.48][i],
          i ? 1.24 : 0.6, i ? 2.93 : 3.76, 3.96)
      }
    } else if (index === 2 || index === 5) {
      const note = row[index === 2 ? 4 : 5]
      if (note) {
        voice(score, at, note, 0.03, direction * 0.35, 0.048, 0.062, 2.82)
        voice(score, at + 0.54, note - 12, 0.013, direction * -0.46, 0.18, 0.05, 2.66)
      }
    }
    step++
    nextNote = at + beat
  }

  function accent(name) {
    if (!Object.hasOwn(accents, name)) return
    const t = ctx.currentTime
    if (t < (cooldown.get(name) || 0)) return
    cooldown.set(name, t + 0.28)
    const result = name === 'win' || name === 'loss'
    accents[name].forEach((midi, i) => {
      voice(output, t + i * 0.138, midi, i ? 0.063 : 0.119, i ? (i % 2 ? -0.26 : 0.26) : 0,
        0.011, result ? 0.32 : 0.055, result ? 2.64 : 0.78, i ? 1 : 1.8)
    })
  }

  return { update, accent }
}
