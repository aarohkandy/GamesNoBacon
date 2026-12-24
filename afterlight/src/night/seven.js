// Number Seven (PLAN 4.1). Before she boards: the old man's door on South Quay, and his kitchen in the dark.
// He could not see for crying; she was the only one who watched. Her lantern is in her hand, it is the only
// warm light in the room, and the player holds it on what she saw.
import * as T from 'three';
import { mountAct } from '../film/hold.js';
import { take, put } from '../film/acting/held.js';
import { seat } from '../film/acting/seat.js';
import { nightKitchen, darkDoor, roomProxy } from './seven-night.js';

const V = (x, y, z) => new T.Vector3(x, y, z);
const UP = V(0, 1, 0);
const smooth = T.MathUtils.smoothstep, lerp = T.MathUtils.lerp;
// where she stands: close to where the eyes of the afterlight were
const EYE = V(-.05, 1.55, 1.2), LOOK = V(-.3, .98, -.9), FOV = 42;
// what she saw, and the one thing she did not
const SPOTS = {
  flour:{at:V(-.14, .8, -.42), name:'the table'},
  window:{at:V(-.3, 1.55, -1.86), name:'the window'},
  wall:{at:V(.95, 1.35, -1.86), name:'the bare wall'},
  floor:{at:V(.6, .02, -1.2), name:'the floor where he stood'},
};
const DWELL = .9, IDLE = 14;
// his chair: the one against the left wall, its seat
const CHAIR = V(-1.17, .47, -.53), CHAIR_YAW = 1.32;

const STYLE = `
.night > .seven-veil {position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity .7s}
.night > .seven-veil.on {opacity:1}
.night > .seven-touch {position:absolute;inset:0;touch-action:none;cursor:none}
.night > .seven-dwell {position:absolute;left:0;top:0;width:56px;height:56px;margin:-28px 0 0 -28px;pointer-events:none;opacity:0;transition:opacity .25s}
.night > .seven-dwell.on {opacity:1}
.seven-dwell circle {fill:none;stroke:#f3e7cc40;stroke-width:1}
.seven-dwell .fill {stroke:var(--gold);stroke-width:2;stroke-dasharray:1;stroke-dashoffset:calc(1 - var(--p,0));rotate:-90deg;transform-origin:center}
.night > .seven-spot {position:absolute;left:0;top:0;width:56px;height:56px;margin:-28px 0 0 -28px;border:1px solid transparent;border-radius:50%;color:transparent;pointer-events:none;font:420 14px/1.3 var(--serif);white-space:nowrap}
.night > .seven-spot:focus-visible {border-color:var(--gold);color:#f6efdf;text-shadow:0 1px 3px #000,0 0 12px #000}
`;

/** @type {import('./play.js').Piece} */
export default {
  id:'seven',
  at:[{node:'wick', line:1}],
  async run(ctx) {
    const undo = [];
    try {
      return await play(ctx, undo);
    } finally {
      for (const fn of undo.reverse()) {
        try { fn(); } catch (error) { console.warn('Afterlight number seven', error); }
      }
    }
  },
};

async function play(ctx, undo) {
  const {root} = ctx;
  const element = (tag, className, html = '') => {
    const el = document.createElement(tag);
    el.className = className;
    el.innerHTML = html;
    root.append(el);
    return el;
  };
  element('style', '', STYLE);
  const veil = element('div', 'seven-veil on');
  const fade = async on => {
    veil.classList.toggle('on', on);
    await ctx.wait(ctx.reducedMotion ? .05 : .7);
  };

  await door(ctx, {element, fade, undo});
  return await kitchen(ctx, {element, fade, undo, veil});
}

