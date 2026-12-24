// The script's shots, built from where the people and things really are and tried with rays before one is
// taken: a clear line to the subject, and no wall, spoke or somebody's back filling the frame. No lights and no
// story here (camera.js owns those), so it runs headless.
import * as T from 'three';
import { castId } from '../story/stage.js';
import { isPerson } from './shots.js';

const UP = new T.Vector3(0, 1, 0);
export const ASPECT = 2.39;
const flat = v => { v.y = 0; return v.lengthSq() > 1e-8 ? v.normalize() : v.set(0, 0, 1); };
const forward = yaw => new T.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
const tan = fov => Math.tan(fov * Math.PI / 360);
/** how far a lens of this vertical angle stands so that `high` metres fill the frame */
const away = (high, fov) => high / (2 * tan(fov));

// ---- what is solid ----

/** The set as a grid of filled cells, built once behind the loading picture: a ray through it costs microseconds,
 *  one through half a million triangles costs milliseconds, and every cut tries dozens. */
export function solidFrom(group, around, floor, options) {
  const steps = solidSteps(group, around, floor, options);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}
/** The same in pieces (yields between them): a big set was 250 ms in one task. */
export function* solidSteps(group, around, floor, {cell = .11, half = 11, high = 7} = {}) {
  const x0 = around.x - half, y0 = floor - .5, z0 = around.z - half;
  const n = Math.ceil(half * 2 / cell), m = Math.ceil((high + .5) / cell);
  const grid = new Uint8Array(n * m * n);
  const filled = (x, y, z) => {
    const i = Math.floor((x - x0) / cell), j = Math.floor((y - y0) / cell), k = Math.floor((z - z0) / cell);
    return i >= 0 && j >= 0 && k >= 0 && i < n && j < m && k < n && grid[(k * m + j) * n + i] === 1;
  };
  const mark = (x, y, z) => {
    const i = Math.floor((x - x0) / cell), j = Math.floor((y - y0) / cell), k = Math.floor((z - z0) / cell);
    if (i >= 0 && j >= 0 && k >= 0 && i < n && j < m && k < n) grid[(k * m + j) * n + i] = 1;
  };
  const one = new T.Matrix4(), world = new T.Matrix4(), point = new T.Vector3();
  const min = [x0, y0, z0], max = [x0 + n * cell, y0 + m * cell, z0 + n * cell];
  function* raster(mesh, matrix) {
    const position = mesh.geometry.attributes.position, index = mesh.geometry.index;
    const at = new Float32Array(position.count * 3);
    for (let v = 0; v < position.count; v++) {
      if (v % 4096 === 4095) yield;
      point.fromBufferAttribute(position, v).applyMatrix4(matrix).toArray(at, v * 3);
    }
    const corners = index ? index.count : position.count;
    for (let f = 0; f + 2 < corners; f += 3) {
      if (f % 768 === 0) yield;
      const a = (index ? index.getX(f) : f) * 3, b = (index ? index.getX(f + 1) : f + 1) * 3, c = (index ? index.getX(f + 2) : f + 2) * 3;
      let out = false, longest = 0;
      for (let d = 0; d < 3; d++) {
        const lo = Math.min(at[a + d], at[b + d], at[c + d]), hi = Math.max(at[a + d], at[b + d], at[c + d]);
        if (hi < min[d] || lo > max[d]) out = true;
        longest = Math.max(longest, hi - lo);
      }
      if (out) continue;
      const steps = Math.min(220, Math.max(1, Math.ceil(longest * 1.4 / (cell * .8))));
      for (let i = 0; i <= steps; i++) for (let j = 0; j <= steps - i; j++) {
        const u = i / steps, v = j / steps, w = 1 - u - v;
        mark(at[a] * w + at[b] * u + at[c] * v, at[a + 1] * w + at[b + 1] * u + at[c + 1] * v, at[a + 2] * w + at[b + 2] * u + at[c + 2] * v);
      }
    }
  }
  group.updateMatrixWorld(true);
  yield* (function* walk(object) {
    if (!object.visible) return;
    const material = Array.isArray(object.material) ? object.material[0] : object.material;
    if (object.isMesh && !object.isSkinnedMesh && material && !material.transparent && material.visible !== false && object.geometry.attributes.position) {
      if (!object.isInstancedMesh) yield* raster(object, object.matrixWorld);
      else if (object.count <= 300) for (let i = 0; i < object.count; i++) {
        object.getMatrixAt(i, one);
        yield* raster(object, world.multiplyMatrices(object.matrixWorld, one));
      }
    }
    for (const child of object.children) yield* walk(child);
  })(group);

  const step = new T.Vector3(), p = new T.Vector3();
  return {
    floor,
    /** metres from `from` towards `to` before something is in the way (Infinity: nothing). The floor is not. */
    ray(from, to, skip = 0) {
      const distance = from.distanceTo(to);
      step.subVectors(to, from).normalize();
      for (let t = skip; t < distance; t += cell * .5) {
        p.copy(from).addScaledVector(step, t);
        if (p.y > floor + .07 && filled(p.x, p.y, p.z)) return t;
      }
      return Infinity;
    },
    /** is a lens here inside or against something? */
    near(at, r = .17) {
      if (at.y < floor + .08) return true;
      return [[0, 0, 0], [r, 0, 0], [-r, 0, 0], [0, r, 0], [0, -r, 0], [0, 0, r], [0, 0, -r]]
        .some(([x, y, z]) => at.y + y > floor + .07 && filled(at.x + x, at.y + y, at.z + z));
    },
  };
}
const OPEN = {floor:0, ray:() => Infinity, near:() => false};

// ---- people as posts ----

/** Does the line from a to b pass through this person? */
export function through(actor, a, b, radius = .2) {
  const root = actor.root.position, top = actor.head(new T.Vector3()).y + .13;
  const dx = b.x - a.x, dz = b.z - a.z, length = dx * dx + dz * dz || 1e-6;
  const t = Math.max(0, Math.min(1, ((root.x - a.x) * dx + (root.z - a.z) * dz) / length));
  const y = a.y + (b.y - a.y) * t;
  return y < top && y > root.y - .05 && Math.hypot(a.x + dx * t - root.x, a.z + dz * t - root.z) < radius;
}

function basis(pos, target) {
  const ahead = target.clone().sub(pos).normalize();
  const right = new T.Vector3().crossVectors(ahead, UP).normalize();
  return {ahead, right, up:new T.Vector3().crossVectors(right, ahead)};
}

/** where a point lands in the frame: -1..1 across and up, z metres ahead */
export function inFrame(shot, point) {
  const {ahead, right, up} = basis(shot.pos, shot.target);
  const d = point.clone().sub(shot.pos), z = d.dot(ahead), t = tan(shot.fov);
  return {x:d.dot(right) / (z * t * ASPECT), y:d.dot(up) / (z * t), z};
}

const GRID = [-.82, -.4, 0, .4, .82].flatMap(x => [-.62, 0, .62].map(y => [x, y]));

