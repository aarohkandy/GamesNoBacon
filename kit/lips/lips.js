// lips.js: plays kit/lips face curves on a head, on the audio clock. Works with ARKit-named heads and the MPFB bodies.
//   const track = await loadTrack(new URL('<id>.json', dir))   // id = the voice file's name = dialogueId(speaker, text)
//   const lips = createLips(model)                             // one per actor
//   every frame, AFTER anything else that writes morphs:  const {breath} = lips.apply(speech, dt)
//   speech = {track, time: audio.currentTime} while the take plays, else null (the mouth eases shut).
// While speaking, owns jaw*/mouth*/tongueOut/cheekPuff; blinks and brow accents are added on top of what is there.

const files = new Map();
export function loadTrack(url) {
  const key = String(url);
  if (!files.has(key)) files.set(key, fetch(url).then(r => {
    if (!r.ok) throw new Error('No lip data: ' + key);
    return r.json();
  }).then(data => {
    for (const name in data.ch) data.ch[name] = Uint8Array.from(atob(data.ch[name]), c => c.charCodeAt(0));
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
const ADDED = /^(eyeBlink|blink|brow|cheekSquint)/;

export function createLips(model) {
  const meshes = [];
  model.traverse(o => { if (o.morphTargetDictionary && o.morphTargetInfluences) meshes.push(o); });
  const slots = [];
  for (const mesh of meshes) for (const [name, index] of Object.entries(mesh.morphTargetDictionary)) {
    const from = STANDS[name]?.filter(k => k === name || !(k in mesh.morphTargetDictionary)) ?? [name];
    if (from.length && /^(jaw|mouth|tongue|cheek|eyeBlink|blink|brow)/.test(name)) slots.push({ mesh, index, name, from, under: 0, wrote: NaN, last: 0 });
  }
  const now = {};
  let weight = 0, clock = 0, playing = null;

  return {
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
        const value = s.name.startsWith('brow') ? Math.min(1, s.under + ours)
          : ADDED.test(s.name) ? Math.max(s.under, ours)
            : Math.min(1, s.under * (1 - weight * (1 - (KEEP[s.name] ?? .25))) + ours);
        s.mesh.morphTargetInfluences[s.index] = s.wrote = value;
      }
      return { breath: speech?.track ? now.breath || 0 : 0 };
    },
  };
}
