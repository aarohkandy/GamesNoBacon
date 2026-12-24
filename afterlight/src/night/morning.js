// Morning (PLAN.md 4.12): wherever she lives now, a door frame. She writes their heights from memory in her mother's
// red pencil, marks her own, and if Teo is alive he rings and she goes up on her toes to draw his above hers.
// True in all 81 endings: no place from the story, no scores, at most four plain lines.
import * as T from 'three';
import { endings } from '../film/endings.js';
import { createHand } from '../film/sets/hand.js';
import { buildMorning, CASING, MARKS } from './morning-set.js';

const PROMISE = [['rush', 'You told a girl you’d send her father up.'],
  ['line', 'You promised a girl her father. The watchman got his minute.'],
  ['undertow', 'You promised a girl her father. The rope slipped.']];

/** What she kept of the night: the first four that are true, no scores. */
export function kept(state, history = [], teoAlive = true) {
  const flags = state?.flags ?? {}, lines = [];
  if (flags.told) lines.push('Number seven sat with her. He knows she was looking at him.');
  else if (flags.hurried) lines.push('Number seven sat with her, in the dark.');
  if (teoAlive && flags.steady) lines.push('Teo’s hand stayed off the gate.');
  else if (teoAlive && flags.hand) lines.push('Teo’s hand found the wheel, and came away.');
  const promise = flags.promised && PROMISE.find(([id]) => history.some(entry => entry.choice === id));
  if (promise) lines.push(promise[1]);
  for (const [flag, text] of [['cracked', 'Voss said the rest of it.'], ['count', 'You learned the count.'], ['page', 'Her draft is in your pocket.'],
    ['aired', 'The city heard it from you.'], ['letters', 'One of your letters is in your coat.'], ['three', 'Three came over the side.'],
    ['glove', 'You kept the glove with the red birds.']]) if (flags[flag]) lines.push(text);
  return lines.slice(0, 4);
}

const STYLE = `.morning-veil {position:absolute;inset:0;background:#000;opacity:1;transition:opacity 1.4s;pointer-events:none}
.morning-kept {position:absolute;left:5%;top:50%;translate:0 -50%;width:min(34%,19em);pointer-events:none}
.morning-kept p {margin:0 0 .8em;font:380 calc(clamp(16px,1.65vw,31px) * var(--type-scale,1))/1.45 var(--serif);color:#f6efdf;text-shadow:0 1px 3px #000,0 0 16px #000;animation:rise 1.1s both}
.morning-drag {position:absolute;inset:var(--bar,0) 0;touch-action:none;cursor:ew-resize}
#game[data-night=morning] .where {visibility:hidden} /* it is not 02:00 any more */
@media(max-height:590px) {.morning-kept p {font-size:14px}}`;

const V = (x, y, z) => new T.Vector3(x, y, z);
// where she stands to write on the frame, and which way she faces
const STAND = V(-.33, 0, .47), YAW = Math.atan2(.33, -.47);
const PENCIL_WAY = V(-.4, .14, -.9).normalize(); // into the wood, up and to the left
const GRIP = {pos:[.088, .028, .012], rot:[0, -.35, 0], curl:[.45, .5, .72, .82, .9]};