/** How bad this camera is (0: nothing wrong). `own` people may stand near it or in front of it. */
function judge(ctx, cam, {points, margin = .24, own = [], limit = .62, whole = false}) {
  const {solid, people} = ctx;
  const others = people.filter(actor => !own.includes(actor));
  const blockers = new Set();
  let bad = solid.near(cam.pos) ? 100 : 0;
  for (const point of points) {
    const distance = point.distanceTo(cam.pos);
    if (solid.ray(point, cam.pos, margin) < distance - .08) bad += 40 / points.length + 4;
    for (const actor of others) if (through(actor, point, cam.pos)) { bad += 12; blockers.add(actor); }
  }
  const {ahead, right, up} = basis(cam.pos, cam.target), t = tan(cam.fov);
  const reach = points[0].distanceTo(cam.pos) * limit;
  const to = new T.Vector3();
  let full = 0;
  for (const [x, y] of GRID) {
    to.copy(ahead).addScaledVector(right, x * t * ASPECT).addScaledVector(up, y * t).normalize().multiplyScalar(reach).add(cam.pos);
    if (solid.ray(cam.pos, to, .04) !== Infinity || others.some(actor => through(actor, cam.pos, to, .22))) full++;
  }
  if (full > 2) bad += (full - 2) * 2;
  if (full >= 7) bad += 30;
  // for a shot of one face: somebody else's body in the picture with no head on it
  if (whole) for (const actor of others) {
    const head = actor.head(new T.Vector3()), chest = head.clone().setY(head.y - .45);
    const body = inFrame(cam, chest);
    if (body.z > 0 && body.z < points[0].distanceTo(cam.pos) * 1.15 && Math.abs(body.x) < .85 && Math.abs(body.y) < 1
      && inFrame(cam, head).y > 1.05) { bad += 10; blockers.add(actor); }
  }
  // a back right in front of the lens
  for (const actor of others) {
    const root = actor.root.position;
    if (Math.hypot(root.x - cam.pos.x, root.z - cam.pos.z) > .8) continue;
    const seen = inFrame(cam, new T.Vector3(root.x, Math.min(cam.pos.y, actor.head(to).y), root.z));
    if (seen.z > 0 && Math.abs(seen.x) < .9) { bad += 18; blockers.add(actor); }
  }
  return {bad, full, blockers:[...blockers]};
}

/** The first camera with nothing wrong, else the least wrong one. `all` looks at every one and takes the best. */
function best(ctx, candidates, what, {all = false, bonus = /** @type {null | ((cam:any) => number)} */ (null)} = {}) {
  let chosen = null, index = 0;
  for (const cam of candidates) {
    const result = judge(ctx, cam, what);
    const score = result.bad + (cam.cost ?? 0) + index++ * .12 - (bonus?.(cam) ?? 0);
    if (!chosen || score < chosen.score) chosen = {...cam, ...result, score};
    if (!all && result.bad + (cam.cost ?? 0) === 0) break;
  }
  return chosen;
}

// ---- things ----

// what is written or held: how big, in metres, so that an insert fills the frame with it
const SIZE = {
  tag:.15, photo:.19, key:.13, order:.3, bill:.28, receipt:.26, slip:.22, sheet:.3, paper:.3, print:.3, envelope:.24, notebook:.27, book:.28,
  pen:.2, pencil:.2, spoon:.2, disc:.22, cup:.15, mug:.15, glass:.16, parcel:.32, socks:.28, sandals:.28, boots:.42, lantern:.36, radio:.42,
  phone:.24, handset:.24, screen:.6, board:1, map:.65, register:.36, drawer:.5, trays:.6, lever:.65, valve:.45, winch:.8, throttle:.36,
  plugs:.45, socket:.3, needle:.26, drum:.9, sorter:.9, printer:.5, sack:.55, chain:.7, rope:.8, lock:.24, hatch:.9, shutter:.6, engine:1,
  wheel:1.4, window:1.4, door:2, clock:1.1, poster:.9, newspaper:.6, wall:1.2, bag:.55, chair:1, desk:1.3, table:1.1, counter:1.3, bench:1.2,
  bed:1.6, cage:1.4, gauge:.3, mouth:.8, eye:.3, rack:1.4, shelves:2, lanterns:2, boat:3.5, crane:3,
};
const sizeOf = name => SIZE[name] ?? (/^(dial|jack)/.test(name) ? .26 : /^(marks|arrows)$/.test(name) ? .5 : .45);
const ALSO = {newspaper:'news', wall:'news', 'office-window':'window', 'vault-from-window':'window', hillstairs:'stairs', clocktower:'clock',
  loudspeaker:'radio', handset:'radio', phone:'radio'};
const HELD = {lantern:'lantern', tag:'paper', photo:'paper', order:'paper', slip:'paper', bill:'paper', receipt:'paper', sheet:'paper', paper:'paper',
  envelope:'paper', notebook:'paper', print:'paper', phone:'phone', handset:'phone', mug:'mug', cup:'mug'};

// what the note's words put in a hand
/** @type {[string, RegExp][]} */
const HOLDABLE = [['lantern', /lantern/], ['paper', /paper|order|photo|letter|tag|notebook|page|ledger|chit|form|poster|list|bill|receipt|slip|sheet/],
  ['phone', /phone|handset|receiver/], ['mug', /mug|cup|tea/]];
const holding = words => !/^(hold|carry|lift|take|offer|read|unfold|show|give|hand|clutch|keep|turn)/.test(words) ? null
  : HOLDABLE.find(([, re]) => re.test(words))?.[0] ?? null;
function held(set, name, people) {
  for (const p of people) {
    const actor = set.actors[castId(p.who)], kind = actor?.root.visible && holding(p.do);
    if (!kind || !(HELD[name] === kind || p.do.includes(name))) continue;
    const at = () => { const hand = actor.hand(new T.Vector3()); if (kind === 'lantern') hand.y -= .17; return hand; };
    return {at:at(), track:at, holder:actor, yaw:actor.root.rotation.y};
  }
  return null;
}
function fixed(set, name) {
  for (const id of [name, ALSO[name]]) {
    if (!id || isPerson(id) || !set.data.anchors[id]) continue;
    const {p, yaw} = set.anchor(id);
    // view: where the set's maker says to look at it from
    return {at:p, yaw, view:set.data.anchors[id].view};
  }
  return null;
}
function marked(set, name) {
  if (name === 'lantern' && set.data.lantern) return {at:set.data.lantern.getWorldPosition(new T.Vector3()).add(new T.Vector3(0, .17, 0))};
  if (!set.props?.group.visible || !['lantern', 'lamp', 'key', 'pencil', 'letters', 'bag'].includes(name)) return null;
  const yaw = set.props.group.rotation.y;
  return name === 'bag' ? {at:set.props.group.position.clone().add(new T.Vector3(0, .1, 0)), yaw}
    : {at:set.props.mark(name === 'lantern' ? 'lamp' : name, new T.Vector3()), yaw};
}
/** Where the thing a shot is on really is: {at, yaw?, holder?} or null if this set has no such thing. */
export function findThing(set, name, people = []) {
  if (name === 'lantern') return held(set, name, people) ?? marked(set, name) ?? fixed(set, name);
  return fixed(set, name) ?? held(set, name, people) ?? marked(set, name);
}

// ---- the shots ----

