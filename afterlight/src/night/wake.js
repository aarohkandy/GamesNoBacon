// Call One (PLAN.md 4.3), before wake:2: Voss and Mara fight over Teo's hand from the Quince's foredeck.
// She holds the handset to her ear to listen and to her mouth to talk; Sil watches it from the helm.
import * as T from 'three';
import { take, put } from '../film/acting/held.js';
import { createTalk, createCall } from './talk.js';
import { createTeoHand } from './teo-hand.js';

const V = (x, y, z) => new T.Vector3(x, y, z);
// where they stand, and the three ways the camera holds them (both faces in every one)
const MARA = V(-.36, 0, .02), SIL = V(.46, 0, -.5), MARA_YAW = .55, SIL_YAW = -.72;
const BOTH = {pos:V(.1, 1.52, 2.12), look:V(.04, 1.36, -.24), fov:23};
const HERS = {pos:V(-.02, 1.52, 2.0), look:V(-.08, 1.4, -.18), fov:20};
const CLOSE = {pos:V(-.04, 1.53, 1.82), look:V(-.06, 1.43, -.12), fov:19.5};

/** The two of them on the line: what each does with their eyes and face for whoever has it. */
function faces(ctx, set, hand) {
  const mara = set.actors.mara, sil = set.actors.sil;
  mara?.place(MARA, MARA_YAW);
  sil?.place(SIL, SIL_YAW);
  const feel = (actor, name, cue) => {
    if (actor) actor.staged = {feel:name, cue, busy:false, clear() {}, reapply() {}, after() {}};
  };
  const eyes = {mara:V(1, 1.3, 1), sil:V(0, 1.4, 0)};
  set.looks.mara = eyes.mara;
  set.looks.sil = eyes.sil;
  set.lamp = {p:V(-1.15, 1.85, .8), power:.75, distance:3.4};

  // her handset, with her lamp's twin on it: a red bead that blinks when Voss keys
  const thing = mara ? take(mara.root, 'phone') : null;
  const bead = new T.Mesh(new T.SphereGeometry(.009, 10, 8), new T.MeshBasicMaterial({color:new T.Color(5, .25, .08)}));
  bead.position.set(0, .098, .03);
  bead.visible = false;
  thing?.object.add(bead);

  const head = new T.Vector3(), other = new T.Vector3(), spot = new T.Vector3(), phone = V(-.36, 1.5, .02);
  const f = V(Math.sin(MARA_YAW), 0, Math.cos(MARA_YAW)), r = V(-Math.cos(MARA_YAW), 0, Math.sin(MARA_YAW));
  const q = new T.Quaternion(), back = new T.Quaternion(), e = new T.Euler();
  const along = new T.Vector3(), palm = new T.Vector3(), grip = {position:spot, along, palm, curl:.75};
  let talking = 0, who = null, down = false, keyed = false, camera = BOTH;
  const cam = (shot, seconds) => {
    if (camera === shot) return;
    camera = shot;
    ctx.cam(shot.pos, shot.look, shot.fov, ctx.reducedMotion ? 0 : seconds);
  };
  ctx.cam(BOTH.pos, BOTH.look, BOTH.fov, 0);

  ctx.frame((dt, time) => {
    if (!mara) return;
    talking += ((down || who === 'mara' ? 1 : 0) - talking) * Math.min(1, dt * 11);
    mara.head(head);
    // at her ear to listen, at her mouth to talk: the key shows on her body
    phone.copy(head).addScaledVector(r, .105 - .07 * talking).addScaledVector(f, .11 * talking);
    phone.y -= .025 + .075 * talking;
    spot.copy(phone).addScaledVector(r, .012);
    spot.y -= .055;
    along.copy(r).multiplyScalar(-.6).addScaledVector(f, .35);
    along.y = .75;
    palm.copy(r).multiplyScalar(-1).lerp(other.copy(f).multiplyScalar(-1), talking);
    mara.person.reach('right', grip);
    if (thing) {
      const root = mara.root;
      root.updateMatrixWorld(true);
      thing.object.position.copy(phone);
      root.worldToLocal(thing.object.position);
      q.setFromEuler(e.set(-.55 * talking, MARA_YAW, .16 - .36 * talking, 'YXZ'));
      thing.object.quaternion.copy(back.setFromRotationMatrix(root.matrixWorld).invert().multiply(q));
      bead.visible = keyed && (ctx.reducedMotion || Math.sin(time * 14) > -.2);
    }
    set.lamp.power = .72 + .42 * talking;
    set.lamp.power *= 1 + (ctx.reducedMotion ? 0 : .03 * Math.sin(time * 7.3) * Math.sin(time * 2.9));
    // eyes: hers out over the water when she talks, down when Voss is in her ear; his on the telephone
    if (down || who === 'mara') eyes.mara.set(1.7, 1.52, 2.6);
    else if (who === 'voss') eyes.mara.copy(head).addScaledVector(f, .8).setY(head.y - .5);
    else eyes.mara.copy(head).addScaledVector(f, 1.4).addScaledVector(r, -.5).setY(head.y - .22);
    if (who === 'voss' || who === 'teo') eyes.sil.copy(phone);
    else eyes.sil.copy(head);
    if (sil) sil.person.reach('left', other.set(1.19, 1.09, -.94));
  });

  return {
    /** talk.js calls this as the wire changes hands. */
    on(next, held) {
      who = next;
      down = held;
      if (next === 'voss') keyed = true;
      else if (next === null) keyed = false;
      const gone = hand.value >= 1;
      if (gone) { feel(mara, 'fear', 'nervous'); feel(sil, 'fear', 'nervous'); cam(CLOSE, .9); return; }
      if (held || next === 'mara') { feel(mara, 'neutral', 'listen'); feel(sil, 'worry', 'listen'); cam(HERS, 1.1); }
      else if (next === 'voss') { feel(mara, 'anger', 'listen-sad'); feel(sil, 'anger', 'listen'); cam(CLOSE, 5.5); }
      else if (next === 'teo') { feel(mara, 'grief', 'listen-sad'); feel(sil, 'worry', 'listen-sad'); cam(BOTH, 2.6); }
      else { feel(mara, 'worry', 'nervous'); feel(sil, 'worry', 'wait'); cam(BOTH, 3.5); }
    },
    keying(on) { keyed = on; },
    end() {
      mara?.person.reach('right', null);
      sil?.person.reach('left', null);
      bead.removeFromParent();
      bead.geometry.dispose();
      bead.material.dispose();
      if (thing) put(mara.root, thing);
    },
  };
}

