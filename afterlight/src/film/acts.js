// The verbs: what is held up to be looked at, the hand, the things worked on and the camera that works with them.
// hold.js draws the button and says how far along it is; this moves the picture and the world.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createLantern } from '../lantern-model.js';
import { createHand } from './sets/hand.js';
import { makePaper } from './sets/paper.js';

// What is held up to be looked at in each place (hold.js MOMENTS).
export const PAPERS = {lane:['order', 'tag'], wheelhouse:['photo', 'order']};
export const HANDS = ['lane', 'quay', 'wheelhouse', 'memory'];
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
    if (HANDS.includes(name)) {
      set.hand = await createHand(renderer).catch(error => (console.warn('Afterlight hand missing', error), null));
      if (set.hand) scene.add(set.hand.root);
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

export function createActs({camera, canvas, lens, speaker, motion}) {
  const tmp = new T.Vector3(), tmp2 = new T.Vector3(), lookAt = new T.Vector3();
  let time = 0;
  let act = null;
  const spot = new T.Vector3(), from = new T.Vector3(), aimed = new T.Vector3();
  const smooth = k => { const t = Math.min(1, Math.max(0, k)); return t * t * (3 - 2 * t); };

  function thing(set, target, out) {
    if (target === 'engine') return out.copy(set.anchor('sil_helm').p).add(tmp.set(.5, .9, -.3));
    if (target === 'lantern' && set.data.lantern) return set.data.lantern.getWorldPosition(out).add(tmp.set(0, .17, 0));
    if (target === 'lantern' && set.props) return set.props.mark('lamp', out);
    if (set.data.anchors[target]) return out.copy(set.anchor(target).p);
    const who = set.actors[speaker()]?.root.visible ? set.actors[speaker()] : Object.values(set.actors).find(a => a.root.visible);
    return who ? who.head(out) : out.set(0, 1.3, -1);
  }

  function update(set, dt, now) {
    time = now;
    if (!act) return;
    if (act.set !== set) { act.set = set; act.fov = camera.fov; }
    // your own hand on your own thing: nobody stands between
    if (!act.offer && VIEWS[act.target] && act.world !== 'together') for (const a of Object.values(set.actors)) a.root.visible = false;
    const {target, world, paper, kind} = act;
    act.age += dt;
    act.shown += (act.p - act.shown) * Math.min(1, dt * 12);
    const k = act.shown, come = motion() ? smooth(act.age / .9) : 1;
    if (!act.offer && VIEWS[target]) {
      thing(set, target, spot);
      from.copy(spot).add(tmp.fromArray(world === 'together' ? [0, .35, 2.7] : VIEWS[target]));
      camera.position.lerp(from, come);
      aimed.copy(lookAt.copy(spot)).sub(camera.position).normalize();
      camera.getWorldDirection(tmp);
      camera.lookAt(tmp.lerp(aimed, come).add(camera.position));
      camera.fov = T.MathUtils.lerp(act.fov, 34, come);
      lens.set({dof:{focus:camera.position.distanceTo(spot), aperture:.25}});
    } else if (kind === 'look' && !paper) { // lean in and look
      thing(set, target, spot);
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
    } else if (!paper) thing(set, target, spot);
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
      set.hand.root.visible = !act.offer && world !== 'together' && !(act.done && act.age > act.done + .5);
      if (set.hand.root.visible) {
        const distance = camera.position.distanceTo(spot);
        const near = held || world === 'line' || world === 'plug' ? distance : Math.min(distance, .3 / (.62 * tan));
        tmp2.copy(spot).sub(camera.position).setLength(near).add(camera.position);
        // coming in from below, and drawn after it arrives
        tmp2.addScaledVector(tmp.setFromMatrixColumn(camera.matrixWorld, 1), -(1 - smooth(act.age / .5)) * near * tan);
        const twist = kind === 'turn' ? k * 2.6 : 0;
        set.hand.pose(camera, tmp2, held ? .5 : smooth(k * 2), twist);
      }
    }
  }

  function clearAct() {
    if (!act) return;
    const {set, fov} = act;
    if (act.world === 'together') for (const actor of Object.values(set.actors)) for (const limb of ['left', 'right']) actor.person?.reach(limb, null);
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
    const mine = act = {...want, set:current, fov:camera.fov, p:0, shown:0, age:0, done:0, at:new T.Vector3()};
    thing(current, want.target, mine.at);
    return {
      at() {
        const point = mine.at.clone().project(camera);
        const x = T.MathUtils.clamp((point.x + 1) / 2, .12, .88), y = T.MathUtils.clamp((1 - point.y) / 2 - .05, .16, .64);
        return {x:canvas.offsetLeft + x * canvas.clientWidth, y:canvas.offsetTop + y * canvas.clientHeight};
      },
      progress(p, done) { mine.p = p; if (done && !mine.done) mine.done = mine.age || .001; },
      end() { if (act === mine) clearAct(); },
    };
    }

  return {start, update, clear:clearAct};
}