// high: metres in the frame at the subject; lens: vertical degrees (17 is a 50 mm on this wide frame);
// turn: radians round from the eyeline; lead: room left in front of the face, as a share of `high`
const FACES = {
  cu:{high:.58, lens:17, turn:[1.2, .95, 1.45, .7, .5], lead:.34},
  tight:{high:.4, lens:10, turn:[.65, .9, .45, 1.15, .25], lead:.3},
  profile:{high:.64, lens:17, turn:[1.4, 1.2, 1.55, 1], lead:.4},
  choose:{high:.72, lens:17, turn:[.75, .55, .95, 1.15, .35], lead:0},
  medium:{high:1.1, lens:17, turn:[1.2, .9, 1.45, .65, .4], lead:.34},
};

/** The same side of the line for every angle of a scene, so eyelines never cross. */
function lineSide(set, ctx, scene) {
  const [a, b] = ctx.people;
  const axis = a && b ? flat(b.root.position.clone().sub(a.root.position)) : forward(a?.root.rotation.y ?? 0);
  const side = new T.Vector3().crossVectors(UP, axis).normalize();
  if (set.lineSide?.scene !== scene) {
    const middle = a ? a.head(new T.Vector3()) : set.anchor(Object.keys(set.data.anchors)[0]).p.clone().setY(ctx.solid.floor + 1.5);
    if (a && b) middle.lerp(b.head(new T.Vector3()), .5);
    const free = sign => Math.min(3, ctx.solid.ray(middle, middle.clone().addScaledVector(side, sign * 3), .3));
    set.lineSide = {scene, sign:free(-1) > free(1) + .3 ? -1 : 1};
  }
  return side.multiplyScalar(set.lineSide.sign);
}

/** One person: close, medium, three quarters to the one they are turned to. */
function face(ctx, who, partner, style) {
  const {high, lens, turn, lead} = FACES[style];
  const eye = who.head(new T.Vector3());
  const facing = forward(who.root.rotation.y);
  const toward = partner ? flat(partner.head(new T.Vector3()).sub(eye)) : facing;
  const side = ctx.side.clone().addScaledVector(toward, -ctx.side.dot(toward)).normalize();
  const candidates = [];
  // a face is only ever on the long lens (PLACES.md: 50 or 85 mm): a small room brings the camera in and crops closer
  const crops = style === 'medium' ? [[1, 0], [.92, .4], [.84, 1.2]] : [[1, 0], [.82, .4], [.68, 1.2]];
  for (const [crop, cost] of crops) for (const sign of [1, -1]) for (const angle of turn) {
    const fov = lens, d = away(high * crop, fov), tall = high * crop;
    const dir = toward.clone().multiplyScalar(Math.cos(angle)).addScaledVector(side, Math.sin(angle) * sign);
    const pos = eye.clone().addScaledVector(dir, d).addScaledVector(UP, .03);
    const right = basis(pos, eye).right;
    const target = eye.clone().addScaledVector(right, Math.sign(toward.dot(right) || 1) * lead * tall).addScaledVector(UP, -tall / 6);
    // behind a face there is air and far-off lamps, not a wall at arm's length
    const wall = ctx.solid.ray(eye, eye.clone().addScaledVector(dir, -1.1), .25) < 1.1 ? 1.5 : 0;
    candidates.push({pos, target, fov, cost:cost + wall + (sign < 0 ? 6 : 0) + (dir.dot(facing) < .05 ? 25 : 0)});
  }
  const cam = best(ctx, candidates, {points:[eye], own:[who], whole:true});
  return {...cam, subject:eye, points:[eye], track:() => who.head(new T.Vector3())};
}

/** Every flame or bulb a picture can have in it: the set's, her lantern, the one on the table. */
function flames(set) {
  const at = (set.data.practicals ?? []).map(x => x.light ? x.light.getWorldPosition(new T.Vector3()) : x.p && new T.Vector3(...x.p)).filter(Boolean);
  if (set.data.lantern) at.push(set.data.lantern.getWorldPosition(new T.Vector3()).add(new T.Vector3(0, .17, 0)));
  if (set.props?.group.visible && set.props.mark) at.push(set.props.mark('lamp', new T.Vector3()));
  return at;
}

/** Profile against a lamp that stands in the picture (facetest/FRAMING.md, shot 1): 50 mm, level, the head about a
 *  third of the height, the lamp past the face. Null where no lamp can be had there. */
function lamplit(ctx, who, lamps) {
  const eye = who.head(new T.Vector3()), facing = forward(who.root.rotation.y);
  const candidates = [];
  for (const [d, far] of [[2.3, 0], [2.8, .4], [1.95, .6]]) for (const angle of [1.5, 1.3, 1.7, 1.15]) for (const sign of [1, -1]) {
    const dir = facing.clone().applyAxisAngle(UP, angle * sign);
    const pos = eye.clone().addScaledVector(dir, d).addScaledVector(UP, .02);
    const high = 2 * d * tan(17), right = basis(pos, eye).right, nose = Math.sign(facing.dot(right)) || 1;
    // a wall at arm's length behind the face is a flat lit surface; the other side of the line costs
    const wall = ctx.solid.ray(eye, eye.clone().addScaledVector(dir, -1.1), .25) < 1.1 ? 1.5 : 0;
    const cost = far + wall + Math.abs(angle - 1.5) * 1.5 + (dir.dot(ctx.side) < 0 ? 2 : 0);
    // room before the nose; a little pan and tilt to have the lamp in
    for (const [lead, drop] of [[.34, .12], [.52, .12], [.16, .12], [.34, .3], [.34, -.06]]) {
      const cam = {pos, target:eye.clone().addScaledVector(right, nose * lead * high * ASPECT / 2).addScaledVector(UP, -drop * high), fov:17, cost};
      const head = inFrame(cam, eye);
      if (lamps.some(p => {
        const s = inFrame(cam, p);
        return s.z > d - .2 && Math.abs(s.x) < .92 && Math.abs(s.y) < .92 && Math.hypot((s.x - head.x) * ASPECT, s.y - head.y) > .45
          && !(ctx.solid.ray(p, pos, .3) < p.distanceTo(pos) - .1);
      })) candidates.push(cam);
    }
  }
  if (!candidates.length) return null;
  const cam = best(ctx, candidates, {points:[eye], own:[who], whole:true});
  return cam.bad > 6 ? null : {...cam, subject:eye, points:[eye], track:() => who.head(new T.Vector3())};
}

/** Past the listener's shoulder. */
function shoulder(ctx, who, listener) {
  const a = who.head(new T.Vector3()), b = listener.head(new T.Vector3());
  const along = flat(a.clone().sub(b));
  const side = ctx.side.clone().addScaledVector(along, -ctx.side.dot(along)).normalize();
  const candidates = [];
  // on the long lens the camera stands back far enough for the face to be `high` metres of frame
  const fov = 17, reach = a.distanceTo(b);
  for (const sign of [1, -1]) for (const [high, off] of [[.8, .42], [.8, .55], [.7, .38], [.92, .6], [.66, .5], [1.05, .7]]) {
    const back = Math.max(.45, away(high, fov) - reach);
    const pos = b.clone().addScaledVector(along, -back).addScaledVector(side, off * sign).addScaledVector(UP, .08);
    const right = basis(pos, a).right;
    // the speaker on the far third from the shoulder
    const target = a.clone().addScaledVector(right, -Math.sign(side.dot(right) * sign || 1) * .26).addScaledVector(UP, -.13);
    const cam = {pos, target, fov, cost:sign < 0 ? 6 : 0};
    const near = inFrame(cam, b);
    if (Math.abs(near.x) < .25) cam.cost += 8; // the shoulder belongs at the edge, not across the face
    if (Math.abs(near.x) > 1.3) cam.cost += 3;
    candidates.push(cam);
  }
  const cam = best(ctx, candidates, {points:[a], own:[who, listener], limit:.45});
  return {...cam, subject:a, points:[a], track:() => who.head(new T.Vector3()), keep:[who, listener]};
}

