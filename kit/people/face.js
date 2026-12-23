// face.js: everything that moves on a face. ARKit morphs (AK_nn_Name on the Rocketbox heads), eyes, blinks,
// feelings, and the games' recorded mouth curves (the same files kit/lips makes; see kit/lips/README.md).
// No imports: acting.js owns bones, this owns morph weights.

const ARKIT = ('browDownLeft browDownRight browInnerUp browOuterUpLeft browOuterUpRight cheekPuff cheekSquintLeft cheekSquintRight ' +
  'eyeBlinkLeft eyeBlinkRight eyeLookDownLeft eyeLookDownRight eyeLookInLeft eyeLookInRight eyeLookOutLeft eyeLookOutRight ' +
  'eyeLookUpLeft eyeLookUpRight eyeSquintLeft eyeSquintRight eyeWideLeft eyeWideRight jawForward jawLeft jawOpen jawRight ' +
  'mouthClose mouthDimpleLeft mouthDimpleRight mouthFrownLeft mouthFrownRight mouthFunnel mouthLeft mouthLowerDownLeft ' +
  'mouthLowerDownRight mouthPressLeft mouthPressRight mouthPucker mouthRight mouthRollLower mouthRollUpper mouthShrugLower ' +
  'mouthShrugUpper mouthSmileLeft mouthSmileRight mouthStretchLeft mouthStretchRight mouthUpperUpLeft mouthUpperUpRight ' +
  'noseSneerLeft noseSneerRight tongueOut').split(' ');
const ID = Object.fromEntries(ARKIT.map((n, i) => [n, i]));
const N = ARKIT.length;

// A feeling is brows, lids and mouth together. Names without Left/Right move both sides. Kept well under 1 so a
// close-up reads as a person holding something in, not a mask.
const FEEL = {
  neutral: {},
  worry: { browInnerUp: .75, browDown: .18, eyeWide: .08, eyeSquint: .12, mouthFrown: .14, mouthPress: .16 },
  grief: { browInnerUp: 1, browDown: .22, eyeSquint: .42, eyeBlink: .08, mouthFrown: .2, mouthShrugLower: .02, mouthStretch: .18, noseSneer: .1, eyeLookDown: .15 },
  anger: { browDown: .95, eyeSquint: .42, eyeWide: .18, noseSneer: .42, mouthPress: .3, mouthFrown: .16, jawForward: .16, mouthUpperUp: .1 },
  fear: { browInnerUp: .85, browOuterUp: .4, eyeWide: .42, mouthStretch: .32, jawOpen: .12, mouthFrown: .1 },
  warm: { mouthSmile: .46, cheekSquint: .42, eyeSquint: .24, mouthDimple: .16, browInnerUp: .1 },
  tired: { eyeBlink: .2, browDown: .08, browInnerUp: .2, mouthFrown: .08, eyeLookDown: .14, jawOpen: .03 },
};
const table = {};
for (const [name, set] of Object.entries(FEEL)) {
  const v = table[name] = new Float32Array(N);
  for (const [k, w] of Object.entries(set)) for (const full of k in ID ? [k] : [k + 'Left', k + 'Right']) v[ID[full]] = w;
}

function decode(track) {
  if (track._ready) return track;
  for (const set of [track.ch, track.mo ?? {}]) for (const k in set) {
    if (typeof set[k] === 'string') set[k] = Uint8Array.from(atob(set[k]), c => c.charCodeAt(0));
  }
  track._ready = true;
  return track;
}
const at = (a, f) => {
  const i = Math.max(0, Math.min(a.length - 1, f | 0)), j = Math.min(a.length - 1, i + 1);
  return a[i] + (a[j] - a[i]) * (f - i);
};

