// The two rooms where people stand and talk (Voss's office, the wheelhouse): every line has its own pictures,
// speaker close, the other's face, the hands or the thing; the two of them only once, on coming into the room.
// camera.js puts them up, in order, every SECS; no two in a row are the same framing. No lights are added.
import * as T from 'three';
import { coverage, findThing, overFace } from './framing.js';

export const SECS = 3;
// who (chest and face in turn, never the same size twice running on one person; who:x extreme, eyes to chin half
// the frame), hands:who (only where the hands do something), thing:name, move:node. Voss is 'ines'.
const LINES = {
  'archive:0':['move:archive', 'ines', 'mara'],
  'advance-tag:0':['ines', 'thing:tags', 'mara'],
  'advance-tag:1':['ines', 'hands:ines', 'mara'],
  'advance-tag:2':['mara', 'ines', 'thing:tags'],
  'sixpence:0':['mara', 'thing:bill', 'ines'],
  'sixpence:1':['ines', 'mara:x', 'ines'],
  'sixpence:2':['mara', 'hands:mara', 'ines'],
  'backhand:0':['ines', 'mara:x', 'ines'],
  'rent:0':['ines', 'mara', 'thing:key', 'ines'],
  // out in the lane (camera.js): her arms are up at the poster, and from further off the coat's shoulders stood like card
  'postage:1':['mara:t', 'mara:c'],
  'number:0':['ines', 'mara:x', 'ines'],
  'number:1':['ines', 'mara', 'ines'],
  'name:0':['ines', 'mara', 'thing:key'],
  'name:1':['mara', 'ines'],
  'name:2':['ines', 'mara:x', 'thing:key'],
  'authority:0':['ines', 'mara', 'ines', 'mara'],
  'authority:1':['ines', 'thing:key', 'mara', 'ines'],
  'signature:0':['ines', 'mara:x', 'thing:key'],
  'signature:1':['mara', 'ines', 'thing:key'],
  'refusal:0':['mara', 'thing:key', 'ines'],
  // while choosing: her, against the lit window (the computed picture was half black wall)
  'rent:choice':['ines:w'],
  // a voice on the tower's wire: her face, not the desk and the black floor
  'spire-shutters:0':['mara:c'],
  // the wheelhouse (a line said from somewhere else keeps the script's cut to them)
  'sealed:1':['mara', 'sil:x'],
  // the helm: the hand-set picture and the computed ones both came up on Sil's back
  'passage:0':['sil', 'mara'],
  // sil:in: from inside the cabin. From outside the side windows a mullion slid across Sil's face as they moved
  'home:0':['sil:in', 'mara:x', 'sil:in'],
  'home:1':['mara', 'sil:x', 'mara'],
  'uniform:0':['sil', 'mara:x', 'sil'],
  'uniform:1':['mara', 'sil'],
  'call:0':['sil', 'thing:radio', 'mara'],
  'answer:0':['mara', 'sil'],
  'quiet:0':['sil', 'mara'],
  'ferry-promise:0':['sil', 'mara:x', 'sil'],
  'ferry-promise:1':['mara', 'sil'],
  'ferry-promise:2':['sil', 'mara:x', 'sil'],
};
export const ROOMS = /^(office|wheelhouse|vault|tower)$/;
export const closesFor = key => LINES[key] ?? null;

const UP = new T.Vector3(0, 1, 0);
const flat = v => { v.y = 0; return v.lengthSq() > 1e-8 ? v.normalize() : v.set(0, 0, 1); };
const tan = fov => Math.tan(fov * Math.PI / 360);
// the head's share of the picture height
const SIZES = {m:.32, w:.4, c:.5, t:.65, x:1};

/** One side of the line between Mara and the other, the same for both faces, so the eyelines meet. */
function sideOf(set, a, b) {
  const [first, second] = a.name === 'mara' ? [a, b] : [b, a];
  const axis = flat(second.head(new T.Vector3()).sub(first.head(new T.Vector3())));
  const side = new T.Vector3().crossVectors(UP, axis);
  const middle = a.head(new T.Vector3()).lerp(b.head(new T.Vector3()), .5);
  const free = sign => Math.min(3, set.solid?.ray(middle, middle.clone().addScaledVector(side, sign * 3), .3) ?? 3);
  return side.multiplyScalar(free(-1) > free(1) + .3 ? -1 : 1);
}

/** The first of these cameras with nothing between it and the point (else the least bad one). */
function clearest(set, point, list) {
  let chosen = null;
  for (const cam of list) {
    const d = cam.pos.distanceTo(point);
    let cost = cam.cost;
    if (set.solid?.near(cam.pos, .12)) cost += 100;
    for (const down of [0, .09]) if (set.solid && set.solid.ray(point.clone().setY(point.y - down), cam.pos, .22) < d - .2) cost += 20;
    if (!chosen || cost < chosen.cost) chosen = {...cam, cost};
  }
  return chosen;
}

function finish(set, cam, subject, keep, more) {
  const hide = Object.entries(set.actors).filter(([name, actor]) => actor.root.visible && !keep.includes(name)).map(([name]) => name);
  return {pos:cam.pos, target:cam.target, fov:cam.fov, subject, front:flat(cam.pos.clone().sub(subject)),
    focus:cam.pos.distanceTo(subject), hide, keep, ...more};
}

