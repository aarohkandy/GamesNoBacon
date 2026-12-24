// The people of the market and the hill: the shared cast (kit/people), each given their own coat, something on
// the head and something carried, and something to do. Who is who and where: crowd-plan.js.
//   outfit(kit, person, mix, {busy, hang})       dress one figure; mix is an index or {coat, head, tone, load}
//   marketCrowd(kit, group, models, street)      the market's people: {mouths, mode(nodeId), sway(t, dt, camera)}
//   createCrowd(kit, group, {count, path})       a line of climbers along path(i, t) (sets/stairs.js)
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture } from './lib.js';
import { FOLK, CHILDREN, COATS, HOODS, modeOf, spotOf, poseAt, mixFor } from './crowd-plan.js';

const PI = Math.PI, R = .112; // a head, metres
const LEGS = [0x2b2620, 0x23272f, 0x3b2f22, 0x1d1d1f, 0x45423a];
const api = () => import('../../../../kit/people/people.js');

// ---------- the clothes: one geometry and one material of each kind for the whole set ----------
const stores = new WeakMap();
function store(kit) {
  let get = stores.get(kit);
  if (!get) {
    const made = new Map();
    stores.set(kit, get = (key, make) => { if (!made.has(key)) made.set(key, kit.own(make())); return made.get(key); });
  }
  return get;
}
const merge = parts => {
  const flat = parts.map(g => g.index ? g.toNonIndexed() : g);
  const out = mergeGeometries(flat);
  parts.forEach(g => g.dispose());
  flat.forEach(g => g.dispose());
  return out;
};
function shape(geometry, move) {
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...move(p.getX(i), p.getY(i), p.getZ(i)));
  geometry.computeVertexNormals();
  return geometry;
}
const HEADWEAR = {
  // deep, open at the face, running out over the shoulders
  hood: () => merge([
    shape(new T.SphereGeometry(R * 1.3, 18, 12, PI / 2 + .85, PI * 2 - 1.7, 0, PI * .76), (x, y, z) => {
      const low = Math.max(0, -y / (R * 1.3));
      return [x * (1 + low * .55), y < 0 ? y * 1.15 : y, z * 1.12 * (1 + low * .3) - .016];
    }),
    new T.CylinderGeometry(.12, .27, .2, 18, 1, true).scale(1, 1, .76).translate(0, -.19, -.02),
  ]),
  // over the head and down to the middle of the back, a ragged hem
  shawl: () => shape(new T.LatheGeometry([[.001, .148], [.09, .132], [.14, .072], [.15, -.02], [.148, -.09], [.2, -.16], [.285, -.25], [.265, -.37], [.2, -.48]]
    .map(([x, y]) => new T.Vector2(x, y)), 22, .8, PI * 2 - 1.6), (x, y, z) => {
    const hem = y < -.3 ? Math.sin(Math.atan2(x, z) * 9) * .025 : 0;
    return [x, y + hem, z * (y < -.1 ? .72 : 1) - .026];
  }),
  // a kerchief tied back, its knot behind
  scarf: () => merge([
    new T.SphereGeometry(R * 1.15, 18, 10, 0, PI * 2, 0, PI * .56).rotateX(-.5),
    new T.ConeGeometry(.05, .15, 7).rotateX(.5).translate(0, -.075, -.122),
  ]),
  cap: () => merge([
    new T.SphereGeometry(R * 1.13, 16, 8, 0, PI * 2, 0, PI / 2).scale(1, .6, 1.08).translate(0, .046, 0),
    new T.CylinderGeometry(.085, .085, .009, 14, 1, false, -PI / 2, PI).rotateX(.14).translate(0, .048, .08),
  ]),
  // wide brim against the rain
  hat: () => merge([
    new T.SphereGeometry(R * 1.08, 16, 8, 0, PI * 2, 0, PI / 2).translate(0, .046, 0),
    new T.LatheGeometry([[R * 1.06, .052], [.17, .03], [.22, -.004]].map(([x, y]) => new T.Vector2(x, y)), 20),
  ]),
};

// a blanket or short cape round the shoulders, open in front, to below the ribs
const cape = () => shape(new T.LatheGeometry([[.075, .06], [.17, .02], [.25, -.07], [.285, -.22], [.3, -.38], [.29, -.5]]
  .map(([x, y]) => new T.Vector2(x, y)), 22, .7, PI * 2 - 1.4), (x, y, z) => [x, y + (y < -.4 ? Math.sin(Math.atan2(x, z) * 11) * .028 : 0), z * .66 - .03]);