/** @type {import('./play.js').Piece} */
export default {
  id:'wake',
  at:[{node:'wake', line:2}],
  async run(ctx) {
    const hand = createTeoHand(ctx, .08);
    let stage = null;
    try {
      hand.show(false);
      await hand.ready;
      const set = await ctx.direct('deck', ['mara', 'sil']);
      hand.show(true);
      stage = faces(ctx, set, hand);
      const key = createTalk(ctx);
      const call = createCall(ctx, key, hand, {on:stage.on});
      stage.on(null, false);
      let told = false;
      const wheel = async () => {
        if (told || !hand.reached) return;
        told = true;
        await call.teo('cT', {mood:'fear'});
      };

      await ctx.wait(.9);
      ctx.tip('Voss has a line to Teo. When her lamp blinks, hold the key and talk over her.');
      stage.keying(true);
      await key.ring();
      await ctx.wait(1);
      const first = await call.voss('c1', {ring:false});
      ctx.tip(first < .5 ? 'She can’t reach him while you hold. You can’t hear her either.'
        : 'He heard that. While you let her talk, his hand moves.');
      await ctx.wait(2);
      ctx.tip('');
      const second = await call.voss('c2');
      await wheel();
      await ctx.wait(.3);
      if (second >= .5) {
        await call.teo('c3');
        const answer = await call.mara([ctx.state.flags.light === 'played' ? 'c4' : 'c4s', 'c11']);
        hand.add(answer === 0 ? -.3 : -.08);
        await wheel();
        await ctx.wait(.3);
      }
      await call.teo('c5');
      // only somebody who heard the question knows which of these answers it
      const proof = await call.mara(['c12', 'c6'], {auto:1, mood:'warm'});
      if (proof === 1) {
        hand.add(-.3);
        await call.teo('c7', {mood:'warm'});
      } else {
        hand.add(.2);
        ctx.tip('He asked what is behind your ear.');
        await ctx.wait(1.8);
        ctx.tip('');
      }
      await wheel();
      await call.mara(['c8']);
      hand.add(-.1);
      await call.teo('c9');
      if (hand.value >= .5) {
        await call.mara(['c13'], {mood:'warm'});
        await call.teo('c14', {mood:'warm'});
        hand.add(-.3);
      }
      await ctx.wait(.6);
      await call.voss('c10');
      await wheel();
      await ctx.wait(.7);
      return {marks:[hand.reached ? 'hand' : 'steady']};
    } finally {
      stage?.end();
      hand.dispose();
    }
  },
};
