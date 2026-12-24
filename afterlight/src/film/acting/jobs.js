// The job each standing person has when the line gives their hands nothing: a short round of real movements,
// a new one every few seconds. Hands land on their own body, on a thing they hold, or on the set's own
// rails, tables, posts and frames (found in set.solid, the grid the cameras are blocked by).
//   pickJob({who, set, taken, surfaces}) -> name     createJob(api, name, seed) -> {tick(t, say), gaze, sides}
import * as T from 'three';

const {Vector3:V3} = T;
const smooth = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

// ---------------------------------------------------------------- one hand, one place
// s: +1 the right hand, -1 the left. api.at(joint, right, up, ahead) and api.dir(right, up, ahead) are the
// person's own frame. Each returns {p, along, palm, curl} into `out`.
const set = (out, p, along, palm, curl) => { out.p.copy(p); out.along.copy(along); out.palm.copy(palm); out.curl = curl; return out; };
export const POSES = {
  hip:(api, s, out) => set(out, api.at('Pelvis', s * .185, .1, .035), api.dir(-s * .25, -.45, .86), api.dir(-s, 0, 0), .3),
  pocket:(api, s, out, t) => set(out, api.at('Pelvis', s * .165, .012 + Math.sin(t * 1.3 + s) * .008, .08), api.dir(-s * .12, -.95, .2), api.dir(-s, 0, -.25), .6),
  collar:(api, s, out, t) => set(out, api.at('Spine2', s * .045, .06 - .02 * smooth(Math.sin(t * 1.1)), .155), api.dir(-s * .75, .62, -.1), api.dir(-s * .2, 0, -1), .65),
  chest:(api, s, out, t) => set(out, api.at('Spine2', -s * .015, -.07 + Math.sin(t * 1.4) * .008, .168), api.dir(-s * .85, .5, -.1), api.dir(0, 0, -1), .2),
  neck:(api, s, out, t) => set(out, api.at('Neck', s * (.062 + Math.sin(t * 3.1) * .016), -.015 + Math.sin(t * 3.1) * .012, -.072), api.dir(-s * .75, .45, -.2), api.dir(0, -.2, 1), .35),
  eyes:(api, s, out, t) => set(out, api.at('Head', s * .018 + Math.sin(t * 2.4) * .015, .068, .118), api.dir(-s * .9, .42, -.05), api.dir(0, 0, -1), .35),
  hair:(api, s, out, t, u) => { const k = smooth(u * .8); return set(out, api.at('Head', s * (.07 + .02 * k), .115 - .02 * k, .085 - .15 * k), api.dir(-s * .3, .5, -.8), api.dir(-s, -.5, 0), .25); },
  elbow:(api, s, out, t) => set(out, api.at(s > 0 ? 'L Forearm' : 'R Forearm', -s * .01, -.01 + Math.sin(t * 1.2) * .012, .045), api.dir(-s * .92, -.15, .35), api.dir(0, 0, -1), .6),
  forearm:(api, s, out, t) => { const p = api.at(s > 0 ? 'L Forearm' : 'R Forearm', 0, 0, .045), q = api.at(s > 0 ? 'L Hand' : 'R Hand', 0, .02, .045);
    return set(out, p.lerp(q, .3 * smooth(Math.sin(t * 2.6) * .5 + .5)), api.dir(-s * .9, .1, .4), api.dir(0, 0, -1), .55); },
  crossed:(api, s, out, t) => set(out, api.at('Spine1', -s * .185, .055 + s * .042 + Math.sin(t * .9) * .006, .165 - s * .022), api.dir(-s, -.05, -.25), api.dir(0, 0, -1), .4),
  // a hand open in front, for one thought
  offer:(api, s, out) => set(out, api.at('Spine1', s * .17, .03, .36), api.dir(-s * .15, .18, .97), api.dir(-s * .35, 1, -.05), .18),
  weigh:(api, s, out) => set(out, api.at('Spine2', s * .13, -.06, .34), api.dir(-s * .35, .75, .55), api.dir(-s * .2, -.15, 1), .3),
  down:(api, s, out) => set(out, api.at('Spine', s * .2, .02, .32), api.dir(s * .15, -.25, .95), api.dir(0, -1, .1), .15),
  // on the set's own surfaces: api.spot is where the hand was found to land
  top:(api, s, out, t) => set(out, api.spot.top[s > 0 ? 'right' : 'left'], api.dir(-s * .3, -.08, .95), api.dir(0, -1, 0), .12 + .05 * smooth(Math.sin(t * 2.1))),
  post:(api, s, out) => { const at = api.spot.post[s > 0 ? 'right' : 'left']; return set(out, at, api.dir(0, 1, .12), api.dir(at.n.x, 0, at.n.z), .7); },
};

