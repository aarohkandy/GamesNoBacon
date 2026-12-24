// @ts-nocheck -- copied from the shared kit; edit it there.
// Places and bodies in sound, on plain Web Audio. See README.md for hookup. Nobody has listened to it yet.
//   const space = createSpace(ctx, out, {base})   space.scene('quay')   space.listener(camera)
//   space.step('stone', {own:true})   space.person({surface:'wood'}).update([x,y,z], dt)
//   space.indoors(1)  space.hold(true)  space.duck(-18, .4, .6)  space.play('creak', {at:[x,y,z], wall:1})
// `at` is world metres ([x,y,z] or {x,y,z}); `wall` is how many walls are in the way (0, 1, 2).

const LOOPS = {          // usable seconds in each bed file (each carries 0.5 s of wrap-around at both ends)
  rain_open: 26, rain_roof: 26, rain_window: 26, water_lap: 26, water_hull: 24, wind_gust: 26, wind_howl: 24, gutter: 20,
};
const OUTSIDE = new Set(['rain_open', 'water_lap', 'wind_gust', 'gutter']);   // muffled when you step indoors
const BREATH = {         // how far a bed swells and falls: [low, high, lull]. Lulls last 5 to 10 s.
  rain_open: [.45, 1.15, .14], rain_roof: [.5, 1.1, .2], rain_window: [.5, 1.1, .2], wind_gust: [.35, 1.2, .08],
  wind_howl: [.3, 1.1, .05], water_lap: [.75, 1.1], water_hull: [.75, 1.1], gutter: [.8, 1.05],
};
const PAN = {gutter: -.55};
const SPRITES = {        // [variations, slot seconds]
  step_stone: [10, .45], step_wood: [10, .5], step_metal: [10, .65], step_water: [10, .55],
  step_boot: [10, .45], step_gravel: [8, .48], cloth: [10, .65], breath: [6, 1.9], creak: [8, 2], drip: [10, .5],
  drop_tin: [12, .2], drop_glass: [12, .2], drop_stone: [12, .2], bell: [5, 3.1],
};
const SURFACE = {stone: 'step_stone', cobble: 'step_stone', asphalt: 'step_stone', wood: 'step_wood',
  metal: 'step_metal', puddle: 'step_water', water: 'step_water', boot: 'step_boot', concrete: 'step_boot',
  gravel: 'step_gravel', snow: 'step_gravel'};

// rt: decay s, pre: first reflection s, damp: tail brightness Hz, wet: send level
const ROOMS = {
  open:       {rt: .4,  pre: .03,  damp: 3000, wet: .03},
  quay:       {rt: .9,  pre: .055, damp: 2600, wet: .06},
  street:     {rt: 1.4, pre: .045, damp: 3000, wet: .11},
  wheelhouse: {rt: .3,  pre: .004, damp: 3600, wet: .16},
  room:       {rt: .55, pre: .008, damp: 4000, wet: .13},
  stone:      {rt: 1.6, pre: .018, damp: 3400, wet: .20},
  hall:       {rt: 2.4, pre: .03,  damp: 2600, wet: .24},
};

