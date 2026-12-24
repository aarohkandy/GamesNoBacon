// Turns a scene's staging notes (story/stage.js) into what each person does on a line: a clip, a cue,
// a feeling, where they look and what is in their hand.
//   direct(actors, node, line, {choosing, anchor})   actors: {id: actor from cast.js}; call after they are placed
import * as T from 'three';
import { stageFor, castId } from '../../story/stage.js';
import { makeHeld, heldKind } from './held.js';

// whole-body clips a person can stay in; the rest play once and come back
const HOLDS = /^(sit_|crouch$|lean_rail|walk|carry|work_)/;

/** The entries that apply to this line: the last one at or before it wins, per person. */
export function beatsFor(node, line, choosing = false) {
  const beats = stageFor(node), out = new Map(), seen = new Map();
  for (const beat of beats) {
    const at = beat.when === 'open' ? -1 : beat.when === 'choice' ? (choosing ? node.lines.length : Infinity) : beat.when;
    if (at > line && !(choosing && beat.when === 'choice')) continue;
    for (const p of beat.people) {
      const id = castId(p.who);
      if ((seen.get(id) ?? -2) <= at) { seen.set(id, at); out.set(id, {...p, at}); }
    }
  }
  return out;
}

export function direct(actors, node, line, {choosing = false} = {}) {
  const beats = beatsFor(node, line, choosing);
  for (const [id, actor] of Object.entries(actors)) {
    const beat = beats.get(id);
    actor.staged?.clear();
    actor.staged = null;
    if (!beat || !actor.root.visible) { actor.play('idle'); continue; }
    const kind = heldKind(beat.do);
    let thing = null;
    let grip = null;
    if (kind) {
      thing = makeHeld(kind);
      actor.root.parent?.add(thing.object);
      // a lantern hangs plumb whatever the wrist does: the hand closes on nothing and the lantern follows it
      grip = thing.hangs ? new T.Object3D() : thing.object;
      if (thing.hangs) actor.root.parent?.add(grip);
      actor.person.hold(grip, thing.hand, thing.grip);
    }
    const target = beat.look && actors[castId(beat.look)];
    const low = new T.Vector3(), far = new T.Vector3();
    actor.staged = {
      feel:beat.feel, cue:beat.cue, busy:Boolean(beat.clip || kind),
      // a person by name; anything else named is a thing in reach, a little down and ahead
      look:!beat.look ? null : self => {
        if (target && target !== self && target.root.visible) return target.head(far);
        const yaw = self.root.rotation.y, out = /sky|clocktower|window|hill|street|bell|door/.test(beat.look);
        self.head(low);
        low.x += Math.sin(yaw) * (out ? 3 : .55);
        low.z += Math.cos(yaw) * (out ? 3 : .55);
        low.y += out ? .15 : -.45;
        return low;
      },
      after() {
        if (!thing?.hangs) return;
        thing.object.position.copy(grip.position);
        thing.object.rotation.y = actor.root.rotation.y;
      },
      clear() {
        if (!thing) return;
        actor.person.hold(null, thing.hand);
        thing.object.removeFromParent();
        grip.removeFromParent();
        thing.dispose();
        thing = null;
      },
    };
    const clip = beat.clip && HOLDS.test(beat.clip) ? (beat.clip.startsWith('sit') ? 'sit' : beat.clip) : null;
    actor.play(clip ?? 'idle');
    if (beat.clip && !clip) actor.person.play(beat.clip, {layer:'upper', root:false});
  }
}
