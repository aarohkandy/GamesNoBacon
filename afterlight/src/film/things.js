// The things a player's hand works on: built of the repo's scans and textures, held in front of the eye
// (acts.js puts them there). A thing is {root, handle, grip, at, tilt, set(k, time)}: the hand takes
// hold at `handle` (which may move), and set(k) shows the action k of the way done. Every mesh uses one
// of the materials below (or a scan's), and each set draws them once when it is built, so nothing compiles
// when an action starts.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createLantern } from '../lantern-model.js';
import { createKit } from './sets/lib.js';

const TEXTURES = new URL('../../assets/textures/', import.meta.url).href;
const MODELS = ['binder_notebook', 'tea_set_01', 'brass_pot_01', 'wooden_spoon', 'food_apple_01', 'wooden_bucket_01', 'wicker_basket_01'];
const clamp = x => Math.min(1, Math.max(0, x));
const smooth = k => { const t = clamp(k); return t * t * (3 - 2 * t); };
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);

let shared = null, lamp = null;

// One program per shape of material: plain, textured, see-through. Colours differ by uniform only.
function materials() {
  if (shared) return shared;
  const loader = new T.TextureLoader();
  const tex = (name, color) => {
    const t = loader.load(TEXTURES + name + '.jpg');
    t.wrapS = t.wrapT = T.RepeatWrapping;
    if (color) t.colorSpace = T.SRGBColorSpace;
    return t;
  };
  const pbr = (id, tint, roughness, metalness, glow = .04) => new T.MeshStandardMaterial({color:tint, map:tex(id + '_diff', true),
    normalMap:tex(id + '_nor'), roughnessMap:tex(id + '_rough'), roughness, metalness, emissive:new T.Color(tint).multiplyScalar(glow)});
  const plain = (tint, roughness, metalness = 0, glow = .04) =>
    new T.MeshStandardMaterial({color:tint, roughness, metalness, emissive:new T.Color(tint).multiplyScalar(glow)});
  shared = /** @type {any} */ ({
    pbr, plain,
    wood:pbr('dark_wood', 0xc9a27c, .75, 0),
    iron:pbr('rusty_metal_02', 0x9a8f86, .8, .55),
    red:pbr('rusty_painted_metal', 0xb8503c, .7, .25),
    hemp:pbr('hessian_230', 0xcdb48a, 1, 0),
    brass:plain(0xb8904e, .34, .9, .07),
    brassThin:Object.assign(plain(0xb8904e, .34, .9, .07), {side:T.DoubleSide}),
    steel:plain(0x9ea3a4, .32, .9, .07),
    bakelite:plain(0x191513, .28, .1),
    enamel:plain(0xd8dccf, .24),
    blueLeather:plain(0x2d5684, .6),
    leather:plain(0x5a3a26, .65),
    oilskin:plain(0xb07a24, .46),
    wool:plain(0x7d2019, .95),
    silk:plain(0xe9e3d2, .42),
    white:plain(0xd9d4c6, .8),
    black:plain(0x17150f, .5),
    leaf:plain(0x4e6b2c, .65),
    pear:plain(0xb3a53e, .45),
    orange:plain(0xd9761d, .55),
    bread:plain(0xb57a3c, .9),
    crumb:plain(0xe4c992, .95),
    ash:plain(0x8d877c, 1),
    ember:new T.MeshStandardMaterial({color:0x221100, emissive:0xffa14a, emissiveIntensity:2.2, roughness:.4}),
    jade:new T.MeshStandardMaterial({color:0x2f8a58, emissive:0x17442a, roughness:.12, metalness:.2}),
    clear:new T.MeshStandardMaterial({color:0xaac4c8, emissive:0x10181a, roughness:.08, metalness:0, transparent:true, opacity:.22, depthWrite:false}),
  });
  // cloth is seen from both sides, which is its own program
  shared.fabric = (tint, roughness) => Object.assign(plain(tint, roughness), {side:T.DoubleSide});
  shared.linen = shared.fabric(0xe9e3d2, .7);
  return shared;
}

const mesh = (geometry, material, x = 0, y = 0, z = 0) => {
  const m = new T.Mesh(geometry, material);
  m.position.set(x, y, z);
  return m;
};
const at = (m, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); return m; };
const turn = (m, x = 0, y = 0, z = 0) => { m.rotation.set(x, y, z); return m; };
const group = (...children) => { const g = new T.Group(); if (children.length) g.add(...children); return g; };
const box = (material, w, h, d, r = Math.min(w, h, d) * .25) => mesh(new RoundedBoxGeometry(w, h, d, 3, r), material);
const cyl = (material, r1, r2, h, sides = 20) => mesh(new T.CylinderGeometry(r1, r2, h, sides), material);
const ring = (material, R, r, arc = Math.PI * 2) => mesh(new T.TorusGeometry(R, r, 10, 40, arc), material);
const ball = (material, r, sx = 1, sy = 1, sz = 1) => { const m = mesh(new T.SphereGeometry(r, 24, 16), material); m.scale.set(sx, sy, sz); return m; };
const lathe = (material, profile, sides = 28) => mesh(new T.LatheGeometry(profile.map(([x, y]) => new T.Vector2(x, y)), sides), material);
const tube = (material, points, r, segments = 32) => mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p => V(...p))), segments, r, 8), material);
const point = (parent, x = 0, y = 0, z = 0) => { const p = at(new T.Object3D(), x, y, z); parent.add(p); return p; };
/** A soft square of cloth with folds in it; ripple 0..1 lets it hang and move. */
function drape(material, w, h) {
  const geometry = new T.PlaneGeometry(w, h, 24, 24);
  const rest = geometry.attributes.position.array.slice();
  const m = mesh(geometry, material);
  m.userData.fold = (depth, phase = 0, gather = 0) => {
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = rest[i * 3], y = rest[i * 3 + 1];
      const hang = .5 - y / h; // 0 at the held edge, 1 at the hem
      p.setXYZ(i, x * (1 - gather * hang * .55), y - gather * Math.abs(x) * .15,
        depth * (Math.sin(x / w * 17 + phase) * .6 + Math.sin(x / w * 7 - y / h * 5 + phase * .7) * .4) * (.25 + hang));
    }
    p.needsUpdate = true;
    geometry.computeVertexNormals();
  };
  m.userData.fold(.012);
  return m;
}

// ---- words on paper (and on glass) ----------------------------------------------------------------
function speckle(w, h, color, age) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = color;
  g.fillRect(0, 0, w, h);
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 1400 * age; i++) {
    g.fillStyle = `rgba(${90 + random() * 50},${60 + random() * 40},20,${random() * .13})`;
    g.fillRect(random() * w, random() * h, 1 + random() * 4, 1 + random() * 4);
  }
  const edge = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .25, w / 2, h / 2, Math.max(w, h) * .75);
  edge.addColorStop(0, 'rgba(80,55,20,0)');
  edge.addColorStop(1, 'rgba(80,55,20,.28)');
  g.fillStyle = edge;
  g.fillRect(0, 0, w, h);
  return c;
}