// A place is told by a few clear details over very little bed.
// beds: linear levels. drops: [sprites, min s, max s, gain] single raindrops on things within arm's reach.
// every: {sprite: [min s, max s, gain, near m, far m]} one at a time, somewhere around you.
const SCENES = {
  quay:       {room: 'quay', indoor: 0, beds: {rain_open: .15, water_lap: .10, gutter: .045},
               drops: [['drop_stone', 'drop_stone', 'drop_tin'], .25, 1.1, .22],
               every: {creak: [9, 19, .3, 4, 9], bell: [16, 32, .2, 14, 22]}},
  deck:       {room: 'quay', indoor: 0, beds: {rain_open: .11, water_lap: .13},
               drops: [['drop_stone', 'drop_tin'], .3, 1.2, .18], every: {creak: [6, 13, .34, 2, 6], bell: [20, 40, .16, 16, 24]}},
  wheelhouse: {room: 'wheelhouse', indoor: .9, beds: {rain_roof: .07, water_hull: .08},
               drops: [['drop_glass', 'drop_glass', 'drop_tin'], .18, .9, .26], every: {creak: [8, 17, .26, 1.5, 3]}},
  memory:     {room: 'open', indoor: 0, beds: {rain_open: .11, wind_gust: .05},
               drops: [['drop_stone'], .6, 2.4, .14], every: {bell: [18, 30, .14, 16, 24]}},
  sump:       {room: 'hall', indoor: .95, beds: {water_hull: .11}, every: {drip: [1.4, 4, .4, 2, 7], creak: [10, 22, .24, 4, 9]}},
  office:     {room: 'room', indoor: 1, beds: {rain_window: .08},
               drops: [['drop_glass'], .35, 1.6, .2], every: {creak: [14, 30, .14, 2, 4]}},
  vault:      {room: 'stone', indoor: 1, beds: {wind_howl: .05}, every: {drip: [2, 6, .35, 2, 8]}},
  ward:       {room: 'room', indoor: 1, beds: {rain_window: .07},
               drops: [['drop_glass'], .5, 2, .16], every: {creak: [14, 28, .12, 2, 5]}},
  heights:    {room: 'open', indoor: 0, beds: {rain_open: .09, wind_gust: .11},
               drops: [['drop_tin'], .4, 1.8, .2], every: {creak: [9, 19, .2, 3, 8]}},
  tower:      {room: 'room', indoor: .8, beds: {rain_window: .09, wind_howl: .08},
               drops: [['drop_glass'], .25, 1.2, .2], every: {creak: [12, 24, .16, 2, 4]}},
  // Crosswind: beds sit low so footsteps read
  blackwater: {room: 'street', indoor: 0, beds: {rain_open: .08, water_lap: .06, gutter: .05},
               drops: [['drop_stone', 'drop_tin'], .4, 1.6, .16], every: {creak: [14, 28, .2, 5, 10], bell: [25, 45, .14, 18, 25]}},
  cape:       {room: 'street', indoor: 0, beds: {water_lap: .10, wind_gust: .04},
               every: {creak: [11, 24, .2, 4, 10], bell: [18, 34, .18, 15, 24], drip: [6, 13, .16, 2, 6]}},
  ridge:      {room: 'open', indoor: 0, beds: {wind_gust: .10, wind_howl: .05}, every: {creak: [14, 30, .16, 4, 9]}},
  // Parallax: an empty dark city; the quiet is what lets you hear them coming
  blackout:   {room: 'street', indoor: 0, beds: {rain_open: .08, gutter: .05},
               drops: [['drop_tin', 'drop_stone'], .5, 2.2, .18], every: {drip: [3, 8, .28, 3, 9], creak: [18, 40, .14, 6, 12]}},
};

const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const xyz = p => Array.isArray(p) ? p : [p.x, p.y, p.z];
const between = (a, b) => a + Math.random() * (b - a);

// Pin the value at `now` before ramping: cancelAndHoldAtTime leaves a settled param with no anchor, and
// the next ramp then starts from an old event in the past, which is heard as a jump.
function glide(param, value, now, time) {
  const v = param.value;
  param.cancelScheduledValues(now);
  param.setValueAtTime(v, now);
  param.linearRampToValueAtTime(value, now + Math.max(.01, time));
}

function impulse(ctx, {rt, pre, damp}) {
  const sr = ctx.sampleRate, n = Math.ceil((rt + pre) * sr), skip = Math.floor(pre * sr);
  const buffer = ctx.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) {
    const d = buffer.getChannelData(c);
    let low = 0;
    for (let i = skip; i < n; i++) {
      const t = (i - skip) / sr;
      // the tail darkens as it dies, as air and soft surfaces eat the top first
      const a = 1 - Math.exp(-2 * Math.PI * damp * Math.exp(-1.6 * t / rt) / sr);
      low += a * (Math.random() * 2 - 1 - low);
      d[i] = low * Math.exp(-6.9 * t / rt);
    }
    // a few hard early reflections, different per ear
    for (let k = 1; k <= 5; k++) {
      const i = skip + Math.floor(pre * sr * (k * .7 + c * .23 + Math.random() * .4));
      if (i < n) d[i] += (k % 2 ? .5 : -.5) / k;
    }
  }
  return buffer;
}

