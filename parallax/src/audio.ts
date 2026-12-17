type Cue = 'tag' | 'hit' | 'clear' | 'talk' | 'advance' | 'secret' | 'jump' | 'land' | 'hurt' | 'finish' | 'ui'
type Position = { x: number; y: number; z: number }
type Voice = { attack?: number; hold?: number; pan?: number; endHz?: number; wave?: PeriodicWave }

const clamp = (value: number) => Math.max(0, Math.min(1, value))
const pitch = (note: number) => 440 * 2 ** ((note - 69) / 12)
const beat = 60 / 76

// Six beats per phrase. The low voice steps down from D while the melody hangs over the changes.
const phrases = [
  { chord: [38, 57, 62, 66], melody: [76, 0, 73, 0, 69, 0] },
  { chord: [37, 57, 61, 64], melody: [0, 71, 0, 0, 0, 0] },
  { chord: [35, 54, 59, 62], melody: [69, 0, 66, 0, 62, 64] },
  { chord: [31, 55, 59, 66], melody: [0, 0, 0, 69, 0, 0] },
  { chord: [40, 55, 62, 66], melody: [71, 0, 74, 0, 78, 0] },
  { chord: [42, 57, 61, 64], melody: [76, 0, 0, 0, 73, 0] },
  { chord: [31, 55, 59, 62], melody: [0, 69, 71, 0, 0, 66] },
  { chord: [33, 52, 57, 64], melody: [0, 62, 0, 61, 0, 0] },
]

/** No audio resources or permissions are requested until a user gesture. */
export class Soundscape {
  private mixer?: HarborMix
  private muted = false
  private unavailable = false

  unlock(): void {
    if (this.unavailable) return
    if (!this.mixer) {
      try {
        this.mixer = new HarborMix(new AudioContext({ latencyHint: 'interactive' }))
        document.addEventListener('visibilitychange', this.applyMute)
        this.applyMute()
      } catch (error) {
        this.unavailable = true
        console.warn('Audio could not start on this device.', error)
        return
      }
    }
    const ctx = this.mixer.ctx
    if (ctx.state !== 'running') {
      void ctx.resume().catch(error => console.warn('Audio is waiting for another user gesture.', error))
    }
  }

  private applyMute = () => this.mixer?.volume(this.muted || document.hidden)

  setMuted(muted: boolean): void {
    this.muted = muted
    this.applyMute()
  }

  update(dt: number, p: Position, speed: number, danger: number, paused: boolean, yaw = 0, grounded = true): void {
    if (this.mixer && !this.muted && !document.hidden) {
      this.mixer.update(dt, p, speed, clamp(danger), paused, yaw, grounded)
    }
  }

  play(name: Cue): void {
    if (this.mixer && !this.muted && !document.hidden) this.mixer.cue(name)
  }

  /** Strike a tide bell at a MIDI key number, with A4 tuned to 440 Hz. */
  note(pitch: number): void {
    if (this.mixer && !this.muted && !document.hidden) this.mixer.bell(pitch)
  }

  dispose(): void {
    const mix = this.mixer
    if (!mix) return
    document.removeEventListener('visibilitychange', this.applyMute)
    this.mixer = undefined
    void mix.ctx.close().catch(error => console.warn('Audio could not close.', error))
  }
}

class HarborMix {
  readonly ctx: AudioContext
  private readonly master: GainNode
  private readonly music: GainNode
  private readonly environment: GainNode
  private readonly fx: GainNode
  private readonly noise: AudioBuffer
  private readonly pad: PeriodicWave
  private readonly glass: PeriodicWave
  private readonly surf: GainNode
  private readonly breeze: GainNode
  private readonly washPan: StereoPannerNode
  private readonly cooldown = new Map<Cue, number>()
  private readonly nextStrike = new Float64Array(128)
  private voices = 0
  private tick = 0
  private nextBeat = 0
  private nextCall = 4
  private nextMix = 0
  private stride = 0
  private foot = 1
  private deck = false
  private finaleUntil = 0