// A thin mattress rolled up and strapped: striped ticking, the fold where it ends, two leather straps with
// buckles that bite into it, pale lining rolled inside at both ends (it must still read against the light).
function mattress() {
  const parts = [];
  const add = (g, tone) => {
    const flat = g.index ? g.toNonIndexed() : g;
    const p = flat.attributes.position, color = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) color.set(typeof tone === 'function' ? tone(p.getX(i), p.getY(i), p.getZ(i)) : tone, i * 3);
    flat.setAttribute('color', new T.BufferAttribute(color, 3));
    parts.push(flat);
  };
  const body = shape(new T.CylinderGeometry(.118, .118, .6, 24, 24, true).rotateZ(PI / 2), (x, y, z) => {
    const pinch = 1 - .24 * Math.exp(-(((Math.abs(x) - .16) / .03) ** 2)), lump = 1 + .06 * Math.sin(x * 37 + y * 41) * Math.sin(z * 29);
    const turn = (Math.atan2(y, z) + PI) / (PI * 2), fold = 1 + .16 * turn * turn * turn; // the last lap stands proud, then drops
    return [x, y * pinch * lump * fold * .86, z * pinch * lump * fold];
  });
  add(body, (x, y, z) => (Math.floor((Math.atan2(y, z) + 3.15) * 3.4) % 2 ? [.5, .42, .3] : [.24, .26, .3]));
  for (const s of [-1, 1]) {
    add(new T.CircleGeometry(.104, 20).rotateY(s * PI / 2).scale(1, .86, 1).translate(s * .292, 0, 0), [.82, .76, .62]);
    for (let k = 0; k < 3; k++) add(new T.TorusGeometry(.03 + k * .034, .012, 5, 18).rotateY(PI / 2).scale(1, .86, 1).translate(s * (.3 - k * .004), 0, 0), k < 2 ? [.3, .26, .2] : [.9, .85, .7]);
    add(new T.CylinderGeometry(.103, .103, .04, 22, 1, true).rotateZ(PI / 2).scale(1, .86, 1).translate(s * .16, 0, 0), [.09, .05, .025]);
    add(new T.BoxGeometry(.05, .02, .045).translate(s * .16, .092, 0), [.75, .55, .25]);
  }
  return merge(parts);
}

const birdCage = () => {
  const wires = [new T.CylinderGeometry(.14, .14, .03, 14).translate(0, -.44, 0), new T.TorusGeometry(.14, .007, 4, 18).rotateX(PI / 2).translate(0, -.25, 0), new T.TorusGeometry(.03, .006, 4, 10).translate(0, -.04, 0)];
  for (let k = 0; k < 5; k++) wires.push(new T.TorusGeometry(.14, .004, 4, 12, PI).rotateY(k * PI / 5).translate(0, -.22, 0));
  for (let k = 0; k < 12; k++) wires.push(new T.CylinderGeometry(.004, .004, .2, 4).translate(Math.cos(k * PI / 6) * .14, -.34, Math.sin(k * PI / 6) * .14));
  return merge(wires);
};
const lanternFrame = () => merge([
  new T.TorusGeometry(.04, .005, 4, 12).translate(0, -.03, 0),
  new T.CylinderGeometry(.03, .072, .045, 8).translate(0, -.085, 0),
  new T.CylinderGeometry(.062, .068, .028, 8).translate(0, -.245, 0),
  ...[0, 1, 2, 3].map(k => new T.CylinderGeometry(.005, .005, .15, 4).translate(Math.cos(k * PI / 2 + .6) * .058, -.17, Math.sin(k * PI / 2 + .6) * .058)),
]);
// what hangs from a hand has its grip at the origin
const LOADS = {
  roll: mattress,
  // canvas, long across the shoulder, tied at the neck, with folds: not a ball that reads as a second head
  sack: () => shape(new T.SphereGeometry(.16, 30, 20), (x, y, z) => {
    const u = y / .16, tied = u > .6 ? 1 - (u - .6) * 1.4 : 1;
    const fold = tied * (1 + .07 * Math.sin(Math.atan2(z, x) * 7 + u * 3) * (1 - u * u));
    return [x * .95 * fold, y * .78 - x * x * .9, z * 1.3 * fold];
  }),
  case: () => merge([new T.BoxGeometry(.13, .3, .44).translate(0, -.21, 0), new T.TorusGeometry(.055, .011, 4, 10, PI).rotateY(PI / 2).translate(0, -.06, 0)]),
  basket: () => merge([
    new T.CylinderGeometry(.18, .13, .18, 16, 1, true).translate(0, -.24, 0),
    new T.CircleGeometry(.13, 16).rotateX(-PI / 2).translate(0, -.32, 0),
    new T.TorusGeometry(.15, .013, 4, 18, PI).translate(0, -.15, 0),
    new T.SphereGeometry(.14, 10, 6, 0, PI * 2, 0, PI / 2).scale(1, .5, 1).translate(0, -.17, 0),
  ]),
  cage: birdCage,
  lantern: lanternFrame,
};
const CLOTH = {roll:0xffffff, sack:0x6e5a3e, case:0x4a2a1a, basket:0x8a6a38, cage:0x8a6a34, lantern:0x1c160f};