/** @type {import('./play.js').Piece} */
export default {
  id:'morning',
  at:'ending',
  async run(ctx) {
    const teoAlive = endings[ctx.node.id]?.teoAlive !== false;
    const element = (tag, className) => {
      const el = document.createElement(tag);
      el.className = className;
      ctx.root.append(el);
      return el;
    };
    element('style', '').textContent = STYLE;
    /** a button that is held (or pressed once): does itself after the usual wait */
    const held = async (label, options) => {
      const el = element('button', 'night-btn');
      el.type = 'button';
      el.textContent = label;
      el.focus({preventScroll:true});
      await ctx.hold(el, options);
      el.remove();
    };
    const veil = element('div', 'morning-veil');
    const score = (mood, lines = []) => ctx.sound?.story?.({id:'morning', mood, lines, ending:false}, 0);
    score('grief'); // silence, so the pencil is heard

    const handMade = createHand(ctx.renderer, 'mara').catch(error => { console.warn('Morning: no hand', error); return null; });
    const set = await ctx.direct(endings[ctx.node.id]?.set ?? 'kitchen', ['mara']);
    const hand = await handMade;
    const mara = set.actors.mara, person = mara.person, scene = set.scene;
    const room = buildMorning({exposure:set.data.exposure ?? 1});

    // ---- the set steps out: only she and this room are left, lit by this window ----
    const before = {background:scene.background, fog:scene.fog, env:scene.environmentIntensity, update:set.data.update,
      shown:scene.children.map(child => [child, child.visible])};
    for (const [child] of before.shown) if (child !== mara.root) child.visible = false;
    // whatever she was holding in the last scene is put away
    const carried = Object.values(mara.root.userData.props ?? {}).filter(prop => prop.visible);
    for (const prop of carried) prop.visible = false;
    ctx.add(room.group, scene);
    scene.background = new T.Color(0x010101);
    scene.fog = null;
    scene.environmentIntensity = .06;
    mara.place(STAND, YAW);
    let restored = false;
    const restore = () => {
      if (restored) return;
      restored = true;
      for (const [child, visible] of before.shown) child.visible = visible;
      Object.assign(scene, {background:before.background, fog:before.fog, environmentIntensity:before.env});
      set.data.update = before.update;
      for (const prop of carried) prop.visible = true;
      for (const limb of ['left', 'right']) { person.reach(limb, null); person.hold(null, limb); }
      hand?.dispose();
      room.dispose();
    };
    ctx.signal.addEventListener('abort', restore, {once:true});

    // ---- what moves, every frame, after the actor and before the picture is drawn ----
    const bone = name => person.bones['Bip01 ' + name];
    const writer = {on:false, goal:V(CASING.x, 1, CASING.front), at:V(CASING.x, 1, CASING.front), rate:14};
    let toes = 0, onPhone = false, earPencil = true;
    const pencil = room.pencil(), worn = room.pencil();
    pencil.visible = false;
    const fingers = [];
    // her right hand only: the cut hand still carries the bones of the left
    hand?.root.traverse(o => { if (o.isBone && /[ _]R[ _]Finger(12|02)$/.test(o.userData.name ?? o.name)) fingers.push(o); });
    if (hand) room.group.add(hand.root);
    const a = V(0, 0, 0), b = V(0, 0, 0), side = V(0, 0, 0), ahead = V(0, 0, 0);
    const q = new T.Quaternion(), pq = new T.Quaternion(), turn = new T.Quaternion();
    /** turn a bone about an axis of the world */
    const spin = (object, axis, angle) => {
      object.parent.updateWorldMatrix(true, false);
      object.parent.getWorldQuaternion(pq);
      object.getWorldQuaternion(q).premultiply(turn.setFromAxisAngle(axis, angle));
      object.quaternion.copy(pq.invert().multiply(q));
      object.updateMatrixWorld(true);
    };
    const tiptoe = angle => {
      mara.root.position.copy(STAND);
      if (angle < .002) return;
      mara.root.updateMatrixWorld(true);
      side.set(1, 0, 0).applyQuaternion(mara.root.quaternion);
      let lift = 0;
      for (const s of ['L', 'R']) {
        const foot = bone(s + ' Foot'), toe = bone(s + ' Toe0');
        if (!foot || !toe) continue;
        const was = toe.getWorldPosition(a).y;
        spin(foot, side, angle);
        lift += (was - toe.getWorldPosition(b).y) / 2;
        spin(toe, side, -angle);
      }
      mara.root.position.y = STAND.y + lift;
      mara.root.updateMatrixWorld(true);
    };
    const headSpot = (out, right, up, forward) => {
      bone('Head').getWorldPosition(out);
      side.set(-1, 0, 0).applyQuaternion(mara.root.quaternion); // her own right
      ahead.set(0, 0, 1).applyQuaternion(mara.root.quaternion);
      return out.addScaledVector(side, right).addScaledVector(ahead, forward).add(a.set(0, up, 0));
    };
    set.data.update = (t, dt, camera) => {
      room.tick(ctx.reducedMotion ? 0 : t);
      tiptoe(toes * (.5 + (ctx.reducedMotion ? 0 : .025 * Math.sin(t * 11) * toes)));
      if (earPencil) {
        headSpot(worn.position, .082, .035, .005);
        worn.quaternion.setFromUnitVectors(a.set(1, 0, 0), b.copy(ahead).add(side.multiplyScalar(.12)).add(V(0, .25, 0)).normalize());
      }
      if (onPhone) {
        headSpot(room.handset.position, -.098, .02, .01);
        room.handset.quaternion.setFromAxisAngle(V(0, 1, 0), mara.root.rotation.y - Math.PI / 2);
      }
      pencil.visible = writer.on;
      worn.visible = mara.root.visible;
      if (hand) hand.root.visible = writer.on;
      if (!writer.on) return;
      writer.at.lerp(writer.goal, 1 - Math.exp(-dt * writer.rate));
      pencil.quaternion.setFromUnitVectors(a.set(1, 0, 0), PENCIL_WAY);
      pencil.position.copy(writer.at).addScaledVector(PENCIL_WAY, -.0805);
      if (!hand) return;
      camera.updateMatrixWorld();
      hand.pose(camera, writer.at, .72, -.25);
      if (fingers.length) {
        const pinch = b.set(0, 0, 0);
        for (const f of fingers) pinch.add(f.getWorldPosition(a));
        pinch.divideScalar(fingers.length);
        hand.root.position.add(a.copy(writer.at).addScaledVector(PENCIL_WAY, -.048).sub(pinch));
        hand.root.updateMatrixWorld(true);
      }
    };

    // ---- cameras ----
    const cam = (pos, look, fov, secs = 0) => ctx.cam(pos, look, fov, secs);
    const close = (y, secs = 0, far = 1.45) => cam([.34, y + .1, far], [.17, y + .005, 0], 17, secs);
    const wide = (secs = 0) => cam([-1.18, 1.55, 2.62], [.16, 1.3, 0], 25, secs);
    const profile = (secs = 0) => cam([-1.62, 1.56, 1.2], [.1, 1.47, .2], 22, secs);
    const heels = (secs = 0) => cam([.42, .16, 1.62], [-.27, .11, .43], 17, secs);
    const seeWriter = on => { writer.on = on; mara.root.visible = !on; };
    const lift = y => V(CASING.x - .09, y - .02, CASING.front + .09); // the pencil just off the wood

    // ---- 1. from memory, one mark at a time ----
    const mark = id => room.marks[id];
    const first = MARKS[0];
    seeWriter(true);
    close(first.y);
    writer.goal.copy(lift(first.y));
    writer.at.copy(writer.goal);
    set.looks.mara = V(CASING.x, 1.6, 0);
    await ctx.wait(.5);
    veil.style.opacity = '0';
    await ctx.wait(.7);

    /** the pencil writes a mark over `seconds`, from where it has got to */
    const write = async (made, seconds, from = 0) => {
      writer.goal.copy(made.tip);
      writer.rate = 16;
      await ctx.wait(.22);
      let p = from, sound = 0;
      await new Promise((done, fail) => {
        const off = ctx.frame(dt => {
          p = Math.min(1, p + dt * (1 - from) / seconds);
          writer.goal.copy(made.progress(p));
          sound -= dt;
          if (sound <= 0) { ctx.cue('ink'); sound = .34; }
          if (p >= 1) { off(); done(); }
        });
        ctx.signal.addEventListener('abort', () => fail(new DOMException('The piece was stopped', 'AbortError')), {once:true});
      });
    };
    for (const [i, {id, y}] of MARKS.slice(0, 5).entries()) {
      if (i) { close(y, .75); writer.rate = 7; writer.goal.copy(lift(y)); await ctx.wait(.6); }
      await write(mark(id), i ? 1.15 : 1.6);
      await ctx.wait(.3);
    }

    // ---- 2. her own: the pencil from behind her ear ----
    seeWriter(false);
    wide();
    set.looks.mara = V(CASING.x, 1.5, 0);
    await ctx.wait(1.1);
    await ctx.button('Take the pencil from behind your ear');
    const ear = V(0, 0, 0);
    headSpot(ear, .11, .01, .02);
    person.reach('right', ear);
    await ctx.wait(.85);
    earPencil = false;
    person.hold(worn, 'right', GRIP);
    person.reach('right', V(CASING.x - .03, 1.55, .15));
    await ctx.wait(1.1);

    // the line across the top of her head, drawn by the player's own hand
    const own = mark('mara');
    seeWriter(true);
    close(1.73, 0, 1.6);
    writer.goal.copy(own.tip);
    writer.at.copy(own.tip);
    writer.rate = 30;
    ctx.tip('Drag across the frame, at the top of your head.');
    let drawn = 0, inked = 0;
    const draw = p => {
      if (p <= drawn) return;
      if (p - inked > .12) { inked = p; ctx.cue('ink'); }
      drawn = Math.min(1, p);
      writer.goal.copy(own.progress(drawn * own.lineShare));
    };
    const surface = element('div', 'morning-drag');
    ctx.root.prepend(surface);
    await new Promise((done, fail) => {
      let lastX = null, over = false, pulled = 0;
      const finish = () => { if (!over) { over = true; off(); surface.remove(); done(); } };
      const stop = [
        ctx.listen(surface, 'pointerdown', e => { lastX = e.clientX; surface.setPointerCapture?.(e.pointerId); }),
        ctx.listen(surface, 'pointerup', () => { lastX = null; }),
        ctx.listen(surface, 'pointercancel', () => { lastX = null; }),
        ctx.listen(surface, 'pointermove', e => {
          if (lastX === null || ctx.paused) return;
          pulled += Math.max(0, e.clientX - lastX) / (surface.clientWidth * .34);
          lastX = e.clientX;
          draw(pulled);
        }),
      ];
      const off = ctx.frame(() => { if (drawn >= 1) { for (const unlisten of stop) unlisten(); finish(); } });
      held('Hold: draw the line', {seconds:2, onProgress:draw}).then(() => draw(1), fail);
      ctx.signal.addEventListener('abort', () => fail(new DOMException('The piece was stopped', 'AbortError')), {once:true});
    });
    ctx.root.querySelector('.night-btn')?.remove();
    ctx.tip('');
    await write(own, .9, own.done);
    await ctx.wait(.6);

    if (teoAlive) {
      // ---- 3. the telephone ----
      writer.goal.copy(lift(1.6)).add(V(-.05, -.1, .1));
      writer.rate = 5;
      ctx.cue('phone');
      await ctx.wait(1.3);
      seeWriter(false);
      profile();
      person.hold(worn, 'right', GRIP);
      person.reach('right', V(STAND.x + .2, 1.05, STAND.z - .05));
      set.looks.mara = V(-1.6, 1.3, 1.1);
      await ctx.wait(1.2);
      ctx.cue('phone');
      await ctx.wait(1.4);
      const at = V(0, 0, 0);
      headSpot(at, -.11, -.06, .03);
      person.reach('left', at);
      await ctx.wait(.6);
      onPhone = true;
      room.handset.visible = true;
      set.looks.mara = V(CASING.x, 1.75, 0);
      await ctx.wait(.5);
      await ctx.say('m1', {mood:'warm'});
      await ctx.say('m2', {mood:'warm', gap:.5});

      // ---- 4. up on her toes ----
      const his = mark('teo');
      heels();
      let high = false;
      await held('Hold: up on your toes', {seconds:5, onProgress:p => {
        toes = Math.min(1, p / .4);
        const up = p > .42;
        if (up !== high) {
          high = up;
          seeWriter(up);
          if (up) { close(1.8, 0, 1.6); writer.at.copy(his.tip); writer.goal.copy(his.tip); writer.rate = 25; } else heels();
        }
        if (up && (p - .42) / .56 > his.done) {
          writer.goal.copy(his.progress((p - .42) / .56));
          if (Math.random() < .08) ctx.cue('ink');
        }
      }});
      toes = 1;
      seeWriter(true);
      close(1.8, 0, 1.6);
      if (his.done < 1) await write(his, 1.2, his.done);
      writer.goal.copy(lift(1.85));
      writer.rate = 4;
      await ctx.wait(.7);
      seeWriter(false);
      mara.root.visible = false; // only the two lines
      close(1.77, 3.5, 1.9);
      await ctx.wait(2.4); // she does not come down, and says nothing
      await ctx.say('m3', {mood:'warm', gap:.9});
      mara.root.visible = true;
      heels();
      await ctx.wait(.7);
      await ctx.say('m4', {mood:'warm', gap:.8});
      score('warm', [['Mum', '']]); // her mother's tune, only now
      await ctx.wait(1.4);
    } else {
      // no telephone. Her hand goes down to his last mark, and stays
      const last = mark('t3');
      writer.goal.copy(lift(1.72));
      writer.rate = 4;
      await ctx.wait(1);
      close(1.52, 2.5);
      writer.rate = 2.2;
      writer.goal.set(CASING.x + .02, last.y + .012, CASING.front + .004);
      await ctx.wait(4.5);
    }

    // ---- 5. the whole frame, and what she kept ----
    seeWriter(false);
    toes = 0;
    onPhone = false;
    room.handset.visible = false;
    person.reach('left', null);
    person.reach('right', null);
    person.hold(worn, 'right', GRIP);
    set.looks.mara = V(CASING.x, 1.6, 0);
    cam([-.62, 1.4, 2.9], [-.4, 1.3, 0], 26);
    await ctx.wait(.1);
    cam([-.7, 1.36, 3.7], [-.62, 1.24, 0], 26, 9);
    await ctx.wait(1.6);
    const lines = kept(ctx.state, ctx.history, teoAlive);
    const list = element('div', 'morning-kept');
    list.setAttribute('role', 'status');
    for (const line of lines) {
      list.appendChild(document.createElement('p')).textContent = line;
      await ctx.wait(2.3);
    }
    await ctx.wait(1.2);
    await ctx.button('Close', {idle:lines.length ? 10 : 4});
    veil.style.opacity = '1';
    await ctx.wait(1.3);
    restore();
    return {marks:[]};
  },
};
