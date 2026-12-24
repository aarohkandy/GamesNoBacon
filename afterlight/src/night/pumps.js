// The pump room and the count (PLAN.md 4.6). Teo has slept beside his mother's wheel since October. Mara holds
// it while he shakes out a cramp, finds how long he has been down here, and learns the one thing he can teach her.
// A place (question, things, asks, way out) kept in this file: the engine in place.js can take the data over.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const V = (x, y, z) => new T.Vector3(x, y, z);
const R = V(-1.72, 1.08, -1.12);          // her red wheel (sets/sump-stage.js)
const RIM = .2;
const BEAT = .62, WINDOW = .21, ROUNDS = 5;
const NEW = 3 * Math.PI / 8, UP = 2.05;     // the new paddle on the tide wheel, and where it rests to be seen
const HAND = '"Bradley Hand", "Segoe Print", cursive';

// camera: [position, look, vertical fov]
const SHOT = {
  wide:  [[-.35, .95, 4.1], [-.9, 1.35, -2.6], 38],
  take:  [[-1.2, 1.9, -.02], [-1.66, 1.14, -1.1], 40],     // over her shoulder: his head, both their hands
  bench: [[-1.45, 1.6, 1.3], [-2.75, .72, -.5], 40],
  wheel: [[-.2, 1.15, 3], [-.25, 1.55, -3], 40],
  teo:   [[-2.35, 1.68, .15], [-1.35, 1.45, -.95], 32],    // past her cap to him
  count: [[-1.2, 1.86, -.12], [-1.67, 1.14, -1.1], 38],
  coda:  [[.3, 1.05, 2.3], [-1.35, 1.35, -1.6], 36],
};

const CSS = `
.pumps-ring small{position:absolute;left:50%;top:calc(100% + 6px);translate:-50% 0;white-space:nowrap;
  font:420 calc(clamp(13px,1vw,18px) * var(--type-scale))/1.3 var(--serif);color:#f3e9d2;text-shadow:0 1px 3px #000,0 0 12px #000}
.pumps-turn{position:absolute;top:calc(var(--bar) + 2.5vh);right:var(--pad);min-height:44px;padding:8px 18px;
  font:500 calc(clamp(14px,1vw,18px) * var(--type-scale))/1.3 var(--serif);letter-spacing:.1em;text-transform:uppercase;color:#f3ecdd;text-shadow:0 1px 3px #000,0 0 14px #000;border-bottom:var(--hair)}
.pumps-turn:is(:hover,:focus-visible){color:var(--gold)}
.pumps-count{position:absolute;left:50%;translate:-50% 0;bottom:calc(var(--bar) + 2.6vh);display:flex;gap:clamp(18px,3.4vw,60px);pointer-events:none;
  font:420 calc(clamp(20px,1.9vw,36px) * var(--type-scale))/1.3 var(--serif);color:#e8dfca66;text-shadow:0 1px 3px #000,0 0 14px #000;letter-spacing:.04em}
.pumps-count span{position:relative;transition:color .12s,transform .12s;display:inline-block}
.pumps-count span::after{content:"";position:absolute;left:0;right:0;bottom:-6px;height:2px;background:var(--gold);scale:0 1;transition:scale .15s}
.pumps-count span.on{color:#f6efdf;transform:translateY(-4px)}
.pumps-count span.kick{font-style:italic}
.pumps-count span.on.kick{color:var(--gold);transform:translateY(-7px) scale(1.15)}
.pumps-count span.hit::after{scale:1 1}
.pumps-count.clean span{color:var(--gold)}
.night .pumps-tap{position:absolute;inset:var(--bar) 0 var(--bar) 0;cursor:pointer;touch-action:none;user-select:none;-webkit-tap-highlight-color:transparent}
.night .pumps-tap:focus-visible{outline:none}
.night:has(.pumps-count) .night-said{bottom:calc(var(--bar) + 2.6vh + 70px)}
.night:has(.pumps-count) .night-tip{top:calc(var(--bar) + 3vh)}
@media(max-height:590px){.pumps-count{font-size:19px;bottom:14px}.night:has(.pumps-count) .night-said{bottom:calc(var(--bar) + 52px)}.pumps-turn{top:52px;min-height:36px}}`;

