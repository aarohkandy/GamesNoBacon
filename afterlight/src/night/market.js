// The night market (PLAN.md 4.6), before the bell: who can't manage the stairs? A fishwife puts the other end
// of her tray in your hands and you walk it to the gates. Then the room is yours: the people who will be in the
// crush when the bell goes. Nothing is timed. The 14 seconds at the bell start afterwards, as they always did.
// The only mark: 'promised' (you told a girl you would send her father up).
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { runPlace, vec, ease } from './place.js';

const PI = Math.PI;
const V = (x, y, z) => new T.Vector3(x, y, z);
const HAND = '"Bradley Hand", "Segoe Print", cursive';
const BELL = V(-1.06, 1.36, -3.04);        // the rope (sets/market.js)
const SILL = V(-1.99, 1.147, -2.82);       // the watchman's sill
const PIANO = V(2.3, 0, -.5);

// ---------- the things that are not already in the set ----------
function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
let seed = 7;
const r = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const grain = (base, dark, n = 900) => canvas(512, 256, (g, W, H) => {
  g.fillStyle = base;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < n; i++) {
    g.strokeStyle = `rgba(${dark},${.05 + r() * .22})`;
    g.lineWidth = .5 + r() * 2.2;
    const y = r() * H, x = r() * W;
    g.beginPath();
    g.moveTo(x, y);
    g.bezierCurveTo(x + 50, y + (r() - .5) * 7, x + 110, y + (r() - .5) * 9, x + 90 + r() * 200, y + (r() - .5) * 8);
    g.stroke();
  }
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() < .6 ? dark : '220,200,170'},${r() * .14})`; g.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2); }
});

/** Everything this piece makes: shared materials, so little has to compile, and all of it let go at the end. */
function workshop() {
  const owned = new Set();
  const own = x => { owned.add(x); return x; };
  const mat = options => own(new T.MeshStandardMaterial({roughness:.8, ...options}));
  const plank = own(grain('#6d5138', '25,14,6'));
  const M = {
    plank:mat({map:plank, roughness:.72}),
    wet:mat({map:plank, color:0xb9a590, roughness:.38}),
    iron:mat({color:0x1d1c1a, roughness:.5, metalness:.75}),
    brass:mat({color:0xa9813f, roughness:.34, metalness:.85}),
    fish:mat({color:0x9fb0b4, roughness:.22, metalness:.62}),
    back:mat({color:0x3c4a4a, roughness:.26, metalness:.55}),
    ice:mat({color:0xa9bec4, roughness:.14, metalness:.08, flatShading:true}),
    walnut:mat({map:own(grain('#3b2116', '8,3,1', 1400)), roughness:.24, metalness:.05}),
    ivory:mat({color:0xd9cfb4, roughness:.34}),
    ebony:mat({color:0x0b0908, roughness:.22}),
  };
  const mesh = (geometry, material, p, into, rot) => {
    const m = new T.Mesh(own(geometry), material);
    if (p) m.position.set(p[0], p[1], p[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    m.castShadow = false;
    m.receiveShadow = true;
    into?.add(m);
    return m;
  };
  const box = (w, h, d, material, p, into, rot) => mesh(new T.BoxGeometry(w, h, d), material, p, into, rot);
  return {own, mat, mesh, box, M, end:() => owned.forEach(o => o.dispose())};
}

/** A slatted fish crate, its top at `h`. */
function crate(shop, w, h, d) {
  const g = new T.Group(), {box, M} = shop;
  for (const x of [-w / 2 + .025, w / 2 - .025]) for (const z of [-d / 2 + .025, d / 2 - .025]) box(.05, h, .05, M.plank, [x, h / 2, z], g);
  for (let y = h - .05; y > .04; y -= .13) {
    for (const z of [-d / 2, d / 2]) box(w, .09, .016, M.plank, [0, y, z], g);
    for (const x of [-w / 2, w / 2]) box(.016, .09, d, M.plank, [x, y, 0], g);
  }
  for (let i = 0; i < 4; i++) box(w / 4 - .012, .02, d + .02, M.wet, [-w / 2 + w / 8 + i * w / 4, h - .01, 0], g);
  return g;
}

/** Her tray: a long box of ice and herring with a handle at each end. Length along x; its middle is the origin. */
function fishTray(shop) {
  const g = new T.Group(), {box, mesh, M} = shop;
  box(.86, .025, .38, M.wet, [0, -.03, 0], g);
  for (const z of [-.19, .19]) box(.88, .085, .022, M.wet, [0, .012, z], g);
  for (const x of [-.43, .43]) box(.022, .085, .38, M.wet, [x, .012, 0], g);
  for (const x of [-.5, .5]) {
    mesh(new T.CylinderGeometry(.014, .014, .3, 10), M.plank, [x, .035, 0], g, [PI / 2, 0, 0]);
    for (const z of [-.13, .13]) box(.08, .024, .024, M.plank, [x * .93, .035, z], g);
  }
  const lump = new T.IcosahedronGeometry(1, 0);
  shop.own(lump);
  const ice = new T.InstancedMesh(lump, M.ice, 130), m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler();
  for (let i = 0; i < 130; i++) {
    const s = .018 + r() * .022;
    m.compose(V((r() - .5) * .8, -.012 + r() * .016, (r() - .5) * .33), q.setFromEuler(e.set(r() * 3, r() * 3, r() * 3)), V(s, s * .6, s));
    ice.setMatrixAt(i, m);
  }
  ice.receiveShadow = true;
  g.add(ice);
  // herring: a belly, a dark back, a forked tail, lying head to tail
  const body = new T.LatheGeometry([[0, -.11], [.012, -.092], [.03, -.04], [.033, .02], [.023, .075], [.008, .1], [0, .105]].map(([a, b]) => new T.Vector2(a, b)), 12);
  body.rotateZ(-PI / 2);
  body.scale(1, 1, .5);
  const back = body.clone();
  back.scale(.94, .5, .8);
  back.translate(0, .016, 0);
  const fork = new T.Shape();
  fork.moveTo(0, 0); fork.lineTo(.05, .032); fork.lineTo(.034, 0); fork.lineTo(.05, -.032);
  const tail = new T.ShapeGeometry(fork);
  for (const x of [body, back, tail]) shop.own(x);
  for (let i = 0; i < 17; i++) {
    const one = new T.Group(), flip = i % 2 ? PI : 0;
    one.add(new T.Mesh(body, M.fish), new T.Mesh(back, M.back));
    const fin = new T.Mesh(tail, M.back);
    fin.position.x = .098;
    one.add(fin);
    one.position.set(-.3 + (i % 6) * .12 + (r() - .5) * .04, .016 + (i > 11 ? .022 : 0), i > 11 ? (r() - .5) * .14 : -.085 + Math.floor(i / 6) * .165 + (r() - .5) * .03);
    one.rotation.set((r() - .5) * .4, flip + (r() - .5) * .45, (r() - .5) * .14);
    one.scale.setScalar(.85 + r() * .3);
    g.add(one);
  }
  return g;
}

/** Her slate, on a post beside the stall. */
function slate(shop) {
  const g = new T.Group(), {box, mesh, own, mat, M} = shop;
  box(.05, 1.3, .05, M.plank, [0, .65, -.04], g);
  box(.66, .46, .035, M.plank, [0, 1.36, -.02], g);
  const face = own(canvas(600, 408, (c, W, H) => {
    c.fillStyle = '#20282a'; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 1800; i++) { c.fillStyle = `rgba(200,205,200,${r() * .06})`; c.fillRect(r() * W, r() * H, 1 + r() * 14, 1 + r() * 2); }
    c.fillStyle = '#e8e4d8'; c.textAlign = 'center';
    c.font = `bold 66px ${HAND}`; c.fillText('N. WARD · FISH', W / 2, 108);
    c.font = `bold 92px ${HAND}`; c.fillText('FRIDAYS', W / 2, 232);
    c.font = `bold 66px ${HAND}`; c.fillText('UP THE HILL', W / 2, 340);
  }));
  mesh(new T.PlaneGeometry(.6, .41), mat({map:face, roughness:.55}), [0, 1.36, .001], g);
  return g;
}

/** The watchman's tally coin: big, old brass, one scratch for each family. */
function tallyCoin(shop) {
  const {own, mat, mesh, M} = shop;
  const side = draw => own(canvas(256, 256, (g, S) => {
    g.fillStyle = '#b28a46'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() < .5 ? '60,38,12' : '240,212,150'},${r() * .25})`; g.fillRect(r() * S, r() * S, 1 + r() * 3, 1 + r() * 3); }
    g.strokeStyle = '#4b3310'; g.lineWidth = 8;
    g.beginPath(); g.arc(S / 2, S / 2, S * .44, 0, 7); g.stroke();
    draw(g, S);
  }));
  const front = side((g, S) => { g.fillStyle = '#3d2a0c'; g.textAlign = 'center'; g.font = '700 40px Georgia'; g.fillText('BELLWEATHER', S / 2, 84); g.font = '700 92px Georgia'; g.fillText('1', S / 2, 172); g.font = '700 26px Georgia'; g.fillText('HILL TRAM', S / 2, 208); });
  const rear = side((g, S) => {
    g.strokeStyle = '#f0d9a0'; g.lineWidth = 5; g.lineCap = 'round';
    for (let i = 0; i < 6; i++) { const x = S * .28 + i * S * .085; g.beginPath(); g.moveTo(x + r() * 6, S * .34); g.lineTo(x - r() * 6, S * .66); g.stroke(); }
  });
  const coin = mesh(new T.CylinderGeometry(.036, .036, .007, 40), [M.brass, mat({map:front, roughness:.36, metalness:.7}), mat({map:rear, roughness:.36, metalness:.7})]);
  return coin;
}