  constructor(ctx: AudioContext) {
    this.ctx = ctx
    this.master = ctx.createGain()
    this.master.gain.value = 0
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -11
    limiter.knee.value = 8
    limiter.ratio.value = 6
    limiter.attack.value = 0.004
    limiter.release.value = 0.18
    limiter.connect(this.master).connect(ctx.destination)
    this.environment = ctx.createGain()
    this.music = ctx.createGain()
    this.fx = ctx.createGain()
    this.environment.connect(limiter)
    this.music.connect(limiter)
    this.fx.connect(limiter)

    // Two filtered reflections, offset by a dotted eighth. No unbounded feedback path.
    const send = ctx.createBiquadFilter()
    send.frequency.value = 2850
    this.music.connect(send)
    this.fx.connect(send)
    for (const side of [-1, 1]) {
      const delay = ctx.createDelay(1)
      delay.delayTime.value = side === -1 ? beat * 0.375 : beat * 0.75
      const level = ctx.createGain()
      level.gain.value = side === -1 ? 0.17 : 0.09
      const pan = ctx.createStereoPanner()
      pan.pan.value = side * 0.64
      send.connect(delay).connect(level).connect(pan).connect(limiter)
    }

    const wave = (partials: number[]) =>
      ctx.createPeriodicWave(new Float32Array(partials.length), new Float32Array(partials))
    this.pad = wave([0, 1, 0.36, 0.14, 0.09, 0.03, 0.015])
    this.glass = wave([0, 1, 0.22, 0.06, 0.13, 0.01, 0.05, 0, 0.01])
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate)
    const samples = this.noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1

