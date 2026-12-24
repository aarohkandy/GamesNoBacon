// What a body does for each kind of action (words.js says which). Hands are placed every frame on real
// things: a wheel's rim, another person's shoulder, a paper's two edges. Everything is in world metres,
// measured from the person's own joints, so it follows them when they breathe, turn, sit or kneel.
//   createBusiness(actor, {set, others, shared}) -> {run(name, args, words), update(dt), clear(), busy, gaze}
import * as T from 'three';
import { propOf } from './words.js';
import { take, put, drape } from './held.js';
import { createJob } from './jobs.js';

const {Vector3:V3, Quaternion:Qt, Matrix4:M4, Euler} = T;
const UP = new V3(0, 1, 0);
const v = () => new V3();
const smooth = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const flatDistance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Wheels the sets have built, by the set group's name, until the sets publish them as anchors.
// c centre, n the side a person stands on, r radius.
const WHEELS = {
  'Wheelhouse':{c:[0, 1.02, -.92], n:[0, 0, 1], r:.36},
  'Low Bell sea gate':{c:[0, 1.12, -.9], n:[0, 0, 1], r:.56},
  'Sump':{c:[-1.72, 1.08, -1.12], n:[0, 0, 1], r:.2}, // the red wheel with the order on its rail (sets/sump-stage.js)
};
// words for things -> anchor names a set may have
/** @type {[RegExp, string[]][]} */
const THINGS = [
  [/desk|table|console|chair|bill|drawer/, ['table', 'drawer']], [/valve|wheel/, ['valve', 'redwheel', 'wheel']],
  [/radio|dial|telephone|sorter/, ['radio']], [/board|jacks|switch|plug/, ['board', 'jacks', 'switch']],
  [/window|glass/, ['window']], [/gauge|mug/, ['gauge', 'mug']], [/engine|flywheel|throttle/, ['engine', 'throttle']],
  [/bag\b|bag$/, ['bag']], [/bell/, ['bell']], [/rope|line/, ['rope', 'bollard']], [/door|shutter/, ['door', 'shutter']],
  [/step|stairs/, ['step', 'stairs']], [/tag/, ['tag']], [/poster|newspaper|wall/, ['poster', 'news']], [/bench/, ['bench']],
];

export function sceneGroup(root) {
  return root.parent?.children.find(o => o.name && WHEELS[o.name]) ?? null;
}

// no two people carry their hands alike: what is done out in front of the body is done a little higher or
// lower, further in or out, by each one in the picture (hands on somebody or on the set are not moved)
const HABITS = [[0, 0, 0, 0], [-.15, 0, .03, -.12], [.12, -.05, -.02, .14], [0, .14, .04, -.07]]; // [left higher, right higher, wider, a thing held higher]