/** An upright piano roped to a handcart. Its keys face +z; the cart's handles run out along +x. */
function piano(shop) {
  const g = new T.Group(), {box, mesh, M} = shop;
  // the cart
  box(1.6, .06, .74, M.plank, [0, .36, 0], g);
  for (const z of [-.34, .34]) box(1.62, .09, .05, M.plank, [0, .34, z], g);
  for (const z of [-.43, .43]) {
    mesh(new T.TorusGeometry(.3, .028, 8, 40), M.iron, [-.15, .33, z], g);
    for (let i = 0; i < 10; i++) mesh(new T.CylinderGeometry(.013, .016, .58, 6), M.plank, [-.15, .33, z], g, [0, 0, i * PI / 10]);
    mesh(new T.CylinderGeometry(.05, .05, .09, 14), M.iron, [-.15, .33, z], g, [PI / 2, 0, 0]);
  }
  for (const z of [-.3, .3]) mesh(new T.CylinderGeometry(.022, .022, .75, 8), M.plank, [1.12, .38, z], g, [0, 0, PI / 2 - .06]);
  box(.05, .36, .05, M.plank, [.68, .18, 0], g);
  // the piano
  const y0 = .39;
  box(1.3, .5, .3, M.walnut, [0, y0 + .25, -.08], g);
  box(1.3, .46, .26, M.walnut, [0, y0 + .73, -.11], g);
  box(1.36, .045, .34, M.walnut, [0, y0 + .985, -.1], g);
  for (const x of [-.68, .68]) {
    box(.07, 1.0, .34, M.walnut, [x, y0 + .5, -.08], g);
    box(.07, .06, .24, M.walnut, [x, y0 + .55, .17], g);
    mesh(new T.CylinderGeometry(.024, .032, .5, 12), M.walnut, [x * .96, y0 + .27, .2], g);
  }
  box(1.3, .055, .2, M.walnut, [0, y0 + .52, .16], g);
  box(1.29, .1, .02, M.walnut, [0, y0 + .62, .065], g, [-.25, 0, 0]);
  for (const x of [-.36, .36]) box(.5, .3, .012, M.walnut, [x, y0 + .76, .027], g);
  for (const x of [-.55, .55]) {
    mesh(new T.TorusGeometry(.05, .006, 8, 16, PI), M.brass, [x, y0 + .8, .07], g, [0, 0, PI]);
    mesh(new T.CylinderGeometry(.011, .011, .06, 8), M.ivory, [x + .05, y0 + .84, .07], g);
  }
  // keys
  const N = 36, w = 1.24 / N, keys = [];
  for (let i = 0; i < N; i++) {
    const key = box(w - .0022, .022, .15, M.ivory, [-.62 + w * (i + .5), y0 + .562, .172], g);
    keys.push(key);
    if ([0, 1, 3, 4, 5].includes(i % 7) && i < N - 1) box(w * .55, .024, .092, M.ebony, [-.62 + w * (i + 1), y0 + .58, .142], g);
  }
  // rope holding it to the cart
  for (const x of [-.5, .46]) for (const z of [-.27, .12]) mesh(new T.CylinderGeometry(.012, .012, .66, 6), M.plank, [x, y0 + .28, z + (z > 0 ? .02 : 0)], g, [z > 0 ? .2 : -.2, 0, 0]).visible = z < 0;
  g.userData.key = keys[17];
  return g;
}