/** Two (or three) people, or people and the thing between them. */
function group(ctx, people, extra = [], {high:least = .82, lens = 20} = {}) {
  const points = [...people.map(actor => actor.head(new T.Vector3())), ...extra];
  const middle = points.reduce((sum, p) => sum.add(p), new T.Vector3()).divideScalar(points.length);
  const far = points.reduce((most, p, i) => points.slice(i + 1).reduce((m, q) => p.distanceTo(q) > m.d ? {d:p.distanceTo(q), p, q} : m, most), {d:0, p:middle, q:middle});
  const axis = far.d > .15 ? flat(far.q.clone().sub(far.p)) : forward(people[0]?.root.rotation.y ?? 0);
  const side = ctx.side.clone().addScaledVector(axis, -ctx.side.dot(axis));
  if (side.lengthSq() < .05) side.crossVectors(UP, axis);
  side.normalize();
  const spread = Math.max(...points.map(p => p.y)) - Math.min(...points.map(p => p.y));
  const high = Math.max(least, (far.d + .55) / ASPECT, spread * 1.6);
  const candidates = [];
  for (const [crop, cost] of [[1, 0], [.88, .5], [.76, 1.4]]) for (const sign of [1, -1]) for (const angle of [0, .35, -.35, .65, -.65, .95, -.95]) {
    const fov = lens, d = away(high * crop, fov);
    const dir = side.clone().multiplyScalar(Math.cos(angle) * sign).addScaledVector(axis, Math.sin(angle));
    const target = middle.clone().addScaledVector(UP, -high * .17);
    const pos = middle.clone().addScaledVector(dir, d).addScaledVector(UP, .06);
    const cam = {pos, target, fov, cost:cost + (sign < 0 ? 6 : 0) + Math.abs(angle) * .8};
    if (points.some(p => Math.abs(inFrame(cam, p).x) > .88)) cam.cost += 10;
    candidates.push(cam);
  }
  // a post or a door frame between the two of them is found and walked round
  const between = [.25, .5, .75].flatMap(k => [0, -.6].map(dy => far.p.clone().lerp(far.q, k).add(new T.Vector3(0, dy, 0))));
  const clean = cam => -between.filter(p => ctx.solid.ray(cam.pos, p, .1) < cam.pos.distanceTo(p) - .35).length * 1.2;
  const cam = best(ctx, candidates, {points, own:people}, {all:true, bonus:clean});
  return {...cam, subject:middle, points, keep:people,
    track:() => people.reduce((sum, a) => sum.add(a.head(new T.Vector3())), new T.Vector3()).divideScalar(people.length || 1)};
}

/** The place itself, with whoever is in it: the angle that sees furthest and has the lamps in it. */
function wide(ctx, centre, people, {high = 2.8, lens = 38, rise = 1.7, signature = /** @type {any} */ (null)} = {}) {
  const floor = ctx.solid.floor;
  const heads = people.map(actor => actor.head(new T.Vector3()));
  const middle = centre.clone();
  const points = heads.length ? heads : [middle.clone()];
  const base = ctx.side;
  const candidates = [];
  if (signature) candidates.push({pos:new T.Vector3(...signature[0]), target:new T.Vector3(...signature[1]), fov:signature[2], cost:-1.5});
  for (const [wider, cost] of [[1, 0], [1.25, .6], [1.6, 1.5]]) for (const angle of [0, .5, -.5, 1, -1, 1.6, -1.6, 2.3, -2.3, Math.PI]) {
    const fov = lens * wider, d = away(high, fov);
    const dir = base.clone().applyAxisAngle(UP, angle);
    const pos = middle.clone().addScaledVector(dir, d);
    pos.y = floor + rise;
    const target = middle.clone();
    target.y = Math.min(middle.y, floor + 1.25);
    const cam = {pos, target, fov, cost:cost + Math.abs(angle) * .5};
    if (points.some(p => { const s = inFrame(cam, p); return s.z < 0 || Math.abs(s.x) > .86 || Math.abs(s.y) > .86; })) cam.cost += 15;
    candidates.push(cam);
  }
  const depth = cam => {
    let sum = 0;
    const {ahead, right} = basis(cam.pos, cam.target), to = new T.Vector3();
    for (const x of [-.7, -.25, .25, .7]) {
      to.copy(ahead).addScaledVector(right, x * tan(cam.fov) * ASPECT).normalize().multiplyScalar(14).add(cam.pos);
      sum += Math.min(14, ctx.solid.ray(cam.pos, to, .1));
    }
    const lamps = ctx.lamps.filter(p => { const s = inFrame(cam, p); return s.z > 1 && Math.abs(s.x) < .9 && Math.abs(s.y) < .95; }).length;
    return sum / 4 / 14 * 3 + Math.min(3, lamps) * .5;
  };
  const cam = best(ctx, candidates, {points, own:people, limit:.55}, {all:true, bonus:depth});
  return {...cam, subject:middle, points, keep:people};
}

/** A thing, filling the frame. */
function insert(ctx, thing, size, {high = T.MathUtils.clamp(size * 1.9, .24, 3.4), lens = 22, heights = /** @type {number[]|null} */ (null), holders = /** @type {any[]} */ ([]), low = false} = {}) {
  const at = thing.at;
  const owner = thing.holder ?? holders[0];
  let front = thing.yaw === undefined ? ctx.side.clone() : forward(thing.yaw);
  if (owner) front = forward(owner.root.rotation.y);
  const elevations = heights ?? (low ? [0, .12, .3] : owner ? [.4, .65, .15] : [.5, .85, .2]);
  const margin = Math.max(.16, size * .6);
  const candidates = [];
  if (thing.view && !owner) {
    const offset = new T.Vector3(...thing.view);
    front = flat(offset.clone());
    for (const [back, cost] of [[1, -1.5], [1.35, -1], [.75, -.8]]) {
      const pos = at.clone().addScaledVector(offset, back);
      const fov = T.MathUtils.clamp(2 * Math.atan(high / 2 / pos.distanceTo(at)) * 180 / Math.PI, 12, 45);
      candidates.push({pos, target:at.clone(), fov, cost});
    }
  }
  for (const [wider, cost] of [[1, 0], [1.5, .5], [2.1, 1.5]]) for (const up of elevations) for (const angle of [0, .45, -.45, .9, -.9, 1.5, -1.5, 2.3, -2.3, Math.PI]) {
    const fov = lens * wider, d = away(high, fov);
    const dir = front.clone().applyAxisAngle(UP, angle).multiplyScalar(Math.cos(up)).addScaledVector(UP, Math.sin(up));
    const pos = at.clone().addScaledVector(dir, d);
    if (low) pos.y = Math.max(ctx.solid.floor + .14, at.y - .08);
    pos.y = Math.max(ctx.solid.floor + .14, pos.y);
    candidates.push({pos, target:at.clone().addScaledVector(UP, low ? .06 : 0), fov, cost:cost + Math.abs(angle) * (owner ? 1.2 : .7)});
  }
  // whoever is not holding it steps out of the way of a close picture of it
  const own = size < .9 ? ctx.people : [...holders, owner].filter(Boolean);
  const cam = best(ctx, candidates, {points:[at], margin, own, limit:.6});
  const keep = [...holders, owner].filter(Boolean);
  const hide = ctx.people.filter(actor => !keep.includes(actor) && through(actor, at, cam.pos, .3));
  return {...cam, subject:at, points:[at], keep:ctx.people, hide, track:thing.track};
}

