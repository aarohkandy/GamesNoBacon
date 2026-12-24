// The things people hold. Every person is dressed with one of each, hidden, when they are made
// (cast.js), so the loading draw builds their shaders and nothing compiles mid-scene. Geometry and
// materials are shared by everyone and never disposed.
//   dress(root)                  adds the hidden props to a person
//   take(root, kind)             -> {object, kind, grip, hangs, half:[x,y,z]}   give it back with put(root, thing)
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createLantern } from '../../lantern-model.js';

const std = (color, roughness, metalness = 0, extra = {}) => new T.MeshStandardMaterial({color, roughness, metalness, ...extra});
let made = null;

function sheet() {
  const c = typeof document === 'undefined' ? null : document.createElement('canvas');
  if (!c) return std(0xb7ad94, .92);
  c.width = 256;
  c.height = 192;
  const g = c.getContext('2d');
  g.fillStyle = '#cfc5a9';
  g.fillRect(0, 0, 256, 192);
  g.fillStyle = '#3d362c';
  g.fillRect(24, 18, 140, 10);
  for (let y = 44, i = 0; y < 150; y += 13, i++) g.fillRect(24, y, 208 - (i * 53 % 90), 3);
  g.fillStyle = '#7d1f17';
  g.fillRect(150, 160, 70, 4);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  return std(0xffffff, .92, 0, {map});
}