/** One struck string, out of tune with the damp: a few partials that die at their own rates, and the hammer's knock. */
function note(prefs, midi = 57) {
  const level = prefs.muted ? 0 : (prefs.volume ?? 70) / 100 * (prefs.effectsVolume ?? 100) / 100;
  if (!level || !globalThis.AudioContext) return;
  const ac = new AudioContext(), t = ac.currentTime + .02, out = ac.createGain();
  out.gain.value = level * .5;
  const tone = ac.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.setValueAtTime(3800, t);
  tone.frequency.exponentialRampToValueAtTime(700, t + 1.8);
  tone.connect(out).connect(ac.destination);
  const f = 440 * 2 ** ((midi - 69) / 12);
  [[1, .5, 3.2], [1.0035, .28, 2.6], [2.004, .2, 1.7], [3.013, .09, 1.1], [4.03, .05, .7], [5.07, .025, .45]].forEach(([ratio, gain, life], i) => {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.value = f * ratio;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + .02);
    g.gain.exponentialRampToValueAtTime(.001, t + life);
    o.connect(g).connect(tone);
    o.start(t);
    o.stop(t + life + .05);
    if (i === 0) o.onended = () => ac.close().catch(() => {}); // the longest one out shuts the door
  });
  const knock = ac.createOscillator(), k = ac.createGain();
  knock.type = 'triangle';
  knock.frequency.setValueAtTime(130, t);
  knock.frequency.exponentialRampToValueAtTime(60, t + .05);
  k.gain.setValueAtTime(0, t);
  k.gain.linearRampToValueAtTime(.25, t + .02);
  k.gain.exponentialRampToValueAtTime(.001, t + .09);
  knock.connect(k).connect(out);
  knock.start(t);
  knock.stop(t + .1);
}

/** A fishwife's apron, laid on her front as she stands: bib to mid-thigh, canvas gone grey with salt. */
function apron(shop, person) {
  const bone = name => person.bones?.['Bip01 ' + name];
  const root = person.root;
  if (!bone('Spine2') || !bone('Pelvis') || !bone('Spine')) return null;
  root.updateMatrixWorld(true);
  const at = new T.Vector3(), height = name => root.worldToLocal(bone(name).getWorldPosition(at)).y;
  const top = height('Spine2') + .05, hip = height('Pelvis'), foot = hip - .33;
  const ROWS = 10, COLS = 7, front = new Array(ROWS * COLS).fill(-1);
  const half = y => y > hip + .2 ? .105 : .19;                       // a narrow bib, a wider skirt
  const rowY = row => top - row / (ROWS - 1) * (top - foot);
  for (const mesh of person.meshes) {                                // how far her clothes come forward, cell by cell
    if (!mesh.isSkinnedMesh) continue;
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      root.worldToLocal(mesh.getVertexPosition(i, at).applyMatrix4(mesh.matrixWorld));
      const row = Math.round((top - at.y) / (top - foot) * (ROWS - 1));
      if (row < 0 || row >= ROWS) continue;
      const col = Math.round((at.x / half(rowY(row)) + 1) / 2 * (COLS - 1));
      if (col < 0 || col >= COLS || at.z > .22) continue;
      front[row * COLS + col] = Math.max(front[row * COLS + col], at.z);
    }
  }
  const cloth = new T.PlaneGeometry(1, 1, COLS - 1, ROWS - 1), p = cloth.attributes.position;
  for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
    let z = .08;                                                     // the fullest of its neighbours, so nothing pokes through
    for (let r2 = row - 1; r2 <= row + 1; r2++) for (let c2 = col - 1; c2 <= col + 1; c2++) if (r2 >= 0 && r2 < ROWS && c2 >= 0 && c2 < COLS) z = Math.max(z, front[r2 * COLS + c2]);
    p.setXYZ(row * COLS + col, (col / (COLS - 1) * 2 - 1) * half(rowY(row)), rowY(row), z + .016 - (col === 0 || col === COLS - 1 ? .025 : 0));
  }
  cloth.computeVertexNormals();
  const worn = shop.mesh(cloth, shop.mat({color:0x8a7c66, roughness:.86, side:T.DoubleSide}));
  root.add(worn);
  root.updateMatrixWorld(true);
  bone('Spine').attach(worn);
  return worn;
}