/** Through someone's eyes: nothing of theirs in the lens. */
function eyes(ctx, viewer, at, {lens = 40} = {}) {
  const eye = viewer ? viewer.head(new T.Vector3()) : at.clone().addScaledVector(ctx.side, 1.8).setY(ctx.solid.floor + 1.55);
  const to = at.clone().sub(eye);
  const pos = eye.clone().addScaledVector(flat(to.clone()), .1);
  // a wall between: step forward until the thing is seen
  for (let i = 0; i < 8 && ctx.solid.ray(at, pos, .25) < at.distanceTo(pos) - .1; i++) pos.lerp(at, .12);
  return {pos, target:at.clone(), fov:lens, subject:at, points:[at], hide:viewer ? [viewer] : [], keep:ctx.people, bad:0, full:0, blockers:[]};
}

/** Up from among them over the place. */
function crane(ctx, centre, people, far) {
  const side = far ? flat(centre.clone().sub(far)) : ctx.side;
  const start = wide({...ctx, side:side.lengthSq() > .1 ? side : ctx.side}, centre, people, {high:2.2, rise:1.35, lens:36});
  const from = start.pos.clone(), at = start.target.clone();
  const roof = from.clone().addScaledVector(UP, 3);
  const free = Math.min(3, ctx.solid.ray(from, roof, .1));
  const to = from.clone().addScaledVector(UP, Math.max(.4, free - .35));
  const end = far ? at.clone().lerp(far, .7) : at.clone();
  const move = {from:{p:from.toArray(), at:at.toArray()}, to:{p:to.toArray(), at:end.toArray()}, fov:start.fov, secs:9};
  return {...start, pos:from, target:at, move};
}

// ---- the one a choice, a death or a big moment is about (moves.js `about`) ----

// a body as balls hung from the eyes: [metres down, radius]
const BALLS = [[.02, .12], [.3, .19], [.55, .21], [.85, .18], [1.15, .15], [1.45, .12]];
const CELLS = [32, 14];
// the eyes are the front of a head: the skull and the cap on it reach well behind them, and from there a lens is nearest
const SKULL = .15;
function skull(actor, eye) {
  const bone = actor.person?.bones?.['Bip01 Head'];
  if (bone) return bone.getWorldPosition(new T.Vector3()).setY(bone.matrixWorld.elements[13] + .09);
  const yaw = actor.root.rotation?.y;
  return eye.clone().addScaledVector(yaw === undefined ? UP : forward(yaw), yaw === undefined ? 0 : -.09).setY(eye.y + .03);
}
/** Which cells of a 32 x 14 picture a person takes up (only what is nearer than `than` metres). */
function takes(cam, actor, than = Infinity) {
  const eye = actor.head(new T.Vector3()), t = tan(cam.fov), cells = new Set();
  for (const [p, r] of [[skull(actor, eye), SKULL], ...BALLS.map(([down, r]) => [eye.clone().setY(eye.y - down), r])]) {
    if (p.y < actor.root.position.y) continue;
    const s = inFrame(cam, p);
    // (a ball the lens is up against fills it: it is not left out for being too near to measure)
    if (s.z < -r || s.z > than) continue;
    if (s.z < .1) { const up = .1 / Math.max(s.z, .02); if (s.z > 0) { s.x /= up; s.y /= up; } s.z = .1; }
    const ry = r / (s.z * t), rx = ry / ASPECT;
    for (let j = 0; j < CELLS[1]; j++) {
      const y = 1 - (j + .5) * 2 / CELLS[1];
      if (Math.abs(y - s.y) > ry) continue;
      for (let i = 0; i < CELLS[0]; i++) {
        const x = (i + .5) * 2 / CELLS[0] - 1;
        if (((x - s.x) / rx) ** 2 + ((y - s.y) / ry) ** 2 < 1) cells.add(j * CELLS[0] + i);
      }
    }
  }
  return cells;
}
/** The share of the picture a person covers (`than`: only what of them is nearer than that). */
export const coverage = (cam, actor, than = Infinity) => takes(cam, actor, than).size / (CELLS[0] * CELLS[1]);
/** The share of the picture taken by what is near the lens, on the way to a face `far` metres off: the set's solid
 *  things, or `others` standing before the face. The larger of the two. */
export function nearCover(solid, cam, others, far) {
  let hit = 0;
  if (solid) {
    const {ahead, right, up} = basis(cam.pos, cam.target), t = tan(cam.fov), to = new T.Vector3();
    for (let i = 0; i < 10; i++) for (let j = 0; j < 6; j++) {
      to.copy(ahead).addScaledVector(right, (i / 4.5 - 1) * .9 * t * ASPECT).addScaledVector(up, (j / 2.5 - 1) * .83 * t)
        .normalize().multiplyScalar(far * .72).add(cam.pos);
      if (solid.ray(cam.pos, to, .04) !== Infinity) hit++;
    }
  }
  const cells = new Set(others.flatMap(actor => [...takes(cam, actor, far - .3)]));
  return Math.max(hit / 60, cells.size / (CELLS[0] * CELLS[1]));
}
/** Nobody's head, back or hair takes more of the picture than this, nor more of the face it is about than that. */
export const MOST = .2, OVER_FACE = .1;

// points of a face as the lens sees it, in metres right and up of between the eyes
const FACE = [-.075, -.04, 0, .04, .075].flatMap(x => [.06, .02, -.03, -.08, -.12].map(y => [x, y]));
/** The share of `who`'s face that `other`'s head, shoulders or body stand in front of. */
export function overFace(cam, who, other) {
  const eye = who.head(new T.Vector3()), head = other.head(new T.Vector3()), t = tan(cam.fov);
  const yaw = other.root.rotation.y, side = new T.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const balls = [[skull(other, head), SKULL], ...BALLS.slice(0, 4).map(([down, r]) => [head.clone().setY(head.y - down), r + .015]),
    ...[-.19, .19].map(x => [head.clone().addScaledVector(side, x).setY(head.y - .27), .11])];
  // and a raised right arm (the one hand an actor tells of): the hand and half way down to the shoulder
  const hand = other.hand?.(new T.Vector3());
  if (hand && hand.y > head.y - .35) {
    const shoulder = head.clone().addScaledVector(side, -.19).setY(head.y - .27);
    balls.push([hand, .07], [shoulder.lerp(hand, .5), .07]);
  }
  const seen = balls
    .map(([p, r]) => { const s = inFrame(cam, p); return {x:s.x, y:s.y, z:s.z, ry:r / (s.z * t)}; }).filter(ball => ball.z > .05);
  const {right, up} = basis(cam.pos, eye), point = new T.Vector3();
  let hidden = 0;
  for (const [x, y] of FACE) {
    const s = inFrame(cam, point.copy(eye).addScaledVector(right, x).addScaledVector(up, y));
    if (seen.some(ball => ball.z < s.z - .08 && ((s.x - ball.x) * ASPECT / ball.ry) ** 2 + ((s.y - ball.y) / ball.ry) ** 2 < 1)) hidden++;
  }
  return hidden / FACE.length;
}

