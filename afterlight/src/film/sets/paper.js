// The paper in this story, made to be held close and read: the lantern's tag with its stamped photograph,
// the order, the family photograph, Voss's poster and the old newspaper. Each is at its real size with a
// texture of at least 1024 pixels, has a back and an edge, bent corners and the marks of a wet night.
// The faces on the tags and posters are photographed here from the same people who walk the game; the
// family photograph is one picture, taken once (assets/art/family-quay.jpg).
// City things are printed; what is private is written by hand (lettering.js).
import * as T from 'three';
import { createActor } from '../cast.js';
import { ready } from '../ready.js';
import { write } from '../lettering.js';

const PHOTO = new URL('../../../assets/art/family-quay.jpg', import.meta.url).href;

/** A head and shoulders of one of the cast as a canvas, lit like a sitting. */
export async function portrait(renderer, who, size = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = '#8a867e';
  g.fillRect(0, 0, size, size);
  let actor;
  try { actor = await createActor(who); }
  catch (error) { console.warn('Afterlight portrait', who, error); return c; }
  const scene = new T.Scene();
  scene.background = new T.Color(0x5d5a54);
  actor.place(new T.Vector3(), .18);
  actor.update(.001, { still: true });
  scene.add(actor.root);
  const key = new T.DirectionalLight(0xfff2e2, 2.6);
  key.position.set(-1.2, 2.4, 2);
  scene.add(key, new T.HemisphereLight(0xdfe4ee, 0x3a2e24, 1.3));
  const head = actor.head(new T.Vector3());
  const camera = new T.PerspectiveCamera(22, 1, .05, 10);
  camera.position.set(head.x, head.y + .02, head.z + 1.25);
  camera.lookAt(head.x, head.y - .06, head.z);
  await ready(renderer, scene, camera);
  const target = new T.WebGLRenderTarget(size, size, { samples: 4, colorSpace: T.SRGBColorSpace });
  const was = renderer.getRenderTarget(), tone = renderer.toneMapping, clear = renderer.autoClear;
  renderer.toneMapping = T.NoToneMapping;
  renderer.autoClear = true;
  renderer.setRenderTarget(target);
  renderer.render(scene, camera);
  const pixels = new Uint8Array(size * size * 4);
  renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels);
  renderer.setRenderTarget(was);
  renderer.toneMapping = tone;
  renderer.autoClear = clear;
  const image = g.createImageData(size, size);
  for (let y = 0; y < size; y++) image.data.set(pixels.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
  g.putImageData(image, 0, 0);
  target.dispose();
  actor.dispose();
  return c;
}

// An old print: grey-brown, soft at the edge, speckled.
function print(g, face, x, y, w, h) {
  g.save();
  g.filter = 'grayscale(1) sepia(.45) contrast(1.15)';
  g.drawImage(face, face.width * .12, 0, face.width * .76, face.height, x, y, w, h);
  g.restore();
  const edge = g.createRadialGradient(x + w / 2, y + h * .45, w * .2, x + w / 2, y + h / 2, w * .8);
  edge.addColorStop(0, 'rgba(60,40,20,0)');
  edge.addColorStop(1, 'rgba(60,40,20,.55)');
  g.fillStyle = edge;
  g.fillRect(x, y, w, h);
}