// ---------------------------------------------------------------- jobs: rounds of [seconds, right, left]
/** @type {Record<string, {phases:[number, string|null, string|null][], prop?:string, needs?:'top'|'post', lean?:number, side?:number, watch?:boolean}>} */
export const JOBS = {
  // leaning a hand on something that is there
  rail:{needs:'top', phases:[[4, 'top', null], [3.5, 'top', 'hip'], [3, 'top', 'pocket']], lean:.07},
  frame:{needs:'post', phases:[[4.5, 'post', null], [3.5, 'post', 'pocket'], [3, 'post', 'hip']], side:.05},
  // the hands on a thing they hold
  wipe:{prop:'cloth', phases:[[3.6, 'wipe', 'wipe'], [3, 'wipeB', 'wipeB'], [2.6, 'pocket', 'rag'], [2.4, 'neck', 'rag']], watch:true, lean:.05},
  coil:{prop:'rope', phases:[[4, 'loop', 'coil'], [3.6, 'loop', 'coil'], [2.6, 'hip', 'coil'], [2.4, 'neck', 'coil']], watch:true, lean:.04},
  mug:{prop:'mug', phases:[[3.6, 'cup', 'cupL'], [2.2, 'sip', null], [3.4, 'cup', 'pocket'], [3, 'cup', 'neck']]},
  mend:{prop:'linen', phases:[[4, 'stitch', 'cloth'], [3.4, 'stitch', 'cloth'], [2.2, 'eyes', 'cloth'], [3, 'stitch', 'cloth']], watch:true, lean:.09},
  notes:{prop:'book', phases:[[4, 'write', 'book'], [2.8, 'weigh', 'book'], [3.6, 'write', 'book']], watch:true},
  // the hands on themselves
  collar:{phases:[[3.6, 'collar', null], [3, 'collar', 'pocket'], [2.8, 'hair', 'pocket'], [3.4, 'pocket', 'collar']]},
  neck:{phases:[[3.2, 'neck', null], [3, 'pocket', 'hip'], [3, 'neck', 'pocket'], [2.8, null, 'hip']], side:-.04},
  hip:{phases:[[4, null, 'hip'], [3.2, 'neck', 'hip'], [3.6, 'hip', 'hip'], [3, 'hip', null]]},
  pocket:{phases:[[4, 'pocket', 'pocket'], [3, 'hair', 'pocket'], [3.6, 'pocket', null], [3, 'chest', 'pocket']]},
  elbow:{phases:[[4, null, 'elbow'], [3.4, null, 'forearm'], [3, 'neck', 'pocket'], [3.6, null, 'elbow']], lean:.03},
  crossed:{phases:[[4.2, 'crossed', 'crossed'], [3, 'eyes', 'pocket'], [3.6, 'crossed', 'crossed'], [3, 'hip', 'pocket']]},
  chest:{phases:[[3.6, 'chest', null], [3, 'chest', 'pocket'], [3.2, null, 'pocket'], [2.8, 'neck', 'pocket']]},
  // the free hand while the other does the script's business
  off:{phases:[[3.6, 'hip', 'hip'], [3.2, 'pocket', 'pocket'], [3, null, null], [3.4, 'collar', 'collar']]},
  off2:{phases:[[3.2, 'pocket', 'pocket'], [3, 'neck', 'neck'], [3.6, null, null], [2.8, 'pocket', 'pocket']]},
  off3:{phases:[[3, null, null], [3.4, 'collar', 'collar'], [3.2, 'hip', 'hip'], [3.4, 'hair', 'hair']]},
  tired:{phases:[[3.2, 'eyes', 'hip'], [3.4, 'pocket', 'hip'], [3, 'neck', 'pocket'], [3.4, null, 'hip']]},
};