/**
 * The one it is about, at three quarters, on 50 mm, seen from the side of the one who answers: a face that reads
 * and is never very close, and nobody's back across it. -> a shot with `yaw` (how they are turned to us) and
 * `gaze` (where their eyes go: past the lens, to the one who answers).
 */
function about(ctx, who, from, lamp) {
  const eye = who.head(new T.Vector3()), t = tan(17), facing = forward(who.root.rotation.y);
  const toward = from ? flat(from.head(new T.Vector3()).sub(eye)) : facing;
  const others = ctx.people.filter(actor => actor !== who);
  let chosen = null;
  // [head height over picture height, what choosing it costs]
  for (const [size, sizeCost] of [[.36, 0], [.3, .25], [.43, .5], [.26, .8], [.22, 1.3]]) {
    const d = .25 / (2 * size * t), high = .25 / size;
    for (const angle of [.25, -.25, .5, -.5, .8, -.8, 0, 1.1, -1.1, 1.45, -1.45, 1.9, -1.9, 2.5, -2.5, Math.PI]) {
      const dir = toward.clone().applyAxisAngle(UP, angle);
      const pos = eye.clone().addScaledVector(dir, d).addScaledVector(UP, .05);
      // they stand on one third and look into the other two
      const lead = angle > 0 ? -1 : 1;
      const target = eye.clone().addScaledVector(basis(pos, eye).right, lead * .26 * high * ASPECT / 2).addScaledVector(UP, -high * .1);
      const cam = {pos, target, fov:17};
      // a small turn of the body is free; turning somebody right round in their chair is not
      let cost = sizeCost + Math.abs(angle) * .8 + Math.max(0, Math.acos(T.MathUtils.clamp(facing.dot(dir), -1, 1)) - 1.2) * 1.2;
      if (ctx.solid.near(pos, .12)) cost += 100;
      for (const down of [0, .09]) if (ctx.solid.ray(eye.clone().setY(eye.y - down), pos, .22) < d - .15) cost += 14;
      const {ahead, right, up} = basis(pos, target);
      let full = 0;
      for (const [x, y] of GRID) {
        const to = ahead.clone().addScaledVector(right, x * t * ASPECT).addScaledVector(up, y * t).normalize().multiplyScalar(d * .7).add(pos);
        if (ctx.solid.ray(pos, to, .04) !== Infinity) full++;
      }
      if (full > 3) cost += (full - 3) * 1.5;
      // shoulder and face stand next to each other: half a step to the side rather than somebody gone, and whoever
      // is still a head or a back across the face or the picture steps out of it. Backs cost even where allowed
      const hide = [];
      for (const other of others) {
        const back = forward(other.root.rotation.y).dot(flat(pos.clone().sub(other.root.position))) < -.2;
        const share = coverage(cam, other);
        if (overFace(cam, who, other) > OVER_FACE || share > (back ? .14 : MOST)) { hide.push(other); cost += other === from ? 1 : 2; }
        else if (back) cost += share * 3;
      }
      if (!chosen || cost < chosen.cost) chosen = {...cam, cost, hide, size, angle};
    }
  }
  const {pos, angle} = chosen;
  // turned to the one who answers, who stands about where we do: three quarters, never square to the lens
  const turned = flat(pos.clone().sub(eye)).applyAxisAngle(UP, angle > 0 ? -.6 : .6);
  const gaze = eye.clone().addScaledVector(turned, pos.distanceTo(eye)).setY(eye.y - .05);
  // her lantern standing in front of a face is a white drum across the picture: only its light is wanted
  const drum = lamp && inFrame(chosen, lamp);
  const noProps = Boolean(drum) && drum.z > .05 && drum.z < inFrame(chosen, eye).z + .3 && Math.abs(drum.x) < 1.15 && Math.abs(drum.y) < 1.3;
  return {...chosen, noProps, subject:eye, points:[eye], yaw:Math.atan2(turned.x, turned.z), gaze,
    keep:[who, ...others.filter(actor => !chosen.hide.includes(actor))], bad:chosen.cost, full:0, blockers:[],
    track:() => who.head(new T.Vector3())};
}

// ---- hands at work: the action and the face that speaks in one picture ----

/** where their hands are: the ones at work, or both */
function handsOf(actor) {
  const bones = actor.person?.bones, on = actor.staged?.business?.busyHands;
  const at = [['left', 'L'], ['right', 'R']].filter(([side]) => !on?.size || on.has(side))
    .map(([, s]) => bones?.['Bip01 ' + s + ' Hand']?.getWorldPosition(new T.Vector3())).filter(Boolean);
  return at.length ? at : [actor.hand(new T.Vector3())];
}
/** hidden by their own back, by somebody or by the set */
const covered = (solid, pos, owner, hand, people) => through(owner, hand, pos, .1)
  || people.some(other => other !== owner && through(other, hand, pos, .16)) || solid.ray(hand, pos, .2) < hand.distanceTo(pos) - .12;
/** down to the hand, or to the waist if it hangs lower */
const waistHigh = (hand, eye) => hand.clone().setY(Math.max(hand.y, eye.y - .7));

/** Does this camera lose what one of `doers` is doing: their face, or their hands (under the frame, or behind
 *  them)? -> who, or ''. */
export function actionLost(set, cam, doers, hide = [], inner = .95) {
  const there = Object.entries(set.actors).filter(([name, actor]) => actor.root.visible && !hide.includes(name)).map(([, a]) => a);
  return doers.find(name => {
    const actor = set.actors[name];
    if (!actor?.root.visible || hide.includes(name)) return true;
    const eye = actor.head(new T.Vector3()), out = (p, x, y) => { const s = inFrame(cam, p); return s.z <= 0 || Math.abs(s.x) > x || Math.abs(s.y) > y; };
    // (`inner`: a new picture leaves room for the push-in and for what has not moved yet)
    if (out(eye, inner, inner) || forward(actor.root.rotation.y).dot(flat(cam.pos.clone().sub(eye))) < -.25) return true;
    const hands = handsOf(actor);
    return hands.some(hand => out(waistHigh(hand, eye), inner + .02, inner + .04)) || hands.every(hand => covered(set.solid ?? OPEN, cam.pos, actor, hand, there));
  }) ?? '';
}

