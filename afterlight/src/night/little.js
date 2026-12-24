// Call Two (PLAN.md 4.7): the city telephone, in four short turns between the story's own lines. We are at his
// end of the wire. The last turn is the pocket: keep him talking while Voss tries to get back in.
import * as T from 'three';
import { take, put } from '../film/acting/held.js';
import { createTalk, createCall, talkCards } from './talk.js';
import { createTeoHand } from './teo-hand.js';

const V = (x, y, z) => new T.Vector3(x, y, z);
// where his hand was left, from one turn to the next
let left = null;

/** His end of the line: at the sea gate with the telephone to his ear, the tide wheel turning behind him. */
function gate(ctx, set, hand) {
  const teo = set.actors.teo;
  if (!teo) return {on() {}, end() {}};
  const head = teo.head(V(0, 0, 0)), yaw = teo.root.rotation.y;
  const f = V(Math.sin(yaw), 0, Math.cos(yaw)), r = V(-Math.cos(yaw), 0, Math.sin(yaw));
  // from a little to his left, so the wheel stands behind him; he sits left of centre, clear of the meter
  const shot = (out, fov) => {
    const pos = head.clone().addScaledVector(f, out).addScaledVector(r, -out * .34);
    const aim = head.clone().sub(pos), right = V(-aim.z, 0, aim.x).normalize();
    const look = head.clone().addScaledVector(right, .09);
    look.y -= .09;
    return {pos, look, fov};
  };
  const MID = shot(1.55, 27), CLOSE = shot(1.2, 23);
  let camera = MID, who = null, held = false;
  const cam = (next, seconds) => {
    if (camera === next) return;
    camera = next;
    ctx.cam(next.pos, next.look, next.fov, ctx.reducedMotion ? 0 : seconds);
  };
  ctx.cam(MID.pos, MID.look, MID.fov, 0);

  const eyes = head.clone().addScaledVector(f, 1);
  set.looks.teo = eyes;
  const thing = take(teo.root, 'phone');
  const now = head.clone(), phone = V(0, 0, 0), spot = V(0, 0, 0), along = V(0, 0, 0), palm = r.clone();
  const q = new T.Quaternion(), back = new T.Quaternion(), e = new T.Euler();
  const grip = {position:spot, along, palm, curl:.75};

  ctx.frame(() => {
    teo.head(now);
    // the telephone to the ear nearer us, mouthpiece by the corner of his mouth
    phone.copy(now).addScaledVector(r, -.1).addScaledVector(f, .03);
    phone.y -= .05;
    spot.copy(phone).addScaledVector(r, -.014);
    spot.y -= .03;
    along.copy(r).multiplyScalar(.6).addScaledVector(f, .35);
    along.y = .75;
    teo.person.reach('left', grip);
    const root = teo.root;
    root.updateMatrixWorld(true);
    thing.object.position.copy(phone);
    root.worldToLocal(thing.object.position);
    q.setFromEuler(e.set(0, yaw - Math.PI / 2, .65, 'YXZ'));
    thing.object.quaternion.copy(back.setFromRotationMatrix(root.matrixWorld).invert().multiply(q));
    // eyes: down at the water for Voss, over to the wheel when his hand is nearly there, up for his sister
    if (who === 'voss' && hand.value > .68) eyes.copy(now).addScaledVector(r, 1.2).addScaledVector(f, .2).setY(now.y - .1);
    else if (who === 'voss') eyes.copy(now).addScaledVector(f, .8).setY(now.y - .5);
    else if (held || who === 'mara') eyes.copy(now).addScaledVector(f, 1).addScaledVector(r, .3).setY(now.y - .08);
    else eyes.copy(now).addScaledVector(f, 1.3).addScaledVector(r, -.45).setY(now.y - .22);
  });

  const feel = (name, cue) => { teo.staged = {feel:name, cue, busy:false, clear() {}, reapply() {}, after() {}}; };
  feel('worry', 'nervous');
  return {
    on(next, down) {
      who = next;
      held = down;
      if (next === 'voss') { feel('fear', 'listen-sad'); cam(CLOSE, 5); }
      else if (down || next === 'mara') { feel('worry', 'listen'); cam(MID, 1.4); }
      else if (next === 'teo') { feel(hand.value > .68 ? 'fear' : 'worry', 'nervous'); cam(MID, 2); }
      else feel(hand.value > .68 ? 'fear' : 'worry', 'wait');
    },
    end() {
      teo.person?.reach('left', null);
      put(teo.root, thing);
    },
  };
}

