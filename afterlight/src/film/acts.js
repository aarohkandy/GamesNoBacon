// The verbs: what is held up to be looked at, the hand, the things worked on and the camera that works with them.
// hold.js draws the button and says how far along it is; this moves the picture and the world.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createLantern } from '../lantern-model.js';
import { createHand } from './hand.js';
import { makePaper } from './sets/paper.js';
import { createThings } from './things.js';

// What is held up to be looked at in each place (moments.js).
export const PAPERS = {lane:['order', 'tag'], wheelhouse:['photo', 'order']};
// Whose hand it is in a place where you are not Mara.
const HANDS = {memory:'oda'};
// The people whose hand may meet yours (moments.js 'clasp'), made once and carried to where they are needed.
const OTHERS = ['sil', 'teo', 'ines'];
const others = new Map();
// How far from the eye a thing of your own is worked on.
const NEAR = .55;
// Where the camera goes to work on a thing, from the thing.
/** @type {Record<string, [number, number, number]>} */
export const VIEWS = {lantern:[.55, .42, .8], poster:[.55, -.05, 1.35], engine:[.3, .42, .85], wheel:[.55, .3, 1.55], rope:[.75, .2, 1.25]};

/** What a set needs before anyone can do anything in it (built with the set, so nothing compiles mid-play). */
export async function equip(set, {renderer, quality}) {
  const {name, scene, anchor} = set;
  const tmp = new T.Vector3();
  set.papers = {};
  for (const kind of PAPERS[name] ?? []) {
    const sheet = set.papers[kind] = await makePaper({renderer, own:x => x}, kind);
    sheet.visible = false;
    scene.add(sheet);
    sheet.material.emissiveIntensity = .1;
  }
  if (name === 'wheelhouse') { // and where she keeps them: the photograph by the radio, the order on the chart table
    const photo = set.papers.photo.clone(), order = set.papers.order.clone();
    photo.position.copy(anchor('radio').p).add(tmp.set(-.1, .06, .2));
    photo.rotation.set(0, -Math.PI / 2 + .2, .04);
    order.position.copy(anchor('table').p).add(tmp.set(.04, .006, -.16));
    order.rotation.set(-Math.PI / 2, 0, .35);
    photo.visible = order.visible = true;
    scene.add(photo, order);
  }
  const failed = error => (console.warn('Afterlight hand missing', error), null);
  set.hand = await createHand(renderer, HANDS[name]).catch(failed);
  if (set.hand) scene.add(set.hand.root);
  set.things = await createThings({renderer, quality, scene}).catch(failed);
  for (const who of OTHERS) {
    if (!others.has(who)) others.set(who, createHand(renderer, who).catch(failed));
    const hand = await others.get(who);
    hand?.root.traverse(mesh => { // their shaders, built in this place's light before anyone reaches out
      if (!mesh.isSkinnedMesh || !set.things) return;
      const copy = new T.SkinnedMesh(mesh.geometry, mesh.material);
      copy.bind(mesh.skeleton, mesh.bindMatrix);
      copy.receiveShadow = mesh.receiveShadow;
      set.things.swatch.add(copy);
    });
    if (hand) (set.others ??= {})[who] = hand;
  }
  if (name === 'quay' || name === 'wheelhouse') {
    const stuff = set.tackle = new T.Group();
    stuff.visible = false;
    if (name === 'quay') { // the mooring line
      const hemp = new T.MeshStandardMaterial({color:0xb59a6c, roughness:1, emissive:0x2a2014});
      // built with a real tube, so the shader it compiles is the one it is drawn with
      stuff.add(new T.Mesh(new T.TubeGeometry(new T.LineCurve3(new T.Vector3(), new T.Vector3(0, 1, 0)), 1, .016, 7), hemp));
      stuff.children[0].frustumCulled = false;
    } else { // the lantern going into its socket on the engine casing
      const lantern = createLantern({quality});
      const box = new T.Box3().setFromObject(lantern.group), size = box.getSize(new T.Vector3());
      lantern.group.scale.setScalar(.3 / size.y);
      lantern.group.position.y = -box.min.y * .3 / size.y;
      const iron = new T.MeshStandardMaterial({color:0x2b2a27, roughness:.55, metalness:.8});
      const casing = new T.Mesh(new RoundedBoxGeometry(.42, .16, .3, 3, .025), iron);
      casing.position.y = -.09;
      const collar = new T.Mesh(new T.TorusGeometry(.085, .016, 10, 40).rotateX(Math.PI / 2), new T.MeshStandardMaterial({color:0xa98445, roughness:.38, metalness:.9}));
      stuff.add(casing, collar, lantern.group);
      stuff.userData.lantern = lantern.group;
    }
    scene.add(stuff);
  }
}

