// What the story's staging needs from the city sets: named places for the camera (anchors), words written
// on real surfaces, props and walk-on people that appear only in the scenes that ask for them.
//   const stage = createStage(kit, group)
//   stage.at('tag', [x, y, z], yaw)            yaw = the way its front faces; view:[dx,dy,dz] = a camera offset
//   stage.card({ match:/^SIGN: /, ... })       a surface redrawn by stage.write(node.writing, node)
//   stage.show(object, ['scene-id'])           only in those scenes
// Where the close picture comes from depends on who is standing where (and camera.js turns some indoor
// scenes round), so a card or prop with `turn: true` swings to face a lens that comes close.
//   await stage.person('porter', 'townsfolk_3', { p, yaw, clip, ids, hold })
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as L from './lib.js';
import { createActor } from '../cast.js';

const PI = Math.PI;
const SERIF = 'Georgia, "Times New Roman", serif';
const HAND = '"Bradley Hand", "Segoe Print", "Comic Sans MS", cursive';
const SANS = '"Helvetica Neue", Arial, sans-serif';

// ---------- geometry with softened edges, never a raw box near a lens ----------

export const slab = (w, h, d, r = Math.min(w, h, d) * .28) => new RoundedBoxGeometry(w, h, d, 2, r);
export const lathe = (points, seg = 20) => new T.LatheGeometry(points.map(([x, y]) => new T.Vector2(x, y)), seg);
export const flat = (w, h) => new T.PlaneGeometry(w, h).rotateX(-PI / 2);

// ---------- what is painted on things ----------

function wrap(g, text, max) {
  const out = [];
  for (const part of String(text).split('\n')) {
    let line = '';
    for (const word of part.split(' ')) {
      const next = line ? line + ' ' + word : word;
      if (line && g.measureText(next).width > max) { out.push(line); line = word; }
      else line = next;
    }
    out.push(line);
  }
  return out;
}

/** The largest lettering that fits the box, centred. */
export function words(g, text, x, y, w, h, { font = SERIF, weight = '700', color = '#1d1812', align = 'center', gap = 1.18, max = 400, jitter = 0, seed = 7 } = {}) {
  let size = Math.min(max, h), lines;
  for (;; size -= 2) {
    g.font = `${weight} ${size}px ${font}`;
    lines = wrap(g, text, w);
    if (size <= 8 || (lines.length * size * gap <= h && lines.every(l => g.measureText(l).width <= w))) break;
  }
  g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = 'middle';
  const r = L.rng(seed);
  const at = align === 'center' ? x + w / 2 : align === 'right' ? x + w : x;
  const top = y + (h - lines.length * size * gap) / 2;
  lines.forEach((line, i) => g.fillText(line, at + (r() - .5) * jitter, top + (i + .5) * size * gap + (r() - .5) * jitter));
  return { size, lines };
}