// ---------- painted surfaces ----------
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
const speckle = (g, w, h, n, colour, size = 2) => {
  for (let i = 0; i < n; i++) { g.fillStyle = colour((i * 37 % 19) / 19); g.fillRect(i * 263 % w, i * i * 89 % h, 1 + i % size, 1 + i % (size + 1)); }
};
const wool = () => canvas(512, 512, (g, w, h) => {
  g.fillStyle = '#56554d'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 3) { g.fillStyle = `rgba(0,0,0,${.08 + (x % 7) / 60})`; g.fillRect(x, 0, 1, h); }
  for (let y = 0; y < h; y += 3) { g.fillStyle = `rgba(210,200,170,${.03 + (y % 5) / 110})`; g.fillRect(0, y, w, 1); }
  for (const y of [70, 92, 420, 442]) { g.fillStyle = 'rgba(122,54,38,.75)'; g.fillRect(0, y, w, 10); }
  speckle(g, w, h, 5000, v => `rgba(${v > .5 ? '30,28,24' : '150,140,118'},.22)`);
});
const pages = () => canvas(1024, 704, (g, w, h) => {
  g.fillStyle = '#cbbfa0'; g.fillRect(0, 0, w, h);
  speckle(g, w, h, 7000, v => `rgba(110,82,44,${.05 + v * .12})`, 3);
  const gutter = g.createLinearGradient(w / 2 - 60, 0, w / 2 + 60, 0);
  gutter.addColorStop(0, 'rgba(60,40,20,0)'); gutter.addColorStop(.5, 'rgba(60,40,20,.55)'); gutter.addColorStop(1, 'rgba(60,40,20,0)');
  g.fillStyle = gutter; g.fillRect(w / 2 - 60, 0, 120, h);
  g.strokeStyle = 'rgba(60,80,110,.28)'; g.lineWidth = 2;
  for (let y = 96; y < h; y += 74) { g.beginPath(); g.moveTo(24, y); g.lineTo(w - 24, y); g.stroke(); }
  const days = ['3 Oct', '9 Oct', '17 Oct', '26 Oct', '2 Nov', '11 Nov', '19 Nov', '28 Nov', '4 Dec', '12 Dec', '18 Dec', '22 Dec'];
  g.textBaseline = 'alphabetic';
  days.forEach((day, i) => {
    const side = i < 6 ? 0 : 1, x = 46 + side * (w / 2 + 8), y = 112 + (i % 6) * 104;
    g.fillStyle = '#3a342c'; g.font = `38px ${HAND}`; g.fillText(day, x, y - 22);
    g.save(); g.translate(x + 92, y + 26); g.rotate(((i * 7 % 5) - 2) * .006);
    g.fillStyle = '#1f2430'; g.font = `bold ${52 + i % 3 * 3}px ${HAND}`; g.fillText('KICK ON 4', 0, 0);
    g.restore();
  });
});
const label = () => canvas(384, 256, (g, w, h) => {
  g.fillStyle = '#d9cfb0'; g.fillRect(0, 0, w, h);
  speckle(g, w, h, 1500, v => `rgba(120,86,40,${.08 + v * .15})`, 3);
  g.strokeStyle = 'rgba(70,45,20,.6)'; g.lineWidth = 5; g.strokeRect(10, 10, w - 20, h - 20);
  g.fillStyle = '#1d1812'; g.textAlign = 'center';
  g.font = `bold 92px ${HAND}`; g.fillText('MARA.', w / 2, 118);
  g.font = `bold 64px ${HAND}`; g.fillText('DEPOSIT.', w / 2, 206);
});
// the painted board at the sea gate (sets/memory.js): shut, the sea goes to the hill; open, down our street
const gateBoard = () => canvas(620, 440, (g) => {
  g.fillStyle = '#c9bf9f'; g.fillRect(0, 0, 620, 440);
  const house = (x, y, w) => {
    g.fillStyle = '#2b2721'; g.fillRect(x, y, w, w * .8);
    g.beginPath(); g.moveTo(x - 8, y); g.lineTo(x + w / 2, y - w * .55); g.lineTo(x + w + 8, y); g.fill();
    g.fillStyle = '#c9982f'; g.fillRect(x + w * .3, y + w * .2, w * .4, w * .32);
  };
  g.fillStyle = '#2f5266'; g.fillRect(0, 150, 150, 290);
  g.fillStyle = '#4a4238'; g.fillRect(150, 110, 30, 330);
  g.strokeStyle = '#a3241b'; g.lineWidth = 12;
  g.beginPath(); g.arc(165, 150, 48, 0, 7); g.stroke();
  for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(165, 150); g.lineTo(165 + Math.cos(i * 1.047) * 48, 150 + Math.sin(i * 1.047) * 48); g.stroke(); }
  g.strokeStyle = '#2f5266'; g.lineWidth = 34;
  g.beginPath(); g.moveTo(182, 370); g.lineTo(330, 370); g.stroke();
  g.fillStyle = '#2f5266'; g.beginPath(); g.moveTo(322, 325); g.lineTo(386, 370); g.lineTo(322, 415); g.fill();
  house(400, 350, 56); house(474, 350, 56); house(548, 350, 56);
  g.fillStyle = '#66634a'; g.beginPath(); g.moveTo(250, 290); g.quadraticCurveTo(440, 90, 620, 150); g.lineTo(620, 290); g.fill();
  g.fillStyle = '#1d1a16'; g.font = '900 54px Georgia, serif'; g.textAlign = 'center';
  g.fillText('OPEN', 262, 338);
  g.font = '700 30px Georgia, serif';
  g.fillText('SEA GATE', 96, 60); g.fillText('OUR STREET', 500, 428); g.fillText('THE HILL', 510, 262);
  g.font = '700 38px Georgia, serif';
  g.fillText('OPEN = WATER TO OUR STREET', 400, 40, 420);
  speckle(g, 620, 440, 3200, v => `rgba(80,62,40,${.08 + v * .2})`, 4);
});
const dial = () => canvas(256, 256, (g, S) => {
  g.fillStyle = '#d3caae'; g.fillRect(0, 0, S, S);
  g.translate(S / 2, S / 2);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  [['1', -1.15], ['2', -.38], ['3', .38], ['4', 1.15]].forEach(([n, a], i) => {
    g.fillStyle = i === 3 ? '#9a2015' : '#1c1a16';
    g.font = `bold ${i === 3 ? 54 : 34}px Georgia`;
    g.fillText(n, Math.sin(a) * 84, -Math.cos(a) * 84);
  });
  speckle(g, S, S, 400, v => `rgba(110,70,30,${v * .25})`);
});

