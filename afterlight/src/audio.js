// Score, open water, copper-roof rain, and the hydraulic plant. Each stem is
// an independently repeating loop so the field recording never restarts on cut.
// Director wiring: sound.music(false|true) drops and returns the score, rain stays (silences after a
// line). sound.knock(count, {soft}) knocks 0.45 s apart. sound.heartbeat(hz) is safe to call every
// frame of a timed choice; it beats when due and stops when you stop calling. See film/beats.js.
const MIX = {
  title:   [0.82, 0.27, 0.17, 0.03],
  rain:    [0.64, 0.37, 0.43, 0.03],
  warm:    [0.77, 0.16, 0.16, 0.04],
  machine: [0.65, 0.11, 0.08, 0.48],
  tension: [0.70, 0.15, 0.22, 0.22],
  storm:   [0.74, 0.47, 0.63, 0.17],
  hush:    [0.68, 0.14, 0.05, 0.01],
  dawn:    [0.84, 0.34, 0.02, 0.00],
  grief:   [0.74, 0.19, 0.11, 0.00],
};
const FIELD = ['tide', 'rain', 'pump'];
const FADE = 2.2;
const DUCK = { level: .36, attack: .045, hold: .15, release: .35 };
const FOLEY = {
  horn: .72, lantern: .79, radio: .58, phone: .62, door: .75, splash: .71,
  bell: .65, rotate: .56, buoy: .59, thunder: .69, brass: .61,
};
const COOLDOWN = { bell: .11, rotate: .14, buoy: .22, thunder: 4.8, brass: .16 };
// Gain and rate at the current helm setting. Idle keeps the diesel turning,
// while the white water builds much more slowly during initial acceleration.
const VOYAGE = {
  diesel: speed => [.245 + .285 * Math.sqrt(speed), .72 + .7 * speed],
  wind: speed => [.026 + .266 * speed, .89 + .24 * speed],
  wake: speed => [.43 * speed ** 1.35, .81 + .32 * speed],
};

// [start in seconds, MIDI pitch, peak gain, decay in seconds, pan, end pitch]
// These are deliberately in the same register and key as the score. A tiny
// upper, inharmonic partial on the longer notes gives the lantern its voice.
const CUES = {
  hover:   [[0, 86, .018, .105, .09, 83]],
  advance: [[0, 61, .023, .072, -.09, 49], [.012, 81, .009, .08, .1, 77]],
  select:  [[0, 57, .045, .18, -.07], [.048, 74, .039, .46, .12]],
  reveal:  [[0, 69, .052, .8, -.2], [.13, 76, .042, 1.4, .16], [.35, 86, .032, 1.8, .25]],
  warning: [[0, 45, .072, .38, 0], [.08, 57, .043, .42, -.1], [.27, 57, .034, .35, .1]],
  timeout: [[0, 50, .083, .91, -.1, 38], [.09, 63, .035, .78, .13, 57]],
  open:    [[0, 57, .041, .27, -.18], [.063, 64, .024, .38, .11]],
  close:   [[0, 64, .027, .18, .1], [.054, 57, .04, .22, -.13]],
  end:     [[0, 50, .071, 3.1, 0], [.06, 57, .04, 3.4, -.23], [.3, 76, .046, 2.7, .2],
            [.75, 69, .042, 2.7, -.16], [1.32, 74, .045, 3.6, .1]],
};

function ramp(param, level, now, length) {
  // cancelAndHold avoids discontinuities when a second cut interrupts a fade.
  if (typeof param.cancelAndHoldAtTime === 'function') {
    param.cancelAndHoldAtTime(now);
  } else {
    const current = param.value;
    param.cancelScheduledValues(now);
    param.setValueAtTime(current, now);
  }
  param.linearRampToValueAtTime(level, now + length);
}

function pitch(midi) {
  return 440 * 2 ** ((midi - 69) / 12);
}

// A short strip of paper texture. A fixed sample rate keeps the two smoothing
// filters' cutoffs the same on every device. Small irregular catches in the
// grain break up the continuous hiss as the nib crosses the fibres.
function paperTexture(ctx) {
  const buffer = ctx.createBuffer(1, 8640, 24000);
  const pcm = buffer.getChannelData(0);
  let fine = 0, drag = 0, grain = 0, pressure = 0;
  for (let i = 0; i < pcm.length; i++) {
    const noise = Math.random() * 2 - 1;
    fine += .54 * (noise - fine);
    drag += .22 * (fine - drag);
    if (i % 48 === 0) grain = Math.random() ** 2;
    pressure += .08 * (grain - pressure);
    pcm[i] = (fine - drag) * (.27 + .62 * pressure);
  }
  return buffer;
}