/**
 * @param {BaseAudioContext} ctx  the game's own context (unlock it from a gesture as usual)
 * @param {AudioNode} [out]       where the mix goes (e.g. the game's volume or duck node)
 * @param {{base?: string|URL, walls?: (from:number[], to:number[]) => number}} [opts]
 *   base: folder holding the .m4a files (default ./assets/ beside this file)
 *   walls: your raycast, called for positional sounds that do not pass `wall`
 */
export function createSpace(ctx, out = ctx.destination, opts = {}) {
  const base = new URL(opts.base ?? './assets/', import.meta.url).href.replace(/\/?$/, '/');
  const node = (make, set = {}) => { const n = make.call(ctx); for (const k in set) n[k].value = set[k]; return n; };
  const gain = v => node(ctx.createGain, {gain: v});
  const lowpass = hz => { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.min(hz, ctx.sampleRate * .45); f.Q.value = .5; return f; };

  const master = gain(1);
  master.connect(out);
  const levels = {ambience: .7, effects: 1};
  const ambience = gain(levels.ambience), effects = gain(levels.effects);
  ambience.connect(master);
  effects.connect(master);
  // beds: hiss band pulled down, then ducked under steps, under voices, under shots, and in the hold
  const dip = ctx.createBiquadFilter();
  dip.type = 'peaking';
  dip.frequency.value = 2300;
  dip.Q.value = .55;
  dip.gain.value = -5;
  const under = gain(1), voiceDuck = gain(1), bedDuck = gain(1), holdGain = gain(1);
  dip.connect(under).connect(voiceDuck).connect(bedDuck).connect(holdGain).connect(ambience);
  const outLP = lowpass(20000), outGain = gain(1);
  outLP.connect(outGain).connect(dip);
  const inside = gain(1);
  inside.connect(dip);
  const detail = gain(1);            // drops and stray sounds, under the ambience slider
  detail.connect(ambience);

  // Two convolvers so a room change can cross-fade without a click.
  const send = gain(1);
  const rooms = [0, 1].map(() => {
    const feed = gain(0), verb = ctx.createConvolver();
    send.connect(feed).connect(verb).connect(master);
    return {feed, verb};
  });
  let room = '', slot = 0;

  const files = new Map(), loops = new Map(), bags = new Map();   // loops: the beds now playing
  let here = [0, 0, 0], right = [1, 0, 0], scene = null, timer = 0, held = false, closed = false, voices = 0;
  let due = {}, straying = false, busyUntil = 0, dropDue = 0, density = 1, densityDue = 0, wet = 1;
  const RAIN = ['rain_open', 'rain_roof', 'rain_window', 'gutter'];

  function buffer(name) {
    if (!files.has(name)) {
      files.set(name, fetch(base + name + '.m4a')
        .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
        .then(data => ctx.decodeAudioData(data))
        .catch(error => { console.warn('space: could not load ' + name, error); files.delete(name); return null; }));
    }
    return files.get(name);
  }

  function setRoom(name, time = 1.2) {
    const spec = ROOMS[name];
    if (!spec) throw new RangeError('Unknown room: ' + name);
    if (name === room) return;
    room = name;
    slot ^= 1;
    const now = ctx.currentTime, next = rooms[slot], old = rooms[slot ^ 1];
    next.verb.buffer = impulse(ctx, spec);
    glide(next.feed.gain, spec.wet, now, time);
    glide(old.feed.gain, 0, now, time);
  }

  /** 0 outdoors .. 1 fully inside: the rain and harbour drop and lose their top. */
  function indoors(amount, time = .8) {
    const x = clamp(amount), now = ctx.currentTime;
    const top = Math.min(20000, ctx.sampleRate * .45);
    glide(outLP.frequency, top * Math.pow(650 / top, x), now, time);
    glide(outGain.gain, 1 - .68 * x, now, time);
  }

  /** Keep a bed at a level; 0 fades it out and stops it. */
  async function bed(name, level, time = 2) {
    if (!(name in LOOPS)) throw new RangeError('Unknown bed: ' + name);
    let entry = loops.get(name);
    if (!entry) {
      if (!level) return;
      entry = {name, level, gain: gain(0), breath: gain(1), sources: new Set(), data: null, next: 0, swell: 0, stop: 0};
      let dest = OUTSIDE.has(name) ? outLP : inside;
      if (PAN[name]) { const p = ctx.createStereoPanner(); p.pan.value = PAN[name]; p.connect(dest); dest = p; }
      entry.breath.connect(entry.gain).connect(dest);
      loops.set(name, entry);
    }
    entry.level = level;
    clearTimeout(entry.stop);
    if (entry.data) glide(entry.gain.gain, level, ctx.currentTime, time);
    if (!level) {
      entry.stop = setTimeout(() => { entry.sources.forEach(s => s.stop()); entry.gain.disconnect(); loops.delete(name); }, time * 1000 + 100);
      return;
    }
    timer ||= setInterval(tick, 250);
    if (entry.data || entry.loading) return;
    entry.loading = true;
    const data = await buffer(name);
    entry.loading = false;
    if (!data || closed || loops.get(name) !== entry) return;
    entry.data = data;
    segment(entry, .05);
    glide(entry.gain.gain, entry.level, ctx.currentTime, time);
  }

  // One stretch of the recording from a random place, cross-faded into the next: nothing comes round on time.
  function segment(entry, fadeIn = 3) {
    const now = ctx.currentTime, hold = between(7, 12), source = ctx.createBufferSource(), env = gain(0);
    source.buffer = entry.data;
    source.loop = true;
    source.loopStart = .5;
    source.loopEnd = .5 + LOOPS[entry.name];
    source.connect(env).connect(entry.breath);
    env.gain.setValueAtTime(0, now);
    // equal power: two unlike stretches of noise sum by energy
    env.gain.setValueCurveAtTime(Float32Array.from({length: 17}, (_, i) => Math.sin(i / 16 * Math.PI / 2)), now, fadeIn);
    env.gain.setValueCurveAtTime(Float32Array.from({length: 17}, (_, i) => Math.cos(i / 16 * Math.PI / 2)), now + hold, 3);
    source.start(now, .5 + Math.random() * (LOOPS[entry.name] - .1));
    source.stop(now + hold + 3.05);
    entry.sources.add(source);
    source.onended = () => { entry.sources.delete(source); source.disconnect(); env.disconnect(); };
    entry.next = now + hold;
  }

  // Gusts and lulls, each bed on its own clock.
  function swell(entry, now) {
    const [low, high, lull] = BREATH[entry.name];
    // every second or third gust is followed by a real lull
    entry.gusts ??= 1;
    const quiet = lull !== undefined && entry.gusts >= 1 + Math.random() * 1.5;
    entry.gusts = quiet ? 0 : entry.gusts + 1;
    const time = between(1.5, 3), stay = quiet ? between(5, 9) : between(3, 7);
    glide(entry.breath.gain, quiet ? lull : between(low, high), now, time);
    entry.swell = now + time + stay;
  }

  // Shuffle bag: every take is used before any repeats, and never the same one twice running.
  function take(name) {
    const count = SPRITES[name][0];
    let bag = bags.get(name);
    if (!bag) bags.set(name, bag = {left: [], last: -1});
    if (!bag.left.length) {
      bag.left = [...Array(count).keys()].sort(() => Math.random() - .5);
      if (bag.left.at(-1) === bag.last) bag.left.reverse();
    }
    return bag.last = bag.left.pop();
  }

  // Chain: source -> wall/air filter -> level -> HRTF panner -> fx; the same filtered signal feeds the room.
  function place({at, wall, pan, distance, lp = 19000, gain: level = 1, dest = effects, reverb = 1}) {
    const pos = at && xyz(at);
    const d = pos ? Math.hypot(pos[0] - here[0], pos[1] - here[1], pos[2] - here[2]) : distance ?? 0;
    const walls = wall ?? (pos && opts.walls ? opts.walls(here, pos) : 0);
    const nodes = [];
    const filter = lowpass(lp / (1 + d * .07) * Math.pow(.11, walls));
    const volume = gain(level * Math.pow(10, -8 * walls / 20) / (pos ? 1 : 1 + d * .1));
    filter.connect(volume);
    nodes.push(filter, volume);
    let end = volume;
    if (pos) {
      const p = ctx.createPanner();
      p.panningModel = 'HRTF';
      p.distanceModel = 'inverse';
      p.refDistance = 3;
      p.rolloffFactor = 1;
      if (p.positionX) [p.positionX.value, p.positionY.value, p.positionZ.value] = pos;
      else p.setPosition(...pos);
      // HRTF alone places low thumps by timing only, which speakers lose: add some level difference
      const side = ctx.createStereoPanner();
      side.pan.value = d ? .45 * pos.reduce((s, v, i) => s + (v - here[i]) * right[i], 0) / d : 0;
      end = volume.connect(p).connect(side);
      nodes.push(p, side);
    } else if (pan) {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      end = volume.connect(p);
      nodes.push(p);
    }
    end.connect(dest);
    if (reverb) {
      // close things are nearly dry; far things are mostly the room they are in
      const slider = dest === detail ? levels.ambience : levels.effects;
      const wet = gain(reverb * slider * (.2 + .8 * Math.min(1, d / 10)) * 5 / (2 + Math.max(3, d)));
      volume.connect(wet).connect(send);
      nodes.push(wet);
    }
    return {input: filter, nodes};
  }

  /** One take of a sprite, placed. Resolves to the source once it is playing. */
  async function play(name, o = {}) {
    if (!SPRITES[name]) throw new RangeError('Unknown sound: ' + name);
    const data = await buffer(name);
    if (!data || closed || voices > 40) return null;
    if (o.dest !== detail) { giveWay(); busyUntil = ctx.currentTime + 1.2 + (o.delay ?? 0); }
    const source = ctx.createBufferSource();
    source.buffer = data;
    source.playbackRate.value = (o.rate ?? 1) * between(.94, 1.06);
    const chain = place({...o, gain: (o.gain ?? 1) * between(.85, 1.15)});
    source.connect(chain.input);
    voices++;
    source.onended = () => { voices--; source.disconnect(); chain.nodes.forEach(n => n.disconnect()); };
    const length = SPRITES[name][1];
    source.start(ctx.currentTime + (o.delay ?? 0), take(name) * length, length);
    return source;
  }

  // the bed leans back for a moment under anything that matters
  function giveWay() {
    const g = under.gain, now = ctx.currentTime, v = g.value;
    g.cancelScheduledValues(now);
    g.setValueAtTime(v, now);
    g.setTargetAtTime(.6, now, .04);
    g.setTargetAtTime(1, now + .35, .3);
  }

  /**
   * A footfall. own:true is the player's (quiet, centred, a little left and right of centre by foot).
   * wet:0..1 lays a splash under it.
   */
  function step(surface, o = {}) {
    const name = SURFACE[surface] ?? 'step_stone';
    const level = (o.gain ?? 1) * (o.own ? .26 : .6);
    o = {...o, delay: (o.delay ?? 0) + Math.random() * .045};   // no two feet keep a metronome
    const rest = o.own ? {pan: o.pan ?? between(-.08, .08), wall: 0, reverb: .8} : {};
    if (o.wet && name !== 'step_water') play('step_water', {...o, ...rest, gain: level * o.wet * .6});
    // There is no snow take: gravel pressed down slow and dull, its crust a moment later.
    const snow = surface === 'snow' ? {rate: .74, lp: 3600} : {};
    if (surface === 'snow') play(name, {...o, ...rest, gain: level * .45, rate: .52, lp: 1500, delay: o.delay + .035});
    return play(name, {...o, ...rest, ...snow, gain: level});
  }

  /**
   * Someone else's body: call update() each frame with their position. Steps come from distance
   * walked, cloth rides every other step, and close and still you hear them breathe.
   */
  function person({surface = 'stone', stride = .72, wet = 0, gain: level = 1, breath = true} = {}) {
    let last = null, walked = stride * .6, next = stride, count = 0, breathAt = ctx.currentTime + between(1, 3);
    return {
      update(at, dt, o = {}) {
        const pos = xyz(at);
        const moved = last ? Math.hypot(pos[0] - last[0], pos[2] - last[2]) : 0;
        last = [...pos];
        if (moved > 3) return;           // a teleport or a cut, not a walk
        walked += moved;
        const d = Math.hypot(pos[0] - here[0], pos[1] - here[1], pos[2] - here[2]);
        if (walked >= next) {
          walked = 0;
          next = stride * between(.86, 1.14);
          step(o.surface ?? surface, {at: pos, wall: o.wall, wet: o.wet ?? wet, gain: level});
          if (++count % 2 === 0 && d < 9) play('cloth', {at: [pos[0], pos[1] + 1, pos[2]], wall: o.wall, gain: .3 * level});
        }
        if (breath && moved < dt * .15 && d < 6 && ctx.currentTime > breathAt) {
          breathAt = ctx.currentTime + between(3.2, 5.5);
          play('breath', {at: [pos[0], pos[1] + 1.55, pos[2]], wall: o.wall, gain: .3 * level});
        }
      },
    };
  }

  async function stray(name, o) {
    straying = true;
    const source = await play(name, {...o, dest: detail});
    if (source) source.addEventListener('ended', () => { straying = false; });
    else straying = false;
  }

  const around = (near, far) => {
    const a = between(0, Math.PI * 2), r = between(near, far);
    return [here[0] + Math.cos(a) * r, here[1] + between(-1.4, .3), here[2] + Math.sin(a) * r];
  };

  /** Runs itself four times a second; call it by hand only when rendering offline. */
  function tick() {
    if (closed || (ctx.state !== 'running' && !ctx.startRendering)) return;
    const now = ctx.currentTime;
    for (const entry of loops.values()) {
      if (!entry.data || !entry.level) continue;
      if (now >= entry.next - 1.2) segment(entry);
      if (now >= entry.swell) swell(entry, now);
    }
    const s = SCENES[scene];
    if (!s) return;
    if (s.drops && wet) {
      // near rain keeps its own weather, apart from the far rain
      if (now >= densityDue) { density = between(.4, 1.8); densityDue = now + between(5, 12); }
      if (now >= dropDue) {
        const [kinds, lo, hi, level] = s.drops;
        const busy = now < busyUntil;   // one thing at a time
        dropDue = now + between(lo, hi) / density * (held ? 3 : 1);
        if (!busy) play(kinds[Math.floor(Math.random() * kinds.length)],
          {at: around(.7, 2.6), gain: level * between(.5, 1.1) * (held ? .7 : 1), rate: between(.8, 1.25), dest: detail, delay: Math.random() * .24});
      }
    }
    for (const [name, [lo, hi, level, near, far]] of Object.entries(s.every)) {
      if (due[name] === undefined) { due[name] = now + between(lo * .25, hi * .7); continue; }
      if (now < due[name] || straying || held || now < busyUntil) continue;
      due[name] = now + between(lo, hi);
      stray(name, {at: around(near, far), gain: level, rate: between(.88, 1.08)});
    }
  }

  return {
    scenes: Object.keys(SCENES),
    send,               // connect your own nodes here for the room's reverb
    node: master,

    /** Fetch and decode ahead of time so the first step is not late. */
    load(name = scene) {
      const s = SCENES[name];
      const wanted = s ? [...Object.keys(s.beds), ...Object.keys(SPRITES)] : [...Object.keys(LOOPS), ...Object.keys(SPRITES)];
      return Promise.all(wanted.map(buffer));
    },

    /** Set a whole place: beds, room, walls and stray sounds. */
    scene(name, time = 2) {
      const s = SCENES[name];
      if (!s) return console.warn('space: no scene ' + name);
      if (name === scene) return;
      scene = name;
      due = {};
      dropDue = densityDue = 0;
      setRoom(s.room, time);
      indoors(s.indoor, Math.min(time, .9));
      for (const known of Object.keys(LOOPS)) bed(known, (s.beds[known] ?? 0) * (RAIN.includes(known) ? wet : 1), time);
      timer ||= setInterval(tick, 250);
    },

    /** How hard it rains: 0 dry (no rain, gutter or drops), 1 as the place was made, 1.6 heavy. */
    rain(amount, time = 2) {
      if (amount === wet) return;
      wet = amount;
      const s = SCENES[scene];
      if (s) for (const known of RAIN) bed(known, (s.beds[known] ?? 0) * wet, time);
    },

    bed, indoors, room: setRoom, play, step, person, tick,

    /** Player sliders, 0..1: 'ambience' (default .7) or 'effects' (default 1). Music and voices are the game's. */
    level(name, v) {
      if (!(name in levels)) throw new RangeError('Unknown level: ' + name);
      levels[name] = clamp(v);
      glide((name === 'ambience' ? ambience : effects).gain, levels[name], ctx.currentTime, .1);
    },

    /** While someone talks: the beds step back. */
    speaking(on) { glide(voiceDuck.gain, on ? .4 : 1, ctx.currentTime, on ? .2 : .8); },

    /** The silence after a line: the beds fall about 18 dB over a second, leaving a drop or two. */
    hold(on, time = 1) {
      held = on;
      glide(holdGain.gain, on ? .15 : 1, ctx.currentTime, on ? time : time * 2);
    },

    /** Dip the beds under a shot or a flash: db (negative), for `seconds`, back over `release`. */
    duck(db = -9, seconds = .3, release = .6) {
      const g = bedDuck.gain, now = ctx.currentTime;
      glide(g, Math.pow(10, db / 20), now, .03);
      g.setValueAtTime(Math.pow(10, db / 20), now + .03 + seconds);
      g.linearRampToValueAtTime(1, now + .03 + seconds + release);
    },

    /** Call each frame with the camera (anything with matrixWorld). */
    listener(camera) {
      const m = camera.matrixWorld.elements, L = ctx.listener;
      here[0] = m[12]; here[1] = m[13]; here[2] = m[14];
      right[0] = m[0]; right[1] = m[1]; right[2] = m[2];
      if (L.positionX) {
        L.positionX.value = m[12]; L.positionY.value = m[13]; L.positionZ.value = m[14];
        L.forwardX.value = -m[8]; L.forwardY.value = -m[9]; L.forwardZ.value = -m[10];
        L.upX.value = m[4]; L.upY.value = m[5]; L.upZ.value = m[6];
      } else {
        L.setPosition(m[12], m[13], m[14]);
        L.setOrientation(-m[8], -m[9], -m[10], m[4], m[5], m[6]);
      }
    },

    volume(v) { glide(master.gain, clamp(v, 0, 2), ctx.currentTime, .05); },

    dispose() {
      closed = true;
      clearInterval(timer);
      for (const e of loops.values()) { clearTimeout(e.stop); e.sources.forEach(s => s.stop()); }
      loops.clear();
      master.disconnect();
    },
  };
}
