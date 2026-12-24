// Turns a scene's staging notes (story/stage.js) into what each person does on a line: a posture,
// hands on real things, a prop, a feeling and where they look.
//   direct(actors, node, line, {choosing, set})   actors: {id: actor from cast.js}; call after they are placed
// `set` (film.js's loaded set) gives the anchors: without it people still act, but cannot reach the set's things.
import * as T from 'three';
import { stageFor, castId } from '../../story/stage.js';
import { ruleFor } from './words.js';
import { createBusiness } from './business.js';
import { seat } from './seat.js';
import { stance } from './stance.js';
import { pickJob, findSpot } from './jobs.js';
import { regard, partnerOf, speakerOf } from './regard.js';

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

// one gesture to a thought: where each thought of a line begins, as a share of the line
export function thoughts(text = '') {
  // a line whose words depend on what the player did is written as a function: two thoughts, then
  if (typeof text !== 'string') return [0, .55];
  const parts = String(text).split(/(?<=[.?!…;])\s+|\s+—\s+/).filter(Boolean);
  let before = 0;
  return parts.map(part => { const at = before / Math.max(1, text.length); before += part.length + 1; return at; });
}
const SEED = name => [...name].reduce((n, c) => n * 31 + c.charCodeAt(0) | 0, 7) % 1000 / 97;