const within = (object, root) => { for (let o = object; o; o = o.parent) if (o === root) return true; return false; };

export function createActs({camera, canvas, lens, motion}) {
  const tmp = new T.Vector3(), tmp2 = new T.Vector3(), lookAt = new T.Vector3();
  let time = 0;
  let act = null;
  const spot = new T.Vector3(), from = new T.Vector3(), aimed = new T.Vector3();
  const right = new T.Vector3(), up = new T.Vector3(), out = new T.Vector3(), mine = new T.Vector3(), theirs = new T.Vector3();
  const tilt = new T.Quaternion(), lean = new T.Euler();
  const smooth = k => { const t = Math.min(1, Math.max(0, k)); return t * t * (3 - 2 * t); };
  // The shot's own depth of field, to give back when a thing of yours is put down.
  let shotDof = null, ours = false;
  const lensSet = lens.set.bind(lens);
  lens.set = next => { if (next.dof !== undefined && !ours) shotDof = next.dof; return lensSet(next); };
  const focus = dof => { ours = true; lensSet({dof}); ours = false; };
  const axes = () => {
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    up.setFromMatrixColumn(camera.matrixWorld, 1);
    out.setFromMatrixColumn(camera.matrixWorld, 2); // toward the eye
  };
  /** A point of the picture (-1 to 1 each way) at `depth` from the eye. */
  const inView = (x, y, depth, into) => {
    const tan = Math.tan(camera.fov * Math.PI / 360);
    return into.set(x * tan * camera.aspect * depth, y * tan * depth, -depth).applyMatrix4(camera.matrixWorld);
  };

  /** A thing of your own, held up and worked on; or another hand, taken. */
  function holding(set, k, come) {
    const held = act.held, hand = set.hand;
    camera.updateMatrixWorld();
    axes();
    const tan = Math.tan(camera.fov * Math.PI / 360);
    // things are built life size for about a metre away; nearer the eye they are made smaller to match
    const size = NEAR / 1.1 * tan / Math.tan(Math.PI / 12) * (held.clasp ? 1.15 : 1);
    const since = act.done ? act.age - act.done : 0;
    const away = smooth((since - (act.kind === 'let' ? 1.1 : 1.8)) / .5);
    const let_ = act.kind === 'let' && act.done > 0;
    // your own body is not in your own view; nor is theirs while it is their hand you have
    for (const [who, was] of act.hidden) if (set.actors[who]) set.actors[who].root.visible = away < 1 ? false : was;
    focus(away < 1 ? {focus:NEAR, aperture:.09} : shotDof);
    let curl = smooth((act.age - .2) / .35);
    if (held.clasp) {
      inView(.14, .02 - (1 - come) * .5 - away * 1.3, NEAR, spot);
      const close = smooth(k * 1.5);
      // yours closes over the palm of theirs, not on the tips of the fingers
      mine.copy(spot).addScaledVector(right, (-.028 + .24 * (1 - close)) * size).addScaledVector(up, (.022 - .17 * (1 - close)) * size);
      theirs.copy(spot);
      const other = set.others?.[held.who];
      if (other) {
        other.root.visible = away < 1;
        other.pose(camera, theirs, {grip:'cup', curl:.3 + .7 * close, size, twist:-.5, from:held.from});
      }
      curl = .25 + .75 * close;
    } else {
      const root = held.holder;
      root.visible = away < 1;
      inView(held.at[0], held.at[1] + .08 - (1 - come) * 1.1 - away * 1.5, NEAR, root.position);
      root.quaternion.copy(camera.quaternion);
      if (held.tilt) root.quaternion.multiply(tilt.setFromEuler(lean.set(held.tilt[0], held.tilt[1], held.tilt[2])));
      root.scale.setScalar(size);
      // let go: it falls out of the hand
      if (let_ && !held.loose) root.position.addScaledVector(up, -since * since * .7);
      held.set(held.loose ? let_ ? .15 + .85 * Math.min(1, since) : k * .15 : k, time);
      root.updateMatrixWorld(true);
      for (const lamp of act.doubles) lamp.visible = false;
      if (let_) spot.copy(act.rest).applyMatrix4(camera.matrixWorld).addScaledVector(up, -away * .3);
      else {
        held.handle.getWorldPosition(spot);
        act.rest.copy(spot).applyMatrix4(camera.matrixWorldInverse);
      }
      mine.copy(spot);
      if (held.light) { // the lantern is the light on your own hands
        const level = T.MathUtils.lerp(held.light.from, held.light.to, smooth(k));
        held.light.at.getWorldPosition(set.flame.position).addScaledVector(out, .16).addScaledVector(up, .07);
        set.flame.intensity = .012 + .09 * level;
        set.flame.visible = true;
      }
    }
    if (let_) curl *= 1 - smooth(since * 4);
    if (hand) {
      hand.root.visible = !act.offer && away < 1;
      if (hand.root.visible) {
        const twist = act.opts?.move === 'turn' && act.prop === 'key' ? -1.5 * smooth(k) : act.prop === 'lantern' && act.opts?.move === 'turn' ? .9 * smooth(k) : 0;
        hand.pose(camera, mine, {grip:held.grip, curl, size, twist, from:held.clasp ? [1.3, -2] : held.from});
      }
    }
    act.at.copy(spot);
  }

  function thing(set, target, out) {
    if (target?.isVector3) return out.copy(target); // a piece of the night points at its own thing
    if (target === 'engine') return out.copy(set.anchor('sil_helm').p).add(tmp.set(.5, .9, -.3));
    if (target === 'lantern' && set.data.lantern) return set.data.lantern.getWorldPosition(out).add(tmp.set(0, .17, 0));
    if (target === 'lantern' && set.props) return set.props.mark('lamp', out);
    if (set.data.anchors[target]) return out.copy(set.anchor(target).p);
    return null; // no such thing here: never somebody's head in its place
  }

  function update(set, dt, now) {
    time = now;
    if (!act) return;
    if (act.set !== set) { act.set = set; act.fov = camera.fov; }
    const {target, world, paper, kind} = act;
    const view = act.view ?? VIEWS[target];
    // your own hand on your own thing: nobody stands between
    if (!act.held && !act.offer && !act.keep && view && world !== 'together') for (const a of Object.values(set.actors)) a.root.visible = false;
    act.age += dt;
    act.shown += (act.p - act.shown) * Math.min(1, dt * 12);
    const k = act.shown, come = motion() ? smooth(act.age / (act.held ? .45 : .9)) : 1;
    if (act.held) return holding(set, k, come);
    for (const [who] of act.hidden) if (set.actors[who]) set.actors[who].root.visible = false;
    if (world === 'walk') { // a few hurried steps toward it
      act.base ??= camera.position.clone();
      camera.getWorldDirection(aimed).setY(0).normalize();
      if (act.reach === undefined) { // never into anybody
        act.reach = 1.3;
        for (const actor of Object.values(set.actors)) {
          if (!actor.root.visible) continue;
          actor.head(tmp).sub(act.base);
          const along = tmp.dot(aimed);
          if (along > 0 && Math.abs(tmp.x * aimed.z - tmp.z * aimed.x) < along * .7) act.reach = Math.min(act.reach, Math.max(0, along - 1.7));
        }
      }
      camera.position.copy(act.base).addScaledVector(aimed, act.reach * smooth(k));
      camera.fov = act.fov * (1 - .14 * smooth(k)); // and the eyes fix on it
      if (motion()) camera.position.y += Math.abs(Math.sin(k * Math.PI * 5)) * .035;
    } else if (!act.offer && view && thing(set, target, spot)) {
      from.copy(spot).add(tmp.fromArray(world === 'together' ? [0, .35, 2.7] : view));
      camera.position.lerp(from, come);
      aimed.copy(lookAt.copy(spot)).sub(camera.position).normalize();
      camera.getWorldDirection(tmp);
      camera.lookAt(tmp.lerp(aimed, come).add(camera.position));
      camera.fov = T.MathUtils.lerp(act.fov, 34, come);
      lens.set({dof:{focus:camera.position.distanceTo(spot), aperture:.25}});
    } else if (kind === 'look' && !paper && thing(set, target, spot)) { // lean in and look
      camera.getWorldDirection(aimed);
      tmp.copy(spot).sub(camera.position).normalize();
      camera.lookAt(aimed.lerp(tmp, smooth(k * 2) * .8).add(camera.position));
      camera.fov = act.fov * (1 - .28 * smooth(k * 1.6));
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const tan = Math.tan(camera.fov * Math.PI / 360);
    let held = false;
    if (paper && set.papers[paper]) { // up into the light, in your hand
      const sheet = set.papers[paper], height = sheet.geometry.parameters.height;
      const far = height / (1.25 * tan), up = smooth(Math.max(k * 1.8, act.age / 1.2));
      sheet.visible = true;
      sheet.quaternion.copy(camera.quaternion);
      sheet.rotateX(-.12);
      sheet.rotateZ(.045);
      sheet.position.set(.12 * far * tan, (-.05 - 1.6 * (1 - up)) * far * tan, -far).applyMatrix4(camera.matrixWorld);
      sheet.material.emissiveIntensity = .22;
      spot.set(sheet.geometry.parameters.width * .34, -height * .36, .01).applyQuaternion(sheet.quaternion).add(sheet.position);
      held = true;
    } else if (world === 'line' && set.tackle) {
      const sil = set.actors.sil;
      const a = sil ? sil.hand(new T.Vector3()) : set.anchor('gangway').p.clone().setY(1);
      const far = .62, b = new T.Vector3(.2 * far * tan, -.34 * far * tan, -far).applyMatrix4(camera.matrixWorld);
      const end = a.clone().lerp(b, come); // thrown to you; holding takes up the slack
      const mid = a.clone().lerp(end, .5);
      mid.y -= .04 + .16 * (1 - k);
      const rope = set.tackle.children[0];
      rope.geometry.dispose();
      rope.geometry = new T.TubeGeometry(new T.QuadraticBezierCurve3(a, mid, end), 20, .017, 7);
      set.tackle.visible = true;
      spot.copy(end);
    } else if (!paper && !thing(set, target, spot)) inView(0, -.45, 1.4, spot); // the verb stands low in the picture
    if (world === 'plug' && set.tackle) {
      thing(set, 'engine', set.tackle.position);
      const lamp = set.tackle.userData.lantern;
      lamp.position.x = lamp.position.z = 0;
      lamp.position.y = .22 * (1 - smooth(k * 1.4));
      lamp.rotation.y = k * Math.PI * 1.5;
      set.tackle.visible = true;
      spot.copy(set.tackle.position).add(tmp.set(.05, .24 - .14 * k, .06));
      set.flame.position.copy(set.tackle.position).y += .16;
      set.flame.intensity = .5 + 2.2 * k * k;
      set.flame.visible = true;
    }
    if (world === 'shutter') set.data.shine(.07 + 1.3 * k);
    if (world === 'peel') set.data.peel?.(k);
    if (world === 'bell') set.data.pull?.(k);
    if (world === 'release') set.data.hold?.(k < 1 ? -.2 * k + Math.sin(time * 31) * .03 * k : null);
    if (world === 'together') { // the two of them take a side each
      set.data.hold?.(-.5 - 2.4 * k);
      const hub = set.anchor('wheel').p;
      for (const [who, side] of /** @type {[string, number][]} */ ([['oda', 1], ['ines', -1]])) {
        const actor = set.actors[who];
        if (!actor) continue;
        actor.root.visible = true;
        actor.root.position.set(hub.x + side * .72, set.floor, hub.z + .34);
        actor.root.rotation.y = Math.atan2(-side * .72, -.34);
        for (const [limb, up] of /** @type {[string, number][]} */ ([['left', .2], ['right', -.2]]))
          actor.person?.reach(limb, new T.Vector3(hub.x + side * .5, hub.y + side * (up + .16 * k), hub.z + .08), come);
      }
    }
    act.at.copy(spot);
    // the hand stands a fixed size in the picture, on the line from the eye to the thing
    if (set.hand) {
      set.hand.root.visible = !act.offer && world !== 'together' && world !== 'walk' && !(act.done && act.age > act.done + .5);
      if (set.hand.root.visible) {
        const distance = camera.position.distanceTo(spot);
        const near = held || world === 'line' || world === 'plug' ? distance : Math.min(distance, .3 / (.62 * tan));
        tmp2.copy(spot).sub(camera.position).setLength(near).add(camera.position);
        // coming in from below, and drawn after it arrives
        tmp2.addScaledVector(tmp.setFromMatrixColumn(camera.matrixWorld, 1), -(1 - smooth(act.age / .5)) * near * tan);
        const twist = kind === 'turn' ? k * 2.6 : 0;
        set.hand.pose(camera, tmp2, held ? {grip:'pinch', curl:1} : {grip:'grip', curl:smooth(k * 2), twist});
      }
    }
  }

  function clearAct() {
    if (!act) return;
    const {set, fov} = act;
    if (act.world === 'together') for (const actor of Object.values(set.actors)) for (const limb of ['left', 'right']) actor.person?.reach(limb, null);
    if (act.held) {
      act.held.holder?.removeFromParent();
      for (const lamp of act.doubles) lamp.visible = true;
      const other = act.held.clasp && set.others?.[act.held.who];
      if (other) other.root.removeFromParent();
      for (const [who, was] of act.hidden) if (set.actors[who]) set.actors[who].root.visible = was;
      focus(shotDof);
    }
    for (const sheet of Object.values(set.papers ?? {})) sheet.visible = false;
    if (set.hand) set.hand.root.visible = false;
    if (set.tackle) set.tackle.visible = false;
    camera.fov = fov;
    camera.updateProjectionMatrix();
    act = null;
  }

  /** Something to do in this picture (hold.js). at() is where the verb stands, in the screen's pixels. */
  function start(current, want) {
    clearAct();
    // the real one is in this room: the hand goes to it
    const real = want.anchor && current.data.anchors[want.anchor];
    if (real) want = {...want, target:want.anchor, prop:undefined};
    let held = null;
    if (want.prop === 'clasp') {
      const {who = 'sil', from = [-1.7, .6]} = want.opts ?? {};
      held = {clasp:true, who, from, grip:'cup', at:[.14, .02]};
      const other = current.others?.[who];
      if (other) current.scene.add(other.root);
    } else if (want.prop) {
      held = current.things?.thing(want.prop, want.opts);
      if (!held) return null;
      held.set(0, time);
      current.scene.add(held.holder);
    }
    // there is only one of her lantern: while it is in your hand it is not also on the table
    const doubles = [];
    if (want.prop === 'lantern') current.scene.traverse(o => {
      if (o.visible && o.name === 'Afterlight · Oda Venn' && !within(o, held.holder) && !within(o, current.things.swatch)) doubles.push(o);
    });
    const gone = (held || real) && !want.offer ? [HANDS[current.name] ?? 'mara', ...(held?.clasp ? [held.who] : [])] : [];
    const hidden = gone.filter(who => current.actors[who]).map(who => [who, current.actors[who].root.visible]);
    const now = act = {...want, held, doubles, hidden, set:current, fov:camera.fov, p:0, shown:0, age:0, done:0, at:new T.Vector3(), rest:new T.Vector3()};
    // an offer with nothing to offer is not made
    if (!held && !thing(current, want.target, now.at)) {
      if (want.offer) { act = null; return null; }
      camera.updateMatrixWorld();
      inView(0, -.45, 1.4, now.at);
    }
    return {
      at() {
        // beside a thing of your own, never on it
        const point = held ? tmp2.set(held.at[0] - (held.clasp ? .4 : .42), held.at[1] + .08, 0) : now.at.clone().project(camera);
        const x = T.MathUtils.clamp((point.x + 1) / 2, .12, .88), y = T.MathUtils.clamp((1 - point.y) / 2 - (held ? 0 : .05), .16, .64);
        return {x:canvas.offsetLeft + x * canvas.clientWidth, y:canvas.offsetTop + y * canvas.clientHeight};
      },
      progress(p, done) { now.p = p; if (done && !now.done) now.done = now.age || .001; },
      end() { if (act === now) clearAct(); },
    };
  }

  return {start, update, clear:clearAct};
}