/** Waist up: the one speaking, whoever acts or answers with them, and all their hands. */
function doing(ctx, people, down = []) {
  const [who, other] = people;
  const eyes = people.map(a => a.head(new T.Vector3()));
  const hands = people.flatMap((a, i) => handsOf(a).map(hand => ({owner:a, hand, low:waistHigh(hand, eyes[i])})));
  // somebody about to sit or kneel is still standing when the picture is chosen: room below for where they end up
  const points = [...eyes, ...hands.map(h => h.low), ...people.flatMap((a, i) => down.includes(a.name) ? [eyes[i].clone().setY(eyes[i].y - .65)] : [])];
  const box = new T.Box3().setFromPoints(points);
  box.max.y += .26;
  box.min.y -= .07;
  const middle = box.getCenter(new T.Vector3());
  const along = other ? flat(eyes[1].clone().sub(eyes[0])) : forward(who.root.rotation.y);
  const side = other ? ctx.side.clone().addScaledVector(along, -ctx.side.dot(along)) : new T.Vector3().crossVectors(UP, along);
  if (side.lengthSq() < .05) side.crossVectors(UP, along);
  side.normalize();
  const wide = Math.max(...points.map(p => Math.hypot(p.x - middle.x, p.z - middle.z))) * 2;
  const high = Math.max(1.05, box.max.y - box.min.y, (wide + .5) / ASPECT);
  // where each head goes on round to (cast.js): the face has to be seen there too
  const gazes = people.map((a, i) => {
    const gaze = a.staged?.look?.(a), yaw = a.root.rotation.y;
    const off = gaze ? Math.atan2(gaze.x - eyes[i].x, gaze.z - eyes[i].z) - yaw : 0;
    return forward(yaw + T.MathUtils.clamp(Math.atan2(Math.sin(off), Math.cos(off)), -1.7, 1.7));
  });
  const candidates = [];
  // a small room (the wheelhouse) has no 2.8 m to stand back: there the lens is wider
  for (const [lens, extra] of [[24, 0], [34, 1], [46, 2.5]]) for (const [crop, cost] of [[1, 0], [1.2, .6], [.92, 1], [1.5, 1.8]]) for (const sign of [1, -1]) for (const angle of other ? [0, .35, -.35, .65, -.65, .95, -.95, 1.2, -1.2] : [.75, .5, 1, 1.25, 1.45, .25, 1.75]) {
    // two: round from side on. One: round from the front of them, either way
    const dir = other ? side.clone().multiplyScalar(Math.cos(angle) * sign).addScaledVector(along, Math.sin(angle))
      : along.clone().multiplyScalar(Math.cos(angle)).addScaledVector(side, Math.sin(angle) * sign);
    const d = away(high * crop, lens);
    const pos = middle.clone().addScaledVector(dir, d).addScaledVector(UP, .14);
    const cam = {pos, target:middle.clone(), fov:lens, cost:extra + cost + (dir.dot(ctx.side) < 0 ? 3 : 0) + Math.abs(angle) * (other ? .8 : .3)};
    if (points.some(p => { const s = inFrame(cam, p); return s.z <= 0 || Math.abs(s.x) > .82 || Math.abs(s.y) > .9; })) cam.cost += 10;
    people.forEach((a, i) => {
      const toward = forward(a.root.rotation.y).dot(flat(pos.clone().sub(eyes[i])));
      if (toward < -.2 || gazes[i].dot(flat(pos.clone().sub(eyes[i]))) < -.15) cam.cost += 20; else if (toward < .1) cam.cost += 1.5;
      if (other && overFace(cam, a, people[1 - i]) > OVER_FACE) cam.cost += 15;
    });
    for (const a of people) {
      const theirs = hands.filter(h => h.owner === a), hidden = theirs.filter(h => covered(ctx.solid, pos, a, h.hand, ctx.people)).length;
      cam.cost += hidden === theirs.length ? 14 : hidden * 2;
    }
    // nothing near the lens over a fifth of the frame (the same measure camera.js refuses a picture by)
    if (nearCover(ctx.solid, cam, ctx.people.filter(a => a !== who), pos.distanceTo(eyes[0])) > MOST * 1.1) cam.cost += 20;
    candidates.push(cam);
  }
  const cam = best(ctx, candidates, {points:eyes, own:people, limit:.55}, {all:true});
  return {...cam, doing:true, subject:eyes[0], points:eyes, keep:people, hide:cam.blockers.filter(a => !people.includes(a)), track:() => who.head(new T.Vector3())};
}

/**
 * The camera for one staging note.
 *   set: {data, actors, props, anchor, solid, lineSide}
 *   req: {kind, on, second, people, cast, speaker, scene, signature}
 * -> {pos, target, fov, kind, on, subject, points, front, bad, hide, keep, track?, move?, roll?, aperture}
 */
