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

// A feeling is brows, lids and mouth together. Names without Left/Right move both sides. Values are in real-face
// ARKit units (as captured performance gives them); GAIN below turns them into what these heads need.
const FEEL = {
  neutral: {},
  worry: { browInnerUp: 1, browDownLeft: .45, browDownRight: .25, eyeWide: .16, eyeSquint: .25, mouthFrown: .26, mouthStretch: .22, mouthPress: .18 },
  grief: { browInnerUp: 1, browDown: .25, eyeSquint: .5, cheekSquint: .2, eyeBlink: .05, mouthFrown: .3, mouthShrugLower: .35, mouthStretch: .3, noseSneer: .15, mouthUpperUp: .12, eyeLookDown: .15, jawOpen: .04 },
  anger: { browDown: .82, eyeSquint: .52, eyeWide: .38, noseSneer: .65, mouthPress: .5, mouthFrown: .35, jawForward: .4, mouthUpperUp: .25, mouthShrugUpper: .2 },
  fear: { browInnerUp: .9, browOuterUp: .75, eyeWide: 1, mouthStretch: .55, jawOpen: .2, mouthFrown: .15, mouthUpperUp: .1 },
  warm: { mouthSmileLeft: .92, mouthSmileRight: .8, cheekSquint: .85, eyeSquint: .55, mouthDimple: .3, browInnerUp: .1, browOuterUp: .12 },
  tired: { eyeBlink: .38, browInnerUp: .28, browOuterUp: .22, mouthFrown: .1, eyeLookDown: .2, jawOpen: .1 },
};
// Rocketbox shapes travel far less than a real face (measured against the ARKit-named rig of Audio2Face-3D:
// brows down a quarter, smiles and frowns under half). Each number was then looked at alone on the head and pulled
// back to where the mesh still holds together.
const GAIN = {
  browDown: 1.7, browInnerUp: 1.35, browOuterUp: 1.45, cheekSquint: 1.3, eyeSquint: 1, eyeWideLeft: 1.8, eyeWideRight: 1.2, eyeLookDown: 2.4,
  jawOpen: 1.15, jawForward: 1.4, mouthClose: .7, mouthFunnel: 1.15, mouthPucker: 2.1, mouthSmile: 1.9, mouthFrownLeft: 1.8, mouthFrownRight: 2.6,
  mouthDimple: 1.7, mouthStretchLeft: 1.6, mouthStretchRight: 2.1, mouthRollUpper: 1.3, mouthShrugLower: .7, mouthPressLeft: 1.8, mouthPressRight: 1.3,
  mouthLowerDownLeft: 1.35, mouthLowerDownRight: 1.7, mouthUpperUpLeft: 1.3, mouthUpperUpRight: 1.6, noseSneerLeft: 2, noseSneerRight: 1.7,
};
const gain = Float32Array.from(ARKIT, n => GAIN[n] ?? GAIN[n.replace(/(Left|Right)$/, '')] ?? 1);
const mouth = ARKIT.map(n => /^(jaw|mouth|tongue|cheekPuff)/.test(n));
const table = {};
for (const [name, set] of Object.entries(FEEL)) {
  const v = table[name] = new Float32Array(N);
  for (const [k, w] of Object.entries(set)) {
    for (const full of k in ID ? [k] : [k + 'Left', k + 'Right']) v[ID[full]] = w;
  }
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

// A blink, t seconds in: shut fast, hardly held, opening slower and easing to rest. 0.16 s in all.
const SHUT = .05, HELD = .015, OPEN = .095, BLINK = SHUT + HELD + OPEN;
const lidAt = t => t <= 0 || t >= BLINK ? 0 : t < SHUT ? (t / SHUT) ** 2 * (3 - 2 * t / SHUT)
  : t < SHUT + HELD ? 1 : (1 - (t - SHUT - HELD) / OPEN) ** 2;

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

  let moodRate = 2.2, mode = 'say', track = null, clock = null, wasTime = 0, speechW = 0;
  let blinkAt = .6 + rand() * 3, blinkT = -1, again = false, depth = 1, after = 0, spoke = false;
  let microT = 0, microId = ID.browInnerUp, microW = 0, microNext = 2 + rand() * 4;
  let t = rand() * 100;
  const curves = new Float32Array(N), known = [];
  const motion = { pitch: 0, yaw: 0, roll: 0, gazeX: 0, gazeY: 0, breath: 0 };
  // shown: the take's motion, plus the little roll of the eyeball under a closed lid
  const shown = { ...motion };
  const out = { motion: shown, speaking: 0, blink: 0 };
  const skew = (rand() < .5 ? -1 : 1) * (.005 + rand() * .005); // one lid leads the other by 5 to 10 ms
  // about one blink in five does not quite close
  const startBlink = () => { blinkT = 0; depth = rand() < .18 ? .55 + rand() * .25 : .97 + rand() * .03; };

  const set = (id, v) => { if (v > now[id]) now[id] = v; };
  return {
    out,
    feel(name, weight = 1, seconds = 1.2) {
      const src = table[name] || table.neutral;
      for (let i = 0; i < N; i++) want[i] = src[i] * weight;
      moodRate = 3 / Math.max(.05, seconds);
    },
    // mode 'listen': the same take played on somebody who is hearing it
    say(data, time, how = 'say') {
      mode = how;
      track = data ? decode(data) : null;
      clock = time || null;
      known.length = 0;
      if (track) for (const k in track.ch) if (ID[k] !== undefined) known.push(ID[k], track.ch[k]);
    },
    blinkNow() { if (blinkT < 0) startBlink(); },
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

      let time = -1e9;
      if (track && clock) time = clock();
      // a performed take (round2/real/face-acting/src/perform.py) starts `lead` seconds before its sound: breath, brows and eyes move first
      const lead = track?.lead ?? 0;
      const live = time >= -lead && time < (track?.dur ?? (track ? Object.values(track.ch)[0].length / track.fps : 0));
      speechW = Math.max(0, Math.min(1, speechW + (live ? dt / .1 : -dt / .2)));
      if (live) wasTime = time;
      let blinkCurve = 0;
      if (track?.perf && speechW > 0) {
        const f = (wasTime + lead - (mode === 'listen' ? .45 : 0)) * track.fps;
        curves.fill(0);
        for (let i = 0; i < known.length; i += 2) curves[known[i]] = at(known[i + 1], Math.max(0, f)) / 255;
        for (let id = 0; id < N; id++) {
          const name = ARKIT[id], v = curves[id];
          if (mode === 'listen') {   // takes it in: some of the brow and eye, half a second late, mouth mostly still
            const share = /^(brow|eyeSquint|eyeWide|cheekSquint)/.test(name) ? .5 : /^mouth(Frown|Smile|Press)/.test(name) ? .35 : 0;
            now[id] += (v * share - now[id] * share * .5) * speechW;
          } else if (name.startsWith('eyeBlink')) blinkCurve = Math.max(blinkCurve, v * speechW);
          else now[id] += (v - now[id]) * speechW;   // the take owns the whole face
        }
      } else if (track && speechW > 0) {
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
        const a = mode === 'listen' && key !== 'breath' ? null : key === 'breath' ? track?.ch.breath : mo?.[key];
        const f = !a || !live ? 0 : Math.max(0, (time + lead) * track.fps);
        const v = !a || !live ? 0 : key === 'breath' ? at(a, f) / 255 : (at(a, f) - 128) / 127 * .4;
        motion[key] += (v - motion[key]) * (1 - Math.exp(-(key.startsWith('gaze') ? 40 : 12) * dt));
      }

      // blinks. People blink as they finish what they are saying, seldom while they listen hard, sometimes twice
      if (spoke && !live && mode === 'say' && rand() < .7) blinkAt = Math.min(blinkAt, .12);
      spoke = live;
      blinkAt -= dt * (mode === 'listen' && live ? .4 : 1);
      if (blinkAt <= 0 && blinkT < 0 && !(track?.perf && live && mode === 'say')) {
        startBlink();
        blinkAt = 1.6 + rand() * 4.2; again = rand() < .12;
      }
      let lidL = blinkCurve, lidR = blinkCurve;
      if (blinkT >= 0) {
        blinkT += dt;
        lidL = Math.max(lidL, lidAt(blinkT - Math.max(0, skew)) * depth);
        lidR = Math.max(lidR, lidAt(blinkT - Math.max(0, -skew)) * depth);
        if (blinkT > BLINK + Math.abs(skew)) {
          blinkT = -1;
          if (again) { blinkAt = .06 + rand() * .06; again = false; }
        }
      }
      const lid = Math.max(lidL, lidR);
      out.blink = lid;
      // the skin round the eye goes with the lid, a little behind it: lower lid in and up, cheek tight, brow down
      // a hair. (Under GAIN these come to about .12 of each shape.)
      after += (lid - after) * (1 - Math.exp(-dt / .022));
      if (after > .001) for (const side_ of ['Left', 'Right']) {
        for (const [name, k] of [['eyeSquint', .13], ['cheekSquint', .1], ['browDown', .07]]) {
          const id = ID[name + side_];
          now[id] = Math.min(1, now[id] + k * after);
        }
      }
      Object.assign(shown, motion);
      shown.gazeY -= .09 * after; // the eyeball turns down under the closed lid

      // eyes: lids follow the gaze
      if (gaze) {
        const down = Math.max(0, -gaze.pitch) * 1.6, up = Math.max(0, gaze.pitch) * 1.4;
        for (const s of ['Left', 'Right']) {
          set(ID['eyeLookDown' + s], Math.min(.45, down * .7));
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
      } else {
        now[ID.eyeBlinkLeft] += (1 - now[ID.eyeBlinkLeft]) * lidL;
        now[ID.eyeBlinkRight] += (1 - now[ID.eyeBlinkRight]) * lidR;
      }

      for (let s = 0; s < slots.length; s++) {
        const { mesh, map } = slots[s], inf = mesh.morphTargetInfluences;
        // old lip files carry their own boost for the mouth: hand the mouth over to them as the speech fades in
        const own = track && !track.perf ? speechW : 0;
        for (let i = 0; i < N; i++) if (map[i] >= 0) inf[map[i]] = now[i] * (mouth[i] ? gain[i] + (1 - gain[i]) * own : gain[i]);
      }
      return out;
    },
  };
}