export function direct(actors, node, line, {choosing = false, set = null} = {}) {
  debug.actors = actors;
  debug.set = set;
  const beats = beatsFor(node, line, choosing);
  // Voss's last word here: the switch hand crossed the whole face, so the arms hang for this line only
  if (!choosing && node.id === 'pump-sleepers' && line === 3 && beats.has('ines')) beats.set('ines', {...beats.get('ines'), do:'', job:'hang'});
  // the order stood edge-on against Voss's nose: on this line Mara's hand is empty and down
  if (!choosing && node.id === 'spire-pledge' && line === 1 && beats.has('mara')) beats.set('mara', {...beats.get('mara'), do:'stand-with-hands-down'});
  const all = Object.entries(actors);
  const said = node.lines?.[Math.min(line, (node.lines?.length ?? 1) - 1)]?.[1] ?? '';
  const starts = thoughts(said);
  for (const [, actor] of all) actor.said = starts;
  const keyOf = (id, actor) => {
    if (!actor.root.visible) return '';
    const beat = beats.get(id);
    return beat?.do ? `${node.id}|${beat.at}|${beat.do}|${beat.look}` : `-${node.id}|${beat?.look}`;
  };
  // nothing has changed for anybody: hands stay where they are, a one-off movement does not start again
  if (all.some(([, a]) => a.staged?.key) && all.every(([id, a]) => (a.staged?.key ?? '') === keyOf(id, a))) {
    for (const [, actor] of all) actor.staged?.business.reapply();
    return;
  }
  // somebody whose own note is the same is as far into what they do as before: it does not start over
  const ran = new Map(all.map(([id, a]) => [id, a.staged?.key && a.staged.key === keyOf(id, a) ? a.staged.clock() : 0]));
  for (const [, actor] of all) {
    actor.staged?.clear();
    actor.staged = null;
    actor.eyes = null;
    actor.touching = false;
    actor.play('idle');
  }
  const there = all.filter(([, a]) => a.root.visible).map(([, a]) => a);
  if (!there.length) return;
  const shared = {hands:new Map()};
  /** @type {any[]} */
  const staged = [];
  for (const [id, actor] of all) {
    if (!actor.root.visible) continue;
    const beat = beats.get(id);
    const business = createBusiness(actor, {set, others:there, shared, from:ran.get(id)});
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
  // everyone whose hands the script leaves empty has a job of their own, never the same as a neighbour's
  const place = set?.name ?? '';
  const taken = new Set();
  const free = entry => !entry.business.hands.size && !entry.business.walk && !entry.business.clip && !entry.business.legs;
  for (const entry of staged) {
    const {id, actor, beat, business} = entry;
    // the script wants these hands empty (number seven, at his door, before he is given her lantern)
    if (beat?.do === 'stand-with-hands-down') continue;
    if (business.legs || business.walk || business.clip || !(free(entry) || business.hands.size === 1)) continue;
    const seed = SEED(id), floor = set?.floor ?? actor.root.position.y;
    const spot = findSpot(set, actor.root, floor);
    if (business.hands.size) { // one hand is busy: the other rests somewhere of its own
      const rest = ['off', 'off2', 'off3'].find(name => !taken.has(name)) ?? 'off';
      taken.add(rest);
      if (!business.needsJob) business.run('job', {name:rest, seed, only:business.hands.has('right') ? 'left' : 'right'}, '');
      continue;
    }
    const last = actor.job;
    const name = beat?.job ? beat.job : last?.place === place && !taken.has(last.name) && (!last.needs || spot?.[last.needs]) ? last.name
      : pickJob({who:id, place, taken, spot, feel:beat?.feel});
    taken.add(name);
    business.run('job', {name, seed, spot}, '');
    const work = business.job;
    if (last?.name === name && last.place === place) work.t = last.t;
    actor.job = {name, place, t:work.t, needs:spot && /rail|frame/.test(name) ? name === 'rail' ? 'top' : 'post' : null};
  }

  let clock = performance.now();
  for (const entry of staged) {
    const {id, actor, beat, business} = entry;
    const target = beat?.look && actors[castId(beat.look)];
    const far = new T.Vector3(), low = new T.Vector3();
    let t = ran.get(id), current = business, later = business.later ?? [];
    const anchor = beat?.look && set?.data?.anchors?.[beat.look] ? set.anchor(beat.look).p : null;
    const sitting = seat(actor), weigh = stance(actor, SEED(id));
    let turned = 0, lean = 0, gazeT = 0;
    // who they attend to while the cut settles; after that film.js says on every frame (actor.eyes)
    const settled = {partner:partnerOf(actors, id, node, line), speaking:speakerOf(node, line) === id, since:1.6, length:3, clock:0};
    const seed = [...id].reduce((n, c) => n + c.charCodeAt(0), 0) % 97, eye = new T.Vector3();
    const look = self => {
      const ctx = self.eyes?.partner !== undefined ? self.eyes : settled;
      const own = current.gaze?.();
      let person = ctx.partner, thing = null;
      // a note to look at somebody stands, and only work in the hands takes the eyes off them
      if (target && target !== self && target.root.visible) { person = target; if (own && current.busy) thing = own; }
      // 'the lantern' is the one in somebody's hands before it is the place where one stood
      else if (beat?.look === 'lantern' && current.lantern()) thing = current.lantern().object.getWorldPosition(far);
      else if (anchor) thing = anchor;
      else if (own) thing = own;
      else if (current.lantern() && /lantern|tag|photo|glow|coat/.test(beat?.look ?? '')) thing = current.lantern().object.getWorldPosition(far);
      let point = regard({...ctx, partner:person, thing, busy:current.busy || Boolean(own), seed}, eye);
      const yaw = self.root.rotation.y;
      if (!point) { // alone and nothing named: out ahead at their own height, never at the floor
        point = self.head(eye);
        point.x += Math.sin(yaw) * 2.5;
        point.z += Math.cos(yaw) * 2.5;
      }
      const move = current.head;
      if (move && move !== 'smile' && move !== 'look') {
        const head = self.head(low);
        const swing = move === 'shake' && t < 1.6 ? Math.sin(t * 9) * .5 : 0;
        const nod = move === 'nod' && t < 1.4 ? Math.abs(Math.sin(t * 6)) * -.35 : 0;
        if (move === 'away') return far.set(head.x + Math.sin(yaw + .9) * 1.2, head.y - .3, head.z + Math.cos(yaw + .9) * 1.2);
        // a shake or a nod is the head's: the eyes stay where they were
        const reach = Math.hypot(point.x - head.x, point.z - head.z), turn = Math.atan2(point.x - head.x, point.z - head.z) + swing;
        return far.set(head.x + Math.sin(turn) * reach, point.y + nod * reach / 1.2, head.z + Math.cos(turn) * reach);
      }
      return point;
    };
    actor.staged = entry.staged = {
      key:keyOf(id, actor), business,
      feel:beat?.feel, cue:beat?.cue, busy:business.busy,
      get look() { return look; },
      clock:() => t,
      // settling: the body and the hands arrive, but what is done with them has not begun. It is done on screen.
      after(step, settling = false) {
        const now = performance.now(), dt = step ?? Math.max(0, Math.min(.05, (now - clock) / 1000)), on = settling ? 0 : dt;
        if (entry === staged[0]) clock = now;
        t += on;
        if (later.length && t > 1.5) {
          const words = later.shift(), rule = ruleFor(words);
          current.clear();
          current = createBusiness(actor, {set, others:there, shared});
          current.look = business.look;
          if (rule) current.run(rule.business, rule.args, words);
          // the second half may leave the hands empty: their job takes them up
          if (!current.hands.size && !current.walk && !current.clip && !current.legs) current.run('job', {name:actor.job?.name ?? pickJob({who:id, place}), seed:SEED(id), spot:findSpot(set, actor.root, set?.floor ?? actor.root.position.y)}, '');
          this.business = current;
          this.busy = current.busy;
        }
        // the job slows or stops at the word that hits a listener; a gesture comes with each thought of a speaker
        const eyes = actor.eyes, work = current.job;
        const speaking = Boolean(eyes?.speaking), length = eyes?.length || 3, since = eyes?.since ?? 9;
        const struck = Boolean(eyes) && !speaking && since > length * .6 && since < length * .6 + 1.4;
        if (work) {
          work.t += dt * (struck ? 0 : speaking ? .8 : 1);
          if (actor.job) actor.job.t = work.t;
          work.say = null;
          if (speaking && since < length + .4) {
            const n = (actor.said ?? [0]).findLastIndex(at => since >= at * length);
            const u = since - (actor.said?.[n] ?? 0) * length, side = work.free();
            const k = Math.max(0, Math.min(1, u / .45, (1.7 - u) / .55));
            if (n >= 0 && k > 0 && side) work.say = {side, k, pose:beat?.feel === 'anger' && n % 2 ? 'down' : n % 2 ? 'weigh' : 'offer'};
          }
        }
        // the body comes round to whoever it is talking to before the head has finished the words
        let want = 0;
        const partner = eyes?.partner;
        if (partner && partner !== actor) {
          const to = Math.atan2(partner.root.position.x - actor.root.position.x, partner.root.position.z - actor.root.position.z) - actor.root.rotation.y;
          want = Math.max(-.4, Math.min(.4, Math.atan2(Math.sin(to), Math.cos(to)) * (speaking ? .45 : .2)));
        }
        turned += (want - turned) * Math.min(1, dt * 3.5);
        lean += ((work?.lean ?? 0) + (speaking ? .05 : 0) - lean) * Math.min(1, dt * 2.5);
        gazeT += struck ? 0 : dt;
        weigh({t:gazeT, hands:current.busyHands, walking:Boolean(current.walk), sitting:Boolean(current.legs) || /kneel|sit|crouch|lean_rail/.test(current.clip ?? ''),
          lean, side:work?.side ?? 0, turnBy:turned, still:struck});
        // the hands are placed on the body as it now stands, and on the world
        current.update(on);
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
    actor.staged.after(.05, true);
  }
  for (const {actor} of staged) { actor.person.update(.001); actor.staged.after(0, true); }
}
