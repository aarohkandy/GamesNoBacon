// The tower's switchboard (patch.js): a brass desk board on the red radio desk, one jack and one engraved label to
// a caller, and a brass plug on a cloth cord. No lights of its own: the desk's lamps light it.
import * as T from 'three';
import { box, cyl, canvasTexture } from './lib.js';

export const AT = new T.Vector3(-.27, .781, -.545); // on the desk (tower.js DESK), near edge, left of the line's telephone
const TILT = -.52, FACE = new T.Vector3(0, .028, .02), PI = Math.PI;

const plate = text => canvasTexture(512, 124, (g, w, h) => {
  const tone = g.createLinearGradient(0, 0, w, h);
  tone.addColorStop(0, '#d8b672'); tone.addColorStop(.5, '#a9843f'); tone.addColorStop(1, '#c49d57');
  g.fillStyle = tone; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#4a3414'; g.lineWidth = 5; g.strokeRect(9, 9, w - 18, h - 18);
  g.font = '700 66px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#f6dfa6'; g.fillText(text, w / 2 + 2, h / 2 + 7, w - 40); // the lit lip of the cut
  g.fillStyle = '#160d04'; g.fillText(text, w / 2, h / 2 + 4, w - 40);
});

const weave = () => canvasTexture(32, 32, g => {
  g.fillStyle = '#5a1c14'; g.fillRect(0, 0, 32, 32);
  g.lineWidth = 5;
  for (let i = -32; i < 64; i += 16) {
    g.strokeStyle = '#a4402c'; g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 32, 32); g.stroke();
    g.strokeStyle = '#2e0d09'; g.beginPath(); g.moveTo(i + 8, 0); g.lineTo(i - 24, 32); g.stroke();
  }
}, {repeat:true});