/** For one close picture: everybody else between the lens and the gate steps out of it. Returns the way back. */
function alone(scene, eye, toward, keep) {
  const ahead = toward.clone().sub(eye).setY(0).normalize(), p = new T.Vector3(), gone = [];
  scene.traverse(o => {
    if (o === keep || !o.visible || !(o.name === 'crowd' || o.userData.headBone)) return;
    o.getWorldPosition(p);
    if (p.z < -3.7) return; // behind the bars: the far crowd stays
    const d = p.sub(eye).setY(0), far = d.length();
    if (far < 4 && d.dot(ahead) > far * .6) { o.visible = false; gone.push(o); }
  });
  return () => gone.forEach(o => { o.visible = true; });
}

/** Compile the new materials for this set's lights before they are first drawn. */
async function warm(ctx, set) {
  const renderer = ctx.renderer;
  if (!renderer?.compileAsync) return;
  const target = new T.WebGLRenderTarget(1, 1, {type:T.HalfFloatType}), was = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  const done = renderer.compileAsync(set.scene, new T.PerspectiveCamera(40, 2.39, .08, 600));
  renderer.setRenderTarget(was);
  await done.catch(() => {});
  target.dispose();
}

// Where people stand: [x, z]. Camera side is +z, the gates -z (sets/market.js).
const OLD = [1.2, -1.45], GIRL = [.28, -2.62], MAN = [1.7, 1.32], SIL = [-.5, -3.12], FISH_AFTER = [-1.55, -.75];
const CASE = V(1.95, .56, .9);               // the top of the crate his case is on