/** The things of the piece's own: built once, taken away with everything they allocated. */
function dress(ctx, set, played) {
  const made = [];
  const own = x => (made.push(x), x);
  const std = o => own(new T.MeshStandardMaterial(o));
  const tex = t => own(t);
  const mesh = (geometry, material, parent, p, r) => {
    const m = new T.Mesh(own(geometry), material);
    if (p) m.position.set(...p);
    if (r) m.rotation.set(...r);
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const root = new T.Group();
  root.name = 'pumps';
  ctx.add(root, set.scene);

  const brass = std({color:0x8a6a32, metalness:.75, roughness:.42});
  const iron = std({color:0x17191a, metalness:.6, roughness:.6});
  const enamel = std({color:0xb9bab0, roughness:.25});
  const cloth = tex(wool());
  cloth.wrapS = cloth.wrapT = T.RepeatWrapping;
  const blanket = std({map:cloth, roughness:1, side:T.DoubleSide});
  const ticking = std({color:0x5c5546, roughness:1});
  const coat = std({color:0x24282b, roughness:.92});

  // his bed: a mattress pad half under the bench, a blanket thrown back, his coat rolled for a pillow
  const bed = new T.Group();
  bed.position.set(-2.72, 0, .08);
  bed.rotation.y = .09;
  root.add(bed);
  mesh(new RoundedBoxGeometry(1.5, .09, .62, 3, .04), ticking, bed, [0, .045, 0]);
  const fold = new T.PlaneGeometry(1.02, .72, 60, 40);
  fold.rotateX(-Math.PI / 2);
  const at = fold.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), z = at.getZ(i);
    const side = Math.max(0, Math.abs(z) - .29) * 1.3;                             // hangs off the sides
    const ridge = Math.exp(-(((x + .42 - z * .55) / .07) ** 2)) * .07;             // the turned-back edge
    const creases = .016 * Math.sin(x * 17 + z * 8) * Math.sin(z * 11 - x * 3) + .007 * Math.sin(x * 47 + z * 31);
    at.setY(i, .112 + ridge + creases + .03 * Math.exp(-((z / .13) ** 2)) - side);  // the shape left of someone's legs
  }
  fold.computeVertexNormals();
  mesh(fold, blanket, bed, [.22, 0, .02]);
  const pillow = mesh(new T.CapsuleGeometry(.11, .26, 6, 16), coat, bed, [-.55, .15, 0], [Math.PI / 2, 0, .12]);
  pillow.scale.set(1.25, 1, .62);
  // a mug beside it, and the little lamp he sleeps by
  const profile = [[0, 0], [.044, 0], [.05, .008], [.05, .1], [.054, .105], [.046, .104], [.046, .012], [0, .012]].map(p => new T.Vector2(...p));
  mesh(new T.LatheGeometry(profile, 24), enamel, root, [-2.05, 0, .42]);
  mesh(new T.TorusGeometry(.028, .008, 8, 18, Math.PI * 1.15), enamel, root, [-2, .055, .42], [0, 0, -Math.PI * .575]);
  const flame = own(new T.MeshBasicMaterial({color:new T.Color(5, 2.6, .8)}));
  const glass = std({color:0xffd9a0, transparent:true, opacity:.16, roughness:.05, depthWrite:false});
  const lantern = p => {
    const g = new T.Group();
    g.position.set(...p);
    root.add(g);
    mesh(new T.CylinderGeometry(.055, .065, .045, 20), brass, g, [0, .022, 0]);
    mesh(new T.CylinderGeometry(.04, .045, .1, 20, 1, true), glass, g, [0, .095, 0]);
    mesh(new T.ConeGeometry(.055, .05, 20), brass, g, [0, .17, 0]);
    mesh(new T.TorusGeometry(.028, .004, 6, 18, Math.PI), iron, g, [0, .2, 0]);
    mesh(new T.SphereGeometry(.012, 10, 8), flame, g, [0, .08, 0]).scale.y = 2;
    return g;
  };
  lantern([-3.42, 0, .42]);

  // the log book, open on the bench
  const page = tex(pages());
  const paper = std({map:page, roughness:.9, side:T.DoubleSide});
  const book = new T.Group();
  book.position.set(-2.82, .912, -.56);
  book.rotation.y = .16;
  root.add(book);
  mesh(new RoundedBoxGeometry(.44, .02, .31, 2, .007), std({color:0x3c1f18, roughness:.75}), book, [0, -.008, 0]);
  const spread = new T.PlaneGeometry(.42, .29, 32, 1);
  for (let i = 0, p = spread.attributes.position; i < p.count; i++) {
    const x = Math.abs(p.getX(i)) / .21;
    p.setZ(i, .022 * Math.sin(Math.min(1, x * 2.2) * Math.PI / 2) - .012 * x);
  }
  spread.computeVertexNormals();
  mesh(spread, paper, book, [0, .006, 0], [-Math.PI / 2, 0, 0]);
  // the leaf that goes over while the pages are turned
  const hinge = new T.Group();
  hinge.position.y = .03;
  book.add(hinge);
  const loose = mesh(new T.PlaneGeometry(.2, .28), std({color:0xc4b898, roughness:.9, side:T.DoubleSide}), hinge, [.1, 0, 0], [-Math.PI / 2, 0, 0]);
  loose.visible = false;

  // the jar: her deposit
  const jar = new T.Group();
  jar.position.set(-2.16, .86, -.36);
  jar.rotation.y = Math.PI * .92;                              // the label is at the back until she turns it
  root.add(jar);
  const coins = new T.InstancedMesh(own(new T.CylinderGeometry(.017, .017, .0045, 14)), std({color:0xb18a4a, metalness:.8, roughness:.38}), 130);
  const m = new T.Matrix4(), q = new T.Quaternion(), one = V(1, 1, 1), where = V(0, 0, 0);
  for (let i = 0; i < coins.count; i++) {
    const a = i * 2.4, rr = .056 * Math.sqrt((i * 7 % 13 + 1) / 14);
    q.setFromEuler(new T.Euler(((i * 11 % 9) - 4) * .09, 0, ((i * 5 % 7) - 3) * .11));
    coins.setMatrixAt(i, m.compose(where.set(Math.cos(a) * rr, .006 + i * .00085, Math.sin(a) * rr), q, one));
  }
  jar.add(coins);
  const jarShape = [[0, 0], [.076, 0], [.083, .012], [.083, .17], [.064, .192], [.062, .218], [.068, .222], [.06, .222]].map(p => new T.Vector2(...p));
  mesh(new T.LatheGeometry(jarShape, 40), std({color:0xbfd6d0, transparent:true, opacity:.2, roughness:.04, metalness:.1, depthWrite:false, side:T.DoubleSide}), jar);
  mesh(new T.CylinderGeometry(.0845, .0845, .085, 32, 1, true, -.95, 1.9), std({map:tex(label()), roughness:.85, side:T.DoubleSide}), jar, [0, .095, 0]);

  // the gate board, on its stand
  const board = new T.Group();
  board.position.set(-3.5, 1.27, -.78);
  board.rotation.y = .6;
  root.add(board);
  mesh(new RoundedBoxGeometry(.8, .58, .035, 2, .008), std({color:0x3b2f22, roughness:.85}), board);
  mesh(new T.PlaneGeometry(.74, .525), std({map:tex(gateBoard()), roughness:.7}), board, [0, 0, .019]);
  for (const x of [-.3, .3]) mesh(new T.CylinderGeometry(.014, .02, 1.27, 8), iron, board, [x, -.64, -.04]);

  // a pressure dial and a signal lamp over her wheel: the count, for eyes
  const gauge = new T.Group();
  gauge.position.set(R.x + .02, R.y + .37, R.z - .05);
  root.add(gauge);
  mesh(new T.CylinderGeometry(.016, .016, .2, 10), iron, gauge, [0, -.15, -.035]);
  mesh(new T.CylinderGeometry(.105, .105, .05, 36), iron, gauge, [0, 0, -.026], [Math.PI / 2, 0, 0]);
  mesh(new T.CircleGeometry(.095, 40), std({map:tex(dial()), roughness:.35}), gauge, [0, 0, .001]);
  mesh(new T.TorusGeometry(.1, .012, 10, 44), brass, gauge, [0, 0, .006]);
  const needle = new T.Group();
  needle.position.z = .012;
  gauge.add(needle);
  mesh(new T.BoxGeometry(.008, .085, .003), iron, needle, [0, .032, 0]);
  mesh(new T.CircleGeometry(.012, 16), brass, needle, [0, 0, .004]);
  needle.rotation.z = 1.6;
  const lampGlass = own(new T.MeshBasicMaterial({color:0x2a0f06}));
  const lampAt = V(R.x + .27, R.y + .37, R.z - .03);
  mesh(new T.SphereGeometry(.03, 18, 14), lampGlass, root, lampAt.toArray());
  mesh(new T.TorusGeometry(.034, .008, 8, 24), brass, root, lampAt.toArray());
  mesh(new T.CylinderGeometry(.01, .01, .3, 8), iron, root, [lampAt.x - .13, lampAt.y, lampAt.z - .03], [0, 0, Math.PI / 2]);

  // the set's own red wheel is one merged mesh: put it away and hang one that can turn and slip
  const was = [];
  let spokes = null;
  set.data.group.updateMatrixWorld(true);
  set.data.group.traverse(o => {
    if (!o.isMesh || spokes || o.parent?.name !== 'prop') return;
    o.geometry.computeBoundingBox();
    const box = o.geometry.boundingBox;
    if (box.getCenter(V(0, 0, 0)).distanceTo(R) < .06 && box.max.x - box.min.x > .38 && box.max.x - box.min.x < .6) spokes = o;
  });
  const red = spokes ? spokes.material : std({color:0x8a140d, roughness:.45});
  if (spokes) { was.push([spokes, spokes.visible]); spokes.visible = false; }
  const wheel = new T.Group();
  wheel.position.copy(R);
  root.add(wheel);
  const redPlain = own(red.clone());
  redPlain.vertexColors = false;
  redPlain.onBeforeCompile = red.onBeforeCompile;
  redPlain.customProgramCacheKey = red.customProgramCacheKey;
  mesh(new T.TorusGeometry(RIM, .027, 14, 56), redPlain, wheel);
  for (let i = 0; i < 3; i++) mesh(new T.CylinderGeometry(.013, .013, RIM * 1.94, 10), redPlain, wheel, null, [0, 0, i * Math.PI / 3]);
  mesh(new T.SphereGeometry(.046, 18, 14), brass, wheel, [0, 0, .012]);

  // the tide wheel goes into a holder of ours, so the kick can jolt it (the set keeps turning it)
  const big = set.data.group.children.find(o => o.isGroup && Math.abs(o.position.x + .25) < .02 && Math.abs(o.position.z + 3) < .02);
  let holder = null, home = null;
  if (big) {
    home = big.position.clone();
    holder = new T.Group();
    holder.position.copy(home);
    big.parent.add(holder);
    holder.add(big);
    big.position.set(0, 0, 0);
  }

  const turned = () => (big?.rotation.z ?? 0) + (holder?.rotation.z ?? 0);
  return {
    wheel, needle, lampGlass, lampAt, hinge, loose, jar, holder, big, turned,
    /** where the paddle of new wood is when the wheel rests with it up */
    paddle() { return V(-.25 + Math.cos(UP) * 1.94, 1.25 + Math.sin(UP) * 1.94, -2.55); },
    board:board.position, book:book.position, played,
    dispose() {
      for (const [o, v] of was) o.visible = v;
      if (big) { holder.parent.add(big); big.position.copy(home); holder.removeFromParent(); }
      root.removeFromParent();
      for (const x of made) x.dispose();
    },
  };
}

