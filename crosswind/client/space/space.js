// @ts-nocheck -- copied from the shared kit; edit it there.
// Places and bodies in sound, on plain Web Audio. See README.md for hookup. Nobody has listened to it yet.
//   const space = createSpace(ctx, out, {base})   space.scene('quay')   space.listener(camera)
//   space.step('stone', {own:true})   space.person({surface:'wood'}).update([x,y,z], dt)
//   space.indoors(1)  space.hold(true)  space.duck(-18, .4, .6)  space.play('creak', {at:[x,y,z], wall:1})
// `at` is world metres ([x,y,z] or {x,y,z}); `wall` is how many walls are in the way (0, 1, 2).

const LOOPS = {          // seconds of loop (each file carries 0.5 s of wrap-around at both ends)
  rain_open: 26, rain_roof: 26, rain_window: 26, water_lap: 26, water_hull: 24, wind_gust: 26, wind_howl: 24,
};
const OUTSIDE = new Set(['rain_open', 'water_lap', 'wind_gust']);   // muffled when you step indoors
const SPRITES = {        // [variations, slot seconds]
  step_stone: [10, .45], step_wood: [10, .5], step_metal: [10, .65], step_water: [10, .55],
  step_boot: [10, .45], step_gravel: [8, .48], cloth: [10, .65], breath: [6, 1.9], creak: [8, 2], drip: [10, .5],
};
const SURFACE = {stone: 'step_stone', cobble: 'step_stone', asphalt: 'step_stone', wood: 'step_wood',
  metal: 'step_metal', puddle: 'step_water', water: 'step_water', boot: 'step_boot', concrete: 'step_boot',
  gravel: 'step_gravel', snow: 'step_gravel'};

// rt: decay s, pre: first reflection s, damp: tail brightness Hz, wet: send level
const ROOMS = {
  open:       {rt: .5,  pre: .03,  damp: 3000, wet: .05},
  quay:       {rt: 1.1, pre: .055, damp: 2600, wet: .10},
  street:     {rt: 1.6, pre: .045, damp: 3200, wet: .18},
  wheelhouse: {rt: .32, pre: .004, damp: 3800, wet: .30},
  room:       {rt: .6,  pre: .008, damp: 4200, wet: .24},
  stone:      {rt: 1.8, pre: .018, damp: 3600, wet: .32},
  hall:       {rt: 2.8, pre: .03,  damp: 2800, wet: .36},
};