/** Call start from a pointer or keyboard gesture. Settings may be applied first. */
export class Soundscape {
  #ctx;
  #master;
  #bed;
  #speaking = false;
  #echo;
  #paused = false;
  #pauseTimer;
  #volume = .75;
  #mood = 'title';
  #fields = new Map();
  #effects = new Map();
  #lastEffect = new Map();
  #variation = 0;
  #speed = null;
  #vessel;
  #motors = new Map();
  #positions = new Map();
  #loading;
  #score;
  #outgoing;
  #lastHover = -1;
  #paper;
  #inkUntil = 0;
  #noMusic = false;
  #nextBeat = 0;

  async start() {
    if (!globalThis.AudioContext) return false;
    try {
      if (!this.#ctx) {
        const ctx = this.#ctx = new AudioContext({ latencyHint: 'interactive' });
        this.#master = ctx.createGain();
        this.#master.gain.value = this.#paused ? 0 : this.#volume;
        this.#master.connect(ctx.destination);
        // All recorded stems and physical effects share the dialogue duck.
        // Quiet interface tones and their echo stay at the user's level.
        this.#bed = ctx.createGain();
        this.#bed.gain.value = this.#speaking ? DUCK.level : 1;
        this.#bed.connect(this.#master);
        // A single, dark reflection at the far wall, shared by all brass cues.
        this.#echo = ctx.createDelay(.5);
        this.#echo.delayTime.value = .143;
        const shade = ctx.createBiquadFilter();
        shade.frequency.value = 1700;
        const wet = ctx.createGain();
        wet.gain.value = .18;
        this.#echo.connect(shade).connect(wet).connect(this.#master);
        this.#loadField();
        this.#loadEffects();
        this.#changeScore();
        if (this.#speed !== null) this.#loadVoyage();
      }
      if (!this.#paused && this.#ctx.state !== 'running') await this.#ctx.resume();
      return this.#ctx.state === 'running';
    } catch (error) {
      console.warn('Afterlight could not start audio.', error);
      return false;
    }
  }

  setVolume(volume) {
    if (!Number.isFinite(volume)) throw new TypeError('Audio volume must be a finite number.');
    this.#volume = Math.min(1, Math.max(0, volume));
    if (this.#ctx && !this.#paused) {
      ramp(this.#master.gain, this.#volume, this.#ctx.currentTime, .05);
    }
  }

  /** @param {boolean} speaking Whether a spoken line is audible. */
  setSpeaking(speaking) {
    if (speaking === this.#speaking) return;
    this.#speaking = speaking;
    if (!this.#bed) return;
    const gain = this.#bed.gain;
    const now = this.#ctx.currentTime;
    if (speaking) {
      ramp(gain, DUCK.level, now, DUCK.attack);
    } else {
      // Let a short line's attack finish. Use the audio clock for the hold
      // so the next speaker can cancel the entire release, even on pause.
      const release = now + DUCK.hold;
      gain.setValueAtTime(DUCK.level, release);
      gain.linearRampToValueAtTime(1, release + DUCK.release);
    }
  }

  setPaused(paused) {
    if (this.#paused === paused) return;
    this.#paused = paused;
    if (!this.#ctx) return;
    clearTimeout(this.#pauseTimer);
    const ctx = this.#ctx;
    if (paused) {
      ramp(this.#master.gain, 0, ctx.currentTime, .14);
      this.#pauseTimer = setTimeout(() => {
        ctx.suspend().catch(error => console.warn('Could not suspend audio.', error));
      }, 180);
    } else {
      ctx.resume().catch(error => console.warn('Could not resume audio.', error));
      ramp(this.#master.gain, this.#volume, ctx.currentTime, .24);
    }
  }

  scene(mood) {
    if (!Object.hasOwn(MIX, mood)) throw new RangeError('Unknown score mood: ' + mood);
    this.#mood = mood;
    if (!this.#ctx) return;
    for (const [index, stem] of this.#fields) {
      ramp(stem.gain.gain, MIX[mood][index + 1], this.#ctx.currentTime, FADE);
    }
    this.#changeScore();
  }

  music(on) {
    this.#noMusic = !on;
    if (this.#score) ramp(this.#score.gain.gain, on ? MIX[this.#score.name][0] : 0, this.#ctx.currentTime, .6);
  }

  knock(count = 1, { soft = false } = {}) {
    if (!this.#ctx || this.#paused || this.#volume === 0) return;
    const level = soft ? .2 : .5;
    for (let i = 0; i < count; i++) {
      const at = this.#ctx.currentTime + i * .45;
      this.#thud(at, 190, 90, level, .12);
      // the knuckle on top of the wood; a knock down the line has little of it
      this.#thud(at, 640, 420, level * (soft ? .1 : .3), .035, 'triangle');
    }
  }

  heartbeat(hz) {
    const ctx = this.#ctx;
    if (!(hz > 0) || !ctx || this.#paused || this.#volume === 0 || ctx.currentTime < this.#nextBeat) return;
    this.#nextBeat = ctx.currentTime + 1 / Math.min(hz, 2.9);
    this.#thud(ctx.currentTime, 72, 44, .45, .15, 'triangle');
    this.#thud(ctx.currentTime + .16, 62, 40, .28, .13, 'triangle');
  }

  #thud(at, from, to, level, decay, type = 'sine') {
    const tone = this.#ctx.createOscillator();
    const gain = this.#ctx.createGain();
    tone.type = type;
    tone.frequency.setValueAtTime(from, at);
    tone.frequency.exponentialRampToValueAtTime(to, at + decay);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + .004);
    gain.gain.exponentialRampToValueAtTime(.00001, at + decay);
    tone.connect(gain).connect(this.#bed);
    tone.start(at);
    tone.stop(at + decay + .01);
    tone.onended = () => {
      tone.disconnect();
      gain.disconnect();
    };
  }

  /** A normalized speed of zero idles. Pass null on leaving the ferry. */
  voyage(speed) {
    if (speed !== null && !Number.isFinite(speed)) throw new TypeError('Ferry speed must be a number or null.');
    const next = speed === null ? null : Math.round(Math.min(1, Math.max(0, speed)) * 100) / 100;
    if (next === this.#speed) return;
    this.#speed = next;
    if (!this.#ctx) return;
    const now = this.#ctx.currentTime;
    if (next === null) {
      this.#vessel?.abort();
      this.#vessel = undefined;
      for (const { source, gain } of this.#motors.values()) {
        if (this.#paused || this.#ctx.state === 'suspended') {
          // A suspended audio clock cannot finish a scheduled fade on its own.
          source.stop(now);
          source.disconnect();
          gain.disconnect();
        } else {
          ramp(gain.gain, 0, now, .56);
          source.stop(now + .59);
        }
      }
      this.#motors.clear();
    } else if (!this.#vessel) {
      this.#loadVoyage();
    } else {
      for (const [name, stem] of this.#motors) {
        const [level, rate] = VOYAGE[name](next);
        ramp(stem.gain.gain, level, now, .31);
        ramp(stem.source.playbackRate, rate, now, .24);
      }
    }
  }

  #loadVoyage() {
    const controller = this.#vessel = new AbortController();
    Object.entries(VOYAGE).forEach(async ([name, mix]) => {
      try {
        const data = await this.#decode('voyage/' + name, controller.signal);
        // A player can leave while a decoder is still running after fetch.
        if (controller.signal.aborted) return;
        const [level, rate] = mix(this.#speed);
        this.#motors.set(name, this.#loop(data, level, 0, .52, rate));
      } catch (error) {
        if (!controller.signal.aborted) console.warn('Could not load ferry ' + name + '.', error);
      }
    });
  }

  async #decode(track, signal = undefined) {
    const url = new URL('../assets/audio/' + track + '.m4a', import.meta.url);
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(track + ' failed to load (HTTP ' + response.status + ')');
    return this.#ctx.decodeAudioData(await response.arrayBuffer());
  }

  #loop(buffer, level, offset, fade, rate = 1) {
    // AAC decoders can leave a small DC step at a wrap. Bring the two endpoints
    // to their midpoint over 64 samples, keeping sustained notes at full level.
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      const pcm = buffer.getChannelData(channel);
      const last = pcm.length - 1;
      const jump = pcm[0] - pcm[last];
      for (let i = 0; i < 64; i++) {
        const correction = jump * .25 * (1 + Math.cos(Math.PI * i / 64));
        pcm[i] -= correction;
        pcm[last - i] += correction;
      }
    }
    const ctx = this.#ctx;
    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = rate;
    source.connect(gain).connect(this.#bed);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(level, now + fade);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
    source.start(now, offset);
    return { source, gain, started: now - offset };
  }

  #loadField() {
    FIELD.forEach(async (name, index) => {
      try {
        const data = await this.#decode('field/' + name);
        this.#fields.set(index, this.#loop(data, MIX[this.#mood][index + 1], 0, 1.4));
      } catch (error) {
        console.warn('Could not load ' + name + ' ambience.', error);
      }
    });
  }

  #loadEffects() {
    for (const name of Object.keys(FOLEY)) {
      // Schedule sounds triggered by the unlocking gesture as soon as decoded.
      const effect = this.#decode('foley/' + name).catch(error => {
        console.warn('Could not load ' + name + ' effect.', error);
        return null;
      });
      this.#effects.set(name, effect);
    }
  }

  async #foley(name) {
    const ctx = this.#ctx;
    const data = await this.#effects.get(name);
    if (!data || this.#paused || this.#volume === 0) return;
    // Replay and retuning can restart speech immediately. Let the current
    // burst of static finish before starting another one underneath it.
    const cooldown = name === 'radio' ? data.duration : COOLDOWN[name];
    if (cooldown) {
      const now = ctx.currentTime;
      if (now < (this.#lastEffect.get(name) ?? -Infinity) + cooldown) return;
      this.#lastEffect.set(name, now);
    }
    const source = ctx.createBufferSource();
    source.buffer = data;
    if (name === 'brass' || name === 'rotate') {
      // Alternate the pressure on successive strokes of the same mechanism.
      source.playbackRate.value = [1, .968, 1.021, .986][this.#variation++ % 4];
    }
    const gain = ctx.createGain();
    gain.gain.value = FOLEY[name];
    source.connect(gain).connect(this.#bed);
    source.start();
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
  }

  async #changeScore() {
    const mood = this.#mood;
    if (this.#loading?.name === mood) return;
    this.#loading?.controller.abort();
    this.#loading = undefined;
    if (this.#score?.name === mood) return;
    const controller = new AbortController();
    this.#loading = { name: mood, controller };
    try {
      const data = await this.#decode('score/' + mood, controller.signal);
      if (controller.signal.aborted) return;
      const now = this.#ctx.currentTime;
      const previous = this.#score;
      if (previous) {
        // Bound retained PCM even when the player skips through several scenes.
        if (this.#outgoing) {
          const tail = this.#outgoing;
          ramp(tail.gain.gain, 0, now, .09);
          tail.source.stop(now + .12);
        }
        this.#positions.set(previous.name, (now - previous.started + FADE * .5) % previous.source.buffer.duration);
        ramp(previous.gain.gain, 0, now, FADE);
        previous.source.stop(now + FADE + .05);
        this.#outgoing = previous;
        previous.source.addEventListener('ended', () => {
          if (this.#outgoing === previous) this.#outgoing = undefined;
        }, { once: true });
      }
      const offset = this.#positions.get(mood) || 0;
      this.#score = { name: mood, ...this.#loop(data, this.#noMusic ? 0 : MIX[mood][0], offset, previous ? FADE : .64) };
    } catch (error) {
      if (!controller.signal.aborted) console.warn('Could not load score ' + mood + '.', error);
    } finally {
      if (this.#loading?.controller === controller) this.#loading = undefined;
    }
  }

  #ink() {
    const ctx = this.#ctx;
    const now = ctx.currentTime;
    if (ctx.state !== 'running' || now < this.#inkUntil) return;
    const paper = this.#paper ??= paperTexture(ctx);
    const source = ctx.createBufferSource();
    source.buffer = paper;
    const rate = source.playbackRate.value = .93 + Math.random() * .14;
    const length = .102;
    const end = now + length / rate;
    const peak = .075 + Math.random() * .03;
    const gain = ctx.createGain();
    // First contact, a little skip, then the pen lifts clear of the page.
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(peak, now + .006);
    gain.gain.linearRampToValueAtTime(peak * .45, now + .031);
    gain.gain.linearRampToValueAtTime(peak * .78, now + .047);
    gain.gain.linearRampToValueAtTime(0, end);
    source.connect(gain).connect(this.#bed);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
    source.start(now, Math.random() * (paper.duration - length), length);
    this.#inkUntil = end;
  }

  cue(name) {
    const physical = Object.hasOwn(FOLEY, name);
    if (name !== 'ink' && !physical && !Object.hasOwn(CUES, name)) throw new RangeError('Unknown sound cue: ' + name);
    const ctx = this.#ctx;
    if (!ctx || this.#paused || this.#volume === 0) return;
    if (name === 'ink') return this.#ink();
    if (physical) return this.#foley(name);
    const now = ctx.currentTime;
    if (name === 'hover') {
      if (now - this.#lastHover < .105) return;
      this.#lastHover = now;
    }
    for (const [when, note, level, decay, pan, end = note] of CUES[name]) {
      const begin = now + when;
      const panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      panner.connect(this.#master);
      panner.connect(this.#echo);
      const partials = decay > .4 ? [1, 2.012, 3.72] : [1, 2.012];
      for (const [index, ratio] of partials.entries()) {
        const tone = ctx.createOscillator();
        const gain = ctx.createGain();
        const finish = begin + decay / (1 + index * .67);
        tone.frequency.setValueAtTime(pitch(note) * ratio, begin);
        tone.frequency.exponentialRampToValueAtTime(pitch(end) * ratio, finish);
        gain.gain.setValueAtTime(0, begin);
        gain.gain.linearRampToValueAtTime(level * [1, .19, .055][index], begin + .009);
        gain.gain.exponentialRampToValueAtTime(.00001, finish);
        tone.connect(gain).connect(panner);
        tone.start(begin);
        tone.stop(finish + .01);
        tone.onended = () => {
          tone.disconnect();
          gain.disconnect();
          if (index === 0) panner.disconnect();
        };
      }
    }
  }
}