/** Who does what, and where: the first of these that nobody in the picture is doing and the place allows. */
const LIKES = {
  mara:{deck:['rail', 'collar', 'pocket'], wheelhouse:['frame', 'collar', 'rail', 'pocket'], office:['rail', 'collar', 'elbow'],
    market:['frame', 'rail', 'collar'], '':['collar', 'pocket', 'rail', 'elbow']},
  sil:{deck:['coil', 'wipe', 'rail', 'hip'], wheelhouse:['wipe', 'rail', 'coil', 'hip'], market:['coil', 'frame', 'hip', 'wipe'],
    '':['wipe', 'hip', 'coil', 'rail']},
  teo:{sump:['mug', 'neck', 'rail', 'pocket'], '':['neck', 'mug', 'hip', 'rail']},
  ines:{office:['rail', 'tired', 'crossed'], memory:['notes', 'rail', 'elbow'], '':['crossed', 'rail', 'tired']},
  oda:{memory:['mend', 'notes', 'rail', 'hip'], '':['mend', 'notes', 'hip']},
  old_man:{lane:['frame', 'chest', 'neck'], '':['frame', 'rail', 'neck']},
  watchman:{'':['frame', 'neck', 'elbow', 'pocket']},
  '':{'':['pocket', 'elbow', 'collar', 'hip', 'neck', 'crossed']},
};

export function pickJob({who, place = '', taken = new Set(), spot = null, feel = ''}) {
  const mine = LIKES[who] ?? LIKES[''];
  // grief holds itself; fear pulls the coat round
  const felt = who === 'mara' && feel === 'grief' ? ['chest'] : who === 'mara' && feel === 'fear' ? ['collar'] : [];
  const likes = [...felt, ...mine[place] ?? mine[''], ...LIKES['']['']];
  const can = name => !name.startsWith('off') && !taken.has(name) && (!JOBS[name].needs || spot?.[JOBS[name].needs]);
  return likes.find(can) ?? Object.keys(JOBS).find(can) ?? 'pocket';
}

// ---------------------------------------------------------------- where the set offers a hand something to rest on
const HIGH = 1.45;
/** top: a flat thing between knee and ribs within reach. post: something upright at shoulder height.
 *  Coarse on the grid the cameras use, then exact on the set's own triangles. */
export function findSpot(stage, root, floor) {
  const solid = stage?.solid, group = stage?.data?.group;
  if (!solid || !group) return null;
  const yaw = root.rotation.y, f = new V3(Math.sin(yaw), 0, Math.cos(yaw)), r = new V3(-Math.cos(yaw), 0, Math.sin(yaw));
  const key = [root.position.x, root.position.z, yaw].map(x => Math.round(x * 10)).join();
  const cache = stage.spots ??= new Map();
  if (cache.has(key)) return cache.get(key);
  const meshes = stage.handMeshes ??= (() => {
    const list = [];
    group.updateMatrixWorld(true);
    (function walk(o) {
      if (!o.visible || o.name === 'walk-on' || o.name === 'crowd') return;
      const material = Array.isArray(o.material) ? o.material[0] : o.material;
      if (o.isMesh && !o.isSkinnedMesh && material && !material.transparent && material.visible !== false && !(o.isInstancedMesh && o.count > 64)) list.push(o);
      o.children.forEach(walk);
    })(group);
    return list;
  })();
  const ray = new T.Raycaster(), from = new V3(), to = new V3(), down = new V3(0, -1, 0);
  const hit = (a, dir, far) => { ray.set(a, dir); ray.far = far; return ray.intersectObjects(meshes, false)[0]; };
  const found = {};
  for (const [side, s] of /** @type {[string, number][]} */ ([['right', 1], ['left', -1]])) {
    for (const [out, ahead] of [[.3, .2], [.36, .08], [.22, .34], [.42, .26]]) {
      from.copy(root.position).addScaledVector(r, s * out).addScaledVector(f, ahead).setY(floor + HIGH);
      to.copy(from).setY(floor + .5);
      const near = solid.ray(from, to);
      if (near === Infinity || near < .25) continue; // nothing, or it starts inside something tall
      const real = hit(from, down, .95);
      if (!real) continue;
      const h = real.point.y - floor;
      if (h < .74 || h > 1.16) continue;
      (found.top ??= {})[side] = real.point.clone().setY(real.point.y + .012);
      break;
    }
    for (const angle of [1.57, .95, 2.1, .45]) {
      from.copy(root.position).setY(floor + 1.28);
      const dir = f.clone().multiplyScalar(Math.cos(angle)).addScaledVector(r, s * Math.sin(angle));
      to.copy(from).addScaledVector(dir, .66);
      if (solid.ray(from, to, .24) === Infinity) continue;
      const real = hit(from, dir, .66);
      if (!real || real.distance < .3 || real.distance > .62) continue;
      const point = /** @type {T.Vector3 & {n?: T.Vector3}} */ (real.point.clone().addScaledVector(dir, -.015));
      point.n = dir.clone();
      (found.post ??= {})[side] = point;
      break;
    }
  }
  // a job leans with one hand: the side that has something
  for (const kind of ['top', 'post']) if (found[kind]) {
    const side = found[kind].right ? 'right' : 'left';
    found[kind].side = side;
    found[kind].right ??= found[kind][side];
    found[kind].left ??= found[kind][side];
  }
  cache.set(key, found);
  return found;
}