/** A face: three quarters to the one they speak with, the whole head in, eyes on the upper third. */
function face(set, who, other, size, inside) {
  const eye = who.head(new T.Vector3());
  const toward = flat(other ? other.head(new T.Vector3()).sub(eye) : new T.Vector3(Math.sin(who.root.rotation.y), 0, Math.cos(who.root.rotation.y)));
  const side = other ? sideOf(set, who, other) : new T.Vector3().crossVectors(UP, toward);
  // whoever is turned to their work (the wheel) is seen from nearer their front
  const facing = new T.Vector3(Math.sin(who.root.rotation.y), 0, Math.cos(who.root.rotation.y));
  if (inside) toward.copy(facing); // round their own front, not the line to the other, who may stand behind them
  else if (facing.dot(toward) < .7) flat(toward.add(facing));
  side.addScaledVector(toward, -side.dot(toward)).normalize();
  const high = .25 / SIZES[size], list = [];
  for (const [fov, wide] of [[17, 0], [24, 1], [34, 3]]) for (const sign of [1, -1]) for (const angle of inside ? [1.1, .9, 1.35, 1.5] : [.62, .8, .48, 1.05]) {
    const dir = toward.clone().multiplyScalar(Math.cos(angle)).addScaledVector(side, Math.sin(angle) * sign);
    const pos = eye.clone().addScaledVector(dir, high / (2 * tan(fov))).addScaledVector(UP, .02);
    const ahead = eye.clone().sub(pos).normalize(), right = new T.Vector3().crossVectors(ahead, UP).normalize();
    // room before the nose
    const target = eye.clone().addScaledVector(right, (Math.sign(toward.dot(right)) || 1) * .2 * high).addScaledVector(UP, -.165 * high);
    const out = inside && (Math.abs(pos.x) > 1.5 || Math.abs(pos.z) > 1.6) ? 30 : 0; // the wheelhouse walls
    list.push({pos, target, fov, cost:out + wide + (sign < 0 ? 6 : 0) + Math.abs(angle - (inside ? 1.1 : .62))});
  }
  const cam = clearest(set, eye, list);
  // the other stays only where they are no part of the face nor a wall beside it
  const keep = [who.name];
  // nor with their head behind a post or a frame: that is a body without one
  const headed = body => { const head = body.head(new T.Vector3()); return !(set.solid && set.solid.ray(head, cam.pos, .25) < head.distanceTo(cam.pos) - .12); };
  if (other && overFace(cam, who, other) < .04 && coverage(cam, other) < .14 && headed(other)) keep.push(other.name);
  return finish(set, cam, eye, keep, {kind:'cu', on:who.name, aperture:1.7, look:eye.clone(), track:() => who.head(new T.Vector3())});
}

/** Their hands, from in front and a little above. Null where they hang out of any picture worth having. */
function hands(set, who) {
  const bones = who.person?.bones;
  const at = ['L', 'R'].map(s => bones?.['Bip01 ' + s + ' Hand']?.getWorldPosition(new T.Vector3())).filter(Boolean);
  if (!at.length) at.push(who.hand(new T.Vector3()));
  const eye = who.head(new T.Vector3()).y;
  // a hand at work is the raised one; two close together are both in
  at.sort((a, b) => b.y - a.y);
  const point = at.length > 1 && at[0].distanceTo(at[1]) < .3 ? at[0].clone().lerp(at[1], .5) : at[0];
  if (point.y < eye - .6) return null;
  const facing = new T.Vector3(Math.sin(who.root.rotation.y), 0, Math.cos(who.root.rotation.y)), list = [];
  for (const up of [.42, .7, .15]) for (const angle of [.7, -.7, 1.2, -1.2, 0]) {
    const dir = facing.clone().applyAxisAngle(UP, angle).multiplyScalar(Math.cos(up)).addScaledVector(UP, Math.sin(up));
    const pos = point.clone().addScaledVector(dir, .4 / (2 * tan(22)));
    list.push({pos, target:point.clone().addScaledVector(UP, .02), fov:22, cost:Math.abs(angle) * .5 + up});
  }
  return finish(set, clearest(set, point, list), point, [who.name],
    {kind:'insert', on:'hands', aperture:1, fill:{at:point.clone(), from:list[0].pos}, track:() => who.hand(new T.Vector3())});
}

/** The size a bare face gets: chest and face in turn, and Voss once from behind Mara's shoulder. seen: {last, n}. */
export function sized(entry, seen) {
  if (entry.includes(':') || entry === 'two') return entry;
  if (entry === 'ines' && seen.n.ines === 2) return 'ines:o';
  return entry + (seen.last[entry] === 'm' ? ':t' : ':m');
}
export function noteSize(entry, seen) {
  const [who, size] = entry.split(':');
  if (who === 'two' || who === 'hands' || who === 'thing' || who === 'move') return;
  seen.last[who] = size;
  seen.n[who] = (seen.n[who] ?? 0) + 1;
}

/** The picture for one entry, or null where this set cannot give it. frame: camera.js frameShot, bound. */
export function closeShot(set, entry, frame) {
  const [what, size] = entry.split(':');
  const there = name => set.actors[name]?.root.visible ? set.actors[name] : null;
  if (what === 'two') {
    const other = ['ines', 'sil'].find(there);
    return other && there('mara') ? frame({kind:'two', on:other, second:'mara', people:[]}) : null;
  }
  if (what === 'hands') return there(size) ? hands(set, there(size)) : null;
  if (what === 'thing') return findThing(set, size) ? frame({kind:'insert', on:size, people:[]}) : null;
  const who = there(what);
  if (!who) return null;
  if (size === 'o') {
    const over = there('mara') && frame({kind:'ots', on:what, second:'mara', people:[]});
    return over && over.kind === 'ots' && !(over.bad > 8) ? over : face(set, who, there('mara'), 't');
  }
  const other = what === 'mara' ? there('ines') ?? there('sil') : there('mara');
  return size === 'in' ? face(set, who, other, 'm', true) : face(set, who, other, size);
}
