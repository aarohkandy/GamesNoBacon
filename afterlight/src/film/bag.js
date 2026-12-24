// The night bag: a postwoman's satchel of waxed canvas and leather, open on a trestle table and half packed,
// and round it the things that can be taken, each in its own ring of light. Metres; the table top is y = 0
// and the front (the reader's side) is +z. Everything either rests on the table or is in the bag.
// buildNightBag needs no page of its own: the canvases and pictures are handed in, so a test can build it.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { write } from './lettering.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const TAU = Math.PI * 2;

export const BAG = {x:-.07, z:-.09, w:.4, d:.17, h:.205};
export const TABLE = {w:1.06, d:.6};
// Where each thing lies (x, z) and how long or wide it is: the test holds them to the table.
export const LAID = {
  key:{x:.34, z:.15, r:.06}, photo:{x:-.165, z:.16, r:.085}, letters:{x:.095, z:.165, r:.09}, lamp:{x:-.375, z:.02, r:.085},
};
/** What is written or printed on the things here, word for word. */
export const BAG_WORDS = {
  letters:[['Venn, Mara', '3 Low Bell'], ['Venn, Oda', '3 Low Bell'], ['A. Lin', '9 Low Bell'], ['H. Pike', '12 Low Bell'], ['J. Oke', '14 Low Bell']],
  card:['M. Venn', 'Round fourteen'],
  printed:['PORT OF BELLWEATHER', 'NIGHT POST', 'PAST DUE'],
  fob:['14'],
};

function noise(seed) {
  let n = seed * 16807 % 2147483647 || 1;
  return () => (n = n * 16807 % 2147483647) / 2147483647;
}