// ---------------------------------------------------------------- the job itself
const blank = () => ({p:new V3(), along:new V3(), palm:new V3(), curl:.3});

/**
 * api: {at, dir, hand(side, fill), prop(kind), grip(thing, side), hang(thing, side), lay(object, p, q),
 *       upright(yaw, tilt, roll), tick(fn), root, spot}
 * A held rope, mug, cloth or book is made here and stays for as long as the job does.
 */
export function createJob(api, name, seed = 0) {
  const job = JOBS[name] ?? JOBS.pocket;
  // the leaning hand is the side the thing is on
  const flip = job.needs && api.spot?.[job.needs]?.side === 'left';
  /** @type {[number, string|null, string|null][]} */
  const phases = flip ? job.phases.map(([s, a, b]) => [s, b, a]) : job.phases;
  const total = phases.reduce((n, p) => n + p[0], 0);
  const offset = ((seed * 1.7) % 1) * 1.5;
  const state = {t:0, say:null, gaze:null, lean:job.lean ?? 0, side:(job.side ?? 0) * (flip ? -1 : 1), name};
  const centre = new V3(), work = new V3();

  // what is carried, and where it sits in front of the body
  let thing = null;
  const WHERE = {cloth:() => api.at('Spine1', .02, -.04, .27), rope:() => api.at('Spine1', -.13, .02, .22),
    mug:() => null, linen:() => api.at('Spine1', -.07, -.07, .26), book:() => api.at('Spine1', -.09, .03, .26)};
  if (job.prop) {
    thing = api.prop(job.prop);
    if (job.prop === 'mug' || job.prop === 'rope') api.grip(thing, job.prop === 'rope' ? 'left' : 'right');
    else api.tick(() => { centre.copy(WHERE[job.prop]()); api.lay(thing.object, centre, api.upright(api.root.rotation.y, job.prop === 'book' ? -.6 : 0)); });
    if (job.prop === 'mend' || job.prop === 'linen') thing.object.scale.setScalar(.72);
    if (job.prop === 'cloth') thing.object.scale.setScalar(.7);
  }
  const pencil = name === 'notes' || name === 'mend' ? api.prop('pencil') : null;
  if (pencil) {
    pencil.object.scale.setScalar(name === 'mend' ? .45 : .8);
    api.tick(() => { const tip = work.copy(state.tip ?? centre); api.lay(pencil.object, tip, api.upright(api.root.rotation.y + Math.PI / 2, 0, name === 'mend' ? .5 : .9)); });
  }

  // the poses that go with a prop
  const own = {
    wipe:(s, out, t) => set(out, api.at('Spine1', .02 + s * .085 + Math.cos(t * 3.3 + s) * .022, -.04 + Math.sin(t * 3.3 + s) * .024, .265), api.dir(-s * .75, .15, .6), api.dir(-s, 0, -.15), .7),
    wipeB:(s, out, t) => set(out, api.at('Spine1', .02 + s * .075 + Math.sin(t * 2.6) * .04, -.02 + s * .035, .265), api.dir(-s * .8, -.1, .55), api.dir(-s * .4, -s, 0), .75),
    rag:(s, out) => set(out, api.at('Spine1', -.04, -.06, .26), api.dir(.7, .1, .7), api.dir(0, 1, -.1), .75),
    coil:(s, out) => set(out, api.at('Spine1', -.16, .05, .235), api.dir(.55, .25, .8), api.dir(.8, .4, -.3), .85),
    loop:(s, out, t) => set(out, api.at('Spine1', .02 + Math.cos(t * 2.4) * .12, -.01 + Math.sin(t * 2.4) * .13, .27), api.dir(-.8, .2, .55), api.dir(-.45, -.25, -.6), .8),
    cup:(s, out, t) => set(out, api.at('Spine1', .1, .09 + Math.sin(t * .8) * .008, .25), api.dir(-.85, .05, .5), api.dir(-.5, 0, -.85), .45),
    cupL:(s, out) => set(out, api.at('Spine1', -.0, .07, .27), api.dir(.85, .1, .5), api.dir(.7, .3, -.6), .4),
    sip:(s, out) => set(out, api.at('Head', .075, -.095, .15), api.dir(-.82, .12, -.56), api.dir(-.55, 0, .83), .45),
    cloth:(s, out) => set(out, api.at('Spine1', -.14, -.09, .24), api.dir(.75, .15, .65), api.dir(.3, .9, -.3), .55),
    stitch:(s, out, t) => { const k = t * 4.2 % (Math.PI * 2), lift = Math.max(0, Math.sin(k));
      set(out, api.at('Spine1', .01 + lift * .07, -.015 + lift * .085, .285), api.dir(-.8, -.35, .45), api.dir(-.3, -.9, -.2), [.5, .45, .6, .85, .9]);
      state.tip = out.p.clone().addScaledVector(api.dir(-.8, -.35, .45), .05); return out; },
    book:(s, out) => set(out, api.at('Spine1', -.13, .015, .25), api.dir(.6, .3, .75), api.dir(.1, 1, -.5), .3),
    write:(s, out, t) => { set(out, api.at('Spine1', -.01 + Math.sin(t * 6.5) * .009 + Math.sin(t * .9) * .025, .075, .27), api.dir(-.5, -.4, .75), api.dir(-.4, -.9, 0), [.55, .45, .6, .85, .9]);
      state.tip = out.p.clone().addScaledVector(api.dir(-.5, -.4, .75), .06); state.tip.y -= .02; return out; },
  };
  const place = (pose, s, out, t, u) => own[pose] ? own[pose](s, out, t, u) : POSES[pose](api, s, out, t, u);

  // where in the round a time falls
  function when(t) {
    let at = ((t + offset) % total + total) % total, i = 0;
    while (at >= phases[i][0]) { at -= phases[i][0]; i++; }
    return {i, at};
  }
  const owned = {right:false, left:false};
  for (const [side, s, column] of /** @type {[string, number, number][]} */ ([['right', 1, 1], ['left', -1, 2]])) {
    const now = blank(), was = blank();
    owned[side] = null !== api.hand(side, target => {
      const {i, at} = when(state.t);
      let pose = phases[i][column];
      const before = phases[(i + phases.length - 1) % phases.length][column];
      // one hand leaves the job for a thought of its own (direct.js says when)
      const say = state.say?.side === side ? state.say : null;
      if (say) {
        pose = pose ?? before;
        const k = say.k;
        place(say.pose, s, now, state.t, 0);
        if (pose && k < 1) {
          place(pose, s, was, state.t, 0);
          now.p.lerpVectors(was.p, now.p, k); now.along.lerpVectors(was.along, now.along, k).normalize(); now.palm.lerpVectors(was.palm, now.palm, k).normalize();
        }
        out(target, now);
        return true;
      }
      if (!pose) return false;
      const u = Math.min(1, at / .85), k = smooth(u);
      place(pose, s, now, state.t, at);
      // the very first round starts where it is: nothing travels on the first frame
      if (before && before !== pose && k < 1 && state.t + offset >= phases[0][0]) {
        place(before, s, was, state.t, at);
        const far = was.p.distanceTo(now.p);
        now.p.lerpVectors(was.p, now.p, k);
        now.along.lerpVectors(was.along, now.along, k).normalize();
        now.palm.lerpVectors(was.palm, now.palm, k).normalize();
        // out and round the body, never through it
        now.p.addScaledVector(api.dir(s * .5, 0, .85), Math.sin(Math.PI * k) * Math.min(.12, far * .35));
      }
      out(target, now);
      return true;
    });
  }
  function out(target, from) {
    target.position.copy(from.p);
    target.along.copy(from.along);
    target.palm.copy(from.palm);
    target.curl = from.curl;
  }
  // the eyes go to the work while the hands are busy with it
  if (job.watch) state.gaze = () => {
    const {i} = when(state.t);
    return /^(wipe|loop|stitch|write)/.test(phases[i][1] ?? '') ? work.copy(api.at('Spine1', 0, -.02, .29)) : null;
  };
  /** which hand may speak: one that is on nothing that matters */
  state.free = () => {
    const {i} = when(state.t), [, right, left] = phases[i];
    const idle = pose => !pose || ['pocket', 'hip', 'collar', 'neck', 'elbow', 'chest', 'eyes', 'hair', 'crossed', 'forearm'].includes(pose);
    return owned.right && idle(right) ? 'right' : owned.left && idle(left) ? 'left' : null;
  };
  return state;
}
