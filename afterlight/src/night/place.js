// The place engine (PLAN.md 4.4): a room you stand in with your own eyes. You turn your head (drag, arrows),
// something catches the light, you step up to it, your hand reaches, the thing turns, somebody answers.
//
// A piece is { id, at, run: ctx => runPlace(ctx, PLACE) }.
//
// PLACE = {
//   set: 'market',                 // film set; cast: who stands in it (names as cast.js knows them)
//   cast: ['sil'],
//   question: 'Who can’t manage the stairs?',
//   views: [{pos:[x,y,z], look:[x,y,z], fov}],   // 1 to 3, left to right. Eye height about 1.6 m
//   lamps: [[x,y,z]],              // real lamps in the picture: the catch light on a thing comes from the nearest
//   start: 0,                      // view it opens on
//   enter(room): async,            // stand the people, put your own meshes in (ctx.add), say the first words
//   things: [{
//     id, label,                   // label shows when you look at it
//     at: [x,y,z] | Vector3 | () => Vector3,
//     shot: {pos, look, fov},      // where you step to (default: up to it)
//     verb: 'look' | 'hold' | 'turn',
//     hold: 'Lift the pillow', seconds: 1.2,      // verb 'hold': the button's words and time
//     mesh,                        // verb 'turn': your own Object3D; it comes up to your eyes and is turned over
//     write: {text, by},           // a card in the story's hand (never a subtitle)
//     say: ['k2', {key:'k3', as:'girl'}],         // LINES keys, after you step up. as: whose mouth moves
//     reach: true | [x,y,z] | fn | false,         // where your hand goes (default: at; 'look' does not reach)
//     do(p, room),                 // progress 0..1 of hold or turn: move the thing
//     run(room): async,            // all of it by hand instead of the default (use room.* below)
//     required, mark, after:'id'   // required: the way out waits for it (one per place)
//   }],
//   asks: [{id, label, at, say:[...], after:'thingId', shot}],       // plain buttons beside a person
//   out: {label:'Go to the bell', run(room): async}                  // the way out, always labelled
// }
// Resolves {marks} (thing.mark, plus room.mark(name)).
//
// room: set, ctx, eye (a camera that stands where you stand), walk(shot, seconds), reach(point, {grip, curl}),
// rest() (hand down), lamp(point, power), look(actor, point | 'me' | null), say(key, {as, mood}),
// hold(label, {seconds, idle, onProgress}), carry(label, seconds, onProgress), read(text, by), turnOver(mesh, thing),
// stand(who, [x,z], facing, clip), until(pred), mark(name), used (Set of ids)
import * as T from 'three';
import { speakerId } from '../film/shots.js';
import { LINES } from './lines.js';
import { lineSeconds } from '../ui.js';

const IDLE = 14, AWAY = 30; // a required action does itself; left this long after it, you take the way out
const PI = Math.PI;
export const ease = k => k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k);
export const vec = v => typeof v === 'function' ? vec(v()) : Array.isArray(v) ? new T.Vector3(...v) : v.clone();
const aborted = () => new DOMException('The piece was stopped', 'AbortError');