/** Her lamp: about a second to get on the key, with the words to say if you have not said them. */
async function answered(ctx, key, names, seconds) {
  const tray = names.length ? talkCards(ctx, names, {idle:0}) : null;
  let card = false;
  tray?.picked.then(() => { card = true; key.set(true, 'card'); });
  let age = 0, off = () => {};
  await new Promise(resolve => {
    if (key.down) { resolve(); return; }
    const stop = key.on(down => { if (down) { stop(); off(); resolve(); } });
    off = ctx.frame(dt => { age += dt; if (age >= seconds) { stop(); off(); resolve(); } });
  });
  tray?.close();
  return {held:key.down, card};
}

async function pocket(ctx, key, call, hand) {
  // his hand creeps while you listen: holding stops it, and then you cannot hear him
  const creep = ctx.frame(dt => { if (!key.down && ctx.timers) hand.add(dt * .02 / ctx.timers); });
  let hers = false, counted = false;
  await call.teo('q8');
  await ctx.wait(1.2);
  for (const turn of [1, 2]) {
    ctx.tip(turn === 1 ? 'Her lamp. Hold, and keep talking to him.' : '');
    await key.ring();
    // about a second to get on the key; with timers off, long enough not to be a clock
    const {held, card} = await answered(ctx, key, counted ? [] : ['q9'], ctx.timers ? 1.4 * ctx.timers : 6);
    ctx.tip('');
    if (held) {
      if (!counted) {
        counted = true;
        key.set(true, 'card');
        key.speaker(null);
        await ctx.say('q9', {mood:'warm'});
        key.set(false, 'card');
        hand.add(-.22);
      } else {
        // nothing to say but the key held: she talks into it
        await new Promise(resolve => {
          let age = 0;
          const off = ctx.frame(dt => { age += dt; if (age >= 3.2 || !key.down) { off(); resolve(); } });
        });
      }
      if (card) key.set(false, 'card');
      key.quietLamp();
    } else if (!hers) {
      hers = true;
      await call.voss('q1', {ring:false});
    } else {
      hand.add(.2);
      await ctx.wait(1.4);
      key.quietLamp();
    }
    if (key.down) {
      ctx.tip('Let go. Hear him.');
      await key.until(false, 8);
      ctx.tip('');
    }
    if (turn === 1) {
      await call.teo('q10');
      await ctx.wait(1.6);
    }
  }
  creep();
  await ctx.wait(.6);
}

/** @type {import('./play.js').Piece} */
export default {
  id:'little',
  at:[0, 2, 3, 4].map(line => ({node:'little', line})),
  async run(ctx) {
    const {flags} = ctx.state;
    if (ctx.line === 0) {
      left = null;
      if (!flags.steady && !flags.hand) return {marks:[]};
    }
    const hand = createTeoHand(ctx, left ?? (flags.hand ? .55 : .2));
    let stage = null;
    try {
      hand.show(false);
      await hand.ready;
      const set = await ctx.direct('sump', ['teo']);
      stage = gate(ctx, set, hand);
      hand.show(true);
      const key = createTalk(ctx);
      const call = createCall(ctx, key, hand, {on:stage.on});
      await ctx.wait(.6);
      if (ctx.line === 0) await call.teo(flags.hand ? 'q5' : 'q4');
      else if (ctx.line === 2) {
        await call.mara(['q6'], {mood:'tension'});
        await call.teo('q7');
      } else if (ctx.line === 3) {
        await call.mara(['q2'], {mood:'resolve'});
        hand.add(-.45);
        await call.teo('q3', {mood:'warm'});
      } else await pocket(ctx, key, call, hand);
      await ctx.wait(.5);
      return {marks:[]};
    } finally {
      stage?.end();
      left = hand.value;
      hand.dispose();
    }
  },
};