// ---------- hands ----------
/** A hand on the rim of her wheel at angle `a` (0 = right, PI/2 = top); lift: metres off the iron. */
function rim(a, lift = 0, turn = 0, curl = .8) {
  const t = a + turn, along = V(-Math.sin(t), Math.cos(t), 0);
  if (along.y < 0) along.negate();
  return {position:V(R.x + Math.cos(t) * RIM, R.y + Math.sin(t) * RIM + lift * .5, R.z + .035 + lift),
    along:along.add(V(0, 0, -.6)).normalize(), palm:V(0, -lift * 4, -1).normalize(), curl:curl - lift * 6};
}

async function run(ctx) {
  const set = await ctx.direct('sump', ['mara', 'teo']);
  const mara = set.actors.mara, teo = set.actors.teo;
  const played = ctx.state?.flags?.light === 'played';
  const style = document.createElement('style');
  style.textContent = CSS;
  ctx.root.append(style);
  const art = dress(ctx, set, played);
  const sound = ctx.sound;
  const cam = (name, seconds = 0) => ctx.cam(...SHOT[name], seconds);
  const head = a => a.head(V(0, 0, 0));
  const stand = (actor, x, z, fx, fz) => {
    actor.place(V(x, 0, z), Math.atan2(fx - x, fz - z));
    actor.root.visible = true;
  };
  /** the two at the wheel: she before it, he at its right side, turned to it */
  const atWheel = () => {
    stand(mara, -1.86, -.66, -1.72, -1.12);
    stand(teo, -1.27, -.93, -1.8, -1.06);
  };
  const reach = (actor, side, target, weight = 1) => actor?.person?.reach(side, target, weight);

  // hands: {mara:{left, right}, teo:{…}}, each a target (or null), posed every frame
  const hands = {mara:{left:null, right:null}, teo:{left:null, right:null}};
  // the lamp the piece carries: one light the set already has, put where the picture needs it
  let light = {p:V(-1.3, 1.55, -.55), power:.5, distance:3}, pulse = 0, needleTo = 1.6, jolt = 0, spin = 0;
  const rest = {on:false, off:0};   // the tide wheel: held still with the new paddle up while it is looked at
  ctx.frame((dt, t) => {
    for (const [who, actor] of [['mara', mara], ['teo', teo]])
      for (const side of ['left', 'right']) reach(actor, side, typeof hands[who][side] === 'function' ? hands[who][side](t) : hands[who][side]);
    pulse = Math.max(0, pulse - dt * 3.4);
    jolt = Math.max(0, jolt - dt * 1.6);
    art.needle.rotation.z += (needleTo - art.needle.rotation.z) * Math.min(1, dt * 22);
    art.lampGlass.color.setRGB(.16 + pulse * 7, .06 + pulse * 3.4, .02 + pulse * .9);
    set.lamp = pulse > .02 ? {p:art.lampAt.clone().add(V(0, -.05, .28)), power:.35 + pulse * 1.9, distance:4} : light;
    if (art.holder) {
      if (rest.on) {
        // ease round the short way to where the paddle shows, against the turning the set goes on doing
        const want = UP - NEW - art.big.rotation.z, short = Math.atan2(Math.sin(want - rest.off), Math.cos(want - rest.off));
        rest.off += short * Math.min(1, dt * 2.6);
      }
      art.holder.rotation.z = rest.off + (ctx.reducedMotion ? 0 : -.13 * jolt * jolt);
    }
    art.wheel.rotation.z = spin;
  });

  try {
    // ---------- he is at her wheel ----------
    atWheel();
    mara.root.position.set(-.75, 0, .35);
    mara.root.rotation.y = Math.atan2(-1.7 + .75, -1 - .35);
    hands.teo.left = rim(.5);
    hands.teo.right = rim(-.25);
    set.looks.teo = art.lampAt.clone();
    set.looks.mara = head(teo);
    cam('wide');
    await ctx.wait(1.2);
    ctx.tip('How long has he been sleeping down here?');
    cam('take', 4);
    await ctx.wait(3.4);

    // ---------- required: hold it while he shakes out a cramp ----------
    atWheel();
    set.looks.teo = head(mara);
    set.looks.mara = V(R.x + .05, R.y, R.z);
    cam('take', 1);
    ctx.tip('His hand is cramping. Hold her wheel for him.');
    const take = document.createElement('button');
    take.type = 'button';
    take.className = 'night-btn';
    take.textContent = 'Hold the wheel';
    ctx.root.append(take);
    let gripping = false, progress = 0, let_go = false, over = false, age = 0;
    // his left hand, the one we can see, comes off the iron and is shaken out in front of him
    const shake = t => {
      const k = Math.sin(t * 23) * .026;
      return {position:V(-1.53 + k * .4, 1.24 + k * 1.5, -.83), along:V(-.8, .1 + k * 8, .4).normalize(), palm:V(0, -1, 0), curl:.3 + Math.sin(t * 11) * .3};
    };
    const grab = () => {
      // her hands come up to the rim with the hold; his leave it
      const on = gripping || progress > 0;
      hands.mara.right = on ? rim(.35, .06 * (1 - Math.min(1, progress * 4))) : null;
      hands.mara.left = on ? rim(2.75, .06 * (1 - Math.min(1, progress * 4))) : null;
      hands.teo.left = progress > .18 ? shake : rim(.9);
      hands.teo.right = progress > .45 ? null : rim(-.25);
    };
    let slipped = false;
    const slip = new Promise(done => {
      const off = ctx.frame(dt => {
        age += dt;
        if (!gripping && progress === 0 && age > 7) let_go = true;
        if (let_go) { off(); done('slip'); }
      });
    });
    take.focus({preventScroll:true});
    const held = ctx.hold(take, {seconds:3.6, idle:14, onProgress:(p, down) => {
      if (over) return; // a button already taken away may still report once
      if (gripping && !down && p === 0) let_go = true;
      if (down && !gripping) { sound?.cue('rotate'); ctx.tip('Hold it. Do not let it turn.'); }
      gripping = down;
      progress = p;
      grab();
    }}).then(() => 'held');
    slipped = await Promise.race([held, slip]) === 'slip';
    over = true;
    take.remove();
    if (slipped) {
      // it goes, and they both catch it
      ctx.tip('It slips. You both catch it.');
      sound?.cue('rotate');
      for (let i = 0; i < 16; i++) { spin = -1.05 * Math.sin(Math.min(1, i / 11) * Math.PI / 2); await ctx.wait(.045); }
      hands.mara.right = rim(.35);
      hands.mara.left = rim(2.75);
      sound?.knock?.(1);
    } else {
      sound?.cue('brass');
      ctx.tip('');
    }
    hands.teo.right = rim(-.45);
    hands.teo.left = null;
    set.looks.teo = V(R.x, R.y, R.z);
    await ctx.wait(1.4);
    set.looks.teo = head(mara);
    await ctx.wait(1.6);
    ctx.tip('');
    for (let i = 0; i < 10; i++) { spin *= .7; await ctx.wait(.03); }
    spin = 0;

    // ---------- the place ----------
    await look(ctx, {set, art, mara, teo, hands, cam, head, stand, setLight:l => { light = l; }, still:on => { rest.on = on; }, atWheel, played, sound});

    // ---------- the count ----------
    ctx.tip('');
    atWheel();
    light = {p:V(-1.25, 1.6, -.5), power:.55, distance:3};
    set.looks.teo = head(mara);
    set.looks.mara = head(teo);
    cam('count', 1.6);
    // their free hands stay at their sides: one hand each on her wheel
    hands.mara.right = rim(.35);
    hands.mara.left = rim(2.75);
    hands.teo.right = rim(-.45);
    hands.teo.left = null;
    await ctx.wait(1);
    await ctx.say('p4');
    set.looks.teo = V(R.x, R.y, R.z);
    set.looks.mara = V(R.x, R.y + .1, R.z);
    const learned = await count(ctx, {hands, sound, beat(n) {
      pulse = n === 3 ? 1 : .42;
      needleTo = [1.15, .38, -.38, -1.15][n];
      if (n === 3) { jolt = 1; sound?.knock?.(1); sound?.cue('splash'); }
      else sound?.knock?.(1, {soft:true});
    }, rest() { needleTo = 1.6; }});

    // ---------- the two of them under it ----------
    ctx.tip('');
    needleTo = 1.6;
    set.looks.mara = head(teo);
    set.looks.teo = V(R.x, R.y, R.z);
    cam('coda', 5);
    light = {p:V(-1.2, 1.7, -.4), power:learned ? 1 : .5, distance:4};
    // he goes on tapping the count; hers goes with his if she has it
    let phase = 0;
    ctx.frame(dt => {
      const was = Math.floor(phase / BEAT) % 5;
      phase += dt;
      const now = Math.floor(phase / BEAT) % 5, lift = now === was ? Math.max(0, (phase / BEAT % 1) - .45) * .09 : 0;
      hands.teo.right = rim(-.45, lift);
      if (learned) hands.mara.right = rim(.35, lift);
      if (now !== was && now < 4) { pulse = now === 3 ? .7 : .25; if (now === 3) jolt = .8; sound?.knock?.(1, {soft:true}); }
    });
    await ctx.wait(learned ? 2.4 : 1.6);
    set.looks.teo = head(mara);
    await ctx.wait(learned ? 3 : 1.6);
    return {marks:learned ? ['count'] : []};
  } finally {
    for (const actor of [mara, teo]) for (const side of ['left', 'right']) reach(actor, side, null);
    art.dispose();
  }
}

