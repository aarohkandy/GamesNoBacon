// Every picture of the story acted on the real skeletons: who is in it, what each body does for six seconds.
// Used by bodies.test.mjs; `node tests/bodies-run.mjs` prints the numbers and every fault.
import * as T from 'three';
import { actors as cast } from './real-bodies.mjs';
import { nodes } from '../src/story/index.js';
import { stageAt, planShots } from '../src/film/shots.js';

const { createActor, direct } = await cast();

/** Every picture: the people on screen for each line and each shot it cuts to, and while a choice is weighed. */
export function pictures(filter = () => true) {
  const all = [];
  for (const node of nodes) {
    if (!filter(node)) continue;
    for (let line = 0; line < node.lines.length; line++) {
      for (const choosing of node.choices.length && line === node.lines.length - 1 ? [false, true] : [false]) {
        const art = [node.lines[line]?.[2], node.art].find(a => typeof a === 'string' && a) ?? '';
        const { set, cast: here } = stageAt(node, line, art);
        const shots = planShots(node, line, { set, cast:here, choosing });
        const seen = new Set();
        for (const [i, shot] of (shots.length ? shots : [{ set, cast:here }]).entries()) {
          const key = shot.set + ' ' + [...shot.cast].sort().join('+');
          if (seen.has(key) || !shot.cast.length) continue;
          seen.add(key);
          all.push({ node, line, choosing, set:shot.set, cast:shot.cast, note:shot.i ?? -1, key:`${node.id}:${line}${choosing ? ' choice' : ''} shot ${i}` });
        }
      }
    }
  }
  return all;
}

const made = new Map();
async function actor(who) {
  if (!made.has(who)) made.set(who, await createActor(who));
  return made.get(who);
}

// stand them as film.js does when the set offers no marks: in a loose ring, facing the middle
const MARKS = [[-.62, 0], [.62, 0], [0, -.9], [-1.4, -.6]];
/** A room with no anchors and no grid: what the script names is then out of reach, which is the hard case. */
const room = name => ({ name, floor:0, data:{ anchors:{} }, anchor:() => ({ p:new T.Vector3(), yaw:0 }) });

const v = () => new T.Vector3();
// the bones as drawn: person.joint() is the captured pose, before the stance is laid over it
const joint = (a, name, out) => a.person.bones['Bip01 ' + name].getWorldPosition(out);
/** Act one picture for `seconds`, sampling every .5 s. */
export async function act(picture, seconds = 9, speaker = '') {
  const { node, line, set, cast:here, choosing, note } = picture;
  const people = {};
  for (const [i, who] of here.entries()) {
    const a = people[who] = await actor(who);
    a.staged?.clear();
    a.staged = null;
    a.job = null;
    a.eyes = null;
    a.play('idle');
    const [x, z] = here.length > 1 ? MARKS[i % 4] : [0, 0];
    a.root.visible = true;
    a.place(new T.Vector3(x, 0, z), here.length > 1 ? Math.atan2(-x, -z) : 0);
  }
  const staged = note >= 0 ? { ...node, stage:node.stage.slice(0, note + 1) } : node;
  direct(people, staged, line, { choosing, set:room(set) });
  const goals = new Map();
  for (const [who, a] of Object.entries(people)) {
    const reach = a.person.reach, wanted = goals.get(who) ?? {};
    goals.set(who, wanted);
    a.person.reach = (side, target, weight) => { wanted[side] = target; reach(side, target, weight); };
    a.person.reach.original = reach;
  }
  const samples = [];
  for (let step = 0; step <= seconds / .05; step++) {
    // what film.js tells each body on every frame of a spoken line
    if (speaker) for (const [who, a] of Object.entries(people)) a.eyes = {own:false, partner:people[who === speaker ? Object.keys(people).find(o => o !== who) : speaker],
      speaking:who === speaker, feel:'neutral', since:step * .05, length:6, clock:step * .05, level:true};
    for (const a of Object.values(people)) {
      a.person.update(.05);
      a.staged.after(.05);
    }
    if (step % 10 === 0) samples.push(Object.fromEntries(Object.entries(people).map(([who, a]) => {
      a.root.updateMatrixWorld(true);
      const yaw = a.root.rotation.y, f = v().set(Math.sin(yaw), 0, Math.cos(yaw)), r = v().set(-Math.cos(yaw), 0, Math.sin(yaw));
      const pelvis = joint(a, 'Pelvis', v()), neck = joint(a, 'Neck', v());
      const own = p => { const d = p.clone().sub(a.root.position); return [d.dot(r), d.y, d.dot(f)]; };
      const hand = (s, side) => {
        const at = joint(a, s + ' Hand', v()), goal = goals.get(who)[side];
        // the wrist stops short of what the palm touches (kit/people/acting.js)
        const want = goal && goal.position.clone().addScaledVector(goal.along.clone().normalize(), -.075).addScaledVector(goal.palm.clone().normalize(), -.02);
        // how near the wrist is to the line of the spine, at its own height
        const t = Math.max(0, Math.min(1, (at.y - pelvis.y) / Math.max(.1, neck.y - pelvis.y))), axis = pelvis.clone().lerp(neck, t);
        const inside = at.y > pelvis.y - .02 && at.y < neck.y ? Math.hypot(at.x - axis.x, at.z - axis.z) : 1;
        return { at:own(at), world:at, miss:want ? at.distanceTo(want) : 0, inside, on:Boolean(goal) };
      };
      const held = Object.values(a.root.userData.props ?? {}).some(o => o.visible);
      return [who, { left:hand('L', 'left'), right:hand('R', 'right'), pelvis:own(pelvis),
        feet:[joint(a, 'L Foot', v()), joint(a, 'R Foot', v())], neck:own(neck), held,
        chest:joint(a, 'Spine2', v()), head:joint(a, 'Head', v()), hips:pelvis, throat:neck, touching:Boolean(a.touching) }];
    })));
  }
  const doing = Object.fromEntries(Object.entries(people).map(([who, a]) => {
    const b = a.staged.business;
    return [who, { job:b.job?.name ?? null, business:b.hands.size > 0, clip:b.clip ?? null, walk:Boolean(b.walk), sit:Boolean(b.legs),
      do:note >= 0 || node.stage ? b.words ?? null : null }];
  }));
  for (const a of Object.values(people)) a.person.reach = a.person.reach.original;
  return { doing, samples };
}

