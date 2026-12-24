// The clock on the quay, seen from everywhere: a red wedge runs from the hour hand to 2, the hour
// the sea wall goes, so what is left of the night can be read across the harbour.
// addClockTower returns { set(hours), face } and makeClockFace gives the dial alone for a room.
import * as T from 'three';
import * as L from './lib.js';

const PI = Math.PI;
const END = 2; // o'clock: the wall breaks

function dial() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const texture = new T.CanvasTexture(c);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  const set = (hours = 1) => {
    const g = c.getContext('2d'), mid = 256;
    const angle = h => (h % 12) / 12 * PI * 2 - PI / 2;
    g.fillStyle = '#e9dfc4'; g.fillRect(0, 0, 512, 512);
    // the time left, as a solid wedge
    if (hours < END) {
      g.fillStyle = '#b3231a';
      g.beginPath(); g.moveTo(mid, mid); g.arc(mid, mid, 222, angle(hours), angle(END)); g.closePath(); g.fill();
    }
    g.strokeStyle = '#1a140e'; g.fillStyle = '#1a140e';
    g.lineWidth = 14; g.beginPath(); g.arc(mid, mid, 240, 0, 7); g.stroke();
    for (let i = 1; i <= 12; i++) {
      const a = angle(i);
      g.lineWidth = i % 3 ? 9 : 16;
      g.beginPath(); g.moveTo(mid + Math.cos(a) * 224, mid + Math.sin(a) * 224); g.lineTo(mid + Math.cos(a) * 196, mid + Math.sin(a) * 196); g.stroke();
    }
    g.font = '700 74px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const i of [12, 2, 3, 6, 9]) g.fillText(String(i), mid + Math.cos(angle(i)) * 152, mid + Math.sin(angle(i)) * 152);
    const hand = (a, length, width, color) => {
      g.strokeStyle = color; g.lineWidth = width; g.lineCap = 'round';
      g.beginPath(); g.moveTo(mid - Math.cos(a) * 28, mid - Math.sin(a) * 28); g.lineTo(mid + Math.cos(a) * length, mid + Math.sin(a) * length); g.stroke();
    };
    hand(angle(hours), 128, 26, '#120d08');
    hand((hours % 1) * PI * 2 - PI / 2, 210, 14, '#120d08');
    g.fillStyle = '#120d08'; g.beginPath(); g.arc(mid, mid, 22, 0, 7); g.fill();
    texture.needsUpdate = true;
  };
  set(1);
  return { texture, set };
}

/** The dial on its own, radius in metres, facing +z, lit from behind. */
export function makeClockFace(kit, radius) {
  const face = dial();
  kit.own(face.texture);
  const material = kit.own(new T.MeshStandardMaterial({ map: face.texture, emissiveMap: face.texture, emissive: 0xffffff, emissiveIntensity: .75, roughness: .25 }));
  const mesh = new T.Mesh(kit.own(new T.CircleGeometry(radius, 48)), material);
  mesh.name = 'clock-face';
  return { mesh, set: face.set };
}

export function addClockTower(kit, group, { at, turn = 0, height = 10 }) {
  const tower = new T.Group();
  tower.position.set(.../** @type {[number, number, number]} */ (at));
  tower.rotation.y = turn;
  const batch = L.createBatch(kit);
  const { box, cyl } = L;
  const W = 3, head = 3.3, shaft = height - head;
  batch.add('stone', box(W + .5, 1.6, W + .5), { p: [0, .8, 0] });
  batch.add('brick', box(W, shaft, W), { p: [0, shaft / 2, 0], tint: 0xb8aca0, grime: .5 });
  for (const y of [1.65, shaft * .55, shaft]) batch.add('stone', box(W + .3, .2, W + .3), { p: [0, y, 0] });
  for (const x of [-1, 1]) for (const z of [-1, 1]) batch.add('stone', box(.26, shaft, .26), { p: [x * W / 2, shaft / 2, z * W / 2] });
  for (const y of [shaft * .3, shaft * .75]) {
    batch.add('glassDark', box(.5, .9, W + .04), { p: [0, y, 0] });
    batch.add('stone', box(.7, .1, W + .14), { p: [0, y - .5, 0] });
  }
  batch.add('brick', box(W + .2, head, W + .2), { p: [0, shaft + head / 2, 0], tint: 0x9a9088 });
  batch.add('stone', box(W + .6, .24, W + .6), { p: [0, height, 0] });
  batch.add('slate', cyl(.04, (W + .5) * .72, 2.6, 4).rotateY(PI / 4), { p: [0, height + 1.4, 0] });
  batch.add('brass', new T.SphereGeometry(.14, 12, 8), { p: [0, height + 2.8, 0] });
  // the painted flood mark: a white band with red where the water will stand
  batch.add('whitePaint', box(W + .06, .2, W + .06), { p: [0, 2.6, 0] });
  batch.add('redPaint', box(W + .08, .08, W + .08), { p: [0, 2.6, 0], tint: 0xff5040 });
  const faces = [];
  const y = shaft + head / 2;
  for (let i = 0; i < 4; i++) {
    const a = i * PI / 2, out = W / 2 + .13;
    batch.add('iron', new T.TorusGeometry(1.27, .09, 8, 40), { p: [Math.sin(a) * out, y, Math.cos(a) * out], r: [0, a, 0] });
    const face = makeClockFace(kit, 1.25);
    face.mesh.position.set(Math.sin(a) * out, y, Math.cos(a) * out);
    face.mesh.rotation.y = a;
    tower.add(face.mesh);
    faces.push(face);
  }
  batch.build(tower);
  group.add(tower);
  tower.updateMatrixWorld(true);
  return {
    set: hours => faces.forEach(f => f.set(hours)),
    face: tower.localToWorld(new T.Vector3(0, y, W / 2 + .2)),
  };
}