function wear(kit, key, geometry, colour, extra = {}) {
  const get = store(kit);
  const mesh = new T.Mesh(get('g:' + key, geometry),
    get(`m:${colour}:${Object.keys(extra)}`, () => new T.MeshStandardMaterial({color:colour, roughness:.82, side:T.DoubleSide, ...extra})));
  mesh.name = 'wear';
  mesh.raycast = () => {};
  return mesh;
}

// ---------- the coat: the cast's body atlas recoloured where the coat and the trousers are ----------
function zones(mesh) {
  const g = mesh.geometry;
  if (g.attributes.aCoat) return;
  const {skinIndex, skinWeight} = g.attributes;
  const kind = mesh.skeleton.bones.map(b => /Spine|Clavicle|UpperArm|Forearm/.test(b.name) ? 0 : /Pelvis|Thigh|Calf/.test(b.name) ? 1 : -1);
  const out = new Float32Array(skinIndex.count * 2);
  for (let i = 0; i < skinIndex.count; i++) for (let k = 0; k < 4; k++) {
    const at = kind[skinIndex.getComponent(i, k)];
    if (at >= 0) out[i * 2 + at] += skinWeight.getComponent(i, k);
  }
  g.setAttribute('aCoat', new T.BufferAttribute(out, 2));
}
function tint(kit, person, coat, legs) {
  for (const mesh of person.meshes) {
    const m = mesh.material;
    if (Array.isArray(m) || m.customProgramCacheKey?.() !== 'kit-body') continue;
    zones(mesh);
    const own = kit.own(m.clone()), before = m.onBeforeCompile, key = m.customProgramCacheKey;
    const coatTone = {value:new T.Color(coat)}, legTone = {value:new T.Color(legs)};
    own.onBeforeCompile = (shader, renderer) => {
      before.call(own, shader, renderer);
      Object.assign(shader.uniforms, {coatTone, legTone});
      shader.vertexShader = 'attribute vec2 aCoat;\nvarying vec2 vCoat;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCoat = aCoat;');
      shader.fragmentShader = 'uniform vec3 coatTone, legTone;\nvarying vec2 vCoat;\n' + shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
        {
          float cloth = clamp(sqrt(dot(diffuseColor.rgb, vec3(.2126, .7152, .0722))) * 2.3, .45, 1.6);
          diffuseColor.rgb = mix(diffuseColor.rgb, coatTone * cloth, .92 * smoothstep(.35, .7, vCoat.x));
          diffuseColor.rgb = mix(diffuseColor.rgb, legTone * cloth, .85 * smoothstep(.35, .7, vCoat.y));
        }
        #include <roughnessmap_fragment>
        roughnessFactor *= 1.0 - .4 * clamp(max(vCoat.x, vCoat.y), 0.0, 1.0); // soaked through`);
    };
    own.customProgramCacheKey = () => key.call(m) + 'coat';
    mesh.material = own;
  }
}

/** Where a joint is, in the person's own frame (metres before root.scale). */
const local = (person, object, out = new T.Vector3()) => person.root.worldToLocal(object.getWorldPosition(out));
/** Put `mesh` at x, y, z of the person's frame, then let `bone` carry it. */
function pin(person, mesh, bone, x, y, z) {
  mesh.position.set(x, y, z);
  person.root.add(mesh);
  person.root.updateMatrixWorld(true);
  bone.attach(mesh);
}

/**
 * Dress one person. Call it straight after posing, before any material of theirs is patched: what it adds are
 * plain meshes with MeshStandardMaterial under the person's bones.
 * mix: an index (hill climbers) or {coat, head, tone, load}. busy: 'left' | 'right', the hand already taken.
 * hang: leave what is carried in the hand loose, for a caller that moves it each frame.
 */