// ---- the door ----
async function door(ctx, {fade, undo}) {
  const set = await ctx.direct('lane', ['mara']);
  const lane = darkDoor(set);
  undo.push(() => lane.off());
  set.data.door?.(.3);
  const at = set.anchor('door').p, mara = set.actors.mara;
  const stand = set.anchor('mara').p;
  mara.place(stand, Math.PI);
  set.looks.mara = V(at.x, 1.45, at.z);
  // over her shoulder, turning back to the door
  const from = stand.clone().add(V(.72, 1.62, 1.05));
  ctx.cam(from, V(stand.x - 1.3, 1.3, stand.z - .8), 34);
  await fade(false);
  ctx.cam(from, V(at.x + .12, 1.32, at.z), 30, 2.6);
  await ctx.wait(1.4);
  await ctx.say('s1');
  ctx.cam(stand.clone().add(V(.5, 1.58, .55)), V(at.x + .1, 1.3, at.z), 24, 5);
  await ctx.wait(.6);
  await ctx.say('s2');
  // the door, by hand
  await new Promise((done, fail) => {
    const point = V(.22, 1.25, at.z);
    const ui = mountAct(ctx.root, {kind:'hold', verb:'Open', reducedMotion:ctx.reducedMotion,
      at:() => ctx.screen(point) ?? {x:ctx.root.clientWidth / 2, y:ctx.root.clientHeight * .6},
      onProgress:p => set.data.door?.(.3 + .5 * smooth(p, 0, 1)),
      onDone:() => { ctx.cue('door'); done(undefined); }});
    const off = ctx.onPause(value => ui.setPaused(value));
    undo.push(() => { off(); ui.dispose(); });
    ctx.signal.addEventListener('abort', () => fail(new DOMException('stopped', 'AbortError')), {once:true});
  });
  ctx.root.querySelector('.act')?.remove();
  ctx.cam(stand.clone().add(V(.15, 1.5, -.4)), V(at.x, 1.3, at.z - 1.5), 24, 1.2);
  await ctx.wait(.4);
  await fade(true);
  undo.pop()?.(); // the ring, gone
}

