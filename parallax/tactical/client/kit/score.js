// Parallax's score and the hands that play it. A superset of ../score.js: the same calls (they return promises
// there and here) and the same manifest format.
//   const score = createScore(ctx, new URL('./score/parallax/', import.meta.url), musicGainNode)
//   await score.load()                 // the hand sounds; a piece loads the first time it is set
//   score.preload('rain')              // or ahead of time, so set() starts at once
//   score.set('title')                 // Carry It Home, whole (3:31)
//   score.set('main'); score.lights(3) // the same tune as a loop: 0 = heartbeat only, 7 = everyone, tune complete
//   score.set('rain')                  // 'aphelion', 'port'; then score.layer('walk' | 'danger' | 'fight')
//   score.set('ending'); score.set(null)
// The hands (they sound in the key and on the lead of whatever is playing, on its beat):
//   score.charge()     fist closed: tension rises in time        score.fizzle()  light lost
//   score.burst(0..1)  hand opened (under .34 spark, under .84 lance, else full)
//   score.miss()       that burst hit nothing: a dull thud (call within 1/4 s and the notes are taken back)
//   score.big()        both fists: everything drops out, then comes back     score.give()  slow open
export function createScore(ctx, base, out = ctx.destination) {
  const master = ctx.createGain(), duck = ctx.createGain(), bed = ctx.createGain(), hands = ctx.createGain();
  // a soft ceiling: untouched below -3 dBFS, never over -0.2, so hits on top of a full band cannot clip
  const half = ctx.createGain(), ceiling = ctx.createWaveShaper();
  half.gain.value = .5;
  ceiling.curve = Float32Array.from({length: 4097}, (_, i) => {
    const x = (i - 2048) / 1024, a = Math.abs(x);
    return a < .7 ? x : Math.sign(x) * (.7 + .28 * Math.tanh((a - .7) / .28));
  });
  master.connect(half).connect(ceiling).connect(out);
  bed.gain.value = .82;
  hands.gain.value = .5;
  bed.connect(duck).connect(master);
  hands.connect(master);

  const files = new Map(), ready = new Map();
  let manifest, playing = null, wanted = null, place = 'main', level = 'walk', lit = 0;
  let streak = 0, lastBurst = -99, spelled = 0, held = null, last = null;

  const meta = async () => manifest ??= (await fetch(new URL('manifest.json', base))).json();
  const buffer = (name) => {
    if (!files.has(name)) {
      files.set(name, meta().then(async ({stems}) => {
        const res = await fetch(new URL(stems[name].file, base));
        if (!res.ok) throw new Error(`score: ${name} HTTP ${res.status}`);
        const audio = await ctx.decodeAudioData(await res.arrayBuffer());
        ready.set(name, audio);
        return audio;
      }).catch((error) => { files.delete(name); throw error; }));  // a failed fetch may be tried again
    }
    return files.get(name);
  };
  let info;  // the manifest, once read

  const ramp = (param, to, at, secs) => {
    param.cancelScheduledValues(at);
    param.setValueAtTime(param.value, at);
    param.linearRampToValueAtTime(to, at + Math.max(.01, secs));
  };
  /** A one-shot at a time. Returns a handle that can still be taken back. */
  const shot = (name, at, gain = 1, to = hands, attack = .003) => {
    const audio = ready.get(name);
    if (!audio) { buffer(name).catch(() => {}); return null; }
    const source = ctx.createBufferSource(), g = ctx.createGain();
    source.buffer = audio;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + attack);
    source.connect(g).connect(to);
    source.start(at);
    source.onended = () => { source.disconnect(); g.disconnect(); };
    return {at, stop(when, secs) {
      ramp(g.gain, 0, when, secs);
      try { source.stop(when + secs + .02); } catch { /* already stopped */ }
    }};
  };

  const piece = () => info?.pieces[playing?.name ?? place] ?? info?.pieces.main;
  const kit = () => piece()?.hands ?? 'main';
  /** The next line of the music's grid. Just after a line still counts as on it, so nothing feels late. */
  const next = (step, slack = .045) => {
    const now = ctx.currentTime;
    if (!playing || now < playing.t0) return Math.max(now + .005, playing?.t0 ?? 0);
    const phase = (now - playing.t0) % step;
    return phase < slack ? now + .005 : now + step - phase;
  };

  const handsOf = (p) => Object.keys(info.stems).filter((n) => !info.pieces.main.stems.includes(n)
    && (/^(hit|big)/.test(n) || n.startsWith((p.hands ?? 'main') + '-') && /-(n\d+|miss|give|lift|swell)$/.test(n)));

  const layerGains = () => {
    const p = playing.piece;
    return p.stems.map((_, i) => p.players ? +(i <= lit) : p.stems.length === 1 ? 1
      : +(i === 0 || (i === 1 && level !== 'walk') || (i === 2 && level === 'fight')));
  };
  const relayer = (secs) => {
    if (!playing) return;
    const at = next(playing.piece.change, .02);
    layerGains().forEach((g, i) => ramp(playing.nodes[i].gain.gain, g, at, secs ?? playing.piece.change * 2));
  };

  const api = {
    /** Master level of score and hands together, 0..1. */
    set volume(v) { ramp(master.gain, v, ctx.currentTime, .1); },

    /** The hits and one piece's hand sounds. The other pieces' come with them. */
    async load(name = playing?.name ?? place) {
      info = await meta();
      await Promise.all(handsOf(info.pieces[name] ?? info.pieces.main).map(buffer));
    },

    async preload(name) {
      info = await meta();
      await Promise.all(info.pieces[name].stems.map(buffer));
    },

    async set(name) {
      // a game may call these every frame, so layers only move when something has changed
      if (name === 'explore') { api.layer('walk'); name = place; }
      else if (name === 'fight') { api.layer('fight'); name = place; }
      if (name === wanted) return;
      wanted = name;
      info = await meta();
      if (name) api.load(name).catch(() => {});  // the hand sounds come along, for a game that never calls load()
      const p = name && info.pieces[name];
      let audio;
      try { audio = p && await Promise.all(p.stems.map(buffer)); } catch (error) { wanted = null; throw error; }
      if (wanted !== name) return;  // a newer request arrived while this one loaded
      const at = ctx.currentTime + .03, fade = info.fade;
      for (const node of playing?.nodes ?? []) node.stop(at, fade);
      playing = null;
      if (!p) return;
      if (['rain', 'aphelion', 'port', 'main', 'works', 'ward', 'sleep'].includes(name)) place = name;
      // A piece is about 130 MB once decoded: only the one that plays stays. (What still fades out is held by its nodes.)
      const keep = new Set([...p.stems, ...handsOf(p)]);
      for (const n of [...ready.keys()]) if (!keep.has(n)) { ready.delete(n); files.delete(n); }
      playing = {name, piece: p, t0: at, nodes: []};
      const gains = layerGains();
      p.stems.forEach((stem, i) => {
        const s = info.stems[stem], source = ctx.createBufferSource(), gain = ctx.createGain();
        source.buffer = audio[i];
        if (s.loop) {
          source.loop = true;
          source.loopStart = s.start;
          source.loopEnd = s.start + s.length;
        }
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(gains[i], at + (p.players ? .05 : .4));
        source.connect(gain).connect(bed);
        source.start(at, s.start);
        source.onended = () => { source.disconnect(); gain.disconnect(); };
        playing.nodes.push({gain, stop(when, secs) {
          ramp(gain.gain, 0, when, secs);
          try { source.stop(when + secs + .05); } catch { /* already stopped */ }
        }});
      });
    },

    /** Places: 'walk', 'danger' or 'fight'. Comes and goes on the beat. */
    layer(name) { if (name !== level) { level = name; relayer(); } },
    /** The 'main' loop: how many players have joined the heartbeat, 0..7. */
    lights(n) {
      n = Math.max(0, Math.min(7, n | 0));
      if (n !== lit) { lit = n; relayer(1.4); }
    },

    async charge() {
      if (held || !info) return;
      const step = piece().step, c = kit(), ladder = info.hands[c], at = next(step);
      held = [shot(`${c}-swell`, at, .85, hands, .5)];
      let i = Math.min(ladder.notes.length - 1, ladder.tune[spelled % ladder.tune.length]);
      // a pulse that climbs: every other grid line at first, then every line, never off it
      const every = (k) => Math.max(1, Math.round(.3 / step) >> (k > 6 ? 1 : 0));
      for (let k = 0, t = at; k < 22 && t < at + 4.5; k++, t += every(k) * step) {
        const up = Math.min(ladder.notes.length - 1, Math.max(0, i - 3 + (k >> 2)));
        if (k % 2 === 0) held.push(shot('hit-spark', t, .12 + .016 * k));
        held.push(shot(`${c}-n${ladder.notes[up]}`, t, .08 + .014 * k));
      }
    },

    fizzle(secs = .4) {
      const now = ctx.currentTime;
      for (const h of held ?? []) h?.stop(now, h.at > now ? .005 : secs);
      held = null;
    },

    async burst(power = .5) {
      if (!info) return;
      api.fizzle(.07);
      const p = piece(), c = kit(), ladder = info.hands[c], step = p.step, at = next(step);
      if (at - lastBurst > Math.max(3.5, p.change * 5)) streak = 0;
      streak++;
      lastBurst = at;
      const tier = power < .34 ? 'spark' : power < .84 ? 'lance' : 'full';
      const loud = {spark: .7, lance: .88, full: 1}[tier];
      const root = ladder.tune[spelled++ % ladder.tune.length];
      // [steps up the ladder, grid lines later, loudness]. The tune's own note is always first, on the hit.
      const PHRASES = [
        [[0, 0, 1]],
        [[0, 0, 1], [-1, 2, .45]],
        [[0, 0, 1], [2, 2, .6]],
        [[0, 0, 1], [2, 1, .5], [4, 2, .65]],
        [[0, 0, 1], [1, 1, .5], [0, 2, .45], [-2, 3, .5]],
        [[0, 0, 1], [2, 0, .5], [4, 2, .55], [3, 3, .45], [2, 4, .5]],
        [[0, 0, 1], [-3, 0, .6], [1, 2, .5], [2, 3, .55], [4, 4, .65], [2, 6, .4]],
        [[0, 0, 1], [4, 0, .55], [3, 1, .45], [2, 2, .5], [1, 3, .45], [2, 4, .55], [5, 6, .6]],
        [[0, 0, 1], [-3, 0, .65], [2, 0, .55], [-3, 3, .45], [0, 3, .5], [4, 6, .7]],
      ];
      const phrase = PHRASES[streak <= 6 ? streak - 1 : 6 + (streak - 7) % 3];
      const notes = phrase.map(([up, later, v]) => {
        const i = Math.max(0, Math.min(ladder.notes.length - 1, root + up));
        return shot(`${c}-n${ladder.notes[i]}`, at + later * step, v * loud);
      });
      if (tier === 'full') notes.push(shot(`${c}-n${ladder.notes[Math.max(0, root - 3)]}`, at, .6));
      notes.push(shot(`hit-${tier}`, at, {spark: .5, lance: .6, full: .68}[tier]));
      last = {at, notes};
      if (tier === 'full') {
        ramp(duck.gain, .7, at, .02);
        duck.gain.linearRampToValueAtTime(1, at + .5);
      }
      return at;
    },

    async miss() {
      if (!info) return;
      const now = ctx.currentTime;
      api.fizzle(.07);
      if (last && now < last.at + .25) {
        for (const h of last.notes) h?.stop(now, h.at > now ? .005 : .05);
        spelled = Math.max(0, spelled - 1);  // the tune waits for a light that lands
        last = null;
      }
      streak = 0;
      shot(`${kit()}-miss`, next(piece().step), .9);
    },

    async big() {
      if (!info) return;
      api.fizzle(.07);
      const p = piece(), c = kit(), at = next(p.step);
      // back on the first boundary at least .9 s later
      let back = at + .9;
      if (playing) back = playing.t0 + Math.ceil((back - playing.t0) / p.change - .02) * p.change;
      ramp(duck.gain, 0, at, .03);
      duck.gain.setValueAtTime(0, back - .02);
      duck.gain.linearRampToValueAtTime(1, back + .04);
      shot('big', at, 1);
      shot(`${c}-lift`, back, .95);
      streak = Math.max(streak, 4);
      lastBurst = back;
      return {at, back};
    },

    async give() {
      if (!info) return;
      api.fizzle(.8);
      shot(`${kit()}-give`, next(piece().step), .85, hands, .15);
    },

    /** One file over the top, by name. */
    async sting(name) { await buffer(name); shot(name, ctx.currentTime + .005); },

    stop(secs = 1) {
      wanted = null;
      api.fizzle(secs);
      for (const node of playing?.nodes ?? []) node.stop(ctx.currentTime, secs);
      playing = null;
    },
  };
  return api;
}
