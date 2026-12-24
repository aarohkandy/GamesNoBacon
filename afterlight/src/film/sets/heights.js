// The heights: a leaded roof walk above the drowned town, tiled pitches running down into
// the water, skiffs tied off to the chimneys. light('night'|'first'|'day'), water(metres).
// Also exports the sunk roofs and the three skies that tower.js shares.
import * as T from 'three';
import * as L from './lib.js';
import { createCity } from './city.js';
import { createStage } from './city-stage.js';
import { stageHeights } from './heights-stage.js';
import { createBridge, toward } from './heights-bridge.js';

const { box, cyl, tube, rod, rng, V } = L;
const PI = Math.PI;
const WATER = -2.05, PITCH = .6, EDGE = 1.8, END = 5.5;

// ---------- shared with tower.js ----------

/** A gabled house sunk to its eaves or deeper: brick gables, two slate pitches, chimneys. */
export function roof(batch, r, { x, z, y, w, len, rise, turn = 0, lit = 0 }) {
  const place = new T.Matrix4().makeRotationY(turn).setPosition(x, y, z);
  const put = (name, g, p, rot = [0, 0, 0], /** @type {any} */ tint = 0xffffff) => batch.add(name, g, {
    tint, matrix: place.clone().multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(rot[0], rot[1], rot[2])).setPosition(p[0], p[1], p[2])),
  });
  const half = w / 2, a = Math.atan2(rise, half), slope = Math.hypot(half, rise);
  const gable = new T.Shape([new T.Vector2(-half, -3), new T.Vector2(half, -3), new T.Vector2(half, 0), new T.Vector2(0, rise), new T.Vector2(-half, 0)]);
  const tint = new T.Color(0xb8aca0).multiplyScalar(.7 + r() * .5);
  put('brick', new T.ExtrudeGeometry(gable, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2), [0, 0, 0], [0, 0, 0], tint);
  // Courses of slate, each lapping the one below, so the pitch has an edge to every row.
  const rows = Math.ceil(slope / .34);
  for (const s of [-1, 1]) {
    for (let i = 0; i < rows; i++) {
      const d = (i + .5) / rows;
      put('slate', box(slope / rows + .06, .035, len + .24), [s * half * d, rise * (1 - d) + .05, 0], [0, 0, -s * (a - .05)],
        new T.Color(0xffffff).multiplyScalar(.75 + r() * .4));
    }
  }
  put('iron', cyl(.07, .07, len + .3, 6), [0, rise + .1, 0], [PI / 2, 0, 0]);
  for (let i = 0; i < 2; i++) {
    const cz = (r() - .5) * (len - 1), cx = (r() - .5) * half;
    const top = rise * (1 - Math.abs(cx) / half) + .9;
    put('brick', box(.5, 1.6, .38), [cx, top - .6, cz], [0, 0, (r() - .5) * .05], 0xa89486);
    put('stone', box(.62, .1, .5), [cx, top + .22, cz]);
    for (const o of [-.13, .13]) if (r() < .8) put('pot', cyl(.07, .09, .3, 7), [cx + o, top + .42, cz], [(r() - .5) * .2, 0, (r() - .5) * .2]);
  }
  if (lit) {
    for (const s of [-1, 1]) put('glassLit', new T.PlaneGeometry(.42, .55), [s * .02, rise * .38, lit * (len / 2 + .02)], [0, lit > 0 ? 0 : PI, 0], 0xb0b0b0);
    put('timber', box(.6, .07, .12), [0, rise * .38 - .32, lit * (len / 2 + .04)]);
    put('timber', box(.05, .55, .05), [0, rise * .38, lit * (len / 2 + .05)]);
  }
}

