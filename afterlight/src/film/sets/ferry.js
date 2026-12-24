// The Quince. Local frame: bow along +X, main deck at y = 0, waterline at y = -1.4.
import * as T from 'three';
import { box, cyl, tube, rod, pierced, windowUnit, lantern, canvasTexture, rng, V } from './lib.js';

export const FERRY_MODELS = ['lifebuoy', 'old_tyre', 'planter_pot_clay', 'wooden_crate_02', 'Barrel_01', 'wooden_bucket_01'];

export function halfBeam(x) {
  if (x > 4) return 2.8 * Math.sqrt(Math.max(0, 1 - ((x - 4) / 5.5) ** 2));
  if (x < -6.6) return 2.8 * Math.sqrt(Math.max(.2, 1 - ((-6.6 - x) / 2.6) ** 2));
  return 2.8;
}

const STATIONS = [];
for (let x = -9; x <= 4; x += 1.3) STATIONS.push(x);
for (const x of [4.9, 5.8, 6.7, 7.4, 8, 8.5, 8.9, 9.2, 9.4, 9.5]) STATIONS.push(x);

// One strake of the hull: the band between two heights, lofted around the outline.
function strake(y0, w0, y1, w1, rake0 = 1, rake1 = 1) {
  const ring = (y, w, rake) => {
    const bend = x => (x > 4 ? 4 + (x - 4) * rake : x);
    const side = STATIONS.map(x => [bend(x), y, halfBeam(x) * w]);
    return side.concat(side.slice().reverse().map(([x, , z]) => [x, y, -z]));
  };
  const a = ring(y0, w0, rake0), b = ring(y1, w1, rake1);
  const position = [];
  for (let i = 0; i < a.length; i++) {
    const j = (i + 1) % a.length;
    position.push(...a[i], ...a[j], ...b[j], ...a[i], ...b[j], ...b[i]);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.computeVertexNormals();
  return g;
}

export function outline(y, inset = 0, from = -9, to = 9.5) {
  const xs = STATIONS.filter(x => x > from && x < to);
  xs.unshift(from);
  xs.push(to);
  return xs.map(x => [x, y, Math.max(.05, halfBeam(x) - inset)]);
}

export function buildFerry(kit, batch, group, models, { glow = 1, lights = true, railLight = lights, wheelhouse = true } = {}) {
  const r = rng(31);
  const both = fn => { fn(1); fn(-1); };

  // Hull.
  batch.add('tar', strake(-2.15, .5, -1.05, .93, .86, .96), {});
  batch.add('redPaint', strake(-1.05, .93, -.14, 1, .96, 1), {});
  batch.add('whitePaint', strake(0, 1.005, .3, 1.015, 1, 1.008), {});
  batch.add('whitePaint', strake(.3, .975, 0, .965, 1.008, 1), { tint: 0x8c8c84 });
  both(s => {
    batch.add('tar', tube(outline(-.09, -.04).map(([x, y, z]) => [x, y, z * s]), .085, 90, 7));
    batch.add('tar', tube(outline(.33, -.02).map(([x, y, z]) => [x, y, z * s]), .05, 90, 6));
  });
  rod(batch, 'timber', [-9, .33, -halfBeam(-9)], [-9, .33, halfBeam(-9)], .05);

  // Deck: a flat cap following the outline.
  const deck = new T.Shape();
  const edge = outline(0, .02);
  deck.moveTo(edge[0][0], -edge[0][2]);
  edge.forEach(([x, , z]) => deck.lineTo(x, -z));
  edge.slice().reverse().forEach(([x, , z]) => deck.lineTo(x, z));
  const deckGeometry = new T.ShapeGeometry(deck);
  deckGeometry.rotateX(-Math.PI / 2);
  batch.add('deck', deckGeometry, {});

  // Open rail above the bulwark.
  both(s => {
    const line = outline(0, .06, -9, 9.45).map(([x, , z]) => [x, z * s]);
    for (const [y, radius, name] of [[1.04, .038, 'iron'], [.68, .016, 'whitePaint']]) {
      batch.add(name, tube(line.map(([x, z]) => [x, y, z]), radius, 96, 6));
    }
    for (let x = -9; x <= 9.2; x += 1.05) rod(batch, 'whitePaint', [x, .3, s * Math.max(.05, halfBeam(x) - .06)], [x, 1.04, s * Math.max(.05, halfBeam(x) - .06)], .022);
  });
  rod(batch, 'iron', [-9, 1.04, -halfBeam(-9)], [-9, 1.04, halfBeam(-9)], .038);
  rod(batch, 'whitePaint', [9.45, .2, 0], [9.45, 1.1, 0], .05);

  // Saloon: real window openings with deep reveals.
  const S = { from: -7, to: 2.6, half: 1.85, height: 2.35 };
  const length = S.to - S.from, mid = (S.from + S.to) / 2;
  const lit = [1, .7, 0, 1.15, .85, 0, .6];
  both(s => {
    const holes = [];
    for (let i = 0; i < 7; i++) holes.push([.45 + i * 1.27, .95, .9, .92]);
    const place = new T.Matrix4().makeRotationY(s > 0 ? 0 : Math.PI).premultiply(new T.Matrix4().makeTranslation(mid, 0, s * S.half));
    batch.add('whitePaint', pierced(length, S.height, .14, holes), { matrix: place, grime: .35 });
    holes.forEach(([x, y, w, h], i) => windowUnit(batch, {
      x: x - length / 2, y, w, h, z: -.11, lit: lit[(i + (s > 0 ? 0 : 3)) % 7] * glow, tint: 0x8a6a48, bars: [0, 1], matrix: place,
    }));
    for (let i = 0; i <= 7; i++) batch.add('iron', box(.05, S.height, .02), { p: [S.from + .2 + i * 1.29, S.height / 2, s * (S.half + .012)] });
    batch.add('redPaint', box(length, .12, .03), { p: [mid, .62, s * (S.half + .012)] });
  });
  // End walls; the front one holds the saloon door and two windows.
  const endWall = (x, turn, holes) => {
    const place = new T.Matrix4().makeRotationY(turn).premultiply(new T.Matrix4().makeTranslation(x, 0, 0));
    batch.add('whitePaint', pierced(S.half * 2, S.height, .12, holes), { matrix: place, grime: .35 });
    return place;
  };
  const front = endWall(S.to, Math.PI / 2, [[.3, 1.05, .72, .8], [2.68, 1.05, .72, .8]]);
  [[.3, .8], [2.68, 0]].forEach(([x, on]) => windowUnit(batch, {
    x: x - S.half, y: 1.05, w: .72, h: .8, z: -.09, lit: on * glow, tint: 0x8a6a48, matrix: front,
  }));
  batch.add('timber', box(.06, 1.95, .86), { p: [S.to + .03, .98, 0] });
  batch.add('timber', box(.03, .6, .6), { p: [S.to + .07, .55, 0], tint: 0x8a8a8a });
  batch.add('glassLit', new T.CircleGeometry(.19, 24), { p: [S.to + .068, 1.45, 0], r: [0, Math.PI / 2, 0], tint: new T.Color(.55, .55, .55).multiplyScalar(glow), keepUV: true });
  batch.add('brass', new T.TorusGeometry(.19, .025, 8, 20), { p: [S.to + .085, 1.45, 0], r: [0, Math.PI / 2, 0] });
  batch.add('brass', new T.SphereGeometry(.035, 8, 6), { p: [S.to + .1, 1.0, .3] });
  endWall(S.from, -Math.PI / 2, []);
  batch.add('whitePaint', box(length + .5, .12, S.half * 2 + .5), { p: [mid + .05, S.height + .06, 0] });
  batch.add('tar', box(length + .54, .05, S.half * 2 + .54), { p: [mid + .05, S.height + .13, 0] });

  // Wheelhouse, forward on the saloon roof.
  const W = { x0: .1, x1: 2.55, half: 1.35, y: S.height + .15, height: 1.85 };
  const sills = (width, turn, x, z, count, on) => {
    const w = (width - .14 * (count + 1)) / count;
    const holes = Array.from({ length: count }, (_, i) => [.14 + i * (w + .14), .8, w, .82]);
    const place = new T.Matrix4().makeRotationY(turn).premultiply(new T.Matrix4().makeTranslation(x, W.y, z));
    batch.add('whitePaint', pierced(width, W.height, .1, holes), { matrix: place });
    holes.forEach(([hx, hy, hw, hh], i) => windowUnit(batch, {
      x: hx - width / 2, y: hy, w: hw, h: hh, z: -.07, lit: on[i % on.length] * glow, tint: 0x8a6a48, bars: [0, 0], matrix: place,
    }));
  };
  const wmid = (W.x0 + W.x1) / 2;
  const top = W.y + W.height;
  if (wheelhouse) {
  sills(W.x1 - W.x0, 0, wmid, W.half, 3, [.9, 1.1, .8]);
  sills(W.x1 - W.x0, Math.PI, wmid, -W.half, 3, [.8, 1, .9]);
  sills(W.half * 2, Math.PI / 2, W.x1, 0, 3, [1, 1.2, .85]);
  sills(W.half * 2, -Math.PI / 2, W.x0, 0, 2, [0, .6]);
  batch.add('whitePaint', box(W.x1 - W.x0 + .5, .1, W.half * 2 + .4), { p: [wmid + .1, W.y + W.height + .05, 0] });
  batch.add('tar', cyl(1, 1, W.half * 2 + .3, 20), { p: [wmid + .1, W.y + W.height + .08, 0], r: [Math.PI / 2, 0, 0], s: [1.4, 1, .2] });

  }
  // Funnel and mast.
  batch.add('redPaint', cyl(.4, .46, 1.7, 16), { p: [-2.6, S.height + .9, 0] });
  batch.add('tar', cyl(.43, .42, .34, 16, true), { p: [-2.6, S.height + 1.88, 0] });
  batch.add('brass', new T.TorusGeometry(.42, .03, 6, 24), { p: [-2.6, S.height + 1.35, 0], r: [Math.PI / 2, 0, 0] });
  if (wheelhouse) {
  rod(batch, 'whitePaint', [.5, top, 0], [.5, top + 3.1, 0], .055);
  rod(batch, 'whitePaint', [.5, top + 2.1, -.8], [.5, top + 2.1, .8], .03);
  batch.add('bulb', new T.SphereGeometry(.07, 8, 6), { p: [.5, top + 3.15, 0], tint: new T.Color(.7, .12, .1) });
  for (const [x, z] of [[9.4, 0], [-8.6, 0], [2.2, 1.7], [2.2, -1.7]]) rod(batch, 'tar', [.5, top + 2.9, 0], [x, x > 3 || x < -3 ? 1.05 : S.height + .2, z], .006, { seg: 3 });
  batch.add('brass', cyl(.14, .1, .26, 14), { p: [2.0, top + .32, .7], r: [0, 0, Math.PI / 2] });
  }

  // Fenders, lifebuoys and coiled lines.
  both(s => {
    for (const x of [-6.2, -3.4, -.4, 2.6, 5.2]) {
      const z = s * (halfBeam(x) + .12);
      batch.model(models.old_tyre, { p: [x, -.5, z], r: [0, 0, r() * 2] });
      rod(batch, 'rope', [x, -.22, z], [x, .34, s * (halfBeam(x) - .02)], .016);
    }
    batch.model(models.lifebuoy, { p: [-1.1, 1.4, s * (S.half + .1)] });
  });
  batch.model(models.lifebuoy, { p: [6.6, .66, halfBeam(6.6) - .14], r: [0, 0, 0], s: .85 });
  for (const [x, z] of [[6.2, -.9], [-8, .9]]) {
    for (let i = 0; i < 4; i++) batch.add('rope', new T.TorusGeometry(.32 - i * .03, .033, 6, 26), { p: [x + r() * .03, .035 + i * .045, z + r() * .03], r: [Math.PI / 2, 0, 0] });
  }
  for (const x of [7.4, -7.9]) {
    both(s => {
      const z = s * (halfBeam(x) - .45);
      batch.add('iron', cyl(.075, .09, .34, 10), { p: [x, .17, z] });
      batch.add('iron', cyl(.12, .1, .07, 10), { p: [x, .36, z] });
    });
  }
  batch.model(models.Barrel_01, { p: [3.05, 0, -1.95], tint: 0x9c9286 });
  batch.model(models.wooden_crate_02, { p: [-7.9, .03, -.7], r: [0, .4, 0] });
  batch.model(models.wooden_bucket_01, { p: [4.9, 0, 2.3] });

  orchard(batch, models, r);

  // Practicals: the lamp over the saloon door, the bow storm lamp, the warm glass.
  batch.add('iron', box(.46, .03, .03), { p: [S.to + .23, 2.22, .62] });
  lettering(kit, batch, 'QUINCE', [mid + 1.3, 2.14, S.half + .03], 1.9, .38);
  lettering(kit, batch, 'QUINCE', [mid + 1.3, 2.14, -S.half - .03], 1.9, .38, Math.PI);
  const practicals = [
    lantern(kit, batch, group, [S.to + .45, 2.02, .62], { power: 6 * glow, distance: 11, light: lights }),
    lantern(kit, batch, group, [-8.6, 1.6, .9], { power: 7 * glow, distance: 10, light: false }),
    lantern(kit, batch, group, [3.4, 1.55, -halfBeam(3.4) + .12], { power: 5 * glow, distance: 8, light: railLight, size: .85 }),
  ];
  rod(batch, 'iron', [-8.6, 0, .9], [-8.6, 1.45, .9], .02);
  rod(batch, 'iron', [3.4, .3, -halfBeam(3.4) + .08], [3.4, 1.42, -halfBeam(3.4) + .12], .016);
  return practicals;
}

// Her name, sign-written in faded red over the saloon windows.
function lettering(kit, batch, text, p, w, h, turn = 0) {
  if (!kit.materials.lettering) {
    kit.std('lettering', {
      transparent: true, depthWrite: false, roughness: .45,
      map: kit.own(canvasTexture(640, 128, (g, W, H) => {
        g.fillStyle = '#3d0c08';
        g.font = '700 104px Georgia, serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(text.split('').join('\u2009'), W / 2, H / 2 + 6);
        g.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < 700; i++) {
          g.fillStyle = `rgba(0,0,0,${Math.random() * .6})`;
          g.fillRect(Math.random() * W, Math.random() * H, 1 + Math.random() * 6, 1 + Math.random() * 4);
        }
      })),
    });
  }
  batch.add('lettering', new T.PlaneGeometry(w, h), { p, r: [0, turn, 0] });
}

