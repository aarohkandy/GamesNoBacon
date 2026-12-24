// Choosing and moving the camera: which setup a line gets (the shot list in shots.js, the hand-set moves in
// moves.js, an ending's own picture), where it stands, the light that goes with it and how it moves while it holds.
import * as T from 'three';
import { isPerson, shotFor } from './shots.js';
import { actionLost, coverage, frameShot, inFrame, MOST, nearCover, overFace, through } from './framing.js';
import { about, moveFor, whomOf } from './moves.js';
import { keepSil } from './sets/parts/silshots.js';
import { framing } from './endings.js';
import { closesFor, closeShot, noteSize, ROOMS, SECS, sized } from './closes.js';
import { makeProp } from './props.js';
import { faceLight } from './facelight.js';
import { beatsFor } from './acting/direct.js';
import { ruleFor } from './acting/words.js';

export const UP = T.Object3D.DEFAULT_UP;
export const vec = p => new T.Vector3(...p);
export const flat = v => v.setY(0).normalize();
export const DIM = .45;
// how soft the background goes: at full strength the far windows turned into big dots
const SOFT = .4;
// One establishing angle per set that no other set has: [camera, target, fov]. Taken for a wide when it sees.
const SIGNATURE = {
  office:[[-1.15, 1.4, -1.05], [-.27, 1.3, .85], 32], // from behind the desk lamp
  ward:[[-3.4, 1.15, -.75], [0, 1.05, -.2], 36], // low along the beds
  heights:[[0, 1.85, 4.3], [.35, 1.25, -1], 32], // wide from behind them, the lit city beyond
  tower:[[.5, 1.75, -4.1], [.3, 1.25, .2], 36], // through the window from outside
};
// The tight close-up, kept for the strongest lines only. false puts them back on the normal close-up.
const TIGHT = false; // never fov 10 held on a face (facetest/FRAMING.md)
const STRONG = ['wake:2', 'home:1', 'little:1', 'advance-tag:0', 'spire-needle:0'];
// His wife's memory of the kitchen by day, through her own eyes.
const hand = (from, to, at, fov) => ({from:{p:from, at}, to:{p:to, at}, fov, secs:9});
const MEMORY = {...hand([.1, 1.55, .72], [0, 1.5, .3], [-.3, 1.1, -1.2], 46), lantern:true};
// shots that are about a face: the portrait light, and more pixels
const CLOSE = /^(cu|ots|tight|profile|choose)$/;
// a head's share of the picture height from which a face reads as the one talking
const TALKING = .2;
// PLACES.md: no open mouth in close-up until the new mouth is in. Set to true when it is, and the talker may be close again.
const NEW_MOUTH = false;
/** shown close, this one's mouth would be judged (the old man's holds up) */
const talksBadly = who => !NEW_MOUTH && Boolean(who) && who !== 'old_man';
/** Whose hands are at work as this line is said, so that the picture must show them: the speaker's, and Mara's as
 *  she answers (when she is the one talking, whoever answers her). */