function grime(g, W, H, seed, tone = '40,28,14', strength = .09, n = 180) {
  const r = L.rng(seed);
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(${tone},${r() * strength})`;
    g.beginPath(); g.ellipse(r() * W, r() * H, 2 + r() * W * .05, 2 + r() * H * .05, r() * PI, 0, PI * 2); g.fill();
  }
}

/** Each style paints a ground and returns the ink the words take. */
export const STYLES = {
  paper(g, W, H, seed) {
    g.fillStyle = '#d8cdb0'; g.fillRect(0, 0, W, H);
    grime(g, W, H, seed, '110,80,40', .07);
    g.strokeStyle = 'rgba(90,66,36,.25)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, H * .52); g.lineTo(W, H * .49); g.stroke();
    return { color: '#231c13', font: SERIF, weight: '700' };
  },
  enamel(g, W, H, seed, ground = '#1c3048') {
    g.fillStyle = ground; g.fillRect(0, 0, W, H);
    grime(g, W, H, seed, '8,8,10', .12);
    const m = Math.min(W, H) * .07;
    g.strokeStyle = '#d9d6c6'; g.lineWidth = m * .45; g.strokeRect(m, m, W - m * 2, H - m * 2);
    const r = L.rng(seed + 3);
    for (let i = 0; i < 34; i++) { // chips to the iron, mostly at the edges
      const edge = r() < .5, x = edge ? (r() < .5 ? r() * m : W - r() * m) : r() * W, y = edge ? r() * H : (r() < .5 ? r() * m : H - r() * m);
      g.fillStyle = r() < .5 ? '#5d3418' : '#17100b';
      g.beginPath(); g.ellipse(x, y, 2 + r() * m * .5, 2 + r() * m * .35, r() * PI, 0, PI * 2); g.fill();
    }
    return { color: '#eeeadb', font: SANS, weight: '700' };
  },
  slate(g, W, H, seed) {
    g.fillStyle = '#1d211f'; g.fillRect(0, 0, W, H);
    grime(g, W, H, seed, '200,205,200', .05, 120);
    return { color: '#e6e8e0', font: HAND, weight: '600', jitter: 5 };
  },
  brass(g, W, H, seed) {
    const fill = g.createLinearGradient(0, 0, W, H);
    fill.addColorStop(0, '#8f6f34'); fill.addColorStop(.45, '#c6a45c'); fill.addColorStop(1, '#7c5f2b');
    g.fillStyle = fill; g.fillRect(0, 0, W, H);
    grime(g, W, H, seed, '30,40,20', .14);
    return { color: '#24190a', font: SERIF, weight: '700' };
  },
  wood(g, W, H, seed) {
    g.fillStyle = '#7a6244'; g.fillRect(0, 0, W, H);
    const r = L.rng(seed);
    for (let i = 0; i < 260; i++) {
      g.strokeStyle = `rgba(${r() < .5 ? '40,26,12' : '150,126,90'},${.1 + r() * .2})`; g.lineWidth = 1 + r() * 3;
      const y = r() * H; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(W * .3, y + r() * 8 - 4, W * .7, y + r() * 8 - 4, W, y); g.stroke();
    }
    return { color: '#17110a', font: SERIF, weight: '800' };
  },
  news(g, W, H, seed) {
    g.fillStyle = '#cbc6b4'; g.fillRect(0, 0, W, H);
    grime(g, W, H, seed, '90,80,50', .08);
    g.fillStyle = '#191714';
    words(g, 'THE BELLWEATHER TIDE', W * .05, H * .02, W * .9, H * .12, { weight: '400', color: '#191714' });
    g.fillRect(W * .05, H * .15, W * .9, 3);
    const r = L.rng(seed);
    for (let c = 0; c < 3; c++) for (let y = H * .64; y < H * .96; y += H * .032) g.fillRect(W * (.06 + c * .31), y, W * (.2 + r() * .07), H * .009);
    return { color: '#141210', font: SERIF, weight: '800', box: [.06, .18, .88, .43] };
  },
  red(g, W, H, seed) {
    STYLES.enamel(g, W, H, seed, '#7c2118');
    return { color: '#f1e9d6', font: SANS, weight: '800' };
  },
};

// ---------- the stage ----------

export function createStage(kit, group) {
  const anchors = {}, cards = [], shows = [], people = [], moves = [], hooks = [], kept = new Map(), turning = [];
  const at = new T.Vector3();
  let was = null, serial = 1;

  const stage = {
    anchors,
    /** The set's own places first (the first of them is the camera's fallback), then ours. */
    merge(base) {
      const all = { ...base, ...anchors };
      for (const name of Object.keys(anchors)) delete anchors[name];
      return Object.assign(anchors, all);
    },
    /** Name a place. `ids`: the place a name has in those scenes only. */
    at(name, p, yaw = 0, view = undefined, ids = undefined) {
      if (ids) moves.push({ name, p, yaw, view, ids });
      else anchors[name] = { p: [...p], yaw, ...(view ? { view } : {}) };
      return stage;
    },
    /** Show `object` only in these scenes (ids, or a test of the node and its writing). */
    show(object, when) {
      object.visible = false;
      shows.push({ object, when: Array.isArray(when) ? node => when.includes(node.id) : when });
      return object;
    },
    /** A merged prop built with a batch, in its own group so it can come and go. */
    prop(build, { p, r, ids, shadows = true, turn = false } = {}) {
      const batch = L.createBatch(kit), own = new T.Group();
      own.name = 'prop';
      build(batch);
      batch.build(own, { shadows });
      if (p) own.position.set(...p);
      if (r) own.rotation.set(...r);
      group.add(own);
      if (ids) stage.show(own, ids);
      if (turn) turning.push(own);
      return own;
    },
    /**
     * A written surface w x h metres. `match` picks its line of node.writing (the rest of the line is its text,
     * or `text(entry)`); `always` is what it says the rest of the time; without either it stays hidden.
     * `draw(g, W, H, text, ink)` replaces the plain lettering. `clear` = only the marks, on what is behind.
     */
    card({ match = null, always = null, text = null, w, h, p, r = [0, 0, 0], style = 'paper', draw = null, clear = false,
      ids = null, turn = false, parent = group, px = 1100, font = undefined, color = undefined, glow = 0, geometry = null, name = 'card' }) {
      const W = Math.min(1024, Math.round(w * px)), H = Math.min(1024, Math.round(h * px)), seed = serial++ * 13;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const texture = kit.own(new T.CanvasTexture(canvas));
      texture.colorSpace = T.SRGBColorSpace;
      texture.anisotropy = 8;
      const material = kit.own(new T.MeshStandardMaterial({
        name, map: texture, roughness: style === 'enamel' || style === 'brass' ? .38 : .86, metalness: style === 'brass' ? .5 : 0,
        side: T.DoubleSide, ...(clear ? { alphaTest: .3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } : {}),
        ...(glow ? { emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: glow } : {}),
      }));
      const mesh = new T.Mesh(kit.own(geometry ?? new T.PlaneGeometry(w, h)), material);
      mesh.position.set(...p);
      mesh.rotation.set(r[0], r[1], r[2], 'YXZ');
      mesh.receiveShadow = true;
      mesh.raycast = () => {};
      mesh.name = name;
      parent.add(mesh);
      if (turn) turning.push(mesh);
      let drawn = null;
      const paint = (value, entry) => {
        if (value === drawn) return;
        drawn = value;
        const g = canvas.getContext('2d');
        g.clearRect(0, 0, W, H);
        const ink = clear ? { color: color ?? '#e9e6da', font: HAND, weight: '700', jitter: 6 } : STYLES[style](g, W, H, seed);
        if (font) ink.font = font;
        if (color) ink.color = color;
        if (draw) draw(g, W, H, value, ink, entry);
        else {
          const [x, y, bw, bh] = ink.box ?? [.08, .1, .84, .8];
          words(g, value, W * x, H * y, W * bw, H * bh, { ...ink, seed });
        }
        texture.needsUpdate = true;
      };
      const card = {
        mesh,
        write(entries, node) {
          const entry = match ? entries.find(e => match.test(e)) : null;
          const value = entry ? (text ? text(entry) : entry.replace(match, '').trim()) : always;
          const allowed = !ids || ids.includes(node.id);
          mesh.visible = allowed && value !== null;
          if (mesh.visible) paint(value, entry ?? null);
          mesh.userData.entry = mesh.visible ? entry ?? null : null;
        },
      };
      cards.push(card);
      paint(always ?? '', null);
      mesh.visible = always !== null && !ids;
      return mesh;
    },
    /** A walk-on of the shared cast. Head height becomes the anchor `name`. */
    async person(name, who, { p, yaw = 0, clip = 'idle_2', ids = null, size = 1, at = .3, holding = null, grip = undefined, hand = 'right', anchor = true } = {}) {
      const actor = await createActor(who, { lite: true }).catch(error => (console.warn('Afterlight walk-on missing', who, error), null));
      const height = (clip.startsWith('sit') ? 1.2 : clip.startsWith('crouch') ? 1 : 1.6) * size;
      if (anchor) stage.at(name, [p[0], p[1] + height, p[2]], yaw, undefined, undefined);
      if (!actor) return null;
      // clothes of our own: a set may teach its materials a lamp light the others do not have
      for (const mesh of actor.person.meshes) {
        const own = m => { const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; kit.own(c); return c; };
        mesh.material = Array.isArray(mesh.material) ? mesh.material.map(own) : own(mesh.material);
      }
      actor.root.name = 'walk-on';
      actor.root.scale.setScalar(size);
      actor.place(new T.Vector3(...p), yaw);
      actor.play(clip);
      actor.update(.6 + at, { still: false });
      actor.root.traverse(o => { o.raycast = () => {}; });
      group.add(actor.root);
      if (holding) { group.add(holding); actor.person.hold(holding, hand, grip); if (ids) stage.show(holding, ids); }
      actor.update(.001, { still: true });
      if (ids) stage.show(actor.root, ids);
      people.push(actor);
      kit.own(actor);
      return actor;
    },
    /** Anything else a scene changes: run(node, entries). */
    on(run) { hooks.push(run); return stage; },
    write(entries = [], node = {}) {
      const key = (node.id ?? '') + '|' + entries.join('|');
      if (key === was) return;
      was = key;
      for (const card of cards) card.write(entries, node);
      for (const { object, when } of shows) object.visible = !!when(node, entries);
      for (const { name, p, yaw } of moves) if (!kept.has(name)) kept.set(name, anchors[name] ?? { p, yaw });
      for (const [name, home] of kept) anchors[name] = home;
      for (const { name, p, yaw, view, ids } of moves) if (ids.includes(node.id)) anchors[name] = { p: [...p], yaw, ...(view ? { view } : {}) };
      for (const run of hooks) run(node, entries);
    },
    turning(object) { turning.push(object); return object; },
    tick(dt, camera) {
      // a written thing turns the right way up for a lens that has come close (only ever between cuts)
      if (camera) for (const object of turning) {
        if (!object.visible) continue;
        object.getWorldPosition(at);
        const dx = camera.position.x - at.x, dz = camera.position.z - at.z;
        if (dx * dx + dz * dz < 2.2) object.rotation.y = Math.atan2(dx, dz) + (object.userData.yaw ?? 0);
      }
      // film.js says who is speaking: those standing by look at them, if they can without wringing their necks
      const voice = group.userData.attend;
      for (const actor of people) {
        if (!actor.root.visible) continue;
        let look = null;
        if (voice) {
          const dx = voice.x - actor.root.position.x, dz = voice.z - actor.root.position.z, away = Math.hypot(dx, dz);
          if (away > .4 && away < 4.5 && Math.cos(Math.atan2(dx, dz) - actor.root.rotation.y) > 0) look = voice;
        }
        actor.update(Math.min(dt, .05), {look});
      }
    },
  };
  return stage;
}

// ---------- small things the city sets share ----------

/** A storm lantern a hand could carry, lit or with clear empty glass. Feet on y = 0. */
export function handLantern(batch, [x, y, z], s = 1, { lit = true, glass = 'clear' } = {}) {
  const at = (dy) => [x, y + dy * s, z];
  batch.add('brass', lathe([[0, 0], [.07, 0], [.072, .012], [.052, .024], [.05, .045], [.06, .052], [0, .052]], 24), { p: at(0), s });
  if (lit) batch.add('flame', lathe([[0, 0], [.014, .012], [.016, .03], [.006, .055], [0, .065]], 10), { p: at(.072), s });
  batch.add('brass', lathe([[0, .052], [.012, .056], [.01, .072], [0, .072]], 10), { p: at(0), s });
  batch.add(glass, lathe([[.042, .052], [.058, .09], [.052, .14], [.032, .172]], 24), { p: at(0), s });
  for (let i = 0; i < 4; i++) {
    const a = i * PI / 2 + PI / 4;
    batch.add('brass', new T.CylinderGeometry(.0035, .0035, .14, 6), { p: [x + Math.cos(a) * .062 * s, y + .115 * s, z + Math.sin(a) * .062 * s], s });
  }
  batch.add('brass', lathe([[0, .2], [.02, .198], [.062, .182], [.066, .172], [.03, .168], [0, .17]], 24), { p: at(0), s });
  batch.add('brass', new T.TorusGeometry(.038, .0042, 8, 28, PI), { p: at(.196), s });
}

/** Materials handLantern and the props below want, if the set has not made them. */
export function propMaterials(kit) {
  const m = kit.materials;
  m.brass ?? kit.std('brass', { color: 0x9a7436, roughness: .32, metalness: .9 });
  m.flame ?? kit.basic('flame', { color: new T.Color(5, 2.6, .9) });
  m.clear ?? kit.std('clear', { color: 0xbfd0d4, roughness: .05, metalness: .2, transparent: true, opacity: .26, depthWrite: false, side: T.DoubleSide });
  m.paper ?? kit.std('paper', { color: 0xb8ad90, roughness: .95 });
  m.pinkPaper ?? kit.std('pinkPaper', { color: 0xd99a94, roughness: .92 });
  m.blueLeather ?? kit.std('blueLeather', { color: 0x2a4f8a, roughness: .55 });
  m.blueCloth ?? kit.std('blueCloth', { color: 0x2d476e, roughness: .95, side: T.DoubleSide });
  m.wool ?? kit.std('wool', { color: 0x565a50, roughness: 1, normalMap: kit.map('hessian_230_nor') });
  m.bakelite ?? kit.std('bakelite', { color: 0x17130f, roughness: .28 });
  m.redEnamel ?? kit.std('redEnamel', { color: 0x8a2318, roughness: .35, metalness: .2 });
  m.greenPaint ?? kit.std('greenPaint', { color: 0x2c5a40, roughness: .5, metalness: .1 });
  m.glove ?? kit.std('glove', { color: 0xd8d5c8, roughness: .9 });
  m.bark ?? kit.std('bark', { color: 0x4a3a28, roughness: 1 });
  m.leafGreen ?? kit.std('leafGreen', { color: 0x3f5c2e, roughness: .7, side: T.DoubleSide });
}

/** A child's sandal: a shaped sole, two straps and a buckle, toe toward +z. */
export function sandal(batch, [x, y, z], turn = 0) {
  const m = new T.Matrix4().makeRotationY(turn).setPosition(x, y, z);
  const put = (name, g, px, py, pz) => batch.add(name, g, { matrix: m.clone().multiply(new T.Matrix4().makeTranslation(px, py, pz)) });
  const foot = new T.Shape();
  foot.moveTo(0, -.07);
  foot.bezierCurveTo(.028, -.07, .03, -.03, .026, 0);
  foot.bezierCurveTo(.024, .025, .042, .04, .034, .062);
  foot.bezierCurveTo(.026, .082, -.02, .084, -.033, .062);
  foot.bezierCurveTo(-.042, .04, -.028, .022, -.028, 0);
  foot.bezierCurveTo(-.03, -.04, -.026, -.07, 0, -.07);
  put('blueLeather', new T.ExtrudeGeometry(foot, { depth: .012, bevelEnabled: true, bevelSize: .003, bevelThickness: .003, bevelSegments: 2, curveSegments: 18 }).rotateX(PI / 2).scale(1, 1, 1), 0, .016, 0);
  put('blueLeather', new T.TorusGeometry(.031, .006, 8, 22, PI), 0, .016, .035);
  put('blueLeather', new T.TorusGeometry(.028, .0045, 8, 22, PI), 0, .02, -.035);
  put('brass', new T.TorusGeometry(.007, .0018, 6, 14), .024, .041, -.035);
}

/** A sheet of paper with a curl in it, lying flat. */
export function leaf(w, h, curl = .006) {
  const g = new T.PlaneGeometry(w, h, 8, 8).rotateX(-PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / w, v = p.getZ(i) / h;
    p.setY(i, curl * (Math.pow(Math.abs(u) * 2, 4) + Math.pow(Math.abs(v) * 2, 6)) * .5 + .0015 * Math.sin(u * 9 + v * 7));
  }
  g.computeVertexNormals();
  return g;
}

/** A chain of iron links along points. */
export function chain(batch, points, size = .034, material = 'iron') {
  const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
  const n = Math.max(2, Math.round(curve.getLength() / (size * 1.55)));
  const up = new T.Vector3(1, 0, 0), q = new T.Quaternion(), roll = new T.Quaternion();
  for (let i = 0; i <= n; i++) {
    const at = curve.getPointAt(i / n), dir = curve.getTangentAt(i / n);
    q.setFromUnitVectors(up, dir);
    roll.setFromAxisAngle(dir, i % 2 ? PI / 2 : 0);
    const m = new T.Matrix4().compose(at, roll.multiply(q), new T.Vector3(1, .7, 1));
    batch.add(material, new T.TorusGeometry(size, size * .22, 6, 14), { matrix: m });
  }
}