const CSS = `
.night .night-ring.place-ring{width:44px;height:44px;margin:-22px 0 0 -22px;border-color:#f3e7cc00;background:none;box-shadow:none;transition:border-color .35s,opacity .35s}
.place-ring::after{inset:18px;box-shadow:0 0 12px 5px #ffd59a80;animation:place-glint 2.6s ease-in-out infinite}
.night .place-ring.gazed,.night .place-ring:is(:hover,:focus-visible){border-color:#f3e7cc88}
.place-ring span{position:absolute;left:50%;top:48px;translate:-50% 0;white-space:nowrap;opacity:0;transition:opacity .3s;pointer-events:none;
  font:420 calc(clamp(14px,1.1vw,19px) * var(--type-scale))/1.3 var(--serif);color:#f3ead4;text-shadow:0 1px 3px #000,0 0 12px #000,0 0 22px #000}
.place-ring span{display:none}
.place-label{color:#f3ead4;font:420 calc(clamp(15px,1.15vw,21px) * var(--type-scale))/1.4 var(--serif);text-shadow:0 1px 3px #000,0 0 14px #000}
@keyframes place-glint{50%{opacity:.35}}
.night .night-tip.place-question{top:calc(var(--bar) + 4vh);width:max-content;max-width:90vw;padding:2px 60px 30px;background:radial-gradient(closest-side,#030507d9 45%,#03050700);font-size:calc(clamp(18px,1.5vw,28px) * var(--type-scale));font-style:italic}
.place-hint{position:absolute;left:50%;translate:-50% 0;top:calc(var(--bar) + 4vh + 2.3em);margin:0;white-space:nowrap;pointer-events:none;
  font:400 clamp(12px,.9vw,16px)/1.4 var(--serif);letter-spacing:.05em;color:#cfc8b6;text-shadow:0 1px 3px #000,0 0 12px #000;animation:fade-in .6s 1s both}
.night .place-ask,.night .place-out{position:absolute;min-height:44px;padding:8px 20px;font:420 calc(clamp(15px,1.15vw,21px) * var(--type-scale))/1.35 var(--serif);color:#f6efdf;
  background:radial-gradient(closest-side,#030507cc 60%,#03050700);text-shadow:0 1px 3px #000;animation:fade-in .5s both}
.night .place-ask{left:0;top:0;white-space:nowrap;border-bottom:1px solid #e7dcc455}
.night .place-out{right:var(--pad);bottom:calc(var(--bar) + 2.4vh);letter-spacing:.12em;text-transform:uppercase;border-bottom:var(--hair)}
.night .place-ask:is(:hover,:focus-visible),.night .place-out:is(:hover,:focus-visible){color:var(--gold);border-bottom-color:var(--gold)}
.night .place-turn{position:absolute;top:50%;translate:0 -50%;min-width:48px;min-height:64px;font:400 40px/1 var(--serif);color:#f0e7d2;opacity:.55;text-shadow:0 1px 3px #000,0 0 14px #000}
.night .place-turn:is(:hover,:focus-visible){color:var(--gold);opacity:1}
.night .place-grab{position:absolute;inset:var(--bar) 0;cursor:grab;touch-action:none}
.night [hidden]{display:none !important}
@media(max-height:590px){.night .night-tip.place-question{top:50px;font-size:16px}.place-hint{top:74px;font-size:11px}.night .place-ask,.night .place-out{min-height:36px;font-size:13px;padding:5px 12px}.place-ring span{font-size:12px;top:40px}}`;

