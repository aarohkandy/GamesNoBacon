// Score, the hydraulic plant, foley and cues. Rain, water, rooms and footsteps are space/space.js.
// Director wiring: sound.story(node, line) sets the score for a story line, sound.scene(mood) for the
// title; sound.place(film.place) sets the room; sound.feet(camera, position, dt) is Mara's walk.
// sound.setLevel('ambience'|'music'|'effects', 0..1) are the player's sliders.
// sound.music(false|true) drops and returns the score, rain stays (silences after a
// line). sound.knock(count, {soft}) knocks 0.45 s apart. sound.heartbeat(hz) is safe to call every
// frame of a timed choice; it beats when due and stops when you stop calling. See film/beats.js.
import { createSpace } from './space/space.js';

// [score level, hydraulic plant level]
const MIX = {
  title:   [1.85, 0.03], // no voices over it: this loud to sit with play
  rain:    [0.64, 0.03],
  warm:    [0.77, 0.04],
  machine: [0.65, 0.48],
  tension: [0.70, 0.22],
  storm:   [0.74, 0.17],
  hush:    [0.68, 0.01],
  oda:     [0.72, 0.00],
  dawn:    [0.84, 0.00],
  grief:   [0.74, 0.00],
};
// An ending told in one of these moods has no music.
const UNSCORED = ['grief', 'rain', 'storm', 'tension'];
// space.js's own ambience default, so a slider at full is the mix as made.
const SPACE_AMBIENCE = .7;
const FADE = 2.2;
// Rain on the roof and a low room, always running under every scene, ending, card and black. No music, hold or
// hush takes it down; the volume and ambience sliders do. [space.js bed, level, low-pass Hz]
const FLOOR = [['rain_roof', .16, 3000], ['wind_howl', .18, 400]];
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
  // Pin the present value first. cancelAndHoldAtTime leaves a settled param with no anchor, and the next ramp
  // is then drawn from an old event: the whole change lands in one sample (the dialogue duck did).
  const current = param.value;
  param.cancelScheduledValues(now);
  param.setValueAtTime(current, now);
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

const rainLevel = k => k < 0 ? 1 - 1.6 * k : 1 - .92 * k;

// field/pump is one thump 17 times over, evenly. Move each a little (0.15 s, 3 dB at most) so that it labours
// instead of ticking. The joins fall in the quiet between thumps; the first is left alone, so the loop still closes.
function uneven(buffer, thumps = 17) {
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const pcm = buffer.getChannelData(channel);
    const was = pcm.slice(), length = pcm.length, period = length / thumps, join = .03;
    const spread = (n, step) => ((n * step + 8) % thumps) / (thumps - 1) - .5;
    const at = (n, i) => was[(i - Math.round(.16 * period * spread(n, 7)) + length) % length] * 2 ** spread(n, 5);
    for (let i = 0; i < length; i++) {
      const u = i / period + .5, k = Math.floor(u), n = k % thumps, into = u - k;
      const near = into < join ? -1 : into > 1 - join ? 1 : 0;
      if (!near) { pcm[i] = at(n, i); continue; }
      const mix = (.5 - (near < 0 ? into : 1 - into) / join / 2) * Math.PI / 2;
      pcm[i] = at(n, i) * Math.cos(mix) + at((n + near + thumps) % thumps, i) * Math.sin(mix);
    }
  }
  return buffer;
}

// Water in a live lamp: hiss, sharp little arcs and the mains under them.
function crackle(ctx) {
  const buffer = ctx.createBuffer(1, 19200, 24000);
  const pcm = buffer.getChannelData(0);
  for (let i = 0; i < pcm.length; i++) {
    pcm[i] = (Math.random() * 2 - 1) * (Math.random() < .015 ? 1 : .22) + Math.sign(Math.sin(i / 24000 * Math.PI * 200)) * .09;
  }
  return buffer;
}

/** Call start from a pointer or keyboard gesture. Settings may be applied first. */
export class Soundscape {
  #ctx;
  #master;
  #bed;
  #rain; // what space.js plays (rain, room, stray sounds): hush() takes it down, never a slider
  #hushed = 0;
  #speaking = false;
  #echo;
  #paused = false;
  #pauseTimer;
  #volume = .75;
  #mood = 'title';
  #silent = false;
  #place = 'quay';
  #feet;
  #levels = { ambience: 1, music: 1, effects: 1 };
  #buses = {};
  #pump;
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
  #crackle;
  #inkUntil = 0;
  #noMusic = false;
  #nextBeat = 0;
  /** space.js, once audio has started. */
  space;

