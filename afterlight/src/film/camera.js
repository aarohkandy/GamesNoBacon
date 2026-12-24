// Choosing and moving the camera: which setup a line gets (the shot list in shots.js, the hand-set moves in
// moves.js, an ending's own picture), where it stands, the light that goes with it and how it moves while it holds.
import * as T from 'three';
import { shotFor } from './shots.js';
import { moveFor } from './moves.js';
import { framing } from './endings.js';
import { makeProp } from './props.js';

export const UP = T.Object3D.DEFAULT_UP;
export const vec = p => new T.Vector3(...p);
export const flat = v => v.setY(0).normalize();
export const DIM = .45;
// how soft the background goes: at full strength the far windows turned into big dots
const SOFT = .4;
// The sea gate is one place seen from a few fixed marks: [camera, target, fov].
const gate = {
  'insert:wheel':[[.95, 1.42, .75], [-.15, 1.1, -.9], 30],
  'insert:water':[[1.5, 1.35, 1.5], [.1, .15, -.7], 34],
  'profile:oda':[[-2.3, 1.45, -.15], [.15, 1.3, -.7], 30],
  'ots:oda':[[1.25, 1.55, 1.9], [0, 1.15, -.9], 32],
  'ots:ines':[[-.85, 1.68, .55], [1.45, 1.35, -2.4], 30],
  'wide:oda':[[.7, 1.6, 3], [.4, 1.15, -1.6], 36],
};
// One establishing angle per set that no other set has: [camera, target, fov]. Used where nobody is speaking.
const SIGNATURE = {
  office:[[-1.15, 1.4, -1.05], [-.27, 1.3, .85], 32], // from behind the desk lamp
  ward:[[-3.4, 1.15, -.75], [0, 1.05, -.2], 36], // low along the beds
  heights:[[0, 1.85, 4.3], [.35, 1.25, -1], 32], // wide from behind them, the lit city beyond
  tower:[[.5, 1.75, -4.1], [.3, 1.25, .2], 36], // through the window from outside
};
// The tight close-up, kept for the strongest lines only. false puts them back on the normal close-up.
const TIGHT = true;
const STRONG = ['wake:3', 'home:1', 'wick:2', 'little:4', 'advance-tag:0', 'spire-needle:0', 'spire-pledge:1'];
// The lane, line by line: over her shoulder at the lit door, closer, the lantern on the step, her bag.
const hand = (from, to, at, fov) => ({from:{p:from, at}, to:{p:to, at}, fov, secs:9});
const LANE = [
  hand([.95, 1.66, -7.7], [.8, 1.63, -8.1], [-.12, 1.3, -10.9], 34),
  hand([1.25, 1.55, -9.0], [1.1, 1.53, -9.15], [-.1, 1.28, -10.5], 36),
  hand([-.5, .95, -9.3], [-.3, .9, -9.55], [.3, .55, -10.6], 32),
  hand([-.3, 1.5, -8.6], [-.45, 1.4, -8.9], [-1.05, .72, -10.0], 32),
];
// The crane up to what is left of the night, and his wife's memory of the kitchen by day.
const HAND = {
  'lane:returns':LANE,
  'quay:wick':[hand([-1, 1.55, -8], [-.75, 2.3, -9], [5, 3.7, -28], 32)],
  'kitchen:returns':[null, null, {...hand([.1, 1.55, .72], [0, 1.5, .3], [-.3, 1.1, -1.2], 46), lantern:true}],
};
/** fit(close) sets how many pixels the next shot is drawn with. */
export function createCamera({camera, lens, canvas, fit}) {
  const ray = new T.Raycaster();
  const tmp = new T.Vector3(), tmp2 = new T.Vector3(), lookAt = new T.Vector3();
  let shot = null, shotTime = 0, ending = null;

  function dropEnding() {
    ending?.forEach(prop => { prop.removeFromParent(); prop.userData.dispose(); });
    ending = null;
  }

  /** The last picture of an ending: one object, one light on it, one move (endings.js). */
  function stageEnding(set, row, cast) {
    const prop = makeProp(row.prop.kind, row.prop.color, row.prop.count);
    const big = prop.userData.radius > .4;
    const {anchors} = set.data;
    const person = set.actors[cast[0]]?.root;
    const P = !big && (anchors.table || anchors.bench) ? set.anchor(anchors.table ? 'table' : 'bench').p
      : set.name === 'quay' ? set.anchor('gangway').p.clone().add(tmp.set(-.9, 0, 1.4))
        : person.position.clone().add(tmp.set(Math.sin(person.rotation.y) * .9, 0, Math.cos(person.rotation.y) * .9));
    prop.position.copy(P);
    set.scene.add(prop);
    ending = [prop];
    const f = framing(row.framing, P, prop.userData.radius);
    if (f.door) {
      const door = makeProp('doorway', 0x3a2c20);
      door.position.fromArray(f.door.p);
      door.scale.setScalar(f.door.s);
      set.scene.add(door);
      ending.push(door);
    }
    // indoors there is no port to crane out over: rise a little and stay on the object
    if (row.framing === 'crane' && !['quay', 'deck', 'heights', 'market'].includes(set.name)) {
      f.to = {p:[f.from.p[0], f.from.p[1] + .7, f.from.p[2]], at:f.from.at};
    }
    // keep the camera this side of the walls (measured from the object, not from a far view)
    const on = vec(f.from.at);
    for (const end of [f.from, f.to]) {
      const from = vec(end.p), distance = on.distanceTo(from);
      const free = clear(set, on, from);
      if (free < distance) end.p = from.sub(on).setLength(Math.max(.5, free)).add(on).toArray();
    }
    // the object is the subject: anyone standing between it and the lens steps out of the picture
    for (const who of cast) {
      const root = set.actors[who]?.root;
      if (!root) continue;
      const blocks = [f.from, f.to].some(end => {
        const x = end.p[0] - P.x, z = end.p[2] - P.z, length = x * x + z * z || 1;
        const t = ((root.position.x - P.x) * x + (root.position.z - P.z) * z) / length;
        return t > .1 && t < 1.3 && Math.hypot(root.position.x - P.x - x * t, root.position.z - P.z - z * t) < .42;
      });
      if (blocks || row.alone || !shows(set, f, who)) root.visible = false;
    }
    if (row.noCrowd) set.data.group.traverse(o => { if (o.name === 'crowd') o.visible = false; });
    // where asked, the crane starts far enough along that every head is in from the first frame
    const kept = !row.whole ? [] : cast.filter(who => set.actors[who]?.root.visible);
    for (let i = 0; i < 4 && !kept.every(who => shows(set, {...f, to:f.from}, who)); i++)
      f.from = {...f.from, p:f.from.p.map((n, k) => n + (f.to.p[k] - n) / (4 - i))};
    light(set, tmp2.copy(P).setY(P.y + prop.userData.height / 2).clone(), new T.Vector3(0, 0, 1), new T.Vector3(1, 0, 0), .55);
    return {move:f, fov:f.fov, aperture:.7, lamp:{p:P.clone().add(tmp.set(.45, prop.userData.height + .4, .35)), power:.9}, fill:{at:P.clone(), from:vec(f.from.p)}};
  }

  /** Does the camera a move ends on still see the person speaking? */
  function shows(set, m, who) {
    const actor = set.actors[who];
    if (!actor?.root.visible || m.hide?.includes(who)) return true;
    const head = actor.head(new T.Vector3()), from = vec(m.to.p);
    camera.position.copy(from);
    camera.fov = m.fov;
    camera.lookAt(vec(m.to.at));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const at = head.clone().project(camera);
    return Math.abs(at.x) < .9 && Math.abs(at.y) < .9 && at.z < 1 && clear(set, head, from) >= head.distanceTo(from) - .2;
  }

  /** A hand-set camera (moves.js) for one line. */
  function stageMove(set, m) {
    for (const who of m.hide ?? []) if (set.actors[who]) set.actors[who].root.visible = false;
    for (const [who, yaw] of Object.entries(m.turn ?? {})) if (set.actors[who]) set.actors[who].root.rotation.y = yaw;
    set.data.hold?.(m.wheel ?? null);
    const at = vec(m.to.at);
    const face = flat(vec(m.to.p).sub(at));
    const side = new T.Vector3().crossVectors(UP, face).normalize();
    if (m.lantern) set.key.intensity = set.rim.intensity = 0;
    else if (set.name === 'memory') { // gate light behind, a low soft fill so skin and cloth read
      set.key.position.copy(vec(m.to.p)).add(tmp.set(-.8, .5, 0));
      set.key.target.position.copy(at);
      set.key.intensity = 4;
      set.rim.position.copy(at).addScaledVector(face, -1.6).add(tmp.set(.6, 1.8, 0));
      set.rim.target.position.copy(at);
      set.rim.intensity = 18;
    } else light(set, at, face, side, .9);
    return {move:m, fov:m.fov, aperture:.7};
  }

  /** Mara's own eyes on the person she was choosing about (kept.js). */
  function stageEyes(set, on) {
    const mara = set.actors.mara;
    const pos = mara ? mara.head(new T.Vector3()) : vec([0, 1.55, 1.4]);
    const who = set.actors[on];
    let target;
    if (who?.root.visible) target = who.head(new T.Vector3());
    else {
      target = set.props ? set.props.mark('lamp', new T.Vector3()) : set.anchor('table').p.clone();
      pos.copy(target).add(tmp.set(.25, .35, .8));
    }
    if (mara) mara.root.visible = false;
    light(set, target, flat(pos.clone().sub(target)), new T.Vector3(1, 0, 0), .8);
    return {pos, target, fov:52, aperture:.6, focus:pos.distanceTo(target)};
  }

  // How far the camera can stand before something in the set is in the way.
  function clear(set, from, to) {
    const distance = from.distanceTo(to);
    ray.set(from, tmp2.subVectors(to, from).normalize());
    ray.far = distance;
    ray.camera = camera;
    const hit = ray.intersectObject(set.data.group, true)
      .find(h => {
        const mesh = /** @type {any} */ (h.object);
        return mesh.isMesh && h.distance > .12 && !mesh.material?.transparent && mesh.visible;
      });
    return hit ? hit.distance - .1 : distance;
  }

  function light(set, subject, face, side, strength = 1) {
    const {key, rim} = set;
    key.position.copy(subject).addScaledVector(face, .9).addScaledVector(side, -1.05).addScaledVector(UP, .55);
    key.target.position.copy(subject).addScaledVector(UP, -.15);
    // soft key, strong rim: the edge of the head carries the shape, not the skin
    key.intensity = 5 * strength;
    rim.position.copy(subject).addScaledVector(face, -1).addScaledVector(side, -.55).addScaledVector(UP, .65);
    rim.target.position.copy(subject).addScaledVector(UP, -.2);
    rim.intensity = 13 * strength;
  }

  // One setup from the shot list, as camera position, target and lens.
  function frame(set, want, cast) {
    const mark = set.name === 'memory' && gate[want.key];
    if (mark) { // nine years ago: real people, the gate light behind them
      const [from, to, fov] = mark;
      const pos = vec(from), target = vec(to);
      set.key.position.copy(pos).add(tmp.set(-.8, .5, 0)); // a low soft fill so skin and cloth read
      set.key.target.position.copy(target);
      set.key.intensity = 4;
      set.rim.position.copy(target).addScaledVector(flat(target.clone().sub(pos)), 1.6).add(tmp.set(.6, 1.8, 0));
      set.rim.target.position.copy(target);
      set.rim.intensity = 18;
      return {pos, target, fov, aperture:.5, focus:pos.distanceTo(target)};
    }
    // no lantern on a table here: a close-up of whoever carries it, not their coat
    if (want.kind === 'insert' && want.on === 'lantern' && !set.props && !set.data.anchors.lantern) {
      want = {kind:'cu', on:cast.includes('mara') ? 'mara' : cast[0]};
    }
    // a hand on its own reads as a coat with no head: show the person
    if (want.kind === 'insert' && want.on === 'hands') want = {kind:'cu', on:cast.includes('sil') ? 'sil' : cast[0]};
    if (want.on === 'radio') for (const name of cast) if (set.actors[name]) set.actors[name].root.visible = false;
    const who = set.actors[want.on] ?? set.actors[cast[0]];
    const otherName = cast.find(n => n !== who.name);
    const other = otherName ? set.actors[otherName] : null;
    const A = who.head(new T.Vector3());
    const B = other ? other.head(new T.Vector3())
      : A.clone().add(tmp.set(Math.sin(who.root.rotation.y), 0, Math.cos(who.root.rotation.y)).multiplyScalar(1.6));
    const face = flat(B.clone().sub(A));
    // one side of the line for every angle, so eyelines never cross
    const first = set.actors[cast[0]], second = set.actors[cast[1]];
    const axis = first && second ? flat(second.root.position.clone().sub(first.root.position)) : face;
    const side = new T.Vector3().crossVectors(UP, axis).normalize();
    const pos = new T.Vector3(), target = new T.Vector3();
    let fov, aperture = 0, subject = A, subjectFace = face, strength = 1;
    const at = (from, ...parts) => {
      pos.copy(from);
      for (const [v, k] of parts) pos.addScaledVector(v, k);
    };
    // the other rooms turn her to the other side from one scene to the next
    if (set.flip) side.negate();
    if (want.kind === 'signature') {
      const [from, to, angle] = SIGNATURE[set.name];
      pos.copy(vec(from)); target.copy(vec(to));
      light(set, A, flat(pos.clone().sub(A)), side, 1);
      return {pos, target, fov:angle, aperture:.25, focus:pos.distanceTo(A), fill:{at:A.clone(), from:pos.clone()}};
    }
    if (want.kind === 'cu' || want.kind === 'profile') {
      // three quarters or profile: never a face straight down the lens
      // medium close, never tighter: head and shoulders with the port behind
      const angle = want.kind === 'profile' ? 1.4 : 1.08;
      at(A, [face, Math.cos(angle) * 2.35], [side, Math.sin(angle) * 2.35], [UP, .04]);
      target.copy(A).addScaledVector(face, .45).addScaledVector(UP, -.13); // her on a third, looking into the frame
      fov = 24; aperture = .8;
    } else if (want.kind === 'ots') {
      // behind the listener's shoulder, on the speaker
      at(B, [face, 1.1], [side, 1.15], [UP, .14]);
      target.copy(A).addScaledVector(side, .05).addScaledVector(UP, -.25);
      subjectFace = face;
      fov = 29; aperture = .7;
    } else if (want.kind === 'choose') {
      // the speaker alone, three quarters, in the middle third: the answers hang either side.
      // She turns 25 degrees toward us, so the face is not lost over the edge of the picture.
      const turned = face.clone().multiplyScalar(Math.cos(.44)).addScaledVector(side, Math.sin(.44));
      who.root.rotation.y = Math.atan2(turned.x, turned.z);
      who.root.updateMatrixWorld(true);
      who.head(A);
      subjectFace = turned;
      at(A, [face, Math.cos(.75) * 1.9], [side, Math.sin(.75) * 1.9], [UP, .05]);
      target.copy(A).addScaledVector(UP, -.14);
      fov = 24; aperture = .9;
    } else if (want.kind === 'tight') {
      at(A, [face, Math.cos(.85) * 1.35], [side, Math.sin(.85) * 1.35], [UP, .02]);
      target.copy(A).addScaledVector(face, .07).addScaledVector(UP, -.07);
      fov = 22; aperture = .9;
    } else if (want.kind === 'insert') {
      const radio = want.on === 'radio';
      const holder = set.actors[cast.includes('sil') && want.on === 'hands' ? 'sil' : cast[0]];
      if (want.on === 'lantern' && set.props) set.props.mark('lamp', target);
      else if (set.data.anchors[want.on]) target.copy(set.anchor(want.on).p);
      else holder.hand(target);
      if (want.on === 'water' || want.on === 'wheel') {
        at(target, [side, 1.7], [face, .4], [UP, want.on === 'water' ? .75 : .25]);
        fov = 34;
      } else {
        at(target, [side, .72], [face, .3], [UP, radio ? .14 : .42]);
        fov = 28;
      }
      subject = target.clone();
      aperture = 1.1; strength = .45;
    } else if (want.kind === 'bag') {
      set.props.mark('key', target);
      const toward = tmp.set(Math.sin(set.props.group.rotation.y), 0, Math.cos(set.props.group.rotation.y));
      at(target, [toward, .72], [UP, .62]);
      target.addScaledVector(UP, -.02);
      subject = target.clone(); subjectFace = toward.clone(); fov = 30; strength = .4;
    } else {
      const middle = A.clone().lerp(B, .5);
      const wide = want.kind === 'wide';
      at(middle, [side, wide ? 4.4 : 2.9], [face, wide ? -1.5 : 0], [UP, wide ? .45 : -.05]);
      target.copy(middle).addScaledVector(UP, wide ? -.45 : -.22);
      subject = middle;
      fov = wide ? 36 : 30;
    }
    // if the set is in the way, try the mirror side, else come closer
    const distance = pos.distanceTo(target);
    let free = clear(set, target, pos);
    if (free < distance) {
      const mirrored = pos.clone().sub(target);
      mirrored.addScaledVector(side, -2 * mirrored.dot(side)).add(target);
      const other2 = clear(set, target, mirrored);
      if (other2 >= distance) { pos.copy(mirrored); side.negate(); }
      else pos.sub(target).setLength(Math.max(.55, free)).add(target);
    }
    light(set, subject, subjectFace, side, strength);
    const look = ['cu', 'profile', 'ots', 'choose', 'tight'].includes(want.kind) ? subject.clone() : null;
    // wider shots still get a soft light on the face that matters
    const fill = !look && ['two', 'wide'].includes(want.kind) ? {at:subject.clone(), from:pos.clone()} : undefined;
    return {pos, target, fov, aperture, look, fill, front:subjectFace.clone(), kind:want.kind, focus:pos.distanceTo(want.kind === 'ots' ? A : target)};
  }

  // From the quay, the Quince and her skipper to the right of the title.
  function titleShot(set) {
    const sil = set.actors.sil.head(new T.Vector3());
    const goal = set.anchor('gangway').p;
    const pos = goal.clone().add(tmp.set(-.9, 1.9, 9.5));
    const target = sil.clone().add(tmp.set(-2.6, .1, 0));
    light(set, sil, flat(pos.clone().sub(sil)), new T.Vector3(1, 0, 0), 1.3);
    return {pos, target, fov:34, aperture:.25, focus:pos.distanceTo(sil)};
  }

  /** Someone whose head is outside the picture stands there as a headless body: out they go, unless they are
   *  speaking or are the shoulder an over-the-shoulder shot looks past. Never everyone. */
  function unbehead(set, cast, speaker) {
    const views = shot.move ? [shot.move.from, shot.move.to].map(v => [vec(v.p), vec(v.at)]) : [[shot.pos, shot.target]];
    const there = cast.map(who => [who, set.actors[who]]).filter(([, actor]) => actor?.root.visible);
    const heads = new Map(there.map(([who, actor]) => [who, actor.head(new T.Vector3())]));
    const framed = who => views.some(([from, at]) => {
      camera.position.copy(from);
      camera.lookAt(at);
      camera.updateMatrixWorld();
      const p = heads.get(who).clone().project(camera);
      return Math.abs(p.x) < .98 && Math.abs(p.y) < .98 && p.z < 1;
    });
    const shoulder = shot.kind !== 'ots' ? null : there.filter(([who]) => who !== speaker)
      .sort((a, b) => heads.get(a[0]).distanceTo(views[0][0]) - heads.get(b[0]).distanceTo(views[0][0]))[0]?.[0];
    const out = there.filter(([who]) => who !== speaker && who !== shoulder && !framed(who));
    if (out.length === there.length) return [];
    for (const [, actor] of out) actor.root.visible = false;
    return out.map(([, actor]) => actor);
  }

  function cut(set, next) {
    fit(/^(cu|ots|tight|profile|choose)$/.test(next.kind) || next.fov < 32);
    shot = next;
    shotTime = 0;
    // on a face, or filling an ending's object so it never sits in the dark; otherwise parked unlit
    const lit = next.look ?? next.fill?.at;
    if (set.look) {
      const toward = lit ? tmp.copy(next.fill?.from ?? next.pos).sub(lit) : UP;
      // the key comes from the side the face is turned to, so the hairline falls away into shade
      const yaw = Math.atan2(toward.x, toward.z), lights = a => Math.sin(a) * (next.front?.x ?? 0) + Math.cos(a) * (next.front?.z ?? 0);
      set.look.aim(lit ?? UP, toward, next.kind === 'choose' ? 1.3 : next.look ? .9 : next.fill ? .6 : 0, lights(yaw - .98) > lights(yaw + .98) ? -1 : 1);
      set.look.key.color.set(next.kind === 'choose' ? 0xffc27a : 0xf2ddc2);
      // while choosing, the key is the lantern's: warm, low, from the left of the picture
      if (next.kind === 'choose') set.look.key.position.copy(lit).addScaledVector(toward.normalize(), .8)
        .add(tmp.set(-toward.z, 0, toward.x).multiplyScalar(.75)).add(tmp.set(0, -.3, 0));
    }
    // and the lamp behind her is only an edge of warm light
    set.rimColor ??= set.rim.color.clone();
    set.rim.color.copy(set.rimColor);
    if (next.kind === 'choose') {
      set.rim.color.set(0xffb066);
      set.rim.position.copy(next.look).addScaledVector(flat(tmp.copy(next.pos).sub(next.look)), -1).add(tmp.set(0, .55, 0));
      set.rim.target.position.copy(next.look);
    }
    if (next.look) { set.key.intensity *= .35; set.rim.intensity = next.kind === 'choose' ? 14 : set.rim.intensity * DIM; }
    canvas.dataset.cam = [next.pos, next.target].map(v => v?.toArray().map(n => +n.toFixed(2)).join()).join(' ');
    camera.fov = next.fov;
    camera.updateProjectionMatrix();
    if (!next.move) lens.set({dof:next.aperture ? {focus:next.focus, aperture:next.aperture * SOFT} : null});
  }

  /** Picks and cuts to the picture for a line. api.shotKey remembers it, so the next is not the same. */
  function take(api, loaded, spec, {cast, name, last, row, speaker}) {
    const {node = {}, art = ''} = spec;
    // moves.js is set-local: not for a borrowed set, an insert or a choice
    const doorstep = !spec.choosing && !spec.insert && HAND[loaded.name + ':' + node.id]?.[spec.line];
    const move = !spec.insert && !spec.choosing && loaded.name === name && !last && !(TIGHT && STRONG.includes(node.id + ':' + spec.line)) && moveFor(node.id, spec.line);
    if (spec.title) cut(loaded, titleShot(loaded));
    else if (spec.pov) {
      cut(loaded, stageEyes(loaded, spec.face.on));
      for (const who of spec.hide ?? []) if (loaded.actors[who]) loaded.actors[who].root.visible = false;
    } else if (last) {
      api.shotKey = 'ending';
      cut(loaded, stageEnding(loaded, row, cast));
    } else if (doorstep) {
      api.shotKey = 'doorstep';
      cut(loaded, stageMove(loaded, doorstep));
    } else if (move && shows(loaded, move, speaker)) {
      api.shotKey = 'move';
      cut(loaded, stageMove(loaded, move));
    } else {
      let want;
      const item = ['pencil', 'key', 'lamp', 'letters'].includes(spec.insert) && loaded.props;
      if (spec.insert === 'bag' && loaded.props) want = {kind:'bag', on:'mara', key:'bag'};
      else if (spec.insert) want = {kind:'insert', on:item ? 'lantern' : spec.insert, key:'insert:' + spec.insert};
      else if (/^ferry-(account|forgery|promise)$/.test(node.id) && !spec.line) want = {kind:'cu', on:'mara', key:'cu:mara'}; // the wide is behind a cupboard or a post
      else want = shotFor({set:loaded.name, art, speaker:spec.speaker ?? '', cast, line:spec.line, prev:api.shotKey, choosing:spec.choosing});
      loaded.flip = ['office', 'ward', 'heights', 'tower', 'vault'].includes(loaded.name) && [...node.id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 2 === 1;
      if (SIGNATURE[loaded.name] && ['wide', 'two', 'profile'].includes(want.kind) && !spec.choosing) want = {...want, kind:'signature'};
      api.shotKey = want.key;
      if (spec.choosing && ['ots', 'cu', 'profile'].includes(want.kind)) want = {...want, kind:'choose'};
      else if (TIGHT && ['ots', 'cu', 'profile'].includes(want.kind) && STRONG.includes(node.id + ':' + spec.line)) want = {...want, kind:'tight'};
      cut(loaded, frame(loaded, want, cast));
      if (item) {
        loaded.props.mark(spec.insert, shot.target);
        shot.pos.copy(shot.target).add(spec.choosing ? tmp.set(.18, .46, .78) : tmp.set(.12, .34, .42));
        // leave the left of frame for the words
        shot.target.x -= .11;
        shot.focus = shot.pos.distanceTo(shot.target);
        cut(loaded, shot);
      }
    }
  }

  /** The push-in and hand-held breath, or the set move; returns the move when there is one. */
  function follow(time, sway, squeeze) {
    const move = shot?.move;
    if (move) {
      const t = Math.min(1, shotTime / move.secs), k = sway ? t * t * (3 - 2 * t) : 1;
      camera.position.fromArray(move.from.p).lerp(tmp.fromArray(move.to.p), k);
      lookAt.fromArray(move.from.at).lerp(tmp.fromArray(move.to.at), k);
      if (move.hand) {
        camera.position.x += (Math.sin(time * 1.7) * .006 + Math.sin(time * 3.9) * .002) * sway;
        camera.position.y += Math.sin(time * 2.3) * .005 * sway;
      }
      camera.lookAt(lookAt);
      lens.set({dof:{focus:camera.position.distanceTo(lookAt), aperture:shot.aperture * SOFT}});
    } else if (shot) {
      // slow push-in and a breathing, hand-held frame; still for reduced motion
      const k = Math.min(1, shotTime / 11);
      let push = .085 * k * (2 - k) * sway;
      if (squeeze && sway) push += squeeze.push / Math.max(1, shot.focus);
      camera.position.lerpVectors(shot.pos, shot.target, push);
      camera.position.x += (Math.sin(time * .83) * .004 + Math.sin(time * 2.1) * .0016) * sway;
      camera.position.y += Math.sin(time * 1.55) * .0032 * sway;
      camera.position.z += Math.sin(time * .61) * .0035 * sway;
      camera.lookAt(tmp.copy(shot.target).addScaledVector(UP, Math.sin(time * 1.07) * .003 * sway));
    }
    return move;
  }

  return {
    get shot() { return shot; },
    reset() { shot = null; },
    advance(dt) { shotTime += dt; },
    consider(set, want, cast) { cut(set, frame(set, want, cast)); },
    take, follow, clear, unbehead, dropEnding,
  };
}