/** @param {{makeCanvas?:any, textures?:Record<string, any>, lantern?:any, table?:boolean, height?:number}} options */
export function buildNightBag({makeCanvas, textures = {}, lantern, table = true, height = .6}) {
  const group = new T.Group(), bag = new T.Group();
  group.name = 'night-bag';
  group.add(bag);
  const owned = [];
  const own = o => (owned.push(o), o);

  const paint = (w, h, draw) => {
    const c = makeCanvas(w, h);
    draw(c.getContext('2d'), w, h);
    const t = own(new T.CanvasTexture(c));
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  const std = (color, roughness, extra = {}) => own(new T.MeshStandardMaterial({color, roughness, metalness:0, ...extra}));
  const mesh = (geometry, material, x = 0, y = 0, z = 0, into = bag) => {
    own(geometry);
    const m = new T.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    into.add(m);
    return m;
  };
  // cloth and hide: blotches of wear, a weave, and the darker patches where the rain has got in
  const stuff = (base, {weave = 0, wet = 26, seed = 5, grain = 1} = {}) => {
    const r = noise(seed);
    const spots = Array.from({length:wet}, () => [r() * 512, r() * 512, 6 + r() * r() * 46]);
    const map = paint(512, 512, g => {
      g.fillStyle = base;
      g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 2600 * grain; i++) {
        g.fillStyle = r() < .5 ? 'rgba(0,0,0,.09)' : 'rgba(255,232,190,.07)';
        const s = 1 + r() * r() * 9;
        g.fillRect(r() * 512, r() * 512, s, s * (.4 + r()));
      }
      if (weave) for (let i = 0; i < 512; i += 5) {
        g.fillStyle = `rgba(0,0,0,${weave * (.6 + r() * .6)})`;
        g.fillRect(i, 0, 2, 512);
        g.fillRect(0, i, 512, 2);
      }
      for (const [x, y, s] of spots) {
        g.fillStyle = 'rgba(8,10,8,.28)';
        g.beginPath(); g.ellipse(x, y, s, s * (.7 + r() * .7), r() * 3, 0, TAU); g.fill();
      }
    });
    const rough = paint(512, 512, g => {
      g.fillStyle = '#b4b4b4';
      g.fillRect(0, 0, 512, 512);
      for (const [x, y, s] of spots) { g.fillStyle = '#383838'; g.beginPath(); g.ellipse(x, y, s, s, 0, 0, TAU); g.fill(); }
    });
    rough.colorSpace = T.NoColorSpace;
    return own(new T.MeshStandardMaterial({map, roughnessMap:rough, roughness:1, metalness:0, side:T.DoubleSide}));
  };
  const canvasCloth = stuff('#57522f', {weave:.16, seed:5});
  const hide = stuff('#5e3a20', {wet:18, seed:9, grain:1.6});
  const lining = stuff('#b3a687', {weave:.07, wet:5, seed:13, grain:.5});
  const brass = std(0xb8904e, .32, {metalness:.9}), iron = std(0x8d857a, .42, {metalness:.85});
  const red = std(0xa81f12, .42), twine = std(0xcdb78a, .9);

  // ---- the table ----------------------------------------------------------------------------------
  const wood = std(textures.wood ? 0xa88a6a : 0x4a3322, .72, {map:textures.wood ?? null, normalMap:textures.woodNormal ?? null});
  if (table) {
    for (let i = 0; i < 4; i++) {
      const plank = mesh(new RoundedBoxGeometry(TABLE.w - (i % 2) * .012, .045, TABLE.d / 4 - .006, 2, .006), wood,
        (i % 2) * .004, -.0225, -TABLE.d / 2 + TABLE.d / 8 + i * TABLE.d / 4, group);
      const uv = plank.geometry.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 1.4 + i * .23, uv.getY(k) * .4 + i * .31);
    }
    const leg = Math.max(.05, height - .045);
    for (const x of [-.45, .45]) {
      for (const z of [-.23, .23]) mesh(new RoundedBoxGeometry(.055, leg, .055, 2, .008), wood, x, -.045 - leg / 2, z, group);
      mesh(new RoundedBoxGeometry(.035, .07, .46, 2, .006), wood, x, -.08, 0, group);
    }
    mesh(new RoundedBoxGeometry(.9, .06, .03, 2, .006), wood, 0, -.085, -.23, group);
  }

  // ---- the satchel ---------------------------------------------------------------------------------
  const {w, d, h} = BAG;
  const round = v => Math.sign(v) * Math.abs(v) ** .42;
  /** A point of the wall: a round the bag (0 = right, a quarter = front), t up it; `inset` for the inside. */
  const wall = (a, t, inset = 0, into = V()) => {
    const belly = Math.sin(Math.PI * Math.min(1, t * 1.15));
    const slack = 1 + .025 * Math.sin(a * 9 + t * 7) * Math.sin(t * 13 + a * 3);
    const x = (w / 2 * (.95 + .05 * belly) - inset) * slack * round(Math.cos(a));
    const z = (d / 2 * (.86 + .2 * belly - .1 * t) - inset) * slack * round(Math.sin(a));
    const sag = .016 * t * t * Math.max(0, Math.sin(a)) * (1 - .35 * Math.abs(Math.cos(a)));
    return into.set(BAG.x + x, .006 + t * (h - .006) - sag, BAG.z + z);
  };
  const shell = (inset, material) => {
    const around = 96, up = 20, g = new T.PlaneGeometry(1, 1, around, up), p = g.attributes.position, uv = g.attributes.uv, v = V();
    for (let i = 0; i < p.count; i++) {
      const a = uv.getX(i) * TAU, t = uv.getY(i);
      wall(a, t, inset, v);
      p.setXYZ(i, v.x, v.y, v.z);
      uv.setXY(i, uv.getX(i) * 3, t * .8);
    }
    g.computeVertexNormals();
    return mesh(g, material);
  };
  shell(0, canvasCloth);
  shell(.009, lining);
  mesh(new T.BoxGeometry(w * .9, .012, d * .8), canvasCloth, BAG.x, .008, BAG.z);
  const line = (points, radius, material, closed = false, into = bag) =>
    mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points, closed), Math.max(12, points.length * 3), radius, 8, closed), material, 0, 0, 0, into);
  const rim = t => Array.from({length:72}, (_, i) => wall(i / 72 * TAU, t, .0045));
  line(rim(1), .0085, hide, true);
  line(rim(.03), .0075, hide, true);
  for (const a of [.13, .87, 1.13, 1.87]) line(Array.from({length:10}, (_, i) => wall(a * Math.PI, i / 9, -.002)), .007, hide);
  const front = (x, y, out = 0) => { // a point on the front face, x across it from its middle
    const t = (y - .006) / (h - .006), a = Math.PI / 2 - Math.asin(Math.max(-1, Math.min(1, x / (w / 2))));
    return V(BAG.x + x, y, wall(a, t).z + out);
  };
  // the front pocket, with what the city once printed on it, mostly worn off
  const stencil = paint(1024, 420, (g, cw, ch) => {
    g.drawImage(canvasCloth.map.image, 0, 0, cw, ch);
    g.fillStyle = 'rgba(14,12,6,.3)';
    g.fillRect(0, 0, cw, ch);
    const r = noise(31);
    for (let i = 0; i < 70; i++) { // mud from the lane, mostly low down
      g.fillStyle = `rgba(20,14,6,${.08 + r() * .2})`;
      g.beginPath(); g.ellipse(r() * cw, ch - r() * r() * ch, 8 + r() * r() * 60, 5 + r() * 26, r() * 3, 0, TAU); g.fill();
    }
    g.strokeStyle = 'rgba(190,170,120,.28)';
    g.setLineDash?.([14, 10]);
    g.lineWidth = 4;
    g.strokeRect(22, 22, cw - 44, ch - 44);
    g.setLineDash?.([]);
    g.fillStyle = g.strokeStyle = 'rgba(196,176,128,.46)';
    g.textAlign = 'center';
    g.font = '700 118px Georgia, serif';
    g.fillText(BAG_WORDS.printed[1], cw / 2, 232, cw - 90);
    g.font = '600 48px Georgia, serif';
    g.fillText(BAG_WORDS.printed[0], cw / 2, 330, cw - 90);
    // a post horn
    g.lineWidth = 11;
    g.beginPath(); g.arc(cw / 2, 92, 34, 0, TAU); g.stroke();
    g.beginPath(); g.moveTo(cw / 2 + 34, 92); g.lineTo(cw / 2 + 140, 92); g.lineTo(cw / 2 + 180, 62); g.lineTo(cw / 2 + 180, 122); g.lineTo(cw / 2 + 140, 92); g.stroke();
    g.beginPath(); g.moveTo(cw / 2 - 34, 92); g.lineTo(cw / 2 - 150, 92); g.stroke();
  });
  const pocket = new T.PlaneGeometry(.27, .112, 20, 6), pp = pocket.attributes.position;
  for (let i = 0; i < pp.count; i++) {
    const x = pp.getX(i), y = pp.getY(i) + .082, q = front(x, y, .007 + .006 * (1 - (x / .135) ** 2));
    pp.setXYZ(i, q.x, q.y, q.z);
  }
  pocket.computeVertexNormals();
  mesh(pocket, std(0xcfcfcf, .82, {map:stencil, side:T.DoubleSide}));
  line([front(-.135, .14, .006), front(-.135, .03, .008), front(0, .026, .015), front(.135, .03, .008), front(.135, .14, .006)], .0045, hide);
  // two straps hang undone, their buckles below
  for (const x of [-.162, .162]) {
    const at = [front(x, h - .012, .008), front(x, .13, .012), front(x * 1.02, .075, .016), front(x * 1.04, .042, .022)];
    for (const dx of [-.008, 0, .008]) line(at.map(p => p.clone().add(V(dx, 0, 0))), .0045, hide);
    const b = front(x, .112, .022);
    mesh(new T.TorusGeometry(.017, .0035, 8, 4), brass, b.x, b.y, b.z).rotation.z = Math.PI / 4;
    mesh(new T.CylinderGeometry(.0022, .0022, .03, 6), brass, b.x, b.y, b.z + .002);
  }
  // the long strap, off the shoulder and lying where it fell
  for (const side of [-1, 1]) mesh(new T.TorusGeometry(.017, .0035, 8, 24), brass, BAG.x + side * (w / 2 + .004), h - .045, BAG.z).rotation.y = Math.PI / 2;
  const ringL = V(BAG.x - w / 2 - .006, h - .048, BAG.z), ringR = V(BAG.x + w / 2 + .008, h - .048, BAG.z);
  const strap = new T.CatmullRomCurve3(table
    ? [ringL, V(BAG.x - w / 2 - .05, .06, BAG.z - .05), V(-.22, .007, -.235), V(.04, .007, -.27), V(.27, .007, -.235), V(.44, .009, -.19), V(.54, .004, -.15),
      V(.568, -.11, -.125), V(.57, -.19, -.085), V(.565, -.1, -.045), V(.535, .012, -.028), V(.43, .007, -.03), V(.27, .007, -.085), V(BAG.x + w / 2 + .05, .035, BAG.z - .02), ringR]
    : [ringL, V(BAG.x - w / 2 - .06, .06, BAG.z - .03), V(-.3, .007, -.25), V(.05, .007, -.275), V(.2, .007, -.24), V(BAG.x + w / 2 + .04, .02, BAG.z - .07), ringR]);
  {
    const n = 160, width = .036, g = new T.BoxGeometry(1, 1, 1, 1, 1, n), p = g.attributes.position, c = V(), tan = V(), side = V();
    for (let i = 0; i < p.count; i++) {
      const u = p.getZ(i) + .5;
      strap.getPointAt(u, c);
      strap.getTangentAt(u, tan);
      side.crossVectors(tan, V(0, 1, 0)).normalize();
      if (!side.lengthSq()) side.set(1, 0, 0);
      const up = V().crossVectors(side, tan).normalize();
      c.addScaledVector(side, p.getX(i) * width).addScaledVector(up, p.getY(i) * .007);
      p.setXYZ(i, c.x, c.x < TABLE.w / 2 ? Math.max(.001, c.y) : c.y, c.z);
    }
    g.computeVertexNormals();
    mesh(g, hide, 0, 0, 0, table ? group : bag);
  }

  // ---- the flap, thrown back and standing: its lining towards us, torn ------------------------------
  const flap = new T.Group();
  flap.position.set(BAG.x, h, BAG.z - d / 2 * .8);
  flap.rotation.x = -.16;
  bag.add(flap);
  const leaf = (width, tall, material, z, grow = 0) => {
    const g = new T.PlaneGeometry(width, tall, 24, 12), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / width * 2, v = p.getY(i) / tall + .5;
      // the corners are cut round and the leather has taken a curve
      const x = p.getX(i) * (1 - .14 * Math.max(0, v - .6) ** 2 * 6 * Math.abs(u) ** 3);
      const y = v * tall - grow - Math.max(0, v - .7) * Math.abs(u) ** 4 * .05;
      p.setXYZ(i, x, y, z - .018 * v * v + .004 * Math.sin(u * 5 + v * 3));
    }
    g.computeVertexNormals();
    return mesh(g, material, 0, 0, 0, flap);
  };
  leaf(w * .99, .165, hide, -.006, .004);
  leaf(w * .9, .146, lining, .002);
  line([V(-w * .49, 0, 0), V(-w * .495, .09, -.008), V(-w * .43, .152, -.02), V(0, .163, -.022), V(w * .43, .152, -.02), V(w * .495, .09, -.008), V(w * .49, 0, 0)], .0055, hide, false, flap);
  // her name in its little window
  const card = paint(1024, 420, (g, cw, ch) => {
    g.fillStyle = '#e8ddc0';
    g.fillRect(0, 0, cw, ch);
    write(g, BAG_WORDS.card[0], cw / 2, 190, 140, {align:'center', max:cw - 90, seed:5, weight:.1});
    write(g, BAG_WORDS.card[1], cw / 2, 350, 84, {align:'center', max:cw - 90, seed:8, color:'#3b3428', weight:.1});
  });
  mesh(new T.PlaneGeometry(.118, .048), std(0xffffff, .7, {map:card}), .098, .09, .004, flap);
  for (const [fw, fh, x, y] of [[.128, .006, 0, .027], [.128, .006, 0, -.027], [.006, .06, -.062, 0], [.006, .06, .062, 0]])
    mesh(new T.BoxGeometry(fw, fh, .004), brass, .098 + x, .09 + y, .005, flap);
  // the tear in the lining, the red book in it, and her pencil through the loop over it
  const dark = std(0x140f0a, 1);
  const torn = (points, material, z) => mesh(new T.ShapeGeometry(new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)))), material, 0, 0, z, flap);
  torn([[-.155, .03], [-.12, .104], [-.094, .085], [-.064, .112], [-.02, .093], [-.006, .034], [-.05, .045], [-.085, .022]], dark, .0035);
  const book = new T.Group();
  book.position.set(-.082, .074, .0075);
  book.rotation.z = .2;
  flap.add(book);
  mesh(new RoundedBoxGeometry(.078, .1, .009, 2, .003), std(0x8c2016, .55, {emissive:0x200503}), 0, 0, 0, book);
  mesh(new T.BoxGeometry(.07, .004, .0095), std(0xe4d9bd, .9), 0, .049, 0, book);
  mesh(new T.BoxGeometry(.007, .1, .0096), std(0x2c120b, .6), .022, 0, 0, book);
  // the flap of lining that hid it, hanging by its stitches
  torn([[-.16, .018], [-.15, .055], [-.112, .045], [-.08, .06], [-.045, .048], [-.004, .058], [0, .014], [-.07, .006]], lining, .0145);
  const pencil = new T.Group();
  pencil.position.set(-.075, .086, .022);
  pencil.rotation.z = Math.PI / 2 - .3;
  flap.add(pencil);
  const stick = mesh(new T.CylinderGeometry(.0078, .0078, .15, 6), red, 0, 0, 0, pencil);
  stick.scale.z = .62; // shaved flat so it would not roll
  mesh(new T.ConeGeometry(.0078, .022, 6), std(0xd9b072, .7), 0, -.086, 0, pencil).rotation.x = Math.PI;
  mesh(new T.ConeGeometry(.0026, .0075, 6), dark, 0, -.0945, 0, pencil).rotation.x = Math.PI;
  mesh(new T.BoxGeometry(.02, .018, .016), hide, 0, .028, -.001, pencil);

  // ---- letters standing in the bag, half of it still empty -------------------------------------------
  const envelope = (cw, ch, /** @type {string[]} */ [name, street], seed, due) => paint(cw, ch, g => {
    g.fillStyle = ['#e6dcc2', '#d9ceb0', '#ece3cd', '#cfc3a4', '#e0d4b6'][seed % 5];
    g.fillRect(0, 0, cw, ch);
    const r = noise(seed + 2);
    for (let i = 0; i < 900; i++) { g.fillStyle = 'rgba(90,70,35,.1)'; g.fillRect(r() * cw, r() * ch, 1 + r() * 4, 1 + r() * 3); }
    write(g, name, cw * .09, ch * .43, ch * .19, {seed, max:cw * .7, weight:.1});
    write(g, street, cw * .17, ch * .73, ch * .16, {seed:seed + 7, max:cw * .72, weight:.1});
    g.strokeStyle = '#7c3a2c'; g.lineWidth = 6; g.strokeRect(cw * .82, ch * .08, cw * .12, ch * .26);
    g.beginPath(); g.arc(cw * .8, ch * .26, ch * .12, 0, TAU); g.stroke();
    if (due) {
      g.save(); g.translate(cw * .7, ch * .86); g.rotate(-.09);
      g.fillStyle = g.strokeStyle = '#a0261b'; g.lineWidth = 7; g.textAlign = 'center';
      g.font = `900 ${Math.round(ch * .13)}px Georgia, serif`;
      g.fillText(BAG_WORDS.printed[2], 0, ch * .02);
      g.strokeRect(-cw * .19, -ch * .12, cw * .38, ch * .18);
      g.restore();
    }
  });
  const post = (map, ew, eh, into) => {
    const side = std(0xcabd9c, .9), face = std(0xffffff, .85, {map, emissiveMap:map, emissive:0x2a2620});
    return mesh(new T.BoxGeometry(ew, eh, .0035), [side, side, side, side, face, side], 0, 0, 0, into);
  };
  BAG_WORDS.letters.slice(1).forEach((words, i) => {
    const e = post(envelope(1024, 660, words, i + 1, false), .145, .14, bag);
    e.position.set(BAG.x - .082 + i * .014, .155 + i * .004, BAG.z - .048 + i * .026);
    e.rotation.set(-.08 + i * .02, .02 * (i - 1), .09 - i * .055);
  });

  // ---- on the table ---------------------------------------------------------------------------------
  const place = (name) => {
    const g = new T.Group();
    g.position.set(LAID[name].x, 0, LAID[name].z);
    g.name = 'laid-' + name;
    group.add(g);
    return g;
  };
  // the letters she is about to deliver, tied
  const bundle = place('letters');
  bundle.rotation.y = -.34;
  for (let i = 0; i < 3; i++) {
    const e = post(envelope(1024, 660, BAG_WORDS.letters[i === 2 ? 0 : 4 - i], 11 + i, i === 2), .165, .106, bundle);
    e.rotation.set(-Math.PI / 2, 0, [-.3, .24, -.04][i]);
    e.position.set([.034, -.03, 0][i], .002 + i * .0042, [-.026, .012, 0][i]);
  }
  mesh(new T.BoxGeometry(.0035, .0016, .11), twine, -.064, .0128, 0, bundle);
  mesh(new T.TorusGeometry(.007, .0013, 6, 16), twine, -.064, .0135, .02, bundle).rotation.x = Math.PI / 2;
  // the photograph, a little lifted at one corner
  const picture = textures.photo ?? paint(1600, 1156, (g, cw, ch) => { g.fillStyle = '#8f8674'; g.fillRect(0, 0, cw, ch); });
  const photo = place('photo');
  photo.rotation.y = .21;
  const print = new T.PlaneGeometry(.17, .123, 12, 9), at = print.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const u = at.getX(i) / .17 + .5, v = at.getY(i) / .123 + .5;
    at.setZ(i, .012 * Math.max(0, u + v - 1.45) ** 1.5 + .0012 * Math.sin(u * 4 + v * 2));
  }
  print.rotateX(-Math.PI / 2);
  print.computeVertexNormals();
  mesh(print, std(0xffffff, .42, {map:picture, emissiveMap:picture, emissive:0x3a3630, side:T.DoubleSide}), 0, .0028, 0, photo);
  // her post key on its brass fob
  const key = place('key');
  key.rotation.y = .82;
  const flat = m => { m.rotation.x = -Math.PI / 2; return m; };
  flat(mesh(new T.TorusGeometry(.021, .0058, 10, 28), iron, -.034, .007, 0, key));
  mesh(new T.CylinderGeometry(.0056, .0056, .078, 12), iron, .024, .007, 0, key).rotation.z = Math.PI / 2;
  mesh(new T.CylinderGeometry(.009, .009, .008, 12), iron, -.008, .009, 0, key).rotation.z = Math.PI / 2;
  mesh(new T.BoxGeometry(.011, .006, .026), iron, .056, .006, .014, key);
  mesh(new T.BoxGeometry(.008, .006, .017), iron, .039, .006, .01, key);
  const fob = paint(256, 256, g => {
    g.fillStyle = '#b8904e'; g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#2a1a08'; g.textAlign = 'center'; g.font = '900 136px Georgia, serif';
    g.fillText(BAG_WORDS.fob[0], 128, 176);
  });
  mesh(new T.CylinderGeometry(.024, .024, .005, 32), [brass, std(0xffffff, .4, {map:fob, metalness:.4}), brass], -.052, .0028, .045, key).rotation.y = .2;
  line([V(-.052, .006, .028), V(-.066, .008, .012), V(-.052, .009, .004), V(-.04, .008, .012)], .0022, twine, false, key);
  // the last lantern
  const lamp = place('lamp');
  if (lantern) {
    lantern.group.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(lantern.group), size = box.getSize(V());
    const scale = .3 / size.y;
    lantern.group.scale.setScalar(scale);
    lantern.group.position.set(0, -box.min.y * scale, 0);
    lamp.add(lantern.group);
  }

  // ---- a ring of light under everything that can be taken; the two that are a choice burn brighter ----
  const halo = paint(256, 256, g => {
    const r = g.createRadialGradient(128, 128, 20, 128, 128, 128);
    r.addColorStop(0, 'rgba(255,214,150,.10)');
    r.addColorStop(.64, 'rgba(255,200,120,.22)');
    r.addColorStop(.74, 'rgba(255,226,170,1)');
    r.addColorStop(.82, 'rgba(255,196,110,.3)');
    r.addColorStop(1, 'rgba(255,170,80,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 256, 256);
  });
  const rings = [];
  const ringAt = (radius, into, chosen, flatRing = true) => {
    const m = own(new T.MeshBasicMaterial({map:halo, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
      opacity:chosen ? .8 : .34, toneMapped:false}));
    const r = mesh(new T.PlaneGeometry(radius * 2, radius * 2), m, 0, 0, 0, into);
    r.castShadow = r.receiveShadow = false;
    r.renderOrder = 2;
    if (flatRing) { r.rotation.x = -Math.PI / 2; r.position.y = .0015; }
    rings.push({mesh:r, chosen, base:m.opacity});
    return r;
  };
  for (const [name, at] of [['key', key], ['photo', photo], ['letters', bundle]]) ringAt(LAID[name].r * 1.35, at, false);
  ringAt(LAID.lamp.r * 1.5, lamp, true);
  const bookRing = ringAt(.1, flap, true, false);
  bookRing.position.set(-.078, .075, .0165);

  const marks = {
    pencil:() => pencil.getWorldPosition(V()),
    key:() => group.localToWorld(V(LAID.key.x, .012, LAID.key.z)),
    photo:() => group.localToWorld(V(LAID.photo.x, .012, LAID.photo.z)),
    letters:() => group.localToWorld(V(LAID.letters.x, .02, LAID.letters.z)),
    lamp:() => group.localToWorld(V(LAID.lamp.x, .2, LAID.lamp.z)),
    lantern:() => group.localToWorld(V(LAID.lamp.x, .16, LAID.lamp.z)),
    view:() => group.localToWorld(V(-.02, .085, .035)),
  };

  // ---- what is taken goes into the bag --------------------------------------------------------------
  let taking = null;
  const home = {book:book.position.clone(), lamp:V(LAID.lamp.x, 0, LAID.lamp.z)};
  const ease = k => { const t = Math.min(1, Math.max(0, k)); return t * t * (3 - 2 * t); };
  return {
    group, bag, rings, items:{pencil, book, lamp, key, photo, bundle, flap},
    mark(name, target) { return target.copy(marks[name]()); },
    /** Every frame. lit: the reader is choosing, so the rings are up. what: 'seam' = the book comes out of the
     *  lining and goes into the bag, 'brass' = the lantern goes in, nothing = everything back in its place. */
    update(time, lit = false, what = '') {
      // the rings only fade: nothing is hidden or shown, so nothing compiles in the middle of a picture
      for (const r of rings) r.mesh.material.opacity = lit && !what ? r.base * (r.chosen ? .82 + .18 * Math.sin(time * 2.6) : 1) : 0;
      if ((taking?.what ?? '') !== what) {
        taking = what ? {what, at:null} : null;
        book.position.copy(home.book); book.rotation.set(0, 0, .2); lamp.position.copy(home.lamp);
      }
      if (!taking) return;
      taking.at ??= time;
      const t = time - taking.at, up = ease(t / .45), over = ease((t - .4) / .4), down = ease((t - .8) / .4);
      if (taking.what === 'brass') {
        const x = BAG.x + .09, z = BAG.z + .005;
        lamp.position.set(T.MathUtils.lerp(home.lamp.x, x, over), up * (h + .05) - down * (h + .02), T.MathUtils.lerp(home.lamp.z, z, over));
      } else {
        // out of the tear toward us, then down into the open half of the bag
        book.position.set(home.book.x + over * .17, home.book.y + up * .06 - down * .22, home.book.z + up * .11);
        book.rotation.set(0, up * .4, .2 - over * .5);
      }
    },
    dispose() { owned.forEach(o => o.dispose()); lantern?.dispose?.(); },
  };
}