/** One table of skies for both sets: night, first light with lamps on, grey day with lamps out. */
export const SKIES = {
  night: { fog: 0x0d141c, low: 0x2b3947, high: 0x060a11, glow: 0x2c1c14, sky: 0x6a7c92, ground: 0x22242a, hemi: 1.8,
    sun: 0x9fb2cc, power: 1.7, at: [-7, 9, -5], lamps: 1, far: 0x05090d, exposure: 1.15, env: .8 },
  first: { fog: 0x2c3036, low: 0x8d7775, high: 0x222c40, glow: 0x9a5434, sky: 0x8f97ae, ground: 0x2c231d, hemi: 1.5,
    sun: 0xf2b490, power: 1.7, at: [10, 3.2, -6], lamps: .8, far: 0x14181f, exposure: 1.1, env: .8 },
  day: { fog: 0x737c82, low: 0x9aa2a6, high: 0x58636d, glow: 0x14120f, sky: 0xc3ced6, ground: 0x4a443c, hemi: 2.4,
    sun: 0xdfe4e8, power: 1.5, at: [-3, 10, 4], lamps: 0, far: 0x3a454c, exposure: 1, env: 1.3 },
};

/** Wires light(name) onto a set. Lamps go out by colour, so the index's flicker can't relight them. */
export function skies(kit, set, { sky, water, hemi, sun, lamps, lampSet }) {
  const lit = lampSet.lampCol.value.map(v => v.clone());
  let env = SKIES.night.env;
  set.light = (name = 'night') => {
    const m = SKIES[name] ?? SKIES.night;
    set.background.set(m.fog);
    set.fog.color.set(m.fog);
    const u = sky.material.uniforms;
    u.low.value.set(m.low); u.high.value.set(m.high); u.glow.value.set(m.glow);
    water.material.uniforms.skyLow.value.set(m.low).multiplyScalar(.7);
    water.material.uniforms.skyHigh.value.set(m.high);
    hemi.color.set(m.sky); hemi.groundColor.set(m.ground); hemi.intensity = m.hemi;
    sun.color.set(m.sun); sun.intensity = m.power; sun.position.set(...m.at);
    for (const l of lamps) {
      l.light?.color.set(l.color ?? L.WARM).multiplyScalar(m.lamps);
      if (l.glow) l.glow.material.opacity = .4 * m.lamps;
    }
    lampSet.lampCol.value.forEach((v, i) => v.copy(lit[i]).multiplyScalar(m.lamps));
    if (m.lamps) kit.materials.bulb.color.setRGB(9, 4.6, 1.7).multiplyScalar(m.lamps);
    else kit.materials.bulb.color.setRGB(.22, .2, .16);
    kit.materials.glassLit.color.setRGB(1.5, 1.4, 1.3).multiplyScalar(m.lamps || .12);
    set.city?.lights(m.lamps || .06);
    kit.materials.far?.color.set(m.far);
    set.exposure = m.exposure;
    env = m.env;
  };
  set.tick = () => {
    const scene = /** @type {any} */ (set.group.parent);
    if (scene?.isScene) scene.environmentIntensity = env;
  };
  set.light('night');
}

// ---------- the roof ----------