async function run(ctx) {
  const shop = workshop(), {M} = shop;
  let suitcase = null;
  const loading = new GLTFLoader().loadAsync(new URL('../../assets/models/sets/vintage_suitcase/vintage_suitcase.gltf', import.meta.url).href)
    .then(g => { suitcase = g.scene; }).catch(error => console.warn('Afterlight suitcase missing', error));

  const people = {}; // fishwife, old woman, girl, man, sil
  let sunk = 0;      // how far the old woman is let down onto her crate
  const crowd = [], moved = new Set(), spot = new T.Vector3();
  const tray = fishTray(shop), coin = tallyCoin(shop), board = slate(shop), cart = piano(shop);
  const caseGroup = new T.Group();
  const heading = new T.Vector3();
  // the tray's walk: [middle of the tray, from her toward you]
  const TRAY0 = V(-.62, .84, .55), TRAY1 = V(-.42, .84, -1.42);
  const U0 = V(.4, 0, .92).normalize(), U1 = V(.06, 0, 1).normalize();
  const u = new T.Vector3(), mid = new T.Vector3(), rightOfYou = new T.Vector3(), grip = new T.Vector3();

  function setTray(c, dir, roll = 0) {
    tray.position.copy(c);
    tray.rotation.set(0, Math.atan2(-dir.z, dir.x), roll);
  }
  /** Her two hands on her end of it. */
  function herHands(weight = 1) {
    const her = people.fish;
    if (!her) return;
    heading.set(-u.z, 0, u.x); // her right is here
    for (const [hand, s] of /** @type {[string, number][]} */ ([['right', 1], ['left', -1]]))
      her.person.reach(hand, mid.clone().addScaledVector(u, -.51).addScaledVector(heading, s * .12).setY(mid.y + .05), weight);
  }
  const yourGrip = () => {
    rightOfYou.set(u.z, 0, -u.x);
    return grip.copy(mid).addScaledVector(u, .5).addScaledVector(rightOfYou, .1).setY(mid.y + .045);
  };
  /** You, holding your end: where the eye is and what it looks at. */
  function behindTray(room, bob = 0) {
    room.now.p.copy(mid).addScaledVector(u, .98).setY(1.56 + bob);
    room.now.look.copy(mid).addScaledVector(u, -.45).setY(1.56 + bob - .44);
    room.now.fov = 52;
  }
  /** Where somebody's eyes go when they speak to you: just beside the lens, never into it (only the fishwife does). */
  const aside = new T.Vector3();
  const beside = (room, by = .45) => () => aside.setFromMatrixColumn(room.eye.matrixWorld, 0).multiplyScalar(by).add(room.eye.position).clone();
  let steering = false; // somebody's run() has the old woman's eyes
  const face = (actor, target) => {
    if (!actor) return;
    const to = vec(target);
    actor.root.rotation.y = Math.atan2(to.x - actor.root.position.x, to.z - actor.root.position.z);
  };

  /** Walk someone to a spot while the room goes on. */
  function send(room, actor, to, speed = .7, then = () => {}) {
    if (!actor) return;
    const from = actor.root.position.clone(), end = V(to[0], from.y, to[1]);
    const secs = Math.max(.3, from.distanceTo(end) / speed);
    face(actor, end);
    actor.play('walk_slow');
    let t = 0;
    const off = ctx.frame(dt => {
      t = Math.min(1, t + dt / secs);
      actor.root.position.lerpVectors(from, end, t);
      if (t === 1) { off(); actor.play('idle'); then(); }
    });
  }

  /** Once he has his case up and she has been spoken to: he comes to her, and she takes his free hand. */
  function reunite(room) {
    const man = people.man, girl = people.girl;
    if (!man || !girl) return;
    send(room, man, [girl.root.position.x + .42, girl.root.position.z + .12], .6, () => {
      face(man, girl.root.position);
      face(girl, man.root.position);
      room.look(girl, () => man.head(new T.Vector3()));
      room.look(man, () => girl.head(new T.Vector3()));
      const hands = girl.root.position.clone().lerp(man.root.position, .5).setY(.74);
      girl.person.reach('left', hands, 1);
      man.person.reach('left', hands, 1);
    });
  }

  const PLACE = {
    set:'market',
    cast:['sil', 'striker_4', 'woman', 'girl', 'keeper'],
    question:'Who can’t manage the stairs?',
    views:[
      {pos:[.1, 1.6, 1.25], look:[-2.2, 1.02, -1.35], fov:42},   // her stall, the watch booth
      {pos:[.1, 1.6, 2.35], look:[-.2, 1.02, -1.7], fov:46},     // the gates, the bell
      {pos:[-.3, 1.6, 1.55], look:[2.4, .98, -.15], fov:44},     // the piano, the man and his case
    ],
    start:1,
    lamps:[[-1.7, 3.05, 1.35], [2.9, 1.95, -.55], [1.25, 2.85, -2.75], [-2.9, 1.95, .45], [-1.85, 1.9, -3.05], [-2.9, 1.95, -2.3]],

    async enter(room) {
      const {set} = room;
      await Promise.race([loading, ctx.wait(6)]);
      Object.assign(people, {fish:set.actors.striker_4, old:set.actors.woman, girl:set.actors.girl, man:set.actors.keeper, sil:set.actors.sil});

      // the crowd makes room where these five are
      const keepClear = [OLD, GIRL, MAN, SIL, FISH_AFTER, [2.3, -.5], [-.6, -.2], [-.5, -2.0], [.9, -2.1], [-1, -2.7], [-.8, -2.3]];
      set.data.group.traverse(o => {
        if (o.name !== 'crowd' || !o.visible) return;
        crowd.push(o);
        o.getWorldPosition(spot);
        if (keepClear.some(([x, z]) => Math.hypot(spot.x - x, spot.z - z) < .6)) { crowd.pop(); o.visible = false; room.onEnd(() => { o.visible = true; }); }
      });
      room.onEnd(() => moved.forEach(o => { o.visible = true; }));

      // what is put into the room
      const put = (object, x, y, z, yaw = 0) => { object.position.set(x, y, z); object.rotation.y = yaw; ctx.add(object, set.scene); return object; };
      put(crate(shop, .5, .78, .34), TRAY0.x, 0, TRAY0.z, Math.atan2(-U0.z, U0.x));
      put(crate(shop, .5, .78, .34), TRAY1.x, 0, TRAY1.z, Math.atan2(-U1.z, U1.x));
      u.copy(U0); mid.copy(TRAY0);
      put(tray, 0, 0, 0); setTray(mid, u);
      put(board, -2.02, 0, -.55, .95);
      const seat = put(crate(shop, .42, .46, .42), OLD[0], 0, OLD[1], .4);
      put(cart, PIANO.x, 0, PIANO.z, -PI / 2 + .28);
      put(coin, SILL.x, SILL.y, SILL.z, 0);
      put(crate(shop, .52, CASE.y, .4), CASE.x, 0, CASE.z, .5);
      if (suitcase) {
        const size = new T.Box3().setFromObject(suitcase).getSize(new T.Vector3());
        const laid = new T.Group();
        laid.add(suitcase);
        if (size.y < size.z) laid.rotation.x = -PI / 2; // stood on its edge, handle up
        laid.updateMatrixWorld(true);
        const b = new T.Box3().setFromObject(laid), span = b.getSize(new T.Vector3()), c = b.getCenter(new T.Vector3());
        laid.position.set(-c.x, -b.min.y, -c.z);
        const fit = new T.Group();
        fit.add(laid);
        fit.scale.set(.56 / span.x, .4 / span.y, .2 / span.z);
        caseGroup.add(fit);
      } else shop.box(.56, .4, .2, M.walnut, [0, .2, 0], caseGroup);
      shop.mesh(new T.TorusGeometry(.055, .012, 8, 18, PI), M.iron, [0, .405, 0], caseGroup);
      put(caseGroup, CASE.x, CASE.y, CASE.z, .5);

      // the people
      room.stand('striker_4', [TRAY0.x - U0.x * .72, TRAY0.z - U0.z * .72], [TRAY0.x + U0.x, 1, TRAY0.z + U0.z], 'work_mid');
      room.stand('woman', OLD, [-.2, 1, .6], 'sit');
      const girl = room.stand('girl', GIRL, [MAN[0], 1, MAN[1]], 'idle');
      if (girl) { girl.root.scale.setScalar(.8); room.onEnd(() => girl.root.scale.setScalar(1)); }
      room.stand('keeper', MAN, [CASE.x, 1, CASE.z], 'work_mid');
      room.stand('sil', SIL, [0, 1, .4], 'idle');
      room.onEnd(() => { for (const actor of Object.values(people)) for (const hand of ['left', 'right']) actor?.person.reach(hand, null); });
      people.man?.person.reach('right', CASE.clone().add(V(-.1, .41, -.02)), .9);
      people.man?.person.reach('left', CASE.clone().add(V(.15, .34, -.07)), .9);
      // she sits: her hips go to the top of the crate and the crate under them (the clip is seated on nothing)
      const her = people.old;
      if (her) {
        her.person.update(1.5);
        her.root.updateMatrixWorld(true);
        const hips = her.person.bones['Bip01 Pelvis']?.getWorldPosition(new T.Vector3());
        if (hips) {
          sunk = -Math.max(0, Math.min(.55, hips.y - set.floor - .56));
          her.root.position.y = set.floor + sunk;
          seat.position.set(hips.x, 0, hips.z);
        }
      }
      const worn = people.fish && apron(shop, people.fish.person);
      if (worn) room.onEnd(() => worn.removeFromParent());
      await warm(ctx, set);

      // ---- you come in off the quay; she is already holding her end ----
      room.now.p.set(.25, 1.6, 3.5);
      room.now.look.set(-.6, 1.0, 0);
      room.now.fov = 46;
      ctx.cue('splash');
      herHands(1);
      room.look(people.fish, 'me');
      const eyeAt = mid.clone().addScaledVector(u, .98).setY(1.56), lookAt = mid.clone().addScaledVector(u, -.45).setY(1.12);
      await room.walk({pos:eyeAt, look:lookAt, fov:50}, 2.4);
      room.lamp(mid, 1.2);
      const asked = room.say('n1', {as:'striker_4'});
      asked.catch(() => {});
      await ctx.wait(1.2);

      // ---- the one thing that has to be done: carry it with her ----
      let walking = false, gone = 0, last = 0;
      const from = TRAY0.clone(), eyeFrom = new T.Vector3(), lookFrom = new T.Vector3();
      eyeFrom.copy(room.now.p); lookFrom.copy(room.now.look);
      await room.carry('Hold to carry it with her', 4.6, (p, going, dt = 0) => {
        const up = ease(p / .2), along = ease((p - .18) / .76), down = ease((p - .9) / .1);
        u.copy(U0).lerp(U1, along).normalize();
        mid.copy(from).lerp(TRAY1, along).setY(TRAY0.y + up * .2 - down * .2);
        gone += Math.abs(along - last) * 2; last = along;
        const moving = going && along > 0 && along < 1;
        const bob = moving && !ctx.reducedMotion ? Math.abs(Math.sin(gone * PI / .46)) * .032 : 0;
        setTray(mid, u, moving ? Math.sin(gone * PI / .46) * .028 : 0);
        behindTray(room, bob - up * (1 - down) * .02);
        // the first beat comes out of where you stood
        room.now.p.lerpVectors(eyeFrom, room.now.p.clone(), Math.min(1, p * 5 + (up > .5 ? 1 : 0)));
        room.lamp(mid, 1.25);
        const her = people.fish;
        if (her) {
          if (up > .5 && !walking && moving) { walking = true; her.play('walk_slow'); her.person.play('walk_slow', {root:false, speed:-.8, fade:.25}); }
          else if (walking && !moving) { walking = false; her.play('idle'); }
          else if (!walking && up > .15) her.play('idle');
          her.root.position.copy(mid).addScaledVector(u, -.74).setY(set.floor);
          her.root.rotation.y = Math.atan2(u.x, u.z);
          herHands(1);
        }
        if (p > .02) room.reach(yourGrip(), {grip:'grip', curl:Math.min(1, up * 2), from:[1.2, -2.1]});
        if (moving) ctx.sound?.feet?.(room.eye, {x:room.now.p.x, y:set.floor, z:room.now.p.z}, dt);
      });
      lookFrom.copy(room.now.look);
      ctx.cue('splash');
      await asked;
      await ctx.wait(.5);
      // she takes the weight of nothing: the tray is down; she goes back to her stall
      room.rest();
      people.fish?.person.reach('left', null);
      people.fish?.person.reach('right', null);
      send(room, people.fish, FISH_AFTER, .85, () => { face(people.fish, [.2, 1.5, .4]); people.fish?.play('work_mid'); });
      room.used.add('tray');
      room.lamp(null);
      // step back from the gates to where the whole row can be seen
      await room.walk(this.views[1], 1.8);
    },

    tick(dt, room) {
      for (const figure of crowd) {
        figure.getWorldPosition(spot);
        const close = Object.values(people).some(a => a && Math.hypot(a.root.position.x - spot.x, a.root.position.z - spot.z) < .7);
        if (close && figure.visible) { figure.visible = false; moved.add(figure); }
        else if (!close && moved.delete(figure)) figure.visible = true;
      }
      const near = (actor, range) => actor && room.now.p.distanceTo(actor.root.position.clone().setY(1.5)) < range;
      if (!steering && near(people.old, 3.2)) room.look(people.old, beside(room));
      if (near(people.sil, 1.9)) room.look(people.sil, beside(room)); else room.look(people.sil, [-.2, 3.2, -4]);
    },

    things:[
      {id:'tray', label:'Her tray', at:[TRAY1.x, .9, TRAY1.z], required:true, run:async () => {}},
      {id:'board', label:'The slate on her stall', at:[-2.02, 1.36, -.55], shot:{pos:[-1.14, 1.52, .08], look:[-2.02, 1.5, -.55], fov:36},
        verb:'look', write:{text:'N. WARD · FISH\nFRIDAYS UP THE HILL', by:'chalked on her slate'}},
      {id:'coins', label:'The watchman’s coins', at:SILL.toArray(), async run(room) {
        await room.walk({pos:[-1.55, 1.52, -2.08], look:[SILL.x - .05, 1.18, SILL.z], fov:34});
        room.lamp(SILL, 1.2);
        room.reach(SILL.clone().add(V(0, .02, 0)), {grip:'pinch', curl:.3});
        await ctx.wait(.7);
        ctx.cue('rotate');
        const said = room.say('n2');
        said.catch(() => {});
        await room.turnOver(coin, {radius:.036, near:.3, faceUp:[PI / 2, 0, 0]});
        await said;
      }},
      {id:'arm', label:'An old woman on a crate', at:[OLD[0], 1.0, OLD[1]], async run(room) {
        const her = people.old;
        await room.walk({pos:[.52, 1.45, -.55], look:[OLD[0], .98, OLD[1]], fov:40});
        steering = true;
        room.look(her, beside(room));
        face(her, room.now.p);
        room.lamp(V(OLD[0], 1.15, OLD[1]), 1.2);
        await room.say('w1', {as:'woman'});
        const offer = V(OLD[0] - .3, .92, OLD[1] + .36);
        room.reach(offer, {grip:'open', curl:.15, from:[1.4, -1.6]});
        let up = false;
        await room.hold('Give her your arm', {seconds:1.5, onProgress:p => {
          // up off the crate
          if (her && p > .6) her.root.position.y = room.set.floor + sunk * (1 - ease((p - .6) / .4));
          her?.person.reach('left', offer, Math.min(1, p * 1.6));
          her?.person.reach('right', offer.clone().add(V(.04, -.02, -.02)), p);
          room.reach(offer.clone().add(V(0, p * .1, 0)), {grip:'grip', curl:.2 + p * .5, from:[1.4, -1.6]});
          if (p > .6 && !up) { up = true; her?.play('idle'); }
        }});
        if (!up) her?.play('idle');
        if (her) her.root.position.y = room.set.floor;
        ctx.cue('splash');
        // up the floor together, her weight on your arm: you at her side, her forearm in your hand
        const from = her ? her.root.position.clone() : V(OLD[0], 0, OLD[1]), to = V(1.35, from.y, -2.7);
        const way = to.clone().sub(from).setY(0).normalize(), flank = V(way.z, 0, -way.x); // her left
        const elbow = her?.person.bones['Bip01 L Forearm'], wrist = her?.person.bones['Bip01 L Hand'], w = V(0, 0, 0);
        const forearm = new T.Vector3(), held = () => elbow && wrist
          ? elbow.getWorldPosition(forearm).lerp(wrist.getWorldPosition(w), .45).add(V(0, -.035, 0)) : forearm;
        face(her, to);
        her?.play('walk_slow');
        room.look(her, beside(room, .35));
        const eyeFrom = room.now.p.clone(), lookFrom = room.now.look.clone();
        let t = ctx.reducedMotion ? 1 : 0, on = true; // reduced motion: you are simply there
        const off = ctx.frame(dt => {
          if (!on) return;
          t = Math.min(1, t + dt / 6);
          const at = from.clone().lerp(to, ease(t));
          her?.root.position.copy(at);
          const eye = at.clone().addScaledVector(flank, .9).addScaledVector(way, .36).setY(1.55 + (ctx.reducedMotion ? 0 : Math.abs(Math.sin(t * 16)) * .016));
          const k = ease(t * 3);
          room.now.p.lerpVectors(eyeFrom, eye, k);
          room.now.look.lerpVectors(lookFrom, at.clone().setY(1.28), k);
          room.now.fov = 40 + k * 11;
          her?.person.reach('left', at.clone().addScaledVector(flank, .24).addScaledVector(way, .2).setY(at.y + 1.05), 1);
          her?.person.reach('right', null);
          room.reach(held, {grip:'cup', curl:.6, from:[1.3, -1.7]});
          room.lamp(at.clone().setY(1.3), 1.1);
          if (her && t === 1) her.play('idle');
        });
        await ctx.wait(.6);
        await room.say('w2');
        await ctx.wait(.4);
        await room.say('w3', {as:'woman'});
        await room.until(() => t === 1);
        off();
        on = false;
        her?.person.reach('left', null);
        face(her, BELL);
        steering = false;
      }},
      {id:'promise', label:'A girl looking back', at:[GIRL[0], 1.2, GIRL[1]], async run(room) {
        const girl = people.girl;
        const at = girl ? girl.head(new T.Vector3()) : V(GIRL[0], 1.2, GIRL[1]);
        const lens = V(at.x - .2, at.y - .02, at.z + .95);
        // a cut, so nobody is seen to go: the girl, the bars and the flood behind her
        const back2 = alone(room.set.scene, lens, at, girl?.root);
        const rig = room.set.data.rig;
        // the water's light: cold, from low at one side, off the flood behind the bars
        room.set.data.rig = {...rig, lamp:{p:[at.x + 1.1, at.y - .45, at.z - .15], color:0x8fbcd0, cd:5}};
        room.onEnd(() => { back2(); room.set.data.rig = rig; });
        await room.walk({pos:lens, look:[at.x, at.y - .09, at.z], fov:34}, 0);
        room.lamp(at, 1.15);
        room.look(girl, [MAN[0], 1.2, MAN[1]]);
        await ctx.wait(.5);
        await room.say('w8', {as:'girl'});
        face(girl, beside(room, .6)());
        room.look(girl, beside(room, .4));
        await room.say('w9');
        await room.say('w10', {as:'girl'});
        // only if you choose to
        const meet = at.clone().add(V(.04, -.22, .34));
        room.reach(meet.clone().add(V(.1, -.06, .12)), {grip:'open', curl:.1, from:[1.3, -1.7]});
        const back = document.createElement('button');
        back.type = 'button';
        back.className = 'night-btn';
        back.textContent = 'Step back';
        back.style.marginLeft = '170px';
        back.style.whiteSpace = 'nowrap';
        ctx.root.append(back);
        let left = false, age = 0;
        const off = [ctx.listen(back, 'click', () => { left = true; }), ctx.frame(dt => { age += dt; if (age > 16) left = true; })];
        const held = room.hold('Promise', {seconds:1.3, idle:0, onProgress:p => {
          room.reach(meet, {grip:'cup', curl:.15 + p * .6, from:[1.3, -1.7]});
          girl?.person.reach('right', meet.clone().add(V(-.04, -.02, -.02)), Math.min(1, p * 1.5));
          age = 0;
        }});
        held.catch(() => {});
        const yes = await Promise.race([held.then(() => true), room.until(() => left).then(() => false)]);
        off.forEach(f => f());
        back.remove();
        for (const b of ctx.root.querySelectorAll('.night-btn')) b.remove();
        ctx.tip('');
        if (yes) {
          room.mark('promised');
          await ctx.wait(.4);
          await room.say('w11');
          await ctx.wait(1.1);
        }
        girl?.person.reach('right', null);
        room.rest();
        await room.walk(PLACE.views[1], 0);
        back2();
        room.set.data.rig = rig;
        room.look(girl, [MAN[0], 1.2, MAN[1]]);
        face(girl, [MAN[0], 1, MAN[1]]);
        if (room.used.has('case')) reunite(room);
      }},
      {id:'case', label:'A man and his case', at:[CASE.x - .02, 1.05, CASE.z + .06], async run(room) {
        const man = people.man;
        const head = man ? man.head(new T.Vector3()) : V(MAN[0], 1.68, MAN[1]);
        const mid = head.clone().lerp(V(CASE.x, 1.05, CASE.z), .5);
        await room.walk({pos:mid.clone().add(V(-.74, .34, -1.09)), look:mid, fov:50});
        room.lamp(CASE.clone().add(V(0, .6, .2)), 1.7, .65);
        man?.play('work_mid');
        face(man, CASE);
        room.look(man, CASE.clone().add(V(0, .45, 0)));
        await room.say('w4');
        room.look(man, beside(room, .55));
        await room.say('w5', {as:'keeper'});
        const rest = caseGroup.position.clone(), handle = V(0, 0, 0);
        const grab = () => handle.copy(caseGroup.position).add(V(0, .45, 0));
        room.reach(grab, {grip:'open', curl:.2});
        man?.play('work_mid');
        face(man, rest);
        await room.hold('Take the handle', {seconds:1.3, onProgress:p => {
          caseGroup.position.y = rest.y + p * .2;
          room.reach(grab, {grip:'fist', curl:.3 + p * .7});
          man?.person.reach('right', V(CASE.x - .12, caseGroup.position.y + .36, CASE.z + .01), 1);
          man?.person.reach('left', V(CASE.x + .12, caseGroup.position.y + .34, CASE.z - .06), 1);
        }});
        caseGroup.position.y = rest.y + .2;
        await room.say('w6');
        room.rest();
        man?.play('idle');
        room.look(man, beside(room, .55));
        man?.person.reach('left', null);
        man?.person.reach('right', null);
        // he has it: up to the gates, the case dragging at his arm
        const carried = new T.Vector3();
        const off = ctx.frame(() => {
          if (!man) return;
          man.hand(carried);
          caseGroup.position.copy(carried).add(V(0, -.43, 0));
          caseGroup.rotation.y = man.root.rotation.y + PI / 2;
        });
        room.onEnd(off);
        await room.say('w7', {as:'keeper'}); // said where he stands, his face in the picture; then he goes
        room.look(man, null);
        send(room, man, [.95, -.5], .6, () => {
          if (room.used.has('promise')) reunite(room); // her father, when you have told her
          else face(man, [GIRL[0], 1, GIRL[1]]);       // or he stands looking for her
        });
      }},
      {id:'piano', label:'A piano on a handcart', at:[PIANO.x - .2, 1.0, PIANO.z + .05], async run(room) {
        cart.updateMatrixWorld(true);
        const key = cart.userData.key, on = key.getWorldPosition(new T.Vector3()).add(V(0, .028, 0));
        await room.walk({pos:[on.x - .82, 1.52, on.z + .34], look:[on.x + .06, on.y - .02, on.z - .02], fov:36});
        room.lamp(on, 1.1);
        room.reach(on.clone().add(V(-.03, .09, 0)), {grip:'point', curl:.9, from:[1.2, -1.6]});
        ctx.tip('');
        await room.hold('Press a key', {seconds:.35, onProgress:p => {
          room.reach(on.clone().add(V(-.03 + p * .03, .09 * (1 - p), 0)), {grip:'point', curl:.9, from:[1.2, -1.6]});
          key.position.y = .951 - p * .012;
        }});
        note(ctx.prefs, 57);
        await ctx.wait(1.1);
        key.position.y = .952;
        room.rest();
        await room.say('n4');
        await room.walk({pos:[on.x - 1.3, 1.55, on.z + .9], look:[OLD[0] + .7, 1.05, OLD[1] + .4], fov:40}, 1);
        await room.say('n5', {as:'woman'});
      }},
      {id:'bell', label:'The bell rope', at:[BELL.x, 1.55, BELL.z], shot:{pos:[-.3, 1.55, -1.7], look:[-1.1, 1.74, -3.05], fov:46},
        verb:'look', write:{text:'PULL BELL,\nGATES OPEN', by:'and the roof post beside it is split'}},
    ],
    asks:[
      {id:'fridays', label:'“Fridays?”', after:'board', at:[FISH_AFTER[0], 1.5, FISH_AFTER[1]], say:[{key:'n3', as:'striker_4'}],
        shot:{pos:[-.55, 1.55, .1], look:[FISH_AFTER[0], 1.42, FISH_AFTER[1]], fov:32},
        async run() { await ctx.wait(.6); }},
    ],
    out:{label:'Go to the bell', async run(room) {
      room.look(people.sil, 'me');
      await room.walk({pos:[-.5, 1.56, -2.22], look:[-1.16, 1.46, -3.04], fov:40});
      room.lamp(BELL, 1.2);
      room.reach(BELL, {grip:'fist', curl:.2});
      await ctx.wait(.7);
      room.reach(BELL, {grip:'fist', curl:1});
      ctx.cue('rotate');
      await ctx.wait(1.1);
    }},
  };
  try {
    return await runPlace(ctx, PLACE);
  } finally {
    shop.end();
  }
}

/** @type {import('./play.js').Piece} */
export default {
  id:'market',
  at:[{node:'stairs', line:0}],
  run,
};