// ---- his kitchen ----
async function kitchen(ctx, {element, fade, undo}) {
  const set = await ctx.direct('kitchen', ['old_man', 'mara']);
  const night = nightKitchen(set);
  undo.push(() => night.off());
  const proxy = roomProxy();
  undo.push(() => proxy.dispose());
  const old = set.actors.old_man, mara = set.actors.mara;

  // ---- him, in his chair
  const facing = V(Math.sin(CHAIR_YAW), 0, Math.cos(CHAIR_YAW)), right = V(-Math.cos(CHAIR_YAW), 0, Math.sin(CHAIR_YAW));
  const him = {feel:['grief', .55, 1.5], look:/** @type {T.Vector3|null} */ (null), hand:'', well:0, run:0, wellTo:.25, sitting:1, rise:0, runs:false};
  const sat = CHAIR.clone().setY(0), legs = seat(old), joint = V(), spot = V(), along = V(), palm = V(), eyes = V();
  old.place(sat, CHAIR_YAW);
  old.play('sit');
  for (let i = 0; i < 30; i++) old.person.update(.05);
  old.person.joint('Pelvis', joint);
  sat.add(V(CHAIR.x - joint.x, CHAIR.y + .11 - joint.y, CHAIR.z - joint.z));
  old.place(sat, CHAIR_YAW);
  set.scene.updateMatrixWorld(true);
  const hands = {
    // where the right hand goes: over the eyes, to the nose, in the lap
    eyes:() => ({position:eyes.clone().addScaledVector(facing, .075).addScaledVector(UP, -.015), along:along.copy(UP).addScaledVector(right, -.45).normalize(), palm:palm.copy(facing).negate(), curl:.34}),
    nose:() => ({position:eyes.clone().addScaledVector(facing, .072).addScaledVector(UP, -.052).addScaledVector(right, .012), along:along.copy(UP).addScaledVector(facing, -.35).normalize(), palm:palm.copy(facing).negate().addScaledVector(right, -.5).normalize(), curl:[.35, .12, .8, .85, .9]}),
  };
  let held = '';
  const acting = {
    key:'', feel:'neutral', busy:true,
    after() {
      // standing up: the chair lets go of him and he comes to his feet in front of it
      if (him.sitting > 0) legs(him.sitting > .6 ? {floor:0, apart:.07} : null);
      old.head(eyes);
      old.person.feel(him.feel[0], him.feel[1], him.feel[2]);
      if (him.hand) old.person.reach('right', hands[him.hand](), 1);
      else if (held) old.person.reach('right', null);
      held = him.hand;
    },
    clear() {
      old.person.reach('right', null);
      old.person.feel('neutral', 1, .1);
      old.person.eyes?.tears(0);
    },
  };
  old.staged = /** @type {any} */ (acting);
  undo.push(() => { acting.clear(); old.staged = null; });

  // ---- her hand and her lantern, at the bottom of the picture
  const fwd = LOOK.clone().sub(EYE).normalize(), side = fwd.clone().cross(UP).normalize(), top = side.clone().cross(fwd);
  const herYaw = Math.atan2(fwd.x, fwd.z);
  mara.place(V(EYE.x + Math.sin(herYaw) * .02, 0, EYE.z + Math.cos(herYaw) * .02), herYaw);
  const head = mara.person.bones['Bip01 Head'];
  head?.scale.setScalar(.001); // she is the eye: only her arm and what it holds are in the picture
  const lamp = take(mara.root, 'lantern');
  const hold = {position:V(0, 0, 0), along:V(0, 0, 0), palm:V(0, 0, 0), curl:.8};
  const grip = V(), inverse = new T.Matrix4(), turn = new T.Quaternion(), rootTurn = new T.Quaternion();
  let swing = 0;
  const carrying = {
    key:'', busy:true,
    after() {
      mara.person.reach('right', hold, 1);
      mara.person.joint('R Finger11', grip);
      mara.root.updateMatrixWorld(true);
      lamp.object.position.copy(grip).applyMatrix4(inverse.copy(mara.root.matrixWorld).invert());
      lamp.object.quaternion.copy(rootTurn.copy(mara.root.quaternion).invert()).multiply(turn.setFromAxisAngle(fwd, swing));
    },
    clear() { mara.person.reach('right', null); },
  };
  mara.staged = /** @type {any} */ (carrying);
  undo.push(() => { carrying.clear(); mara.staged = null; head?.scale.setScalar(1); put(mara.root, lamp); });

  // ---- the light: an omni glow (set.lamp) and the throw of the lantern's glass, which casts the shadows
  const light = {from:V(0, 1.3, .6), at:V(-.3, .9, -.8), key:0, glow:0};
  const want = {from:/** @type {T.Vector3|null} */ (null), at:V(-.3, .9, -.8), key:11, glow:.9};
  const source = set.lamp = {p:V(0, 1.3, .6), power:0, distance:4.5};
  set.key.shadow.camera.near = .24;
  set.key.shadow.camera.updateProjectionMatrix();
  undo.push(() => { set.key.shadow.camera.near = .2; set.key.shadow.camera.updateProjectionMatrix(); });
  set.key.angle = .72;
  set.key.penumbra = .85;
  set.key.distance = 9;
  const throwFrom = V(), glass = V();

  // ---- the pointer
  const size = () => ({w:ctx.root.clientWidth || 1280, h:ctx.root.clientHeight || 720});
  const cursor = {x:.5, y:.62, moved:false, idle:0};
  const aimAt = V(-.3, .9, -.8);
  const pointed = () => {
    const {w, h} = size();
    const hit = ctx.pick({clientX:cursor.x * w, clientY:cursor.y * h}, proxy.list);
    if (hit) aimAt.copy(hit.point);
    return aimAt;
  };

  // ---- the shots
  let shot = '', time = 0;
  const camLook = LOOK.clone(), hisEyes = V(), at = V();
  const around = (forward, sideways, up) => hisEyes.clone().addScaledVector(facing, forward).addScaledVector(right, sideways).addScaledVector(UP, up);
  /** Cut to a shot; secs: and then creep in. The lamp moves where that shot needs it. */
  function cut(name, secs = 0, where) {
    shot = name;
    old.head(hisEyes);
    mara.root.visible = name === 'wide' || name === 'near';
    ctx.tip('');
    if (name === 'wide') {
      camLook.copy(LOOK);
      ctx.cam(EYE, camLook, FOV);
      want.from = null; want.key = 11; want.glow = .9;
    } else if (name === 'near') { // the thing the light is on
      ctx.cam(EYE, at.copy(where).lerp(LOOK, .25), 36);
      ctx.cam(EYE.clone().lerp(where, .12), at.copy(where).lerp(LOOK, .12), 29, secs);
      want.from = null; want.at.copy(where); want.key = 11; want.glow = .9;
    } else if (name === 'face') { // three quarters, the lantern low on this side of him
      ctx.cam(around(1.12, .72, .02), around(0, 0, -.035), 17);
      if (secs) ctx.cam(around(.94, .6, .02), around(0, 0, -.025), 15, secs);
      want.from = around(.62, .5, -.27); want.at.copy(around(0, 0, -.08)); want.key = 2.1; want.glow = .34;
    } else if (name === 'side') { // profile against the night window, the lamp low on the table
      ctx.cam(around(.18, 1.5, .01), around(.04, 0, -.04), 15);
      if (secs) ctx.cam(around(.22, 1.12, 0), around(.04, 0, -.035), 13.5, secs);
      want.from = around(.66, .16, -.34); want.at.copy(around(0, 0, -.07)); want.key = 2; want.glow = .26;
    } else if (name === 'stand') { // his shadow gets up the wall behind him
      ctx.cam(V(.34, 1.02, .82), V(-1.55, 1.34, -.72), 40);
      ctx.cam(V(.2, 1.02, .66), V(-1.55, 1.46, -.72), 38, secs || 8);
      want.from = V(-.25, .5, .12); want.at.set(-2.1, 1.45, -.75); want.key = 9; want.glow = .28;
    }
    if (want.from) light.from.copy(want.from);
    else light.from.copy(glass);
    light.at.copy(want.at);
    light.key = want.key;
    light.glow = want.glow;
  }
  let searching = false, talking = false;
  ctx.frame(dt => {
    time += dt;
    night.frame(time);
    swing = Math.sin(time * 1.7) * .03 + Math.sin(time * .9) * .015;
    const target = searching && !talking ? pointed() : want.at;
    // her hand goes a little where the lantern is turned
    const nx = cursor.x * 2 - 1, ny = cursor.y * 2 - 1;
    spot.copy(EYE).addScaledVector(fwd, .55).addScaledVector(side, .21 + nx * .15).addScaledVector(top, .035 - ny * .055);
    const k = 1 - Math.exp(-6 * dt);
    hold.position.lerp(spot, hold.position.lengthSq() ? k : 1);
    hold.along.copy(fwd).addScaledVector(side, -.55).addScaledVector(top, .25).normalize();
    hold.palm.copy(side).negate().addScaledVector(top, -.35).normalize();
    glass.copy(hold.position).addScaledVector(UP, -.16);
    if (want.from) throwFrom.copy(want.from);
    else throwFrom.copy(glass).addScaledVector(at.copy(target).sub(glass).normalize(), .13);
    light.from.lerp(throwFrom, k);
    light.at.lerp(target, k);
    light.key = lerp(light.key, want.key, k);
    light.glow = lerp(light.glow, want.glow, k);
    const flicker = 1 + Math.sin(time * 11.3) * .025 + Math.sin(time * 27.1) * .018 + Math.sin(time * 2.3) * .03;
    set.key.position.copy(light.from);
    set.key.target.position.copy(light.at);
    set.key.intensity = light.key * flicker;
    set.rim.position.set(-.35, 2.05, -1.72);
    set.rim.target.position.copy(hisEyes);
    set.rim.intensity = shot === 'face' || shot === 'side' ? 3.4 : 2.2;
    source.p.copy(light.from);
    source.power = light.glow;
    set.looks.old_man = him.look ?? light.from;
    set.looks.mara = target;
    him.well = lerp(him.well, him.wellTo, 1 - Math.exp(-dt / 1.6));
    if (him.runs) him.run = Math.min(1, him.run + dt / 7);
    old.person.eyes?.tears(him.well, him.run, 'R');
    if (him.rise) {
      him.rise = Math.min(1, him.rise + dt / 2.1);
      him.sitting = 1 - smooth(him.rise, 0, .55);
      const up = smooth(him.rise, .08, .9);
      old.root.position.set(lerp(sat.x, CHAIR.x + facing.x * .3, up), lerp(sat.y, 0, up), lerp(sat.z, CHAIR.z + facing.z * .3, up));
    }
  });

  const he = (feel, weight, seconds = 1.2) => { him.feel = [feel, weight, seconds]; };
  const found = {};

  // 3. he sits in the dark
  cut('wide');
  await ctx.wait(.1);
  await fade(false);
  him.look = V(-.2, .5, -.3);
  await ctx.wait(.7);
  him.look = null; // the light reaches him and he looks into it
  await ctx.say('s3');
  cut('face', 9);
  him.look = around(1, .1, -.6);
  he('grief', .8);
  await ctx.wait(.8);
  await ctx.say('s4');
  await ctx.wait(.5);
  him.wellTo = .55;
  await ctx.say('s5');
  him.look = around(.8, .1, -.7);
  await ctx.wait(1);
  him.hand = 'eyes';
  him.wellTo = .85;
  const covering = ctx.wait(2.1).then(() => { him.hand = ''; him.look = EYE; }, () => {});
  await ctx.say('s6');
  await covering;
  him.hand = '';
  him.look = EYE;
  await ctx.wait(.9);

  // 4. hold the light on what she saw
  const ring = element('div', 'seven-dwell', '<svg viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="24"/><circle class="fill" cx="28" cy="28" r="24" pathLength="1"/></svg>');
  const touch = element('div', 'seven-touch');
  ctx.root.prepend?.(touch); // under the buttons and the words
  const go = element('button', 'night-btn seven-go', 'Go');
  go.type = 'button';
  let leave = false;
  go.addEventListener('click', () => {
    if (ctx.paused) return;
    leave = true;
    ctx.cue('select');
    go.remove();
    ctx.quiet();
  });
  const from = event => {
    const {w, h} = size();
    cursor.x = T.MathUtils.clamp(event.clientX / w, 0, 1);
    cursor.y = T.MathUtils.clamp(event.clientY / h, 0, 1);
    cursor.moved = true;
    cursor.idle = 0;
  };
  touch.addEventListener('pointermove', from);
  touch.addEventListener('pointerdown', from);
  const keys = new Set();
  ctx.listen(window, 'keydown', event => {
    if (!searching || !event.key.startsWith('Arrow') || ctx.paused) return;
    event.preventDefault();
    keys.add(event.key);
    cursor.moved = true;
    cursor.idle = 0;
  }, true);
  ctx.listen(window, 'keyup', event => keys.delete(event.key), true);
  ctx.listen(window, 'blur', () => keys.clear());
  let dwell = 0, on = '', pressed = '', notify = /** @type {((id:string) => void)|null} */ (null);
  const buttons = Object.entries(SPOTS).map(([id, {name}]) => {
    const el = element('button', 'seven-spot', 'Light ' + name);
    el.type = 'button';
    el.addEventListener('click', () => { if (!ctx.paused) pressed = id; });
    return [id, el];
  });
  const open = id => !found[id] && (id !== 'floor' || found.flour && found.window);
  ctx.frame(dt => {
    const {w, h} = size();
    for (const [id, el] of buttons) {
      const p = ctx.screen(SPOTS[id].at);
      el.hidden = !searching || talking || !open(id);
      if (p) el.style.translate = `${p.x}px ${p.y}px`;
    }
    if (!searching || talking) { ring.classList.remove('on'); return; }
    const speed = dt * .42;
    if (keys.has('ArrowLeft')) cursor.x = Math.max(0, cursor.x - speed);
    if (keys.has('ArrowRight')) cursor.x = Math.min(1, cursor.x + speed);
    if (keys.has('ArrowUp')) cursor.y = Math.max(0, cursor.y - speed * 1.8);
    if (keys.has('ArrowDown')) cursor.y = Math.min(1, cursor.y + speed * 1.8);
    cursor.idle += dt;
    // nobody is kept waiting: her own hand finds the next thing in the end
    if (cursor.idle > IDLE) {
      const next = Object.keys(SPOTS).find(id => id !== 'wall' && open(id));
      if (next) pressed = next;
    }
    // the camera leans a little the way the light goes
    camLook.copy(LOOK).lerp(aimAt, .09);
    ctx.cam(EYE, camLook, FOV);
    let near = '', nearest = Math.min(h * .12, w * .075);
    if (pressed && open(pressed)) {
      const p = ctx.screen(SPOTS[pressed].at);
      if (p) { cursor.x = p.x / w; cursor.y = p.y / h; }
      near = pressed;
    } else if (cursor.moved) {
      for (const [id, {at:place}] of Object.entries(SPOTS)) {
        const p = open(id) && ctx.screen(place);
        const d = p ? Math.hypot(p.x - cursor.x * w, p.y - cursor.y * h) : Infinity;
        if (d < nearest) { nearest = d; near = id; }
      }
    }
    if (near !== on) { on = near; dwell = 0; }
    dwell = near ? dwell + dt : 0;
    ring.classList.toggle('on', Boolean(near));
    ring.style.translate = `${cursor.x * w}px ${cursor.y * h}px`;
    ring.style.setProperty('--p', String(Math.min(1, dwell / DWELL)));
    if (near && dwell >= DWELL && notify) {
      const done = notify;
      notify = null;
      dwell = 0;
      pressed = '';
      done(near);
    }
  });
  const next = () => new Promise((done, fail) => {
    notify = done;
    const stop = () => fail(new DOMException('stopped', 'AbortError'));
    ctx.signal.addEventListener('abort', stop, {once:true});
    go.addEventListener('click', () => { if (leave) done(''); });
  });

  /** A line, unless she has turned to go. */
  const tell = async key => { if (!leave) await ctx.say(key); };
  const pause = async seconds => { for (let left = seconds; left > 0 && !leave; left -= .1) await ctx.wait(.1); };
  const PROMPT = 'Hold the light on what she saw.';
  cut('wide');
  him.look = null;
  he('grief', .6);
  while (!leave && !(found.flour && found.window && found.floor)) {
    searching = true;
    talking = false;
    cursor.idle = 0;
    ctx.tip(PROMPT);
    const id = await next();
    if (!id) break;
    found[id] = true;
    talking = true;
    ctx.tip('');
    ctx.cue('lantern');
    const place = SPOTS[id].at;
    want.at.copy(place);
    him.look = place;
    if (id === 'flour') {
      cut('near', 3.4, place);
      await tell('s7');
      cut('face', 5);
      him.look = place;
      he('warm', .28, 1);
      await pause(.6);
      await tell('s8');
      him.look = EYE;
      await pause(.7);
    } else if (id === 'window') {
      cut('near', 3.4, place);
      await tell('s9');
      cut('side', 6);
      him.look = V(place.x, place.y, place.z);
      he('grief', .5, 1.4);
      await pause(.9);
      await tell('s10');
      await pause(.9);
    } else if (id === 'wall') {
      cut('near', 2.6, place);
      await tell('s11');
      cut('face', 4);
      him.look = place;
      he('worry', .6, .8);
      await pause(.5);
      him.look = EYE;
      await tell('s12');
      await pause(.6);
    } else {
      // the one that matters. She says it to his face, and then nobody says anything.
      go.remove();
      searching = false;
      cut('side', 14);
      him.look = place;
      he('neutral', 1, 1);
      await ctx.wait(.6);
      await ctx.say('s13');
      he('grief', 1, 3.5);
      him.wellTo = 1;
      him.runs = true;
      await ctx.wait(4);
      cut('face', 7);
      he('warm', .4, 1.6);
      him.look = around(.7, .2, -.45);
      await ctx.wait(.5);
      him.hand = 'nose';
      await ctx.say('s14');
      await ctx.wait(.6);
      him.hand = '';
      him.look = EYE;
      await ctx.wait(.5);
    }
    if (!leave && !(found.flour && found.window && found.floor)) {
      cut('wide');
      him.look = null;
      he('grief', .5, 2);
    }
  }
  searching = false;
  go.remove();
  ring.remove();
  touch.remove();
  for (const [, el] of buttons) el.hidden = true;
  ctx.tip('');

  if (!(found.flour && found.window && found.floor)) {
    cut('face', 6);
    him.look = around(.9, -.3, -.5);
    he('tired', .9, 1.5);
    await ctx.wait(.5);
    await ctx.say('s18');
    await ctx.wait(.4);
    await fade(true);
    return {marks:['hurried']};
  }

  // 5. he gets up
  cut('stand', 9);
  him.look = null;
  he('warm', .18, 2);
  await ctx.wait(.5);
  old.play('stand_up');
  him.rise = .001;
  await ctx.wait(2.3);
  him.rise = 0;
  old.play('idle');
  him.look = EYE;
  await ctx.say('s15');
  him.look = null;
  cut('wide');
  him.look = EYE;
  const stay = element('button', 'night-btn', 'Don’t sit past two');
  stay.type = 'button';
  await ctx.hold(stay, {seconds:1.2});
  stay.remove();
  ctx.cue('select');
  await ctx.say('s16');
  // close on him, standing
  old.head(hisEyes);
  cut('face', 6);
  him.look = EYE;
  he('warm', .28, 1.5);
  await ctx.wait(.6);
  await ctx.say('s17');
  await ctx.wait(1);
  await fade(true);
  return {marks:['told']};
}
