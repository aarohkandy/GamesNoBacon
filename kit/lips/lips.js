// lips.js: plays kit/lips face curves on a head, on the audio clock. Works with ARKit-named heads and the MPFB bodies.
//   const track = await loadTrack(new URL('<id>.json', dir))   // id = the voice file's name = dialogueId(speaker, text)
//   const lips = createLips(model)                             // one per actor
//   every frame, AFTER anything else that writes morphs:  const {breath} = lips.apply(speech, dt)
//   speech = {track, time: audio.currentTime} while the take plays, else null (the mouth eases shut).
// While speaking, owns jaw*/mouth*/tongueOut/cheekPuff and the blinks; brows, squint and nose are added to what is there.
// lips.motion(speech, dt) gives the head nods, drift and eye jumps that go with the take.

const files = new Map();
export function loadTrack(url) {
  const key = String(url);
  if (!files.has(key)) files.set(key, fetch(url).then(r => {
    if (!r.ok) throw new Error('No lip data: ' + key);
    return r.json();
  }).then(data => {
    for (const set of [data.ch, data.mo ?? {}]) for (const name in set) set[name] = Uint8Array.from(atob(set[name]), c => c.charCodeAt(0));
    return data;
  }).catch(error => { files.delete(key); throw error; }));
  return files.get(key);
}

/** Every channel at `time` seconds, linearly between frames. */
export function sample(track, time, out = {}) {
  for (const name in track.ch) {
    const a = track.ch[name], f = Math.min(a.length - 1, Math.max(0, time * track.fps)), i = f | 0;
    out[name] = (a[i] + (a[Math.min(a.length - 1, i + 1)] - a[i]) * (f - i)) / 255;
  }
  return out;
}

// Older heads carry fewer, differently named morphs; each takes the strongest of the channels
// it stands for that the mesh does not also have under its own ARKit name.
const STANDS = {
  blinkL: ['eyeBlinkLeft'], blinkR: ['eyeBlinkRight'], mouthPucker: ['mouthPucker', 'mouthFunnel'],
  mouthWide: ['mouthStretchLeft', 'mouthStretchRight', 'mouthSmileLeft', 'mouthSmileRight'],
  browUp: ['browInnerUp', 'browOuterUpLeft'], browUpL: ['browInnerUp', 'browOuterUpLeft'], browUpR: ['browInnerUp', 'browOuterUpRight'],
};
// How much of the mood's mouth shows through speech.
const KEEP = { mouthSmileLeft: .7, mouthSmileRight: .7, mouthFrownLeft: .6, mouthFrownRight: .6, mouthShrugLower: .4, jawOpen: 0 };
const BLINK = /^(eyeBlink|blink)/, FACE = /^(jaw|mouth|tongue|cheek|eyeBlink|blink|brow|noseSneer|eyeSquint|eyeWide|eyeLook(Up|Down))/;
const STRONGER = /^(cheekSquint|noseSneer|eyeSquint|eyeWide|eyeLook)/;
const MOTION = ['pitch', 'yaw', 'roll', 'gazeX', 'gazeY'];

export function createLips(model) {
  const meshes = [];
  model.traverse(o => { if (o.morphTargetDictionary && o.morphTargetInfluences) meshes.push(o); });
  const slots = [];
  for (const mesh of meshes) for (const [name, index] of Object.entries(mesh.morphTargetDictionary)) {
    const from = STANDS[name]?.filter(k => k === name || !(k in mesh.morphTargetDictionary)) ?? [name];
    if (from.length && FACE.test(name)) slots.push({ mesh, index, name, from, under: 0, wrote: NaN, last: 0, since: 9 });
  }
  const now = {};
  let weight = 0, clock = 0, playing = null;

  const cue = { pitch: 0, yaw: 0, roll: 0, gazeX: 0, gazeY: 0, breath: 0 };

  return {
    // Head and eyes that go with the take, in radians: pitch + is chin down, gazeY + is up, gazeX is sideways.
    // Add them to the pose and the look target; eased back to 0 without speech. Call once a frame.
    motion(speech, dt = 1 / 60) {
      const track = speech?.track, f = track ? Math.max(0, speech.time * track.fps) : 0;
      for (const name of [...MOTION, 'breath']) {
        const a = name === 'breath' ? track?.ch.breath : track?.mo?.[name];
        const at = a ? a[Math.min(a.length - 1, f | 0)] : 0;
        const want = !a ? 0 : name === 'breath' ? at / 255 : (at - 128) / 127 * .4;
        const rate = !track ? 4 : name.startsWith('gaze') ? 45 : 14;   // eyes jump, heads ease
        cue[name] = dt > 0 ? cue[name] + (want - cue[name]) * (1 - Math.exp(-rate * dt)) : want;
      }
      return cue;
    },
    apply(speech, dt = 1 / 60) {
      if (speech?.track) {
        // media clocks step unevenly: run our own and keep it pinned to theirs
        const drift = speech.time - clock;
        if (speech.track !== playing || Math.abs(drift) > .08 || dt <= 0) clock = speech.time;
        else clock += Math.min(dt, .05) + (speech.time - clock - dt) * .15;
        playing = speech.track;
        for (const k in now) now[k] = 0;
        sample(playing, clock, now);
        weight = dt > 0 ? Math.min(1, weight + dt / .12) : 1;
      } else {
        weight = dt > 0 ? Math.max(0, weight - dt / .2) : 0;
      }
      for (const s of slots) {
        const current = s.mesh.morphTargetInfluences[s.index];
        // if someone else wrote this morph since our last frame, that is the face underneath
        if (current !== s.wrote) s.under = current;
        let ours = 0;
        for (const k of s.from) ours = Math.max(ours, now[k] || 0);
        if (speech?.track) s.last = ours; else ours = s.last;
        ours *= speech?.track ? 1 : weight;
        // speech is at full strength at once (the curves start from rest); what was on the mouth steps back
        let value;
        if (BLINK.test(s.name)) {
          // never hold the lid open against the blink underneath: skin.js shades the eyeball as if it were shut,
          // which turns both eyes black. Instead the take skips a blink that would follow one of those.
          s.since = s.under > .45 ? 0 : s.since + dt;
          value = Math.max(s.under, s.since < 1 && ours > .2 ? .2 : ours);
        } else if (s.name.startsWith('brow')) value = Math.min(1, s.under + ours * (1 - .7 * s.under));
        else if (STRONGER.test(s.name)) value = Math.max(s.under, ours);
        else if (/^mouth(Smile|Frown)/.test(s.name)) value = Math.max(s.under * (1 - weight * (1 - KEEP[s.name])), ours);
        else value = Math.min(1, s.under * (1 - weight * (1 - (KEEP[s.name] ?? .25))) + ours);
        s.mesh.morphTargetInfluences[s.index] = s.wrote = value;
      }
      return { breath: speech?.track ? now.breath || 0 : 0 };
    },
  };
}