// A clinker skiff, bow toward +x: lapped strakes, ribs, gunwale, thwarts, one oar.
export function skiff(batch, r, matrix, tint) {
  const N = 14, LEN = 2.7;
  const at = (s, k, out = 0) => { // s along the boat 0..1, k from keel (0) to gunwale (1)
    const beam = .58 * Math.sin(PI * (.2 + s * .8)) ** .8 + .01;
    const sheer = .34 + .14 * (2 * s - 1) ** 2;
    return [(s - .5) * LEN, sheer * k ** 1.7 - .14 + .12 * s ** 6, (beam + out) * Math.sin(k * PI / 2)];
  };
  const put = (name, g, t) => batch.add(name, g, { matrix, tint: t });
  const strip = (side, k0, k1) => {
    const pos = [];
    for (let i = 0; i < N; i++) {
      const [a, b, c, d] = [at(i / N, k0, .018), at((i + 1) / N, k0, .018), at((i + 1) / N, k1), at(i / N, k1)];
      for (const [x, y, z] of side > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]) pos.push(x, y, z * side);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
  };
  for (const side of [-1, 1]) {
    for (let k = 0; k < 5; k++) put('hull', strip(side, k / 5, (k + 1) / 5), new T.Color(tint).multiplyScalar(.8 + r() * .35));
    put('timber', tube(Array.from({ length: 8 }, (_, i) => { const [x, y, z] = at(i / 7, 1, .02); return [x, y + .02, z * side]; }), .03, 24, 5), 0xa89880);
  }
  for (const s of [.12, .34, .56, .78]) {
    put('timber', tube([1, .65, .3, 0, .3, .65, 1].map((k, i) => { const [x, y, z] = at(s, k, -.035); return [x, y + .02, i < 3 ? -z : z]; }), .016, 18, 4), 0x80705c);
  }
  for (const s of [.22, .55]) put('planks', box(.2, .035, at(s, .85)[2] * 2).translate(at(s, .85)[0], .16, 0), 0xc8b8a0);
  const stern = at(0, 1)[2];
  put('planks', box(.05, .4, stern * 2).translate(-LEN / 2, .2, 0), tint);
  put('timber', cyl(.022, .022, 2.1, 6).rotateZ(PI / 2 - .03).rotateY(.12).translate(.05, .24, .12), 0xb0a088);
  put('timber', box(.42, .018, .13).rotateY(.12).translate(-1.05, .2, .25), 0x9a8a70);
  put('tar', box(LEN * .6, .02, .34).translate(-.1, -.09, 0));
}