/** Draw a sheet: title, lines, and what the hand has done to it so far (k). Also where the hand is. */
export function inkSheet(g, w, h, {words = [], mark = null, row = 0, sign = 'M. Venn', base = null, glass = false, big: large = false}, k) {
  if (base) g.drawImage(base, 0, 0);
  else g.clearRect(0, 0, w, h);
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  const ink = glass ? '#f4ead2' : '#211a10';
  const [title, ...lines] = words;
  g.fillStyle = ink;
  const big = Math.round(h * (large ? .34 : .085)), small = Math.round(h * .062);
  if (title) g.font = `700 ${big}px Georgia, serif`, g.fillText(title, w / 2, h * (large ? .62 : .14), w * .9);
  if (title && !glass && !large) g.fillRect(w * .1, h * .175, w * .8, 3);
  const step = Math.min(h * .11, h * .56 / Math.max(1, lines.length)), top = h * .29;
  g.font = `${Math.min(small, Math.round(step * .7))}px Georgia, serif`;
  const total = lines.reduce((n, l) => n + l.length, 0);
  let budget = mark === 'write' ? Math.round(total * clamp(k)) : Infinity, pen = {x:w * .82, y:h * .86};
  lines.forEach((text, i) => {
    const y = top + i * step, part = text.slice(0, Math.max(0, budget));
    budget -= text.length;
    if (mark === 'read' && i === Math.min(lines.length - 1, Math.floor(k * lines.length))) {
      g.fillStyle = 'rgba(214,150,60,.32)';
      g.fillRect(w * .06, y - step * .68, w * .88, step * .92);
      g.fillStyle = ink;
    }
    if (part) {
      g.fillText(part, w / 2, y, w * .86);
      if (mark === 'write' && part.length < text.length || mark === 'write' && budget <= 0)
        pen = pen.done ? pen : {x:w / 2 + Math.min(w * .43, g.measureText(part).width / 2), y:y - step * .15, done:budget <= 0};
    }
  });
  const line = top + Math.min(row, Math.max(0, lines.length - 1)) * step, red = '#a4251b';
  if (mark === 'sign') {
    g.fillStyle = ink;
    g.fillRect(w * .18, h * .9, w * .64, 3);
    g.save();
    g.beginPath();
    g.rect(w * .18, h * .78, w * .64 * clamp(k * 1.05), h * .16);
    g.clip();
    g.fillStyle = '#16214a';
    g.font = `italic ${Math.round(h * .11)}px "Snell Roundhand", "Bradley Hand", cursive`;
    g.fillText(sign, w / 2, h * .885, w * .6);
    g.restore();
    pen = {x:w * (.22 + .56 * clamp(k)), y:h * (.875 + Math.sin(k * 40) * .015)};
  } else if (mark === 'strike' && k > 0) {
    g.strokeStyle = red;
    g.lineWidth = h * .014;
    g.beginPath();
    g.moveTo(w * .16, line - step * .22);
    g.lineTo(w * (.16 + .68 * clamp(k)), line - step * .3);
    g.stroke();
    pen = {x:w * (.16 + .68 * clamp(k)), y:line - step * .3};
  } else if (mark === 'strike') pen = {x:w * .16, y:line - step * .22};
  else if (mark === 'circle') {
    const a = -Math.PI / 2 + Math.PI * 2.1 * clamp(k), rx = w * .4, ry = step * .75, cy = line - step * .25;
    g.strokeStyle = red;
    g.lineWidth = h * .012;
    if (k > 0) { g.beginPath(); g.ellipse(w / 2, cy, rx, ry, 0, -Math.PI / 2, a); g.stroke(); }
    pen = {x:w / 2 + Math.cos(a) * rx, y:cy + Math.sin(a) * ry};
  } else if (mark === 'stamp') {
    pen = {x:w * .68, y:h * .8};
    if (k > .6) {
      g.save();
      g.translate(pen.x, pen.y);
      g.rotate(-.18);
      g.strokeStyle = g.fillStyle = 'rgba(150,34,26,.88)';
      g.lineWidth = h * .012;
      g.beginPath(); g.arc(0, 0, h * .11, 0, 7); g.stroke();
      g.font = `900 ${Math.round(h * .13)}px Georgia, serif`;
      g.fillText('M', 0, h * .045);
      g.restore();
    }
  } else if (mark === 'thumb') {
    pen = {x:w * .62, y:h * .8};
    if (k > .55) {
      g.strokeStyle = 'rgba(150,30,22,.8)';
      g.lineWidth = 4;
      for (let i = 1; i < 9; i++) { g.beginPath(); g.ellipse(pen.x, pen.y, i * w * .011, i * h * .013, -.3, .1 * i, 6.1 + .07 * i); g.stroke(); }
    }
  }
  return {x:pen.x / w - .5, y:.5 - pen.y / h};
}

/** The sheet meshes and their canvas, kept by each set so the same two are reused. */
function paper(kit, {glass = false, wide = false}) {
  const w = wide ? 704 : 512, h = wide ? 512 : 640;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  const material = new T.MeshStandardMaterial({map, emissiveMap:map, emissive:0xffffff, emissiveIntensity:glass ? .7 : .14,
    roughness:glass ? .2 : .88, side:T.DoubleSide, transparent:glass, depthWrite:!glass});
  const size = wide ? [.3, .218] : [.22, .28];
  const sheet = mesh(new T.PlaneGeometry(size[0], size[1], 8, 10), material);
  const at2 = sheet.geometry.attributes.position;
  for (let i = 0; i < at2.count; i++) {
    const u = at2.getX(i) / size[0], v = at2.getY(i) / size[1];
    at2.setZ(i, glass ? 0 : .006 * u * u * 4 + .002 * Math.sin(u * 9 + v * 6));
  }
  sheet.geometry.computeVertexNormals();
  const base = glass ? null : speckle(w, h, '#d9cdb0', 1);
  let was = '';
  return {sheet, size,
    ink(spec, k) {
      const key = JSON.stringify([spec.words, spec.mark, spec.row, spec.sign]) + Math.round(clamp(k) * 40);
      if (key !== was) { was = key; this.pen = inkSheet(g, w, h, {...spec, base, glass}, k); map.needsUpdate = true; }
      return this.pen;
    },
    pen:{x:.2, y:-.3},
  };
}

function lantern(quality) {
  if (!lamp) {
    lamp = createLantern({quality});
    // a light of its own would change every material in the place; the set's flame does that work
    const lights = [];
    lamp.group.traverse(o => { if (o instanceof T.Light) lights.push(o); });
    for (const light of lights) { light.visible = false; light.layers.set(31); }
    // meshes only: its halo sprites are far wider than the lantern
    lamp.bounds = new T.Box3();
    lamp.group.updateMatrixWorld(true);
    lamp.group.traverse(o => { if (o instanceof T.Mesh && o.name !== 'Living flame') lamp.bounds.expandByObject(o); });
  }
  const copy = lamp.group.clone(true), lights = [];
  copy.traverse(o => { if (o instanceof T.Light) lights.push(o); });
  lights.forEach(o => o.removeFromParent());
  const size = lamp.bounds.getSize(V()), scale = .24 / size.y;
  copy.scale.setScalar(scale);
  copy.position.y = -(lamp.bounds.min.y + size.y / 2) * scale;
  const holder = group(copy);
  const flames = [];
  copy.traverse(o => { if (o.isSprite || o.name === 'Living flame') flames.push(o); });
  holder.userData = {top:.12, lit(on, time) { flames.forEach(o => { o.visible = on; }); if (on) lamp.update(time); }};
  return holder;
}

