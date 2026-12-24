// Turns a scene's staging notes (story/stage.js) into what each person does on a line: a posture,
// hands on real things, a prop, a feeling and where they look.
//   direct(actors, node, line, {choosing, set})   actors: {id: actor from cast.js}; call after they are placed
// `set` (film.js's loaded set) gives the anchors: without it people still act, but cannot reach the set's things.
import * as T from 'three';
import { stageFor, castId } from '../../story/stage.js';
import { ruleFor } from './words.js';
import { createBusiness } from './business.js';
import { seat } from './seat.js';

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

/** For tools: the people and set of the last call. */
export const debug = {actors:null, set:null};

// how someone stands when the script gives them nothing to do, by what they feel: never two the same
const RESTS = [['folded', {low:true}], ['behind', {}], ['pocket', {}], ['folded', {}]];
const FIRST = {anger:3, worry:0, grief:0, fear:0, warm:1, calm:2, relief:1};

const FAR = /sky|clocktower|window|hill|street|bell|door|lamps|water|bridge|tunnel|stairs|terraces/;

export function direct(actors, node, line, {choosing = false, set = null} = {}) {
  debug.actors = actors;
  debug.set = set;
  const beats = beatsFor(node, line, choosing);
  const all = Object.entries(actors);
  // the speaker's hands are left to the captured talking gestures
  const speaker = castId(String(node.lines?.[line]?.[0] ?? '').toLowerCase());
  const keyOf = (id, actor) => {
    if (!actor.root.visible) return '';
    const beat = beats.get(id);
    return beat?.do ? `${node.id}|${beat.at}|${beat.do}|${beat.look}` : `-${node.id}|${beat?.look}|${id === speaker}`;
  };
  // nothing has changed for anybody: hands stay where they are, a one-off movement does not start again
  if (all.some(([, a]) => a.staged?.key) && all.every(([id, a]) => (a.staged?.key ?? '') === keyOf(id, a))) {
    for (const [, actor] of all) actor.staged?.business.reapply();
    return;
  }
  for (const [, actor] of all) {
    actor.staged?.clear();
    actor.staged = null;
    actor.play('idle');
  }
  const there = all.filter(([, a]) => a.root.visible).map(([, a]) => a);
  if (!there.length) return;
  const shared = {hands:new Map()};
  const staged = [];
  for (const [id, actor] of all) {
    if (!actor.root.visible) continue;
    const beat = beats.get(id);
    const business = createBusiness(actor, {set, others:there, shared});
    business.look = beat?.look && castId(beat.look);
    shared.hands.set(actor, business);
    staged.push({id, actor, beat, business});
  }
  for (const {beat, business} of staged) {
    if (!beat?.do) continue;
    // 'this then that' plays the halves in turn
    const parts = beat.do.split(/ then /);
    const rule = ruleFor(parts[0]);
    if (rule) business.run(rule.business, rule.args, parts[0]);
    business.later = parts.slice(1);
  }
  shared.after?.();
  const used = new Set();
  for (const {id, beat, business} of staged) {
    if (beat?.do || id === speaker || business.hands.size) continue;
    let i = FIRST[beat?.feel] ?? id.length % RESTS.length;
    while (used.has(i) && used.size < RESTS.length) i = (i + 1) % RESTS.length;
    used.add(i);
    business.run(...RESTS[i], '');
  }

  let clock = performance.now();
  for (const entry of staged) {
    const {id, actor, beat, business} = entry;
    const target = beat?.look && actors[castId(beat.look)];
    const far = new T.Vector3(), low = new T.Vector3();
    let t = 0, current = business, later = business.later ?? [];
    const anchor = beat?.look && set?.data?.anchors?.[beat.look] ? set.anchor(beat.look).p : null;
    const sitting = seat(actor);
    const look = !beat?.look && !business.gaze && !business.head ? null : self => {
      const own = current.gaze?.();
      let point = own;
      if (!point) {
        if (target && target !== self && target.root.visible) point = target.head(far);
        else if (anchor) point = far.copy(anchor);
        else if (current.lantern() && /lantern|tag|photo|glow|coat/.test(beat?.look ?? '')) point = current.lantern().object.getWorldPosition(far);
        else {
          const yaw = self.root.rotation.y, out = FAR.test(beat?.look ?? '');
          self.head(low);
          low.x += Math.sin(yaw) * (out ? 3 : .55);
          low.z += Math.cos(yaw) * (out ? 3 : .55);
          low.y += out ? .15 : -.45;
          point = low;
        }
      }
      const move = current.head;
      if (move) {
        const yaw = self.root.rotation.y;
        const head = self.head(low);
        if (move === 'smile' || move === 'look') { if (point === low) { low.x += Math.sin(yaw) * 2; low.z += Math.cos(yaw) * 2; } return point; }
        const swing = move === 'shake' && t < 1.6 ? Math.sin(t * 9) * .5 : 0;
        const nod = move === 'nod' && t < 1.4 ? Math.abs(Math.sin(t * 6)) * -.35 : 0;
        const turn = move === 'away' ? .9 : swing;
        far.set(head.x + Math.sin(yaw + turn) * 1.2, head.y + (move === 'away' ? -.3 : nod), head.z + Math.cos(yaw + turn) * 1.2);
        return far;
      }
      // every so often the eyes leave the work for the other person and come back
      const other = there.find(o => o !== actor);
      if (other && !own && point !== far && (t + id.length * 1.7) % 7 > 5.8) return other.head(far);
      return point;
    };
    actor.staged = entry.staged = {
      key:keyOf(id, actor), business,
      feel:beat?.feel, cue:beat?.cue, busy:business.busy,
      get look() { return look; },
      after(step) {
        const now = performance.now(), dt = step ?? Math.min(.05, (now - clock) / 1000);
        if (entry === staged[0]) clock = now;
        t += dt;
        if (later.length && t > 1.5) {
          const words = later.shift(), rule = ruleFor(words);
          current.clear();
          current = createBusiness(actor, {set, others:there, shared});
          current.look = business.look;
          if (rule) current.run(rule.business, rule.args, words);
          this.business = current;
          this.busy = current.busy;
        }
        current.update(dt);
        sitting(current.legs);
      },
      clear() {
        current.clear();
      },
    };
  }
  // settle now: the camera is chosen on where heads and hands really are, and a cut must not show them travelling
  for (let i = 0; i < 36; i++) for (const {actor} of staged) {
    actor.person.look(actor.staged.look?.(actor) ?? null, 1);
    actor.person.update(.05);
    actor.staged.after(.05);
  }
  for (const {actor} of staged) { actor.person.update(.001); actor.staged.after(0); }
}
