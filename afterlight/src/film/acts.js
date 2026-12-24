// The verbs: what is held up to be looked at, the hand, the things worked on and the camera that works with them.
// hold.js draws the button and says how far along it is; this moves the picture and the world.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createLantern } from '../lantern-model.js';
import { createHand } from './hand.js';
import { makePaper } from './sets/paper.js';
import { createThings } from './things.js';
import { takeKey } from './lift.js';
import { findDesk, readPaper } from './read.js';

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

/** Wrist to shoulder of the arm that hand.js cuts, in metres, at size 1. */
export const ARM = .5;
/** Where the hand is drawn for a thing at `y` (-1..1, up) of the picture and `far` metres away: near enough
    and low enough that the arm always leaves the frame and never ends inside it. */
export function handPlace(y, far, fov) {
  const depth = Math.min(far, NEAR);
  return {depth, size:Math.min(1, depth / 1.1 * Math.tan(fov * Math.PI / 360) / Math.tan(Math.PI / 12)), y:Math.min(y, .2)};
}

const canvasTexture = (w, h, draw) => {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'));
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
};

/** The line, the water it throws off, and the small catch of light on a thing that waits to be used. */
function outfit(set) {
  const lay = canvasTexture(64, 64, g => { // three twisted strands
    g.fillStyle = '#cbb07c';
    g.fillRect(0, 0, 64, 64);
    g.strokeStyle = '#5e4a2a';
    g.lineWidth = 7;
    for (let x = -64; x < 128; x += 21.33) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 40, 64); g.stroke(); }
  });
  if (lay) { lay.wrapS = lay.wrapT = T.RepeatWrapping; lay.repeat.set(26, 1); }
  const hemp = new T.MeshStandardMaterial({color:0xffffff, map:lay, roughness:1, emissive:0x3a2e1c, emissiveMap:lay});
  // built with a real tube, so the shader it compiles is the one it is drawn with
  const rope = set.rope = new T.Mesh(new T.TubeGeometry(new T.LineCurve3(new T.Vector3(), new T.Vector3(0, 1, 0)), 1, .014, 7), hemp);
  const dots = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array(90 * 3), 3));
  const spray = set.spray = new T.Points(dots, new T.PointsMaterial({color:0xcfe4ee, size:.016, transparent:true, opacity:.8, depthWrite:false}));
  const shine = canvasTexture(64, 64, g => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,236,190,.9)');
    r.addColorStop(.3, 'rgba(255,214,140,.25)');
    r.addColorStop(1, 'rgba(255,200,120,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
  });
  const glint = set.glint = new T.Sprite(new T.SpriteMaterial({map:shine, transparent:true, opacity:0, depthWrite:false, depthTest:false,
    blending:T.AdditiveBlending}));
  // where a place has nothing to set a thing down on: a crate of dark boards under it
  const grain = canvasTexture(256, 256, g => {
    g.fillStyle = '#3b2b1e';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 220; i++) {
      const y = i * 53.7 % 256;
      g.strokeStyle = i % 2 ? 'rgba(20,12,6,.35)' : 'rgba(120,88,56,.22)';
      g.lineWidth = 1 + i * 7 % 3;
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(80, y + i % 5 - 2, 170, y - i % 7 + 3, 256, y);
      g.stroke();
    }
    g.fillStyle = 'rgba(8,5,3,.7)';
    for (const x of [64, 192]) g.fillRect(x, 0, 2, 256);
  });
  const board = set.board = new T.Mesh(new T.BoxGeometry(1, 1, 1),
    new T.MeshStandardMaterial({color:grain ? 0xffffff : 0x3b2b1e, map:grain, roughness:.8}));
  for (const object of [rope, spray, glint, board]) {
    object.visible = false;
    object.frustumCulled = false;
    set.scene.add(object);
  }
}

/** A left arm: a right one seen in a glass that stands upright through the point it holds. */
function mirrored(scene, hand) {
  const glass = new T.Group();
  glass.matrixAutoUpdate = false;
  glass.add(hand.root);
  scene.add(glass);
  return {...hand, glass};
}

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
    photo.position.copy(anchor('table').p).add(tmp.set(-.2, .008, -.06));
    photo.rotation.set(-Math.PI / 2, 0, -.3);
    order.position.copy(anchor('table').p).add(tmp.set(.04, .006, -.16));
    order.rotation.set(-Math.PI / 2, 0, .35);
    photo.visible = order.visible = true;
    scene.add(photo, order);
  }
  const failed = error => (console.warn('Afterlight hand missing', error), null);
  set.hand = await createHand(renderer, HANDS[name]).catch(failed);
  if (set.hand) scene.add(set.hand.root);
  set.things = await createThings({renderer, quality, scene}).catch(failed);
  const compile = hand => hand?.root.traverse(mesh => { // their shaders, built in this place's light before anyone reaches out
    if (!mesh.isSkinnedMesh || !set.things) return;
    const copy = new T.SkinnedMesh(mesh.geometry, mesh.material);
    copy.bind(mesh.skeleton, mesh.bindMatrix);
    copy.receiveShadow = mesh.receiveShadow;
    set.things.swatch.add(copy);
  });
  for (const who of OTHERS) {
    if (!others.has(who)) others.set(who, createHand(renderer, who).catch(failed));
    const hand = await others.get(who);
    compile(hand);
    if (hand) (set.others ??= {})[who] = hand;
  }
  outfit(set);
  if (name === 'memory') { // four hands on the gate wheel: hers, near, and the other woman's across it
    const made = await Promise.all(['oda', 'oda', 'ines', 'ines'].map(who => createHand(renderer, who, {pencil:false}).catch(failed)));
    if (made.every(Boolean)) {
      made.forEach(compile);
      set.wheelHands = [[made[0], -.32, [1.5, -1.9]], [made[1], .34, [1.7, .2]], [made[2], Math.PI - .3, [-1.7, 1.1]], [made[3], Math.PI + .34, [-1.8, -1]]]
        .map(([hand, at, from], i) => ({...(i % 2 ? mirrored(scene, hand) : (scene.add(hand.root), hand)), at, from, far:i > 1}));
    }
  }
  if (name === 'wheelhouse') { // the lantern going into its socket on the engine casing
    const stuff = set.tackle = new T.Group();
    stuff.visible = false;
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
    scene.add(stuff);
  }
}