// ---- the things -----------------------------------------------------------------------------------
/** @type {Record<string, (m:any, o:any, lib:any) => any>} */
const make = {
  // nothing but the hand: a knock, a raised hand, a touch on glass or brick
  hand(m, o) {
    const root = group(), handle = point(root);
    // what it meets: a window, or the boards between two rooms
    if (o.pane) root.add(mesh(new T.PlaneGeometry(.34, .28), m.clear, 0, 0, -.04));
    if (o.wall) for (let i = -1; i < 2; i++) root.add(at(box(m.wood, .078, .34, .02), i * .082, -.02, -.075));
    return {root, handle, grip:o.grip ?? 'open', at:[.34, -.14], set(k) {
      if (o.move === 'knock') handle.position.z = -.035 * Math.max(0, Math.sin(k * Math.PI * 6 - .4));
      else if (o.move === 'raise') handle.position.y = -.09 + .15 * smooth(k);
      else handle.position.z = .03 - .065 * smooth(k * 1.3);
    }};
  },
  lantern(m, o, lib) {
    const body = lantern(lib.quality), root = group(body), handle = point(root, 0, .115, .01);
    const scratched = o.foot ? paper(lib.kit, {wide:true}) : null;
    if (scratched) { // two letters scratched on its foot, turned up to the light
      scratched.sheet.scale.set(.3, .3, 1);
      scratched.sheet.position.set(0, -.124, 0);
      scratched.sheet.rotation.set(Math.PI / 2, 0, Math.PI / 2);
      scratched.sheet.material.color.set(0x9a7638);
      scratched.sheet.material.metalness = .6;
      scratched.sheet.material.roughness = .42;
      root.add(scratched.sheet);
      scratched.ink({words:['M · T'], big:true}, 0);
    }
    return {root, handle, grip:'fist', at:[.36, -.12], light:{at:body, from:o.lit ?? .15, to:o.move === 'dark' ? 0 : o.to ?? 1}, set(k, time) {
      const move = o.move ?? 'light', s = smooth(k);
      body.userData.lit(move !== 'dark' && (o.to ?? 1) > 0 && (k > .12 || (o.lit ?? .15) > .5), time);
      if (move === 'turn') { root.rotation.set(-s * 1.15, k * 1.4, 0); if (scratched) scratched.sheet.visible = k > .55; }
      else if (move === 'set') root.position.y = .06 - .1 * s;
      else if (move === 'raise') root.position.y = -.06 + .14 * s;
      else root.position.y = -.015 + .03 * s;
      if (move === 'dark') body.userData.lit(k < .7, time);
    }};
  },
  sheet(m, o, lib) {
    const wide = Boolean(o.wide), page = paper(lib.kit, {wide});
    const root = group(page.sheet), [w, h] = page.size;
    const spec = {words:o.words, mark:o.mark, row:o.row, sign:o.sign};
    const writing = ['sign', 'strike', 'circle', 'write'].includes(o.mark);
    const pencil = writing ? group(turn(cyl(m.wool, .0055, .0055, .13, 6), 0, 0, 0), at(cyl(m.crumb, .0008, .0055, .022, 6), 0, -.076, 0)) : null;
    if (pencil) { pencil.children[1].rotation.x = Math.PI; root.add(pencil); }
    const stamp = o.mark === 'stamp' ? group(cyl(m.brass, .022, .026, .018), at(cyl(m.wood, .011, .014, .055), 0, .036, 0), at(ball(m.wood, .019), 0, .07, 0)) : null;
    if (stamp) { stamp.rotation.x = Math.PI / 2 - .25; root.add(stamp); }
    const handle = point(root, w * .42, -h * .4, .008);
    let second = false;
    return {root, handle, grip:o.mark === 'thumb' ? 'point' : 'pinch', at:[wide ? .34 : .38, .02], set(k) {
      const s = smooth(k), move = o.move;
      second = move === 'turn' && k > .5;
      const pen = page.ink(second ? {...spec, words:o.back} : spec, k);
      page.sheet.scale.x = move === 'turn' ? Math.max(.03, Math.abs(Math.cos(Math.PI * s))) : 1;
      root.position.set(0, 0, 0);
      root.rotation.set(0, -.12, .035);
      if (move === 'give') { root.position.set(-.11 * s, .03 * s, -.1 * s); root.rotation.x = -.5 * s; }
      else if (move === 'take') root.position.set(.02 * (1 - s), .13 * (1 - s), -.08 * (1 - s));
      else if (move === 'lay') { root.position.set(-.05 * s, -.07 * s, -.04 * s); root.rotation.x = -1.1 * s; }
      else if (move === 'slam') { const fall = clamp(k * k * 1.6); root.position.y = .09 * (1 - fall); root.rotation.x = -1.05 * fall; }
      else if (move === 'lift') root.position.set(-.02 * s, -.08 + .11 * s, 0);
      else root.position.y = -.012 + .022 * s;
      if (pencil) {
        pencil.position.set(pen.x * w + .03, pen.y * h + .058, .03);
        pencil.rotation.z = -.45;
        handle.position.set(pen.x * w + .048, pen.y * h + .09, .032);
      } else if (stamp) {
        const press = Math.sin(clamp((k - .2) / .7) * Math.PI);
        stamp.position.set(pen.x * w, pen.y * h, .09 - .075 * press);
        handle.position.copy(stamp.position).add(V(0, .03, .055));
      } else if (o.mark === 'thumb') handle.position.set(pen.x * w, pen.y * h, .09 - .082 * smooth(k * 1.6));
    }};
  },
  // words written on a window in grease pencil: nothing behind them but the room
  glass(m, o, lib) {
    const page = paper(lib.kit, {glass:true, wide:true});
    page.sheet.scale.setScalar(1.45);
    const pane = mesh(new T.PlaneGeometry(.33, .24), m.clear, 0, 0, -.004);
    const stick = turn(cyl(m.white, .006, .006, .07, 8), 0, 0, -.5);
    const root = group(pane, page.sheet, stick), handle = point(root);
    const [w, h] = page.size.map(v => v * 1.45);
    return {root, handle, grip:'pinch', at:[.3, -.08], set(k) {
      const pen = page.ink({words:o.words, mark:'write'}, k);
      stick.position.set(pen.x * w + .015, pen.y * h + .03, .015);
      handle.position.set(pen.x * w + .028, pen.y * h + .052, .018);
    }};
  },
  book(m, o, lib) {
    const scan = lib.models.binder_notebook, open = scan.getObjectByName('binder_notebook'), shut = scan.getObjectByName('binder_notebook_closed');
    const cover = m.plain(0x8c2a20, .62);
    const flat = (from, tint) => { // the scan lies flat; stand it up to face the reader
      const copy = /** @type {any} */ (from.clone());
      copy.position.set(0, 0, 0);
      copy.rotation.set(Math.PI / 2, 0, 0);
      if (tint) { copy.material = copy.material.clone(); copy.material.color.set(0xd2685a); }
      return copy;
    };
    const closed = flat(shut, true), spread = flat(open, false);
    const boards = at(box(cover, .375, .212, .006), 0, 0, -.014);
    const root = group(closed, spread, boards), handle = point(root, .09, -.07, .012);
    const steam = o.steam ? Array.from({length:5}, (_, i) => mesh(new T.SphereGeometry(.018, 12, 8), m.clear, -.1 + i * .05, .08, .04)) : [];
    if (steam.length) root.add(...steam);
    return {root, handle, grip:'pinch', at:[.28, -.16], set(k, time) {
      const done = k > .42;
      closed.visible = !done && !o.shut;
      spread.visible = boards.visible = done || Boolean(o.shut);
      if (o.shut) { closed.visible = k >= .55; spread.visible = boards.visible = k < .55; }
      root.rotation.set(-.35, -.1 + (done ? 0 : .5 * smooth(k * 2.3)), .03);
      handle.position.set(done ? .165 : .075, -.07, .012);
      steam.forEach((puff, i) => {
        const rise = (time * .5 + i * .23) % 1;
        puff.visible = k > .2;
        puff.position.y = .03 + rise * .11;
        puff.scale.setScalar(.4 + rise * 1.2);
      });
    }};
  },
  handset(m, o) {
    // seen side on, the old shape: a bowed handle, a cup at each end turned to your face
    const bar = tube(m.bakelite, [[-.008, -.082, 0], [.026, -.045, 0], [.032, 0, 0], [.026, .045, 0], [-.008, .082, 0]], .0135);
    const cup = profile => turn(lathe(m.bakelite, profile), 0, 0, Math.PI / 2);
    const ear = at(cup([[0, 0], [.016, .002], [.02, .014], [.036, .026], [.037, .036], [.03, .04], [0, .038]]), 0, .082, 0);
    const mouth = at(cup([[0, 0], [.015, .002], [.019, .016], [.03, .03], [.032, .044], [.022, .05], [0, .046]]), 0, -.082, 0);
    const cord = tube(m.black, [[0, -.09, 0], [.012, -.14, 0], [-.012, -.17, .01], [.02, -.21, 0], [.05, -.3, -.02]], .0045, 48);
    const body = group(bar, ear, mouth, cord), root = group(body), handle = point(body, .034, 0, .006);
    const cradle = o.move === 'hang' ? group(box(m.wood, .11, .2, .025), at(ring(m.brass, .028, .005, Math.PI), 0, -.04, .025)) : null;
    if (cradle) { cradle.position.set(-.1, -.03, -.05); cradle.children[1].rotation.z = Math.PI; root.add(cradle); }
    return {root, handle, grip:'fist', at:[.42, -.2], set(k) {
      const s = smooth(k);
      if (o.move === 'hang') { body.position.set(-.1 * s, -.025 * s + Math.sin(s * Math.PI) * .045, -.01 * s); body.rotation.set(0, -.2, -.5 * (1 - s)); }
      else { body.position.set(.01 * s, -.07 + .11 * s, .02 * s); body.rotation.set(-.1 * s, .5 - .2 * s, -.75 + .95 * s); }
    }};
  },
  mic(m, o) {
    const head = group(cyl(m.brass, .036, .036, .05, 28), at(ball(m.steel, .034, 1, .7, 1), 0, .028, 0), at(ball(m.steel, .034, 1, .7, 1), 0, -.028, 0),
      ...[-.015, 0, .015].map(y => turn(at(ring(m.black, .0365, .0022), 0, y, 0), Math.PI / 2)));
    const stalk = at(cyl(m.brass, .007, .007, .09), 0, -.09, 0), foot = at(cyl(m.bakelite, .05, .062, .03), 0, -.145, 0);
    const bulb = at(ball(m.ash, .008), .028, -.133, .045), lit = at(ball(m.ember, .0085), .028, -.133, .045);
    const all = group(head, stalk, foot, bulb, lit), root = group(all), handle = point(all, .002, -.085, .012);
    return {root, handle, grip:'fist', at:[.38, -.16], set(k) {
      lit.visible = k > .25;
      bulb.visible = !lit.visible;
      const s = smooth(k);
      all.position.set(o.move === 'slide' ? -.13 * s : -.04 * s, 0, o.move === 'slide' ? -.06 * s : .03 * s);
      all.rotation.x = .2 * s;
    }};
  },
  wheel(m, o) {
    const paint = o.wood ? m.wood : m.red;
    const spin = group(ring(paint, .12, .013), ring(m.iron, .03, .012), turn(cyl(m.iron, .016, .016, .03), Math.PI / 2));
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      spin.add(at(turn(cyl(paint, .0065, .0065, .1, 8), 0, 0, a - Math.PI / 2), Math.cos(a) * .07, Math.sin(a) * .07, 0));
      if (o.wood) spin.add(at(turn(cyl(m.wood, .009, .012, .05, 10), 0, 0, a - Math.PI / 2), Math.cos(a) * .15, Math.sin(a) * .15, 0));
    }
    const stem = at(turn(cyl(m.iron, .022, .03, .09), Math.PI / 2), 0, 0, -.06);
    const root = group(stem, spin), handle = point(root);
    return {root, handle, grip:'grip', at:[.34, -.24], tilt:[-.25, -.35, 0], set(k) {
      const a = .15 - smooth(k) * 2.3;
      spin.rotation.z = a;
      handle.position.set(Math.cos(a) * .12, Math.sin(a) * .12, .012);
    }};
  },
  lever(m, o) {
    const metal = o.brass ? m.brass : m.iron;
    const plate = group(box(m.iron, .085, .2, .025), at(box(m.black, .016, .15, .006), 0, 0, .014), at(ring(metal, .05, .008, Math.PI), -.01, 0, .02));
    plate.children[2].rotation.set(0, Math.PI / 2, -Math.PI / 2);
    const arm = group(at(cyl(metal, .009, .011, .16), 0, .08, 0), at(cyl(o.brass ? m.wood : m.red, .017, .017, .075), 0, .185, 0), at(ball(m.brass, .019), 0, .228, 0));
    const pivot = at(group(arm), 0, -.03, .02);
    const lit = at(ball(m.ember, .009), .024, .078, .016);
    const root = group(plate, pivot, lit), handle = point(arm, 0, .185, .014);
    return {root, handle, grip:'fist', at:[.36, -.22], tilt:[.1, -.35, 0], set(k) {
      pivot.rotation.x = -.45 + 1.5 * smooth(k) * (o.part ?? 1); // part: taken hold of, not yet thrown
      lit.visible = !o.part && k > .8;
    }};
  },
  switch(m, o) {
    const plate = group(box(m.wood, .14, .17, .025), at(cyl(m.brass, .03, .03, .012), 0, -.015, .014), at(ball(m.ash, .014), 0, .05, .014));
    plate.children[1].rotation.x = Math.PI / 2;
    const lit = at(ball(m.ember, .0145), 0, .05, .015);
    const tip = group(at(cyl(m.steel, .006, .009, .065), 0, .032, 0), at(ball(m.red, .013), 0, .066, 0));
    const pivot = at(group(tip), 0, -.015, .022);
    const guard = o.guard ? group(box(m.red, .05, .075, .006)) : null;
    const root = group(plate, lit, pivot);
    if (guard) { guard.position.set(0, -.015, .065); root.add(guard); }
    const handle = point(tip, 0, .062, .008);
    return {root, handle, grip:'pinch', at:[.36, -.18], tilt:[0, -.3, 0], set(k) {
      pivot.rotation.x = 1.15 - 1.0 * smooth((k - .15) * 1.3) + .1;
      lit.visible = k > .7;
      if (guard) { guard.position.y = -.015 + .085 * smooth(k * 2.2); guard.rotation.x = -.9 * smooth(k * 2.2); }
    }};
  },
  plug(m, o) {
    const colours = [m.wool, m.leaf, m.black];
    const board = group(box(m.wood, .24, .11, .025));
    for (let i = 0; i < 3; i++) board.add(at(turn(ring(m.brass, .017, .006), 0, 0, 0), -.07 + i * .07, 0, .016),
      at(turn(cyl(m.black, .012, .012, .006), Math.PI / 2), -.07 + i * .07, 0, .012), at(ball(colours[i], .008), -.07 + i * .07, .035, .016));
    const jack = group(turn(cyl(m.brass, .0085, .0085, .05), Math.PI / 2), at(turn(cyl(m.bakelite, .016, .014, .05), Math.PI / 2), 0, 0, .05),
      tube(m.black, [[0, 0, .075], [.02, -.02, .1], [.06, -.12, .08], [.08, -.26, .02]], .0055));
    const lit = at(ball(m.ember, .0095), -.07 + (o.socket ?? 2) * .07, .035, .018);
    const root = group(board, jack, lit), handle = point(jack, 0, 0, .048);
    const x = -.07 + (o.socket ?? 2) * .07;
    return {root, handle, grip:'pinch', at:[.33, -.18], tilt:[0, -.3, 0], set(k) {
      const s = smooth(k * 1.15);
      jack.position.set(x + .05 * (1 - s), -.05 * (1 - s), .025 + .11 * (1 - s));
      lit.visible = k > .86;
    }};
  },
  jacks(m) {
    const colours = [m.wool, m.leaf, m.black];
    const board = group(box(m.wood, .26, .13, .025));
    const wires = colours.map((c, i) => {
      const x = -.08 + i * .08;
      board.add(at(ring(m.brass, .018, .006), x, .025, .016));
      return tube(c, [[x, .025, .02], [x + .012, -.04, .05], [x - .008, -.11, .03], [x + .01, -.2, .02]], .007);
    });
    const root = group(board, ...wires), handle = point(root);
    return {root, handle, grip:'pinch', at:[.3, -.14], tilt:[0, -.25, 0], set(k) {
      const i = Math.min(2, Math.floor(k * 3)), s = Math.sin(Math.PI * clamp(k * 3 - i));
      wires.forEach((w, n) => { w.position.z = n === i ? .025 * s : 0; });
      handle.position.set(-.08 + i * .08 + .006, -.04, .065 + .025 * s);
    }};
  },
  key(m, o) {
    const shape = group(at(ring(m.brass, .026, .0065), 0, .05, 0), at(cyl(m.brass, .0065, .0065, .1), 0, -.02, 0),
      at(box(m.brass, .028, .012, .008), .016, -.062, 0), at(box(m.brass, .02, .012, .008), .012, -.04, 0));
    const lock = o.move === 'turn' ? group(box(m.iron, .12, .15, .03), at(turn(ring(m.brass, .022, .008), 0, 0, 0), 0, 0, .018),
      at(box(m.black, .009, .028, .006), 0, -.006, .018)) : null;
    const cord = o.move === 'hang' ? tube(m.hemp, [[-.11, .2, -.02], [-.05, .11, 0], [0, .075, 0], [.05, .11, 0], [.11, .2, -.02]], .003) : null;
    const root = group(), pivot = group(shape);
    if (lock) {
      lock.position.set(0, 0, -.03);
      shape.rotation.x = Math.PI / 2;
      shape.position.z = .06;
      root.add(lock);
    }
    root.add(pivot);
    if (cord) root.add(cord);
    const handle = point(shape, 0, .055, 0);
    return {root, handle, grip:'pinch', at:[.34, -.16], tilt:lock ? [0, -.45, 0] : [0, -.2, -.2], set(k) {
      const s = smooth(k);
      if (lock) pivot.rotation.z = -1.6 * s;
      else if (o.move === 'give') { pivot.position.set(-.14 * s, .01 * s, -.08 * s); pivot.rotation.z = 1.2 * s; }
      else if (o.move === 'hang') { root.position.y = -.07 + .12 * s; pivot.rotation.z = .25 * Math.sin(k * 9) * (1 - k); }
      else { pivot.position.set(-.02 * s, .07 * (1 - s) - .02, 0); pivot.rotation.z = .9 * (1 - s); }
    }};
  },
  rope(m, o) {
    const line = tube(m.hemp, [[-.5, .08, -.55], [-.24, -.03, -.22], [-.06, -.02, -.02], [.05, -.04, .02], [.09, -.14, .02], [.06, -.28, 0]], .014, 64);
    const coil = group();
    for (let i = 0; i < 4; i++) coil.add(turn(at(ring(m.hemp, .068, .011), .02, -.09 - i * .011, -.02), Math.PI / 2 - .25, i * .08, 0));
    const hang = group(tube(m.hemp, [[0, .42, -.04], [.004, .18, 0], [0, -.02, 0], [0, -.12, 0]], .016, 48), at(ball(m.hemp, .028, 1, 1.25, 1), 0, -.07, 0));
    const root = group(o.hang ? hang : line, ...(o.coil ? [coil] : [])), handle = point(root, .01, -.03, .018);
    return {root, handle, grip:'fist', at:[.33, -.16], set(k, time) {
      const s = smooth(k);
      if (o.hang) { hang.position.y = -.1 * s; handle.position.set(0, -.02 - .1 * s, .016); return; }
      root.position.set(.09 * s, -.05 * s, .12 * s); // taken in, hand over hand
      root.rotation.z = -.2 * s + Math.sin(time * 11) * .012 * (1 - s);
      coil.scale.setScalar(.3 + .7 * s);
      coil.visible = k > .08;
    }};
  },
  bell(m, o) {
    const cup = lathe(m.brassThin, [[.004, .055], [.022, .05], [.033, .03], [.037, -.005], [.05, -.032], [.056, -.038], [.052, -.04], [.043, -.03], [.028, .02], [0, .04]]);
    const grip = at(lathe(m.wood, [[0, 0], [.012, .002], [.009, .03], [.016, .055], [.014, .07], [0, .078]]), 0, .055, 0);
    const clap = group(at(cyl(m.iron, .003, .003, .06), 0, -.02, 0), at(ball(m.iron, .011), 0, -.052, 0));
    const body = group(cup, grip, clap), root = group(body), handle = point(body, 0, .1, .008);
    return {root, handle, grip:'fist', at:[.38, -.18], set(k) {
      const swing = o.move === 'still' ? 0 : Math.sin(k * Math.PI * 7) * Math.min(1, k * 4) * (1 - k * .4);
      body.rotation.z = .5 * swing;
      body.position.set(-.035 * swing, -.03 + .02 * smooth(k * 3), 0);
      clap.rotation.z = -.9 * swing;
    }};
  },
  cup(m, o, lib) {
    const scan = lib.models.tea_set_01.getObjectByName('tea_set_01_cup_small_01');
    const cup = scan.clone();
    cup.position.set(0, -.033, 0);
    cup.scale.setScalar(1.12);
    const tea = turn(mesh(new T.CircleGeometry(.038, 28), m.leather, 0, .024, 0), -Math.PI / 2);
    const steam = Array.from({length:4}, () => mesh(new T.SphereGeometry(.012, 10, 8), m.clear));
    const body = group(cup, tea, ...steam), root = group(body), handle = point(body, .058, .002, .012);
    return {root, handle, grip:'pinch', at:[.36, -.2], tilt:[.22, -.3, 0], set(k, time) {
      const s = smooth(k);
      body.position.set(-.04 * s, -.04 + .09 * s, .02 * s);
      body.rotation.z = .12 * s;
      steam.forEach((puff, i) => {
        const rise = (time * .45 + i * .25) % 1;
        puff.position.set(Math.sin(time * 2 + i) * .012, .045 + rise * .09, 0);
        puff.scale.setScalar(.35 + rise * .8);
      });
    }};
  },
  pot(m, o, lib) {
    const pot = lib.models.brass_pot_01.clone(true);
    pot.scale.setScalar(.62);
    pot.position.set(0, -.12, 0);
    const spoon = lib.models.wooden_spoon.clone(true);
    spoon.rotation.x = Math.PI / 2 - .25;
    spoon.position.y = .06;
    const stir = group(spoon), root = group(pot, stir), handle = point(stir, 0, .17, .035);
    return {root, handle, grip:'fist', at:[.3, -.34], tilt:[.35, 0, 0], set(k) {
      const a = k * Math.PI * 5;
      stir.position.set(Math.cos(a) * .045, .01, Math.sin(a) * .045);
      stir.rotation.z = -.2 - .12 * Math.cos(a);
    }};
  },
  pail(m, o, lib) {
    const bucket = lib.models.wooden_bucket_01.clone(true);
    bucket.scale.setScalar(.6);
    bucket.position.y = -.2;
    const root = group(bucket), handle = point(root, 0, .125, .012);
    return {root, handle, grip:'fist', at:[.42, -.2], set(k) {
      root.position.y = -.09 + .14 * smooth(k);
      root.rotation.z = Math.sin(k * 8) * .07 * (1 - k);
    }};
  },
  bag(m, o, lib) {
    const basket = lib.models.wicker_basket_01.clone(true);
    basket.scale.setScalar(.55);
    const goods = group(at(ball(m.orange, .033), -.05, .045, 0), at(ball(m.bread, .04, 1.7, .8, .9), .035, .05, -.01),
      at(cyl(m.enamel, .026, .026, .07), .01, .07, .03));
    const arch = at(ring(m.hemp, .098, .007, Math.PI), 0, .045, 0);
    const lampIn = o.lamp ? at(lantern(lib.quality), -.01, .1, 0) : null;
    if (lampIn) { lampIn.scale.setScalar(.55); goods.add(lampIn); }
    const body = group(basket, goods, arch), root = group(body), handle = point(body, 0, .143, .01);
    return {root, handle, grip:'fist', at:[.36, -.34], tilt:[.2, -.25, 0], light:lampIn ? {at:lampIn, from:.1, to:.8} : null, set(k, time) {
      const s = smooth(k);
      body.position.set(0, -.05 + .11 * s, .02 * s);
      body.rotation.z = Math.sin(k * 7) * .07 * (1 - k);
      lampIn?.userData.lit(k > .3, time);
      goods.position.y = .025 * s;
    }};
  },
  cloth(m, o) {
    const material = m.fabric(o.color ?? 0xe9e3d2, o.rough ?? .7);
    const cloth = drape(material, o.width ?? .22, o.height ?? .2);
    const rail = o.line ? turn(cyl(m.hemp, .006, .006, .5, 8), 0, 0, Math.PI / 2) : null;
    const basin = o.basin ? group(lathe(m.enamel, [[0, -.05], [.1, -.048], [.13, 0], [.14, .004], [.125, .005], [.095, -.035], [0, -.038]]),
      at(turn(mesh(new T.CircleGeometry(.112, 40), m.clear), -Math.PI / 2), 0, -.012, 0)) : null;
    const root = group(cloth), handle = point(root);
    if (rail) root.add(at(rail, 0, .11, 0));
    if (basin) root.add(at(basin, 0, -.14, -.02));
    const h = (o.height ?? .2) / 2;
    return {root, handle, grip:'pinch', at:[.32, -.12], set(k, time) {
      const s = smooth(k), move = o.move;
      cloth.position.set(0, 0, 0);
      cloth.rotation.set(0, -.15, 0);
      cloth.scale.set(1, 1, 1);
      if (move === 'wash') {
        cloth.position.y = -.035 + .045 * Math.abs(Math.sin(k * Math.PI * 4));
        cloth.userData.fold(.022, k * 25, .5);
      } else if (move === 'hang') {
        cloth.position.y = -.06 + .07 * s;
        cloth.scale.y = .25 + .75 * s;
        cloth.userData.fold(.014, time, .1 * (1 - s));
      } else if (move === 'wrap') {
        cloth.scale.x = 1 - .45 * s;
        cloth.userData.fold(.012 + .03 * s, k * 6, s);
      } else { // unfolds as it is taken
        cloth.position.y = -.04 + .06 * s;
        cloth.scale.x = .4 + .6 * s;
        cloth.userData.fold(.016, k * 4, 1 - s);
      }
      handle.position.set(cloth.scale.x * .06, cloth.position.y + h * cloth.scale.y - .006, .014);
    }};
  },
  coat(m, o) {
    const colour = m.fabric(o.color ?? 0xb07a24, .45);
    const flap = drape(colour, .2, .26), over = drape(colour, .12, .26);
    flap.userData.fold(.01);
    over.userData.fold(.007, 2);
    const button = group(turn(cyl(m.black, .017, .017, .008), Math.PI / 2), turn(ring(m.brass, .011, .0025), 0, 0, 0));
    const hole = at(box(m.black, .006, .034, .002), -.028, .02, .016);
    const glow = at(ball(m.ember, .024, 1, 1.4, .5), -.03, -.04, .012);
    const root = group(flap, glow, at(over, .09, 0, .02), hole, button), handle = point(root);
    return {root, handle, grip:'pinch', at:[.3, -.2], set(k) {
      const s = smooth(k);
      over.position.x = .11 - .07 * s;
      hole.position.x = .03 - .07 * s + .0;
      glow.visible = Boolean(o.glow) && k < .75;
      glow.scale.set(1 - s * .6, 1.4 - s * .6, .5);
      button.position.set(-.04 + .03 * (1 - s), .02, .036 - .006 * s);
      button.rotation.z = s * .9;
      handle.position.set(button.position.x + .012, button.position.y, button.position.z + .006);
    }};
  },
  glove(m) {
    const wool = m.wool;
    const hand = group(box(wool, .075, .085, .026), at(box(m.white, .077, .022, .028), 0, -.052, 0));
    for (let i = 0; i < 4; i++) hand.add(at(mesh(new T.CapsuleGeometry(.0085, .044 - Math.abs(i - 1.5) * .006, 4, 10), wool), -.027 + i * .018, .066 - Math.abs(i - 1.5) * .003, 0));
    hand.add(at(turn(mesh(new T.CapsuleGeometry(.01, .032, 4, 10), wool), 0, 0, -.8), .044, .012, .003));
    hand.add(at(ball(m.white, .009, 1.3, 1, .5), 0, .006, .015), at(ball(m.white, .006, 1, 1, .5), .014, .016, .015)); // a little bird
    const root = group(hand), handle = point(hand, .01, -.045, .016);
    return {root, handle, grip:'pinch', at:[.34, -.14], set(k) {
      const s = smooth(k);
      hand.position.set(0, -.06 + .08 * s, .02 * s);
      hand.rotation.set(0, Math.sin(k * 5) * .25, .5 * (1 - s));
    }};
  },
  sandals(m) {
    const one = x => {
      const sole = box(m.blueLeather, .062, .012, .12, .0058);
      const strap = turn(at(ring(m.blueLeather, .027, .0055, Math.PI), 0, .006, -.012), 0, 0, 0);
      const back = turn(at(ring(m.blueLeather, .024, .0045, Math.PI), 0, .006, .042), 0, 0, 0);
      return at(group(sole, strap, back, at(ball(m.brass, .0045), .015, .03, -.01)), x, 0, 0);
    };
    const pair = group(one(-.04), one(.04)), root = group(pair), handle = point(pair, .045, .03, -.012);
    pair.rotation.x = .75;
    return {root, handle, grip:'pinch', at:[.34, -.18], set(k) {
      const s = smooth(k);
      pair.position.set(0, -.07 + .1 * s, .02 * s);
      pair.rotation.set(.75 - .2 * s, Math.sin(k * 4) * .12, 0);
    }};
  },
  socks(m) {
    const one = x => at(group(tube(m.ash, [[0, .08, 0], [0, .02, 0], [0, -.025, .004], [.025, -.048, .008], [.062, -.05, .01]], .019, 24),
      at(turn(ring(m.wool, .019, .004), Math.PI / 2), 0, .078, 0), at(ball(m.ash, .019), .062, -.05, .01)), x, 0, 0);
    const a = one(-.02), b = turn(one(.025), 0, .2, -.15);
    b.position.z = -.03;
    const root = group(a, b), handle = point(root, -.005, .07, .022);
    return {root, handle, grip:'pinch', at:[.32, -.14], set(k) {
      const s = smooth(k);
      root.position.set(-.1 * s, -.04 + .06 * s, -.05 * s);
      root.rotation.z = .25 - .25 * s;
    }};
  },
  coins(m, o) {
    const coins = Array.from({length:o.count ?? 5}, (_, i) => {
      const c = group(cyl(m.brass, .019, .019, .004, 24), turn(at(ring(m.brass, .013, .0012), 0, .0022, 0), Math.PI / 2));
      c.userData.rest = V(-.045 + (i % 3) * .042 + (i > 2 ? .02 : 0), -.035 + Math.floor(i / 3) * .006, (i % 2) * .012);
      return c;
    });
    const tray = at(cyl(m.wood, .1, .09, .012, 36), 0, -.046, 0);
    const root = group(tray, ...coins), handle = point(root);
    return {root, handle, grip:'pinch', at:[.32, -.22], tilt:[.65, 0, 0], set(k) {
      coins.forEach((c, i) => {
        const fall = clamp(k * (coins.length + 1) - i);
        c.visible = i === 0 || fall > 0;
        c.position.copy(c.userData.rest).y += .09 * (1 - fall * fall);
        c.rotation.z = (1 - fall) * 1.3;
      });
      const next = coins[Math.min(coins.length - 1, Math.floor(k * (coins.length + 1)))];
      handle.position.copy(next.position).add(V(.012, .016, .006));
    }};
  },
  fruit(m, o, lib) {
    const kind = o.of ?? 'pear';
    let body;
    if (kind === 'apple') {
      body = lib.models.food_apple_01.clone(true);
      body.scale.setScalar(.95);
      body.position.y = -.042;
    } else if (kind === 'orange') body = ball(m.orange, .042);
    else {
      body = lathe(m.pear, [[0, -.052], [.022, -.05], [.04, -.034], [.043, -.014], [.033, .012], [.022, .034], [.017, .048], [0, .058]]);
      if (kind === 'quince') body.scale.set(1.15, .9, 1.15);
    }
    const stalk = turn(at(cyl(m.wood, .0022, .003, .028, 6), .004, kind === 'orange' ? .048 : .066, 0), 0, 0, -.3);
    const leaf = turn(at(ball(m.leaf, .022, 1, .12, .55), .024, kind === 'orange' ? .052 : .068, 0), .2, 0, .45);
    const all = group(body, stalk, leaf), root = group(all), handle = point(all, .012, -.012, .038);
    return {root, handle, grip:'cup', at:[.36, -.2], set(k) {
      const s = smooth(k);
      if (o.move === 'give') all.position.set(-.12 * s, .02 * s, -.09 * s);
      else all.position.set(0, -.05 + .07 * s, .02 * s);
      all.rotation.set(0, k * 1.6, .06 * Math.sin(k * 5));
    }};
  },
  bread(m) {
    const half = side => {
      const h = group(mesh(new T.SphereGeometry(.05, 24, 16, 0, Math.PI), m.bread), mesh(new T.CircleGeometry(.05, 24), m.crumb));
      h.children[0].rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      h.children[1].rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      h.scale.set(1.25, .75, .85);
      return h;
    };
    const left = half(-1), right = half(1), root = group(left, right), handle = point(right, .038, 0, .03);
    return {root, handle, grip:'pinch', at:[.32, -.18], set(k) {
      const s = smooth(k);
      left.position.x = -.035 * s;
      right.position.x = .035 * s;
      left.rotation.y = .6 * s;
      right.rotation.y = -.6 * s;
    }};
  },
  plant(m, o) {
    const stem = tube(o.lily ? m.leaf : m.wood, [[0, -.11, 0], [.008, -.04, 0], [-.004, .02, 0], [.006, .075, 0]], o.lily ? .0045 : .0055, 24);
    const top = group();
    if (o.lily) for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2;
      top.add(turn(at(ball(m.silk, .03, .35, 1, .12), Math.cos(a) * .024, .075 + Math.sin(a) * .024, 0), 0, 0, a - Math.PI / 2));
    }
    if (o.lily) top.add(at(ball(m.pear, .012), 0, .075, .008));
    const leaves = group(...[[-.028, -.01, .9], [.03, .025, -.8], [-.022, .058, .5], [.018, .07, -.35]].map(([x, y, a]) =>
      turn(at(ball(m.leaf, .032, .5, 1, .12), x, y, 0), 0, .3, a)));
    const pot = o.tub ? lathe(m.wood, [[0, -.17], [.04, -.17], [.052, -.105], [.046, -.103], [0, -.11]]) : null;
    const root = group(stem, top, ...(o.lily ? [] : [leaves]), ...(pot ? [pot] : [])), handle = point(root, .006, -.055, .012);
    return {root, handle, grip:'pinch', at:[.36, -.14], set(k) {
      const s = smooth(k);
      root.position.y = -.06 + .09 * s;
      root.rotation.z = -.2 + .2 * s + Math.sin(k * 9) * .03 * (1 - k);
      if (o.lily) top.scale.setScalar(.75 + .25 * s);
    }};
  },
  crank(m) {
    const spin = group(at(box(m.iron, .11, .02, .018), .055, 0, 0), at(turn(cyl(m.wood, .014, .014, .07), Math.PI / 2), .11, 0, .045),
      turn(cyl(m.brass, .022, .022, .03), Math.PI / 2));
    const drum = group(at(turn(cyl(m.iron, .055, .055, .05, 32), Math.PI / 2), 0, 0, -.045), at(ring(m.hemp, .045, .008), 0, 0, -.015));
    const root = group(drum, spin), handle = point(spin, .11, 0, .05);
    return {root, handle, grip:'fist', at:[.3, -.22], tilt:[-.1, -.35, 0], set(k) { spin.rotation.z = .5 - smooth(k) * Math.PI * 3; }};
  },
  oar(m) {
    const oar = group(cyl(m.wood, .012, .012, .46), at(box(m.wood, .07, .15, .012), 0, -.29, 0), at(cyl(m.wood, .016, .016, .075), 0, .235, 0));
    const pivot = group(at(oar, 0, -.11, 0)), root = group(pivot), handle = point(oar, 0, .23, .016);
    return {root, handle, grip:'fist', at:[.38, -.14], set(k) {
      const stroke = Math.sin(k * Math.PI * 4);
      pivot.rotation.set(.35 * stroke, 0, .6 + .3 * Math.cos(k * Math.PI * 4));
    }};
  },
  eye(m) {
    const eye = group(ball(m.jade, .036, 1, 1, .7), at(ball(m.black, .014, 1, 1, .5), 0, 0, .023), turn(ring(m.brass, .042, .008), 0, 0, 0));
    const door = group(box(m.wood, .2, .26, .03), at(turn(ring(m.iron, .046, .011), 0, 0, 0), 0, .02, .017), at(cyl(m.black, .042, .042, .004), 0, .02, .016));
    door.children[2].rotation.x = Math.PI / 2;
    door.position.z = -.05;
    const root = group(door, eye), handle = point(eye, .03, -.022, .02);
    return {root, handle, grip:'pinch', at:[.32, -.14], tilt:[0, -.3, 0], set(k) {
      const s = smooth(k * 1.1);
      eye.position.set(.07 * (1 - s), .02 - .06 * (1 - s), .09 * (1 - s) - .025);
      eye.rotation.y = (1 - s) * .8;
    }};
  },
  sieve(m) {
    const rim = turn(ring(m.wood, .1, .014), Math.PI / 2);
    const mesh2 = group();
    for (let i = -4; i <= 4; i++) {
      const half = Math.sqrt(.01 - (i * .02) ** 2);
      mesh2.add(at(box(m.iron, half * 2, .002, .002), 0, -.006, i * .02), at(box(m.iron, .002, .002, half * 2), i * .02, -.006, 0));
    }
    const grit = group(...Array.from({length:22}, (_, i) => at(ball(i % 5 ? m.ash : m.brass, .006 + (i % 3) * .002),
      Math.cos(i * 2.4) * .015 * Math.sqrt(i), .004, Math.sin(i * 2.4) * .015 * Math.sqrt(i))));
    const body = group(rim, mesh2, grit), root = group(body), handle = point(body, .103, .006, .02);
    return {root, handle, grip:'grip', at:[.28, -.26], tilt:[.6, 0, 0], set(k) {
      const shake = Math.sin(k * Math.PI * 12);
      body.position.x = .03 * shake * (1 - k * .5);
      body.rotation.y = .2 * shake;
      grit.children.forEach((g, i) => { g.visible = i % 5 === 0 || i / 22 > k * .85; });
    }};
  },
  broom(m) {
    const broom = group(cyl(m.wood, .01, .01, .5), at(box(m.wood, .12, .03, .035), 0, -.26, 0),
      ...Array.from({length:11}, (_, i) => turn(at(cyl(m.hemp, .006, .003, .08, 5), -.05 + i * .01, -.31, 0), 0, 0, (i - 5) * .035)));
    const pivot = group(at(broom, 0, -.06, 0)), root = group(pivot), handle = point(broom, 0, .06, .014);
    return {root, handle, grip:'fist', at:[.34, -.04], set(k) { pivot.rotation.z = -.25 + .4 * Math.sin(k * Math.PI * 5); }};
  },
  chain(m) {
    const links = group(...Array.from({length:11}, (_, i) => {
      const link = ring(m.iron, .026, .008);
      link.scale.set(.72, 1.15, 1);
      link.rotation.y = i % 2 ? Math.PI / 2 : 0;
      link.position.set(0, .2 - i * .044, 0);
      return link;
    }));
    const root = group(at(links, 0, 0, 0)), handle = point(links, .004, -.02, .024);
    links.rotation.z = 1.05;
    return {root, handle, grip:'fist', at:[.3, -.12], set(k) {
      const s = smooth(k);
      links.position.set(.06 * s, -.05 * s, .05 * s);
      links.rotation.z = 1.05 - .3 * s;
    }};
  },
  net(m) {
    const net = group();
    for (let i = 0; i <= 8; i++) net.add(tube(m.hemp, [[-.11 + i * .0275, .09, 0], [-.11 + i * .0275 + .01, 0, .018], [-.11 + i * .0275, -.09, 0]], .0022, 12));
    for (let i = 0; i <= 6; i++) net.add(tube(m.hemp, [[-.11, .09 - i * .03, 0], [0, .08 - i * .03, .02], [.11, .09 - i * .03, 0]], .0022, 16));
    const tear = at(ball(m.black, .026, 1, .7, .2), .02, 0, .012);
    const patch = group(turn(cyl(m.hemp, .0028, .0028, .055, 6), 0, 0, .8), turn(cyl(m.hemp, .0028, .0028, .055, 6), 0, 0, -.8));
    patch.position.set(.02, 0, .022);
    const needle = turn(cyl(m.brass, .0035, .001, .07, 8), 0, 0, -1);
    const root = group(net, tear, patch, needle), handle = point(root);
    return {root, handle, grip:'pinch', at:[.3, -.14], set(k) {
      tear.scale.set(Math.max(.01, 1 - k), .7 * Math.max(.01, 1 - k), .2);
      patch.scale.setScalar(Math.max(.01, smooth(k)));
      needle.position.set(.035 + .02 * Math.sin(k * 25), .008 * Math.cos(k * 25), .03);
      handle.position.copy(needle.position).add(V(.03, .018, .006));
    }};
  },
  spoon(m, o, lib) {
    const spoon = lib.models.wooden_spoon.clone(true);
    spoon.scale.setScalar(.6);
    spoon.rotation.set(Math.PI / 2, 0, 0);
    const metal = group(at(ball(m.steel, .022, 1, 1.4, .35), 0, -.055, 0), at(cyl(m.steel, .004, .006, .11), 0, .02, 0));
    const body = group(metal), root = group(body), handle = point(body, 0, .06, .01);
    const lock = o.lock ? group(box(m.iron, .11, .13, .025), at(turn(ring(m.brass, .019, .006), 0, 0, 0), 0, 0, .015)) : null;
    if (lock) { lock.position.set(-.035, -.085, -.03); root.add(lock); }
    return {root, handle, grip:'pinch', at:[.34, -.1], set(k) {
      if (o.move === 'drop') {
        const fall = Math.max(0, k - .15);
        body.position.set(-.04 * fall, -.45 * fall * fall, 0);
        body.rotation.z = -.35 - 3 * fall;
        handle.position.set(0, .06, .01);
      } else {
        body.rotation.z = -.55 + .28 * Math.abs(Math.sin(k * Math.PI * 5));
      }
    }, loose:o.move === 'drop'};
  },
  parcel(m, o) {
    const wrap = box(m.plain(o.color ?? 0xbfae8a, .9), .13, .08, .06, .02);
    const string = group(box(m.hemp, .134, .006, .064), box(m.hemp, .006, .084, .064));
    const body = group(wrap, string), root = group(body), handle = point(body, .045, -.01, .036);
    return {root, handle, grip:'cup', at:[.34, -.2], set(k) {
      const s = smooth(k);
      body.position.set(-.07 * (1 - s), .045 * (1 - s), -.12 * (1 - s));
      body.rotation.y = .5 * (1 - s) - .25;
    }};
  },
  printer(m) {
    const body = group(box(m.iron, .17, .09, .12, .02), at(box(m.black, .12, .006, .03), 0, .047, .01), at(box(m.brass, .05, .016, .004), 0, -.01, .062),
      at(turn(mesh(new T.PlaneGeometry(.085, .09), m.white), -.12), 0, .085, .012));
    const root = group(body), handle = point(body, .08, -.01, .055);
    return {root, handle, grip:'grip', at:[.3, -.18], loose:true, set(k) {
      const fall = Math.max(0, k - .3) / .7;
      body.position.set(-.05 * smooth(k * 2), .03 * smooth(k * 3) - .5 * fall * fall, 0);
      body.rotation.z = .3 * fall + .06 * Math.sin(k * 20) * (1 - fall);
      handle.position.set(.08, -.01, .055);
    }};
  },
  hooks(m) {
    const board = box(m.wood, .3, .09, .022);
    const hooks = Array.from({length:7}, (_, i) => {
      const hook = group(at(cyl(m.brass, .0035, .0035, .025), 0, -.012, 0), turn(at(ring(m.brass, .011, .0035, Math.PI * 1.4), 0, -.033, 0), 0, 0, Math.PI * .8),
        at(cyl(m.ash, .013, .013, .004), 0, -.062, 0));
      hook.children[2].rotation.x = Math.PI / 2;
      hook.position.set(-.12 + i * .04, 0, .018);
      return hook;
    });
    const root = group(board, ...hooks), handle = point(root);
    return {root, handle, grip:'point', at:[.28, -.1], set(k) {
      const i = Math.min(6, Math.floor(k * 7));
      hooks.forEach((h, n) => { h.rotation.z = n <= i ? Math.sin((k * 7 - n) * 5) * .25 * Math.max(0, 1 - (k * 7 - n) / 3) : 0; });
      handle.position.set(-.12 + i * .04, -.045, .034);
    }};
  },
};