// Small fruit trees in clay pots, wet leaves catching the lamps.
function orchard(batch, models, r) {
  const trees = [[3.05, 1.75, 1], [3.75, 2.02, .8], [3.1, -1.15, .9], [-7.6, 1.45, 1.1], [-8.2, -.1, .75]];
  for (const [x, z, s] of trees) quince(batch, models, r, x, z, s);
}

/** One tree, its foot at (x, 0, z), s its size. */
export function quince(batch, models, r, x, z, s, { fruit = 9, pot = true } = {}) {
  const leaf = new T.BufferGeometry();
  leaf.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, .035, .008, .03, 0, 0, .09, 0, 0, 0, 0, 0, .09, -.035, .008, .03], 3));
  leaf.computeVertexNormals();
  if (pot) batch.model(models.planter_pot_clay, { p: [x, 0, z], s: 1.7 * s, r: [0, r() * 6, 0] });
  const base = .34 * s, crown = V(x, base + .62 * s, z);
  batch.add('timber', tube([[x, base, z], [x + .03, base + .25 * s, z - .02], [x - .02, base + .5 * s, z + .02]], .022 * s, 8, 5));
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + r();
    batch.add('timber', tube([[x - .01, base + (.3 + r() * .2) * s, z], [x + Math.cos(a) * .2 * s, crown.y + (r() - .3) * .3 * s, z + Math.sin(a) * .2 * s]], .008 * s, 4, 4));
  }
  for (let i = 0; i < 240 * s; i++) {
    const u = r() * Math.PI * 2, v = Math.acos(2 * r() - 1), d = (.18 + .18 * Math.sqrt(r())) * s;
    batch.add('leaf', leaf, {
      p: [crown.x + d * Math.sin(v) * Math.cos(u), crown.y + d * Math.cos(v) * .85, crown.z + d * Math.sin(v) * Math.sin(u)],
      r: [r() * 1.6 - .8, r() * 6.3, r() * 1.6 - .8], tint: r() < .3 ? 0x8a9a60 : 0xffffff,
    });
  }
  for (let i = 0; i < fruit; i++) {
    const u = r() * Math.PI * 2, d = .3 * s;
    batch.add('fruit', new T.SphereGeometry(.028, 8, 6), { p: [crown.x + Math.cos(u) * d, crown.y + (r() - .55) * .4 * s, crown.z + Math.sin(u) * d] });
  }
}

export function ferryMaterials(kit) {
  kit.pbr('deck', 'weathered_brown_planks', 1.5, { mean: [.115, .088, .064], roughness: .5 });
  kit.std('leaf', { color: 0x1f3320, roughness: .35, side: T.DoubleSide });
  kit.std('fruit', { color: 0xb8661c, roughness: .28, emissive: 0x140600 });
}