const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** The faults of one acted picture. */
export function faults(picture, { doing, samples }) {
  const out = [], key = picture.key;
  const names = Object.keys(doing);
  for (const who of names) {
    const d = doing[who], still = !d.walk;
    if (!d.job && !d.business && !d.clip && !d.walk && !d.sit) out.push({ kind:'idle', key, who });
    const s = samples.map(x => x[who]);
    // hands may pass each other on the way; held together for a second is clasped
    const together = x => !x.held && far(x.left.at, x.right.at) < .17 && x.left.at[2] > .05 && x.right.at[2] > .05 && x.left.at[1] < 1.2;
    if (s.some((x, i) => i && together(x) && together(s[i - 1])))
      out.push({ kind:'clasped', key, who, job:d.job });
    if (d.job) for (const side of ['left', 'right']) {
      const last = s.slice(2);
      const miss = Math.max(...last.map(x => x[side].miss));
      // a hand on the move is a few centimetres behind its mark; one that never gets there is in the air
      const short = last.filter(x => x[side].miss > .1).length;
      if (short > last.length * .35) out.push({ kind:'short', key, who, job:d.job, side, miss:+miss.toFixed(2) });
      const sunk = last.filter(x => x[side].on && x[side].inside < .075).length;
      if (sunk > 1) out.push({ kind:'through the body', key, who, job:d.job, side });
    }
    if (still && !d.sit && !d.clip) {
      const slid = Math.max(...s.slice(2).flatMap(x => x.feet.map((p, i) => p.distanceTo(s[2].feet[i]))));
      if (slid > .04) out.push({ kind:'feet slide', key, who, by:+slid.toFixed(2) });
    }
    // nothing held for longer than four seconds: hips or a hand have moved in every stretch of 4.5 s
    if (still) for (let i = 0; i + 9 < s.length; i++) {
      const window = s.slice(i, i + 10);
      const moved = Math.max(...window.map(x => Math.max(far(x.pelvis, window[0].pelvis), far(x.neck, window[0].neck), far(x.left.at, window[0].left.at), far(x.right.at, window[0].right.at))));
      if (moved < .015) { out.push({ kind:'frozen', key, who, job:d.job }); break; }
    }
  }
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
    const a = names[i], b = names[j];
    if (doing[a].job && doing[a].job === doing[b].job) out.push({ kind:'same job', key, who:a + '+' + b, job:doing[a].job });
    const last = samples.slice(3);
    const near = Math.min(...last.map(x => Math.hypot(x[a].chest.x - x[b].chest.x, x[a].chest.z - x[b].chest.z)));
    const touch = last.at(-1)[a].touching && last.at(-1)[b].touching;
    // apart.js in the game keeps the others apart (film.js calls it): counted here only where it will have to
    if (near < .55 && !touch) out.push({ kind:'for apart.js', key, who:a + '+' + b, gap:+near.toFixed(2) });
    // a hand may rest on somebody, never in them: the trunk is about 13 cm thick round the spine, a head 9
    for (const [x, y] of [[a, b], [b, a]]) for (const side of ['left', 'right']) {
      const deep = last.filter(s => {
        const p = s[x][side].world, o = s[y], line = new T.Line3(o.hips, o.throat);
        return line.closestPointToPoint(p, true, v()).distanceTo(p) < .085 || o.head.distanceTo(p) < .085;
      }).length;
      if (deep > 1) out.push({ kind:'hand in a body', key, who:x + ' in ' + y, side });
    }
    const flip = p => [-p[0], p[1], p[2]];
    const same = samples.filter(x => far(x[a].left.at, x[b].left.at) < .09 && far(x[a].right.at, x[b].right.at) < .09 ||
      far(x[a].left.at, flip(x[b].right.at)) < .09 && far(x[a].right.at, flip(x[b].left.at)) < .09);
    // both arms at rest at their sides is what two people do between movements; a whole stretch of it is a pair of dolls
    if (same.length > samples.length * .4) out.push({ kind:'same pose', key, who:a + '+' + b, job:doing[a].job + '/' + doing[b].job });
  }
  return out;
}

export async function run(filter) {
  const list = pictures(filter), all = [], seen = [];
  for (const picture of list) {
    const acted = await act(picture);
    all.push(...faults(picture, acted));
    seen.push({ picture, ...acted });
  }
  return { list, faults:all, seen };
}

if (process.argv[1]?.endsWith('bodies-run.mjs')) {
  const chapters = process.argv[2]?.split(',').map(Number);
  const { list, faults:found, seen } = await run(chapters ? n => chapters.includes(n.chapter) : undefined);
  const count = {};
  for (const f of found) (count[f.kind] ??= []).push(f);
  console.log('pictures', list.length, 'people in them', seen.reduce((n, s) => n + Object.keys(s.doing).length, 0));
  for (const [kind, items] of Object.entries(count)) console.log(kind, items.length, JSON.stringify(items.slice(0, 6)));
}