/** Looking around: two views, things with their verbs, his answers, and the way out. */
async function look(ctx, {set, art, mara, teo, hands, cam, head, stand, setLight, still, atWheel, played, sound}) {
  const night = {p:V(-3.3, .5, .5), power:.9, distance:2.6};
  const things = [
    {id:'bed', view:'bench', label:'His bed', at:() => V(-3.02, .2, .12), shot:[[-2.2, 1.35, 1.2], [-2.8, .08, .08], 42],
      verb:'look', word:'Look', say:['p1']},
    {id:'log', view:'bench', label:'Log book', at:() => art.book.clone(), shot:[[-2.68, 1.46, -.12], [-2.82, .9, -.55], 31],
      verb:'hold', word:'Turn the pages', after:2.6},
    {id:'jar', view:'bench', label:'Jar', at:() => V(-2.16, 1, -.36), shot:[[-1.98, 1.19, .3], [-2.18, .965, -.37], 25],
      verb:'turn', word:'Turn it round', say:['p2', 'p3']},
    {id:'board', view:'bench', label:'Gate board', at:() => art.board.clone(), shot:[[-2.72, 1.42, .34], [-3.5, 1.24, -.78], 38],
      verb:'look', word:'Look', say:played ? ['p13'] : [], write:played ? '' : 'Open sends the water to our street.'},
    {id:'paddle', view:'wheel', label:'New paddle', at:() => art.paddle(), shot:null, verb:'look', word:'Look', say:['p9']},
  ];
  const asks = [
    {id:'sleep', label:'Sleeping here?', say:['p10']},
    {id:'why', label:'Why her wheel?', say:['p11'], after:'log'},
    {id:'voss', label:'Does Voss come down?', say:['p12']},
  ];
  const done = new Set();
  let view = 'bench', busy = false, idle = 0, out;
  const finished = new Promise(resolve => { out = resolve; });
  atWheel();

  const element = (tag, className, html, into = ctx.root) => {
    const el = document.createElement(tag);
    if (tag === 'button') el.type = 'button';
    el.className = className;
    el.innerHTML = html;
    into.append(el);
    return el;
  };
  /** him at the wheel with a hand on it, her a step back from the bench, watching what she looks at */
  const rest = () => {
    atWheel();
    hands.mara.left = hands.mara.right = null;
    hands.teo.left = null;
    hands.teo.right = rim(-.45);
    if (view === 'bench') { stand(mara, -1.55, -.35, -2.8, .1); set.looks.mara = V(-2.7, .4, 0); }
    else { stand(mara, -1.55, -.5, -.25, -3); set.looks.mara = art.paddle(); }
    set.looks.teo = head(mara);
    setLight(view === 'bench' ? night : {p:V(-.25, 2.2, -1.6), power:.7, distance:4.5});
  };
  const show = (seconds = 1.2) => { rest(); cam(view, seconds); };
  show(2);
  ctx.tip('How long has he been sleeping down here?');

  const tray = element('div', 'night-cards', '');
  const turn = element('button', 'pumps-turn', '');
  const rings = things.map(thing => {
    const el = element('button', 'night-ring pumps-ring', `<small>${thing.label}</small>`);
    el.setAttribute('aria-label', thing.label);
    el.addEventListener('click', () => examine(thing));
    return {thing, el};
  });
  const draw = () => {
    tray.textContent = '';
    for (const ask of asks) {
      if (done.has(ask.id) || ask.after && !done.has(ask.after)) continue;
      element('button', 'night-card', `<span><strong>${ask.label}</strong></span>`, tray).addEventListener('click', () => speak(ask));
    }
    const leave = element('button', 'night-card', '<span><strong>Learn the count</strong><small>Stand at her wheel with him</small></span>', tray);
    leave.addEventListener('click', () => { if (!busy && !ctx.paused) { sound?.cue('select'); out(); } });
    turn.textContent = view === 'bench' ? 'The tide wheel \u203a' : '\u2039 His corner';
  };
  const open = yes => {
    busy = !yes;
    tray.hidden = turn.hidden = !yes;
    if (yes) { idle = 0; draw(); }
  };
  const swap = () => { if (busy || ctx.paused) return; idle = 0; view = view === 'bench' ? 'wheel' : 'bench'; sound?.cue('select'); show(1.4); draw(); };
  turn.addEventListener('click', swap);

  async function speak(ask) {
    if (busy || ctx.paused) return;
    open(false);
    done.add(ask.id);
    ctx.tip('');
    sound?.cue('select');
    atWheel();
    hands.mara.left = hands.mara.right = null;
    hands.teo.right = rim(-.45);
    stand(mara, -2.2, -.45, -1.27, -.93);
    set.looks.mara = head(teo);
    set.looks.teo = V(R.x, R.y - .1, R.z);
    setLight({p:V(-1.3, 1.65, -.45), power:.6, distance:3});
    cam('teo', 1.1);
    await ctx.wait(.9);
    for (const key of ask.say) await ctx.say(key);
    set.looks.teo = head(mara);
    await ctx.wait(.9);
    show();
    open(true);
  }

  async function examine(thing) {
    if (busy || ctx.paused || done.has(thing.id)) return;
    open(false);
    done.add(thing.id);
    ctx.tip('');
    sound?.cue('select');
    const near = thing.shot;
    if (near) {
      // close on the thing: nobody stands in it
      mara.root.visible = false;
      teo.root.visible = thing.id === 'paddle';
      ctx.cam(near[0], near[1], near[2], 1.1);
    } else {
      const p = art.paddle();
      still(true);
      ctx.cam([p.x * .4, 1.6, 1.1], p, 30, 1.4);
    }
    await ctx.wait(1.2);
    let off = () => {};
    const want = {kind:thing.verb, verb:thing.word, target:thing.at(), keep:true};
    // turning: the jar's label comes round, a leaf goes over in the book
    let k = 0;
    if (thing.id === 'jar' || thing.id === 'log') off = ctx.frame(() => {
      const now = Number(ctx.root.querySelector('.act')?.style.getPropertyValue('--p') || k);
      k = Math.max(k, now);
      if (thing.id === 'jar') art.jar.rotation.y = Math.PI * .92 * (1 - k);
      else { art.loose.visible = k > .02 && k < .98; art.hinge.rotation.z = (k * 3 % 1) * Math.PI; }
    });
    await ctx.act(want);
    off();
    if (thing.id === 'jar') art.jar.rotation.y = 0;
    if (thing.id === 'log') art.hinge.rotation.z = 0;
    art.loose.visible = false;
    if (thing.id === 'bed') { teo.root.visible = false; }
    for (const key of thing.say ?? []) await ctx.say(key);
    if (thing.write) { const card = ctx.writing(thing.write, 'the gate board'); await ctx.wait(3.2); card.remove(); }
    if (thing.after) await ctx.wait(thing.after);
    mara.root.visible = teo.root.visible = true;
    still(false);
    show();
    open(true);
  }

  draw();
  const offKey = ctx.listen(window, 'keydown', e => {
    if (e.repeat || busy || ctx.paused) return;
    idle = 0;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); swap(); }
    else if (e.key.toLowerCase() === 'e') document.activeElement?.closest?.('.night') && /** @type {HTMLElement} */ (document.activeElement).click();
  });
  // drag across the picture to look the other way
  let from = null;
  const offDown = ctx.listen(window, 'pointerdown', e => { idle = 0; from = e.clientX; });
  const offUp = ctx.listen(window, 'pointerup', e => { if (from !== null && Math.abs(e.clientX - from) > 110) swap(); from = null; });
  const offMove = ctx.listen(window, 'pointermove', () => { idle = Math.min(idle, 6); });
  const offFrame = ctx.frame(dt => {
    for (const {thing, el} of rings) {
      const at = !busy && thing.view === view && !done.has(thing.id) ? ctx.screen(thing.at()) : null;
      el.hidden = !at?.seen;
      if (at?.seen) el.style.translate = `${at.x}px ${at.y}px`;
    }
    if (!busy && (idle += dt) > 14) out();     // nobody is kept waiting
  });

  await finished;
  offKey(); offDown(); offUp(); offMove(); offFrame();
  for (const {el} of rings) el.remove();
  tray.remove();
  turn.remove();
  mara.root.visible = teo.root.visible = true;
}