const within = (object, root) => { for (let o = object; o; o = o.parent) if (o === root) return true; return false; };

/** @param {{camera:any, canvas?:any, lens:any, motion:any}} options */
export function createActs({camera, lens, motion}) {
  const tmp = new T.Vector3(), tmp2 = new T.Vector3(), lookAt = new T.Vector3();
  let time = 0;
  let act = null;
  const spot = new T.Vector3(), from = new T.Vector3(), aimed = new T.Vector3();
  const right = new T.Vector3(), up = new T.Vector3(), out = new T.Vector3(), mine = new T.Vector3(), theirs = new T.Vector3();
  const tilt = new T.Quaternion(), lean = new T.Euler();
  const smooth = k => { const t = Math.min(1, Math.max(0, k)); return t * t * (3 - 2 * t); };
  const since = stamp => stamp ? act.age - stamp : Infinity;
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
  const ndc = new T.Vector3();
  /** Put a hand on `point`, its arm running out of the picture. `elbow` in screen units, else below. */
  function pose(hand, point, opts, elbow, cam = camera) {
    ndc.copy(point).project(cam);
    const x = T.MathUtils.clamp(ndc.x, -.9, .9);
    hand.pose(cam, point, {...opts, from:elbow ?? [x + .6, -2.4]});
  }
  /** The same for a left arm (mirrored()): posed as a right one, seen in the glass through the point. */
  function poseLeft(hand, point, opts, elbow, cam = camera) {
    ndc.copy(point).project(cam);
    hand.pose(cam, point, {...opts, from:[2 * ndc.x - elbow[0], elbow[1]]});
    const n = tmp.setFromMatrixColumn(cam.matrixWorld, 0), d = 2 * n.dot(point);
    hand.glass.matrix.set(
      1 - 2 * n.x * n.x, -2 * n.x * n.y, -2 * n.x * n.z, d * n.x,
      -2 * n.y * n.x, 1 - 2 * n.y * n.y, -2 * n.y * n.z, d * n.y,
      -2 * n.z * n.x, -2 * n.z * n.y, 1 - 2 * n.z * n.z, d * n.z,
      0, 0, 0, 1);
    hand.glass.matrixWorldNeedsUpdate = true;
  }
  /** Somebody else's hand on the thing: when it takes two, or when it has to be done without you. */
  function theirHand(set, point, k) {
    const who = [act.helper, 'sil', 'teo', 'ines'].find(w => w && set.others?.[w] && (HANDS[set.name] ?? 'mara') !== w);
    if (!who) return;
    const hand = set.others[who];
    if (hand.root.parent !== set.scene) set.scene.add(hand.root);
    act.borrowed = hand;
    hand.root.visible = true;
    const near = handPlace(0, camera.position.distanceTo(point), camera.fov);
    axes();
    theirs.copy(point).addScaledVector(right, -.06 * near.size).addScaledVector(up, -(1 - smooth(k)) * .25);
    pose(hand, theirs, {grip:'grip', curl:1, size:near.size}, [-1.7, -1.6]);
  }

  /** Drops of water, out of one point or off the whole length of the line, for most of a second. */
  function spray(set, age) {
    const b = act.burst, t = b ? age - b.t : 9;
    set.spray.visible = t < .9;
    if (!set.spray.visible) return;
    const p = set.spray.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = (i * .618034) % 1, a = i * 2.39996, v = .25 + u * .9;
      tmp.copy(b.a);
      if (b.b) tmp.lerp(b.b, u);
      p.setXYZ(i, tmp.x + Math.cos(a) * v * t * .5, tmp.y + (.5 + u) * t * (b.b ? .7 : 1.8) - 3.2 * t * t, tmp.z + Math.sin(a) * v * t * .5);
    }
    p.needsUpdate = true;
    set.spray.material.opacity = .85 * (1 - t / .9);
  }

  const S = new T.Vector3(), C = new T.Vector3(), W = new T.Vector3(), end = new T.Vector3(), mid = new T.Vector3();
  /**
   * The line, out of your own eyes: thrown to you (catch) or fast in your hand against the swell (haul).
   * Leaves `spot` at the end of it.
   */
  function line(set) {
    const sil = set.actors[act.helper ?? 'sil'], me = set.actors[HANDS[set.name] ?? 'mara'];
    if (!act.pov) {
      const eye = me ? me.head(new T.Vector3()) : camera.position.clone();
      const aim = sil ? sil.head(new T.Vector3()) : eye.clone().add(camera.getWorldDirection(tmp).multiplyScalar(3));
      aim.y -= .35;
      // not so near that she fills the picture, not so far that the line is a thread
      tmp.copy(eye).sub(aim).setLength(T.MathUtils.clamp(eye.distanceTo(aim), 2.3, 3.6));
      eye.copy(aim).add(tmp);
      eye.y = Math.max(eye.y, aim.y + .3);
      const rail = set.data.anchors?.rail_mara; // where this place has a side to haul over
      const sea = rail ? new T.Vector3(Math.sin(rail.yaw), 0, Math.cos(rail.yaw)) : null;
      let look = aim, foul = null;
      if (sea) {
        const toward = aim.clone().sub(eye).setY(0).normalize(), way = toward.clone().addScaledVector(sea, 1.1).normalize();
        look = eye.clone().addScaledVector(way.clone().add(toward).normalize(), eye.distanceTo(aim));
        look.y = aim.y;
        foul = eye.clone().addScaledVector(way, 2.6);
        foul.y = eye.y - 1.25;
      }
      act.pov = {eye, aim, look, foul};
    }
    const haul = act.kind === 'haul', move = motion() ? 1 : 0;
    camera.position.copy(act.pov.eye);
    if (haul) camera.position.y += act.swell * .035 * move; // the deck under you
    camera.lookAt(lookAt.copy(haul ? act.pov.look : act.pov.aim).add(tmp.set(0, -.12, 0)));
    if (haul) camera.rotateZ(act.swell * .012 * move);
    camera.fov = 36 * (1 - .05 * act.grip);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    lens.set({dof:{focus:1.6, aperture:.06}});
    if (sil) {
      sil.root.visible = true;
      sil.hand(S);
      S.y = Math.min(S.y, sil.head(tmp).y - .35);
    } else S.copy(act.pov.aim);
    inView(.12, -.42, .62, C);
    // where it hits the water: short of you, and lower than anything you stand on
    W.copy(S).lerp(C, .6);
    W.y = Math.min(S.y, C.y) - .8;
    let coil = 0, sag = .06;
    if (haul) { // fast to something under the water: slack as the wave falls, a bar as it rises
      if (act.pov.foul) W.copy(act.pov.foul);
      else {
        W.copy(act.pov.eye).add(tmp.copy(act.pov.aim).sub(act.pov.eye).setY(0).setLength(2.4));
        W.y = act.pov.eye.y - 1.5;
      }
      S.copy(W);
      // hand over hand, and what is hauled stays hauled
      C.addScaledVector(up.setFromMatrixColumn(camera.matrixWorld, 1), -.05 * ((act.shown * 3.001) % 1));
      end.copy(C);
      sag = act.swell < 0 ? .3 : .015;
      if (since(act.jolt) < .5) { sag = .4; end.lerp(S, .25 * (1 - since(act.jolt) * 2)); } // it runs out through the glove
    } else if (act.done) {
      end.copy(C);
      sag = .02;
      if (act.story) end.y -= .4 * smooth(since(act.story)); // she lands it at your feet
    } else if (act.flight <= 1) {
      end.copy(S).lerp(C, act.flight);
      end.y += Math.sin(Math.PI * Math.min(1, act.flight)) * .55;
      coil = .2 * (1 - smooth(act.flight)); // the coil opens as it comes
    } else { // short of you: it slaps the water and she drags it back
      const g = act.flight - 1;
      if (g < .3) end.copy(C).lerp(W, smooth(g / .3));
      else {
        end.copy(W).lerp(S, smooth((g - .3) / .7));
        if (!act.slapped) { act.slapped = true; act.burst = {a:W.clone(), t:act.age}; }
      }
      sag = .12;
    }
    if (act.flight < 1) act.slapped = false;
    if (act.done && !act.tight) { act.tight = true; act.burst = {a:S.clone(), b:end.clone(), t:act.age}; } // water springs off it
    mid.copy(S).lerp(end, .5);
    mid.y -= sag;
    const curve = new T.QuadraticBezierCurve3(S.clone(), mid.clone(), end.clone());
    const points = [];
    axes();
    for (let i = 0; i <= 30; i++) {
      const u = i / 30, turns = u * Math.PI * 9, r = coil * Math.sin(Math.PI * Math.min(1, u * 1.4));
      points.push(curve.getPoint(u).addScaledVector(right, Math.cos(turns) * r).addScaledVector(up, Math.sin(turns) * r));
    }
    set.rope.geometry.dispose();
    set.rope.geometry = new T.TubeGeometry(new T.CatmullRomCurve3(points), 90, .014, 7);
    set.rope.visible = true;
    spot.copy(end);
    if (haul && act.story) theirHand(set, end, since(act.story) / .6);
    if (!set.hand) return;
    // the hand: up from the lower edge when you reach, shut on the line or on air
    const reach = haul || act.done ? 1 : smooth(since(act.pressed) / .12) * (1 - smooth((since(act.pressed) - .5) / .3));
    set.hand.root.visible = reach > .01 && !(act.story && !haul);
    if (!set.hand.root.visible) return;
    const near = handPlace(0, .62, camera.fov);
    mine.copy(C).addScaledVector(up, -(1 - reach) * .28);
    const open = since(act.jolt) < .5;
    pose(set.hand, mine, {grip:'grip', size:near.size, curl:act.done ? 1 : haul ? open ? .1 : .65 + .35 * act.grip : smooth(since(act.pressed) / .2)});
    if (act.story) set.hand.root.visible = since(act.story) < .5;
  }

  // The gate wheel's cameras, from the hub: the close one, and (`street`, moments.js) from behind and above it: the
  // wheel low at the left of centre, the window on the street over two thirds of the picture (2.39 wide).
  const CLOSE = {p:new T.Vector3(.25, .22, 1.15), at:new T.Vector3(0, -.02, 0), fov:37};
  const RIM = {p:new T.Vector3(-1, .75, 2.5), at:new T.Vector3(1.88, .08, -3.8), fov:16.4};
  // And at the sill, from the middle of her window (set.anchor('street')): where the eye goes and stays, the window
  // most of the height of the picture with the water at its foot.
  const HOME = {p:new T.Vector3(-1.1, .28, 7), at:new T.Vector3(0, -.12, 0), fov:19.5};
  // Over the street, per hand of set.wheelHands (hers 0 1, the other's 2 3): close, behind the wheel, and (hers only)
  // high on the rim with the arms straight down for the water to close over, each as [angle on the rim, elbow right of the hand, elbow height] in screen units. Hers come up from below, one each side,
  // so they read as the player's own; the other's one comes in from the left edge (height counted from the hand) and
  // the second stays out of it.
  const OVER = [
    [[-.25, .5, -2.4], [.7, .35, -2.4], [.25, .45, -2.4]],
    [[Math.PI + .25, -.5, -2.4], [1.85, -.3, -2.4], [Math.PI - .25, -.4, -2.4]],
    [[Math.PI - .45, -1.2, .2], [2.52, -1.2, -.15]],
  ];
  const near0 = new T.PerspectiveCamera(), goal = new T.Vector3(), elbow = [0, 0];
  /** The gate wheel, from her side: it goes while two pull, and then there is only one. */
  function gate(set) {
    const hub = set.anchor('wheel').p, k = act.shown, street = Boolean(act.street);
    const gone = act.lost ? smooth(since(act.lost) / .7) : 0;
    const lift = street ? smooth(k / .25) : 0; // over the first quarter of the turn; then it holds still
    // drowning.js takes the set away for her daughter's face: from then on the picture is its own
    if (act.free && set.data.group?.visible === false) act.sunk = true;
    // the turn is full: the wheel and the hands go under and the eye goes out to her window, and stays until the water
    const full = street && act.done;
    const push = full ? motion() ? smooth(since(act.done) / 2.2) : 1 : 0;
    const sunk = full && !act.free ? motion() ? Math.min(1, since(act.done) / 1.2) : 1 : 0;
    if (!act.free || street && !act.sunk) { // until the water takes over the camera
      camera.position.copy(hub).add(tmp.copy(CLOSE.p).lerp(RIM.p, lift));
      lookAt.copy(hub).add(tmp.copy(CLOSE.at).lerp(RIM.at, lift));
      camera.fov = T.MathUtils.lerp(CLOSE.fov, RIM.fov, lift) * (1 - .035 * act.grip * (1 - lift));
      const home = push ? set.anchor('street').p : null;
      if (home) {
        camera.position.lerp(goal.copy(home).add(HOME.p), push);
        lookAt.lerp(goal.copy(home).add(HOME.at), push);
        camera.fov = T.MathUtils.lerp(camera.fov, HOME.fov, push);
      }
      camera.lookAt(lookAt);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      if (street) {
        const near = camera.position.distanceTo(goal.copy(hub).lerp(tmp.set(2.9, 2.3, -4.7), lift));
        focus({focus:home ? T.MathUtils.lerp(near, camera.position.distanceTo(home), push) : near, aperture:T.MathUtils.lerp(.12, .02, lift)});
      } else lens.set({dof:{focus:camera.position.distanceTo(hub), aperture:.12}});
    }
    // hands stay where the wheel is when this camera leaves it: posed from the wheel's own camera while the eye goes
    // to the window, and from the close one for the drowning's first picture
    let cam = camera;
    if (street && (act.free || push)) {
      const view = act.free ? CLOSE : RIM;
      cam = near0;
      near0.aspect = camera.aspect;
      near0.fov = view.fov;
      near0.position.copy(hub).add(view.p);
      near0.lookAt(lookAt.copy(hub).add(view.at));
      near0.updateProjectionMatrix();
      near0.updateMatrixWorld();
    }
    const over = act.free ? 0 : lift;
    for (const actor of Object.values(set.actors)) actor.root.visible = false;
    const q = street ? k : Math.min(1, k / act.steady); // over the street it turns until the water is at her sill
    set.data.hold?.(-.5 - 2.4 * q);
    set.progress = k;
    set.data.rise?.(k);
    // the hands ride the rim a little way and take hold again; when it sticks they only shake
    const turn = q * 2.4 / .5 % 1;
    // over the street they are large and watched, so they are carried back, not jumped
    const ride = street ? (turn < .75 ? turn / .75 : 1 - smooth((turn - .75) / .25)) * .4 - .2 : ((q * 2.4) % .5) - .25;
    const shake = act.lost && act.down ? Math.sin(act.age * 57) * .006 : 0;
    for (const [i, hand] of (set.wheelHands ?? []).entries()) {
      const slack = hand.far ? gone : 0, place = street ? OVER[i] : null;
      hand.root.visible = slack < 1 && sunk < 1 && (!street || Boolean(place) && !(act.free && hand.far));
      if (!hand.root.visible) continue;
      const to = (n) => act.free ? place[2][n] : T.MathUtils.lerp(place[0][n], place[1][n], over);
      // over the street a hand that lets go drops out of the bottom of the picture, never up across the window
      const a = (place ? to(0) : hand.at) - ride * .8, r = .56 * (1 + slack * .45 * (1 - over));
      mine.set(hub.x + Math.cos(a) * r + shake - slack * .2 * over, hub.y + Math.sin(a) * r - slack * T.MathUtils.lerp(.28, .6, over), hub.z + .05);
      let from = hand.from;
      if (street) {
        ndc.copy(mine).project(cam);
        elbow[0] = ndc.x + to(1);
        elbow[1] = (hand.far ? ndc.y : 0) + to(2);
        from = elbow;
        // a left hand is measured through its mirror as that stands: it has to stand nowhere, or the hand goes astray
        hand.glass?.matrix.identity();
        hand.glass?.updateMatrixWorld(true);
      }
      const opts = {grip:'grip', curl:1 - slack * .8, size:street ? 1.35 : 1}; // long enough to leave the frame
      if (hand.glass) poseLeft(hand, mine, opts, from, cam);
      else pose(hand, mine, opts, from, cam);
      hand.root.position.y -= sunk * sunk * 1.1; // down into the black water with the wheel
    }
    act.at.copy(hub);
  }

  const bounds = new T.Box3(), eye = new T.Vector3(), aim = new T.Vector3(), turned = new T.Euler(0, 0, 0, 'YXZ');
  const toEye = (az, pitch) => eye.set(Math.sin(az) * Math.cos(pitch), Math.sin(pitch), Math.cos(az) * Math.cos(pitch));
  const seen = object => { for (let o = object; o; o = o.parent) if (!o.visible) return false; return !object.material?.transparent; };
  /** Where a thing stands in this place (a table, a step, the planks) and from where it is seen with nothing in the
      way: low enough that the room is still there behind it, dim. */
  function seat(set, size) {
    const desk = findDesk(set), lie = size.z < .4 * size.y; // flat things lie, the others stand
    const ray = new T.Raycaster();
    ray.camera = camera;
    ray.far = .9;
    for (const pitch of lie ? [.95, 1.2] : [.4, .65, .95]) for (const turn of [0, .7, -.7]) {
      ray.set(aim.copy(desk.p).add(tmp.set(0, .07, 0)), toEye(desk.az + turn, pitch));
      const hit = ray.intersectObjects(set.scene.children, true).some(h => /** @type {any} */ (h.object).isMesh && !/** @type {any} */ (h.object).isSkinnedMesh && seen(h.object));
      if (!hit) return {desk, lie, pitch, az:desk.az + turn, size};
    }
    return {desk, lie, pitch:1.2, az:desk.az, size};
  }

  /** A thing of your own, lying where it is worked on; or another hand, taken. */
  function holding(set, k, come) {
    const held = act.held, hand = set.hand;
    camera.updateMatrixWorld();
    axes();
    const tan = Math.tan(camera.fov * Math.PI / 360);
    // things are built life size for about a metre away; nearer the eye they are made smaller to match
    const size = NEAR / 1.1 * tan / Math.tan(Math.PI / 12);
    const jolt = Math.max(0, 1 - since(act.jolt) * 3) * (motion() ? 1 : 0);
    // your own body is not in your own view; nor is theirs while it is their hand you have
    for (const [who] of act.hidden) if (set.actors[who]) set.actors[who].root.visible = false;
    if (held.own) {
      focus({focus:held.own.frame(camera, hand, pose, k, come), aperture:.06});
      act.at.copy(held.own.aim);
      return;
    }
    if (held.clasp) { // two hands, and each is the real thing the other holds
      focus({focus:NEAR, aperture:.09});
      inView(.14, .02 - (1 - come) * .5, NEAR, spot);
      const close = smooth(k * 1.5), big = size * 1.15;
      // yours closes over the palm of theirs, not on the tips of the fingers
      mine.copy(spot).addScaledVector(right, (-.028 + .24 * (1 - close)) * big).addScaledVector(up, (.022 - .17 * (1 - close)) * big);
      theirs.copy(spot);
      const other = set.others?.[held.who];
      if (other) {
        other.root.visible = true;
        other.pose(camera, theirs, {grip:'cup', curl:.3 + .7 * close, size:big, twist:-.5, from:held.from});
      }
      const curl = .25 + .75 * close;
      if (hand) {
        hand.root.visible = true;
        pose(hand, mine, {grip:held.grip, curl:Math.min(1, curl * (.8 + .2 * act.grip) + .2 * act.grip), size:big, twist:0});
      }
      act.at.copy(spot);
      return;
    }
    // no arm: the thing itself, resting on something in this place, under a lamp
    const root = held.holder, {desk, lie, pitch, az, size:box} = act.seat;
    root.visible = true;
    root.scale.setScalar(1);
    root.quaternion.setFromEuler(turned.set(lie ? -Math.PI / 2 : 0, az, 0));
    if (held.tilt && !lie) root.quaternion.multiply(tilt.setFromEuler(lean.set(held.tilt[0], held.tilt[1], held.tilt[2])));
    root.position.copy(desk.p);
    held.set(held.loose ? act.kind === 'let' && act.done ? .15 + .85 * Math.min(1, act.age - act.done) : k * .15 : k, time);
    root.updateMatrixWorld(true);
    // whatever it is doing, it stays on the wood: without a hand it does not rise
    bounds.setFromObject(root);
    if (!bounds.isEmpty()) {
      bounds.getCenter(tmp);
      root.position.x += desk.p.x - tmp.x + Math.sin(act.age * 60) * .012 * jolt;
      root.position.z += desk.p.z - tmp.z;
      root.position.y += desk.p.y - bounds.min.y + .002;
      root.updateMatrixWorld(true);
    }
    for (const lamp of act.doubles) lamp.visible = false;
    if (set.board) { // nothing here would take it
      const height = Math.max(.05, desk.p.y - (set.floor ?? 0));
      set.board.visible = Boolean(desk.own);
      set.board.position.copy(desk.p).y -= height / 2 + .002;
      set.board.rotation.set(0, desk.az, 0);
      set.board.scale.set(.56, height, .44);
    }
    const wide = 34, half = Math.tan(wide * Math.PI / 360);
    const far = Math.max(box.y / .42, box.x / (.36 * camera.aspect), .3) / (2 * half);
    aim.copy(desk.p);
    aim.y += lie ? .01 : box.y * .45;
    camera.position.copy(aim).addScaledVector(toEye(az, pitch), far * (1.12 - .12 * come) * (act.hands ? .74 : 1));
    camera.lookAt(aim);
    camera.fov = wide;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    axes();
    focus({focus:far, aperture:.08});
    if (set.flame) { // the place's lamp beside it; the lantern is its own
      if (held.light) {
        held.light.at.getWorldPosition(set.flame.position).addScaledVector(out, .14).addScaledVector(up, .06);
        set.flame.intensity = .06 + .34 * T.MathUtils.lerp(held.light.from, held.light.to, smooth(k));
      } else {
        set.flame.position.copy(aim).addScaledVector(right, -.3).addScaledVector(up, .28).addScaledVector(out, .12);
        set.flame.intensity = .4;
      }
      set.flame.visible = true;
    }
    if (hand) hand.root.visible = Boolean(act.hands);
    if (hand && act.hands) { // your own hand on it, and it goes where the thing goes (moments.js)
      held.handle.getWorldPosition(tmp2);
      // life size, in from the right and level with the table: from below, the table would hide the arm
      pose(hand, tmp2, {grip:held.grip, curl:.72 + .28 * act.grip, size:.92}, [2.5, -.75]);
    }
    act.at.copy(aim);
  }

  function thing(set, target, out) {
    if (target?.isVector3) return out.copy(target); // a piece of the night points at its own thing
    if (target === 'engine') return out.copy(set.anchor('sil_helm').p).add(tmp.set(.5, .9, -.3));
    // in somebody's arms: the prop's origin is its ring, the glass hangs under it
    const carried = target === 'lantern' && Object.values(set.actors ?? {}).find(a => a.root.visible && a.root.userData?.props?.lantern?.visible);
    if (carried) return carried.root.userData.props.lantern.getWorldPosition(out).add(tmp.set(0, -.17, 0));
    if (target === 'lantern' && set.data.lantern) return set.data.lantern.getWorldPosition(out).add(tmp.set(0, .17, 0));
    if (target === 'lantern' && set.props) return set.props.mark('lamp', out);
    if (set.data.anchors[target]) return out.copy(set.anchor(target).p);
    return null; // no such thing here: never somebody's head in its place
  }

  /** A thing that waits in the picture catches the light; more when nobody has touched it for a while. */
  function glint(set) {
    const mark = set.glint;
    if (!mark) return;
    const on = !act.held && !act.auto && !act.done && act.kind !== 'catch' && act.kind !== 'haul' && act.world !== 'together';
    mark.visible = on;
    if (!on) return;
    const pulse = .5 + .5 * Math.sin(act.age * (act.nudged ? 7 : 2.6));
    mark.material.opacity = smooth(act.age / .8) * (act.nudged ? .35 + .4 * pulse : .12 + .14 * pulse) * (1 - act.grip * .6);
    mark.position.copy(act.at);
    mark.scale.setScalar(camera.position.distanceTo(act.at) * (act.nudged ? .11 : .07));
  }

  function update(set, dt, now) {
    time = now;
    if (!act) return;
    if (act.set !== set) { act.set = set; act.fov = camera.fov; }
    const {target, world, paper, kind} = act;
    const view = act.view ?? VIEWS[target];
    // your own hand on your own thing: nobody stands between
    if (!act.held && !act.keep && view && world !== 'together') for (const a of Object.values(set.actors)) a.root.visible = false;
    act.age += dt;
    // `after`: the line's own picture, its speaker, stays up this long before the thing takes the camera (or until a hand is on it)
    if (act.after > act.age && !act.down && !act.pressed && !act.p) return;
    // a picture of a thing is short: two seconds when it is only shown, then back to whoever speaks
    if (act.auto && act.age > 2) return clearAct();
    if ((act.paper || act.page || act.held && !act.held.clasp) && act.done && act.age - act.done > 1.4) return clearAct();
    // a picture that is only shown does itself, at the pace of a hand
    if (act.auto) { act.p = Math.min(1, smooth((act.age - .2) / 1.4)); if (act.p === 1 && !act.done) act.done = act.age; }
    act.shown += (act.p - act.shown) * Math.min(1, dt * 12);
    // the answer to a hand on it: all there within a tenth of a second, and as quick to let go
    act.grip += ((act.down ? 1 : 0) - act.grip) * Math.min(1, dt * 22);
    camera.fov = act.fov;
    if (act.page) {
      if (set.hand) set.hand.root.visible = false;
      return act.page.update(act.shown, act.at);
    }
    const k = act.shown, come = motion() ? smooth(act.age / (act.held ? .45 : .9)) : 1;
    if (act.held) {
      camera.fov = act.fov * (1 - .045 * act.grip);
      camera.updateProjectionMatrix();
      return holding(set, k, come);
    }
    for (const [who] of act.hidden) if (set.actors[who]) set.actors[who].root.visible = false;
    if (world === 'together') return gate(set);
    if (world === 'line' && set.rope) {
      line(set);
      spray(set, act.age);
      act.at.copy(spot);
      return;
    }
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
    } else if (view && thing(set, target, spot)) {
      let wide = 34;
      aim.copy(spot);
      from.copy(spot).add(tmp.fromArray(view));
      const holder = act.keep && target === 'lantern' && Object.values(set.actors).find(a => a.root.visible && a.root.userData?.props?.lantern?.visible);
      if (holder) {
        holder.head(tmp2);
        const top = tmp2.y + .2, low = spot.y - .2;
        aim.lerp(tmp2, .5).y = (top + low) / 2;
        from.copy(aim).add(tmp.set(.55, .2, .8).setLength(1.45));
        wide = 2 * Math.atan((top - low) / 2 / (1.45 * .72)) * 180 / Math.PI; // the bars take the rest
      }
      camera.position.lerp(from, come);
      aimed.copy(lookAt.copy(aim)).sub(camera.position).normalize();
      camera.getWorldDirection(tmp);
      camera.lookAt(tmp.lerp(aimed, come).add(camera.position));
      camera.fov = T.MathUtils.lerp(act.fov, wide, come);
      lens.set({dof:{focus:camera.position.distanceTo(spot), aperture:holder ? .1 : .25}});
    } else if (!paper && thing(set, target, spot)) { // the eyes go to it
      camera.getWorldDirection(aimed);
      tmp.copy(spot).sub(camera.position).normalize();
      camera.lookAt(aimed.lerp(tmp, kind === 'look' ? smooth(k * 2) * .8 : .18 * come).add(camera.position));
      if (kind === 'look') camera.fov = act.fov * (1 - .28 * smooth(k * 1.6));
    }
    camera.fov *= 1 - .05 * act.grip; // and you lean into it
    const jolt = motion() ? Math.max(0, 1 - since(act.jolt) * 3) : 0;
    camera.position.x += Math.sin(act.age * 71) * .014 * jolt;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (!paper && !thing(set, target, spot)) inView(0, -.45, 1.4, spot);
    if (world === 'plug' && set.tackle) {
      thing(set, 'engine', set.tackle.position);
      const lamp = set.tackle.userData.lantern;
      lamp.position.x = lamp.position.z = 0;
      lamp.position.y = act.auto ? 0 : .22 * (1 - smooth(k * 1.4)); // seated: nothing flies into it by itself
      lamp.rotation.y = k * Math.PI * 1.5;
      set.tackle.visible = true;
      spot.copy(set.tackle.position).add(tmp.set(.05, .24 - .14 * k, .06));
      set.flame.position.copy(set.tackle.position).y += .16;
      set.flame.intensity = .5 + 2.2 * k * k;
      set.flame.visible = true;
    }
    if (world === 'shutter') set.data.shine?.(.07 + 1.3 * k + .08 * act.grip);
    if (world === 'peel') set.data.peel?.(k);
    if (world === 'bell') set.data.pull?.(k);
    if (world === 'release') set.data.hold?.(k < 1 ? -.2 * k + Math.sin(time * 31) * .03 * k : null);
    act.at.copy(spot);
    // an arm is in the picture only while its hand touches something: out here it touches nothing
    if (set.hand) set.hand.root.visible = false;
    glint(set);
  }

  function clearAct() {
    if (!act) return;
    const {set, fov} = act;
    if (act.page) {
      act.page.end();
      focus(shotDof);
    }
    if (act.held) {
      act.held.holder?.removeFromParent();
      act.held.own?.rest(); // back where it lay on the desk
      for (const lamp of act.doubles) lamp.visible = true;
      const other = act.held.clasp && set.others?.[act.held.who];
      if (other) other.root.removeFromParent();
    }
    act.borrowed?.root.removeFromParent();
    for (const [who, was] of act.hidden) if (set.actors[who]) set.actors[who].root.visible = was;
    if (act.held || act.pov || act.paper || act.world === 'together') focus(shotDof);
    for (const sheet of Object.values(set.papers ?? {})) sheet.visible = false;
    for (const hand of set.wheelHands ?? []) hand.root.visible = false;
    for (const object of [set.hand?.root, set.tackle, set.rope, set.spray, set.glint, set.board]) if (object) object.visible = false;
    camera.fov = fov;
    camera.updateProjectionMatrix();
    act = null;
  }

  /** Something to do in this picture (hold.js, moments.js), or only to be shown (`auto`). */
  function start(current, want) {
    clearAct();
    // the real one is in this room: the hand goes to it
    const real = want.anchor && current.data.anchors[want.anchor];
    if (real) want = {...want, target:want.anchor, prop:undefined};
    // a call is where its set is: the camera comes round to the front of the radio or the microphone, its dial and lamp
    if (real && /^(radio|microphone)$/.test(want.anchor)) {
      const {yaw = 0, view} = real;
      want = {...want, view:want.view ?? view ?? [Math.sin(yaw) * .75, .28, Math.cos(yaw) * .75]};
    }
    let held = null;
    const page = (want.paper || want.prop === 'sheet') && typeof document !== 'undefined'
      ? readPaper(current, want, {camera, lens:{set:next => focus(next.dof)}}) : null;
    if (page) held = null;
    else if (want.prop === 'clasp') {
      const {who = 'sil', from = [-1.7, .6]} = want.opts ?? {};
      held = {clasp:true, who, from, grip:'cup', at:[.14, .02]};
      const other = current.others?.[who];
      if (other) current.scene.add(other.root);
    } else if (want.hands && want.prop === 'key' && current.data.deskKey) {
      held = {own:takeKey(current.data.deskKey)}; // the desk's own key, never a copy of it (lift.js)
    } else if (want.prop) {
      held = current.things?.thing(want.prop, want.opts);
      if (!held) return null;
      held.set(0, time);
      current.scene.add(held.holder);
    }
    let rest = null;
    if (held && !held.clasp && !held.own) {
      held.holder.removeFromParent();
      held.holder.position.set(0, 0, 0);
      held.holder.quaternion.identity();
      if (held.tilt) held.holder.rotation.set(held.tilt[0], held.tilt[1], held.tilt[2]);
      held.holder.scale.setScalar(1);
      held.holder.updateMatrixWorld(true);
      const measured = new T.Box3().setFromObject(held.holder);
      if (measured.isEmpty()) measured.set(new T.Vector3(-.1, -.1, -.05), new T.Vector3(.1, .1, .05));
      rest = seat(current, measured.getSize(new T.Vector3()).max(new T.Vector3(.05, .05, .01)));
      current.scene.add(held.holder);
    }
    // there is only one of her lantern: while it is in your hand it is not also on the table
    const doubles = [];
    if (want.prop === 'lantern') current.scene.traverse(o => {
      if (o.visible && o.name === 'Afterlight · Oda Venn' && !within(o, held.holder) && !within(o, current.things.swatch)) doubles.push(o);
    });
    // a picture out of her own eyes: she is not also standing in it
    const eyes = HANDS[current.name] ?? 'mara';
    // a paper is read by the one who holds it: nobody stands behind it, so it is never a card over a face
    const gone = want.paper || (held && !held.clasp) ? Object.keys(current.actors) : [eyes, ...(held?.clasp ? [held.who] : [])];
    const hidden = gone.filter(who => current.actors[who]).map(who => [who, current.actors[who].root.visible]);
    const now = act = {...want, page, held, seat:rest, doubles, hidden, set:current, fov:camera.fov, p:0, shown:0, age:0, done:0, at:new T.Vector3(),
      down:false, grip:0, flight:0, swell:0, pressed:0, jolt:0, story:0, lost:0, nudged:false, helped:false};
    if (!held && !thing(current, want.target, now.at)) {
      camera.updateMatrixWorld();
      inView(0, -.45, 1.4, now.at);
    }
    return {
      /** How far along, and (hold.js) whether a hand is on it, where a thrown thing is, how the water moves. */
      progress(p, done, state) {
        now.p = p;
        if (state) Object.assign(now, {down:state.down, flight:state.flight, swell:state.swell});
        if (done && !now.done) now.done = now.age || .001;
      },
      event(name) {
        const at = now.age || .001;
        if (name === 'press') { now.pressed = at; now.nudged = false; }
        else if (name === 'throw') now.pressed = 0;
        else if (name === 'slip' || name === 'slam' || name === 'knock') now.jolt = at;
        else if (name === 'help') now.helped = true;
        else if (name === 'lost') now.lost = at;
        else if (name === 'giveup') now.story = at;
        else if (name === 'nudge') now.nudged = true;
      },
      /** The water has the camera now (the gate wheel). */
      free() { now.free = true; },
      end() { if (act === now) clearAct(); },
    };
  }

  return {start, update, clear:clearAct};
}