// beds: linear levels. every: [min s, max s, gain] for stray one-shots scattered around the listener.
const SCENES = {
  quay:       {room: 'quay', indoor: 0, beds: {rain_open: .28, water_lap: .20, wind_gust: .08},
               every: {creak: [9, 20, .22], drip: [3, 8, .12]}},
  deck:       {room: 'quay', indoor: 0, beds: {rain_open: .27, water_lap: .26, wind_gust: .13},
               every: {creak: [6, 13, .3], drip: [3, 7, .12]}},
  wheelhouse: {room: 'wheelhouse', indoor: .9, beds: {rain_open: .30, water_lap: .10, rain_window: .26,
               rain_roof: .18, water_hull: .16, wind_howl: .07}, every: {creak: [7, 15, .22]}},
  memory:     {room: 'open', indoor: 0, beds: {rain_open: .30, wind_gust: .12}, every: {}},
  sump:       {room: 'hall', indoor: .95, beds: {rain_open: .20, water_hull: .26},
               every: {drip: [.8, 2.6, .35], creak: [10, 22, .2]}},
  office:     {room: 'room', indoor: 1, beds: {rain_open: .26, rain_window: .24}, every: {creak: [14, 30, .1]}},
  vault:      {room: 'stone', indoor: 1, beds: {rain_open: .12, wind_howl: .08}, every: {drip: [1.5, 5, .3]}},
  ward:       {room: 'room', indoor: 1, beds: {rain_open: .26, rain_window: .18}, every: {creak: [12, 26, .1]}},
  heights:    {room: 'open', indoor: 0, beds: {rain_open: .28, wind_gust: .28, wind_howl: .10},
               every: {creak: [10, 20, .16]}},
  tower:      {room: 'room', indoor: .8, beds: {rain_open: .30, rain_window: .28, wind_howl: .16},
               every: {creak: [12, 24, .14]}},
  // Crosswind: beds sit low so footsteps read
  blackwater: {room: 'street', indoor: 0, beds: {rain_open: .20, water_lap: .12, wind_gust: .08},
               every: {drip: [2, 6, .2], creak: [12, 26, .14]}},
  cape:       {room: 'street', indoor: 0, beds: {water_lap: .22, wind_gust: .09},
               every: {creak: [10, 22, .16], drip: [5, 12, .12]}},
  ridge:      {room: 'open', indoor: 0, beds: {wind_gust: .24, wind_howl: .12}, every: {creak: [14, 30, .12]}},
  // Parallax: an empty dark city; the quiet is what lets you hear them coming
  blackout:   {room: 'street', indoor: 0, beds: {rain_open: .22, wind_howl: .05},
               every: {drip: [1.5, 5, .28], creak: [15, 35, .1]}},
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
  const bedDuck = gain(1);           // everything ambient, for duck()
  bedDuck.connect(master);
  const rainLift = gain(1);          // hold()
  const outLP = lowpass(20000), outGain = gain(1);
  outLP.connect(outGain).connect(rainLift).connect(bedDuck);
  const inside = gain(1);
  inside.connect(rainLift);
  const fx = gain(1);
  fx.connect(master);

  // Two convolvers so a room change can cross-fade without a click.
  const send = gain(1);
  const rooms = [0, 1].map(() => {
    const feed = gain(0), verb = ctx.createConvolver();
    send.connect(feed).connect(verb).connect(master);
    return {feed, verb};
  });
  let room = '', slot = 0;

  const files = new Map(), loops = new Map(), bags = new Map();
  let here = [0, 0, 0], right = [1, 0, 0], scene = null, timer = 0, held = false, closed = false, voices = 0;
  let due = {};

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

  /** Loop a bed at a level; 0 fades it out and stops it. */
  async function bed(name, level, time = 2) {
    if (!(name in LOOPS)) throw new RangeError('Unknown bed: ' + name);
    let entry = loops.get(name);
    if (!entry) {
      if (!level) return;
      entry = {level, gain: gain(0), source: null, stop: 0};
      entry.gain.connect(OUTSIDE.has(name) ? outLP : inside);
      loops.set(name, entry);
    }
    entry.level = level;
    clearTimeout(entry.stop);
    if (entry.source) glide(entry.gain.gain, level, ctx.currentTime, time);
    if (!level) {
      entry.stop = setTimeout(() => { entry.source?.stop(); entry.gain.disconnect(); loops.delete(name); }, time * 1000 + 100);
      return;
    }
    if (entry.source || entry.loading) return;
    entry.loading = true;
    const data = await buffer(name);
    entry.loading = false;
    if (!data || closed || loops.get(name) !== entry || entry.source) return;
    const source = ctx.createBufferSource();
    source.buffer = data;
    source.loop = true;
    source.loopStart = .5;
    source.loopEnd = .5 + LOOPS[name];
    source.connect(entry.gain);
    source.start(0, .5 + Math.random() * (LOOPS[name] - .1));
    entry.source = source;
    glide(entry.gain.gain, entry.level, ctx.currentTime, time);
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
  function place({at, wall, pan, distance, gain: level = 1, dest = fx, reverb = 1}) {
    const pos = at && xyz(at);
    const d = pos ? Math.hypot(pos[0] - here[0], pos[1] - here[1], pos[2] - here[2]) : distance ?? 0;
    const walls = wall ?? (pos && opts.walls ? opts.walls(here, pos) : 0);
    const nodes = [];
    const filter = lowpass(19000 / (1 + d * .07) * Math.pow(.11, walls));
    const volume = gain(level * Math.pow(10, -5 * walls / 20) / (pos ? 1 : 1 + d * .1));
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
      // the room answers from all round, and falls off more slowly than the direct sound
      const wet = gain(reverb * (pos ? 2 / (2 + d * .4) : 1));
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

  /**
   * A footfall. own:true is the player's (quiet, centred, a little left and right of centre by foot).
   * wet:0..1 lays a splash under it.
   */
  function step(surface, o = {}) {
    const name = SURFACE[surface] ?? 'step_stone';
    const level = (o.gain ?? 1) * (o.own ? .4 : .8);
    const rest = o.own ? {pan: o.pan ?? between(-.08, .08), wall: 0, reverb: .8} : {};
    if (o.wet && name !== 'step_water') play('step_water', {...o, ...rest, gain: level * o.wet * .6});
    return play(name, {...o, ...rest, gain: level});
  }

  /**
   * Someone else's body: call update() each frame with their position. Steps come from distance
   * walked, cloth rides every other step, and close and still you hear them breathe.
   */
  function person({surface = 'stone', stride = .72, wet = 0, gain: level = 1, breath = true} = {}) {
    let last = null, walked = stride * .6, count = 0, breathAt = ctx.currentTime + between(1, 3);
    return {
      update(at, dt, o = {}) {
        const pos = xyz(at);
        const moved = last ? Math.hypot(pos[0] - last[0], pos[2] - last[2]) : 0;
        last = [...pos];
        if (moved > 3) return;           // a teleport or a cut, not a walk
        walked += moved;
        const d = Math.hypot(pos[0] - here[0], pos[1] - here[1], pos[2] - here[2]);
        if (walked >= stride) {
          walked = 0;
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

  function stray() {
    if (!scene || held || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    for (const [name, [lo, hi, level]] of Object.entries(SCENES[scene].every)) {
      if (due[name] === undefined) { due[name] = now + between(lo * .3, hi); continue; }
      if (now < due[name]) continue;
      due[name] = now + between(lo, hi);
      const a = between(0, Math.PI * 2), r = between(2.5, 9);
      play(name, {at: [here[0] + Math.cos(a) * r, here[1] + between(-1, 1.5), here[2] + Math.sin(a) * r], gain: level, rate: between(.85, 1.1)});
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
      setRoom(s.room, time);
      indoors(s.indoor, Math.min(time, .9));
      for (const known of Object.keys(LOOPS)) bed(known, s.beds[known] ?? 0, time);
      timer ||= setInterval(stray, 250);
    },

    bed, indoors, room: setRoom, play, step, person,

    /** The silence after a line: stray sounds stop, the water draws back, the rain stays and comes forward. */
    hold(on, time = 1.2) {
      held = on;
      const now = ctx.currentTime;
      glide(rainLift.gain, on ? 1.3 : 1, now, time);
      const water = loops.get('water_lap');
      if (water?.source) glide(water.gain.gain, on ? water.level * .4 : water.level, now, time);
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
      here = [m[12], m[13], m[14]];
      right = [m[0], m[1], m[2]];
      const ahead = [-m[8], -m[9], -m[10]], up = [m[4], m[5], m[6]];
      if (L.positionX) {
        [L.positionX.value, L.positionY.value, L.positionZ.value] = here;
        [L.forwardX.value, L.forwardY.value, L.forwardZ.value] = ahead;
        [L.upX.value, L.upY.value, L.upZ.value] = up;
      } else {
        L.setPosition(...here);
        L.setOrientation(...ahead, ...up);
      }
    },

    volume(v) { glide(master.gain, clamp(v, 0, 2), ctx.currentTime, .05); },

    dispose() {
      closed = true;
      clearInterval(timer);
      for (const e of loops.values()) { clearTimeout(e.stop); e.source?.stop(); }
      loops.clear();
      master.disconnect();
    },
  };
}