function sheet(w, h, paper, draw, age = 1, wet = 0) {
  const c = document.createElement('canvas'), scale = Math.max(1, 1024 / Math.min(w, h));
  c.width = Math.round(w * scale);
  c.height = Math.round(h * scale);
  const g = c.getContext('2d');
  g.scale(scale, scale);
  g.fillStyle = paper;
  g.fillRect(0, 0, w, h);
  draw(g);
  for (let i = 0; i < 1400 * age; i++) {
    g.fillStyle = `rgba(${70 + Math.random() * 60},${50 + Math.random() * 40},20,${Math.random() * .14})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 4, 1 + Math.random() * 4);
  }
  // rain: a darker blot with a harder rim where it has begun to dry
  for (let i = 0; i < wet; i++) {
    const x = w * ((i * .618 + .13) % 1), y = h * ((i * .371 + .07) % 1), r = w * (.012 + .03 * ((i * .73) % 1));
    g.fillStyle = 'rgba(62,46,22,.13)';
    g.beginPath(); g.ellipse(x, y, r, r * 1.15, i, 0, 7); g.fill();
    g.strokeStyle = 'rgba(62,46,22,.2)';
    g.lineWidth = 1.6;
    g.stroke();
  }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export const DESIGNS = {
  // the lantern's tag: a brass plate, the name, the stamped photograph
  tag: { size: [.11, .15], paper: '#c9a764', draw: (g, face) => {
    g.strokeStyle = '#4a3414'; g.lineWidth = 8; g.strokeRect(14, 14, 484, 672);
    g.beginPath(); g.arc(256, 52, 18, 0, 7); g.fillStyle = '#1c140a'; g.fill();
    print(g, face, 76, 100, 360, 390);
    g.fillStyle = '#1c1408'; g.textAlign = 'center';
    g.font = '700 82px Georgia, serif'; g.fillText('ODA VENN', 256, 588);
    g.font = '42px Georgia, serif'; g.fillText('SEA GATE', 256, 650);
  }, w: 512, h: 700, metal: .7, rough: .45 },
  // the family photograph: one print of one moment, creased and thumbed already in the file
  photo: { size: [.17, .123], paper: '#dcd4bf', age: 0, rough: .42, draw: (g, picture) => {
    if (picture) g.drawImage(picture, 0, 0, 1600, 1156);
  }, w: 1600, h: 1156 },
  // the order she countersigned: typed, two signatures, a stamp, folded in three
  order: { size: [.16, .22], paper: '#d8ceb2', draw: g => {
    g.fillStyle = '#1f1a12'; g.textAlign = 'center';
    g.font = '700 40px Georgia, serif'; g.fillText('PORT OF BELLWEATHER', 256, 66, 460);
    g.fillRect(46, 84, 420, 4);
    g.font = '700 54px Georgia, serif'; g.fillText('ORDER', 256, 158);
    g.font = '700 48px Georgia, serif'; g.fillText('OPEN THE SEA GATE', 256, 240, 440);
    g.textAlign = 'left'; g.font = '28px "Courier New", monospace';
    g.fillText('By order of the Director.', 54, 312);
    g.fillText('To take effect at once.', 54, 352);
    // two signatures, each in its own hand
    write(g, 'Voss', 190, 478, 52, {slant:.34, seed:21, color:'#1c2540'});
    write(g, 'O. Venn', 150, 600, 40, {slant:.08, seed:4, color:'#1c2540'});
    g.fillStyle = '#1f1a12'; g.fillRect(54, 496, 404, 3); g.fillRect(54, 618, 404, 3);
    g.font = '24px "Courier New", monospace'; g.fillText('DIRECTOR', 54, 526); g.fillText('COUNTERSIGNED, GATE DUTY', 54, 648);
    g.strokeStyle = 'rgba(150,40,30,.7)'; g.lineWidth = 8; g.beginPath(); g.arc(110, 450, 56, 0, 7); g.stroke();
    g.strokeStyle = 'rgba(80,60,30,.25)'; g.lineWidth = 6;
    for (const y of [236, 470]) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y + 6); g.stroke(); }
  }, w: 512, h: 700 },
  poster: { size: [.62, .9], paper: '#d9cfb4', draw: (g, face) => {
    g.fillStyle = '#1d2740'; g.fillRect(24, 24, 576, 860);
    print(g, face, 80, 70, 464, 540);
    g.fillStyle = '#e9e0c6'; g.textAlign = 'center';
    g.font = '700 74px Georgia, serif'; g.fillText('DIRECTOR VOSS', 312, 710, 540);
    g.font = '700 104px Georgia, serif'; g.fillText('STAY CALM', 312, 832, 540);
  }, w: 624, h: 908 },
  news: { size: [.62, .84], paper: '#b9a77e', draw: (g, face) => {
    g.fillStyle = '#211a10'; g.textAlign = 'center';
    g.font = '700 42px Georgia, serif'; g.fillText('THE PORT EVENING POST', 310, 62, 560);
    g.fillRect(30, 80, 560, 7);
    g.font = '900 108px Georgia, serif'; g.fillText('SHE OPENED', 310, 196, 560);
    g.fillText('THE GATE', 310, 298, 560);
    g.font = '900 92px Georgia, serif'; g.fillText('611 DROWNED', 310, 396, 560);
    print(g, face, 130, 424, 360, 400);
    // someone has scratched her eyes out, with a nail: thin torn lines, the paper's pale fibre showing
    g.lineCap = 'round';
    for (const [color, width, dy] of /** @type {[string, number, number][]} */ ([['rgba(55,35,20,.8)', 3.2, 2], ['rgba(222,208,176,.9)', 1.5, 0]])) {
      g.strokeStyle = color; g.lineWidth = width;
      for (const x of [279, 341]) for (let i = 0; i < 6; i++) {
        g.beginPath(); g.moveTo(x - 24, 566 + i * 4 + dy + (i % 2) * 7); g.lineTo(x + 24, 582 - i * 4 + dy - (i % 3) * 5); g.stroke();
      }
      g.beginPath(); g.moveTo(232, 584 + dy); g.quadraticCurveTo(312, 560 + dy, 392, 571 + dy); g.stroke();
    }
  }, w: 620, h: 840 },
  // the old man's wife: the same kind of tag, another name
  oldtag: { size: [.11, .15], paper: '#c2a362', draw: (g, face) => {
    g.strokeStyle = '#4a3414'; g.lineWidth = 8; g.strokeRect(14, 14, 484, 672);
    g.beginPath(); g.arc(256, 52, 18, 0, 7); g.fillStyle = '#1c140a'; g.fill();
    print(g, face, 76, 100, 360, 390);
    g.fillStyle = '#1c1408'; g.textAlign = 'center';
    g.font = '700 78px Georgia, serif'; g.fillText('ANNIE ROWE', 256, 588, 440);
    g.font = '40px Georgia, serif'; g.fillText('COOPER\u2019S LANE', 256, 650, 440);
  }, w: 512, h: 700, metal: .7, rough: .45 },
};

const WHO = { order: [], tag: ['oda'], oldtag: ['townsfolk_2'], photo: [], poster: ['ines'], news: ['oda'] };

/** A sheet of one kind as a mesh, facing +z, at its real size (times scale). */
export async function makePaper(kit, kind, scale = 1) {
  const d = DESIGNS[kind];
  const faces = [];
  for (const who of WHO[kind]) faces.push(await portrait(kit.renderer, who, 768));
  if (kind === 'photo') faces.push(await new T.ImageLoader().loadAsync(PHOTO).catch(() => null));
  const pasted = kind === 'poster' || kind === 'news';
  const map = kit.own(sheet(d.w, d.h, d.paper, g => d.draw(g, faces[0], faces.slice(1)), d.age ?? (kind === 'news' ? 3 : 1), pasted ? 5 : 9));
  const geometry = kit.own(new T.PlaneGeometry(d.size[0] * scale, d.size[1] * scale, 6, 8));
  if (!pasted) { // carried in a pocket: two corners are bent
    const at = geometry.attributes.position, w = d.size[0] * scale, h = d.size[1] * scale;
    for (let i = 0; i < at.count; i++) {
      const u = at.getX(i) / w + .5, v = at.getY(i) / h + .5;
      at.setZ(i, .05 * w * (Math.max(0, u + v - 1.55) ** 1.4 + .6 * Math.max(0, .42 - u - v) ** 1.4) + .0007 * Math.sin(u * 5 + v * 3));
    }
    geometry.computeVertexNormals();
  }
  if (pasted) {
    // pasted up wet: it has bellied and one corner has let go
    const at = geometry.attributes.position, w = d.size[0] * scale, h = d.size[1] * scale;
    for (let i = 0; i < at.count; i++) {
      const u = at.getX(i) / w + .5, v = at.getY(i) / h + .5;
      at.setZ(i, .004 * Math.sin(u * 17 + v * 5) + .05 * scale * Math.max(0, u + (1 - v) - 1.6) ** 1.5);
    }
    geometry.computeVertexNormals();
  }
  const material = kit.own(new T.MeshStandardMaterial({
    map, roughness: d.rough ?? .85, metalness: d.metal ?? 0, side: pasted ? T.DoubleSide : T.FrontSide,
    emissiveMap: map, emissive: 0xffffff, emissiveIntensity: /tag|photo/.test(kind) ? .12 : .05,
  }));
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'paper-' + kind;
  if (!pasted) { // it has a back, and thickness between the two
    const back = new T.Mesh(geometry, kit.own(new T.MeshStandardMaterial({ color: d.metal ? 0x7a6334 : 0x9c9079, roughness: d.rough ?? .9, metalness: d.metal ?? 0, side: T.BackSide })));
    back.position.z = d.metal ? -.0022 : -.0012;
    mesh.castShadow = mesh.receiveShadow = back.castShadow = true;
    mesh.add(back);
  }
  return mesh;
}