/** One, two, three, kick. Her hand is your tap. True after two clean rounds; after five it goes on anyway. */
async function count(ctx, {hands, sound, beat, rest}) {
  const strip = document.createElement('div');
  strip.className = 'pumps-count';
  strip.setAttribute('aria-hidden', 'true');
  const words = ['one', 'two', 'three', 'kick'].map((word, i) => {
    const el = document.createElement('span');
    el.textContent = word;
    if (i === 3) el.className = 'kick';
    strip.append(el);
    return el;
  });
  const lit = i => words.forEach((el, k) => el.classList.toggle('on', k === i));
  ctx.root.append(strip);

  if (ctx.reducedMotion) {
    ctx.tip('One, two, three: the fourth is the kick.');
    const button = ctx.button('Kick', {idle:14});
    lit(3);
    beat(3);
    await button;
    words.forEach(el => el.classList.add('hit'));
    await ctx.say('p6');
    strip.remove();
    return true;
  }

  // his hand lifts before each beat and strikes on it; hers strikes when you do
  let t = 0, start = Infinity, tapped = -9, taps = [], scoring = false;
  const offFrame = ctx.frame(dt => {
    t += dt;
    const at = t - start, next = Math.ceil(at / BEAT), wait = next * BEAT - at;
    const lift = next >= 0 && next < 4 && wait < .28 ? Math.sin((1 - wait / .28) * Math.PI) * (next === 3 ? .085 : .045) : 0;
    hands.teo.right = rim(-.45, lift);
    const mine = t - tapped;
    hands.mara.right = rim(.35, mine < .2 ? 0 : scoring && !taps.length ? .02 : Math.min(.03, (mine - .2) * .12));
  });
  let last = performance.now();
  const offClock = ctx.frame(() => { last = performance.now(); });
  const tap = () => {
    if (ctx.paused || !scoring) return;
    const now = t + Math.min(.05, (performance.now() - last) / 1000);
    tapped = t;
    sound?.cue('brass');
    const at = now - start, i = Math.round(at / BEAT);
    taps.push(i >= 0 && i < 4 && Math.abs(at - i * BEAT) <= WINDOW ? i : -1);
    const hit = taps.at(-1);
    if (hit >= 0) words[hit].classList.add('hit');
  };
  const surface = document.createElement('button');
  surface.type = 'button';
  surface.className = 'pumps-tap';
  surface.setAttribute('aria-label', 'Tap the count. The fourth is the kick.');
  ctx.root.append(surface);
  surface.addEventListener('pointerdown', e => { if (e.button === 0) { e.preventDefault(); tap(); } });
  surface.addEventListener('click', e => { if (e.detail === 0) tap(); });
  const offKey = ctx.listen(window, 'keydown', e => {
    if (e.repeat || ![' ', 'Enter', 'e', 'E'].includes(e.key)) return;
    e.preventDefault();
    tap();
  });

  /** four beats from now; resolves when the last window has shut */
  const round = async () => {
    words.forEach(el => el.classList.remove('hit'));
    strip.classList.remove('clean');
    start = t + .55;
    for (let i = 0; i < 4; i++) {
      await ctx.wait(Math.max(0, start + i * BEAT - t));
      beat(i);
      lit(i);
    }
    await ctx.wait(Math.max(0, start + 3 * BEAT + WINDOW + .12 - t));
    lit(-1);
    rest();
  };

  // once his way, to hear it
  ctx.tip('Watch his hand.');
  await round();
  ctx.tip('Tap with him. The fourth is the kick.');
  let clean = 0, misses = 0;
  for (let n = 0; n < ROUNDS && clean < 2; n++) {
    taps = [];
    scoring = true;
    await round();
    const good = taps.length === 4 && new Set(taps).size === 4 && !taps.includes(-1);
    if (good) {
      clean++;
      strip.classList.add('clean');
      sound?.cue('select');
      await ctx.wait(.3);
    } else if (taps.length && misses < 2) {
      misses++;
      scoring = false;
      await ctx.say('p5');
    }
  }
  scoring = false;
  surface.remove();
  offKey();
  if (clean >= 2) await ctx.say('p6');
  offFrame();
  offClock();
  strip.remove();
  return clean >= 2;
}

/** @type {import('./play.js').Piece} */
export default {id:'pumps', at:[{node:'pump-ways', line:0}], run};