export function createBoard(labels) {
  const own = [], keep = x => (own.push(x), x);
  const std = opts => keep(new T.MeshStandardMaterial(opts));
  const brass = std({color:0xbd9250, roughness:.34, metalness:.82, emissive:0x1c1005});
  const dull = std({color:0x8d6b34, roughness:.5, metalness:.75, emissive:0x120a03});
  const walnut = std({color:0x4a2c1a, roughness:.48});
  const hole = std({color:0x030202, roughness:.9});
  const grip = std({color:0x1a100b, roughness:.3});
  const group = new T.Group(), face = new T.Group();
  group.name = 'switchboard';
  group.position.copy(AT);
  face.position.copy(FACE);
  face.rotation.x = TILT;
  group.add(face);
  const add = (parent, geometry, material, x = 0, y = 0, z = 0, rx = 0) => {
    const mesh = new T.Mesh(keep(geometry), material);
    mesh.position.set(x, y, z);
    mesh.rotation.x = rx;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // the case
  add(group, box(.58, .028, .11), walnut, 0, .014, 0);
  add(group, box(.6, .008, .12), dull, 0, .004, 0);
  add(face, box(.56, .165, .022), walnut, 0, .082, -.012);
  add(face, box(.53, .142, .006), dull, 0, .08, .002);
  add(face, box(.57, .012, .03), brass, 0, .17, -.008);
  for (const x of [-.251, .251]) for (const y of [.022, .138]) add(face, cyl(.006, .006, .004, 12), brass, x, y, .007, PI / 2);
  for (const x of [-.284, .284]) add(group, box(.012, .11, .06), walnut, x, .075, -.035);

  const xs = labels.length === 2 ? [-.115, .115] : labels.map((_, i) => (i - (labels.length - 1) / 2) * .172);
  const lamps = [], rings = [];
  labels.forEach((text, i) => {
    const x = xs[i];
    add(face, cyl(.031, .033, .01, 6), dull, x, .09, .009, PI / 2);
    const ring = std({color:0xd9ac60, roughness:.26, metalness:.85, emissive:0x1c1005});
    rings.push(ring);
    add(face, new T.TorusGeometry(.0205, .0062, 10, 28), ring, x, .09, .016);
    add(face, new T.CircleGeometry(.017, 24), hole, x, .09, .0155);
    add(face, new T.TorusGeometry(.0085, .0025, 6, 18), brass, x, .139, .007);
    const glass = std({color:0x4a2a0a, roughness:.2, emissive:0xffa028, emissiveIntensity:.12});
    lamps.push(glass);
    add(face, new T.SphereGeometry(.0078, 14, 10), glass, x, .139, .007);
    const map = keep(plate(text));
    add(face, new T.PlaneGeometry(.142, .0345), std({map, roughness:.42, metalness:.35, emissive:0xffffff, emissiveMap:map, emissiveIntensity:.16}), x, .033, .0062);
  });

  // the plug: tip toward -z, the cord leaves at +z
  const plug = new T.Group();
  group.add(plug);
  add(plug, cyl(.0065, .0065, .03, 14), brass, 0, 0, -.013, PI / 2);
  add(plug, new T.SphereGeometry(.0082, 14, 10), brass, 0, 0, -.028);
  add(plug, cyl(.0125, .0125, .009, 18), brass, 0, 0, .005, PI / 2);
  add(plug, cyl(.0158, .0158, .05, 20), dull, 0, 0, .034, PI / 2);
  for (const z of [.018, .028, .038, .048]) add(plug, new T.TorusGeometry(.0158, .0022, 6, 22), brass, 0, 0, z);
  add(plug, cyl(.007, .0135, .02, 14), grip, 0, 0, .069, -PI / 2);

  const grommet = new T.Vector3(-.235, .018, .057);
  add(group, new T.TorusGeometry(.0105, .0036, 8, 18), brass, grommet.x, grommet.y, .056);
  const map = keep(weave());
  const cloth = std({map, roughness:.92});
  const cord = new T.Mesh(new T.BufferGeometry(), cloth);
  cord.receiveShadow = true;
  group.add(cord);

  // where the player's hand has it: any point of this unseen sheet just off the face
  const sheet = add(face, new T.PlaneGeometry(3, 1.6), std({side:T.DoubleSide}), 0, .08, .055);
  sheet.visible = false;

  const rest = {p:new T.Vector3(-.345, .017, .052), q:new T.Quaternion().setFromEuler(new T.Euler(0, -1.25, 0))};
  const seat = i => ({p:new T.Vector3(xs[i], .09, .03).applyQuaternion(face.quaternion).add(face.position), q:face.quaternion});
  let goal = rest, moved = true, snap = false;
  plug.position.copy(rest.p);
  plug.quaternion.copy(rest.q);
  const tail = new T.Vector3();
  function run() {
    tail.set(0, 0, .076).applyQuaternion(plug.quaternion).add(plug.position);
    const out = new T.Vector3(0, 0, .04).applyQuaternion(plug.quaternion).add(tail);
    out.y = Math.max(.008, out.y - .012);
    const low = new T.Vector3((grommet.x + tail.x) / 2 + (tail.x > grommet.x ? 0 : .02), .008, Math.max(grommet.z, tail.z) + .012);
    const points = [grommet.clone(), new T.Vector3(grommet.x, .008, .075), low, out, tail.clone()];
    const curve = new T.CatmullRomCurve3(points, false, 'centripetal');
    cord.geometry.dispose();
    cord.geometry = new T.TubeGeometry(curve, 56, .0068, 8);
    map.repeat.set(curve.getLength() / .016, 2);
  }

  return {
    group, sheet,
    /** The world point of jack i, `up` and `across` metres from it on the face. */
    jack(i, across = 0, up = 0) { return face.localToWorld(new T.Vector3(xs[i] + across, .085 + up, .012)); },
    end() { return plug.localToWorld(new T.Vector3(0, 0, .035)); },
    /** The plug goes into jack `i`, or follows the hand (a world point on the sheet), or lies on the desk. */
    aim({seated = -1, hand = null} = {}) {
      goal = seated >= 0 ? seat(seated) : hand ? {p:group.worldToLocal(hand.clone()), q:face.quaternion} : rest;
      snap = Boolean(hand && seated < 0);
      moved = true;
    },
    light(pointed, seated, held = 0) {
      lamps.forEach((glass, i) => { glass.emissiveIntensity = i === seated ? 1.6 + 3 * held : i === pointed ? 1.4 : .12; });
      rings.forEach((ring, i) => ring.emissive.setHex(i === pointed || i === seated ? 0x6a430f : 0x1c1005));
    },
    tick(dt) {
      if (!moved) return;
      const k = snap ? 1 : 1 - Math.exp(-dt * 16);
      plug.position.lerp(goal.p, k);
      plug.quaternion.slerp(goal.q, k);
      moved = plug.position.distanceTo(goal.p) > .0004;
      run();
    },
    dispose() {
      group.removeFromParent();
      cord.geometry.dispose();
      own.forEach(x => x.dispose());
    },
  };
}