  /** For what must be set on the audio clock ahead of a stall (clock-radio.js); none before audio starts. */
  get context() { return this.#ctx; }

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
        for (const [name, level] of Object.entries(this.#levels)) {
          const bus = this.#buses[name] = ctx.createGain();
          bus.gain.value = level;
          bus.connect(this.#bed);
        }
        try {
          this.#rain = ctx.createGain();
          this.#rain.gain.value = rainLevel(this.#hushed);
          this.#rain.connect(this.#bed);
          this.space = createSpace(ctx, this.#rain);
          this.#spaceLevels();
          this.space.scene(this.#place);
          this.#loadFloor();
        } catch (error) {
          console.warn('Afterlight could not start the ambience.', error);
        }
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

  /**
   * A spoken take played through the graph, so that it starts, pauses and is cut on a short ramp. Returns
   * `level(value, seconds)`, or null while there is no running audio: the element then plays by itself.
   * @param {HTMLAudioElement} audio
   */
  voiceLine(audio) {
    const ctx = this.#ctx;
    if (ctx?.state !== 'running') return null;
    try {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      ctx.createMediaElementSource(audio).connect(gain).connect(ctx.destination);
      return (level, seconds) => ramp(gain.gain, level, ctx.currentTime, seconds);
    } catch (error) {
      console.warn('Afterlight could not route a voice.', error);
      return null;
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
      gain.setTargetAtTime(1, now + DUCK.hold, DUCK.release / 3);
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

  /** The score outside the story (the title). */
  scene(mood) {
    this.#cueScore(mood, false);
  }

  /**
   * The score for one story line. Mum's scenes get her tune (score 'oda'). Grief is silent, and so is an ending
   * in a hard mood. An ending that turns to dawn waits three lines, then plays the theme whole.
   */
  story(node, line = 0) {
    const turns = Boolean(node.ending) && (node.mood === 'dawn' || node.mood === 'warm');
    const waiting = turns && line < Math.min(3, node.lines.length - 1);
    const silent = waiting || node.mood === 'grief' || (Boolean(node.ending) && UNSCORED.includes(node.mood));
    const hers = node.id === 'wick' || node.lines.some(entry => entry[0] === 'Mum');
    // The theme belongs to those endings; anywhere else a dawn scene is only warm.
    const mood = turns ? (waiting ? 'warm' : 'dawn') : hers ? 'oda' : node.mood === 'dawn' ? 'warm' : node.mood;
    this.#cueScore(mood, silent);
  }

  /** `hold: false` takes only the score away: the rain keeps its level. */
  music(on, { hold = true } = {}) {
    this.#noMusic = !on;
    this.space?.hold(!on && hold);
    this.#fadeScore();
  }

  /** The rain steps back, 0 (as made) to 1 (all but gone), or comes forward, to -1, over a second. The player's
      sliders are not touched. */
  hush(k) {
    this.#hushed = Math.min(1, Math.max(-1, k));
    if (this.#rain) ramp(this.#rain.gain, rainLevel(this.#hushed), this.#ctx.currentTime, 1.2);
  }

  /** One slow breath, close by: somebody waiting. */
  breath() {
    if (!this.#paused && this.#volume) this.space?.play('breath', { gain: .45 });
  }

  /** A player slider, 0..1: 'ambience', 'music' or 'effects'. 1 is the mix as made. Voices are the game's. */
  setLevel(name, level) {
    if (!Object.hasOwn(this.#levels, name)) throw new RangeError('Unknown sound level: ' + name);
    if (!Number.isFinite(level)) throw new TypeError('Sound level must be a finite number.');
    this.#levels[name] = Math.min(1, Math.max(0, level));
    if (!this.#ctx) return;
    ramp(this.#buses[name].gain, this.#levels[name], this.#ctx.currentTime, .05);
    this.#spaceLevels();
  }

  /** The film set on screen (film.place): its rain, room and stray sounds. */
  place(name) {
    if (!name) return;
    if (name === 'market') name = 'quay'; // the sound kit has no market of its own
    this.#place = name;
    this.space?.scene(name);
  }

  /** Mara's own steps: call on each frame of the walk. */
  feet(camera, position, dt) {
    if (!this.space) return;
    this.space.listener(camera);
    this.#feet ??= this.space.person({ surface: 'stone', wet: .5, gain: .7 });
    this.#feet.update(position, dt);
  }

  #spaceLevels() {
    this.space?.level('ambience', SPACE_AMBIENCE * this.#levels.ambience);
    this.space?.level('effects', this.#levels.effects);
  }

  #cueScore(mood, silent) {
    if (!Object.hasOwn(MIX, mood)) throw new RangeError('Unknown score mood: ' + mood);
    const changed = silent !== this.#silent;
    this.#mood = mood;
    this.#silent = silent;
    if (!this.#ctx) return;
    if (this.#pump) ramp(this.#pump.gain.gain, MIX[mood][1], this.#ctx.currentTime, FADE);
    if (changed) this.#fadeScore();
    this.#changeScore();
  }

  #scoreLevel(mood) {
    return this.#noMusic || this.#silent ? 0 : MIX[mood][0];
  }

  #fadeScore() {
    if (this.#score) ramp(this.#score.gain.gain, this.#scoreLevel(this.#score.name), this.#ctx.currentTime, .6);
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
    gain.gain.linearRampToValueAtTime(level, at + .02);
    gain.gain.exponentialRampToValueAtTime(.00001, at + decay);
    tone.connect(gain).connect(this.#buses.effects);
    tone.start(at);
    tone.stop(at + decay + .01);
    tone.onended = () => {
      tone.disconnect();
      gain.disconnect();
    };
  }

  /** A lamp going under: it spits as its light does (sets/memory.js, .7 s), and the water closes over it. */
  fizz() {
    const ctx = this.#ctx;
    if (!ctx || this.#paused || this.#volume === 0) return;
    this.#crackle ??= crackle(ctx);
    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    const top = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    source.buffer = this.#crackle;
    top.type = 'lowpass';
    top.frequency.setValueAtTime(6000, now);
    top.frequency.exponentialRampToValueAtTime(350, now + .8);
    gain.gain.value = 0;
    gain.gain.setValueAtTime(0, now);
    // the same stutter as the light: on while sin(38 t) is up, weaker each time
    for (let i = 0; i < 35; i++) {
      const t = i * .02;
      gain.gain.linearRampToValueAtTime((Math.sin(t * 38) > .25 || !i ? .42 : .03) * (1 - t / .75), now + t + .02);
    }
    gain.gain.linearRampToValueAtTime(0, now + .76);
    source.connect(top).connect(gain).connect(this.#buses.effects);
    source.start(now);
    source.stop(now + .8);
    source.onended = () => {
      source.disconnect();
      top.disconnect();
      gain.disconnect();
    };
    this.#thud(now + .55, 310, 70, .2, .4);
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
        this.#motors.set(name, this.#loop(data, level, 0, .52, 'ambience', rate));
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

  #loop(buffer, level, offset, fade, bus, rate = 1) {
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
    source.connect(gain).connect(this.#buses[bus]);
    gain.gain.value = 0; // a ramp() in this same instant reads .value
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(level, now + fade);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
    source.start(now, offset);
    return { source, gain, started: now - offset };
  }

  // The one field recording left: space.js carries rain and water.
  async #loadField() {
    try {
      const data = uneven(await this.#decode('field/pump'));
      this.#pump = this.#loop(data, MIX[this.#mood][1], 0, 1.4, 'ambience');
    } catch (error) {
      console.warn('Could not load pump ambience.', error);
    }
  }

  #loadFloor() {
    const ctx = this.#ctx;
    for (const [name, level, cut] of FLOOR) {
      fetch(new URL('./space/assets/' + name + '.m4a', import.meta.url).href).then(async response => {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        const source = ctx.createBufferSource(), top = ctx.createBiquadFilter(), gain = ctx.createGain();
        source.buffer = await ctx.decodeAudioData(await response.arrayBuffer());
        source.loop = true;
        // the file carries half a second of wrap-around at both ends (space.js)
        source.loopStart = .5;
        source.loopEnd = source.buffer.duration - .5;
        top.type = 'lowpass';
        top.frequency.value = cut;
        gain.gain.value = 0;
        gain.gain.setValueAtTime(0, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(level, ctx.currentTime + 1.4);
        source.connect(top).connect(gain).connect(this.#buses.ambience);
        source.start(ctx.currentTime, .5);
      }).catch(error => console.warn('Could not load ' + name + ' floor.', error));
    }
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
    // Starts from silence: a sample may begin partway through its wave.
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(FOLEY[name], ctx.currentTime + .02);
    source.connect(gain).connect(this.#buses.effects);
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
      // The theme is heard from its first note; the other cues resume where they left off.
      const offset = mood === 'dawn' ? 0 : this.#positions.get(mood) || 0;
      this.#score = { name: mood, ...this.#loop(data, this.#scoreLevel(mood), offset, previous ? FADE : .64, 'music') };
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
    gain.gain.linearRampToValueAtTime(peak, now + .02);
    gain.gain.linearRampToValueAtTime(peak * .45, now + .05);
    gain.gain.linearRampToValueAtTime(peak * .78, now + .07);
    gain.gain.linearRampToValueAtTime(0, end);
    source.connect(gain).connect(this.#buses.effects);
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
        gain.gain.linearRampToValueAtTime(level * [1, .19, .055][index] * this.#levels.effects, begin + .02);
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