    this.washPan = ctx.createStereoPanner()
    this.washPan.connect(this.environment)
    this.surf = this.air(920, 1.02, this.washPan)
    this.breeze = this.air(370, 0.77, this.environment)
  }

  volume(muted: boolean): void {
    const gain = this.master.gain
    gain.setTargetAtTime(muted ? 0 : 0.82, this.ctx.currentTime, 0.018)
  }

  private air(hz: number, rate: number, output: AudioNode): GainNode {
    const source = this.ctx.createBufferSource()
    source.buffer = this.noise
    source.loop = true
    source.playbackRate.value = rate
    const band = this.ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = hz
    band.Q.value = 0.64
    const gain = this.ctx.createGain()
    gain.gain.value = 0
    source.connect(band).connect(gain).connect(output)
    source.start()
    return gain
  }

  private voice(source: AudioScheduledSourceNode, out: AudioNode, t: number, duration: number,
    level: number, { attack = 0.008, hold = 0, pan = 0 }: Voice, filter?: BiquadFilterNode): void {
    const env = this.ctx.createGain()
    const stereo = this.ctx.createStereoPanner()
    const end = t + duration
    stereo.pan.value = pan
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(level, t + attack)
    if (hold) env.gain.setValueAtTime(level, t + attack + hold)
    env.gain.exponentialRampToValueAtTime(0.00002, end)
    if (filter) source.connect(filter)
    ;(filter ?? source).connect(env).connect(stereo).connect(out)
    this.voices++
    source.onended = () => {
      this.voices--
      source.disconnect()
      filter?.disconnect()
      env.disconnect()
      stereo.disconnect()
    }
    source.start(t)
    source.stop(end)
  }

  private tone(out: AudioNode, t: number, hz: number, duration: number, level: number, v: Voice = {}): void {
    if (this.voices >= 64) return
    const osc = this.ctx.createOscillator()
    if (v.wave) osc.setPeriodicWave(v.wave)
    osc.frequency.setValueAtTime(hz, t)
    if (v.endHz) osc.frequency.exponentialRampToValueAtTime(v.endHz, t + duration)
    this.voice(osc, out, t, duration, level, v)
  }

  private burst(out: AudioNode, t: number, hz: number, duration: number, level: number, v: Voice = {}): void {
    if (this.voices >= 64) return
    const src = this.ctx.createBufferSource()
    src.buffer = this.noise
    src.playbackRate.value = 0.92 + Math.random() * 0.16
    const band = this.ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.setValueAtTime(hz, t)
    if (v.endHz) band.frequency.exponentialRampToValueAtTime(v.endHz, t + duration)
    band.Q.value = 0.84
    this.voice(src, out, t, duration, level, v, band)
  }

  private score(t: number, danger: number): void {
    const index = Math.floor(this.tick / 6)
    const step = this.tick % 6
    const { chord, melody } = phrases[index % phrases.length]
    if (step === 0) {
      chord.forEach((note, i) => {
        this.tone(this.music, t + i * 0.034, pitch(note), beat * 9, i ? 0.032 : 0.061, {
          attack: i ? 1.45 : 0.47, hold: i ? 1.52 : 2.4, pan: [0, -0.56, 0.34, 0.6][i], wave: this.pad,
        })
      })
    }
    const cycle = Math.floor(index / phrases.length) % 3
    const note = melody[step]
    if (note && !(cycle === 1 && step > 1)) {
      this.tone(this.music, t, pitch(note), 2.7, 0.037, {
        attack: 0.04, pan: Math.sin(this.tick * 0.72) * 0.44, wave: this.glass,
      })
    }
    if (cycle === 2 && step % 2 === 1) {
      this.tone(this.music, t + beat / 2, pitch(chord[(step + 1) / 2] + 12), 1.8, 0.019, { pan: -0.5 })
    }
    if (danger > 0.08) {
      const hz = pitch(chord[0])
      this.tone(this.music, t, hz * 1.7, 0.35, 0.15 * danger, { endHz: hz * 0.72, wave: this.pad })
      this.burst(this.music, t + beat / 2, 3400, 0.13, 0.085 * danger, { pan: 0.28 })
      this.tone(this.music, t + beat * 0.75, hz * 2, 0.24, 0.055 * danger, { wave: this.glass })
    }
    this.tick++
  }

  private harborCall(t: number, sea: number, pan: number, height: number): void {
    const event = Math.random()
    if (event < 0.33) {
      // A ferry's paired horns bloom slowly in the distance.
      for (const hz of [146.8, 220.4, 295.2]) {
        this.tone(this.environment, t, hz, 3.6, 0.009 + sea * 0.016, {
          attack: 0.55, hold: 0.6, endHz: hz * 0.993, wave: this.pad, pan,
        })
      }
    } else if (event < 0.69) {
      for (const offset of [0, 0.64]) {
        this.tone(this.environment, t + offset, 1150 - 135 * offset, 0.52, 0.005 + 0.013 * sea, {
          attack: 0.12, endHz: 670, pan: pan * 0.75, wave: this.pad,
        })
      }
    } else {
      // A transit skiff passing over the elevated gardens.
      const level = 0.024 + height * 0.035
      this.burst(this.environment, t, 850, 3.3, level, { attack: 1, pan: -0.6, endHz: 260 })
      this.burst(this.environment, t + 0.65, 625, 3, level, { attack: 0.8, pan: 0.6, endHz: 190 })
      this.tone(this.environment, t, 312, 3.8, level * 0.4, { attack: 1.2, endHz: 165 })
    }
  }

  update(dt: number, p: Position, speed: number, danger: number, paused: boolean, yaw: number, grounded: boolean): void {
    const t = this.ctx.currentTime
    if (t >= this.nextMix) {
      this.nextMix = t + 0.08
      const height = clamp(p.y / 11)
      const sea = 1 - clamp((p.x + 55) / 78)
      const dx = -91 - p.x
      const dz = -65 - p.z
      const pan = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(1, Math.hypot(dx, dz))
      this.washPan.pan.setTargetAtTime(pan * 0.66, t, 0.17)
      const tide = 0.64 + 0.22 * Math.sin(t * 0.81) + 0.13 * Math.sin(t * 1.31)
      this.surf.gain.setTargetAtTime((0.006 + sea * 0.085) * tide, t, 0.35)
      this.breeze.gain.setTargetAtTime(0.035 + height * 0.044 + 0.009 * Math.sin(t * 0.42), t, 0.5)
      this.environment.gain.setTargetAtTime(paused ? 0.15 : 1 - danger * 0.46, t, 0.15)
      this.music.gain.setTargetAtTime(paused || t < this.finaleUntil ? 0.22 : 1, t, 0.23)
      if (t >= this.nextCall && !paused) {
        this.harborCall(t + 0.02, sea, pan * 0.82, height)
        this.nextCall = t + 9 + Math.random() * 11
      }
    }
    if (!paused && t + 0.12 >= this.nextBeat) {
      // Rejoin on the current phrase without replaying missed beats after a suspended tab.
      this.nextBeat = Math.max(this.nextBeat, t + 0.006)
      this.score(this.nextBeat, danger)
      this.nextBeat += beat
    }
    this.deck = p.x < -43 || p.y > 2
    if (!grounded || paused || speed < 0.6) {
      this.stride = 0
      return
    }
    this.stride += speed * Math.min(dt, 0.1)
    if (this.stride >= 1.22 + 0.12 * speed) {
      this.stride = 0
      this.foot *= -1
      const pan = this.foot * 0.16
      const strength = 0.46 + 0.54 * clamp(speed / 8)
      const hz = (this.deck ? 183 : 119) + 12 * Math.random()
      this.tone(this.environment, t, hz, 0.21, 0.10 * strength, { endHz: hz * 0.43, pan, wave: this.pad })
      this.burst(this.environment, t + 0.015, this.deck ? 1660 : 970, 0.22, 0.12 * strength, { pan, endHz: 360 })
    }
  }

  bell(midi: number): void {
    if (!Number.isInteger(midi) || midi < 0 || midi > 127) return
    const t = this.ctx.currentTime
    // Allow chords, reject duplicate contacts, and leave voices free for movement and cues.
    if (t < this.nextStrike[midi] || this.voices > 44) return
    this.nextStrike[midi] = t + 0.08
    const hz = pitch(midi)
    const pan = (clamp((midi - 55) / 28) - 0.5) * 0.66
    const nyquist = this.ctx.sampleRate * 0.5
    if (hz >= nyquist) return
    this.tone(this.fx, t, hz, 3.4, 0.145, { attack: 0.005, hold: 0.06, pan })
    // A slightly stretched octave rings behind two short metallic modes of the shell.
    if (hz * 2.007 < nyquist) this.tone(this.fx, t + 0.002, hz * 2.007, 2.1, 0.069, { pan: pan - 0.16 })
    if (hz * 2.73 < nyquist) this.tone(this.fx, t, hz * 2.73, 0.78, 0.034, { attack: 0.002, pan: pan + 0.19 })
    if (hz * 4.11 < nyquist) this.tone(this.fx, t, hz * 4.11, 0.32, 0.019, { attack: 0.002, pan })
  }

  cue(name: Cue): void {
    const t = this.ctx.currentTime
    if ((this.cooldown.get(name) ?? -1) > t) return
    this.cooldown.set(name, t + (name === 'finish' ? 4 : 0.05))
    const out = this.fx
    const chime = (notes: number[], spacing: number, length: number, level: number) => {
      notes.forEach((note, i) => this.tone(out, t + spacing * i, pitch(note), length, level, {
        wave: this.glass, attack: 0.012, pan: i % 2 ? 0.24 : -0.24,
      }))
    }
    switch (name) {
      case 'tag':
        this.tone(out, t, 630, 0.19, 0.128, { endHz: 168, wave: this.pad, pan: 0.12 })
        this.tone(out, t + 0.015, 975, 0.25, 0.054, { endHz: 585, pan: -0.08 })
        this.burst(out, t, 3250, 0.12, 0.135, { endHz: 1400 })
        break
      case 'hit':
        this.tone(out, t, 168, 0.22, 0.14, { endHz: 67, wave: this.pad })
        chime([81, 88], 0.042, 0.29, 0.072)
        break
      case 'clear':
        chime([62, 69, 74, 78], 0.095, 1.52, 0.082)
        break
      case 'talk':
        chime([66, 69], 0.064, 0.46, 0.066)
        break
      case 'advance':
        chime([57, 64, 69], 0.105, 1.12, 0.077)
        break
      case 'secret':
        chime([71, 74, 81, 85, 90], 0.12, 2, 0.067)
        break
      case 'jump':
        this.burst(out, t, 330, 0.47, 0.18, { attack: 0.047, endHz: 1630 })
        this.tone(out, t, 128, 0.31, 0.067, { endHz: 274 })
        break
      case 'land':
        this.tone(out, t, this.deck ? 173 : 116, 0.34, 0.17, { endHz: 46, wave: this.pad })
        this.burst(out, t, this.deck ? 1700 : 860, 0.36, 0.23, { endHz: 250 })
        break
      case 'hurt':
        this.burst(out, t, 1380, 0.42, 0.25, { endHz: 190 })
        for (const hz of [182, 194]) this.tone(out, t, hz, 0.55, 0.118, { endHz: hz / 2.5, wave: this.pad })
        break
      case 'finish':
        this.finaleUntil = t + 6
        this.nextMix = t
        chime([50, 57, 64, 66, 69, 74, 81], 0.22, 3.8, 0.092)
        for (const note of [38, 54, 57, 64]) {
          this.tone(out, t + 0.36, pitch(note), 6.6, 0.066, { attack: 1.3, hold: 1.3, wave: this.pad })
        }
        break
      case 'ui':
        chime([76], 0, 0.18, 0.058)
        break
    }
  }
}