export async function runPlace(ctx, place) {
  const set = await ctx.direct(place.set, place.cast ?? []);
  ctx.sound?.place?.(place.set);
  const still = ctx.reducedMotion;
  const canvas = /** @type {HTMLCanvasElement|null} */ (document.querySelector('canvas.film'));
  const eye = new T.PerspectiveCamera(40, 2.39, .08, 600);
  const views = place.views.map(v => ({p:vec(v.pos), look:vec(v.look), fov:v.fov ?? 40}));
  const lamps = (place.lamps ?? []).map(vec);
  const used = new Set(), marks = new Set(), looking = new Map(), undo = [];
  let turn = Math.min(views.length - 1, place.start ?? Math.floor(views.length / 2)); // a number between views
  let free = false, move = null, idle = 0, pointer = {x:0, y:0}, stepped = 0, gazed = null;

  const style = document.createElement('style');
  style.textContent = CSS;
  ctx.root.append(style);
  const el = (tag, className, html = '') => {
    const node = document.createElement(tag);
    node.className = className;
    node.innerHTML = html;
    if (tag === 'button') node.type = 'button';
    ctx.root.append(node);
    return node;
  };

  // ---------- where you stand and look ----------
  const viewAt = s => {
    const i = Math.max(0, Math.min(views.length - 2, Math.floor(s))), a = views[i], b = views[Math.min(views.length - 1, i + 1)], k = s - i;
    return {p:a.p.clone().lerp(b.p, k), look:a.look.clone().lerp(b.look, k), fov:a.fov + (b.fov - a.fov) * k};
  };
  const at = viewAt(turn);
  const now = {p:at.p.clone(), look:at.look.clone(), fov:at.fov};
  const aimed = new T.Vector3(), side = new T.Vector3(), UP = new T.Vector3(0, 1, 0);

  /** Step to a shot: {pos, look, fov}. Your own walk: a little bob, your feet on the setts. */
  function walk(shot, seconds) {
    const to = {p:vec(shot.pos), look:vec(shot.look), fov:shot.fov ?? now.fov};
    const far = to.p.distanceTo(now.p);
    const secs = still ? 0 : seconds ?? Math.min(2.2, .7 + far * .55);
    move = {from:{p:now.p.clone(), look:now.look.clone(), fov:now.fov}, to, t:0, secs, far};
    return secs ? ctx.wait(secs) : Promise.resolve();
  }

  // ---------- your hand ----------
  const hand = {on:false, k:0, point:null, grip:'open', curl:0, size:1, from:[1.25, -1.9]};
  const goal = new T.Vector3(), below = new T.Vector3();
  function reach(target, {grip = 'grip', curl = .6, size = 1, from = [1.25, -1.9]} = {}) {
    Object.assign(hand, {on:true, point:target, grip, curl, size, from});
    if (still) hand.k = 1;
    return hand;
  }
  const rest = () => { hand.on = false; if (still) hand.k = 0; };
  function poseHand(dt) {
    const h = set.hand;
    if (!h) return;
    hand.k = Math.max(0, Math.min(1, hand.k + (hand.on ? dt / .55 : -dt / .4)));
    h.root.visible = hand.k > 0 && Boolean(hand.point);
    if (!h.root.visible) return;
    goal.copy(vec(hand.point));
    below.set(.22, -.62, -.42).applyMatrix4(eye.matrixWorld);
    goal.lerpVectors(below, goal, ease(hand.k));
    h.pose(eye, goal, {grip:hand.grip, curl:hand.curl, size:hand.size, from:hand.from});
  }

  // ---------- the light that catches it: from the nearest lamp in the picture ----------
  const lamp = {p:new T.Vector3(), power:0, distance:4}, want = {p:new T.Vector3(), power:0};
  function light(target, power = 1.1, reachOf = .75) {
    if (!target) { want.power = 0; return; }
    const spot = vec(target);
    let best = null;
    for (const l of lamps) if (!best || l.distanceTo(spot) < best.distanceTo(spot)) best = l;
    const from = best ? best.clone().sub(spot) : new T.Vector3(0, 1, .6);
    // toward the lamp, and a little toward you, so the side you see is the side it catches
    from.normalize().add(eye.position.clone().sub(spot).normalize().multiplyScalar(.6)).normalize();
    want.p.copy(spot).addScaledVector(from, reachOf);
    want.power = power;
    if (!set.lamp) { lamp.p.copy(want.p); set.lamp = lamp; }
  }

  // ---------- people ----------
  const look = (actor, target) => { if (!actor) return; if (target) looking.set(actor, target); else looking.delete(actor); };
  function stand(who, spot, facing, clip = 'idle') {
    const actor = set.actors[who];
    if (!actor) return null;
    actor.root.position.set(spot[0], spot[2] ?? set.floor, spot[1]);
    const to = facing === 'me' ? now.p : vec(facing);
    actor.root.rotation.y = Math.atan2(to.x - spot[0], to.z - spot[1]);
    actor.play(clip);
    return actor;
  }
  /** A night line, with the mouth of whoever is `as` (their words may be written under another name). */
  async function say(key, {as = '', mood = 'storm'} = {}) {
    const actor = as ? set.actors[as] : null;
    let back = null;
    if (actor) {
      const id = speakerId(LINES[key][0]);
      if (id !== as) {
        const other = set.actors[id], parked = '_' + id;
        delete set.actors[as];
        if (other) set.actors[parked] = other;
        set.actors[id] = actor;
        actor.name = id;
        back = () => {
          delete set.actors[id];
          if (other) { delete set.actors[parked]; set.actors[id] = other; }
          set.actors[as] = actor;
          actor.name = as;
        };
        undo.push(back);
      }
    }
    try { await ctx.say(key, {mood}); } finally {
      if (back) { back(); undo.splice(undo.indexOf(back), 1); }
    }
  }

  // ---------- hands on things ----------
  function hold(label, {seconds = 1.2, idle:wait = IDLE, onProgress = /** @type {(p:number, down:boolean) => void} */ (() => {})} = {}) {
    const button = el('button', 'night-btn', label);
    button.focus({preventScroll:true});
    // E holds it too: passed on as the space bar, which the game's own hold already knows
    const offs = ['keydown', 'keyup'].map(type => ctx.listen(window, type, e => {
      if (e.key.toLowerCase() !== 'e' || e.repeat) return;
      e.preventDefault();
      button.focus({preventScroll:true});
      button.dispatchEvent(new KeyboardEvent(type, {key:' ', code:'Space', bubbles:true}));
    }, true));
    return ctx.hold(button, {seconds, idle:wait, onProgress}).finally(() => { offs.forEach(off => off()); button.remove(); });
  }
  /** Held, it goes on; let go, it stops where it is (walking with something heavy). One press for reduced motion. */
  function carry(label, seconds, onProgress) {
    const button = el('button', 'night-btn', label);
    button.setAttribute('data-hold', 'keep');
    button.style.touchAction = 'none';
    button.focus({preventScroll:true});
    let p = 0, down = false, itself = false, waited = 0;
    const offs = [
      ctx.listen(button, 'pointerdown', e => { if (e.button === 0) { down = true; if (still) itself = true; } }),
      ctx.listen(window, 'pointerup', () => { down = false; }),
      ctx.listen(window, 'pointercancel', () => { down = false; }),
      ctx.listen(window, 'blur', () => { down = false; }),
      ctx.listen(button, 'click', e => { if (e.detail === 0 || still) itself = true; }),
      ctx.listen(window, 'keydown', e => { if ((e.key === ' ' || e.key.toLowerCase() === 'e') && !e.repeat) { e.preventDefault(); down = true; if (still) itself = true; } }, true),
      // the space bar's own click on release must not count as the one press
      ctx.listen(window, 'keyup', e => { if (e.key === ' ' || e.key.toLowerCase() === 'e') { e.preventDefault(); down = false; } }, true),
    ];
    return until(dt => {
      waited = down ? 0 : waited + dt;
      if (waited > IDLE) itself = true;
      const going = down || itself;
      if (going) p = Math.min(1, p + dt / (still ? .8 : seconds));
      button.style.setProperty('--held', String(p));
      onProgress(p, going, dt);
      return p >= 1;
    }).finally(() => { offs.forEach(off => off()); button.remove(); });
  }
  /** Each frame until it returns true. */
  function until(pred) {
    return new Promise((resolve, reject) => {
      if (ctx.signal.aborted) { reject(aborted()); return; }
      const stop = () => { off(); reject(aborted()); };
      const off = ctx.frame(dt => { if (pred(dt)) { off(); ctx.signal.removeEventListener('abort', stop); resolve(undefined); } });
      ctx.signal.addEventListener('abort', stop, {once:true});
    });
  }
  /** Writing on a card, until it is read: a click or Enter goes on, or it goes by itself. */
  function read(text, by = '', seconds = lineSeconds(text) + 1) {
    const card = ctx.writing(text, by);
    let age = 0, done = false;
    const skip = () => { if (age > .6) done = true; };
    const offs = [ctx.listen(window, 'pointerdown', skip),
      ctx.listen(window, 'keydown', e => { if (['Enter', ' ', 'e', 'E', 'Escape'].includes(e.key) && !e.repeat) skip(); }, true)];
    return until(dt => (age += dt) > seconds || done).finally(() => { offs.forEach(off => off()); card.remove(); });
  }
  /**
   * The thing comes up to your eyes in your fingers and is turned over: drag it, or the arrows.
   * do(p) as it goes round; thing.back (writing) shows once the other side has come to you.
   */
  async function turnOver(mesh, thing = /** @type {any} */ ({})) {
    const home = {parent:mesh.parent, p:mesh.position.clone(), q:mesh.quaternion.clone()};
    const world = {p:mesh.getWorldPosition(new T.Vector3()), q:mesh.getWorldQuaternion(new T.Quaternion())};
    set.scene.attach(mesh);
    const near = thing.near ?? .42, radius = thing.radius ?? .04;
    const held = new T.Vector3(), face = new T.Quaternion(), spin = new T.Quaternion(), step = new T.Quaternion();
    const axisX = new T.Vector3(), axisY = new T.Vector3(), pinch = new T.Vector3();
    let k = 0, total = 0, dragging = null, drift = 0, age = 0;
    const tilt = new T.Quaternion().setFromEuler(new T.Euler(...(thing.faceUp ?? [PI / 2, 0, 0])));
    const rotate = (dx, dy) => {
      axisY.setFromMatrixColumn(eye.matrixWorld, 1);
      axisX.setFromMatrixColumn(eye.matrixWorld, 0);
      spin.premultiply(step.setFromAxisAngle(axisY, dx)).premultiply(step.setFromAxisAngle(axisX, dy));
      total += Math.abs(dx) + Math.abs(dy);
      age = 0;
    };
    const offs = [
      ctx.listen(window, 'pointerdown', e => { dragging = {x:e.clientX, y:e.clientY}; age = 0; }),
      ctx.listen(window, 'pointermove', e => {
        if (!dragging) return;
        rotate((e.clientX - dragging.x) * .012, (e.clientY - dragging.y) * .012);
        dragging = {x:e.clientX, y:e.clientY};
      }),
      ctx.listen(window, 'pointerup', () => { dragging = null; }),
      ctx.listen(window, 'keydown', e => {
        const d = {ArrowLeft:[-1, 0], ArrowRight:[1, 0], ArrowUp:[0, -1], ArrowDown:[0, 1], ' ':[1, 0], e:[1, 0]}[e.key];
        if (d) { e.preventDefault(); rotate(d[0] * .5, d[1] * .5); }
      }, true),
    ];
    ctx.cue('rotate');
    const touch = matchMedia('(pointer: coarse)').matches;
    const hint = el('p', 'place-hint', touch ? 'Drag to turn it over.' : 'Drag, or use the arrows, to turn it over.');
    try {
      await until(dt => {
        k = Math.min(1, k + dt / (still ? .05 : .8));
        age += dt;
        if (age > IDLE / 2 || (dragging && age > .5)) drift = 2.2; // held still: your fingers turn it
        if (drift) rotate(drift * dt, 0);
        held.set(thing.offX ?? 0, -.02, -near).applyMatrix4(eye.matrixWorld);
        face.copy(eye.quaternion).multiply(tilt);
        mesh.position.lerpVectors(world.p, held, ease(k));
        mesh.quaternion.slerpQuaternions(world.q, face, ease(k)).premultiply(spin);
        pinch.set((thing.offX ?? 0) + radius * .7, -.02 - radius * .8, -near).applyMatrix4(eye.matrixWorld);
        reach(pinch, {grip:'pinch', curl:1, from:[1.1, -1.7]});
        thing.do?.(Math.min(1, total / PI), room);
        return k === 1 && total >= PI * .95;
      });
    } finally {
      offs.forEach(off => off());
      hint.remove();
    }
    ctx.cue('select');
    if (thing.back) await read(thing.back.text, thing.back.by, thing.back.seconds);
    else await ctx.wait(.5);
    const from = {p:mesh.position.clone(), q:mesh.quaternion.clone()};
    let t = 0;
    await until(dt => {
      t = Math.min(1, t + dt / (still ? .05 : .5));
      mesh.position.lerpVectors(from.p, world.p, ease(t));
      mesh.quaternion.slerpQuaternions(from.q, world.q, ease(t));
      return t === 1;
    });
    rest();
    home.parent.attach(mesh);
    mesh.position.copy(home.p);
    mesh.quaternion.copy(home.q);
  }

  const room = {set, ctx, eye, now, walk, reach, rest, hand, lamp:light, look, say, hold, carry, read, turnOver, stand, until,
    used, mark:name => marks.add(name), me:() => eye.position,
    /** Something to put back when the piece is over. */
    onEnd:fn => undo.push(fn)};

  // ---------- every frame ----------
  const rings = [], askButtons = [];
  // the band under the picture has one text: the question first, then what you look at, else how to look
  const askRow = el('div', 'place-asks'), label = el('p', 'place-label');
  label.hidden = true;
  let standing = 0;
  let outButton = null, turners = [], hint = null;
  const open = list => list.filter(t => !used.has(t.id) && (!t.after || used.has(t.after)));

  ctx.frame(dt => {
    idle += dt;
    if (move) {
      move.t = move.secs ? Math.min(move.secs, move.t + dt) : 0;
      const k = move.secs ? ease(move.t / move.secs) : 1;
      now.p.lerpVectors(move.from.p, move.to.p, k);
      now.look.lerpVectors(move.from.look, move.to.look, k);
      now.fov = move.from.fov + (move.to.fov - move.from.fov) * k;
      if (move.far > .35 && move.secs && move.t < move.secs) {
        const gone = move.far * k;
        now.p.y += Math.abs(Math.sin(gone * PI / .62)) * .022;
        if (Math.abs(gone - stepped) > .02) { stepped = gone; ctx.sound?.feet?.(eye, {x:now.p.x, y:set.floor, z:now.p.z}, dt); }
      }
      if (k === 1) move = null;
    } else if (free) {
      const to = viewAt(turn), ease5 = still ? 1 : 1 - Math.exp(-dt * 6);
      now.p.lerp(to.p, ease5);
      now.look.lerp(to.look, ease5);
      now.fov += (to.fov - now.fov) * ease5;
    }
    // your head turns a little toward where you point
    aimed.copy(now.look);
    if (free && !still) {
      side.subVectors(now.look, now.p).cross(UP).normalize();
      aimed.addScaledVector(side, pointer.x * .12).addScaledVector(UP, -pointer.y * .07);
    }
    eye.position.copy(now.p);
    eye.fov = now.fov;
    if (canvas?.clientHeight) eye.aspect = canvas.clientWidth / canvas.clientHeight;
    eye.lookAt(aimed);
    eye.updateProjectionMatrix();
    eye.updateMatrixWorld(true);
    ctx.cam(now.p, aimed, now.fov, 0);
    for (const [who, actor] of Object.entries(set.actors)) {
      const target = looking.get(actor);
      if (target) set.looks[who] = target === 'me' ? eye.position.clone() : vec(target);
      else delete set.looks[who];
    }
    poseHand(dt);
    lamp.p.lerp(want.p, 1 - Math.exp(-dt * 5));
    lamp.power += (want.power - lamp.power) * (1 - Math.exp(-dt * 4));
    place.tick?.(dt, room);
    if (free) hud(dt);
  });

  // ---------- what you can do ----------
  let resolvePick = null;
  const pick = choice => { if (!free || !resolvePick || ctx.paused) return; const done = resolvePick; resolvePick = null; done(choice); };

  for (const thing of place.things) {
    const button = el('button', 'night-ring place-ring', `<span>${thing.label}</span>`);
    button.dataset.thing = thing.id;
    button.setAttribute('aria-label', thing.label);
    button.hidden = true;
    button.addEventListener('click', () => { ctx.cue('select'); pick(thing); });
    button.addEventListener('focus', () => { if (free) face(vec(thing.at)); });
    rings.push({button, thing});
  }
  for (const ask of place.asks ?? []) {
    const button = el('button', 'place-ask', ask.label);
    askRow.append(button);
    button.dataset.ask = ask.id;
    button.hidden = true;
    button.addEventListener('click', () => { ctx.cue('select'); pick(ask); });
    askButtons.push({button, ask});
  }
  outButton = el('button', 'place-out', place.out.label);
  outButton.dataset.out = '';
  outButton.hidden = true;
  outButton.addEventListener('click', () => { ctx.cue('select'); pick('out'); });
  const arrows = /** @type {[string, number, string][]} */ ([['‹', -1, 'Look left'], ['›', 1, 'Look right']]);
  if (views.length > 1) turners = arrows.map(([sign, by, label]) => {
    const button = el('button', 'place-turn', sign);
    button.setAttribute('aria-label', label);
    button.style[by < 0 ? 'left' : 'right'] = 'calc(var(--pad) * .5)';
    button.hidden = true;
    button.addEventListener('click', () => { idle = 0; turn = Math.max(0, Math.min(views.length - 1, Math.round(turn) + by)); });
    return {button, by};
  });

  /** Turn your head to the view that has this in it. */
  function face(point) {
    const probe = new T.PerspectiveCamera(40, eye.aspect, .08, 600);
    let best = turn, score = Infinity;
    for (let i = 0; i < views.length; i++) {
      probe.position.copy(views[i].p);
      probe.fov = views[i].fov;
      probe.lookAt(views[i].look);
      probe.updateProjectionMatrix();
      probe.updateMatrixWorld(true);
      const p = point.clone().project(probe);
      const off = p.z > 1 ? 99 : Math.hypot(p.x, p.y) + (i === Math.round(turn) ? -.35 : 0);
      if (off < score) { score = off; best = i; }
    }
    turn = best;
  }

  function hud(dt) {
    const box = ctx.root.getBoundingClientRect();
    const margin = 40;
    let near = null, nearest = box.width * .2;
    for (const {button, thing} of rings) {
      const spot = vec(thing.at), p = used.has(thing.id) || (thing.after && !used.has(thing.after)) ? null : ctx.screen(spot);
      const show = Boolean(p?.seen && p.x > margin && p.x < box.width - margin && p.y > margin && p.y < box.height - margin);
      button.hidden = !show;
      if (!show) continue;
      button.style.translate = `${p.x}px ${p.y}px`;
      const d = Math.hypot(p.x - box.width * (.5 + pointer.x * .5), p.y - box.height * (.5 + pointer.y * .5));
      if (d < nearest) { nearest = d; near = thing; }
    }
    const focused = document.activeElement?.closest?.('.night .place-ring');
    if (focused) near = place.things.find(t => t.id === /** @type {HTMLElement} */ (focused).dataset.thing) ?? near;
    if (near !== gazed) { gazed = near; for (const {button, thing} of rings) button.classList.toggle('gazed', thing === near); }
    light(near ? near.at : null, near?.glow ?? 1);
    for (const {button, ask} of askButtons) {
      const p = used.has(ask.id) || (ask.after && !used.has(ask.after)) ? null : ctx.screen(vec(ask.at));
      const show = Boolean(p?.seen);
      button.hidden = !show;
    }
    standing += dt;
    const which = standing < 3.5 ? 'question' : near ? 'label' : hint ? 'hint' : 'question';
    const question = /** @type {HTMLElement|null} */ (ctx.root.querySelector('.place-question'));
    if (question) question.hidden = which !== 'question';
    if (hint) hint.hidden = which !== 'hint';
    label.hidden = which !== 'label';
    if (which === 'label' && label.textContent !== near.label) label.textContent = near.label;
  }
  function show(on) {
    free = on;
    standing = 0;
    label.hidden = true;
    const done = place.things.every(t => !t.required || used.has(t.id));
    outButton.hidden = !on || !done;
    for (const {button} of turners) button.hidden = !on;
    for (const {button} of rings) if (!on) button.hidden = true;
    for (const {button} of askButtons) if (!on) button.hidden = true;
    ctx.tip(on ? place.question : '');
    /** @type {HTMLElement|null} */ (ctx.root.querySelector('.night-tip'))?.classList.add('place-question');
    hint?.remove();
    hint = null;
    if (on && used.size < 2) {
      const touch = matchMedia('(pointer: coarse)').matches;
      hint = el('p', 'place-hint', touch ? 'Drag to look. Tap a light to reach for it.' : 'Drag or ← → to look. Click a light, or press E, to reach for it.');
    }
    if (!on) gazed = null;
  }

  // look around: drag, the arrows, E for what you are looking at
  let drag = null;
  ctx.listen(window, 'pointerdown', e => {
    idle = 0;
    drag = free && !e.target.closest?.('button') ? {x:e.clientX, from:turn} : null;
  });
  ctx.listen(window, 'pointermove', e => {
    const box = ctx.root.getBoundingClientRect();
    pointer = {x:(e.clientX - box.left) / box.width * 2 - 1, y:(e.clientY - box.top) / box.height * 2 - 1};
    idle = 0;
    if (drag && free) turn = Math.max(0, Math.min(views.length - 1, drag.from - (e.clientX - drag.x) / (box.width * .55)));
  });
  ctx.listen(window, 'pointerup', () => { drag = null; });
  ctx.listen(window, 'pointercancel', () => { drag = null; });
  ctx.listen(window, 'keydown', e => {
    idle = 0;
    if (!free || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      turn = Math.max(0, Math.min(views.length - 1, Math.round(turn) + (e.key === 'ArrowRight' ? 1 : -1)));
    } else if (e.key.toLowerCase() === 'e') {
      e.preventDefault();
      if (gazed) { ctx.cue('select'); pick(gazed); }
    }
  }, true);

  async function use(thing) {
    if (thing.run) await thing.run(room);
    else {
      const spot = vec(thing.at);
      const away = now.p.clone().sub(spot).setY(0).normalize();
      await walk(thing.shot ?? {pos:spot.clone().addScaledVector(away, .85).setY(Math.min(1.6, spot.y + .55)), look:spot, fov:34});
      light(thing.at, thing.glow ?? 1.3);
      for (const line of thing.say ?? []) await say(typeof line === 'string' ? line : line.key, typeof line === 'string' ? {} : line);
      const target = thing.reach === true || thing.reach === undefined ? thing.at : thing.reach;
      const reaching = target && (thing.verb !== 'look' || thing.reach);
      if (thing.verb === 'turn' && thing.mesh) await turnOver(thing.mesh, thing);
      else if (thing.verb === 'hold') {
        if (reaching) reach(target, {grip:'open', curl:.2});
        await hold(thing.hold ?? thing.label, {seconds:thing.seconds ?? 1.2, onProgress:p => {
          if (reaching) reach(target, {grip:'grip', curl:.2 + p * .8});
          thing.do?.(p, room);
        }});
      } else if (reaching) {
        reach(target, {grip:'cup', curl:.45});
        await ctx.wait(1);
      }
      if (thing.write) await read(thing.write.text, thing.write.by, thing.write.seconds);
      else if (!thing.say && thing.verb !== 'turn') await ctx.wait(1);
    }
    rest();
  }

  try {
    await place.enter?.(room);
    let required = place.things.find(t => t.required && !used.has(t.id));
    for (;;) {
      show(true);
      idle = 0;
      const offs = [];
      const choice = await new Promise((resolve, reject) => {
        resolvePick = resolve;
        const stop = () => reject(aborted());
        ctx.signal.addEventListener('abort', stop, {once:true});
        offs.push(() => ctx.signal.removeEventListener('abort', stop));
        offs.push(ctx.frame(() => {
          required = place.things.find(t => t.required && !used.has(t.id));
          const everything = !open(place.things).length && !open(place.asks ?? []).length;
          if (everything && !required && idle > 1) pick('out');
          else if (required && idle > IDLE) pick(required);
          else if (!required && ctx.timers && idle > AWAY * ctx.timers) pick('out');
        }));
      }).finally(() => offs.forEach(off => off()));
      show(false);
      if (choice === 'out') break;
      used.add(choice.id);
      if (choice.label && place.asks?.includes(choice)) {
        if (choice.shot) await walk(choice.shot);
        light(choice.at, .9);
        for (const line of choice.say) await say(typeof line === 'string' ? line : line.key, typeof line === 'string' ? {} : line);
        await choice.run?.(room);
      } else {
        await use(choice);
        if (choice.mark) marks.add(choice.mark);
      }
      want.power = 0;
      if (!still) await ctx.wait(.3);
      // back to where you were standing, facing what you did
      face(vec(choice.at));
      const to = viewAt(Math.round(turn));
      await walk({pos:to.p, look:to.look, fov:to.fov});
      turn = Math.round(turn);
    }
    await place.out.run?.(room);
    return {marks:[...marks]};
  } finally {
    for (const fn of undo.reverse()) fn();
    if (set.hand) set.hand.root.visible = false;
    set.lamp = null;
    for (const who of Object.keys(set.looks ?? {})) delete set.looks[who];
  }
}
