// Call One (PLAN.md 4.3), before wake:2: Voss and Mara fight over Teo's hand from the Quince's foredeck.
// She holds the handset to her ear to listen and to her mouth to talk; Sil watches it from the helm.
import * as T from 'three';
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

  // her handset: a marine radio, with her lamp's twin on it, a red bead that blinks when Voss keys
  const radio = mara ? handheld() : null;
  if (radio) mara.root.add(radio.group);
  const bead = radio?.bead;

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
    // beside her jaw to listen, under her chin to talk: the key shows on her body, and never over her mouth
    phone.copy(head).addScaledVector(r, .115 + .01 * talking).addScaledVector(f, .025 + .065 * talking);
    phone.y -= .075 + .08 * talking;
    spot.copy(phone).addScaledVector(r, .014);
    spot.y -= .035;
    along.copy(r).multiplyScalar(-.6).addScaledVector(f, .35);
    along.y = .75;
    palm.copy(r).multiplyScalar(-1).lerp(other.copy(f).multiplyScalar(-1), talking);
    mara.person.reach('right', grip);
    if (radio) {
      const root = mara.root;
      root.updateMatrixWorld(true);
      radio.group.position.copy(phone);
      root.worldToLocal(radio.group.position);
      q.setFromEuler(e.set(-.3 * talking, MARA_YAW, .14 - .24 * talking, 'YXZ'));
      radio.group.quaternion.copy(back.setFromRotationMatrix(root.matrixWorld).invert().multiply(q));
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
      radio?.dispose();
    },
  };
}

/** A hand-held marine radio: dark painted case, pale grille, a stub aerial that leans away from her face. */
function handheld() {
  const owned = [], keep = o => (owned.push(o), o), group = new T.Group();
  const paint = keep(new T.MeshStandardMaterial({color:0x343c38, roughness:.46, metalness:.45}));
  const rubber = keep(new T.MeshStandardMaterial({color:0x14140f, roughness:.8}));
  const pale = keep(new T.MeshStandardMaterial({color:0xb9ab86, roughness:.5, metalness:.6}));
  const add = (geometry, material, x = 0, y = 0, z = 0) => {
    const mesh = new T.Mesh(keep(geometry), material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };
  add(new T.BoxGeometry(.06, .108, .034), paint);
  add(new T.BoxGeometry(.064, .018, .038), rubber, 0, -.052, 0);
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) add(new T.BoxGeometry(.038, .004, .003), pale, 0, -.026 + i * .011, side * .0182);
  add(new T.CylinderGeometry(.005, .0075, .05, 10), rubber, .019, .079, 0).rotation.z = -.18;
  add(new T.CylinderGeometry(.008, .008, .012, 12), pale, -.015, .06, 0);
  const bead = add(new T.SphereGeometry(.007, 10, 8), keep(new T.MeshBasicMaterial({color:new T.Color(5, .25, .08)})), -.001, .062, .012);
  bead.visible = false;
  return {group, bead, dispose() { group.removeFromParent(); owned.forEach(o => o.dispose()); }};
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
