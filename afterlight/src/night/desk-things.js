// What lies on Voss's desk and what Mara can put down on it (desk.js, voss-side.js). Meshes and drawn paper
// only; nothing here moves by itself. Positions are the office set's own: the desk top is at y .78.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createActor } from '../film/cast.js';
import { redPencil } from '../film/sets/signs.js';
import { makePaper } from '../film/sets/paper.js';
import { createLantern } from '../lantern-model.js';

export const DESK = .782;
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const PI = Math.PI;
const HAND = '"Bradley Hand", "Segoe Print", cursive';
const SERIF = 'Georgia, "Times New Roman", serif';

/** Everything made here is remembered, so one call takes it all off the GPU. */
export function bag() {
  const all = [];
  const own = x => (all.push(x), x);
  own.dispose = () => { for (const x of all) x.dispose?.(); all.length = 0; };
  return own;
}

export const std = (own, color, roughness = .7, metalness = 0, more = {}) =>
  own(new T.MeshStandardMaterial({color, roughness, metalness, ...more}));

export function mesh(own, geometry, material, at = null, into = null) {
  const m = new T.Mesh(own(geometry), material);
  m.castShadow = m.receiveShadow = true;
  if (at) m.position.fromArray(at);
  into?.add(m);
  return m;
}
const slab = (w, h, d, r = .006) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1));