export function createBusiness(actor, {set = null, others = [], shared, from = 0}) {
  const habit = HABITS[Math.max(0, others.indexOf(actor)) % HABITS.length];
  const root = actor.root, person = actor.person;
  const things = [], ticks = [], held = new Set(), on = new Set(), aims = {};
  const f = v(), r = v(), a = v(), b = v(), c = v(), d = v(), q = new Qt(), q2 = new Qt(), m = new M4();
  let t = from;
  // 'word@1.5' waits that long before the hands move; 'word@1.5-3.5' also takes them back
  let after = 0, until = Infinity;
  const self = {actor, busy:false, gaze:null, stand:null, clip:null};

  // the ear the camera sees: in the tower it stands on their right, elsewhere on their left
  const earSide = set?.name === 'tower' ? 'right' : 'left';
  const p0 = v();
  const axes = () => {
    const yaw = root.rotation.y;
    f.set(Math.sin(yaw), 0, Math.cos(yaw));
    r.set(-Math.cos(yaw), 0, Math.sin(yaw));
  };
  /** a joint of mine, moved right / up / forward */
  const plain = (name, right, up, ahead, out = v()) => {
    joint(actor, name, out);
    return out.addScaledVector(r, right).addScaledVector(UP, up).addScaledVector(f, ahead);
  };
  const at = (name, right, up, ahead, out) => ahead > .19 ?
    plain(name, right + Math.sign(right) * habit[2], up + habit[right < 0 ? 0 : 1], ahead, out) : plain(name, right, up, ahead, out);
  /** where a joint of anybody's is as they now stand (stance.js moves them after the kit has posed them) */
  function joint(who, name, out) {
    const bone = who.person.bones?.['Bip01 ' + name];
    return bone ? bone.getWorldPosition(out) : who.person.joint(name, out);
  }
  const dir = (right, up, ahead, out = v()) => out.set(0, 0, 0).addScaledVector(r, right).addScaledVector(UP, up).addScaledVector(f, ahead).normalize();

  /** A hand. `fill(target)` is run every frame: set position, along (fingers), palm (faces the thing), curl. */
  function hand(side, fill) {
    const target = aims[side] ??= {position:v(), along:v(), palm:v(), curl:.3};
    const begins = after, ends = until;
    const drive = () => {
      if (t < begins || t > ends || fill(target) === false) { person.reach(side, null); on.delete(side); }
      else { person.reach(side, target, 1); on.add(side); }
    };
    ticks.push(drive);
    held.add(side);
    drive();
    return target;
  }
  const aim = (target, position, along, palm, curl) => {
    target.position.copy(position);
    target.along.copy(along);
    target.palm.copy(palm);
    target.curl = curl;
  };

  function prop(kind) {
    const thing = take(root, kind);
    things.push(thing);
    return thing;
  }
  /** put a prop in the world, whatever it hangs from */
  function lay(object, position, rotation) {
    root.updateMatrixWorld(true);
    m.copy(root.matrixWorld).invert();
    object.position.copy(position).applyMatrix4(m);
    object.quaternion.copy(q2.setFromRotationMatrix(m)).multiply(rotation);
  }
  const upright = (yaw = root.rotation.y, tilt = 0, roll = 0) => q.setFromEuler(new Euler(tilt, yaw, roll, 'YXZ'));
  /** the handset's cord, from `from` (world) on to the set's telephone, never through the body */
  function cord(s, from, out) {
    const flex = prop('flex'), pts = Array.from({length:25}, v), P = [v(), v(), v(), v()], off = v();
    const names = set?.data?.anchors, phone = names?.phone ? 'phone' : names?.radio ? 'radio' : '';
    const end = phone ? set.anchor(phone).p.clone() : null;
    // a wall telephone's cord comes out of the bottom of its box, not the middle of its dial
    if (end && end.y - (set.floor ?? 0) > .95) end.y -= .18;
    ticks.push(() => {
      from(P[0]);
      P[1].copy(P[0]).addScaledVector(out(), .08).addScaledVector(UP, -.22).addScaledVector(r, s * .12).addScaledVector(f, .03);
      off.copy(end ?? root.position).sub(root.position).setY(0);
      // to the set if it is on this side or in front; else down to the floor beside them and away
      if (end && off.length() < 2.6 && (off.dot(r) * s > -.15 || off.dot(f) > .4)) {
        P[3].copy(end);
        P[2].copy(end).addScaledVector(UP, .3);
      } else {
        joint(actor, 'Pelvis', P[2]).addScaledVector(r, s * .34).addScaledVector(f, .04);
        P[3].copy(P[2]).addScaledVector(r, s * .06).addScaledVector(f, -.25).setY(set?.floor ?? root.position.y);
      }
      const top = joint(actor, 'Head', off).y - .08;
      pts.forEach((p, i) => {
        const k = i / 24, m = 1 - k;
        p.set(0, 0, 0).addScaledVector(P[0], m * m * m).addScaledVector(P[1], 3 * m * m * k).addScaledVector(P[2], 3 * m * k * k).addScaledVector(P[3], k * k * k);
        if (i < 2 || p.y > top) return;
        const dx = p.x - root.position.x, dz = p.z - root.position.z, near = Math.hypot(dx, dz);
        if (near >= .27) return;
        const wx = near > .03 ? dx / near : r.x * s, wz = near > .03 ? dz / near : r.z * s;
        p.x = root.position.x + wx * .27;
        p.z = root.position.z + wz * .27;
      });
      // no corner where it was pushed out: a cord only curves
      for (let pass = 0; pass < 6; pass++) for (let i = 2; i < 24; i++) pts[i].multiplyScalar(2).add(pts[i - 1]).add(pts[i + 1]).multiplyScalar(.25);
      root.updateMatrixWorld(true);
      for (const p of pts) root.worldToLocal(p);
      drape(flex, pts);
    });
    ticks.at(-1)();
  }
  /** hanging from a fist: plumb, whatever the wrist does */
  const hang = (thing, side) => ticks.push(() => {
    joint(actor, side === 'left' ? 'L Finger11' : 'R Finger11', c);
    lay(thing.object, c, upright());
  });
  /** in a fist, the fingers closed round it (the kit moves it with the hand) */
  function grip(thing, side, how = thing.grip) {
    if (thing.hangs) { person.hold(new T.Object3D(), side, how); hang(thing, side); }
    else person.hold(thing.object, side, how);
    held.add(side);
  }

  // ---------------------------------------------------------------- where to stand
  const bounds = set?.data?.walk?.polygon;
  const inside = p => !bounds || bounds.reduce((odd, [ax, az], i) => {
    const [bx, bz] = bounds[(i + bounds.length - 1) % bounds.length];
    return (az > p.z) !== (bz > p.z) && p.x < (bx - ax) * (p.z - az) / (bz - az) + ax ? !odd : odd;
  }, false);
  function standAt(position, yaw) {
    root.position.copy(position);
    root.rotation.y = yaw;
    root.updateMatrixWorld(true);
    self.stand = {p:root.position.clone(), yaw};
    axes();
  }
  const face = point => Math.atan2(point.x - root.position.x, point.z - root.position.z);
  /** step to `gap` metres from a point and turn to it */
  function approach(point, gap, turn = true) {
    a.set(root.position.x - point.x, 0, root.position.z - point.z);
    const far = a.length();
    if (far < .01) a.set(-f.x, 0, -f.z); else a.divideScalar(far);
    b.copy(point).addScaledVector(a, gap).setY(root.position.y);
    standAt(b, turn ? Math.atan2(-a.x, -a.z) : root.rotation.y);
  }
  /** face the thing, and step up to it only if it is out of reach */
  const toward = (point, gap, far) => flatDistance(point, root.position) > far ? approach(point, gap) : standAt(root.position.clone(), face(point));
  const partner = () => others.filter(o => o !== actor).sort((x, y) =>
    flatDistance(x.root.position, root.position) - flatDistance(y.root.position, root.position))[0] ?? null;
  const theirs = (other, name, out = v()) => joint(other, name, out);
  /** a real touch: apart.js keeps two chests apart unless both are marked */
  const touching = other => { actor.touching = true; other.touching = true; };
  /** close to someone, facing them; they turn to me */
  function meet(other, gap) {
    approach(other.root.position, gap);
    const back = other.root.rotation, want = Math.atan2(root.position.x - other.root.position.x, root.position.z - other.root.position.z);
    if (!shared.turned?.has(other)) back.y = want;
    other.root.updateMatrixWorld(true);
    (shared.turned ??= new Set()).add(actor);
  }
  /** an anchor the words name, if the set has one and it is within `reach` metres */
  function anchorFor(words, reach = 2.2) {
    const names = set?.data?.anchors;
    if (!names) return null;
    const wanted = [...Object.keys(names).filter(n => !['mara', 'sil', 'teo', 'ines', 'oda', 'start', 'eye'].includes(n) && words.includes(n)),
      ...THINGS.filter(([re]) => re.test(words)).flatMap(x => x[1])];
    for (const name of wanted) {
      if (!names[name]) continue;
      const p = set.anchor(name).p;
      if (flatDistance(p, root.position) <= reach) return {name, p};
    }
    return null;
  }
  function wheel() {
    const group = sceneGroup(root), own = set?.data?.anchors?.valve ?? set?.data?.anchors?.redwheel;
    const spec = own?.r ? {c:own.p, n:own.n ?? [0, 0, 1], r:own.r} : WHEELS[group?.name];
    if (!spec) return null;
    const centre = new V3(...spec.c), normal = new V3(...spec.n);
    // the sea gate's wheel turns: the hands go round with it and take a new hold
    const turning = group.children.find(o => o.isGroup && o.position.distanceTo(centre) < .02);
    const from = turning?.rotation.z ?? 0;
    const across = new V3().crossVectors(UP, normal).normalize();
    const turned = () => turning ? ((turning.rotation.z - from) % .6 + .9) % .6 - .3 : 0;
    return {centre, normal, across, r:spec.r, turned,
      /** hand on the rim at angle `deg` (0 = to the right, 90 = top) */
      grasp(side, deg, extra = () => true) {
        const tangent = v(), spot = v(), palm = v();
        return hand(side, target => {
          if (extra() === false) return false;
          const angle = deg * Math.PI / 180 + turned();
          spot.copy(centre).addScaledVector(across, Math.cos(angle) * spec.r).addScaledVector(UP, Math.sin(angle) * spec.r).addScaledVector(normal, .03);
          tangent.copy(across).multiplyScalar(-Math.sin(angle)).addScaledVector(UP, Math.cos(angle));
          if (tangent.y < 0) tangent.negate();
          palm.copy(normal).negate().addScaledVector(tangent.clone().cross(normal).normalize(), .1);
          aim(target, spot, tangent, palm, .8);
        });
      },
      /** stand before it, `aside` metres along the rim, turned in toward the hub */
      stand(aside, back = .44) {
        const p = centre.clone().addScaledVector(across, aside).addScaledVector(normal, back).setY(set?.floor ?? 0);
        standAt(p, Math.atan2(-normal.x, -normal.z) + Math.atan2(aside, back) * .5);
      }};
  }

  // ---------------------------------------------------------------- common shapes
  /** both hands on the two edges of something held before the chest */
  function between(thing, spot, {tilt = 0, palmUp = .25, curl = .28, spread = 0, along = null} = {}) {
    const centre = v(), edge = v(), way = v(), palm = v();
    ticks.push(() => { spot(centre); lay(thing.object, centre, upright(root.rotation.y, tilt)); });
    const half = Math.max(.04, thing.half[0]) + spread;
    for (const [side, s] of /** @type {[string, number][]} */ ([['right', 1], ['left', -1]])) hand(side, target => {
      spot(centre);
      edge.copy(centre).addScaledVector(r, s * half);
      if (thing.hangs) edge.y -= .16;
      if (along) way.copy(along(s)); else dir(-s * .25, .45, .85, way);
      dir(-s, palmUp, 0, palm);
      aim(target, edge, way, palm, curl);
    });
    spot(centre);
    lay(thing.object, centre, upright(root.rotation.y, tilt));
    return centre;
  }
  /** one hand carries a thing out in front */
  function present(side, kind, place = [.16, .02, .3]) {
    const s = side === 'right' ? 1 : -1, thing = prop(kind), spot = v();
    hand(side, target => {
      at('Spine1', s * place[0], place[1], place[2], spot);
      aim(target, spot, dir(-s * .15, thing.hangs ? 0 : .05, 1, d), thing.hangs ? dir(-s, 0, 0, a) : UP, thing.hangs ? .85 : .3);
    });
    grip(thing, side);
    return thing;
  }
  /** @param {any} side @param {any} spot
   *  @param {{along?:any, palm?:any, curl?:number|number[], within?:number}} [how] */
  const touch = (side, spot, {along, palm, curl = .15, within = 0} = {}) => {
    const p = v(), w = v(), n = v(), shoulder = v();
    let near = true;
    return hand(side, target => {
      spot(p);
      // a hand that cannot get there does not hang in the air short of it
      // (and does not flicker at the edge of the reach: it comes back only well inside it)
      if (within) near = joint(actor, side === 'right' ? 'R UpperArm' : 'L UpperArm', shoulder).distanceTo(p) < within - (near ? 0 : .07);
      if (!near) return false;
      w.copy(along ? along() : dir(0, -.2, 1, d));
      n.copy(palm ? palm() : d.set(0, -1, 0));
      aim(target, p, w, n, curl);
    });
  };
  const play = clip => { actor.play(clip); self.busy = true; self.clip = clip; };
  /** my side of a table's middle */
  const near = (point, by = .16) => point.clone().addScaledVector(a.set(root.position.x - point.x, 0, root.position.z - point.z).normalize(), by);
  const stoop = point => { if (point.y - (set?.floor ?? 0) < 1.02) play('work_table'); };
  const lookAt = fill => { const point = v(); self.gaze = () => fill(point) ?? point; };
  const between2 = (other, up, out) => out.copy(theirs(other, 'Spine2', a)).add(joint(actor, 'Spine2', b)).multiplyScalar(.5).addScaledVector(UP, up);

  // ---------------------------------------------------------------- the businesses
  const lantern = () => shared.lantern;
  /** the one lantern two people have their hands on */
  // a thing is a child of whoever it is made on and is hidden with them: `holder` is who ends up with it
  function sharedThing(kind, other, up, holder) {
    if (shared.thing) return shared.thing;
    const thing = (holder?.prop ?? prop)(kind), spot = out => between2(other, up + (thing.hangs ? .14 : 0), out);
    ticks.push(() => { spot(c); lay(thing.object, c.clone(), upright()); });
    shared.thing = {thing, spot};
    if (kind === 'lantern') shared.lantern = thing;
    return shared.thing;
  }
  const B = {
    give({kind, also}, words) {
      const other = partner(), what = kind ?? propOf(words) ?? 'paper';
      if (other) { meet(other, what === 'lantern' ? .72 : .68); touching(other); }
      if (what === 'lantern') {
        // held out by its ring toward him, the tag in the other hand
        const thing = present('right', 'lantern', [.1, .1, .4]);
        shared.lantern = thing;
        if (also) present('left', also, [.16, -.02, .3]);
        lookAt(p => other ? other.head(p) : at('Spine2', 0, 0, .5, p));
        return;
      }
      if (!other) { present('right', what); return; }
      const {thing, spot} = sharedThing(what, other, -.1);
      const half = thing.hangs ? .04 : thing.half[2], p = v();
      hand('right', target => {
        spot(p);
        if (thing.hangs) p.y -= .02;
        p.addScaledVector(f, -half * .8);
        aim(target, p, dir(0, 0, 1, d), UP, thing.hangs ? .8 : .3);
      });
      lookAt(out => other.head(out));
    },
    receive({kind, two}, words) {
      const other = partner(), what = kind ?? shared.thing?.thing.kind ?? propOf(words) ?? 'paper';
      if (!other) { B.hold({kind:what, two}, words); return; }
      meet(other, two ? .6 : .68);
      touching(other);
      const {thing, spot} = sharedThing(what, other, -.08);
      const p = v(), n = v();
      if (two) for (const [side, s] of /** @type {[string, number][]} */ ([['right', 1], ['left', -1]])) hand(side, target => {
        spot(p);
        if (thing.hangs) p.y -= .17;
        p.addScaledVector(r, s * (thing.half[0] + .005)).addScaledVector(f, -.02);
        aim(target, p, dir(0, .1, 1, d), dir(-s, 0, .2, n), .42);
      });
      else hand('right', target => {
        spot(p);
        p.addScaledVector(f, -thing.half[2] * .7);
        p.y -= .012;
        aim(target, p, dir(0, 0, 1, d), UP, .35);
      });
      lookAt(out => spot(out));
    },
    /** my hands over theirs on the thing between us */
    guide() {
      const other = partner();
      if (!other) return;
      meet(other, .6);
      touching(other);
      // his to keep: she only lays her hands over his
      const {thing, spot} = sharedThing('lantern', other, -.08, shared.hands.get(other));
      const p = v(), n = v();
      for (const [side, s] of /** @type {[string, number][]} */ ([['right', 1], ['left', -1]])) hand(side, target => {
        spot(p);
        if (thing.hangs) p.y -= .1;
        p.addScaledVector(r, s * (thing.half[0] + .012)).addScaledVector(f, -.015);
        aim(target, p, dir(-s * .3, -.1, 1, d), dir(-s, -.2, .15, n), .35);
      });
      lookAt(out => other.head(out));
    },
    touch() {
      const other = partner();
      if (!other) return;
      meet(other, .62);
      touching(other);
      const p = v();
      // their shoulder on my right hand's side
      touch('right', out => {
        theirs(other, 'L UpperArm', p);
        return out.copy(p).addScaledVector(UP, .055).addScaledVector(f, -.02);
      }, {along:() => dir(0, -.15, 1, d), palm:() => d.set(0, -1, 0), curl:.28, within:.6});
      lookAt(out => other.head(out));
    },
    around() {
      const other = partner();
      if (!other) return;
      // side by side, the arm round behind their shoulders
      const side = c.set(Math.cos(other.root.rotation.y), 0, -Math.sin(other.root.rotation.y));
      standAt(other.root.position.clone().addScaledVector(side, .34), other.root.rotation.y);
      touching(other);
      touch('right', out => theirs(other, 'R UpperArm', out).addScaledVector(f, -.04).addScaledVector(UP, .02),
        {along:() => dir(.9, -.3, .1, d), palm:() => dir(-.2, -.6, .7, d), curl:.35, within:.6});
    },
    hug() {
      const other = partner();
      if (!other) return;
      meet(other, .35);
      touching(other);
      for (const [side, s] of /** @type {[string, number][]} */ ([['right', 1], ['left', -1]])) touch(side,
        out => theirs(other, 'Spine2', out).addScaledVector(f, .16).addScaledVector(r, s * .02).addScaledVector(UP, s * .06 - .02),
        {along:() => dir(-s, .1, .15, d), palm:() => dir(0, 0, -1, d), curl:.18});
      lookAt(out => theirs(other, 'R Clavicle', out));
      shared.after = () => shared.hands?.get(other)?.hugBack(actor);
    },
    hugBack(other) {
      if (held.size) return;
      standAt(root.position.clone(), face(other.root.position));
      for (const [side, s] of /** @type {[string, number][]} */ ([['right', 1], ['left', -1]])) touch(side,
        out => theirs(other, 'Spine1', out).addScaledVector(f, .11).addScaledVector(r, s * .05),
        {along:() => dir(-s, .05, .2, d), palm:() => dir(0, 0, -1, d), curl:.2});
      lookAt(out => theirs(other, 'L Clavicle', out));
    },
    clasp() {
      const other = partner();
      if (!other) { B.reachOut({palm:'up'}); return; }
      meet(other, .58);
      touching(other);
      const spot = out => between2(other, -.27, out);
      touch('right', out => spot(out).addScaledVector(UP, .018), {along:() => dir(-.2, -.1, 1, d), palm:() => d.set(0, -1, 0), curl:.5});
      shared.clasp = {other:actor, spot};
      // their hand comes up to meet mine, if they have it free
      shared.after = () => shared.hands?.get(other)?.under(spot);
      lookAt(out => other.head(out));
    },
    /** the hand under the clasp, asked for by the other person */
    under(spot) {
      if (held.has('right') || held.has('left')) return;
      touch('right', out => spot(out).addScaledVector(UP, -.018), {along:() => dir(-.2, .05, 1, d), palm:() => UP, curl:.5});
    },
    grip() {
      const other = partner();
      if (!other) return;
      meet(other, .6);
      touching(other);
      touch('right', out => theirs(other, 'L Forearm', out).lerp(theirs(other, 'L Hand', a), .45).addScaledVector(f, -.03),
        {along:() => dir(-.9, .1, .35, d), palm:() => dir(0, -.1, 1, d), curl:.75, within:.6});
      lookAt(out => other.head(out));
    },
    wrap() {
      const other = partner(), thing = prop('linen');
      if (other) { meet(other, .55); touching(other); }
      const spot = out => other ? theirs(other, 'L Hand', out).add(theirs(other, 'R Hand', a)).multiplyScalar(.5) : at('Spine1', 0, -.1, .35, out);
      between(thing, spot, {spread:-.07, curl:.6, palmUp:.1});
      lookAt(out => spot(out));
    },
    wheel({side = 0, one = null, phone = false}, words) {
      const w = wheel();
      if (phone) B.ear({side:one === 'left' ? 'left' : 'right'});
      if (!w) {
        if (!phone) B.work({}, words);
        return;
      }
      if (side) {                 // two people, a side each
        w.stand(side * Math.max(.31, w.r * .8), .38);
        w.grasp('right', side > 0 ? 2 : 128);
        w.grasp('left', side > 0 ? 52 : 178);
      } else if (phone) {
        w.stand(.1, .42);
        w.grasp('right', 30);
      } else if (one) {
        w.stand(-w.r * .7, .46);
        w.grasp('right', 135);
      } else {
        w.stand(0, .46);
        w.grasp('right', 28);
        w.grasp('left', 152);
      }
      lookAt(out => phone ? at('Head', -.5, -.1, 1.2, out) : out.copy(w.centre).addScaledVector(w.normal, -1.2).addScaledVector(UP, .35));
    },
    /** a hand comes off the wheel and stays drawn back */
    offWheel(args, words) {
      const w = wheel(), away = v(), rim = v();
      if (w) { w.stand(0, .46); w.grasp('left', 152, () => t < .9); }
      hand('right', target => {
        const k = smooth((t - .7) / .9);
        at('Spine2', .14, -.1, .24, away);
        if (w) rim.copy(w.centre).addScaledVector(w.across, w.r * .87).addScaledVector(UP, w.r * .47);
        else at('Spine1', .12, .02, .4, rim);
        aim(target, rim.lerp(away, k), dir(-.3, .5 * k + .2, .8, d), dir(-.3 * k, k * .6, 1 - k, a), .8 - .6 * k);
      });
      lookAt(out => at('R Hand', 0, 0, 0, out));
      void args; void words;
    },
    offerWheel() {
      const w = wheel(), other = partner();
      if (w) standAt(w.centre.clone().addScaledVector(w.across, .62).addScaledVector(w.normal, .42).setY(set?.floor ?? 0),
        Math.atan2(-w.normal.x, -w.normal.z) - .9);
      const p = v();
      touch('left', out => w ? out.copy(w.centre).addScaledVector(w.across, w.r + .05).addScaledVector(w.normal, .05) : at('Spine1', -.2, 0, .35, out),
        {along:() => w ? d.copy(w.centre).sub(joint(actor, 'L UpperArm', p)).normalize() : dir(0, 0, 1, d), palm:() => UP, curl:.12});
      if (other) lookAt(out => other.head(out));
    },
    rest({two = false, high = 0}, words) {
      const found = anchorFor(words, 1.4);
      if (!found) {
        const kind = propOf(words);
        if (kind) B.hold({kind, two}, words); else B.work({}, words);
        return;
      }
      const spot = found.p.clone();
      toward(spot, .46, .6);
      stoop(spot);
      spot.y += high;
      touch('right', out => out.copy(spot).addScaledVector(r, two ? .12 : 0), {palm:() => d.set(0, -1, 0).addScaledVector(f, spot.y > 1.25 ? 1.6 : 0), curl:.3});
      if (two) touch('left', out => out.copy(spot).addScaledVector(r, -.12), {curl:.3});
      lookAt(out => out.copy(spot));
    },
    sit({lap}, words) {
      // on the step, or on what the set offers; the low sit is posed in direct.js (seat)
      const found = anchorFor(words.includes('step') || words.includes('stairs') ? 'step' : words, 3);
      const sat = found && /step|stairs|bench/.test(found.name) ? found : null;
      const floor = set?.floor ?? root.position.y, top = sat ? sat.p.y : floor + .45;
      // lowered until the pelvis is just above the seat; seat.js folds the legs
      const pelvis = person.joint('Pelvis', a).y - root.position.y;
      const spot = sat ? sat.p.clone() : root.position.clone();
      spot.y = top + .1 - pelvis;
      standAt(spot, sat ? set.anchor(sat.name).yaw : root.rotation.y);
      self.legs = {floor, apart:lap ? .09 : .045};
      if (lap) {
        const thing = prop('lantern');
        shared.lantern = thing;
        between(thing, out => at('Pelvis', 0, .34, .3, out), {palmUp:.1, curl:.45, spread:.008,
          along:s => dir(-s * .2, -.15, 1, d)});
        // cradled: the lantern stands in the lap, its ring up
        lookAt(out => at('Pelvis', 0, .15, .34, out));
      } else {
        for (const [side, s] of /** @type {[string, number][]} */ ([['right', 1], ['left', -1]])) touch(side, out => at('Pelvis', s * .13, .05, .28, out),
          {along:() => dir(-s * .3, -.2, 1, d), palm:() => d.set(0, -1, 0), curl:.3});
      }
    },
    kneel({work, at:where, prop:kind}, words) {
      const found = anchorFor(where ?? words, 2.4), by = /by-him|by-her/.test(words) ? partner() : null;
      if (found) approach(found.p, .62);
      else if (by) { meet(by, .55); touching(by); }
      play('kneel');
      if (by) { // a hand on the one who is down, the other on her own knee
        touch('right', out => theirs(by, 'R UpperArm', out).addScaledVector(UP, .04), {along:() => dir(-.2, -.3, 1, d), curl:.3});
        touch('left', out => at('L Calf', 0, .07, .03 + Math.sin(t * .8) * .02, out), {along:() => dir(.2, -.3, 1, d), curl:.35});
        lookAt(out => by.head(out));
        return;
      }
      const spot = found ? found.p.clone() : null;
      const goal = out => spot ? out.copy(spot) : at('Pelvis', 0, -.28, .45, out);
      if (kind) present('right', kind, [.1, -.18, .3]);
      else for (const [side, s] of /** @type {[string, number][]} */ ([['right', 1], ['left', -1]])) touch(side, out => {
        goal(out).addScaledVector(r, s * .13);
        if (work === 'open' && s > 0) out.y += .045 * smooth(Math.sin(t * 1.3) * .8 + .5);
        else out.y += .015;
        return out;
      }, {along:() => dir(-s * .25, -.4, 1, d), curl:work ? .5 : .2});
      lookAt(out => goal(out));
    },
    lean(args, words) {
      const found = anchorFor(words.includes('desk') ? 'table' : words, 1.8);
      if (found && /table|piano/.test(found.name)) {
        approach(found.p, .76);
        stoop(found.p);
        const edge = near(found.p, .32);
        for (const [side, s] of /** @type {[string, number][]} */ ([['right', 1], ['left', -1]])) touch(side, out => out.copy(edge).addScaledVector(r, s * .22),
          {along:() => dir(0, -.1, 1, d), curl:.1});
      } else play(found && /rail|rope|bollard/.test(found.name) ? 'lean_rail' : 'wait_1');
    },
    walk({dist = 1, speed = 1, away = false, prop:kind}, words) {
      if (kind) B.ear({});
      const other = partner(), from = root.position.clone();
      if (away && other) standAt(from, face(other.root.position) + Math.PI);
      // the way ahead, or failing that to one side or the other: never through anybody, never off the floor
      const yaw = root.rotation.y, clear = to => others.every(o => {
        if (o === actor) return true;
        const x = to.x - from.x, z = to.z - from.z, ox = o.root.position.x - from.x, oz = o.root.position.z - from.z;
        const k = Math.max(0, Math.min(1, (ox * x + oz * z) / (x * x + z * z || 1)));
        return Math.hypot(ox - x * k, oz - z * k) >= .7;
      });
      let goal = null;
      for (const turn of [0, .8, -.8, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
        const way = v().set(Math.sin(yaw + turn), 0, Math.cos(yaw + turn));
        let far = dist;
        while (far > .2 && !inside(c.copy(from).addScaledVector(way, far))) far -= .2;
        if (far > .2 && clear(c.copy(from).addScaledVector(way, far))) { goal = from.clone().addScaledVector(way, far); break; }
      }
      if (!goal) { self.needsJob = true; return; }
      // the feet plant: the kit's own walk, begun once the shot is on screen
      self.walk = {to:goal, speed:1.15 * speed, started:false};
      self.busy = true;
      void words;
    },
    frame() {
      const found = anchorFor('door', 2);
      if (found) {
        // one hand on the post beside him, in the doorway
        const post = found.p.clone().addScaledVector(r, .5).setY(root.position.y + 1.32);
        standAt(post.clone().addScaledVector(r, -.42).addScaledVector(f, -.1).setY(root.position.y), root.rotation.y);
        touch('right', out => out.copy(post), {along:() => dir(0, 1, .1, d), palm:() => dir(1, 0, 0, d), curl:.75});
      } else self.needsJob = true;
    },
    face({at:where, prop:kind}, words) {
      if (/phone/.test(words)) { B.ear({}); return; } // whispered into a telephone: there is one in the hand
      const spot = v();
      const up = where === 'mouth' ? .004 : where === 'eyes' ? .075 : .05;
      if (where === 'ear') {
        const thing = kind ? prop(kind) : null;
        hand('right', target => {
          if (t > 2.2) return false;
          at('Head', .105, .05, .02, spot);
          aim(target, spot, dir(-.2, .55, -.6, d), dir(-1, 0, 0, a), .5);
          return true;
        });
        if (thing) grip(thing, 'right');
        return;
      }
      hand('right', target => {
        if (t > 2.8) return false; // then it comes down: a held picture never has a hand across the eyes
        at('Head', where === 'eyes' ? .02 + Math.sin(t * 2.2) * .035 : .02, up, .118, spot);
        aim(target, spot, dir(-.92, .38, -.05, d), dir(0, 0, -1, a), where === 'mouth' ? .06 : .35);
      });
    },
    // The handset lies on the head as it is turned: earpiece on the ear, mouthpiece by the lips, the fingers
    // round its bar, its cord hanging clear of the body to the set's telephone.
    ear({side = earSide}) {
      const s = side === 'right' ? 1 : -1, thing = prop('phone');
      const M = v(), R = v(), F = v(), U = v(), E = v(), Y = v(), Z = v(), X = v(), C = v(), turn = new Qt(), basis = new M4();
      const on = (y, z, out) => out.set(0, y, z).applyQuaternion(turn).add(C);
      const place = () => {
        const head = joint(actor, 'Head', a);
        joint(actor, 'LEye', b);
        joint(actor, 'REye', M);
        R.subVectors(M, b);
        M.add(b).multiplyScalar(.5);
        if (R.lengthSq() < 1e-6) { R.copy(r); M.copy(head).addScaledVector(UP, .082).addScaledVector(f, .093); } // no eyes: a stand-in
        R.normalize();
        // forward and up of the head: the eyes stand 38 degrees above straight ahead of where it pivots
        F.subVectors(M, head);
        F.addScaledVector(R, -F.dot(R)).normalize();
        U.crossVectors(R, F);
        F.multiplyScalar(.788).addScaledVector(U, -.616);
        U.crossVectors(R, F);
        E.copy(M).addScaledVector(R, s * .083).addScaledVector(F, -.092).addScaledVector(U, -.012);
        Y.copy(E).sub(c.copy(M).addScaledVector(R, s * .062).addScaledVector(F, .02).addScaledVector(U, -.104)).normalize();
        Z.copy(R).multiplyScalar(-s);
        Z.addScaledVector(Y, -Z.dot(Y)).normalize();
        X.crossVectors(Y, Z);
        turn.setFromRotationMatrix(basis.makeBasis(X, Y, Z));
        C.copy(E).addScaledVector(Y, -.082).addScaledVector(Z, -.025);
        lay(thing.object, C, turn);
      };
      ticks.push(place);
      place();
      hand(side, target => {
        on(-.016, -.028, p0);
        aim(target, p0, d.copy(U).addScaledVector(F, -.12).normalize(), Z, [.45, .7, .78, .84, .9]);
      });
      cord(s, out => on(-.096, .006, out), () => c.copy(Y).negate());
    },
    mouth(args, words) {
      if (/names|labels/.test(words)) { B.read({kind:'paper'}, words); return; }
      if (/speak-from/.test(words)) { B.ear({}); return; } // a call from another post: the handset and its cord, as for every call
      if (!/microphone/.test(words)) { lookAt(out => at('Head', 0, .12, 1.5, out)); return; }
      const thing = prop('mic'), spot = v();
      hand('right', target => {
        at('Head', .03, -.2, .2, spot);
        aim(target, spot, dir(-.7, .15, .6, d), dir(-.6, 0, -.8, a), .85);
      });
      grip(thing, 'right');
    },
    behind() {
      for (const [side, s] of /** @type {[string, number][]} */ ([['right', 1], ['left', -1]])) touch(side, out => at('Pelvis', s * .035, -.01 + s * .02, -.15, out),
        {along:() => dir(-s * .8, -.55, -.1, d), palm:() => dir(0, 0, 1, d), curl:.35});
    },
    // nobody stands with their hands clasped: a low fold is a job of their own instead (direct.js)
    folded({low}) {
      if (low) { self.needsJob = true; return; }
      for (const [side, s] of /** @type {[string, number][]} */ ([['right', 1], ['left', -1]])) touch(side, out => at('Spine1', -s * .185, .05 + s * .04, .165 - s * .02, out),
        {along:() => dir(-s, -.05, -.25, d), palm:() => dir(0, 0, -1, d), curl:.4});
    },
    /** a round of movements of their own (jobs.js); `only` gives it to one free hand */
    job({name, seed, spot, only}) {
      if (name === 'mug') name = 'pocket'; // the enamel mug shows its flat bottom and reads as a grey drum: empty hands
      const api = {at:plain, dir, lay, upright, prop, grip, root, spot, tick:fn => ticks.push(fn),
        hand:(side, fill) => !only || side === only ? hand(side, fill) : null};
      self.job = createJob(api, name, seed);
      if (self.job.gaze) self.gaze = self.job.gaze;
    },
    up(args, words) {
      if (/both-hands|hands-up|own-hand|sheet|lanterns/.test(words)) {
        const lamps = /lanterns/.test(words);
        for (const [side, s] of /** @type {[string, number][]} */ ([['right', 1], ['left', -1]])) {
          touch(side, out => at('Head', s * .3, -.02, .18, out), {along:() => dir(s * .1, 1, .1, d), palm:() => dir(0, 0, 1, d), curl:lamps ? .85 : .12});
          if (lamps) { const thing = prop('lantern'); hang(thing, side); }
          if (/own-hand/.test(words)) break;
        }
        return;
      }
      const kind = propOf(words) ?? 'paper', thing = prop(kind), spot = v(), p = v();
      const place = () => { at('Head', .2, -.05, .36, p); if (thing.hangs) p.y += .13; lay(thing.object, p, upright(root.rotation.y + .12, thing.hangs ? 0 : -Math.PI / 2 + .1)); };
      ticks.push(place);
      hand('right', target => {
        at('Head', .2 + thing.half[0] * .8, -.1, .35, spot);
        aim(target, spot, dir(-.3, .9, .15, d), dir(-.6, 0, .5, a), .45);
      });
      place();
    },
    chest(args, words) {
      if (/phone/.test(words)) { B.ear({}); return; } // a caller in water to the chest is still on the line
      const kind = /coat-closed|cover-coat|do-up|open-her/.test(words) ? null : propOf(words);
      if (kind) {
        const thing = prop(kind), up = thing.hangs ? .1 : 0;
        if (kind === 'lantern') shared.lantern = thing;
        between(thing, out => at('Spine2', 0, up - .03, .2, out), {palmUp:0, curl:.45, spread:-.012,
          along:s => dir(-s * .8, .5, .2, d)});
        return;
      }
      // one hand up at the collar, one lower over what is under the coat: two hands on a coat, never two hands together
      for (const [side, s] of /** @type {[string, number][]} */ ([['right', 1], ['left', -1]])) touch(side, out => at('Spine2', -s * .03, s > 0 ? .05 : -.17 + Math.sin(t * .9) * .012, .165 - s * .012, out),
        {along:() => dir(-s * .85, .5, -.1, d), palm:() => dir(0, 0, -1, d), curl:/coat|button/.test(words) ? .55 : .2});
      lookAt(out => at('Head', 0, -.5, .5, out));
    },
    pocket(args, words) {
      const kind = /coin/.test(words) ? 'coin' : /book/.test(words) ? 'book' : null;
      if (kind) { present('right', kind, [.14, -.04, .26]); return; }
      touch('right', out => at('Pelvis', .17, .03, .09 + Math.sin(t * .9) * .008, out),
        {along:() => dir(-.1, -.9, .25, d), palm:() => dir(-1, 0, -.2, d), curl:.55});
    },
    point(args, words) {
      const kind = /paper-boat/.test(words) ? 'paper' : null;
      if (kind) present('left', kind, [.14, -.05, .26]);
      const look = self.look, other = others.find(o => o !== actor && (words.includes(o.name) || look === o.name));
      const found = anchorFor(words, 30) ?? anchorFor(look ?? '', 30);
      const goal = v(), from = v(), way = v();
      const target = out => {
        if (/children/.test(words) && other) return other.head(out);
        if (found) return out.copy(found.p);
        if (other) return other.head(out);
        if (/down|hatch|under/.test(words)) return at('Spine2', .35, -1.1, 1, out);
        if (/up|hill/.test(words)) return at('Spine2', .4, .9, 1.6, out);
        return at('Spine2', .35, .05, 2, out);
      };
      // a finger that runs along something moves
      const run = /finger-(along|splits|to)/.test(words);
      hand('right', tg => {
        target(goal);
        joint(actor, 'R UpperArm', from);
        way.subVectors(goal, from);
        const reach = Math.min(.5, way.length() - .06);
        way.normalize();
        if (run) way.addScaledVector(r, Math.sin(t * 1.1) * .14).normalize();
        goal.copy(from).addScaledVector(way, reach);
        aim(tg, goal, way, d.set(0, -1, 0), [.55, 0, .95, 1, 1]);
      });
      lookAt(out => target(out));
    },
    count(args, words) {
      if (/coin/.test(words)) { const thing = prop('coin'); grip(thing, 'left', {type:'flat', curl:[.2, .25, .3, .4, .45]}); }
      const wide = /gap|swing/.test(words);
      for (const [side, s] of /** @type {[string, number][]} */ ([['right', 1], ['left', -1]])) touch(side, out => wide
        ? at('Spine2', s * (.2 + .05 * Math.sin(t * 1.4)), -.08, .34, out)
        : at('Spine2', s * .055, -.14 + (s > 0 ? .05 + .018 * Math.abs(Math.sin(t * 4)) : 0), .3 + (s > 0 ? .012 * Math.floor((t * 1.6) % 4) : 0), out),
        {along:() => wide ? dir(-s * .1, .4, 1, d) : dir(-s * .8, s > 0 ? -.35 : .15, .6, d),
          palm:() => wide ? dir(-s, 0, 0, d) : s > 0 ? d.set(0, -1, 0) : d.set(0, 1, 0), curl:wide ? .1 : s > 0 ? [.5, .05, .8, .85, .9] : .15});
      lookAt(out => at('Spine2', 0, -.18, .32, out));
    },
    /** @param {{kind?:string, also?:string}} args */
    read({kind, also}, words) {
      const what = kind ?? propOf(words) ?? 'paper';
      const thing = prop(what === 'lantern' || what === 'phone' ? 'photo' : /tag|photo|coin|phone/.test(what) || /photo|tag|receipt|ticket|slip/.test(words) ? (/photo/.test(words) ? 'photo' : 'tag') : /book/.test(what) ? 'book' : 'paper');
      let centre;
      if (thing.half[0] < .08) {
        // pinched by one corner and tipped to the eyes, so the hand does not cover it
        centre = v();
        const spot = v();
        const where = () => { plain('Spine2', .02, .05 + habit[3] + Math.sin(t * .7) * .006, .3, centre); lay(thing.object, centre, upright(root.rotation.y, -.45)); };
        ticks.push(where);
        hand('right', target => {
          where();
          spot.copy(centre).addScaledVector(r, thing.half[0] + .012).addScaledVector(UP, -.035);
          aim(target, spot, dir(-.9, .25, .3, d), dir(-.3, .1, -1, a), [.3, .35, .8, .9, .95]);
        });
      } else centre = between(thing, out => plain('Spine2', 0, .015 + habit[3] + Math.sin(t * .7) * .006, .33, out), {tilt:-.85, curl:.28, spread:-.008});
      if (also) { const under = prop(also), p = v(); ticks.push(() => { at('Spine2', -.02, -.03, .32, p); lay(under.object, p, upright(root.rotation.y, -.85)); }); }
      lookAt(out => out.copy(centre));
    },
    write(args, words) {
      const found = anchorFor(/window|glass/.test(words) ? 'window' : /wall|cage/.test(words) ? 'wall' : 'table', 1.5);
      const spot = v();
      let surface;
      if (found) {
        toward(found.p, .6, .75);
        stoop(found.p);
        const upright_ = found.p.y > 1.25;
        surface = out => out.copy(found.p).addScaledVector(r, .08).addScaledVector(upright_ ? UP : f, Math.sin(t * 2.3) * .018).addScaledVector(r, Math.sin(t * 7) * .012);
        touch('left', out => out.copy(found.p).addScaledVector(r, -.17), {curl:.08});
      } else {
        const thing = prop(/book|notebook|ledger/.test(words) ? 'book' : 'paper'), p = v();
        ticks.push(() => { at('Spine1', -.04, .02, .3, p); lay(thing.object, p, upright(root.rotation.y, -.45)); });
        touch('left', out => at('Spine1', -.14, 0, .29, out), {along:() => dir(.6, .1, .8, d), palm:() => d.set(0, 1, 0), curl:.25});
        surface = out => at('Spine1', .03 + Math.sin(t * 7) * .012 + Math.sin(t * .9) * .03, .08, .3 + Math.sin(t * 2.3) * .012, out);
      }
      const pencil = prop('pencil'), tip = v();
      ticks.push(() => { surface(tip); tip.y += .03; lay(pencil.object, tip, upright(root.rotation.y + Math.PI / 2, 0, .9)); });
      hand('right', target => {
        surface(spot);
        spot.y += .035;
        aim(target, spot, dir(-.45, -.45, .77, d), dir(-.4, -.9, 0, a), [.55, .45, .6, .85, .9]);
      });
      lookAt(out => surface(out));
    },
    place({kind, take:lifting}, words) {
      const found = anchorFor(/socket|engine/.test(words) ? 'engine' : /bed|rack|drawer|bag/.test(words) ? words : 'table', 1.6)
        ?? anchorFor(words, 1.6);
      if (found) toward(found.p, .45, .55);
      const thing = prop(kind), start = v(), goal = v(), now = v(), n = v();
      shared.lantern = thing;
      const where = out => {
        at('Spine1', 0, .16, .33, start);
        if (found) goal.copy(found.p).setY(found.p.y + .3); else at('Spine1', 0, -.04, .42, goal);
        const k = smooth((t - .4) / 1.6);
        return out.lerpVectors(lifting ? goal : start, lifting ? start : goal, k);
      };
      ticks.push(() => lay(thing.object, where(now), upright()));
      for (const [side, s] of /** @type {[string, number][]} */ ([['right', 1], ['left', -1]])) hand(side, target => {
        where(c);
        c.y -= .17;
        c.addScaledVector(r, s * (thing.half[0] + .006));
        aim(target, c, dir(0, 0, 1, d), dir(-s, 0, .15, n), .42);
      });
      lay(thing.object, where(now), upright());
      lookAt(out => where(out).addScaledVector(UP, -.15));
    },
    /** @param {{kind?:string, two?:boolean}} args */
    hold({kind, two}, words) {
      const what = kind ?? propOf(words);
      if (!what) { self.needsJob = true; return; }
      if (what === 'phone') { if (/keep-phone-off|bridge/.test(words)) {
        present('right', 'phone', [.14, .02, .26]);
        cord(1, out => joint(actor, 'R Finger11', out), () => d.set(0, -1, 0));
      } else B.ear({}); return; }
      const thing = prop(what);
      if (what === 'lantern') shared.lantern = thing;
      if (two || thing.half[0] > .13) {
        between(thing, out => at('Spine1', 0, thing.hangs ? .14 : -.02, .26 + thing.half[2] * .5, out),
          {palmUp:.7, curl:.4, spread:-.01});
      } else {
        const spot = v();
        hand('right', target => {
          at('Spine1', .15, thing.hangs ? .04 : -.02, .27, spot);
          aim(target, spot, dir(-.2, .05, 1, d), thing.hangs ? dir(-1, 0, 0, a) : UP, .4);
        });
        grip(thing, 'right');
      }
    },
    hang({kind, both}) {
      const spot = v();
      for (const [side, s] of both ? /** @type {[string, number][]} */ ([['right', 1], ['left', -1]]) : /** @type {[string, number][]} */ ([['right', 1]])) {
        const thing = prop(kind);
        if (kind === 'lantern') shared.lantern = thing;
        hand(side, target => {
          if (kind === 'lantern') at('Pelvis', s * .22, .1, .2, spot);
          else at('Pelvis', s * (.2 + thing.half[0]), .04, .1, spot);
          aim(target, spot, dir(0, -.25, 1, d), dir(-s, 0, 0, a), .9);
        });
        grip(thing, side, {type:'small'});
      }
    },
    belt(args, words) {
      const kind = propOf(words) ?? 'lantern';
      const neck = /neck/.test(words);
      const thing = prop(kind === 'sack' ? 'key' : kind), p = v();
      const place = () => {
        if (neck) at('Spine2', 0, -.02, .15, p); else at('Pelvis', .17, thing.hangs ? .06 : .03, .1, p);
        lay(thing.object, p, upright(root.rotation.y, neck ? -Math.PI / 2 : 0, neck ? Math.PI / 2 : 0));
      };
      ticks.push(place);
      // fasten it, then let go
      for (const [side, s] of /** @type {[string, number][]} */ ([['right', 1], ['left', -1]])) hand(side, target => {
        if (t > 2.4) return false;
        if (neck) at('Spine2', s * .08, .09, .13, c); else at('Pelvis', .17 + s * .06, .09, .13, c);
        aim(target, c, dir(-s * .5, neck ? -.6 : -.1, .5, d), dir(-s, 0, -.3, a), .7);
        return true;
      });
      place();
    },
    haul(args, words) {
      if (/\b(throw|ring)\b|hand-on/.test(words) && !/pull/.test(words)) {
        if (/\bring\b/.test(words)) { B.work({mode:'shake', prop:'bell'}, words); return; }
        if (/handset/.test(words)) { B.hold({kind:'phone'}, words); return; }
      }
      const found = anchorFor(words.includes('alarm') ? 'rope' : words, 3);
      const high = words.includes('alarm'), catching = /catch/.test(words) ? 1 : 0;
      const cord = prop('cord'), front = v(), back = v(), far = v(), mid = v();
      const beat = () => t * (high ? 3.2 : 2.4);
      const spot = (out, s) => {
        const k = Math.sin(beat() + (s > 0 ? 0 : Math.PI));
        if (high) return at('Spine2', s * .03, .34 + s * .09 + Math.sin(beat()) * .1, .34, out);
        // the one who catches has the line high and close; the one who throws or hauls, low and out
        return at('Spine1', s * (.09 + catching * .03), -.06 + (s > 0 ? 0 : .02) + catching * (.16 + s * .05), .34 - catching * .07 + k * .09, out);
      };
      ticks.push(() => {
        spot(front, -1);
        spot(back, 1);
        if (high) { far.copy(front).addScaledVector(UP, 1.6); back.addScaledVector(UP, -.35); }
        else if (found) far.copy(found.p);
        else at('Pelvis', -.1, -.75, 1.5, far);
        const from = high ? far : far, to = back;
        mid.addVectors(from, to).multiplyScalar(.5);
        a.subVectors(from, to);
        const long = a.length();
        cord.object.scale.set(1, long, 1);
        lay(cord.object, mid, q.setFromUnitVectors(UP, a.normalize()));
      });
      for (const [side, s] of /** @type {[string, number][]} */ ([['right', 1], ['left', -1]])) touch(side, out => spot(out, s),
        {along:() => dir(-s, high ? 0 : -.1, .15, d), palm:() => high ? dir(0, 0, 1, d) : d.set(0, s > 0 ? 1 : -1, .3), curl:.9});
      for (const tick of ticks.slice(-3)) tick();
      self.busy = false;
    },
    /** @param {{mode?:string, prop?:string}} args */
    work({mode, prop:kind}, words) {
      const what = kind ?? propOf(words), found = anchorFor(words, /poster|wall|gauge|flywheel/.test(words) ? 3.2 : 1.5);
      if (found) {
        toward(found.p, .42, .55);
        stoop(found.p);
        const spot = v();
        const move = out => {
          out.copy(found.p);
          if (mode === 'slap') out.y += .2 * (1 - smooth((t - .3) * 3));
          else if (/turn|unscrew|wind/.test(words)) out.addScaledVector(r, Math.cos(t * 2.6) * .05).addScaledVector(UP, Math.sin(t * 2.6) * .05);
          else if (/tap/.test(words)) out.y += .03 * Math.abs(Math.sin(t * 4));
          else out.addScaledVector(r, Math.sin(t * 1.7) * .04).addScaledVector(f, Math.sin(t * 2.3) * .02);
          return out;
        };
        if (what) { const thing = prop(what); ticks.push(() => lay(thing.object, move(spot).addScaledVector(UP, .02), upright())); }
        touch('right', move, {palm:() => d.set(0, -1, 0).addScaledVector(f, found.p.y > 1.2 ? 1.5 : 0), curl:what ? .5 : .3});
        touch('left', out => move(out).addScaledVector(r, -.18), {curl:.3});
        lookAt(out => out.copy(found.p));
        return;
      }
      if (what) {
        // turned over in the hands
        const thing = prop(what === 'lantern' ? 'lantern' : what), p = v(), n = v();
        if (what === 'lantern') shared.lantern = thing;
        const spot = out => plain('Spine1', .03, (thing.hangs ? .12 : -.04) + habit[3], .3 + thing.half[2] * .4, out);
        ticks.push(() => lay(thing.object, spot(p), upright(root.rotation.y + Math.sin(t * 1.1) * .2, thing.hangs ? 0 : -.3 + Math.sin(t * 1.9) * .1)));
        for (const [side, s] of /** @type {[string, number][]} */ ([['right', 1], ['left', -1]])) hand(side, target => {
          spot(c);
          if (thing.hangs) c.y -= .18;
          c.addScaledVector(r, s * Math.max(.035, thing.half[0]) + (s > 0 ? Math.sin(t * 3.1) * .012 : 0));
          if (s > 0) c.y += Math.sin(t * 2.2) * .018;
          aim(target, c, dir(-s * .3, .15, 1, d), dir(-s, .35, 0, n), .45);
        });
        lay(thing.object, spot(p), upright());
        lookAt(out => spot(out));
        return;
      }
      self.needsJob = true;
    },
    /** @param {{palm?:string, two?:boolean, down?:boolean}} args */
    reachOut({palm, two, down}) {
      const other = partner();
      for (const [side, s] of two ? /** @type {[string, number][]} */ ([['right', 1], ['left', -1]]) : /** @type {[string, number][]} */ ([['right', 1]])) touch(side,
        out => down ? at('Pelvis', s * .12, -.3, .5, out) : other && !two ? at('Spine1', s * .1, -.02, .42, out) : at('Spine1', s * .11, -.03, .34, out),
        {along:() => dir(-s * .1, down ? -.8 : 0, 1, d), palm:() => palm === 'up' ? d.set(0, 1, 0) : dir(-s, .2, 0, d), curl:.12});
      if (down) play('kneel');
      if (other) lookAt(out => other.head(out));
    },
    clip({clip}) {
      actor.play(clip);
      self.busy = true;
      self.clip = clip;
    },
    head({move}) { self.head = move; },
    /** the wet sleeve: one arm held across, the other hand wrings it and works down to the wrist */
    wring() {
      const p = v(), q0 = v(), twist = () => Math.sin(t * 5.2);
      hand('left', target => {
        at('Spine1', -.02, .09, .27, p);
        aim(target, p, dir(.95, .1, .3, d), dir(0, -.3 - .25 * twist(), 1, a), .45);
      });
      hand('right', target => {
        // up the sleeve, well short of the wrist: two hands together would read as clasped
        const k = .14 * smooth(Math.sin(t * 1.3) * .5 + .5);
        joint(actor, 'L Forearm', p).lerp(joint(actor, 'L Hand', q0), k).addScaledVector(UP, .035).addScaledVector(f, .01);
        aim(target, p, dir(-.55, -.25 + .3 * twist(), .8, d), dir(-.2, -1, -.35 * twist(), a), .85);
      });
      lookAt(out => at('Spine1', -.05, .07, .3, out));
    },
  };

  // ---------------------------------------------------------------- moments with their own clock (t: seconds on screen)
  const since = (from, over) => smooth((t - from) / over);
  const RED = new V3(-1.72, 1.08, -1.12); // the sump's red wheel (sets/sump-stage.js), radius .2
  /** where a hand is in a named pose, s = 1 right, -1 left: [position, fingers, palm, curl] */
  const POSE = {
    side:s => [plain('Pelvis', s * .21, -.02, .07), dir(0, -1, .2), dir(-s, 0, 0), .35],
    lap:s => [plain('Pelvis', s * .13, .07, .3), dir(-s * .3, -.2, 1), dir(0, -1, 0), .3],
    brow:s => [plain('Head', s * .02, .07, .125), dir(-s * .9, .35, -.05), dir(0, 0, -1), .2],
    chin:s => [plain('Head', s * .02, -.09, .12), dir(-s * .8, .55, -.05), dir(0, 0, -1), .25],
    mouth:s => [plain('Head', s * .025, -.035, .115), dir(-s * .9, .38, -.05), dir(0, 0, -1), .08],
    coat:s => [plain('Spine2', -s * .03, -.04, .17), dir(-s * .9, .45, -.1), dir(0, 0, -1), .25],
    roof:s => [plain('Head', s * .36, .22, .34), dir(s * .1, .55, 1), dir(0, -1, 0), [.55, 0, .95, 1, 1]],
    back:s => [plain('Spine2', s * .25, .1, .12), dir(s * .45, .35, -1), dir(-s, 0, 0), [.1, .15, .7, .85, .9]],
    open:s => [plain('Spine1', s * .15, .02, .4), dir(-s * .1, .05, 1), dir(0, 1, 0), .14],
    turned:s => [plain('Spine1', s * .1, .06, .32), dir(-s * .15, .05, 1), dir(0, -1, 0), .2],
    over:s => [plain('Spine1', s * .08, .12, .3), dir(-s * .15, .15, 1), dir(0, 1, 0), .3],
    fist:s => [plain('Spine2', s * .15, .08, .28), dir(0, 1, .2), dir(0, 0, 1), [.8, .95, 1, 1, 1]],
    rap:s => [plain('Spine2', s * .15, .08, .42), dir(0, 1, .35), dir(0, 0, 1), [.8, .95, 1, 1, 1]],
    high:s => [plain('Head', s * .27, -.04, .3), dir(-s * .35, .05, 1), dir(0, -1, 0), .05],
    low:s => [plain('Pelvis', s * .22, .03, .32), dir(-s * .2, -.05, 1), dir(0, -1, 0), .05],
    offered:s => [plain('Spine1', s * .1, -.02, .42), dir(-s * .1, 0, 1), dir(-s, .3, 0), .12],
    glass:s => [plain('Head', s * .16, -.08, .45), dir(-s * .1, 1, .05), dir(0, 0, 1), .06],
    up:s => [plain('Head', s * .21, -.07, .34), dir(-s * .2, .7, .7), dir(-s, 0, 0), [.55, .6, .75, .85, .9]],
  };
  /** one hand through poses: keys = [[seconds, pose], ...] */
  function track(side, keys, ease = .7, each = null) {
    const s = side === 'right' ? 1 : -1;
    hand(side, target => {
      let i = 0;
      while (i + 1 < keys.length && t >= keys[i + 1][0]) i++;
      const from = POSE[keys[Math.max(0, i - 1)][1]](s), to = POSE[keys[i][1]](s);
      const k = i ? smooth((t - keys[i][0]) / ease) : 1;
      aim(target, from[0].lerp(to[0], k), from[1].lerp(to[1], k).normalize(), from[2].lerp(to[2], k).normalize(),
        [0, 1, 2, 3, 4].map(n => T.MathUtils.lerp(from[3][n] ?? from[3], to[3][n] ?? to[3], k)));
      each?.(target, k, i);
    });
  }
  Object.assign(B, {
    /** a free hand does one thing while the other holds the telephone, or with no telephone at all */
    moment({phone = false, keys, ease, prop:kind}) {
      const free = phone && earSide === 'right' ? 'left' : 'right';
      if (phone) B.ear({});
      let thing = null;
      if (kind) thing = prop(kind);
      track(free, keys, ease);
      if (thing) grip(thing, free);
    },
    /** to the red wheel and not quite: `back` starts with the hand on the rim and takes it away */
    redWheel({back = false}) {
      standAt(new V3(RED.x + .36, set?.floor ?? root.position.y, RED.z + .5), Math.PI + .6);
      B.ear({side:'left'});
      const rim = new V3(RED.x + .15, RED.y + .15, RED.z + .04);
      const rest = v(), p = v(), way = v(), from = v();
      hand('right', target => {
        at('Spine1', .2, -.1, .17, rest);
        joint(actor, 'R UpperArm', from);
        way.subVectors(rim, from);
        const long = way.length();
        p.copy(from).addScaledVector(way.normalize(), Math.min(.52, long - (back ? 0 : .11)));
        const k = back ? 1 - since(1.1, 1.6) : since(.3, 1.7);
        p.lerpVectors(rest, p, k);
        p.y += Math.sin(t * 13) * .004 * k;
        aim(target, p, way, d.set(0, -.6, -.8), back ? .2 + .55 * k : .12);
      });
      lookAt(out => out.copy(rim));
    },
    /** a hand goes out toward a thing and stops short of it */
    reachStop({to}, words) {
      const found = anchorFor(to ?? words, 4);
      const rest = v(), p = v(), way = v(), from = v(), goal = v();
      hand('right', target => {
        at('Spine1', .18, -.12, .14, rest);
        if (found) goal.copy(found.p); else at('Spine2', .1, 0, .9, goal);
        joint(actor, 'R UpperArm', from);
        way.subVectors(goal, from);
        const long = way.length();
        p.copy(from).addScaledVector(way.normalize(), Math.min(.5, long - .12));
        const k = since(.4, 1.8);
        p.lerpVectors(rest, p, k);
        p.y += Math.sin(t * 13) * .003 * k;
        aim(target, p, way, d.set(0, -1, 0), .14);
      });
      lookAt(out => out.copy(found ? found.p : at('Spine2', .1, 0, 1.2, out)));
    },
    /** down onto a crate (`sink`: seen going down), with the telephone or pointing on */
    crate({sink = false, phone = false, point = false}) {
      const floor = set?.floor ?? root.position.y, from = root.position.clone(), yaw = root.rotation.y;
      const to = from.clone().addScaledVector(f, sink ? -.28 : 0);
      to.y = floor + .54 - (person.joint('Pelvis', a).y - root.position.y);
      const box = prop('box'), spot = v();
      box.object.scale.set(1.15, 2.7, 1.45);
      self.legs = {floor, apart:.07};
      const down = () => {
        const k = sink ? since(.5, 1.5) : 1;
        root.position.lerpVectors(from, to, k);
        root.updateMatrixWorld(true);
        self.stand = {p:root.position.clone(), yaw};
        if (sink) self.legs.out = .02 + .34 * k;
        spot.copy(to).addScaledVector(f, -.02).setY(floor + .215);
        lay(box.object, spot, upright());
      };
      ticks.push(down);
      down();
      if (phone) B.ear({side:'left'}); else track('left', [[-1, 'lap']]);
      track('right', point ? [[-1, 'lap'], [.6, 'roof']] : sink ? [[-1, 'side'], [1.1, 'lap']] : [[-1, 'lap']]);
    },
    /** the key goes onto the desk and her fingers stay on it; she pushes it part of the way */
    layKey() {
      const h = set?.data?.anchors?.tag?.p?.[1] ?? .79;
      play('work_table');
      const thing = prop('key'), start = root.position.clone().addScaledVector(f, .37).addScaledVector(r, .1).setY(h + .012);
      const way = f.clone(), side = r.clone(), p = v();
      const where = () => p.copy(start).addScaledVector(way, .17 * since(1, 2));
      ticks.push(() => lay(thing.object, where(), upright(root.rotation.y + Math.PI / 2)));
      hand('right', target => {
        where().addScaledVector(way, -.085).addScaledVector(UP, .035);
        aim(target, p, dir(-.1, -.3, 1, d), dir(0, -1, 0, a), [.2, .15, .5, .65, .7]);
      });
      hand('left', target => {
        b.copy(start).addScaledVector(side, -.34).addScaledVector(UP, .02);
        aim(target, b, dir(.3, -.1, 1, d), dir(0, -1, 0, a), .12);
      });
      where();
      lookAt(out => out.copy(start).addScaledVector(way, .1));
    },
    /** a jack plug in her hand, held short of the board: toward one jack, or across all three */
    plug({at:where}) {
      const jacks = set?.data?.anchors?.jacks && set.anchor('jacks').p;
      if (!jacks) return;
      approach(jacks, .55);
      const spots = ['pumps', 'tower', 'ferries'].map(n => set.data.anchors['jack-' + n] ? set.anchor('jack-' + n).p.clone() : jacks.clone());
      const thing = prop('tool'), cord = prop('cord'), goal = v(), p = v(), way = v(), tip = v(), low = v(), mid = v();
      const aimAt = () => {
        if (where !== 'all') return goal.lerpVectors(spots[1], spots[where === 'ferries' ? 2 : where === 'tower' ? 1 : 0], since(.3, 1.6));
        const order = [1, 0, 1, 2, 1], n = Math.min(3, Math.floor(t / 1.2));
        return goal.lerpVectors(spots[order[n]], spots[order[n + 1]], since(n * 1.2 + .4, .8));
      };
      const hold = () => {
        joint(actor, 'R UpperArm', p);
        way.subVectors(aimAt(), p);
        const long = way.length();
        return p.addScaledVector(way.normalize(), Math.min(.45, long - .24));
      };
      ticks.push(() => {
        hold();
        tip.copy(p).addScaledVector(way, .08);
        lay(thing.object, tip, q.setFromUnitVectors(UP, way));
        low.copy(jacks).addScaledVector(f, -.06).setY(.78);
        mid.addVectors(p, low).multiplyScalar(.5);
        a.subVectors(p, low);
        cord.object.scale.set(.5, a.length(), .5);
        lay(cord.object, mid, q.setFromUnitVectors(UP, a.normalize()));
      });
      hand('right', target => {
        hold();
        aim(target, p, way, d.set(0, -1, 0).addScaledVector(r, -.5), [.6, .7, .8, .9, .95]);
      });
      lookAt(out => out.copy(aimAt()));
    },
    /** one finger on each jack in turn, as she names them */
    jackTour() {
      const jacks = set?.data?.anchors?.jacks && set.anchor('jacks').p;
      if (!jacks) return;
      standAt(root.position.clone(), face(jacks)); // she stays where she is: a step put her between Mara and the camera
      const p = v(), way = v(), from = v();
      const spot = out => out.copy(jacks).add(a.set(-.11 + .11 * (since(1.2, .5) + since(2.6, .5)), .06, .04));
      hand('right', target => {
        spot(p);
        p.y -= .03 * (since(.6, .25) * (1 - since(.95, .25)) + since(1.9, .25) * (1 - since(2.25, .25)) + since(3.3, .25));
        joint(actor, 'R UpperArm', from);
        way.subVectors(p, from);
        const long = way.length();
        p.copy(from).addScaledVector(way.normalize(), Math.min(.52, long));
        aim(target, p, way, d.set(0, -1, 0), [.55, 0, .95, 1, 1]);
      });
      lookAt(out => spot(out));
    },
    /** chalk on the glass, and it stops in the middle of a word */
    writeStop() {
      const pencil = prop('pencil'), spot = v(), p = v(), tip = v();
      const move = () => {
        const run = Math.min(t, 1.8), drop = since(2, .9);
        at('Head', .08 + run * .07 + Math.sin(run * 8) * .016, .02 + Math.sin(run * 11) * .022, .44, p);
        return p.lerp(at('Spine2', .12, -.02, .25, tip), drop);
      };
      ticks.push(() => { move(); p.addScaledVector(f, .05).addScaledVector(UP, .02); lay(pencil.object, p, upright(root.rotation.y + Math.PI / 2, 0, .8)); });
      hand('right', target => {
        spot.copy(move());
        aim(target, spot, dir(-.45, .5, .7, d), dir(-.3, -.3, .9, a), [.55, .45, .6, .85, .9]);
      });
      track('left', [[-1, 'side']]);
      lookAt(() => move());
    },
    /** her back to the shutter, both hands flat on it behind her, holding it */
    braceBack() {
      const found = anchorFor('shutter door', 3);
      if (found) { approach(found.p, .3, false); standAt(root.position.clone(), face(found.p) + Math.PI); }
      for (const [side, s] of /** @type {[string, number][]} */ ([['right', 1], ['left', -1]])) touch(side,
        out => at('Pelvis', s * .27, .13 + .015 * Math.sin(t * 7 + s), -.17, out),
        {along:() => dir(s * .5, -.8, -.2, d), palm:() => dir(0, 0, -1, d), curl:.1});
      lookAt(out => at('Head', .5, -.45, .7, out));
    },
    /** both hands under the shutter's edge, and heave */
    /** side on to the shutter, a hand flat on it, listening through it */
    listenDoor() {
      const found = anchorFor('shutter door', 3);
      if (found) { approach(found.p, .42); standAt(root.position.clone(), face(found.p) + 1.15); }
      const flat = found ? found.p.clone().addScaledVector(a.set(root.position.x - found.p.x, 0, root.position.z - found.p.z).normalize(), .03) : null;
      touch('right', out => flat ? out.copy(flat) : at('Spine2', .42, .05, .15, out),
        {along:() => dir(.15, 1, .1, d), palm:() => dir(1, 0, 0, d), curl:.08});
      track('left', [[-1, 'side'], [1.4, 'coat']]);
      lookAt(out => at('Head', -.3, -.6, .5, out));
    },
    /** she brings the key in to her coat with both hands, and one stays on it */
    keyToCoat() {
      const thing = prop('key'), p = v(), lo = v(), s0 = v(), side = v();
      const where = () => {
        at('Spine2', 0, -.04, .34, p);
        return p.lerp(at('Spine2', 0, -.03, .17, lo), since(.6, 1.2));
      };
      ticks.push(() => lay(thing.object, where(), upright(root.rotation.y, -Math.PI / 2, Math.PI / 2)));
      for (const [name, s] of /** @type {[string, number][]} */ ([['right', 1], ['left', -1]])) hand(name, target => {
        where();
        const off = s > 0 ? 0 : since(2.2, .9);
        side.copy(p).addScaledVector(r, s * .05).addScaledVector(UP, .03);
        side.lerp(at('Pelvis', s * .21, -.02, .07, s0), off);
        aim(target, side, dir(-s * .7, .1 - off, .4, d), dir(-s, 0, -.2, a), .7 - .35 * off);
      });
    },
  });

  Object.assign(self, {
    prop,
    run(name, args, words) {
      axes();
      const when = /@([\d.]+)(?:-([\d.]+))?/.exec(words);
      after = Number(when?.[1] ?? 0);
      until = Number(when?.[2] ?? Infinity);
      B[name]?.(args, words);
      return self;
    },
    under(spot) { B.under(spot); },
    hugBack(other) { axes(); B.hugBack(other); },
    lantern,
    /** place() puts everyone back on their marks on every line */
    reapply() { if (self.stand) { root.position.copy(self.stand.p); root.rotation.y = self.stand.yaw; root.updateMatrixWorld(true); } },
    update(dt) {
      t += dt;
      axes();
      root.updateMatrixWorld(true);
      const w = self.walk;
      if (w) {
        if (!w.started && t > 1.9) { w.started = true; person.walkTo(w.to, {speed:w.speed}); }
        if (w.started) self.stand = {p:root.position.clone(), yaw:root.rotation.y};
      }
      for (const tick of ticks) tick();
    },
    get hands() { return held; },
    /** the hands that are on something this moment */
    get busyHands() { return on; },
    clear() {
      if (self.walk?.started) person.stop?.();
      for (const side of held) { person.reach(side, null); person.hold(null, side); }
      for (const thing of things) put(root, thing);
      things.length = ticks.length = 0;
      held.clear();
      on.clear();
      self.gaze = self.walk = self.head = self.legs = self.job = null;
    },
  });
  return self;
}