export function outfit(kit, person, mix, {busy = '', hang = false, seed = 0} = {}) {
  const who = typeof mix === 'number' ? mixFor(mix) : mix;
  const index = typeof mix === 'number' ? mix : seed;
  tint(kit, person, COATS[who.coat], LEGS[index % LEGS.length]);
  person.root.updateMatrixWorld(true);
  const bone = name => person.bones['Bip01 ' + name];
  const made = {items:[], hanging:null};
  if (HEADWEAR[who.head]) {
    const eyes = ['LEye', 'REye'].map(bone).filter(Boolean);
    const at = new T.Vector3();
    if (eyes.length === 2) at.addVectors(local(person, eyes[0]), local(person, eyes[1])).multiplyScalar(.5).add(new T.Vector3(0, .028, -.068));
    else local(person, bone('Head'), at).add(new T.Vector3(0, .1, 0));
    const item = wear(kit, who.head, HEADWEAR[who.head], HOODS[who.tone] ?? HOODS.slate);
    pin(person, item, bone('Head'), at.x, at.y, at.z);
    made.items.push(item);
  }
  if (who.over === 'cape') {
    const left = local(person, bone('L UpperArm')), right = local(person, bone('R UpperArm'));
    const tone = Object.values(HOODS)[(index + 5) % Object.keys(HOODS).length];
    const item = wear(kit, 'cape', cape, tone);
    pin(person, item, bone('Spine2'), (left.x + right.x) / 2, (left.y + right.y) / 2 + .03, (left.z + right.z) / 2);
    made.items.push(item);
  }
  if (who.load === 'roll' || who.load === 'sack') {
    const item = wear(kit, who.load, LOADS[who.load], CLOTH[who.load], who.load === 'roll' ? {vertexColors:true} : {});
    if (who.load === 'roll') {
      const back = local(person, bone('Spine2'));
      pin(person, item, bone('Spine2'), back.x, back.y + .05, back.z - .2);
    } else {
      const shoulder = local(person, bone('R UpperArm'));
      pin(person, item, bone('Spine2'), shoulder.x * .8, shoulder.y + .08, shoulder.z - .09);
    }
    made.items.push(item);
  } else if (LOADS[who.load]) {
    const hand = bone(busy === 'right' ? 'L Hand' : 'R Hand');
    const item = wear(kit, who.load, LOADS[who.load], CLOTH[who.load]);
    if (who.load === 'lantern') {
      const get = store(kit);
      const flame = new T.Mesh(get('g:flame', () => new T.CylinderGeometry(.04, .046, .12, 8).translate(0, -.17, 0)),
        get('m:flame', () => new T.MeshBasicMaterial({color:new T.Color(5.5, 2.7, .9)})));
      flame.raycast = () => {};
      item.add(flame);
    }
    if (hang) made.hanging = {object:item, hand};
    else {
      const at = local(person, hand);
      pin(person, item, hand, at.x, at.y, at.z);
    }
    made.items.push(item);
  }
  return made;
}

// ---------- the market ----------
/** How much light somebody gets: everything on them darkened, their own shaders kept. */
function shade(kit, person, k) {
  if (k >= 1) return;
  const dark = m => {
    if (!m.color) return m;
    const own = kit.own(m.clone());
    own.onBeforeCompile = m.onBeforeCompile;
    own.customProgramCacheKey = m.customProgramCacheKey;
    own.color.multiplyScalar(k);
    return own;
  };
  person.root.traverse(o => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(dark) : dark(o.material); });
}
const HEAVE = 3.6, HOIST = 7; // seconds: one push at the gate, one lift of the child
const eased = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
const UP = new T.Vector3(0, 1, 0);
const WALKON = {rush:'townsfolk_1', 'spire-salt':'townsfolk_3', 'spire-aprons':'townsfolk_2'};
const quiet = person => {
  for (const mesh of person.meshes) {
    mesh.castShadow = false;
    mesh.frustumCulled = false;
    mesh.raycast = () => {};
  }
};