export function createFace(person, rand) {
  const slots = [];
  for (const mesh of person.morphs) {
    const map = new Int16Array(N).fill(-1);
    for (const [name, index] of Object.entries(mesh.morphTargetDictionary)) {
      const m = /^AK_\d+_(.)(.*)$/.exec(name);
      const id = m ? ID[m[1].toLowerCase() + m[2]] : ID[name];
      if (id !== undefined) map[id] = index;
    }
    slots.push({ mesh, map });
  }
  const now = new Float32Array(N), mood = new Float32Array(N), want = new Float32Array(N);
  const side = new Float32Array(N).fill(1);
  const tilt = (rand() - .5) * .28;   // no face moves the same on both sides
  ARKIT.forEach((n, i) => { side[i] = n.endsWith('Left') ? 1 + tilt : n.endsWith('Right') ? 1 - tilt : 1; });

  let moodRate = 2.2, track = null, clock = null, wasTime = 0, speechW = 0;
  let blinkAt = .6 + rand() * 3, blinkT = -1, again = false;
  let microT = 0, microId = ID.browInnerUp, microW = 0, microNext = 2 + rand() * 4;
  let t = rand() * 100;
  const curves = new Float32Array(N), known = [];
  const motion = { pitch: 0, yaw: 0, roll: 0, gazeX: 0, gazeY: 0, breath: 0 };
  const out = { motion, speaking: 0, blink: 0 };

  const set = (id, v) => { if (v > now[id]) now[id] = v; };
  return {
    out,
    feel(name, weight = 1, seconds = 1.2) {
      const src = table[name] || table.neutral;
      for (let i = 0; i < N; i++) want[i] = src[i] * weight;
      moodRate = 3 / Math.max(.05, seconds);
    },
    say(data, time) {
      track = data ? decode(data) : null;
      clock = time || null;
      known.length = 0;
      if (track) for (const k in track.ch) if (ID[k] !== undefined) known.push(ID[k], track.ch[k]);
    },
    blinkNow() { if (blinkT < 0) blinkT = 0; },
    // gaze: {yaw, pitch} of the eyes inside the head (radians, + is the person's left / up); dead: the face goes slack
    update(dt, gaze, dead, strain) {
      t += dt;
      const k = 1 - Math.exp(-moodRate * dt);
      for (let i = 0; i < N; i++) { mood[i] += (want[i] - mood[i]) * k; now[i] = mood[i] * side[i]; }

      // small life: a brow that lifts, lips that press, a swallow
      microNext -= dt;
      if (microNext <= 0) {
        microNext = 1.8 + rand() * 4.5;
        const pick = [ID.browInnerUp, ID.browOuterUpLeft, ID.browOuterUpRight, ID.mouthPressLeft, ID.eyeSquintLeft, ID.mouthDimpleRight];
        microId = pick[rand() * pick.length | 0]; microT = 0; microW = .08 + rand() * .14;
      }
      microT += dt;
      if (microT < 1.1) set(microId, mood[microId] + microW * Math.sin(Math.PI * microT / 1.1) ** 2);
      set(ID.mouthClose, .02);

      let time = -1;
      if (track && clock) time = clock();
      const live = time >= 0 && time < (track?.dur ?? (track ? Object.values(track.ch)[0].length / track.fps : 0));
      speechW = Math.max(0, Math.min(1, speechW + (live ? dt / .1 : -dt / .2)));
      if (live) wasTime = time;
      let blinkCurve = 0;
      if (track && speechW > 0) {
        const f = wasTime * track.fps;
        curves.fill(0);
        for (let i = 0; i < known.length; i += 2) curves[known[i]] = at(known[i + 1], f) / 255;
        for (let i = 0; i < known.length; i += 2) {
          const id = known[i], name = ARKIT[id], v = curves[id] * speechW;
          if (name.startsWith('eyeBlink')) blinkCurve = Math.max(blinkCurve, v);
          else if (name.startsWith('brow')) now[id] = Math.min(1, now[id] + v * (1 - .7 * now[id]));
          else if (/^(jaw|mouth|tongue|cheekPuff)/.test(name)) {
            const keep = name === 'jawOpen' ? 0 : /Smile|Frown/.test(name) ? .55 : .2;
            // these heads move less than the curves assume: open the jaw and lips a little further
            now[id] = Math.min(1, now[id] * (1 - speechW * (1 - keep)) + v * (name === 'jawOpen' ? 1.45 : /Pucker|Funnel/.test(name) ? .6 : /Press|Close/.test(name) ? 1 : 1.2));
          } else set(id, v);
        }
      }
      out.speaking = live ? curves[ID.jawOpen] : 0;
      const mo = track?.mo;
      for (const key of ['pitch', 'yaw', 'roll', 'gazeX', 'gazeY', 'breath']) {
        const a = key === 'breath' ? track?.ch.breath : mo?.[key];
        const v = !a || !live ? 0 : key === 'breath' ? at(a, time * track.fps) / 255 : (at(a, time * track.fps) - 128) / 127 * .4;
        motion[key] += (v - motion[key]) * (1 - Math.exp(-(key.startsWith('gaze') ? 40 : 12) * dt));
      }

      // blinks: fast shut, slower open, sometimes twice
      blinkAt -= dt;
      if (blinkAt <= 0 && blinkT < 0) { blinkT = 0; blinkAt = 1.6 + rand() * 4.2; again = rand() < .12; }
      let lid = 0;
      if (blinkT >= 0) {
        blinkT += dt;
        lid = blinkT < .07 ? blinkT / .07 : Math.max(0, 1 - (blinkT - .07) / .13);
        if (blinkT > .2) { blinkT = again ? 0 : -1; again = false; }
      }
      lid = Math.max(lid, blinkCurve);
      out.blink = lid;

      // eyes: lids follow the gaze
      if (gaze) {
        const down = Math.max(0, -gaze.pitch) * 1.6, up = Math.max(0, gaze.pitch) * 1.4;
        for (const s of ['Left', 'Right']) {
          set(ID['eyeLookDown' + s], Math.min(.8, down));
          set(ID['eyeLookUp' + s], Math.min(.6, up));
        }
      }
      if (strain) {
        set(ID.browDownLeft, strain * .55); set(ID.browDownRight, strain * .55);
        set(ID.eyeSquintLeft, strain * .6); set(ID.eyeSquintRight, strain * .6);
        set(ID.mouthStretchLeft, strain * .4); set(ID.mouthStretchRight, strain * .4); set(ID.jawOpen, strain * .18);
      }
      if (dead) {
        now.fill(0);
        now[ID.jawOpen] = .16; now[ID.eyeBlinkLeft] = .82; now[ID.eyeBlinkRight] = .88; now[ID.browInnerUp] = .15;
      } else for (const id of [ID.eyeBlinkLeft, ID.eyeBlinkRight]) now[id] = now[id] + (1 - now[id]) * lid;

      for (let s = 0; s < slots.length; s++) {
        const { mesh, map } = slots[s], inf = mesh.morphTargetInfluences;
        for (let i = 0; i < N; i++) if (map[i] >= 0) inf[map[i]] = now[i];
      }
      return out;
    },
  };
}