/** name -> {parts: [geometry, material, position?, rotation?][], grip, hangs, half} */
function kinds() {
  if (made) return made;
  const brass = std(0xa9823e, .4, .85), black = std(0x15120f, .42, .2), enamel = std(0xb9b4a6, .3), wood = std(0x3a2517, .7);
  const leather = std(0x2b1a12, .6), canvas = std(0x6b5f48, .95), rope = std(0x8a7650, .95), paper = sheet();
  const red = std(0x7d1f17, .55), white = std(0xcfc9bb, .85), cloth = std(0x3f4a55, .92), bread = std(0xa06a32, .85);
  const green = std(0x3d5a2c, .8), silver = std(0x9da2a4, .35, .9);
  const box = (x, y, z, r = .006) => new RoundedBoxGeometry(x, y, z, 2, Math.min(r, x / 2.2, y / 2.2, z / 2.2));
  const cyl = (a, b, h, n = 16) => new T.CylinderGeometry(a, b, h, n);
  const lantern = createLantern({quality:'low'}).group;
  const bounds = new T.Box3().setFromObject(lantern), tall = .3 / (bounds.max.y - bounds.min.y);
  lantern.scale.setScalar(tall);
  lantern.position.y = -bounds.max.y * tall; // the origin is its ring: it hangs from there
  // a bundle of cloth: a soft lumpy roll, not a box
  const soft = (x, y, z) => {
    const g = new T.SphereGeometry(1, 20, 14), p = g.attributes.position, v = new T.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const lump = 1 + .13 * Math.sin(v.x * 7 + v.y * 5) * Math.cos(v.z * 6 - v.y * 3);
      p.setXYZ(i, v.x * x / 2 * lump, v.y * y / 2 * lump, v.z * z / 2 * lump);
    }
    g.computeVertexNormals();
    return g;
  };
  // an old telephone handset: a bowed grip and a flared cup at each end, turned to the face, the
  // lacquer rubbed brown where thirty years of hands have held it, a brass ring round each cup so
  // that it reads against a cheek and against the dark
  function handset() {
    const lacquer = std(0xffffff, .34, .1, {vertexColors:true});
    const worn = g => {
      const p = g.attributes.position, color = new Float32Array(p.count * 3), c = new T.Color(0x0d0b0a), rub = new T.Color(0x3a2618);
      const mixed = new T.Color();
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i), grain = .5 + .5 * Math.sin(p.getX(i) * 610 + y * 270) * Math.sin(p.getZ(i) * 530 - y * 190);
        mixed.copy(c).lerp(rub, Math.max(0, 1 - Math.abs(y - .006) / .045) * grain + (Math.abs(y) > .088 ? .35 * grain : 0));
        mixed.toArray(color, i * 3);
      }
      g.setAttribute('color', new T.BufferAttribute(color, 3));
      return g;
    };
    const bar = new T.TubeGeometry(new T.CatmullRomCurve3([[0, -.078, .004], [0, -.045, -.014], [0, 0, -.02], [0, .045, -.014], [0, .078, .004]]
      .map(([x, y, z]) => new T.Vector3(x, y, z))), 24, .0115, 12);
    const cup = (end, wide) => worn(new T.LatheGeometry([[0, -.016], [.012, -.015], [.015, -.004], [.022, .004], [wide, .01], [wide, .015], [wide - .004, .017], [.009, .0135], [0, .013]]
      .map(([x, y]) => new T.Vector2(x, y)), 24).rotateX(Math.PI / 2).translate(0, end, .008));
    const ring = wide => new T.TorusGeometry(wide - .0012, .0028, 8, 28);
    return [[worn(bar), lacquer], [cup(.082, .031), lacquer], [cup(-.082, .029), lacquer],
      [ring(.031), brass, [0, .082, .0235]], [ring(.029), brass, [0, -.082, .0235]]];
  }
  // its cord: short lengths laid end to end every frame (drape), so it hangs from wherever the mouthpiece is
  const link = cyl(.0048, .0048, 1, 6), flex = std(0x221c17, .55);
  made = {
    lantern:{parts:[lantern], grip:{type:'small'}, hangs:true, half:[.085, .15, .085]},
    paper:{parts:[[box(.21, .002, .15, .001), paper]], grip:{type:'flat'}, half:[.105, .001, .075]},
    book:{parts:[[box(.13, .032, .18), red], [box(.122, .024, .172), white, [.007, 0, 0]]], grip:{type:'flat'}, half:[.065, .016, .09]},
    photo:{parts:[[box(.09, .002, .12, .001), white], [box(.074, .001, .1, .0004), cloth, [0, .0016, 0]]], grip:{type:'flat'}, half:[.045, .001, .06]},
    tag:{parts:[[box(.055, .003, .095, .001), paper], [new T.TorusGeometry(.012, .0016, 6, 14), rope, [0, 0, -.058], [Math.PI / 2, 0, 0]]], grip:{type:'flat'}, half:[.028, .002, .05]},
    phone:{parts:handset(), grip:{type:'small', curl:[.5, .7, .75, .8, .85]}, half:[.026, .1, .032]},
    flex:{parts:Array.from({length:CORD}, () => [link, flex]), grip:{type:'small'}, half:[.005, .2, .005]},
    mic:{parts:[[cyl(.03, .03, .055), silver, [0, .075, 0]], [cyl(.013, .016, .13), black]], grip:{type:'small'}, half:[.03, .1, .03]},
    mug:{parts:[[cyl(.042, .037, .095, 20), enamel], [new T.TorusGeometry(.027, .006, 6, 14), enamel, [.047, 0, 0]]], grip:{type:'cup'}, half:[.042, .048, .042]},
    key:{parts:[[new T.TorusGeometry(.02, .0045, 8, 18), brass, [-.03, 0, 0], [Math.PI / 2, 0, 0]], [box(.065, .007, .009, .002), brass, [.022, 0, 0]], [box(.009, .007, .024, .002), brass, [.05, 0, .01]]], grip:{type:'small'}, half:[.055, .005, .02]},
    coin:{parts:[[cyl(.016, .016, .004, 18), silver]], grip:{type:'small', curl:[.55, .6, .2, .25, .3]}, half:[.016, .002, .016]},
    pencil:{parts:[[cyl(.0055, .0055, .16, 8), red, [0, 0, 0], [0, 0, Math.PI / 2]]], grip:{type:'small', curl:[.6, .55, .65, .9, .95]}, half:[.08, .006, .006]},
    rope:{parts:[[new T.TorusGeometry(.11, .016, 8, 26), rope, [0, -.11, 0]], [new T.TorusGeometry(.098, .015, 8, 26), rope, [.008, -.11, .026]]], grip:{type:'small'}, hangs:true, half:[.12, .12, .03]},
    cord:{parts:[[cyl(.009, .009, 1, 8), rope]], grip:{type:'small'}, half:[.5, .01, .01]},
    cloth:{parts:[[soft(.3, .11, .2), cloth]], grip:{type:'flat'}, half:[.15, .05, .1]},
    linen:{parts:[[soft(.34, .1, .22), white]], grip:{type:'flat'}, half:[.17, .05, .11]},
    sack:{parts:[[soft(.26, .34, .2), canvas, [0, -.2, 0]], [cyl(.025, .05, .07, 10), canvas, [0, -.035, 0]]], grip:{type:'small'}, hangs:true, half:[.13, .2, .1]},
    pail:{parts:[[new T.CylinderGeometry(.12, .095, .22, 20, 1, true), silver, [0, -.2, 0]], [new T.TorusGeometry(.115, .006, 6, 20, Math.PI), silver, [0, -.09, 0]]], grip:{type:'small'}, hangs:true, half:[.12, .16, .12]},
    case:{parts:[[box(.3, .2, .12, .018), leather], [new T.TorusGeometry(.04, .008, 6, 14, Math.PI), leather, [0, .1, 0]]], grip:{type:'small'}, half:[.15, .1, .06]},
    box:{parts:[[box(.34, .16, .24, .01), wood]], grip:{type:'flat'}, half:[.17, .08, .12]},
    bread:{parts:[[soft(.11, .07, .09), bread]], grip:{type:'small'}, half:[.055, .035, .045]},
    fruit:{parts:[[new T.SphereGeometry(.037, 16, 12), green], [cyl(.003, .003, .03, 6), wood, [0, .045, 0]]], grip:{type:'small'}, half:[.037, .037, .037]},
    tool:{parts:[[cyl(.012, .012, .11, 10), wood, [0, -.02, 0]], [cyl(.0045, .0045, .13, 8), silver, [0, .09, 0]]], grip:{type:'small'}, half:[.012, .1, .012]},
    bell:{parts:[[new T.CylinderGeometry(.022, .05, .075, 18, 1, true), brass, [0, -.075, 0]], [cyl(.011, .011, .06, 10), wood, [0, -.01, 0]]], grip:{type:'small'}, hangs:true, half:[.05, .06, .05]},
    bedding:{parts:[[soft(.46, .24, .3), white], [soft(.4, .1, .28), cloth, [0, .12, 0]]], grip:{type:'flat'}, half:[.23, .12, .15]},
  };
  return made;
}