export async function marketCrowd(kit, group, models = {}, street = null) {
  const people = await api();
  const all = [...FOLK, ...CHILDREN];
  for (const lod of /** @type {const} */ (['far', 'near'])) await people.preload([...new Set(all.filter(f => (f.lod ?? 'far') === lod).map(f => f.body))], {lod});

  const figures = [];
  for (const [i, spec] of all.entries()) {
    try {
      const person = people.createPerson(spec.body, {lod:spec.lod ?? 'far'});
      const root = person.root;
      quiet(person);
      const dressed = outfit(kit, person, spec, {hang:true, seed:i});
      shade(kit, person, spec.shade ?? .4);
      if (spec.head === 'none' && 'on' in spec) person.bones['Bip01 Head'].scale.setScalar(1.3); // a child's head is large for its body
      root.name = 'crowd';
      group.add(root);
      root.scale.setScalar(spec.size);
      if (dressed.hanging) group.add(dressed.hanging.object);
      const targets = {left:new T.Object3D(), right:new T.Object3D()};
      group.add(targets.left, targets.right);
      figures.push({spec, person, root, dressed, targets, i, child:'on' in spec, spot:null, walking:false,
        odd:i % 2, owed:0, hidden:false, away:false, seat:new T.Vector3(), arm:null, strap:null});
    } catch (error) {
      console.warn('Afterlight crowd figure', spec.id, error);
    }
  }
  const byId = new Map(figures.map(f => [f.spec.id, f]));

  // the umbrella stands over its owner; the handle is where the hand is asked to be
  const umbrella = byId.get('cross');
  let handle = null;
  if (umbrella) {
    const canopy = wear(kit, 'canopy', () => merge([new T.ConeGeometry(.6, .24, 10, 1, true).translate(0, 1.04, 0), new T.CylinderGeometry(.013, .013, 1.12, 6).translate(0, .52, 0)]), 0x1b2430);
    canopy.position.set(-.17, 1.02, .2);
    handle = new T.Object3D();
    handle.position.set(-.17, 1.1, .2);
    umbrella.root.add(canopy, handle);
  }

  // a shade under everybody, so nobody floats on the wet setts
  const soft = kit.own(canvasTexture(64, 64, (g, w, h) => {
    const fall = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    for (const [at, a] of [[0, 1], [.35, .7], [1, 0]]) fall.addColorStop(at, `rgba(255,255,255,${a})`);
    g.fillStyle = fall;
    g.fillRect(0, 0, w, h);
  }));
  const flat = kit.own(new T.PlaneGeometry(1, 1).rotateX(-PI / 2));
  const shades = new T.InstancedMesh(flat, kit.own(new T.MeshBasicMaterial({map:soft, color:0x000000, transparent:true, opacity:.6, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2})), Math.max(1, figures.length));
  shades.name = 'shades';
  shades.frustumCulled = false;
  shades.raycast = () => {};
  group.add(shades);

  // the brazier they warm their hands at on a working night
  const brazier = new T.Group();
  brazier.position.set(.3, 0, -2.7);
  const drum = wear(kit, 'drum', () => merge([
    new T.CylinderGeometry(.19, .15, .42, 14, 1, true).translate(0, .52, 0),
    ...[0, 1, 2].map(k => new T.CylinderGeometry(.018, .018, .34, 5).translate(Math.cos(k * PI * 2 / 3) * .13, .16, Math.sin(k * PI * 2 / 3) * .13)),
  ]), 0x1c160f, {metalness:.6});
  const coals = new T.Mesh(kit.own(new T.CircleGeometry(.175, 16).rotateX(-PI / 2).translate(0, .71, 0)), kit.own(new T.MeshBasicMaterial({color:new T.Color(4.5, 1.5, .3)})));
  const glow = new T.Mesh(flat, kit.own(new T.MeshBasicMaterial({map:soft, color:new T.Color(.5, .2, .05), transparent:true, depthWrite:false, blending:T.AdditiveBlending})));
  glow.position.y = .015;
  glow.scale.setScalar(2.2);
  drum.raycast = coals.raycast = glow.raycast = () => {};
  brazier.add(drum, coals, glow);
  group.add(brazier);
  // the crate he stands on to take the child
  let crate = null;
  if (models.wooden_crate_02) {
    crate = new T.Group();
    const box = models.wooden_crate_02.clone();
    const size = new T.Box3().setFromObject(box).getSize(new T.Vector3());
    const wrap = new T.Group();
    wrap.add(box);
    wrap.scale.set(.55 / size.x, .32 / size.y, .45 / size.z);
    wrap.position.y = -new T.Box3().setFromObject(wrap).min.y;
    wrap.traverse(o => { o.raycast = () => {}; });
    crate.add(wrap);
    group.add(crate);
  }

  // the bundle that is hauled: rolled bedding, carried low across both arms
  let bundle = null;
  const hauler = figures.find(f => f.spec.job === 'haul');
  if (hauler) {
    bundle = wear(kit, 'roll', LOADS.roll, 0x77716a, {vertexColors:true});
    bundle.scale.set(1.05, 1.3, 1.3);
    const chest = hauler.person.bones['Bip01 Spine2'];
    hauler.root.updateMatrixWorld(true);
    const at = hauler.root.worldToLocal(chest.getWorldPosition(new T.Vector3()));
    pin({root:hauler.root}, bundle, chest, at.x, at.y - .1, at.z + .29);
    for (const [hand, x] of /** @type {const} */ ([['left', .2], ['right', -.2]])) {
      const grip = hauler[hand + 'Grip'] = new T.Object3D();
      grip.position.set(x, -.085, .02);
      bundle.add(grip);
    }
  }

  let node = '', since = null, frame = 0;
  const at = new T.Vector3(), aim = new T.Vector3(), axis = new T.Vector3(), q = new T.Quaternion(), pq = new T.Quaternion(), wq = new T.Quaternion();
  const m = new T.Matrix4(), size = new T.Vector3(), level = new T.Quaternion();
  const turnWorld = (bone, by) => {
    bone.parent.getWorldQuaternion(pq);
    wq.copy(pq).invert().multiply(by).multiply(pq);
    bone.quaternion.premultiply(wq);
    bone.updateMatrixWorld(true);
  };
  const marker = (f, key, x, y, z) => {
    if (!f[key]) f.root.add(f[key] = new T.Object3D());
    f[key].position.set(x, y, z);
    return f[key];
  };

  /** Who does what with their hands in this spot. */
  function hands(f) {
    if (f === hauler) {
      f.person.reach('left', f.leftGrip, 1);
      f.person.reach('right', f.rightGrip, 1);
      return;
    }
    const reach = f.spot.reach ?? {};
    for (const hand of ['left', 'right']) {
      const target = reach[hand];
      if (target) f.targets[hand].position.fromArray(target);
      f.person.reach(hand, target ? f.targets[hand] : null, 1);
    }
    if (f === umbrella) f.person.reach('right', handle, 1);
    // nobody waits with their arms hanging: at the gate they hold the bars, elsewhere the coat shut against the wet
    if (!f.spot.reach && !f.spot.route && f !== umbrella && !CHILDREN.some(c => c.on === f.spec.id)) {
      const [x, z] = f.spot.at;
      if (z < -2.9 && Math.abs(Math.abs(f.spot.yaw) - PI) < .6) { // facing the gate, near enough to lean on it
        const up = 1.18 + (f.i % 3) * .12;
        f.targets.left.position.set(x - .2, up, -3.68);
        f.targets.right.position.set(x + .2, up - .1 * (f.i % 2), -3.68);
        f.person.reach('left', f.targets.left, 1);
        if (f.spec.load !== 'sack') f.person.reach('right', f.targets.right, 1);
      } else if (f.i % 3 === 0) { // arms across the chest
        f.person.reach('left', marker(f, 'arm', -.1, 1.17, .2), 1);
        if (f.spec.load !== 'sack') f.person.reach('right', marker(f, 'strap', .1, 1.11, .23), 1);
      } else { // one hand closing the collar, the other with what they carry
        const free = ['basket', 'case', 'cage', 'lantern'].includes(f.spec.load) ? 'left' : f.i % 2 ? 'left' : 'right';
        if (!(free === 'right' && f.spec.load === 'sack')) f.person.reach(free, marker(f, 'arm', free === 'left' ? .03 : -.03, 1.36, .17), 1);
      }
    }
    // a child on the arm: the hand under its seat
    if (!f.spot.reach && CHILDREN.some(c => c.on === f.spec.id)) f.person.reach('left', marker(f, 'arm', .15, .98, .2), 1);
    if (f.spec.load === 'sack' && !reach.right) f.person.reach('right', marker(f, 'strap', -.2, 1.5, .04), 1);
  }

  const place = (f, pose) => {
    f.root.position.set(pose.x, pose.y, pose.z);
    f.root.rotation.set(0, pose.yaw, 0);
  };

  function start(f) {
    f.walking = false;
    f.clock = 0;
    f.person.stop?.(.02); // never 0: the kit divides by it
    f.root.rotation.order = 'YXZ';
    if (f.child) {
      f.spot = f.spec[modeOf(node)];
      f.person.play('sit', {root:false, fade:0});
      return;
    }
    f.spot = spotOf(f.spec, node);
    place(f, poseAt(f.spot, f.i * 2.3));
    f.person.play('idle', {root:false, fade:0});
    f.person.act(f.spot.cue ?? 'wait');
    hands(f);
  }

  const working = f => !f.walking && f.spot?.job;

  /** Where the lifted child's seat is, in the lifter's own frame: up from the chest, held there, down again. */
  function seatOf(f, on) {
    const [x, y, z] = f.spot.seat;
    if (on?.spot?.job !== 'lift') return [x, y, z];
    const u = on.clock % HOIST / HOIST;
    on.hoist = eased(u / .3) - eased((u - .62) / .3);
    return [x, y + on.spot.rise * on.hoist, z];
  }

  /** Before the body plays: how somebody at work holds themselves, and where their hands go. */
  function work(f) {
    const job = working(f);
    if (job === 'push') { // the whole weight from the feet into the bars, and off again
      const u = f.clock % HEAVE / HEAVE, heave = eased(u / .45) - eased((u - .65) / .35);
      place(f, poseAt(f.spot, 0));
      f.root.rotation.x = .17 + .11 * heave;
      f.root.position.z -= .035 * heave;
      f.root.position.y = -.03 - .02 * heave; // knees give under it
      f.heave = heave;
    } else if (job === 'lift') {
      const child = figures.find(c => c.spec.on === f.spec.id);
      if (!child?.spot) return;
      const [x, y, z] = seatOf(child, f);
      f.root.updateMatrixWorld(true);
      // under the arms, a hand each side
      for (const [hand, side] of [['left', 1], ['right', -1]]) {
        f.targets[hand].position.copy(group.worldToLocal(f.root.localToWorld(at.set(x + side * .125, y + .11, z - .07))));
        f.person.reach(hand, f.targets[hand], 1);
      }
      f.person.look(f.root.localToWorld(aim.set(x, y + .38, z)), 1);
    }
  }

  /** One step of one person: the body plays on, then an old back bends and what is in the hand follows. */
  function step(f, dt) {
    if (!f.child) { f.clock += dt; work(f); }
    f.person.update(dt);
    if (working(f) === 'push') { // one foot forward, the other braced behind
      f.root.updateMatrixWorld(true);
      axis.set(1, 0, 0).applyQuaternion(f.root.quaternion);
      for (const [name, by] of /** @type {const} */ ([['L Thigh', -.5], ['L Calf', .55], ['R Thigh', .16]])) turnWorld(f.person.bones['Bip01 ' + name], q.setFromAxisAngle(axis, by));
      turnWorld(f.person.bones['Bip01 Head'], q.setFromAxisAngle(axis, -.16 - .06 * f.heave));
    }
    // the weight goes from one foot to the other: the back and shoulders follow, never in step with a neighbour
    if (!f.walking && !f.child && !f.spot.job) {
      f.shift = (f.shift ?? f.i * 2.1) + dt * (.55 + (f.i % 4) * .08);
      f.root.updateMatrixWorld(true);
      axis.set(0, 0, 1).applyQuaternion(f.root.quaternion);
      turnWorld(f.person.bones['Bip01 Spine'], q.setFromAxisAngle(axis, Math.sin(f.shift) * .028));
    }
    const bent = f.spec.bent;
    if (bent) {
      f.root.updateMatrixWorld(true);
      axis.set(1, 0, 0).applyQuaternion(f.root.quaternion);
      turnWorld(f.person.bones['Bip01 Spine'], q.setFromAxisAngle(axis, bent * .65));
      turnWorld(f.person.bones['Bip01 Spine1'], q.setFromAxisAngle(axis, bent * .35));
      turnWorld(f.person.bones['Bip01 Head'], q.setFromAxisAngle(axis, -bent * .55));
    }
    const hang = f.dressed.hanging;
    if (hang) {
      f.root.updateMatrixWorld(true);
      group.worldToLocal(hang.hand.getWorldPosition(at));
      hang.object.position.copy(at);
      hang.object.position.y -= .02;
      hang.object.rotation.y = f.root.rotation.y;
      hang.object.scale.setScalar(f.spec.size);
    }
  }

  function carried(f, dt) {
    const on = byId.get(f.spec.on);
    if (!on) return;
    on.root.updateMatrixWorld(true);
    const seat = seatOf(f, on);
    group.worldToLocal(on.root.localToWorld(at.fromArray(seat)));
    f.root.rotation.y = on.root.rotation.y + (on.spot.job === 'lift' ? .15 : .35);
    // sat by their own seat, not by their feet
    f.root.position.copy(at).sub(aim.copy(f.seat).applyAxisAngle(UP, f.root.rotation.y));
    if (dt) f.person.update(dt);
  }

  /** Put everybody where this scene wants them, already settled. */
  function mode(id) {
    if (id === node) return;
    node = id;
    since = null;
    const flood = modeOf(id) === 'flood';
    brazier.visible = !flood;
    if (crate) {
      const takes = spotOf(FOLK.find(f => f.id === 'takes'), id);
      crate.visible = flood;
      crate.position.set(takes.at[0], 0, takes.at[1]);
    }
    // a scene's own walk-on (market-stage.js) has one of these bodies: its twin here stays away
    for (const f of figures) {
      f.away = f.spec.body === WALKON[id] && !f.child;
      f.root.visible = !f.away && !figures.some(o => o.spec.id === f.spec.on && o.spec.body === WALKON[id]);
    }
    const adults = figures.filter(f => !f.child);
    for (const f of adults) start(f);
    for (const f of adults) for (let k = 0; k < 16; k++) step(f, .05);
    for (const f of figures) if (f.child) {
      start(f);
      f.root.position.set(0, 0, 0);
      f.root.rotation.set(0, 0, 0);
      for (let k = 0; k < 8; k++) f.person.update(.05);
      f.root.updateMatrixWorld(true);
      local(f.person, f.person.bones['Bip01 Pelvis'], f.seat).multiplyScalar(f.spec.size);
      carried(f, 0);
    }
  }
  mode('stairs');

  function sway(t, dt, camera) {
    since ??= t;
    const now = t - since, flood = modeOf(node) === 'flood';
    frame++;
    // nobody stands where one of the cast has been put, or hangs in front of the lens
    let scene = group;
    while (scene.parent) scene = scene.parent;
    const cast = scene === group ? [] : scene.children.filter(o => o.visible && o.userData.headBone);
    let leg = 4; // street-flood.js rings: slots 4 to 11 are the walkers'
    for (const f of figures) {
      if (!f.child) {
        if (f.spot.route) {
          const pose = poseAt(f.spot, now + f.i * 2.3);
          if (pose.walking !== f.walking) {
            f.walking = pose.walking;
            if (pose.walking) {
              f.person.stop?.(.25);
              f.person.play(f.spot.speed < .7 ? 'walk_slow' : 'walk', {root:false, fade:.3, at:f.i * .37 % 1});
            } else {
              f.person.play('idle', {root:false, fade:.35});
              f.person.act(f.spot.cue ?? 'wait');
            }
          }
          place(f, pose);
        }
        // look at whom the scene names; else, with the water coming, back over a shoulder now and then
        if (working(f) === 'lift') { /* at the child (work) */ }
        else if (f.spot.look) f.person.look(aim.fromArray(f.spot.look), 1);
        else if (flood && Math.sin(now * .55 + f.i * 1.9) > .45) f.person.look(aim.set(6, 1.4, 3), 1);
        else f.person.look(null);
        f.owed += dt;
        if (f.walking || f.spec.lod === 'near' || frame % 2 === f.odd) { step(f, f.owed); f.owed = 0; }
      }
      const under = f.child ? byId.get(f.spec.on)?.root : f.root;
      if (!under) continue;
      const close = camera && Math.hypot(camera.position.x - under.position.x, camera.position.z - under.position.z) < 1.15;
      const taken = cast.some(o => Math.hypot(o.position.x - under.position.x, o.position.z - under.position.z) < .45);
      if (close || taken || f.away) {
        if (f.root.visible) { f.root.visible = false; f.hidden = true; }
      } else if (f.hidden) { f.root.visible = true; f.hidden = false; }
      // the water rings round the shins of whoever stands in it
      if (!f.child && f.root.visible && street && leg < 12) street.legs[leg++]?.set(f.root.position.x, f.root.position.z);
    }
    for (const f of figures) if (f.child) {
      const on = byId.get(f.spec.on);
      if (on && !on.root.visible && f.root.visible) { f.root.visible = false; f.hidden = true; }
      carried(f, frame % 2 === f.odd ? dt * 2 : 0);
      if (on?.hidden && !on.root.visible) f.root.visible = false;
    }
    for (const [k, f] of figures.entries()) {
      if (f.dressed.hanging) f.dressed.hanging.object.visible = f.root.visible;
      shades.setMatrixAt(k, m.compose(at.set(f.root.position.x, Math.max(0, f.root.position.y) + .012, f.root.position.z), level,
        size.set(.72, 1, .72).multiplyScalar(f.root.visible && !f.child ? f.spec.size : 0)));
    }
    shades.instanceMatrix.needsUpdate = true;
  }

  // breath in the cold, from those nearest the middle
  const mouths = ['gate', 'lifts', 'haul', 'calls'].map(id => byId.get(id)).filter(Boolean)
    .map(f => ({head:f.person.bones['Bip01 Head'], person:f.root}));
  // figures: for tests and tools
  return {mouths, mode, sway, figures};
}

