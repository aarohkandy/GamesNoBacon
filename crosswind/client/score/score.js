// @ts-nocheck -- copied from the shared kit; edit it there.
// Plays a game's score. Copy this file and one game folder (afterlight/ crosswind/ parallax/) into the game.
//   const score = createScore(ctx, new URL('./score/crosswind/', import.meta.url), musicGainNode)
//   await score.load()          // optional; fetches everything, otherwise each stem loads when first asked for
//   score.set('contact')        // crossfades to that stem on the next beat; score.set(null) fades to silence
//   score.sting('won')          // one-shot over the top; the current stem dips under it
//   parallax only: score.charge() when a fist closes, score.burst(0..1) when it opens,
//                  score.fizzle() if the light is lost, score.give() on a slow open
export function createScore(ctx, base, out = ctx.destination) {
  const bus = ctx.createGain(), bed = ctx.createGain();
  bed.connect(bus).connect(out);
  const cache = new Map();
  let manifest, current = null, wanted = null, held = null, origin = null, step = 0;

  const meta = async () => manifest ??= (await fetch(new URL('manifest.json', base))).json();
  const buffer = (name) => {
    if (!cache.has(name)) {
      cache.set(name, meta().then(async ({stems}) => {
        const res = await fetch(new URL(stems[name].file, base));
        if (!res.ok) throw new Error(`score: ${name} HTTP ${res.status}`);
        return ctx.decodeAudioData(await res.arrayBuffer());
      }));
    }
    return cache.get(name);
  };
  const fade = (param, to, at, secs) => {
    param.cancelScheduledValues(at);
    param.setValueAtTime(param.value, at);
    param.linearRampToValueAtTime(to, at + Math.max(.01, secs));
  };
  const voice = (audio, info, {at, offset = 0, attack = .02, level = 1, to = bus, loop = info.loop}) => {
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = audio;
    if (loop) {
      source.loop = true;
      source.loopStart = info.start;
      source.loopEnd = info.start + info.length;
    }
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + attack);
    source.connect(gain).connect(to);
    source.start(at, info.start + offset);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    return {source, gain, stop(when, secs) {
      fade(gain.gain, 0, when, secs);
      try { source.stop(when + secs + .05); } catch { /* already stopped */ }
    }};
  };
  const oneShot = async (name, options = {}) => {
    const [audio, {stems}] = await Promise.all([buffer(name), meta()]);
    return voice(audio, stems[name], {at: ctx.currentTime + .005, attack: .005, loop: false, ...options});
  };

  const api = {
    /** Master music level, 0..1. */
    set volume(v) { fade(bus.gain, v, ctx.currentTime, .1); },

    /** Fetch and decode ahead: the named stems, or all of them. One that fails is left for later. */
    async load(names) {
      const {stems} = await meta();
      await Promise.allSettled((names ?? Object.keys(stems)).filter(name => stems[name]).map(buffer));
    },

    async set(name, {secs} = {}) {
      if (name === wanted) return;
      wanted = name;
      const m = await meta();
      const info = name && m.stems[name];
      const audio = info && await buffer(name);
      if (wanted !== name) return;  // a newer request arrived while this one loaded
      const beat = 60 / m.bpm;
      const now = ctx.currentTime;
      origin ??= now + .05;
      // Synced games change on a shared beat grid; the others start each cue from its top.
      const at = m.sync && current ? origin + Math.ceil((now + .02 - origin) / beat) * beat : now + .02;
      const time = secs ?? m.fade ?? beat * 2;
      current?.stop(at, time);
      current = info ? voice(audio, info, {
        at, attack: time, to: bed,
        offset: m.sync && info.loop ? (((at - origin) % info.length) + info.length) % info.length : 0,
      }) : null;
    },

    async sting(name) {
      const v = await oneShot(name);
      const length = v.source.buffer.duration;
      const now = ctx.currentTime;
      fade(bed.gain, .25, now, .15);
      bed.gain.setValueAtTime(.25, now + Math.max(.2, length - 2));
      bed.gain.linearRampToValueAtTime(1, now + length);
    },

    // Parallax: the eight charge chords and their bursts play the theme, one note per burst.
    async charge() {
      if (held) return;
      const mine = held = {};
      const [rise, hold, {stems}] = await Promise.all([buffer(`charge${step}`), buffer(`hold${step}`), meta()]);
      if (held !== mine) return;
      const at = ctx.currentTime + .005;
      const length = stems[`charge${step}`].length;
      mine.a = voice(rise, stems[`charge${step}`], {at, attack: .01, loop: false});
      mine.b = voice(hold, stems[`hold${step}`], {at: at + length - .25, attack: .25});
    },

    /** power 0 = spark, .5 = lance, 1 = full. */
    async burst(power = .5) {
      api.fizzle(.09);
      const chord = step;
      step = (step + 1) % (await meta()).chords;
      const tier = power < .34 ? 'spark' : power < .84 ? 'lance' : 'full';
      await oneShot(`burst${chord}-${tier}`);
    },

    fizzle(secs = .5) {
      const now = ctx.currentTime;
      held?.a?.stop(now, secs);
      held?.b?.stop(now, secs);
      held = null;
    },

    async give() {
      api.fizzle(.8);
      await oneShot(`give${step}`, {attack: .3});
    },

    stop(secs = 1) {
      wanted = null;
      api.fizzle(secs);
      current?.stop(ctx.currentTime, secs);
      current = null;
    },
  };
  return api;
}