/** A canvas as a texture, drawn now and again whenever redraw() is called. */
export function canvas(own, w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  const t = own(new T.CanvasTexture(c));
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  const redraw = (...args) => { g.clearRect(0, 0, w, h); draw(g, w, h, ...args); t.needsUpdate = true; };
  redraw();
  return {texture:t, redraw};
}
const stains = (g, w, h, n, seed = 7) => {
  let s = seed;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(80,58,30,${r() * .09})`;
    g.beginPath(); g.ellipse(r() * w, r() * h, 2 + r() * 14, 1 + r() * 8, r() * PI, 0, PI * 2); g.fill();
  }
};
const words = (g, text, x, y, size, {font = SERIF, weight = '700', colour = '#201a12', align = 'center', width = 9999} = {}) => {
  g.fillStyle = colour;
  g.font = `${weight} ${size}px ${font}`;
  g.textAlign = align;
  String(text).split('\n').forEach((line, i) => g.fillText(line, x, y + i * size * 1.18, width));
};

/** A sheet of paper lying flat, the right way up for the one who puts it down (+z). size in metres. */
export function sheet(own, w, d, draw, {px = 512, colour = 0xffffff} = {}) {
  const art = canvas(own, px, Math.round(px * d / w), draw);
  const material = std(own, colour, .86, 0, {map:art.texture, emissiveMap:art.texture, emissive:0xffffff, emissiveIntensity:.05, side:T.DoubleSide});
  const geometry = new T.PlaneGeometry(w, d, 6, 6);
  const at = geometry.attributes.position;
  // it has been folded and carried: not a flat card
  for (let i = 0; i < at.count; i++) at.setZ(i, .0016 * Math.abs(Math.sin(at.getX(i) / w * 7)) + .0012 * Math.abs(Math.sin(at.getY(i) / d * 9)));
  geometry.rotateX(-PI / 2);
  geometry.computeVertexNormals();
  const m = mesh(own, geometry, material);
  m.userData.redraw = art.redraw;
  return m;
}

// ---------------------------------------------------------------- the things you can put down

export function fishBill(own) {
  return sheet(own, .13, .17, (g, w, h) => {
    g.fillStyle = '#cdbd97'; g.fillRect(0, 0, w, h);
    stains(g, w, h, 90, 11);
    words(g, 'OFFICE OF WORKS', w / 2, h * .09, w * .075);
    g.fillRect(w * .08, h * .12, w * .84, 4);
    words(g, 'STORAGE RENT', w / 2, h * .22, w * .11);
    words(g, 'NELL, FISH', w / 2, h * .38, w * .15, {font:HAND, width:w * .9});
    words(g, '8 YEARS', w / 2, h * .55, w * .17, {width:w * .9});
    words(g, 'paid Fridays,\nin kind', w / 2, h * .71, w * .1, {font:HAND, weight:'400'});
    // a wet thumb and the print of scales
    g.strokeStyle = 'rgba(70,80,70,.35)'; g.lineWidth = 3;
    for (let i = 0; i < 40; i++) { g.beginPath(); g.arc(w * .68 + (i % 8) * 17, h * .84 + Math.floor(i / 8) * 13 + (i % 2) * 6, 10, PI, PI * 2); g.stroke(); }
  });
}

export function dutyTag(own) {
  const group = new T.Group();
  const face = sheet(own, .075, .115, (g, w, h) => {
    g.fillStyle = '#b8934e'; g.fillRect(0, 0, w, h);
    stains(g, w, h, 70, 3);
    g.strokeStyle = '#4a3414'; g.lineWidth = w * .02; g.strokeRect(w * .05, h * .03, w * .9, h * .94);
    g.fillStyle = '#1c140a'; g.beginPath(); g.arc(w / 2, h * .11, w * .045, 0, 7); g.fill();
    words(g, 'T. VENN', w / 2, h * .36, w * .19, {width:w * .84});
    words(g, 'PUMPS', w / 2, h * .55, w * .13);
    words(g, 'DUTY\nTONIGHT', w / 2, h * .72, w * .13, {colour:'#5e120c'});
  }, {px:384});
  face.material.metalness = .55;
  face.material.roughness = .45;
  face.position.y = .004;
  group.add(face);
  const loop = mesh(own, new T.TorusGeometry(.016, .0016, 6, 20).rotateX(PI / 2), std(own, 0x7a6a4c, 1), [0, .004, -.055]);
  group.add(loop);
  return group;
}

export function receipt(own) {
  return sheet(own, .11, .15, (g, w, h) => {
    g.fillStyle = '#ddd5bd'; g.fillRect(0, 0, w, h);
    stains(g, w, h, 50, 23);
    words(g, 'OFFICE OF WORKS', w / 2, h * .1, w * .075);
    g.fillRect(w * .1, h * .13, w * .8, 3);
    words(g, 'RECEIVED,', w / 2, h * .3, w * .14);
    words(g, 'ODA VENN', w / 2, h * .46, w * .16, {width:w * .88});
    words(g, 'signed', w * .14, h * .66, w * .09, {weight:'400', align:'left'});
    words(g, 'M. Venn', w * .58, h * .82, w * .2, {font:HAND, colour:'#1c2a55'});
    g.fillStyle = '#3a3328'; g.fillRect(w * .12, h * .86, w * .76, 3);
  });
}

/** The order with both names on it (the same sheet the game shows elsewhere). */
export async function order(own, renderer) {
  const flat = await makePaper({renderer, own:x => own(x)}, 'order', .85);
  flat.rotation.x = -PI / 2;
  flat.position.y = .002;
  const group = new T.Group();
  group.add(flat);
  return group;
}

/** What Mara saw: the lantern, what is left in it, set down on the desk. */
export function lantern(own) {
  const made = createLantern({quality:'high'});
  // its own lamp would be one light more, and every material in the room would be built again: the piece's
  // carried light (set.lamp) does its work
  const lights = [];
  made.group.traverse(o => { if (/** @type {any} */ (o).isLight) lights.push(o); });
  for (const light of lights) light.removeFromParent();
  const box = new T.Box3().setFromObject(made.group), size = box.getSize(V());
  const k = .25 / size.y;
  made.group.scale.setScalar(k);
  made.group.position.y = -box.min.y * k;
  const group = new T.Group();
  group.add(made.group);
  own({dispose:() => made.dispose()});
  group.userData.update = made.update;
  return group;
}

// ---------------------------------------------------------------- the telephone

export function telephone(own) {
  const bake = std(own, 0x0d0b0a, .24, .1), brass = std(own, 0x8a6c34, .42, .85), card = std(own, 0xb9ae90, .8);
  const base = new T.Group();
  mesh(own, slab(.15, .045, .115, .018), bake, [0, .0225, 0], base);
  mesh(own, slab(.11, .03, .085, .014), bake, [0, .055, -.008], base);
  mesh(own, new T.CylinderGeometry(.034, .034, .012, 28).rotateX(.62), bake, [0, .062, .03], base);
  mesh(own, new T.CylinderGeometry(.014, .014, .004, 20).rotateX(.62), card, [0, .069, .035], base);
  mesh(own, new T.TorusGeometry(.025, .0022, 8, 28).rotateX(.62 + PI / 2), brass, [0, .068, .034], base);
  for (const x of [-.052, .052]) mesh(own, slab(.016, .03, .03), brass, [x, .082, -.012], base);
  const handset = new T.Group(); // local: the bar along x, ear at -x, mouth at +x, cups facing -y
  mesh(own, new T.TubeGeometry(new T.CatmullRomCurve3([V(-.075, .004, 0), V(-.04, .032, 0), V(.04, .032, 0), V(.075, .004, 0)]), 24, .012, 10), bake, null, handset);
  for (const x of [-.078, .078]) {
    mesh(own, new T.CylinderGeometry(.024, .031, .03, 22), bake, [x, -.006, 0], handset);
    mesh(own, new T.TorusGeometry(.029, .0022, 8, 26).rotateX(PI / 2), brass, [x, -.02, 0], handset);
  }
  const cordMaterial = std(own, 0x171210, .9);
  const cord = new T.Mesh(new T.BufferGeometry(), cordMaterial);
  cord.frustumCulled = false;
  own({dispose:() => cord.geometry.dispose()});
  const from = V(), to = V(), a = V(), b = V();
  const was = V(9, 9, 9);
  /** The cord follows the handset: a loose coil hanging between them. */
  function wire() {
    to.set(.078, -.012, 0).applyQuaternion(handset.quaternion).add(handset.position);
    if (to.distanceTo(was) < .004) return;
    was.copy(to);
    from.set(-.07, .025, -.04).add(base.position);
    a.copy(from).add(V(-.12, -.02, .02));
    b.copy(to).add(V(-.05, -.16, 0));
    a.y = Math.max(DESK + .008, a.y);
    b.y = Math.max(DESK + .008, b.y);
    cord.geometry.dispose();
    cord.geometry = new T.TubeGeometry(new T.CubicBezierCurve3(from.clone(), a.clone(), b.clone(), to.clone()), 40, .0035, 6);
  }
  const rest = () => { handset.position.copy(base.position).add(V(0, .098, -.012)); handset.rotation.set(0, 0, 0); wire(); };
  return {base, handset, cord, wire, rest};
}

/** Her own face, a stack of them fresh off the press, one of them pasted up where she can see it. */
export async function wallPoster(own, renderer) {
  const flat = await makePaper({renderer, own:x => own(x)}, 'poster', .9);
  const group = new T.Group();
  group.add(flat);
  return group;
}

// ---------------------------------------------------------------- the photograph

/** Two young women at the red wheel, laughing: photographed from the same people who walk the game. */
export async function gatePhoto(renderer) {
  const w = 768, h = 560;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#6f695f';
  g.fillRect(0, 0, w, h);
  const own = bag(), actors = [];
  try {
    const scene = new T.Scene();
    scene.background = new T.Color(0x4a463f);
    const red = std(own, 0xa8170e, .55, .2);
    const wheel = new T.Group();
    wheel.position.set(0, 1.12, .2);
    mesh(own, new T.TorusGeometry(.27, .03, 14, 64), red, null, wheel);
    mesh(own, new T.CylinderGeometry(.06, .06, .08, 24).rotateX(PI / 2), red, null, wheel);
    for (let i = 0; i < 6; i++) mesh(own, new T.CylinderGeometry(.016, .016, .27, 10), red, [Math.cos(i * PI / 3) * .13, Math.sin(i * PI / 3) * .13, 0], wheel).rotation.z = i * PI / 3 - PI / 2;
    scene.add(wheel);
    // the gate behind them: riveted iron
    const iron = std(own, 0x4c5052, .6, .5);
    mesh(own, new T.BoxGeometry(3, 2.6, .1), iron, [0, 1.3, -.75], scene);
    for (const x of [-.9, -.3, .3, .9]) mesh(own, new T.BoxGeometry(.09, 2.6, .08), iron, [x, 1.3, -.68], scene);
    for (const x of [-.9, -.3, .3, .9]) for (let y = .7; y < 2; y += .16) mesh(own, new T.SphereGeometry(.014, 6, 4), iron, [x, y, -.63], scene);
    for (const [who, x, yaw] of /** @type {[string, number, number][]} */ ([['oda', -.33, .42], ['ines', .33, -.42]])) {
      const actor = await createActor(who);
      actors.push(actor);
      actor.place(V(x, 0, -.02), yaw);
      actor.person.feel('warm', .85, .01);
      actor.person.look(V(x * .25, 1.55, 3), 1);
      // the near hand of each on the rim
      actor.person.reach(x < 0 ? 'left' : 'right', V(x * .68, 1.12, .2), 1);
      for (let i = 0; i < 40; i++) actor.person.update(.05);
      scene.add(actor.root);
    }
    const key = new T.DirectionalLight(0xfff0dc, 2.4);
    key.position.set(-1.6, 2.6, 2.2);
    scene.add(key, new T.HemisphereLight(0xd8dce4, 0x30261e, .9));
    const heads = actors.map(a => a.head(V()));
    const eye = (heads[0].y + heads[1].y) / 2;
    const camera = new T.PerspectiveCamera(30, w / h, .05, 20);
    camera.position.set(.02, eye - .14, 1.95);
    camera.lookAt(0, eye - .27, 0);
    const target = new T.WebGLRenderTarget(w, h, {samples:4, colorSpace:T.SRGBColorSpace});
    const was = renderer.getRenderTarget(), tone = renderer.toneMapping, clear = renderer.autoClear;
    renderer.toneMapping = T.NoToneMapping;
    renderer.autoClear = true;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    const pixels = new Uint8Array(w * h * 4);
    renderer.readRenderTargetPixels(target, 0, 0, w, h, pixels);
    renderer.setRenderTarget(was);
    renderer.toneMapping = tone;
    renderer.autoClear = clear;
    target.dispose();
    const image = g.createImageData(w, h);
    for (let y = 0; y < h; y++) image.data.set(pixels.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    // an old print, and the wheel the only colour left in it
    const d = image.data;
    for (let i = 0; i < d.length; i += 4) {
      const [r, gg, b] = [d[i], d[i + 1], d[i + 2]];
      if (r > 46 && gg < r * .36 && b < r * .34) continue;
      const l = Math.min(255, (r * .3 + gg * .59 + b * .11) * 1.08 + 8);
      d[i] = Math.min(255, l * 1.07);
      d[i + 1] = l * .98;
      d[i + 2] = l * .82;
    }
    g.putImageData(image, 0, 0);
  } catch (error) {
    console.warn('Afterlight night: no photograph', error);
  } finally {
    for (const a of actors) a.dispose();
    own.dispose();
  }
  const edge = g.createRadialGradient(w / 2, h * .46, w * .22, w / 2, h / 2, w * .66);
  edge.addColorStop(0, 'rgba(50,34,18,0)');
  edge.addColorStop(1, 'rgba(50,34,18,.6)');
  g.fillStyle = edge;
  g.fillRect(0, 0, w, h);
  stains(g, w, h, 220, 41);
  return c;
}

/** The frame. Local: lying face down it shows its back (+y); the print is on -y. */
export function frame(own, picture) {
  const group = new T.Group();
  const wood = std(own, 0x2a1a10, .45), gilt = std(own, 0x6c5630, .4, .7);
  mesh(own, slab(.23, .014, .175, .005), wood, [0, .007, 0], group);
  const back = sheet(own, .19, .135, (g, w, h) => {
    g.fillStyle = '#8d7a58'; g.fillRect(0, 0, w, h);
    stains(g, w, h, 90, 5);
    words(g, 'FIRST SHIFT', w / 2, h * .58, w * .115, {font:HAND, colour:'#2a1c10'});
  });
  back.position.y = .0145;
  group.add(back);
  const print = canvas(own, 768, 560, (g, w, h) => g.drawImage(picture, 0, 0, w, h));
  const face = mesh(own, new T.PlaneGeometry(.19, .1386), std(own, 0xffffff, .5, 0, {map:print.texture, emissiveMap:print.texture, emissive:0xffffff, emissiveIntensity:.3}), [0, -.0006, 0], group);
  face.rotation.x = PI / 2; // looks down, its top toward +z: upright once the frame is stood up toward you
  for (const x of [-.1, .1]) mesh(own, slab(.012, .006, .15, .002), gilt, [x, -.002, 0], group);
  for (const z of [-.074, .074]) mesh(own, slab(.212, .006, .012, .002), gilt, [0, -.002, z], group);
  return group;
}

// ---------------------------------------------------------------- small things on the desk

export function pencil(own) {
  const p = redPencil(x => own(x));
  p.scale.setScalar(1.05);
  return p;
}

export function halfSandwich(own) {
  const group = new T.Group();
  const paper = sheet(own, .19, .16, (g, w, h) => {
    g.fillStyle = '#cfc6ac'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(90,80,55,.25)'; g.lineWidth = 3;
    for (let i = 0; i < 16; i++) { g.beginPath(); g.moveTo((i * 97) % w, 0); g.lineTo((i * 211) % w, h); g.stroke(); }
    stains(g, w, h, 30, 9);
  }, {px:256});
  group.add(paper);
  const triangle = (size, depth, bevel) => {
    const s = new T.Shape([new T.Vector2(-size, -size * .62), new T.Vector2(size, -size * .62), new T.Vector2(-size, size * .78)]);
    return new T.ExtrudeGeometry(s, {depth, bevelEnabled:true, bevelSize:bevel, bevelThickness:bevel, bevelSegments:3}).rotateX(-PI / 2);
  };
  const bread = std(own, 0xb89460, .95), filling = std(own, 0x5d4a22, .9), crust = std(own, 0x6e4418, .9);
  mesh(own, triangle(.045, .012, .004), bread, [0, .006, 0], group);
  mesh(own, triangle(.046, .007, .001), filling, [.002, .022, .001], group);
  mesh(own, triangle(.045, .012, .004), bread, [0, .033, 0], group);
  mesh(own, slab(.1, .036, .008), crust, [0, .026, .03], group);
  return group;
}

/** A small brass desk clock. set(left) with left from 1 (all the time) to 0. */
export function deskClock(own) {
  const group = new T.Group();
  const brass = std(own, 0x9a7a3a, .34, .9), black = std(own, 0x0c0a08, .5);
  mesh(own, new T.CylinderGeometry(.062, .062, .036, 40).rotateX(PI / 2), brass, [0, .072, 0], group);
  mesh(own, new T.TorusGeometry(.057, .006, 10, 48), brass, [0, .072, .019], group);
  for (const x of [-.038, .038]) mesh(own, new T.CylinderGeometry(.006, .009, .016, 10), brass, [x, .008, 0], group);
  mesh(own, new T.CylinderGeometry(.008, .008, .014, 12), brass, [0, .141, 0], group);
  const art = canvas(own, 256, 256, (g, w, h, left = 1) => {
    g.fillStyle = '#e6dfc8'; g.fillRect(0, 0, w, h);
    g.save();
    g.translate(w / 2, h / 2);
    g.fillStyle = '#9c2a1c';
    g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, w * .34, -PI / 2, -PI / 2 + PI * 2 * left); g.closePath(); g.fill();
    g.fillStyle = '#241c12';
    for (let i = 0; i < 24; i++) { g.rotate(PI / 12); g.fillRect(-2, -w * .46, 4, i % 6 === 5 ? 30 : 14); }
    g.restore();
    words(g, 'II MIN', w / 2, h * .74, 24, {weight:'400'});
  });
  const face = mesh(own, new T.CircleGeometry(.053, 40), std(own, 0xffffff, .3, 0, {map:art.texture, emissiveMap:art.texture, emissive:0xffffff, emissiveIntensity:.14}), [0, .072, .0195], group);
  face.castShadow = false;
  const hand = new T.Group();
  hand.position.set(0, .072, .022);
  mesh(own, new T.BoxGeometry(.0042, .046, .002), black, [0, .019, 0], hand);
  mesh(own, new T.CircleGeometry(.006, 16), black, [0, 0, .0015], hand);
  group.add(hand);
  let shown = -1;
  group.userData.set = left => {
    hand.rotation.z = -PI * 2 * (1 - left);
    const step = Math.ceil(left * 120);
    if (step !== shown) { shown = step; art.redraw(step / 120); }
  };
  return group;
}

/** A high-backed leather chair, its back only as high as her shoulders. Faces +z. */
export function chairBack(own) {
  const group = new T.Group();
  const leather = std(own, 0x231712, .55), wood = std(own, 0x2a1c12, .5);
  mesh(own, slab(.5, .09, .46, .03), leather, [0, .44, 0], group);
  mesh(own, slab(.48, .56, .08, .035), leather, [0, .8, -.24], group).rotation.x = -.08;
  for (const x of [-.22, .22]) mesh(own, slab(.05, .44, .05), wood, [x, .21, -.18], group);
  for (const x of [-.27, .27]) mesh(own, slab(.06, .05, .4, .02), wood, [x, .66, -.03], group);
  return group;
}

/** The night's duty form for the gate. sign(k, which): k 0..1 of the second name being written. */
export function gateForm(own) {
  const script = '"Snell Roundhand", "Bradley Hand", "Segoe Script", cursive';
  const m = sheet(own, .24, .31, (g, w, h, first = 1, second = 0) => {
    g.fillStyle = '#d8ceb2'; g.fillRect(0, 0, w, h);
    stains(g, w, h, 80, 13);
    words(g, 'OFFICE OF WORKS', w / 2, h * .08, w * .08);
    g.fillRect(w * .1, h * .11, w * .8, 4);
    words(g, 'SEA GATE', w / 2, h * .2, w * .11);
    words(g, 'Open to the south street.', w / 2, h * .29, w * .06, {weight:'400'});
    words(g, 'DIRECTOR', w * .1, h * .53, w * .045, {align:'left'});
    words(g, 'GATE DUTY', w * .1, h * .79, w * .045, {align:'left'});
    g.fillRect(w * .1, h * .49, w * .8, 3);
    g.fillRect(w * .1, h * .75, w * .8, 3);
    const write = (text, x, y, k) => {
      if (k <= 0) return;
      g.font = `italic ${w * .14}px ${script}`;
      const long = g.measureText(text).width;
      g.save();
      g.beginPath(); g.rect(x - 4, y - w * .16, long * k + 6, w * .24); g.clip();
      words(g, text, x, y, w * .14, {font:script, weight:'400', colour:'#17233f', align:'left'});
      g.restore();
    };
    write('E. Voss', w * .28, h * .47, first);
    write('O. Venn', w * .26, h * .73, second);
  }, {px:768});
  // where the nib is while the second name is written, in the sheet's own metres
  m.userData.nib = k => V(.24 * (-.24 + .48 * k), .004, .31 * (.215 + .008 * Math.sin(k * 60)));
  return m;
}