export const KINDS = [...Object.keys(make), 'clasp'];

/**
 * Everything a set needs before an action can start: the scans, and one of every material drawn in the
 * set's own light so the shaders exist. Returns thing(kind, options).
 */
export async function createThings({renderer, quality, scene}) {
  const kit = createKit(renderer, quality);
  const lib = {kit, quality, models:await kit.models(MODELS)};
  const m = materials();
  const swatch = new T.Group();
  swatch.name = 'swatch';
  swatch.visible = false;
  swatch.position.y = -50;
  const dot = new T.PlaneGeometry(.01, .01);
  for (const material of Object.values(m)) if (material?.isMaterial) swatch.add(new T.Mesh(dot, material));
  for (const model of Object.values(lib.models)) swatch.add(model.clone(true));
  swatch.add(paper(kit, {}).sheet, paper(kit, {glass:true}).sheet, lantern(quality));
  scene.add(swatch);
  const made = new Map();
  return {
    swatch,
    /** The thing for this action, built the first time it is asked for. */
    thing(kind, options = {}) {
      const key = kind + JSON.stringify(options);
      // the eye places `holder`; the thing moves its own root inside it
      if (!made.has(key)) {
        const thing = make[kind](m, options, lib);
        made.set(key, {...thing, holder:group(thing.root)});
      }
      return made.get(key);
    },
  };
}