export function frameShot(set, req) {
  const {kind, on, second, people = [], cast = [], speaker = '', scene = '', signature} = req;
  const actor = who => set.actors[who]?.root.visible ? set.actors[who] : null;
  const present = cast.map(actor).filter(Boolean);
  const solid = set.solid ?? OPEN;
  const lamps = (set.data.practicals ?? []).filter(x => x.light).map(x => x.light.getWorldPosition(new T.Vector3()));
  const ctx = {solid, people:present, lamps};
  ctx.side = lineSide(set, ctx, scene);
  const acting = people.map(p => actor(castId(p.who))).filter(Boolean);
  const first = set.anchor(Object.keys(set.data.anchors)[0]).p;
  const centre = present.length ? present.reduce((sum, a) => sum.add(a.head(new T.Vector3())), new T.Vector3()).divideScalar(present.length)
    : first.clone().setY(solid.floor + 1.3);
  const far = kind === 'long';
  const done = (cam, made = kind, subject = on) => {
    // camera.js draws these at .4 of the number: a wall two metres behind a speaker goes clearly soft
    const aperture = {cu:1.7, tight:.9, choose:.9, ots:1.8, profile:1.9, insert:1, medium:2, two:2}[made] ?? 0;
    const front = flat(cam.pos.clone().sub(cam.subject));
    const hide = [...(cam.hide ?? []), ...(cam.keep ? [] : cam.blockers ?? [])];
    // sharp on the speaker's eye; a two-shot in profile has both faces at about that distance
    const eye = made === 'two' && actor(speaker) && cam.keep?.includes(actor(speaker)) ? actor(speaker).head(new T.Vector3()) : cam.subject;
    return {...cam, kind:made, on:subject, aperture, front, focus:cam.pos.distanceTo(eye),
      hide:[...new Set(hide)].map(a => a.name), keep:(cam.keep ?? []).map(a => a.name),
      look:['cu', 'tight', 'choose', 'ots', 'profile'].includes(made) ? cam.subject.clone() : null};
  };

  if (kind === 'about' && actor(on)) {
    const who = actor(on);
    const from = [second, 'mara'].map(actor).find(a => a && a !== who) ?? present.find(a => a !== who) ?? null;
    return done(about(ctx, who, from, set.props?.mark('lamp', new T.Vector3())), req.choosing ? 'choose' : 'profile');
  }

  if (kind === 'doing' && actor(on)) {
    const both = [actor(on), actor(second)].filter(Boolean);
    return done(doing(ctx, both, req.down), both.length > 1 ? 'two' : 'medium', on);
  }

  let person = isPerson(on) ? actor(on) : null;
  if (isPerson(on) && !person) person = actor(speaker) ?? actor('mara') ?? present[0] ?? null;
  const partnerOf = who => {
    const named = [second, ...people.map(p => castId(p.who)), speaker, ...people.map(p => castId(p.look ?? '')), ...cast];
    return named.map(actor).find(a => a && a !== who) ?? null;
  };

  if (kind === 'pov') {
    const inMemory = set.name === 'memory';
    const viewer = acting.find(a => a.name !== on) ?? (inMemory ? actor('oda') : null) ?? (actor('mara')?.name !== on ? actor('mara') : present.find(a => a.name !== on));
    let at = person && person !== viewer ? person.head(new T.Vector3()) : findThing(set, on, people)?.at;
    if (!at) {
      const look = people[0]?.look;
      at = (look && findThing(set, look, people)?.at) || (viewer ? viewer.head(new T.Vector3()).addScaledVector(forward(viewer.root.rotation.y), 2) : centre);
    }
    return done(eyes(ctx, viewer, at, {lens:person && person !== viewer ? 17 : 40}));
  }
  if (kind === 'underwater') {
    const who = person ?? actor('mara') ?? present[0];
    const eye = who ? who.head(new T.Vector3()) : centre;
    const cam = best(ctx, [0, .8, -.8, 1.8, -1.8, Math.PI].flatMap(angle => [2.6, 1.8].map(reach => ({
      pos:eye.clone().addScaledVector(forward(who?.root.rotation.y ?? 0).applyAxisAngle(UP, angle), reach).setY(solid.floor + .14),
      target:eye.clone(), fov:17}))), {points:[eye], own:present});
    return done({...cam, subject:eye, points:[eye], keep:present, roll:.11}, kind, who?.name ?? on);
  }
  if (kind === 'crane' || kind === 'dawn') {
    const look = people.map(p => p.look).find(name => name && !isPerson(castId(name)));
    const seen = (look && findThing(set, look, people)) ?? findThing(set, on, people);
    return done(crane(ctx, centre, present, seen?.at), kind);
  }

  if (person) {
    const partner = partnerOf(person);
    if (kind === 'lamplit') { // no lamp to be had: a close picture without the mark, which camera.js passes over
      const cam = lamplit(ctx, person, flames(set));
      if (cam) return {...done(cam, 'profile', person.name), stage:'lamp'};
    }
    if (kind === 'two' && partner) {
      const both = [person, actor(second) ?? partner];
      return done(group(ctx, both[0] === both[1] ? [person, partner] : both), 'two', person.name);
    }
    if (kind === 'ots') return partner ? done(shoulder(ctx, person, partner), 'ots', person.name) : done(face(ctx, person, null, 'cu'), 'cu', person.name);
    if (kind === 'wide' || kind === 'long') {
      return done(wide(ctx, person.head(new T.Vector3()).lerp(centre, .5), present, {high:far ? 5.5 : 2.8, lens:far ? 30 : 38, signature}), kind, person.name);
    }
    if (kind === 'low') {
      const eye = person.head(new T.Vector3());
      const toward = partner ? flat(partner.head(new T.Vector3()).sub(eye)) : forward(person.root.rotation.y);
      const cam = best(ctx, [.6, -.6, .3, -.3, 1, -1, 1.4, -1.4].flatMap(angle => [1.35, 1.05].map(high => {
        const fov = 17, pos = eye.clone().addScaledVector(toward.clone().applyAxisAngle(UP, angle), away(high, fov));
        pos.y = solid.floor + .32;
        return {pos, target:eye.clone().addScaledVector(UP, -.22), fov};
      })), {points:[eye], own:[person]});
      return done({...cam, subject:eye, points:[eye], track:() => person.head(new T.Vector3())}, 'low', person.name);
    }
    const style = FACES[kind] ? kind : 'cu';
    // a shot said to be on one of two who are talking, too close together to part, holds them both
    return done(face(ctx, person, partner, style), style, person.name);
  }

  // ---- a thing, or a place ----
  if (on === 'hands') {
    const holders = acting.length ? acting : present.slice(0, 1);
    if (holders.length) {
      const hands = () => holders.map(a => a.hand(new T.Vector3()));
      const mid = () => hands().reduce((sum, p) => sum.add(p), new T.Vector3()).divideScalar(holders.length);
      const span = hands().reduce((most, p) => Math.max(most, p.distanceTo(mid())), 0);
      const thing = {at:mid(), track:mid, yaw:holders[0].root.rotation.y + .9};
      return done(insert(ctx, thing, .3, {high:T.MathUtils.clamp(span * 2.2 + .3, .36, .95), holders, heights:[.55, .3, .85]}), 'insert');
    }
  }
  let thing = on ? findThing(set, on, people) : null;
  if (kind === 'wide' || kind === 'long') {
    const focus = thing ? thing.at.clone().lerp(centre, .45) : centre;
    const size = Math.min(2, sizeOf(on));
    return done(wide(ctx, focus, present, {high:far ? 5.5 : Math.max(2.8, size * 1.8), lens:far ? 30 : 38, signature}), kind);
  }
  if (thing) {
    if (kind === 'two' && present.length) {
      const both = acting.length > 1 ? acting.slice(0, 2) : present.slice(0, 2);
      return done(group(ctx, both, [thing.at]), 'two');
    }
    if (kind === 'medium') return done(insert(ctx, thing, sizeOf(on), {high:Math.max(1.2, sizeOf(on) * 2.4), lens:28, holders:acting, heights:[.2, .4, .05]}), 'medium');
    return done(insert(ctx, thing, sizeOf(on), {low:kind === 'low', holders:thing.holder ? [thing.holder] : []}), kind === 'low' ? 'low' : 'insert');
  }
  if (on === 'boots' || kind === 'low' && !acting.length) {
    const who = actor('mara') ?? present[0];
    if (who) {
      const feet = {at:who.root.position.clone().add(new T.Vector3(0, .12, 0)), yaw:who.root.rotation.y};
      return done(insert(ctx, feet, .5, {low:true, holders:[who]}), 'low');
    }
  }
  // the set has no such thing: watch whoever the note gives it to, hands and all
  const who = acting[0] ?? actor(speaker) ?? actor('mara') ?? present[0];
  if (who) {
    if (kind === 'two' && present.length > 1) return done(group(ctx, [who, partnerOf(who)]), 'two', who.name);
    return done(face(ctx, who, partnerOf(who), 'medium'), 'medium', who.name);
  }
  return done(wide(ctx, centre, present, {signature}), 'wide', on);
}

/** A picture nobody should be shown while a line is said: a body cut off under its head, or backs and no face.
 *  -> '' or what is wrong. `hide`: who the shot takes out. */
export function backsOnly(set, cam, hide = []) {
  let face = false, back = false;
  for (const [name, actor] of Object.entries(set.actors)) {
    if (!actor.root.visible || hide.includes(name)) continue;
    const eye = actor.head(new T.Vector3());
    const inside = (p, x, y) => { const s = inFrame(cam, p); return s.z > 0 && Math.abs(s.x) < x && Math.abs(s.y) < y; };
    const head = inside(eye, 1.05, 1.02), torso = [.45, .75].some(drop => inside(eye.clone().setY(eye.y - drop), .85, .85));
    if (!head && torso) return 'a body without its head';
    const yaw = actor.root.rotation.y, dx = cam.pos.x - eye.x, dz = cam.pos.z - eye.z;
    const front = (Math.sin(yaw) * dx + Math.cos(yaw) * dz) / (Math.hypot(dx, dz) || 1) > -.35;
    if (head && front && .25 / (2 * eye.distanceTo(cam.pos) * tan(cam.fov)) > .045) face = true;
    else if ((head || torso) && !front) back = true;
  }
  return back && !face ? 'only a back' : '';
}