function atWork(set, node, line, who, cast) {
  if (!node.stage) return [];
  const beats = beatsFor(node, line);
  const acts = id => {
    const beat = beats.get(id);
    return Boolean(beat?.do) && (beat.at === line || beat.at === -1 && !line) && cast.includes(id) && set.actors[id]?.root.visible
      && !/^(head|walk|still|sit)$/.test(ruleFor(beat.do)?.business ?? 'head');
  };
  const other = who === 'mara' ? cast.find(id => id !== who && acts(id)) : acts('mara') ? 'mara' : undefined;
  return [acts(who) ? who : undefined, other].filter(Boolean);
}
/** fit(close) sets how many pixels the next shot is drawn with. */
export function createCamera({camera, lens, canvas, fit}) {
  const ray = new T.Raycaster();
  const tmp = new T.Vector3(), tmp2 = new T.Vector3(), lookAt = new T.Vector3();
  let shot = null, shotTime = 0, ending = null;
  let wire = false; // the line up is said by somebody who is not in this picture's place
  let asked = null; // the picture a choice was opened on

  function dropEnding() {
    ending?.forEach(prop => { prop.removeFromParent(); prop.userData.dispose(); });
    ending = null;
  }

  /** The last picture of an ending: one object, one light on it, one move (endings.js). */
  function stageEnding(set, row, cast) {
    const prop = makeProp(row.prop.kind, row.prop.color, row.prop.count);
    const big = prop.userData.radius > .4;
    const {anchors} = set.data;
    const person = set.actors[cast[0]]?.root;
    // on the quay the last object stands on the laid table (or beside it), so the lamp is in the picture
    const P = !big && (anchors.table || anchors.bench) ? set.anchor(anchors.table ? 'table' : 'bench').p
      : set.name === 'quay' ? (big ? vec([1.1, 0, -11.3]) : vec([.05, .685, -12.3]))
        : person.position.clone().add(tmp.set(Math.sin(person.rotation.y) * .9, 0, Math.cos(person.rotation.y) * .9));
    prop.position.copy(P);
    set.scene.add(prop);
    if (set.name === 'quay' && person) { person.position.set(1.15, 0, -13.5); person.rotation.y = -1.1; }
    ending = [prop];
    const f = framing(row.framing, P, prop.userData.radius);
    if (f.door) {
      const door = makeProp('doorway', 0x3a2c20);
      door.position.fromArray(f.door.p);
      door.scale.setScalar(f.door.s);
      set.scene.add(door);
      ending.push(door);
    }
    // indoors there is no port to crane out over: rise a little and stay on the object
    if (row.framing === 'crane' && !['quay', 'deck', 'heights', 'market'].includes(set.name)) {
      f.to = {p:[f.from.p[0], f.from.p[1] + .7, f.from.p[2]], at:f.from.at};
    }
    // on the roofs the crane ends a little higher in its look, so the low moon or sun stands in the last picture
    if (row.framing === 'crane' && set.name === 'heights') f.to.at = [f.to.at[0], f.to.at[1] + .7, f.to.at[2]];
    // keep the camera this side of the walls (measured from the object, not from a far view)
    const on = vec(f.from.at);
    for (const end of [f.from, f.to]) {
      const from = vec(end.p), distance = on.distanceTo(from);
      const free = clear(set, on, from);
      if (free < distance) end.p = from.sub(on).setLength(Math.max(.5, free)).add(on).toArray();
    }
    // the object is the subject: anyone standing between it and the lens steps out of the picture
    for (const who of cast) {
      const root = set.actors[who]?.root;
      if (!root) continue;
      const blocks = [f.from, f.to].some(end => {
        const x = end.p[0] - P.x, z = end.p[2] - P.z, length = x * x + z * z || 1;
        const t = ((root.position.x - P.x) * x + (root.position.z - P.z) * z) / length;
        return t > .1 && t < 1.3 && Math.hypot(root.position.x - P.x - x * t, root.position.z - P.z - z * t) < .42;
      });
      // nobody's back or hair over more than a fifth of the last picture, at either end of its move
      const covers = [f.from, f.to].some(end => coverage({pos:vec(end.p), target:vec(end.at), fov:f.fov}, set.actors[who]) > MOST);
      if (blocks || row.alone || covers || !shows(set, f, who)) root.visible = false;
    }
    if (row.noCrowd) set.data.group.traverse(o => { if (o.name === 'crowd') o.visible = false; });
    // where asked, the crane starts far enough along that every head is in from the first frame
    const kept = !row.whole ? [] : cast.filter(who => set.actors[who]?.root.visible);
    for (let i = 0; i < 4 && !kept.every(who => shows(set, {...f, to:f.from}, who)); i++)
      f.from = {...f.from, p:f.from.p.map((n, k) => n + (f.to.p[k] - n) / (4 - i))};
    light(set, tmp2.copy(P).setY(P.y + prop.userData.height / 2).clone(), new T.Vector3(0, 0, 1), new T.Vector3(1, 0, 0), .55);
    return {move:f, fov:f.fov, aperture:.7, lamp:{p:P.clone().add(tmp.set(.45, prop.userData.height + .4, .35)), power:.9}, fill:{at:P.clone(), from:vec(f.from.p)}};
  }

  /** Does the camera a move ends on still see the person speaking? */
  function shows(set, m, who) {
    const actor = set.actors[who];
    if (!actor?.root.visible || m.hide?.includes(who)) return true;
    const head = actor.head(new T.Vector3()), from = vec(m.to.p);
    camera.position.copy(from);
    camera.fov = m.fov;
    camera.lookAt(vec(m.to.at));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const at = head.clone().project(camera);
    return Math.abs(at.x) < .9 && Math.abs(at.y) < .9 && at.z < 1 && clear(set, head, from) >= head.distanceTo(from) - .2;
  }

  /**
   * The rule for every picture of a spoken line -> what is wrong with this camera, or ''. The face or clear profile of
   * `who` is in the frame and near enough to read, and nothing near the lens covers more than about a fifth of it.
   * `who` '' is a voice on a wire, or a line held on somebody else: then a listener's face is. So no line ever sits
   * on a thing or an empty wall. `hide`: who the shot takes out. cut() keeps the same face sharp.
   */
  function fault(set, cam, who, {hide = []} = {}) {
    const there = Object.entries(set.actors).filter(([name, actor]) => actor.root.visible && !hide.includes(name));
    const face = ([name, actor]) => {
      const eye = actor.head(new T.Vector3()), at = inFrame(cam, eye);
      const open = drop => {
        const p = eye.clone().setY(eye.y - drop);
        return !(set.solid && set.solid.ray(p, cam.pos, .25) < p.distanceTo(cam.pos) - .12)
          && !there.some(([other, body]) => other !== name && through(body, p, cam.pos, .16));
      };
      const yaw = actor.root.rotation.y, dx = cam.pos.x - eye.x, dz = cam.pos.z - eye.z;
      const toward = a => (Math.sin(a) * dx + Math.cos(a) * dz) / (Math.hypot(dx, dz) || 1) > -.2;
      // the body is not the face: the head goes on round to what the staging has them look at (cast.js: 1.7 at most)
      const gaze = actor.staged?.look?.(actor);
      const off = gaze ? Math.atan2(gaze.x - eye.x, gaze.z - eye.z) - yaw : 0;
      const head = yaw + Math.max(-1.7, Math.min(1.7, Math.atan2(Math.sin(off), Math.cos(off))));
      return at.z > 0 && Math.abs(at.x) < .9 && Math.abs(at.y) < .9 && [0, .08, -.07].filter(open).length > 1
        && toward(yaw) && toward(head)
        && .25 / (2 * eye.distanceTo(cam.pos) * Math.tan(cam.fov * Math.PI / 360)) > .045;
    };
    // a voice from elsewhere: whoever listens is not so near that the voice reads as theirs
    if (!who && wire && there.some(([, actor]) => weight(set, cam, actor) > 0 && size(cam, actor.head(new T.Vector3())) > TALKING)) return 'a listener at talking distance';
    const one = who ? there.find(([name]) => name === who) : there.find(face);
    if (!one) return who ? 'the speaker is not in it' : 'nobody’s face in it';
    if (who && !face(one)) return 'the speaker’s face is not seen';
    if (who && there.some(([name, actor]) => name !== who && weight(set, cam, actor) > weight(set, cam, one[1]) * 1.35)) return 'somebody else is the face';
    const others = there.filter(entry => entry !== one).map(([, actor]) => actor);
    if (others.some(other => overFace(cam, one[1], other) > .15)) return 'somebody across the face';
    const far = one[1].head(new T.Vector3()).distanceTo(cam.pos);
    return nearCover(set.solid, cam, others, far) > MOST * 1.1 ? 'something across the lens' : '';
  }

  /** A head's share of the picture height from this camera. */
  const size = (cam, eye) => .25 / (2 * eye.distanceTo(cam.pos) * Math.tan(cam.fov * Math.PI / 360));
  /** How much this face is the one looked at: its size, less to the side or turned away; 0 out of the picture. */
  function weight(set, cam, actor) {
    const eye = actor.head(new T.Vector3()), at = inFrame(cam, eye), yaw = actor.root.rotation.y;
    if (at.z <= 0 || Math.abs(at.x) > 1 || Math.abs(at.y) > 1 || set.solid && set.solid.ray(eye, cam.pos, .25) < eye.distanceTo(cam.pos) - .12) return 0;
    const dx = cam.pos.x - eye.x, dz = cam.pos.z - eye.z, toward = (Math.sin(yaw) * dx + Math.cos(yaw) * dz) / (Math.hypot(dx, dz) || 1);
    return size(cam, eye) * (1 - .4 * Math.abs(at.x)) * (toward > -.2 ? 1 : toward > -.6 ? .4 : .1);
  }

  /** The silent people of a set near the lens or before the face step out of the picture (shoot() brings them back). */
  function clearNear(set, cam, face) {
    const far = face.distanceTo(cam.pos), spot = new T.Vector3();
    set.data.group?.traverse(o => {
      if (!o.visible || o.name !== 'crowd' && o.name !== 'walk-on') return;
      o.getWorldPosition(spot);
      const root = {position:spot.clone()}, head = spot.clone().setY(spot.y + 1.55 * o.scale.y);
      const figure = {root, head:v => v.copy(head)};
      // one right at the lens is too near to be measured and fills it
      if (Math.hypot(spot.x - cam.pos.x, spot.z - cam.pos.z) > .7 && coverage(cam, figure, far - .3) < .05
        && !(head.distanceTo(cam.pos) < far - .3 && through(figure, face, cam.pos, .35))) return;
      if (o.name === 'crowd') o.visible = false;
      else for (const part of o.children) part.visible = false;
    });
  }

  /** The last word on every picture of a line, however it was chosen (by hand, by a set, as the last resort): whoever
   *  would take more than a fifth of it on the way to the face, at either end of its move, or stand on that face,
   *  steps out. */
  function clearLens(set, next, face) {
    const cams = next.move ? ends(next.move) : [next, {...next, pos:next.pos.clone().lerp(next.target, .085)}];
    for (const [name, actor] of Object.entries(set.actors)) {
      if (actor === face || !actor.root.visible || next.hide?.includes(name)) continue;
      const inTheWay = cam => coverage(cam, actor, face.head(new T.Vector3()).distanceTo(cam.pos) - .3) > MOST * .85 || overFace(cam, face, actor) > .15; // the balls run a little under the real outline
      // one about to walk (it begins after the cut) is judged the whole way there, not only where they stand now
      const at = actor.root.position, from = at.clone(), to = actor.staged?.business?.walk?.to ?? from;
      const crosses = [0, .25, .5, .75, 1].some(k => { at.lerpVectors(from, to, k); return cams.some(inTheWay); });
      at.copy(from);
      actor.root.updateMatrixWorld(true);
      if (!crosses) continue;
      actor.root.visible = false;
      next.hide = [...(next.hide ?? []), name];
    }
  }

  // A face very close does not hold (lids, hair, an open mouth): CLOSE_SECS at most in one piece, never twice in a
  // row on the same one. Choices, where the face is silent, are left alone.
  const CLOSE_SECS = 3.5, BIG = .4; // the head's share of the picture height: the face then fills a third
  let relief = null, lastBig = '';
  function bigFace(set, cam) {
    for (const [who, actor] of Object.entries(set.actors)) {
      if (!actor.root.visible || cam.hide?.includes(who)) continue;
      const eye = actor.head(new T.Vector3()), at = inFrame(cam, eye), yaw = actor.root.rotation.y;
      const dx = cam.pos.x - eye.x, dz = cam.pos.z - eye.z;
      if (at.z <= 0 || Math.abs(at.x) > 1 || Math.abs(at.y) > 1 || (Math.sin(yaw) * dx + Math.cos(yaw) * dz) / (Math.hypot(dx, dz) || 1) < -.35) continue;
      if (.25 / (2 * eye.distanceTo(cam.pos) * Math.tan(cam.fov * Math.PI / 360)) > BIG) return who;
    }
    return '';
  }
  /** From further off than `face` close up: the listener past them, both, or the same one from further back. */
  function further(set, face, cast, speaker, frame) {
    const other = ['mara', ...cast].find(who => who !== face && cast.includes(who) && set.actors[who]?.root.visible);
    const tries = [other && {kind:'ots', on:other, second:face}, other && {kind:'two', on:face, second:other}, {kind:'medium', on:face}, {kind:'wide', on:face}];
    for (const want of tries.filter(Boolean)) {
      const next = frame({people:[], ...want});
      if (bigFace(set, next) !== face && !(speaker && fault(set, next, speaker, {hide:next.hide}))) return next;
    }
    return null;
  }

  /** A spoken line, in this order (facetest/FRAMING.md): profile against a lamp, over the shoulder with the speaker's
   *  face, and on a key line three quarters. Not the picture that was just up, if there is another. Null: none. */
  function staged(set, who, cast, frame, key, prev) {
    const other = ['mara', ...cast].find(one => one !== who && cast.includes(one) && set.actors[one]?.root.visible);
    const tries = [{stage:'lamp', kind:'lamplit'}, other && {stage:'ots', kind:'ots'}, key && {stage:'key', kind:'cu'}];
    const good = [];
    for (const {stage, kind} of tries.filter(Boolean)) {
      const next = frame({kind, on:who, second:other, people:[]});
      if (stage === 'lamp' && next.stage !== 'lamp' || stage === 'ots' && next.bad > 8 || fault(set, next, who, {hide:next.hide})) continue;
      good.push(Object.assign(next, {stage}));
    }
    return good.find(next => next.kind + ':' + next.on !== prev) ?? good[0] ?? null;
  }

  /** A move (moves.js) as two cameras, its ends. */
  const ends = move => [move.from, move.to].map(end => ({pos:vec(end.p), target:vec(end.at), fov:move.fov}));

  /** A hand-set camera (moves.js) for one line. */
  function stageMove(set, m) {
    for (const who of m.hide ?? []) if (set.actors[who]) set.actors[who].root.visible = false;
    for (const [who, [x, z, yaw]] of Object.entries(m.stand ?? {})) set.actors[who]?.place(new T.Vector3(x, 0, z), yaw);
    for (const [who, yaw] of Object.entries(m.turn ?? {})) if (set.actors[who]) set.actors[who].root.rotation.y = yaw;
    set.data.hold?.(m.wheel ?? null);
    if (m.beam !== undefined) set.data.beam?.(m.beam, m.beamAt); // the wheelhouse searchlight, timed to the line
    const at = vec(m.to.at);
    const face = flat(vec(m.to.p).sub(at));
    const side = new T.Vector3().crossVectors(UP, face).normalize();
    if (m.lantern) set.key.intensity = set.rim.intensity = 0;
    else if (set.name === 'memory') { // gate light behind, a low soft fill so skin and cloth read
      set.key.position.copy(vec(m.to.p)).add(tmp.set(-.8, .5, 0));
      set.key.target.position.copy(at);
      set.key.intensity = 4;
      set.rim.position.copy(at).addScaledVector(face, -1.6).add(tmp.set(.6, 1.8, 0));
      set.rim.target.position.copy(at);
      set.rim.intensity = 18;
    } else light(set, at, face, side, .9);
    return {move:m, fov:m.fov, aperture:.7};
  }

  /** Mara's own eyes on the person she was choosing about (kept.js). */
  function stageEyes(set, on) {
    const mara = set.actors.mara;
    const pos = mara ? mara.head(new T.Vector3()) : vec([0, 1.55, 1.4]);
    const who = set.actors[on];
    let target;
    if (who?.root.visible) target = who.head(new T.Vector3());
    else {
      target = set.props ? set.props.mark('lamp', new T.Vector3()) : set.anchor('table').p.clone();
      pos.copy(target).add(tmp.set(.25, .35, .8));
    }
    if (mara) mara.root.visible = false;
    light(set, target, flat(pos.clone().sub(target)), new T.Vector3(1, 0, 0), .8);
    return {pos, target, fov:who?.root.visible ? 17 : 52, aperture:.6, focus:pos.distanceTo(target),
      person:who?.root.visible ? {at:target.clone(), from:pos.clone()} : undefined};
  }

  // How far the camera can stand before something in the set is in the way.
  function clear(set, from, to) {
    const distance = from.distanceTo(to);
    ray.set(from, tmp2.subVectors(to, from).normalize());
    ray.far = distance;
    ray.camera = camera;
    const hit = ray.intersectObject(set.data.group, true)
      .find(h => {
        const mesh = /** @type {any} */ (h.object);
        return mesh.isMesh && h.distance > .12 && !mesh.material?.transparent && mesh.visible;
      });
    return hit ? hit.distance - .1 : distance;
  }

  function light(set, subject, face, side, strength = 1) {
    const {key, rim} = set;
    key.position.copy(subject).addScaledVector(face, .9).addScaledVector(side, -1.05).addScaledVector(UP, .55);
    key.target.position.copy(subject).addScaledVector(UP, -.15);
    // soft key, strong rim: the edge of the head carries the shape, not the skin
    key.intensity = 5 * strength * (set.data.rig?.key ?? 1);
    rim.position.copy(subject).addScaledVector(face, -1).addScaledVector(side, -.55).addScaledVector(UP, .65);
    rim.target.position.copy(subject).addScaledVector(UP, -.2);
    rim.intensity = 13 * strength * (set.data.rig?.rim ?? 1);
  }

  // From the quay, the Quince and her skipper to the right of the title.
  function titleShot(set) {
    const sil = set.actors.sil.head(new T.Vector3());
    // the laid table right of the words, its lamp lit, nothing in front of it; the Quince behind
    set.data.table?.(0, true);
    const mara = set.actors.mara?.root;
    if (mara) { mara.position.set(-.45, 0, -8.7); mara.rotation.y = Math.PI; }
    const pos = vec([-1.9, 1.55, -6.2]), target = vec([-2.25, 1.0, -18]);
    light(set, sil, flat(pos.clone().sub(sil)), new T.Vector3(1, 0, 0), 1.3);
    return {pos, target, fov:32, aperture:.25, focus:9};
  }

  /** Someone whose head is outside the picture stands there as a headless body: out they go, unless they are
   *  speaking, are who the shot is built on, or have a hand on the thing it shows. In a close picture whoever is
   *  outside it goes too (never everyone). */
  function unbehead(set, cast, speaker) {
    const cam = shot?.move ? ends(shot.move)[1] : shot;
    if (!cam?.pos || shot.move?.hold || shot.kind === 'crane' || shot.kind === 'pov') return [];
    const close = !shot.move && /^(cu|tight|choose|profile|medium)$/.test(shot.kind);
    const there = cast.map(who => [who, set.actors[who]]).filter(([, actor]) => actor?.root.visible);
    const inside = (p, x, y) => { const s = inFrame(cam, p); return s.z > 0 && Math.abs(s.x) < x && Math.abs(s.y) < y; };
    const headless = actor => {
      const head = actor.head(new T.Vector3());
      // the two of a shoulder shot may be cut by the side of the frame, not by the top of it
      return !inside(head, 1.15, 1.02) && [.45, .9].some(drop => inside(head.clone().setY(head.y - drop), .9, .92));
    };
    const busy = actor => shot.kind === 'insert' && shot.subject && actor.hand(new T.Vector3()).distanceTo(shot.subject) < .4;
    const out = there.filter(([who, actor]) => {
      if (who === speaker || shot.cover && shot.keep?.includes(who) && (shot.kind !== 'insert' || shot.on === 'hands')) return false;
      if (close) return !shot.keep?.includes(who) && !inside(actor.head(new T.Vector3()), .98, .98);
      return !busy(actor) && headless(actor);
    });
    if (close && out.length === there.length) return [];
    for (const [, actor] of out) actor.root.visible = false;
    return out.map(([, actor]) => actor);
  }

  function cut(set, next) {
    relief = null;
    // never a black picture: a shot that has no place of its own gets a computed one
    if (!next.move && !(next.pos && next.target)) {
      console.warn('Afterlight camera: shot with no place,', next.kind, next.on);
      Object.assign(next, frameShot(set, {kind:'medium', on:next.on, cast:Object.keys(set.actors).filter(who => set.actors[who].root.visible), scene:next.scene}));
    }
    fit(CLOSE.test(next.kind));
    // a set move has no position of its own to judge; and a choice the deck turns into its own profile has no `look`
    if (set.name === 'deck' && next.pos) keepSil(set, next);
    if (next.kind === 'choose' && !next.look) next.kind = 'profile';
    // a spoken line: the set's silent people step away from the lens, and the focus is on the face, and stays on it
    // (of a line's own pictures only a face clears the lens: the two of them must not lose one)
    if (next.said && !(next.cover && next.kind !== 'cu')) {
      const who = set.actors[next.speaker]?.root.visible ? set.actors[next.speaker]
        : Object.values(set.actors).find(actor => actor.root.visible && !next.hide?.includes(actor.name));
      const cam = next.move ? ends(next.move)[1] : next;
      if (who && cam.pos) {
        const eye = who.head(new T.Vector3());
        // (a waist-up picture: nobody before any face of those who act)
        for (const face of next.doing ? next.points : [eye]) clearNear(set, cam, face);
        clearLens(set, next, who);
        next.sharp = who;
        next.focusOn = eye;
        next.focus = cam.pos.distanceTo(eye);
      }
    }
    shot = next;
    shot.set = set.name;
    shot.origin = shot.track?.();
    shot.drift = new T.Vector3();
    shotTime = 0;
    // on a face, or filling an ending's object so it never sits in the dark; otherwise parked unlit
    const lit = next.look ?? next.fill?.at;
    if (set.look) {
      const from = next.fill?.from ?? next.pos, toward = lit && from ? tmp.copy(from).sub(lit) : UP;
      // the key comes from the side the face is turned to, so the hairline falls away into shade
      const yaw = Math.atan2(toward.x, toward.z), lights = a => Math.sin(a) * (next.front?.x ?? 0) + Math.cos(a) * (next.front?.z ?? 0);
      set.look.aim(lit ?? UP, toward, next.kind === 'choose' ? 1.3 : (next.look ? .9 : next.fill ? .6 : 0) * (set.data.rig?.look ?? 1), lights(yaw - .98) > lights(yaw + .98) ? -1 : 1);
      set.look.key.color.set(next.kind === 'choose' ? 0xffc27a : 0xf2ddc2);
      // while choosing, the key is the lantern's: warm, low, from the left of the picture
      if (next.kind === 'choose') set.look.key.position.copy(lit).addScaledVector(toward.normalize(), .8)
        .add(tmp.set(-toward.z, 0, toward.x).multiplyScalar(.75)).add(tmp.set(0, -.3, 0));
    }
    // and the lamp behind her is only an edge of warm light
    set.rimColor ??= set.rim.color.clone();
    set.rim.color.copy(set.rimColor);
    if (next.kind === 'choose' && next.pos && next.look) {
      set.rim.color.set(0xffb066);
      set.rim.position.copy(next.look).addScaledVector(flat(tmp.copy(next.pos).sub(next.look)), -1).add(tmp.set(0, .55, 0));
      set.rim.target.position.copy(next.look);
    }
    if (next.look) { set.key.intensity *= .35; set.rim.intensity = next.kind === 'choose' ? 14 * (set.data.rig?.rim ?? 1) : set.rim.intensity * DIM; }
    // the face is lit by the lamp that is in the room (facelight.js)
    next.lamplit = faceLight(set, next, clear);
    canvas.dataset.lamp = next.lamplit?.info ?? '';
    canvas.dataset.cam = [next.pos, next.target].map(v => v?.toArray().map(n => +n.toFixed(2)).join()).join(' ');
    canvas.dataset.shot = next.kind + ':' + (next.on ?? '');
    camera.fov = next.fov;
    camera.updateProjectionMatrix();
    if (!next.move) lens.set({dof:next.aperture ? {focus:next.focus, aperture:next.aperture * SOFT} : null});
  }

  /** The light that goes with a shot from the script, then the cut. */
  function show(set, next) {
    if (set.name === 'memory') { // nine years ago: the gate light behind them, a low soft fill so skin and cloth read
      set.key.position.copy(next.pos).add(tmp.set(-.8, .5, 0));
      set.key.target.position.copy(next.subject);
      set.key.intensity = 4;
      set.rim.position.copy(next.subject).addScaledVector(next.front, -1.6).add(tmp.set(.6, 1.8, 0));
      set.rim.target.position.copy(next.subject);
      set.rim.intensity = 18;
    } else {
      const side = new T.Vector3().crossVectors(UP, next.front).normalize();
      light(set, next.subject, next.front, side, next.kind === 'insert' ? .45 : next.kind === 'choose' ? .8 : 1);
    }
    for (const who of next.hide ?? []) if (set.actors[who]) set.actors[who].root.visible = false;
    // wider shots still get a soft light on the faces
    if (!next.look && ['two', 'wide'].includes(next.kind)) next.fill = {at:next.subject.clone(), from:next.pos.clone()};
    cut(set, next);
  }

  /** A choice shown by its thing: whoever would stand across a fifth of it steps out. */
  function clearOfBacks(set, next, cast) {
    for (const who of cast) {
      const actor = set.actors[who];
      if (actor?.root.visible && coverage(next, actor) > MOST) actor.root.visible = false;
    }
  }

  function choose(set, who, cast, scene) {
    const actor = set.actors[who];
    const next = frameShot(set, {kind:'choose', on:who, cast, scene});
    // she turns part of the way to us, so the face is not lost over the edge of the picture
    if (actor?.root.visible) {
      const facing = flat(new T.Vector3(Math.sin(actor.root.rotation.y), 0, Math.cos(actor.root.rotation.y)));
      const turned = facing.lerp(next.front, .35).normalize();
      actor.root.rotation.y = Math.atan2(turned.x, turned.z);
    }
    return next;
  }

  /** A hand-set camera that loses the speaker (moves.js): says so once, and the computed one is taken. */
  const refused = new Set();
  function keeps(set, move, who, where) {
    // judged with people where the move puts and turns them, then everybody goes back
    const actors = Object.entries(set.actors), before = actors.map(([, a]) => [a.root.position.clone(), a.root.rotation.y]);
    for (const [name, [x, z, yaw]] of Object.entries(move.stand ?? {})) {
      set.actors[name]?.root.position.set(x, 0, z);
      if (set.actors[name]) set.actors[name].root.rotation.y = yaw;
    }
    for (const [name, yaw] of Object.entries(move.turn ?? {})) if (set.actors[name]) set.actors[name].root.rotation.y = yaw;
    const wrong = ends(move).map(cam => fault(set, cam, who, {hide:move.hide})).find(Boolean);
    actors.forEach(([, a], i) => { a.root.position.copy(before[i][0]); a.root.rotation.y = before[i][1]; });
    if (wrong && !refused.has(where)) {
      refused.add(where);
      console.info('Afterlight camera: hand-set', where, 'refused,', wrong);
    }
    canvas.dataset.refused = wrong ? where + ' ' + wrong : '';
    return !wrong;
  }

  /** The picture for a spoken line: the one asked for when it keeps the rule (fault), else the first that does. */
  function withSpeaker(set, next, frame, who, cast) {
    const wrong = fault(set, next, who, {hide:next.hide});
    if (!wrong) return next;
    const here = name => name && cast.includes(name) && set.actors[name]?.root.visible;
    const one = who || [next.on, 'mara', ...cast].find(here);
    if (!one) return next;
    const other = [next.on, 'mara', ...cast].find(name => name !== one && here(name));
    const tries = wire ? [other && {kind:'two', on:one, second:other}, {kind:'medium', on:one}, {kind:'wide', on:one}, {kind:'long', on:one}]
      : [other && {kind:'ots', on:one, second:other}, other && {kind:'two', on:one, second:other},
        {kind:'medium', on:one}, {kind:'cu', on:one}, {kind:'profile', on:one}, {kind:'wide', on:one}];
    for (const alt of tries.filter(Boolean)) {
      const shot = frame({people:[], ...alt});
      if (!fault(set, shot, who, {hide:shot.hide})) return shot;
    }
    // no listener far enough off keeps a face to read: the one that has them smallest
    if (wire) {
      const head = set.actors[one].head(new T.Vector3());
      return tries.filter(Boolean).map(alt => frame({people:[], ...alt})).sort((a, b) => size(a, head) - size(b, head))[0];
    }
    // nothing computed round the line of the scene will do: the clear three quarters, where whoever is in the way
    // steps out and the one looked at turns part of the way to it (framing.js about)
    const last = frame({kind:'about', on:one, people:[]});
    const root = set.actors[one].root, turn = last.yaw - root.rotation.y;
    // (a speaker may be turned further: with their back to it there is no face, and the turn is made on the cut)
    const most = one === who ? 2.4 : 1.2;
    root.rotation.y += Math.max(-most, Math.min(most, Math.atan2(Math.sin(turn), Math.cos(turn))));
    // or their staged stance puts them straight back on the next frame
    const stand = set.actors[one].staged?.business?.stand;
    if (stand) stand.yaw = root.rotation.y;
    if (last.noProps && set.props) set.props.group.visible = false;
    canvas.dataset.refused = next.kind + ' ' + next.on + ' ' + wrong;
    return last;
  }

  /** Is the picture that is up still the right one for a line the script gives no shot of its own? */
  function holds(set, scene, speaking) {
    if (!shot || shot.scene !== scene || shot.set !== set.name || shot.kind === 'choose' || shot.move) return false;
    // whoever starts to talk while the picture is close on them loses it
    if (talksBadly(speaking) && shot.on === speaking && CLOSE.test(shot.kind)) return false;
    // a thing is left for the face that speaks next
    return !speaking || !/^(insert|low)$/.test(shot.kind);
  }

  // the line whose pictures are up (closes.js), the room already set, and the framing last shown
  let cover = null, roomIn = '', lastFraming = '', seen = {last:{}, n:{}};
  const whose = entry => entry.split(':')[0] === 'hands' ? entry : entry.split(':')[0];

  /**
   * Picks and cuts to the picture for a line. api.shotKey remembers it.
   * beat: one of the script's shots (shots.js planShots), or nothing.
   */
  function take(api, loaded, spec, {cast, name, last, row, speaker, beat, scene}) {
    const {node = {}, art = ''} = spec;
    asked = null;
    canvas.dataset.refused = '';
    const present = who => cast.includes(who) && loaded.actors[who]?.root.visible;
    const lead = present(speaker) ? speaker : present('mara') ? 'mara' : cast.find(present) ?? cast[0];
    // every picture of a line said aloud keeps the rule (fault), a short look at a thing and a hand-set one too
    const spoken = Boolean(speaker) && !spec.choosing && !spec.title && !spec.pov && !spec.insert && !last;
    const voice = present(speaker) && !about[node.id]?.[spec.line]?.hold ? speaker : '';
    wire = spoken && isPerson(speaker) && !present(speaker) && !about[node.id]?.[spec.line]?.hold;
    const note = beat && {kind:beat.kind, on:beat.on, second:beat.second, people:beat.people};
    const frame = want => frameShot(loaded, {cast, speaker, scene, signature:SIGNATURE[loaded.name], ...want});
    const done = (next, key = next.kind + ':' + (next.on ?? '')) => {
      next.scene = scene;
      next.said = spoken;
      next.speaker = spec.choosing || spec.title || spec.pov || about[node.id]?.[spec.line]?.hold ? '' : speaker;
      api.shotKey = key;
    };
    // the action and the face that speaks are both in the picture: one that loses either gives way to a waist-up one
    const noted = beat ? {...node, stage:node.stage?.slice(0, beat.i + 1)} : node;
    const work = spoken && voice ? atWork(loaded, noted, spec.line, voice, cast) : [];
    const down = work.filter(who => /^(sit|kneel|crouch)/.test(beatsFor(noted, spec.line).get(who)?.do ?? ''));
    const lost = look => work.length > 0 && !/^(wide|long|crane|dawn|underwater|insert)$/.test(look.kind)
      && Boolean(actionLost(loaded, look.move ? ends(look.move)[1] : look, work, look.move ? look.move.hide : look.hide));
    const waistUp = () => {
      for (const who of cast) if (loaded.actors[who]) loaded.actors[who].root.visible = true;
      const other = work.find(id => id !== voice);
      // both of them and all they do; then what she does in answer and only the face that speaks; then the speaker alone
      const wants = [other && [other, work], other === 'mara' && [other, [other]], work.includes(voice) && [null, [voice]]];
      for (const [second, show] of wants.filter(Boolean)) {
        const next = frame({kind:'doing', on:voice, second, people:[], down});
        // kneeling at the open bag: from that low the satchel's lid stood up in front of her
        if (loaded.name === 'lane' && down.includes(voice)) next.pos.y += .4;
        if (!fault(loaded, next, voice, {hide:next.hide}) && !actionLost(loaded, next, show, next.hide, .92)) return next;
      }
      return null;
    };
    // the picture goes up; a face very close is given CLOSE_SECS and then left for one from further off
    const silent = spec.choosing || about[node.id]?.[spec.line]?.hold;
    const up = (next, put = show, key = undefined) => {
      if (spoken && !next.move && !/^(crane|dawn|underwater)$/.test(next.kind)) {
        const good = withSpeaker(loaded, next, frame, voice, cast);
        if (good !== next) { next = good; put = show; key = undefined; }
      }
      if (lost(next)) {
        const hidden = cast.filter(who => loaded.actors[who] && !loaded.actors[who].root.visible);
        const waist = waistUp();
        if (waist) { next = waist; put = show; key = undefined; } else for (const who of hidden) loaded.actors[who].root.visible = false;
      }
      const sizeOf = shot => silent || shot.kind === 'choose' ? '' : bigFace(loaded, shot.move ? {...ends(shot.move)[1], hide:shot.move.hide} : shot);
      let close = sizeOf(next);
      if (close && close === lastBig) {
        const wide = further(loaded, close, cast, voice, frame);
        if (wide) { next = wide; put = show; key = undefined; close = ''; }
      }
      done(next, key);
      put(loaded, next);
      lastBig = close;
      if (!close) return;
      relief = () => {
        for (const who of cast) if (loaded.actors[who]) loaded.actors[who].root.visible = true;
        const wide = further(loaded, close, cast, voice, frame);
        if (!wide) return;
        done(wide);
        show(loaded, wide);
        lastBig = '';
        unbehead(loaded, cast, speaker);
      };
    };
    // in the wheelhouse and the baths ward a line with no note of its own still has its hand-set picture (moves.js);
    // in the ward so has a choice
    const ward = loaded.name === 'ward';
    const hung = !spec.insert && (!spec.choosing || ward) && loaded.name === name && !last && !beat?.auto
      && moveFor(node.id, ward && spec.choosing ? 'choice' : beat?.when ?? (ward || loaded.name === 'wheelhouse' ? spec.line : undefined));
    // and only for a line's first note with that `when`: the same move twice is a jump back, not a cut
    const again = Boolean(beat) && node.stage[beat.i - 1]?.startsWith(beat.when + ' |');
    const move = hung && !again && (!hung.in || hung.in === loaded.name) ? hung : null;
    if (spec.title) { const next = titleShot(loaded); done(next, 'title'); cut(loaded, next); return; }
    if (spec.pov) {
      const next = stageEyes(loaded, spec.face.on);
      done(next, 'eyes');
      cut(loaded, next);
      for (const who of spec.hide ?? []) if (loaded.actors[who]) loaded.actors[who].root.visible = false;
      return;
    }
    if (last) { const next = stageEnding(loaded, row, cast); done(next, 'ending'); cut(loaded, next); return; }
    // the talk rooms: this line's own pictures, one after another (closes.js)
    const said = node.id + ':' + (spec.choosing ? 'choice' : spec.line);
    // (a voice from elsewhere has no close picture of whoever listens)
    const list = !spec.insert && !spec.title && !spec.pov && !spec.peek && !last && !wire && ROOMS.test(loaded.name)
      && closesFor(said);
    if (loaded.name !== roomIn) { roomIn = ''; seen = {last:{}, n:{}}; }
    const was = cover;
    cover = null;
    if (list) {
      const key = said;
      const state = was?.key === key && was.set === loaded ? was : {key, set:loaded, i:0, t:0, list:[...list]};
      if (state !== was) {
        // the first picture of a line is the speaker's; otherwise never the framing already up: begin on the next one
        const first = spoken && present(speaker);
        if (first) {
          const k = state.list.findIndex(entry => whose(entry) === speaker);
          state.list.unshift(k < 0 ? speaker : state.list.splice(k, 1)[0]);
        } else if (lastFraming && state.list.length > 1 && whose(state.list[0]) === whose(lastFraming)) state.list.unshift(...state.list.splice(1, 1));
        // the two of them once, as the room is first seen
        if (!spec.choosing && /^(office|wheelhouse)$/.test(loaded.name) && roomIn !== loaded.name) state.list.splice(first ? 1 : 0, 0, 'two');
      }
      state.put = () => {
        const hidden = cast.filter(id => loaded.actors[id] && !loaded.actors[id].root.visible);
        for (const id of cast) if (loaded.actors[id]) loaded.actors[id].root.visible = true;
        const made = state.as ??= [];
        const entry = made[state.i] ?? sized(state.list[state.i], seen);
        const hand = entry.startsWith('move:') && moveFor(entry.slice(5), 'open');
        const next = hand ? Object.assign(stageMove(loaded, hand), {kind:'wide', on:'', hide:hand.hide}) : closeShot(loaded, entry, frame);
        if (!next) { for (const id of hidden) loaded.actors[id].root.visible = false; return false; }
        done(next);
        next.cover = true;
        if (!made[state.i]) { made[state.i] = entry; noteSize(entry, seen); }
        if (spec.choosing) { next.kind = 'choose'; asked = next; }
        next.speaker = next.kind === 'cu' ? next.on : next.kind === 'two' ? speaker : '';
        if (hand) cut(loaded, next);
        else show(loaded, next);
        // a thing or a hand must not sit in the dark
        // (more than this and the shot's own two lamps mirror in the desk like a torch under the table; the blue one
        // behind does so even when weak)
        if (next.kind === 'insert') { loaded.key.intensity *= 1.8; loaded.rim.intensity = 0; }
        lastFraming = entry;
        lastBig = '';
        roomIn = loaded.name;
        return true;
      };
      for (; state.i < state.list.length; state.i++) if (state.put()) { cover = state; return; }
    }
    // a set with its own pictures of what a caller says (sets/bay.js): it knows where everything is
    const own = loaded.data.view?.(beat);
    if (own) {
      const next = stageMove(loaded, own), who = loaded.actors[beat.on];
      // or a gesture with a stance of its own turns them straight back on the next frame
      const stand = who?.staged?.business?.stand;
      if (stand && own.turn?.[beat.on] !== undefined) stand.yaw = own.turn[beat.on];
      Object.assign(next, {kind:beat.kind, on:beat.on, hide:own.hide,
        fill:own.face && who ? {at:who.head(new T.Vector3()), from:vec(own.to.p)} : undefined});
      done(next, 'own:' + beat.on);
      cut(loaded, next);
      return;
    }
    if (spec.insert) {
      if (spec.insert === 'bag' && loaded.props) {
        // the whole table: the open bag behind, what can be taken in a row before it, clear of the words below
        const target = loaded.props.mark('view', new T.Vector3());
        const toward = new T.Vector3(Math.sin(loaded.props.group.rotation.y), 0, Math.cos(loaded.props.group.rotation.y));
        const pos = target.clone().addScaledVector(toward, 1.06).addScaledVector(UP, .76);
        target.y += .035; // the thrown-back flap, with the pencil on it, stays inside the picture
        const next = {pos, target, fov:30, aperture:0, focus:pos.distanceTo(target), kind:'bag', subject:target.clone(), front:toward, keep:cast};
        done(next);
        // one lamp, low and from the left of the table: the shadows are long and run to the right
        const across = new T.Vector3(toward.z, 0, -toward.x);
        light(loaded, next.subject, toward, across, .4);
        loaded.key.position.copy(next.subject).addScaledVector(across, -1.15).addScaledVector(toward, .12).addScaledVector(UP, .34);
        loaded.key.target.position.copy(next.subject);
        loaded.key.intensity *= 2.2;
        loaded.rim.intensity *= .25;
        clearOfBacks(loaded, next, cast);
        cut(loaded, next);
        return;
      }
      const item = ['pencil', 'key', 'lamp', 'letters', 'photo'].includes(spec.insert) && loaded.props;
      const next = frame({kind:'insert', on:item || spec.insert === 'lamp' ? 'lantern' : spec.insert});
      if (item) {
        loaded.props.mark(spec.insert, next.target);
        // close enough to read, from where the reader's head would be
        const yaw = loaded.props.group.rotation.y;
        const from = {pencil:[.02, .17, .42], key:[0, .33, .19], letters:[0, .34, .2], photo:[0, .36, .17], lamp:[.05, .3, .72]}[spec.insert];
        next.pos.copy(next.target).add(spec.choosing ? tmp.set(.18, .46, .78) : tmp.fromArray(from).applyAxisAngle(UP, yaw));
        // leave the left of frame for the words
        next.target.addScaledVector(tmp.set(Math.cos(yaw), 0, -Math.sin(yaw)), -.21 * next.pos.distanceTo(next.target));
        Object.assign(next, {fov:28, track:undefined, move:undefined, subject:next.target.clone(),
          focus:next.pos.distanceTo(next.target), front:flat(next.pos.clone().sub(next.target))});
      }
      done(next);
      if (spec.choosing) clearOfBacks(loaded, next, cast);
      show(loaded, next);
      return;
    }
    // her eyes in the kitchen: the camera moves as she comes to him
    if (loaded.name === 'kitchen') { const next = stageMove(loaded, MEMORY); Object.assign(next, {kind:'pov', on:'memory'}); done(next, 'memory'); cut(loaded, next); return; }
    // a short look at a thing that was given up for the speaker: the picture of them that follows is the one already up
    if (beat?.auto && shot?.stoodIn === node.id + ':' + spec.line && !fault(loaded, shot, voice, {hide:shot.hide})) {
      for (const who of shot.hide ?? []) if (loaded.actors[who]) loaded.actors[who].root.visible = false;
      return;
    }
    if (beat?.brief && spoken) {
      const moved = move && ends(move)[1], look = moved || frame(note);
      const one = voice || ['mara', ...cast].find(who => who !== speaker && present(who));
      if (one && fault(loaded, look, voice, {hide:moved ? move.hide : look.hide})) {
        up(staged(loaded, one, cast, frame, false, api.shotKey) ?? frame({kind:'cu', on:one, people:[]}));
        shot.stoodIn = node.id + ':' + spec.line;
        return;
      }
    }
    if (move && (!spoken || keeps(loaded, move, voice, node.id + ' ' + (beat?.when ?? spec.line)))) {
      const next = stageMove(loaded, move);
      Object.assign(next, {kind:beat?.kind ?? 'two', on:beat?.on ?? speaker, hide:move.hide});
      const seen = [next.on, speaker, 'mara'].map(who => loaded.actors[who]).find(actor => actor?.root.visible);
      if (seen) next.person = {at:seen.head(new T.Vector3()), from:vec(move.to.p)};
      // a hand-set picture of a line too is sharp on the speaker's eye and soft behind them
      if (spoken && voice) Object.assign(next, {aperture:1.8, focusOn:loaded.actors[voice].head(new T.Vector3())});
      up(next, cut, 'move');
      return;
    }
    // the one a choice or a big line is about, turned part of the way to us (moves.js `about`)
    const whom = whomOf(node, spec.choosing ? 'choice' : spec.line, present);
    if (whom) {
      const next = frame({kind:'about', on:whom, choosing:spec.choosing});
      const root = loaded.actors[whom].root, turn = next.yaw - root.rotation.y;
      root.rotation.y += Math.max(-1.2, Math.min(1.2, Math.atan2(Math.sin(turn), Math.cos(turn))));
      if (next.noProps && loaded.props) loaded.props.group.visible = false;
      if (spec.choosing) asked = next;
      up(next);
      return;
    }
    if (spec.choosing) {
      const who = note && present(note.on) ? note.on : lead;
      const next = note?.kind === 'two' && cast.length > 1 ? frame(note) : choose(loaded, who, cast, scene);
      done(next);
      asked = next;
      show(loaded, next);
      return;
    }
    let want = note;
    if (!want) {
      // cut on an action or a look, not because a line ended
      if (holds(loaded, scene, present(speaker) ? speaker : '') && !(spoken && (!shot.stage && !shot.move || fault(loaded, shot, voice, {hide:shot.hide}))) && !lost(shot)) {
        for (const who of shot.hide ?? []) if (loaded.actors[who]) loaded.actors[who].root.visible = false;
        return;
      }
      const rule = shotFor({set:loaded.name, art, speaker, cast, line:spec.line, prev:api.shotKey});
      want = {kind:rule.kind, on:rule.on, second:undefined, people:[]};
      // a line that hurts her is held on her
      if (spec.mood === 'grief' && speaker && speaker !== 'mara' && present('mara')) want = {kind:'cu', on:'mara', second:undefined, people:[]};
    }
    if (TIGHT && ['ots', 'cu'].includes(want.kind) && STRONG.includes(node.id + ':' + spec.line)) want = {...want, kind:'tight'};
    // the talker close up becomes the listener past the talker's shoulder, now and then both from further off;
    // somebody alone is shown from further back
    if (talksBadly(speaker) && present(speaker) && want.on === speaker && /^(cu|tight|profile|ots|pov)$/.test(want.kind)) {
      const other = [want.second, 'mara', ...cast].find(who => who && who !== speaker && present(who));
      want = !other ? {...want, kind:'medium'} : spec.line % 3 === 2 ? {...want, kind:'two', second:other} : {kind:'ots', on:other, second:speaker, people:[]};
    }
    // a place is shown whole once, as the scene opens; every other spoken line is staged on the speaker's face
    const place = /^(crane|dawn|underwater)$/.test(want.kind) || /^(wide|long)$/.test(want.kind) && !spec.line;
    const face = spoken && voice && !place ? staged(loaded, voice, cast, frame, STRONG.includes(node.id + ':' + spec.line), api.shotKey) : null;
    up(face ?? frame(want));
  }

  /** The push-in and hand-held breath, or the set move; returns the move when there is one. */
  function follow(time, sway, squeeze) {
    const move = shot?.move;
    if (move) {
      const t = Math.min(1, shotTime / move.secs), k = sway ? t * t * (3 - 2 * t) : 1;
      camera.position.fromArray(move.from.p).lerp(tmp.fromArray(move.to.p), k);
      lookAt.fromArray(move.from.at).lerp(tmp.fromArray(move.to.at), k);
      if (move.hand) {
        camera.position.x += (Math.sin(time * 1.7) * .006 + Math.sin(time * 3.9) * .002) * sway;
        camera.position.y += Math.sin(time * 2.3) * .005 * sway;
      }
      camera.lookAt(lookAt);
      lens.set({dof:{focus:camera.position.distanceTo(shot.focusOn ?? lookAt), aperture:(shot.aperture ?? .7) * SOFT}});
    } else if (shot) {
      // slow push-in and a breathing, hand-held frame; still for reduced motion
      const k = Math.min(1, shotTime / 11);
      let push = .085 * k * (2 - k) * sway;
      if (squeeze && sway) push += squeeze.push / Math.max(1, shot.focus);
      camera.position.lerpVectors(shot.pos, shot.target, push).add(shot.drift);
      camera.position.x += (Math.sin(time * .83) * .004 + Math.sin(time * 2.1) * .0016) * sway;
      camera.position.y += Math.sin(time * 1.55) * .0032 * sway;
      camera.position.z += Math.sin(time * .61) * .0035 * sway;
      camera.lookAt(tmp.copy(shot.target).add(shot.drift).addScaledVector(UP, Math.sin(time * 1.07) * .003 * sway));
      if (shot.sharp && shot.aperture) lens.set({dof:{focus:camera.position.distanceTo(shot.focusOn), aperture:shot.aperture * SOFT}});
      if (shot.roll) camera.rotateZ(shot.roll * (1 + .4 * Math.sin(time * .9) * sway));
    }
    return move;
  }

  return {
    get shot() { return shot; },
    reset() { shot = null; relief = null; lastBig = ''; cover = null; roomIn = lastFraming = ''; seen = {last:{}, n:{}}; },
    /** time passes; a face or a hand that moves takes the frame a little way with it */
    advance(dt, busy = false) {
      shotTime += dt;
      // the line's next picture, never under a hand at work
      if (cover && !busy && cover.i < cover.list.length - 1 && (cover.t += dt) >= (cover.list[cover.i] === 'two' ? 2.2 : SECS)) {
        cover.t = 0;
        while (++cover.i < cover.list.length && !cover.put());
        cover.i = Math.min(cover.i, cover.list.length - 1);
      }
      if (relief && shotTime >= CLOSE_SECS) { const go = relief; relief = null; go(); }
      shot?.sharp?.head(shot.focusOn);
      if (!shot?.origin || shot.move) return;
      const drift = shot.track().sub(shot.origin);
      if (drift.length() > .4) drift.setLength(.4);
      shot.drift.lerp(drift, Math.min(1, dt * 2.5));
    },
    consider(set, want, cast) {
      // the picture stays with the one who asks: it leaves them only for the thing, or the other person, decided over
      const thing = want.kind === 'insert';
      // whoever is already in the picture the choice opened on answers there: a recut slides a head under the words
      const head = asked?.pos && !asked.hide?.includes(want.on) && set.actors[want.on]?.head(new T.Vector3());
      const at = head && inFrame(asked, head);
      const seen = Boolean(at) && at.z > 0 && Math.abs(at.x) < .8 && Math.abs(at.y) < .8;
      if (!thing && (seen || want.on === 'mara' || want.on === asked?.on || !cast.includes(want.on) || !set.actors[want.on])) {
        if (!asked || shot === asked) return;
        for (const who of asked.keep ?? []) if (set.actors[who]) set.actors[who].root.visible = true;
        show(set, asked);
        return;
      }
      if (!thing) set.actors[want.on].root.visible = true;
      const next = frameShot(set, {kind:thing ? 'insert' : 'about', on:want.on, cast, choosing:true, scene:shot?.scene});
      next.scene = shot?.scene;
      show(set, next);
    },
    take, follow, clear, unbehead, dropEnding,
  };
}