// ---------- a line of climbers far off (sets/stairs.js) ----------
const CLIMB = ['townsfolk_5', 'townsfolk_6', 'striker_1', 'striker_2', 'striker_3', 'striker_4', 'crew_1', 'crew_2', 'crew_3', 'crew_4', 'townsfolk_2', 'townsfolk_3'];
export async function createCrowd(kit, group, /** @type {{count:number, path:any, models?:any}} */ {count, path}) {
  const people = await api();
  await people.preload(CLIMB, {lod:'far'});
  const line = [];
  for (let i = 0; i < count; i++) {
    const person = people.createPerson(CLIMB[i % CLIMB.length], {lod:'far'});
    quiet(person);
    outfit(kit, person, i);
    person.root.name = 'crowd';
    person.root.scale.setScalar(i % 5 === 3 ? .68 : .95 + (i % 3) * .04);
    person.play('walk_slow', {root:false, at:i * .37 % 1});
    group.add(person.root);
    line.push(person);
  }
  let last = null;
  return {
    update(t) {
      const dt = last === null ? .02 : Math.min(.05, Math.max(0, t - last));
      last = t;
      line.forEach((person, i) => {
        const [x, y, z, yaw] = path(i, t);
        person.root.position.set(x, y, z);
        person.root.rotation.y = yaw;
        person.update(dt);
      });
    },
  };
}