export default async function heights(kit) {
  L.commonMaterials(kit);
  kit.pbr('tile', 'roof_slates_02', 1.3, { color: 0x7a7478, roughness: .62, normal: 1.6 });
  kit.pbr('lead', 'rusty_metal_02', 1.7, { color: 0x6a7076, roughness: .52, metalness: .35, normal: .7 });
  kit.pbr('hull', 'weathered_brown_planks', .9, { color: 0xb0a898, roughness: .6, side: T.DoubleSide });
  kit.std('pot', { color: 0x664032, roughness: .85 });
  kit.std('paper', { color: 0xa89e84, roughness: .95 });
  kit.std('tin', { color: 0x6c7880, roughness: .35, metalness: .7 });
  kit.std('cloth', { color: 0x4a4038, roughness: 1 });
  kit.materials.brick.userData.noShadow = false;
  kit.materials.stone.userData.noShadow = false;

  const group = new T.Group();
  group.name = 'Heights';
  const batch = L.createBatch(kit);
  const r = rng(83);
  const time = { value: 0 };
  const fog = new T.FogExp2(0x111c2c, .016);

  // Walk: lead sheet with rolled seams, and duckboards that do not quite line up.
  batch.add('lead', box(6.5, .2, EDGE * 2 + .1), { p: [0, -.16, 0] });
  for (let x = -3; x <= 3.01; x += .75) batch.add('lead', cyl(.028, .028, EDGE * 2, 6), { p: [x, -.055, 0], r: [PI / 2, 0, 0], tint: 0xb8c0c8 });
  for (let z = -1.02; z <= 1.03; z += .17) {
    const cut = (r() - .5) * 1.6;
    for (const [from, to] of [[-2.35 + r() * .2, cut - .008], [cut + .008, 2.3 + r() * .25]]) {
      batch.add('planks', box(to - from, .035, .145), { p: [(from + to) / 2, -.0175, z + (r() - .5) * .015], r: [0, (r() - .5) * .012, 0], tint: new T.Color(0xc8c0b4).multiplyScalar(.72 + r() * .45) });
    }
  }
  for (const x of [-2.1, -.7, .7, 2.1]) batch.add('timber', box(.09, .05, 2.3), { p: [x, -.06, 0] });

  // Two pitches down into the water, tile by tile; a few slipped, gone, or patched.
  const run = (END - EDGE) / Math.cos(PITCH), rows = Math.ceil(run / .19);
  for (const side of [1, -1]) {
    const frame = new T.Matrix4().makeTranslation(0, -.06, side * EDGE)
      .multiply(new T.Matrix4().makeRotationY(side > 0 ? 0 : PI))
      .multiply(new T.Matrix4().makeRotationX(PITCH));
    batch.add('tar', box(6.5, .08, run).translate(0, -.06, run / 2), { matrix: frame });
    for (let row = 0; row < rows; row++) {
      for (let x = -3.17 + (row % 2) * .11; x < 3.18; x += .222) {
        const fate = r();
        if (fate < .012) continue;
        const slip = fate < .035 ? r() - .5 : 0;
        const patch = fate > .975;
        const tint = patch ? new T.Color(0xc09070) : new T.Color(0xffffff).multiplyScalar(.6 + r() * .6 - (row > rows - 7 ? .18 : 0));
        const local = new T.Matrix4().compose(V(x, .012, row * .19 + .12 + Math.abs(slip) * .18),
          new T.Quaternion().setFromEuler(new T.Euler(-.075 - r() * .02, slip * .7, (r() - .5) * .035)), V(1, 1, 1));
        batch.add('tile', box(.21, .02, .27), { matrix: frame.clone().multiply(local), tint });
      }
    }
    // Ridge roll where the lead meets the tiles.
    batch.add('lead', cyl(.07, .07, 6.5, 8), { p: [0, -.05, side * (EDGE + .02)], r: [0, 0, PI / 2], tint: 0xc0c8d0 });
  }
  // Gable ends with stone coping.
  const drop = (END - EDGE) * Math.tan(PITCH);
  const gable = new T.Shape([[-END, -3.6], [END, -3.6], [END, -drop - .12], [EDGE, -.1], [-EDGE, -.1], [-END, -drop - .12]].map(([a, b]) => new T.Vector2(a, b)));
  for (const s of [-1, 1]) {
    batch.add('brick', new T.ExtrudeGeometry(gable, { depth: .26, bevelEnabled: false }).rotateY(PI / 2).translate(s * 3.33 - .13, 0, 0), { tint: 0x9a8c84 });
    batch.add('stone', box(.4, .16, EDGE * 2), { p: [s * 3.33, -.02, 0] });
    for (const side of [1, -1]) {
      for (let i = 0; i < 6; i++) {
        const z = EDGE + (i + .5) * (END - EDGE) / 6;
        batch.add('stone', box(.4, .13, run / 6 - .025), { p: [s * 3.33 + (r() - .5) * .02, -.02 - (z - EDGE) * Math.tan(PITCH), side * z], r: [side * PITCH, (r() - .5) * .03, 0], tint: new T.Color(0xffffff).multiplyScalar(.7 + r() * .35) });
      }
    }
  }

  // Chimney stacks. The big one carries the lamp and the painter lines.
  const stack = (x, z, w, h, pots) => {
    batch.add('brick', box(w, h + .5, .62), { p: [x, h / 2 - .25, z], tint: 0xb0988a });
    batch.add('lead', box(w + .08, .16, .7), { p: [x, .03, z] });
    batch.add('stone', box(w + .16, .12, .78), { p: [x, h + .04, z] });
    batch.add('brick', box(w + .06, .1, .68), { p: [x, h - .08, z], tint: 0x907a70 });
    for (let i = 0; i < pots; i++) {
      const px = x + (i - (pots - 1) / 2) * .3, broken = i === 1;
      batch.add('pot', cyl(.085, .115, broken ? .2 : .42, 12, true), { p: [px, h + (broken ? .2 : .31), z], r: [0, 0, (r() - .5) * .14] });
      batch.add('pot', new T.TorusGeometry(.09, .018, 6, 14), { p: [px, h + (broken ? .3 : .51), z], r: [PI / 2, 0, 0] });
      batch.add('tar', new T.CircleGeometry(.08, 12), { p: [px, h + (broken ? .28 : .49), z], r: [-PI / 2, 0, 0] });
    }
  };
  stack(-2.75, -1.05, .95, 1.75, 3);
  stack(2.85, 1.15, .62, 1.2, 2);
  batch.add('rope', new T.TorusGeometry(.5, .018, 6, 4), { p: [-2.75, .62, -1.05], r: [PI / 2, 0, PI / 4], s: [1.3, .92, 1] });
  batch.add('iron', tube([[-2.27, 1.62, -.82], [-2.05, 1.72, -.72], [-1.93, 1.6, -.66]], .014, 12));
  /** @type {any[]} */
  const lamps = [L.lantern(kit, batch, group, [-1.93, 1.4, -.66],{ power: 3.5, distance: 8, size: .8 })];
  // A ladder laid up the far pitch.
  for (const s of [-.2, .2]) rod(batch, 'timber', [1.3 + s, .1, -1.6], [1.3 + s, -1.95, -4.55], .03, { tint: 0x807060 });
  for (let i = 0; i < 11; i++) rod(batch, 'timber', [1.1, -.1 - i * .17, -1.9 - i * .245], [1.5, -.1 - i * .17, -1.9 - i * .245], .018, { tint: 0x807060 });

  // The table is a fish crate: a lantern, a tin mug, a chart held by a brick, a heel of bread.
  const tx = 1.55, tz = -.82;
  for (let y = .08; y < .5; y += .15) {
    for (const s of [-.22, .22]) batch.add('planks', box(.66, .12, .025), { p: [tx, y, tz + s], tint: 0xb8a890 });
    for (const s of [-.33, .33]) batch.add('planks', box(.025, .12, .44), { p: [tx + s, y, tz], tint: 0xa89880 });
  }
  for (let i = -2; i <= 2; i++) batch.add('planks', box(.13, .024, .5), { p: [tx + i * .14, .512, tz], tint: new T.Color(0xc0b098).multiplyScalar(.8 + r() * .35) });
  // Her street is under one of these soundings.
  kit.std('chart', { roughness: .95, map: kit.own(L.canvasTexture(256, 192, (g, W, H) => {
    g.fillStyle = '#978a6c'; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(52,58,54,.6)'; g.lineWidth = 1.5;
    for (let k = 0; k < 7; k++) { g.beginPath(); g.moveTo(0, 20 + k * 24); g.bezierCurveTo(70, k * 31, 150, 60 + k * 19, W, 8 + k * 27); g.stroke(); }
    g.fillStyle = '#343026'; g.font = '11px Georgia';
    for (let i = 0; i < 60; i++) g.fillText(String(1 + (r() * 9 | 0)), r() * W, r() * H);
    g.strokeStyle = 'rgba(60,40,20,.35)'; g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2 + 3, H); g.stroke();
  })) });
  batch.add('chart', new T.PlaneGeometry(.38, .28).rotateX(-PI / 2), { p: [tx - .06, .529, tz + .06], r: [0, .25, 0] });
  batch.add('brick', box(.14, .055, .075), { p: [tx + .09, .557, tz + .14], r: [0, -.4, 0] });
  batch.add('tin', cyl(.045, .04, .095, 14, true), { p: [tx - .24, .575, tz - .09] });
  batch.add('tin', new T.TorusGeometry(.028, .007, 6, 12), { p: [tx - .29, .575, tz - .09] });
  batch.add('paper', new T.SphereGeometry(.075, 14, 7, 0, PI * 2, 0, PI / 2), { p: [tx + .24, .524, tz + .08], s: [1.3, .9, .9], tint: 0x8a5a30 });
  lamps.push(L.lantern(kit, batch, group, [tx + .14, .68, tz - .1], { power: 8, distance: 7, size: .62 }));
  // Rolled blanket, a satchel strap, coiled line, a bucket catching the drip.
  batch.add('cloth', cyl(.14, .14, .8, 14), { p: [-1.9, .14, .78], r: [0, .5, PI / 2] });
  for (const s of [-.22, .2]) batch.add('rope', new T.TorusGeometry(.145, .012, 6, 18), { p: [-1.9 + s * .88, .14, .78 - s * .48], r: [0, .5 + PI / 2, 0] });
  for (let i = 0; i < 5; i++) batch.add('rope', new T.TorusGeometry(.24 - i * .012, .019, 6, 28), { p: [-1.55 + i * .012, .02 + i * .022, -1.3], r: [PI / 2, 0, 0] });
  batch.add('lead', cyl(.17, .13, .28, 16, true), { p: [2.3, .14, .5], tint: 0xc8d0d0 });
  batch.add('iron', new T.TorusGeometry(.17, .008, 5, 20, PI), { p: [2.3, .28, .5], r: [.9, .4, 0] });

  // The drowned town close by: roofs, poles with slack wire, a lamp standard up to its neck.
  const houses = [
    [-10.5, -7, 4.6, 6, 2.1, .5, 1], [11.5, -14, 5, 7, 2.4, -.2, 1], [11, -8.5, 4, 5, 1.8, .9, 0], [-16, -18, 6, 8, 2.8, 1.2, 0],
    [13, -20, 6, 7, 3, -.6, 1], [-12, -27, 7, 9, 3.2, .1, 0], [-13, 3, 4.5, 6, 2, 1.45, 0], [13.5, 4, 5, 6, 2.2, -1.3, 1],
    [-8, 13, 5, 7, 2.3, .3, -1], [6, 15, 6, 6, 2.6, -.4, -1], [-22, -4, 6, 9, 3, .2, 0], [23, -13, 7, 8, 3.4, .5, 0],
  ];
  const windows = [];
  for (const [x, z, w, len, rise, turn, lit] of houses) {
    const y = -1.9 - r() * .5;
    roof(batch, r, { x, z, w, len, rise, turn, lit, y });
    if (lit) windows.push({ p: V(0, rise * .38, lit * (len / 2 + .02)).applyAxisAngle(V(0, 1, 0), turn).add(V(x, y, z)).toArray(), color: 0xffb060, power: 3.2 });
  }
  // A church tower going under: low enough that its spire is in the picture, or it reads as a slab in the sky.
  batch.add('stone', box(2.6, 9, 2.6), { p: [-10, -2.8, -30], tint: 0x8a867c });
  for (const y of [-1.8, .6]) batch.add('stone', box(2.95, .25, 2.95), { p: [-10, y, -30] });
  for (const s of [-.55, .55]) batch.add('tar', box(.55, 1.3, 2.66), { p: [-10 + s, -.55, -30] });
  batch.add('slate', cyl(.02, 1.9, 4.2, 4), { p: [-10, 3.7, -30], r: [0, PI / 4, 0] });
  const poles = [[-7, -3.5], [-7.5, -11], [-8, -19], [-7.5, -27]];
  poles.forEach(([x, z], i) => {
    rod(batch, 'timber', [x, -3.5, z], [x + .15, 1.7 - i * .1, z], .09);
    rod(batch, 'timber', [x - .35, 1.45 - i * .1, z], [x + .65, 1.45 - i * .1, z], .035);
    if (i) for (const o of [-.3, .6]) {
      const [px, pz] = poles[i - 1];
      batch.add('tar', tube([[px + o, 1.55 - i * .1, pz], [(px + x) / 2 + o, .7 - i * .1, (pz + z) / 2], [x + o, 1.45 - i * .1, z]], .012, 16, 3));
    }
  });
  rod(batch, 'iron', [5.6, -3.5, -3.2], [5.6, .55, -3.2], .07);
  batch.add('iron', tube([[5.6, .5, -3.2], [5.45, .95, -3.2], [5.05, .9, -3.2]], .04, 12));
  batch.add('iron', cyl(.06, .2, .2, 10), { p: [5.05, .82, -3.2] });
  batch.add('glassDark', new T.SphereGeometry(.09, 10, 8), { p: [5.05, .72, -3.2] });
  batch.build(group);
  // The story's signs, tubs, nets and visitors (heights-stage.js).
  const stage = createStage(kit, group);
  await stageHeights(kit, group, stage, {}, { water: WATER });

  // Skiffs ride the water, so they are their own group and water() lifts them.
  const boats = new T.Group();
  const fleet = L.createBatch(kit);
  const moorings = [
    { at: [-1.2, -5.05], turn: .12, tint: 0x8a9a98, tie: [-2.6, .62, -1.4] },
    { at: [2.6, -5.5], turn: PI - .3, tint: 0xb09078, tie: [2.9, .3, -1.6] },
    { at: [.9, 5.15], turn: PI + .08, tint: 0xa8a294, tie: [2.85, .5, 1.45] },
  ];
  const bows = moorings.map(({ at, turn, tint }) => {
    const m = new T.Matrix4().makeRotationY(turn).setPosition(at[0], WATER + .08, at[1]);
    skiff(fleet, r, m, tint);
    return V(1.33, .38, 0).applyMatrix4(m);
  });
  lamps.push(L.lantern(kit, fleet, boats, [-2.05, WATER + .66, -4.95], { power: 5, distance: 7, size: .6 }));
  rod(fleet, 'iron', [-2.05, WATER, -4.95], [-2.05, WATER + .55, -4.95], .014);
  fleet.build(boats);
  group.add(boats);
  const ties = moorings.map(() => {
    const mesh = new T.Mesh(kit.own(new T.BufferGeometry()), kit.materials.rope);
    mesh.raycast = () => {};
    group.add(mesh);
    return mesh;
  });

  const city = createCity(kit, group, {
    waterY: WATER - .4, seed: 33, fog, time,
    arcs: [[-40, -62, 62, 0, 3], [52, -62, 62, 0, 3], [-55, -8, 90, PI / 2, 2], [56, -10, 90, -PI / 2, 2], [0, 60, 110, PI, 2],
      [-46, -48, 40, PI / 4, 2], [46, -46, 40, -PI / 4, 2], [44, 44, 40, -3 * PI / 4, 1], [-44, 44, 40, 3 * PI / 4, 1]],
  });

  const hemi = new T.HemisphereLight();
  const sun = new T.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 30 });
  sun.shadow.bias = -.0005;
  sun.shadow.normalBias = .03;
  group.add(hemi, sun);

  L.blockers(kit, group, [[1.05, 2.1, .7, -2.75, 1, -1.05], [.75, 1.5, .7, 2.85, .7, 1.15], [6.6, .3, 3.6, 0, -.25, 0]]);
  const bridge = createBridge(kit, group, WATER);
  await bridge.ready;
  lamps.push(...bridge.lights);
  const lampSet = L.lampUniforms([...lamps, { p: [-9.5, -.8, -4], power: 6 }, { p: [13, -.5, -16], power: 9 }]);
  // what stands over the water and lies on it: every lamp here, the near windows, the far shore's lamps
  const far = [[-31, -56], [-22, -60], [-9, -58], [4, -61], [13, -57], [27, -60], [-46, -40], [44, -38]].map(([x, z], i) =>
    ({ p: [x, WATER + 2.2 + (i * 1.7) % 3, z], color: i % 3 ? 0xffa850 : 0xffd9a0, power: 2 + i % 2 }));
  const glints = [...lamps.filter(l => l.p).map(l => ({ p: l.p, color: 0xffa850, power: Math.min(5, l.power ?? 3) })), ...windows,
    { p: [5.05, .72, -3.2], color: 0xffa850, power: 2 }, ...far];
  const water = L.createWater(kit, { y: WATER, time, lamps: lampSet, fog, swell: .9, glints });
  const rain = L.createRain(kit, { time, lamps: lampSet, count: 1700, area: 20, floor: WATER });
  const sky = L.createSky(kit);
  city.reflect(water);
  group.add(water, rain, sky);

  const set = {
    city, group, fog, time,
    practicals: lamps,
    background: new T.Color(0x0d141c),
    exposure: 1.15,
    envIntensity: .8,
    envAt: [0, 1.5, 0],
    mirrors: [],
    hide: [water, rain, ...bridge.hide],
    anchors: stage.merge({
      mara: { p: [-.6, 0, .1], yaw: PI / 2 },
      sil: { p: [.62, 0, .05], yaw: -PI / 2 },
      ines: { p: [1.65, 0, .5], yaw: -PI / 2 },
      teo: { p: [-1.45, 0, -.35], yaw: PI / 2 },
      table: { p: [tx, .53, tz], yaw: 0 },
      window: { p: [1.5, -.9, -9.4], yaw: 0 },
    }),
    write: stage.write,
    walk: {
      floorY: 0,
      polygon: [[-2.6, -1.35], [2.6, -1.35], [2.6, 1.35], [-2.6, 1.35]],
      blocks: [{ x: -2.75, z: -1.05, r: .5 }, { x: tx, z: tz, r: .4 }, { x: 2.85, z: 1.15, r: .4 }, { x: -1.9, z: .78, r: .35 }],
    },
    water(metres = 0) {
      water.position.y = WATER + metres;
      bridge.level(metres);
      boats.position.y = metres;
      ties.forEach((mesh, i) => {
        const { tie } = moorings[i];
        const bow = bows[i].clone().setY(bows[i].y + metres);
        const mid = bow.clone().add(V(...tie)).multiplyScalar(.5);
        mid.y -= .45;
        mesh.geometry.dispose();
        mesh.geometry = kit.own(tube([tie, mid.toArray(), bow.toArray()], .016, 24, 5));
      });
    },
  };
  set.water(0);
  skies(kit, set, { sky, water, hemi, sun, lamps, lampSet });
  // The roof is lit by its lanterns and one low moon, or one low sun at first light, coming from ahead so that
  // everyone on the road is edged by it. Almost no flat fill.
  const sky_ = set.tick, light = set.light;
  const shared = { night: SKIES.night.lamps, first: SKIES.first.lamps };
  set.light = (name = 'night') => {
    light(name);
    const u = sky.material.uniforms;
    if (name === 'day') { hemi.intensity = .8; }
    else if (name === 'first') {
      hemi.intensity = .3;
      sun.color.set(0xffb27c); sun.intensity = 2.4; sun.position.copy(toward([.75, .16])).multiplyScalar(18);
      u.low.value.set(0xc9907a); u.high.value.set(0x34456a); u.glow.value.set(0xd07038);
      // the lamps are nearly spent
      const k = .25 / shared.first;
      for (const l of lamps) l.light?.color.multiplyScalar(k);
      lampSet.lampCol.value.forEach(v => v.multiplyScalar(k));
      kit.materials.bulb.color.multiplyScalar(k);
    } else {
      hemi.intensity = .12;
      sun.color.set(0x90b0e0); sun.intensity = 1.25; sun.position.copy(toward([.2, .42])).multiplyScalar(18);
      set.background.set(0x111c2c); set.fog.color.set(0x111c2c);
      u.low.value.set(0x33486a); u.high.value.set(0x070d1a); u.glow.value.set(0x1c2a44);
      water.material.uniforms.skyLow.value.set(0x26384f); water.material.uniforms.skyHigh.value.set(0x070d1a);
    }
    const gu = water.material.uniforms.glintOn;
    if (gu) gu.value = name === 'night' || !SKIES[name] ? 1 : name === 'first' ? .3 : 0;
    // dawn: the rain has stopped
    rain.geometry.instanceCount = name === 'night' ? 1700 : 0;
    bridge.look(name);
  };
  set.tick = (t, dt = .016, camera = undefined) => {
    sky_();
    const scene = /** @type {any} */ (set.group.parent);
    if (scene?.isScene) scene.environmentIntensity = .2;
    bridge.tick(t);
    stage.tick(dt, camera);
  };
  set.light('night');
  return set;
}