const CORD = 24;
const UP = new T.Vector3(0, 1, 0), way = new T.Vector3();
/** Lays a 'flex' along `points` (CORD + 1 of them, in its holder's own space). The thing itself is at the
 *  first, so it counts as where it is held. */
export function drape(thing, points) {
  thing.object.position.copy(points[0]);
  thing.object.children.forEach((piece, i) => {
    way.subVectors(points[i + 1], points[i]);
    const long = way.length();
    piece.position.addVectors(points[i], points[i + 1]).multiplyScalar(.5).sub(points[0]);
    piece.scale.set(1, long + .004, 1);
    piece.quaternion.setFromUnitVectors(UP, way.divideScalar(long || 1));
  });
}

function build(kind) {
  const spec = kinds()[kind], object = new T.Group();
  object.name = 'held:' + kind;
  for (const part of spec.parts) {
    if (!Array.isArray(part)) { object.add(part.clone()); continue; }
    const [geometry, material, p, r] = part, mesh = new T.Mesh(geometry, material);
    if (p) mesh.position.fromArray(p);
    if (r) mesh.rotation.set(r[0], r[1], r[2]);
    object.add(mesh);
  }
  object.traverse((/** @type {any} */ o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } });
  return object;
}

export const KINDS = () => Object.keys(kinds());

export function dress(root) {
  const bag = root.userData.props = {};
  for (const kind of Object.keys(kinds())) {
    const object = build(kind);
    object.visible = false;
    root.add(object);
    bag[kind] = object;
  }
}

/** A prop stays a child of its holder, so it is hidden whenever they are. */
export function take(root, kind) {
  const spec = kinds()[kind];
  if (!root.userData.props) dress(root);
  // two of one kind at once (a lantern in each hand) is rare: the second is built then
  const spare = root.userData.props[kind].visible;
  const object = spare ? build(kind) : root.userData.props[kind];
  if (spare) root.add(object);
  object.visible = true;
  return {object, kind, grip:spec.grip, hangs:Boolean(spec.hangs), half:spec.half, spare};
}

export function put(root, thing) {
  if (thing.spare) { thing.object.removeFromParent(); return; }
  thing.object.visible = false;
  thing.object.position.set(0, 0, 0);
  thing.object.quaternion.identity();
  thing.object.scale.setScalar(1);
  if (thing.object.parent !== root) root.add(thing.object);
}
