// The sump: an iron pump hall under the port. A four metre tide wheel turns in a flooded pit,
// the pressure dial has an enamel mug left on it, and the black water comes up over the night.
// People stand on the plate floor (y = 0); the wheel and back wall are towards -Z.
import * as T from 'three';
import * as L from './lib.js';
import { createStage, slab } from './city-stage.js';
import { stageSump } from './sump-stage.js';

const { box, cyl, rod, tube, rng, V } = L;
const PI = Math.PI;
const EDGE = -1.4;           // where the floor stops and the pit begins
const BACK = -5.8, SIDE = 5.6, FRONT = 6.2;
const WATER = -.6;           // surface at +0 m; by +0.9 m (02:10) it is just over the plates
const LAMP = 0xffc488;       // warm, but brown stays brown
const RISE = .73;            // shown metres per port metre, so the people never wade past the boot
const GREEN = 0x80d0b0;      // the light under the water behind the wheel
const SPEED = .25;           // the tide wheel, rad/s
// Four iron steps down into the pit, right of the wheel: tread tops (lowest first) and the water (port metres)
// that stands just over each, so set.step(3) is Teo's "third step".
const TREADS = [-.55, -.38, -.21, -.04], STEP_AT = [0, .1, .34, .57, .8];
const MODELS = ['Barrel_01', 'vintage_radio_transceiver', 'vintage_telephone_wall_clock'];

export default async function sump(kit) {
  L.commonMaterials(kit);
  const models = await kit.models(MODELS);
  const group = new T.Group();
  group.name = 'Sump';
  const batch = L.createBatch(kit);
  const r = rng(31);
  const time = { value: 0 };
  const fog = new T.FogExp2(0x0a1014, .028);
  const background = new T.Color(0x0a1014);

  kit.pbr('plate', 'rusty_metal_02', 1.5, { color: 0x50565a, roughness: .7, metalness: .4, normal: 1.4 });
  kit.pbr('girder', 'rusty_painted_metal', 1.6, { color: 0x4a5450, roughness: .6, metalness: .35 });
  kit.pbr('floor', 'rusty_metal_02', 1.35, { color: 0x6a665e, roughness: .65, metalness: .3, normal: 1.3 });
  kit.materials.bulb.color.setRGB(8, 4.8, 2.2);
  kit.std('weed', { color: 0x0c1308, roughness: .45 });
  kit.materials.weed.userData.noShadow = true;
  kit.materials.timber.roughness = 1;   // sodden paddles: no white glare off the window light
  L.wet(kit.materials.floor, { time }, null, { puddles: .85, rain: 0 });
  // Only the ironwork, timber and barrels throw shadows worth a second draw.
  for (const name of ['plate', 'brass', 'tar']) kit.materials[name].userData.noShadow = true;

  const redLead = new T.Color().setRGB(1.3, .9, .68);   // rusted: her red hand wheel is the only red left
  const rivet = new T.SphereGeometry(.022, 5, 3);
  const at = (x, y, z) => new T.Matrix4().makeTranslation(x, y, z);

  // Walls: brick, with a riveted iron dado and I-beam pilasters.
  batch.add('brick', box(SIDE * 2, 9, .3), { p: [0, 2.3, BACK - .15], tint: 0xb4aaa4 });
  batch.add('brick', box(SIDE * 2, 9, .3), { p: [0, 2.3, FRONT + .15], tint: 0x8a807a });
  for (const s of [-1, 1]) batch.add('brick', box(.3, 9, FRONT - BACK), { p: [s * (SIDE + .15), 2.3, (FRONT + BACK) / 2], tint: 0xa49a94 });
  batch.add('iron', box(SIDE * 2, .2, FRONT - BACK), { p: [0, 6.6, (FRONT + BACK) / 2] });

  // A run of riveted plates from `a` along `dir`, facing `out`.
  function dado(a, dir, out, length, turn, low, rows) {
    for (let i = 0; i * 1.15 < length; i++) {
      for (let k = 0; k < rows; k++) {
        const w = Math.min(1.13, length - i * 1.15), c = a.clone().addScaledVector(dir, i * 1.15 + w / 2);
        const shade = new T.Color().setScalar(.65 + r() * .5);
        batch.add('plate', box(w, .9, .03 + (k % 2) * .008), { p: [c.x, low + k * .92 + .46, c.z], r: [0, turn, 0], tint: shade });
        for (let n = 0; n < 6; n++) {
          const along = (n / 5 - .5) * (w - .09);
          for (const dy of [-.4, .4]) {
            const q = c.clone().addScaledVector(dir, along).addScaledVector(out, .035);
            batch.add('plate', rivet, { p: [q.x, low + k * .92 + .46 + dy, q.z] });
          }
        }
      }
    }
  }
  dado(V(-SIDE, 0, BACK + .03), V(1, 0, 0), V(0, 0, 1), SIDE * 2, 0, -2.2, 3);
  for (const s of [-1, 1]) dado(V(s * (SIDE - .02), 0, BACK), V(0, 0, 1), V(-s, 0, 0), FRONT - BACK, PI / 2, -2.2, 4);

  function beam(x, z, turn, height = 9) {
    const m = at(x, height / 2 - 2.2, z).multiply(new T.Matrix4().makeRotationY(turn));
    const put = (g, dx, dz) => batch.add('girder', g, { matrix: m.clone().multiply(at(dx, 0, dz)), grime: 0 });
    put(box(.06, height, .22), 0, .11);
    put(box(.26, height, .035), 0, .23);
    for (let y = -height / 2 + .3; y < height / 2; y += .42) for (const dx of [-.09, .09]) batch.add('girder', rivet, { matrix: m.clone().multiply(at(dx, y, .25)) });
  }
  for (const x of [-4.5, -2.7, 2.2, 4.5]) beam(x, BACK, 0);
  for (const s of [-1, 1]) for (const z of [-3.3, -.2, 2.9]) beam(s * SIDE, z, -s * PI / 2);
  for (const z of [-4.4, -1.6, 1.4]) {
    batch.add('girder', box(SIDE * 2, .34, .08), { p: [0, 5.9, z] });
    batch.add('girder', box(SIDE * 2, .04, .3), { p: [0, 5.73, z] });
  }

  // The plate floor over its slab, with a kerb and drain grating along the pit.
  batch.add('brick', box(SIDE * 2, 2.2, FRONT - EDGE - .1), { p: [0, -1.2, (FRONT + EDGE) / 2 + .05], tint: 0x5a5e5c });
  for (let x = -SIDE; x < SIDE - .1; x += 1.4) {
    for (let z = EDGE + .42; z < FRONT - .1; z += 1.25) {
      batch.add('floor', box(1.385, .1, 1.235), { p: [x + .7, -.05, z + .62], tint: new T.Color().setScalar(.75 + r() * .4) });
      for (const [dx, dz] of [[.08, .08], [1.32, .08], [.08, 1.17], [1.32, 1.17]]) batch.add('plate', rivet, { p: [x + dx, .002, z + dz] });
    }
  }
  batch.add('iron', box(SIDE * 2, .06, .24), { p: [0, -.06, EDGE + .26], tint: 0x202020 });
  for (let x = -SIDE; x < SIDE; x += .075) batch.add('plate', box(.028, .05, .24), { p: [x, -.025, EDGE + .26] });
  batch.add('girder', box(SIDE * 2, .16, .14), { p: [0, -.05, EDGE + .07] });

  // Guard rails, left open in front of the wheel where the fitters work.
  for (const [from, to] of [[-SIDE, -2.55], [2.35, SIDE]]) {
    for (let x = from + .1; x <= to; x += (to - from - .2) / 2) rod(batch, 'iron', [x, 0, EDGE + .08], [x, 1.02, EDGE + .08], .025);
    rod(batch, 'girder', [from, 1.02, EDGE + .08], [to, 1.02, EDGE + .08], .03, { seg: 8, tint: redLead });
    rod(batch, 'iron', [from, .55, EDGE + .08], [to, .55, EDGE + .08], .018);
  }
  const link = new T.TorusGeometry(.034, .008, 4, 8);
  const chain = (x, y, z, n) => { for (let i = 0; i < n; i++) batch.add('iron', link, { p: [x + (r() - .5) * .008, y - i * .052, z], r: [0, i % 2 * PI / 2, 0] }); };
  chain(-2.55, .98, EDGE + .08, 17);                 // the guard chain, unhooked and hanging
  chain(1.95, 5.75, -2.1, 62);                       // hoist
  batch.add('iron', new T.TorusGeometry(.09, .022, 6, 14, PI * 1.5), { p: [1.95, 2.46, -2.1], r: [0, 0, PI * .75] });
  batch.add('girder', box(.22, .26, .14), { p: [1.95, 5.75, -2.1] });

  // Mains, risers and two handwheels.
  function main(points, radius, flanges) {
    batch.add('girder', tube(points, radius, 48, 12), { tint: 0xc8c0b4 });
    for (const [p, axis] of flanges) {
      const turn = axis === 'x' ? [0, PI / 2, 0] : axis === 'y' ? [PI / 2, 0, 0] : [0, 0, 0];
      batch.add('plate', new T.TorusGeometry(radius + .025, .045, 6, 24), { p, r: turn });
      for (let i = 0; i < 8; i++) {
        const c = Math.cos(i * PI / 4) * (radius + .03), s = Math.sin(i * PI / 4) * (radius + .03);
        batch.add('iron', rivet, { p: axis === 'x' ? [p[0] + .05, p[1] + c, p[2] + s] : axis === 'y' ? [p[0] + c, p[1] + .05, p[2] + s] : [p[0] + c, p[1] + s, p[2] + .05] });
      }
    }
  }
  main([[-SIDE, .45, BACK + .42], [0, .45, BACK + .42], [SIDE, .45, BACK + .42]], .28, [-4, -2, 0, 2, 4].map(x => [[x, .45, BACK + .42], 'x']));
  main([[SIDE - .32, 2.75, BACK], [SIDE - .32, 2.75, 0], [SIDE - .32, 2.75, FRONT]], .17, [-4.4, -1.8, .8, 3.4].map(z => [[SIDE - .32, 2.75, z], 'z']));
  main([[-SIDE + .3, 1.55, BACK], [-SIDE + .3, 1.55, 0], [-SIDE + .3, 1.55, FRONT]], .12, [-2.6, 0, 2.6].map(z => [[-SIDE + .3, 1.55, z], 'z']));
  for (const [x, z, rad] of [[4.95, -4.9, .24], [-4.9, -5.0, .17], [-5.25, -.9, .09], [5.3, .5, .11]]) {
    batch.add('girder', cyl(rad, rad, 8, 16), { p: [x, 1.8, z], tint: 0xb4aca0 });
    for (const y of [-.2, 1.1, 2.4, 3.9]) batch.add('plate', cyl(rad + .04, rad + .04, .09, 16), { p: [x, y, z] });
  }
  function valve(x, y, z, turn, size) {
    const m = at(x, y, z).multiply(new T.Matrix4().makeRotationY(turn));
    const put = (name, g, q) => batch.add(name, g, { matrix: q ? m.clone().multiply(q) : m, tint: name === 'girder' ? redLead : 0xffffff });
    put('girder', new T.TorusGeometry(size, size * .1, 8, 28));
    put('girder', cyl(size * .18, size * .18, size * .3, 10), new T.Matrix4().makeRotationX(PI / 2));
    for (let i = 0; i < 3; i++) put('girder', box(size * 2, size * .09, size * .07), new T.Matrix4().makeRotationZ(i * PI / 3));
    put('iron', cyl(.03, .03, .3, 8), at(0, 0, -.15).multiply(new T.Matrix4().makeRotationX(PI / 2)));
  }
  valve(3.5, 1.15, BACK + .86, 0, .3);
  valve(SIDE - .62, 1.6, -.5, -PI / 2, .24);
  rod(batch, 'girder', [SIDE - .32, 2.75, -.5], [SIDE - .32, 0, -.5], .08, { seg: 10 });

  // Catwalk under the roof beams, along the back and the right, and the ladder up to it.
  const walkY = 3.72;
  for (let x = -SIDE + .05; x < SIDE; x += .13) batch.add('plate', box(.05, .045, .85), { p: [x, walkY, BACK + .45] });
  for (let z = BACK + .9; z < 1.5; z += .13) batch.add('plate', box(.85, .045, .05), { p: [SIDE - .45, walkY, z] });
  batch.add('girder', box(SIDE * 2 - .9, .14, .07), { p: [-.45, walkY - .05, BACK + .9] });
  batch.add('girder', box(.07, .14, 1.5 - BACK - .9), { p: [SIDE - .9, walkY - .05, (1.5 + BACK + .9) / 2] });
  for (let x = -SIDE + .4; x < SIDE - .9; x += 1.25) {
    rod(batch, 'iron', [x, walkY, BACK + .9], [x, walkY + .95, BACK + .9], .022);
    rod(batch, 'girder', [x, walkY - .7, BACK + .05], [x, walkY - .06, BACK + .8], .035);
  }
  for (let z = BACK + .9; z <= 1.5; z += 1.2) rod(batch, 'iron', [SIDE - .9, walkY, z], [SIDE - .9, walkY + .95, z], .022);
  for (const h of [.95, .5]) {
    rod(batch, 'iron', [-SIDE, walkY + h, BACK + .9], [SIDE - .9, walkY + h, BACK + .9], .022);
    rod(batch, 'iron', [SIDE - .9, walkY + h, BACK + .9], [SIDE - .9, walkY + h, 1.5], .022);
  }
  for (const x of [-4.05, -3.65]) rod(batch, 'iron', [x, -1.6, BACK + 1.02], [x, walkY + 1, BACK + 1.02], .028);
  for (let y = -1.4; y < walkY; y += .29) rod(batch, 'iron', [-4.05, y, BACK + 1.02], [-3.65, y, BACK + 1.02], .016);

  // The tall window the cold comes through: iron bars over wet glass.
  const WIN = V(-1.5, 2.6, BACK + .05);
  const glass = kit.own(new T.MeshBasicMaterial({
    map: kit.own(L.canvasTexture(256, 384, (g, W, H) => {
      const sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#c4ced4'); sky.addColorStop(.65, '#7d8a92'); sky.addColorStop(1, '#3c464c');
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(14,20,24,.8)';   // roofs and a crane beyond
      for (let x = 0; x < W; x += 34) { const h = 40 + r() * 70; g.fillRect(x, H - h, 32, h); g.fillRect(x + 8, H - h - 14, 7, 14); }
      g.fillRect(176, 90, 6, 260); g.fillRect(70, 96, 130, 5);
      const q = L.rng(7);
      for (let i = 0; i < 900; i++) r(); // the room's later jitter and its baked light count on this
      for (let i = 0; i < 700; i++) { // beads standing on the glass: a dark top, a bright foot
        const x = q() * W, y = q() * H, a = .4 + q() * q() * q() * 2.4;
        g.fillStyle = 'rgba(20,28,34,.35)'; g.beginPath(); g.ellipse(x, y, a, a * 1.25, 0, 0, 7); g.fill();
        g.fillStyle = `rgba(235,242,246,${.15 + q() * .45})`; g.beginPath(); g.ellipse(x, y + a * .45, a * .6, a * .45, 0, 0, 7); g.fill();
      }
      for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(20,16,10,${r() * .2})`; g.beginPath(); g.arc(r() * W, r() < .5 ? r() * 40 : H - r() * 50, 4 + r() * 22, 0, 7); g.fill(); }
    })),
  }));
  const pane = new T.Mesh(kit.own(new T.PlaneGeometry(1.7, 2.5)), glass);
  pane.position.copy(WIN);
  group.add(pane);
  for (let x = -.85; x <= .86; x += .34) batch.add('iron', box(Math.abs(x) > .8 ? .11 : .035, 2.6, .08), { p: [WIN.x + x, WIN.y, WIN.z + .06] });
  for (let y = -1.25; y <= 1.26; y += .5) batch.add('iron', box(1.8, Math.abs(y) > 1.2 ? .12 : .035, .08), { p: [WIN.x, WIN.y + y, WIN.z + .07] });
  batch.add('brick', box(2.1, .2, .26), { p: [WIN.x, WIN.y - 1.38, BACK + .13] });

  // The tide staff by the wheel: enamel boards in feet, stained up to where the water has been.
  kit.std('staff', {
    roughness: .6, color: 0x8c8c86,
    map: kit.own(L.canvasTexture(96, 768, (g, W, H) => {
      g.fillStyle = '#cfc9b4'; g.fillRect(0, 0, W, H);
      g.font = 'bold 40px Georgia'; g.textAlign = 'center';
      for (let i = 0; i < 24; i++) { g.fillStyle = i % 2 ? '#1c1e1c' : '#8c2c1e'; g.fillRect(0, i * 32, i % 4 ? 26 : 46, 5); if (i % 4 === 0) g.fillText(String(9 - i / 4), 70, i * 32 + 24); }
      const stain = g.createLinearGradient(0, H * .45, 0, H);
      stain.addColorStop(0, 'rgba(60,50,20,0)'); stain.addColorStop(.1, 'rgba(60,50,20,.55)'); stain.addColorStop(1, 'rgba(25,30,18,.8)');
      g.fillStyle = stain; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(90,45,20,${r() * .6})`; g.beginPath(); g.arc(r() * W, r() * H, r() * 5, 0, 7); g.fill(); }
    })),
  });
  batch.add('timber', box(.3, 3.2, .1), { p: [2.4, -.6, -3.97] });
  batch.add('staff', new T.PlaneGeometry(.22, 2.6), { p: [2.4, -.35, -3.91], keepUV: true });

  // The iron steps the water climbs, one by one.
  TREADS.forEach((y, i) => {
    const z = -2.42 + i * .28;
    batch.add('plate', box(.72, .05, .27), { p: [2.1, y - .025, z], tint: 0xd0c8bc });
    batch.add('girder', box(.74, .035, .025), { p: [2.1, y - .02, z + .14], tint: 0xffffff });
    batch.add('plate', box(.72, .17, .02), { p: [2.1, y - .135, z - .13], tint: 0x807870 });
    for (let k = 0; k < 6; k++) batch.add('iron', rivet, { p: [1.82 + k * .11, y + .004, z + .06] });
  });
  for (const x of [1.74, 2.46]) rod(batch, 'girder', [x, -.8, -2.62], [x, -.04, -1.45], .03);

  // The wheel's footing: an A-frame in front, a pier behind.
  const W = V(-.25, 1.25, -3), R = 2;
  for (const z of [-2.42, -3.58]) {
    for (const s of [-1, 1]) rod(batch, 'girder', [W.x + s * 1.05, -2.2, z], [W.x + s * .1, W.y, z], .085, { seg: 8 });
    rod(batch, 'girder', [W.x - .6, -.5, z], [W.x + .6, -.5, z], .05);
    batch.add('plate', box(.42, .3, .16), { p: [W.x, W.y - .03, z] });
    for (const dx of [-.14, .14]) batch.add('iron', cyl(.035, .035, .06, 6), { p: [W.x + dx, W.y + .15, z] });
  }
  batch.add('iron', cyl(.09, .09, 1.45, 14), { p: [W.x, W.y, W.z], r: [PI / 2, 0, 0] });

  // Pressure dial on its standpipe, the mug left on top of it.
  const G = V(1.55, 1.27, -.8);
  rod(batch, 'girder', [G.x, 0, G.z], [G.x, G.y - .15, G.z], .055, { seg: 12 });
  batch.add('plate', cyl(.13, .15, .06, 16), { p: [G.x, .03, G.z] });
  batch.add('brass', cyl(.075, .075, .09, 12), { p: [G.x, G.y - .26, G.z] });
  batch.add('iron', cyl(.235, .235, .11, 32), { p: [G.x, G.y, G.z], r: [PI / 2, 0, 0] });
  batch.add('brass', new T.TorusGeometry(.215, .022, 8, 40), { p: [G.x, G.y, G.z + .058] });
  for (let i = 0; i < 6; i++) batch.add('brass', rivet, { p: [G.x + Math.cos(i * PI / 3 + .3) * .215, G.y + Math.sin(i * PI / 3 + .3) * .215, G.z + .08] });
  batch.add('iron', box(.22, .025, .16), { p: [G.x, G.y + .24, G.z] });
  const dialFace = kit.own(new T.MeshStandardMaterial({
    roughness: .3,
    map: kit.own(L.canvasTexture(256, 256, (g, S) => {
      g.fillStyle = '#d8d0b6'; g.fillRect(0, 0, S, S);
      g.translate(128, 128);
      g.strokeStyle = '#8c2c1e'; g.lineWidth = 9; g.beginPath(); g.arc(0, 0, 102, -.35, PI * .25); g.stroke();
      g.strokeStyle = g.fillStyle = '#1c1a16'; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let i = 0; i <= 50; i++) {
        const a = PI * .75 + i / 50 * PI * 1.5, big = i % 5 === 0;
        g.lineWidth = big ? 3.5 : 1.2; g.beginPath(); g.moveTo(Math.cos(a) * (big ? 92 : 99), Math.sin(a) * (big ? 92 : 99)); g.lineTo(Math.cos(a) * 108, Math.sin(a) * 108); g.stroke();
        if (big) { g.font = 'bold 17px Georgia'; g.fillText(String(i * 2), Math.cos(a) * 74, Math.sin(a) * 74); }
      }
      g.font = '13px Georgia'; g.fillText('LOW BELL PUMP HALL', 0, 40); g.fillText('lb. per sq. in.', 0, -34); g.fillText('No. 3 WHEEL', 0, 62);
      for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(110,70,30,${r() * .25})`; g.beginPath(); g.arc((r() - .5) * 250, (r() - .2) * 140, r() * 9, 0, 7); g.fill(); }
    })),
  }));
  const face = new T.Mesh(kit.own(new T.CircleGeometry(.2, 40)), dialFace);
  face.position.set(G.x, G.y, G.z + .06);
  const needle = new T.Mesh(kit.own(new T.ConeGeometry(.01, .2, 4).translate(0, .065, 0)), kit.materials.tar);
  needle.geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(needle.geometry.attributes.position.count * 3).fill(1), 3));
  needle.position.set(G.x, G.y, G.z + .072);
  group.add(face, needle);

  // Chipped white enamel with a blue rim.
  kit.std('mug', {
    roughness: .22, side: T.DoubleSide,
    map: kit.own(L.canvasTexture(256, 128, (g, W, H) => {
      g.fillStyle = '#d5d6cc'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#1e3450'; g.fillRect(0, H * .32, W, H * .3);
      for (let i = 0; i < 26; i++) {
        const x = r() * W, y = i < 16 ? H * (.36 + (r() - .5) * .14) : r() * H, s = 1.5 + r() * (i < 16 ? 5 : 3);
        g.fillStyle = '#6b4a30'; g.beginPath(); g.ellipse(x, y, s * 1.3, s, r() * 3, 0, 7); g.fill();
        g.fillStyle = '#17120e'; g.beginPath(); g.ellipse(x, y, s * .8, s * .55, r() * 3, 0, 7); g.fill();
      }
    })),
  });
  const MUG = V(G.x - .02, G.y + .253, G.z + .01);
  const profile = [[0, 0], [.044, 0], [.051, .008], [.051, .105], [.055, .11], [.051, .114], [.046, .108], [.046, .012], [0, .012]];
  batch.add('mug', new T.LatheGeometry(profile.map(p => new T.Vector2(...p)), 28), { p: MUG.toArray(), keepUV: true });
  batch.add('mug', new T.TorusGeometry(.03, .009, 8, 18, PI * 1.15), { p: [MUG.x + .05, MUG.y + .058, MUG.z], r: [0, 0, -PI * .575] });
  batch.add('iron', new T.CircleGeometry(.046, 24).rotateX(-PI / 2), { p: [MUG.x, MUG.y + .07, MUG.z], tint: 0x302418 });

  // The fitter's bench, mid-job.
  const B = V(-2.55, .86, -.55);
  for (let i = 0; i < 3; i++) batch.add('timber', slab(1.25, .07, .21, .012), { p: [B.x, B.y - .035, B.z - .22 + i * .22], tint: i === 1 ? 0xb0a090 : 0xffffff });
  for (const dx of [-.55, .55]) for (const dz of [-.25, .25]) batch.add('iron', slab(.06, .8, .06, .01), { p: [B.x + dx, .4, B.z + dz] });
  batch.add('iron', slab(1.15, .04, .5, .008), { p: [B.x, .25, B.z] });
  rod(batch, 'plate', [B.x - .42, .875, B.z + .15], [B.x - .06, .875, B.z + .05], .018, { seg: 8 });
  batch.add('plate', new T.TorusGeometry(.045, .016, 6, 12, PI * 1.5), { p: [B.x - .46, .875, B.z + .162], r: [PI / 2, 0, 2.6] });
  batch.add('brass', cyl(.055, .065, .13, 14), { p: [B.x + .18, .925, B.z - .12] });
  rod(batch, 'brass', [B.x + .18, .98, B.z - .12], [B.x + .34, 1.1, B.z - .08], .008);
  batch.add('girder', slab(.22, .045, .29, .012), { p: [B.x - .3, .885, B.z - .1], r: [0, -.35, 0], tint: redLead });   // the log book

  batch.model(models.Barrel_01, { p: [-4.4, 0, -.7], tint: 0x6a6660 });
  batch.model(models.Barrel_01, { p: [-4.75, 0, .2], r: [0, 2, 0], tint: 0x56544e });

  // Three lanterns: one behind the wheel by the far wall, one each side, all on brackets.
  const hang = (x, y, z, wallX, wallZ, options) => {
    rod(batch, 'iron', [x, y + .42, z], [wallX, y + .42, wallZ], .022);
    rod(batch, 'iron', [(x + wallX) / 2, y + .42, (z + wallZ) / 2], [wallX, y, wallZ], .016);
    rod(batch, 'iron', [x, y + .42, z], [x, y + .2, z], .008);
    const lamp = L.lantern(kit, batch, group, [x, y, z], options);
    lamp.light.color.set(LAMP);
    lamp.glow.visible = false;   // no painted halo: the lens bloom is glow enough, and it costs a draw
    return lamp;
  };
  const practicals = [
    hang(3.0, 2.05, -4.7, 3.0, BACK, { power: 30, distance: 12, size: 1.15 }),
    hang(-4.5, 2.25, -.9, -SIDE, -.9, { power: 27, distance: 13 }),
    hang(4.5, 2.15, -.3, SIDE, -.3, { power: 18, distance: 11 }),
    // two on the near wall, behind whoever is looked at from the wheel's side
    hang(-3.4, 2.15, FRONT - .55, -3.4, FRONT, { power: 16, distance: 9 }),
    hang(2.8, 2.15, FRONT - .55, 2.8, FRONT, { power: 18, distance: 10 }),
  ];
  // and one let down on its chain near where people stand to talk: what their faces are lit by
  const near = L.lantern(kit, batch, group, [-1.75, 2.4, 1.4], { power: 14, distance: 7 });
  near.light.color.set(LAMP);
  near.glow.visible = false;
  rod(batch, 'iron', [-1.75, 2.62, 1.4], [-1.75, 5.73, 1.4], .009);
  practicals.push(near);
  for (const scene of Object.values(models)) scene.traverse(o => { if (o.isMesh) o.material.userData.noShadow = true; });
  for (const name of ['staff', 'mug']) kit.materials[name].userData.noShadow = true;
  batch.build(group);
  // Nothing fixed gives a shadow worth drawing twice; the wheel (and the people) do.
  for (const o of group.children) o.castShadow = false;
  L.blockers(kit, group, [
    [SIDE * 2, 9, .3, 0, 2.3, BACK - .15], [SIDE * 2, 9, .3, 0, 2.3, FRONT + .15],
    [.3, 9, FRONT - BACK, -SIDE - .15, 2.3, (FRONT + BACK) / 2], [.3, 9, FRONT - BACK, SIDE + .15, 2.3, (FRONT + BACK) / 2],
  ]);

  // The wheel: two rims on eight spokes a side, sixteen paddles. One is new wood.
  const wheel = new T.Group();
  wheel.position.copy(W);
  const spin = L.createBatch(kit);
  const shroud = new T.Shape().absarc(0, 0, R, 0, PI * 2);
  shroud.holes.push(new T.Path().absarc(0, 0, R - .24, 0, PI * 2, true));
  const band = new T.ExtrudeGeometry(shroud, { depth: .05, curveSegments: 48, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 1 });
  for (const z of [-.4, .4]) {
    const out = Math.sign(z);
    const rim = band.clone(), at_ = rim.attributes.position;
    for (let i = 0; i < at_.count; i++) {
      const x = at_.getX(i), y = at_.getY(i), t = Math.atan2(y, x), k = 1 + (Math.sin(t * 23 + z * 9) * .5 + Math.sin(t * 57 + z) * .3 + Math.sin(t * 7) * .2) * .014;
      at_.setXYZ(i, x * k, y * k, at_.getZ(i));
    }
    rim.computeVertexNormals();
    spin.add('girder', rim, { p: [0, 0, z - .025], tint: 0xd8d0c4 });
    for (let i = 0; i < 70; i++) {
      // grown thickest on one side, where the wheel stood idle in the water
      const t = r() * PI * 2, big = (.012 + r() * r() * .05) * (1 + .8 * Math.max(0, Math.cos(t - 4.2))), out = R + big * .25 - r() * r() * .2;
      spin.add('weed', new T.IcosahedronGeometry(big, 0), { p: [Math.cos(t) * out, Math.sin(t) * out, z + (r() - .5) * .08], r: [r() * 3, r() * 3, t], s: [1.5, .7, 1] });
    }
    spin.add('girder', new T.TorusGeometry(R * .62, .035, 8, 56), { p: [0, 0, z], tint: redLead });
    spin.add('girder', cyl(.34, .34, .1, 28), { p: [0, 0, z], r: [PI / 2, 0, 0] });
    for (let i = 0; i < 8; i++) {
      const a = i * PI / 4;
      spin.add('girder', new T.BoxGeometry(R - .4, .15, .06, 24, 3, 1), { tint: i === 5 ? 0xffffff : redLead, p: [Math.cos(a) * (R + .16) / 2, Math.sin(a) * (R + .16) / 2, z], r: [0, 0, a] });
      spin.add('girder', rivet, { p: [Math.cos(a) * .24, Math.sin(a) * .24, z + out * .06], s: 1.6 });
    }
    for (let i = 0; i < 48; i++) for (const d of [.05, .19]) spin.add('girder', rivet, { p: [Math.cos(i * PI / 24) * (R - d), Math.sin(i * PI / 24) * (R - d), z + out * .04] });
  }
  // Paddles: three boards each, every one its own width and warp, ends chewed by forty years of the race.
  // A couple are split short, one is gone, one is new wood.
  const jig = (g, amount, ragged = 0) => {
    const p = g.attributes.position, seed = r() * 9;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = Math.sin((z + seed) * 31.7) * .6 + Math.sin((z + seed) * 77.3 + y * 40) * .4;
      p.setXYZ(i, x + (x > .2 ? n * ragged : 0), y + Math.sin(z * 5 + seed) * amount + Math.sin(x * 9 + seed * 3) * amount * .6, z);
    }
    g.computeVertexNormals();
    return g;
  };
  for (let i = 0; i < 16; i++) {
    const a = i * PI / 8, c = Math.cos(a), s = Math.sin(a);
    const tone = .5 + r() * .5;
    let z = -.45;
    for (let k = 0; k < 3; k++) {
      const wide = k < 2 ? .24 + r() * .12 : .45 - z, at = z + wide / 2;
      z += wide;
      if (i === 11 && k === 1) continue;
      const short = (i + k * 5) % 13 === 4 ? .14 + r() * .08 : r() * .035;
      spin.add('timber', jig(new T.BoxGeometry(.46 - short, .055 + r() * .035, wide - .012 - r() * .012, 10, 1, 8), .006 + r() * .008, .018 + (short > .1 ? .04 : 0)), {
        p: [c * (R - .04 - short / 2), s * (R - .04 - short / 2), at], r: [(r() - .5) * .03, 0, a + (r() - .5) * .08],
        tint: i === 3 && k === 1 ? new T.Color(0xd8bc98) : new T.Color().setScalar(tone * (.8 + r() * .35)) });
    }
    spin.add('girder', box(.05, .1, .86), { p: [c * R * .62, s * R * .62, 0], r: [0, 0, a] });
    // the straps that hold the boards to the rims
    for (const side of [-.34, .34]) spin.add('girder', box(.3, .015, .05), { p: [c * (R - .12) - s * .055, s * (R - .12) + c * .055, side], r: [0, 0, a], tint: redLead });
    // weed caught on the lips
    const mass = i % 5 === 2 || i % 7 === 3;
    for (let k = 0, n = mass ? 22 : 2 + (r() * 5 | 0); k < n; k++) {
      const at = mass ? .18 + (r() - .5) * .3 : (r() - .5) * .82, long = .08 + r() * r() * (mass ? .6 : .34), out = R + .15, drift = (r() - .5) * .14;
      spin.add('weed', tube([[c * out, s * out, at], [c * (out + long * .25) + s * long * .5, s * (out + long * .25) - c * long * .5, at + drift * .5],
        [c * (out + long * .15) + s * long, s * (out + long * .15) - c * long, at + drift]], .006 + r() * .012, 8, 4));
    }
  }
  spin.build(wheel);
  // Grime by the vertex: rust blooms, black where the race soaks it, green slime, dark in every joint.
  const speck = (x, y, z) => {
    const h = (i, j, k) => { const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = [x - i, y - j, z - k].map(t => t * t * (3 - 2 * t));
    const mix = (u, v, t) => u + (v - u) * t;
    return mix(mix(mix(h(i, j, k), h(i + 1, j, k), f[0]), mix(h(i, j + 1, k), h(i + 1, j + 1, k), f[0]), f[1]),
      mix(mix(h(i, j, k + 1), h(i + 1, j, k + 1), f[0]), mix(h(i, j + 1, k + 1), h(i + 1, j + 1, k + 1), f[0]), f[1]), f[2]);
  };
  for (const mesh of wheel.children) {
    const g = /** @type {T.Mesh} */ (mesh).geometry, p = g.attributes.position, tint = g.attributes.color;
    if (mesh.name === 'weed' || !tint) continue;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), out = Math.hypot(x, y);
      const blot = speck(x * 3.1, y * 3.1, z * 3.1), fine = speck(x * 14, y * 14, z * 14);
      let k = .45 + .85 * blot * blot + .25 * fine;
      k *= out > R - .3 && out < R - .14 ? .45 : 1;                 // where the boards pass into the rims
      k *= Math.abs(Math.abs(z) - .37) < .05 && out > R - .3 ? .55 : 1;
      k *= out < .55 ? .5 + out : 1;                                // old grease about the hub
      const slime = Math.max(0, speck(x * 2 + 7, y * 2, z * 2) - .45) * 2.4 * Math.min(1, Math.max(0, out - R * .55));
      tint.setXYZ(i, tint.getX(i) * k * (1 - .55 * Math.min(1, slime)), tint.getY(i) * k * (1 - .25 * Math.min(1, slime)), tint.getZ(i) * k * (1 - .6 * Math.min(1, slime)));
    }
    /** @type {T.Mesh} */ (mesh).geometry = g;
  }
  wheel.name = 'wheel';
  group.add(wheel);

  // Black water in the pit, mirroring the lamps and the wheel.
  const low = kit.quality === 'low';
  const mirror = L.createMirror(kit, WATER, low ? 320 : 448, low ? 180 : 252);
  const lampSet = L.lampUniforms(practicals.map(x => ({ p: x.p, color: LAMP, power: x.power * .14 })));
  const lampColors = lampSet.lampCol.value.map(c => c.clone());
  const water = L.createWater(kit, { y: WATER, size: 12.4, time, lamps: lampSet, mirror, fog, swell: .7, sky: [0x1d2124, 0x0b0d0f], rain: 0 });
  water.position.z = .2;          // under the floor too, for when it comes over
  group.add(water);
  // The story's boards, bench things and walk-ons (sump-stage.js).
  const props = new T.Group();
  props.name = 'story';
  group.add(props);
  const stage = createStage(kit, props);
  const staged = await stageSump(kit, props, stage, models, { bench: B, gauge: G, wheel: W, window: WIN });
  // The reflection is redrawn every third frame. It only needs the walls, pipes, wheel and staff;
  // the floor things and the people join once the water has come over the plates.
  const tall = ['brick', 'plate', 'girder', 'iron', 'staff', 'bulb', 'lampMetal', 'lampGlow', 'stormGlass'];
  const floorThings = group.children.filter((/** @type {any} */ o) => o.isMesh && o.material.visible&& !tall.includes(o.name) && o !== water);
  let flooded = false;
  const reflection = {
    render(scene, camera, hidden) {
      const dry = flooded ? [] : [...floorThings, props, ...scene.children.filter(o => o.isGroup && o !== group && o.visible)];
      mirror.render(scene, camera, [...hidden, ...dry]);
    },
  };

  // Pale green light under the waterline behind the wheel: a lamp, the spray it catches, and the pool it makes.
  const green = new T.PointLight(GREEN, 0, 8, 2);
  green.position.set(-.3, -.75, -4.4);
  group.add(green);
  const glowing = { value: 0 };
  const glowCard = (w, h, cx, cy, size) => {
    const mesh = new T.Mesh(kit.own(new T.PlaneGeometry(w, h)), kit.own(new T.ShaderMaterial({
      uniforms: { strength: glowing, time, tint: { value: new T.Color(GREEN) }, centre: { value: new T.Vector2(cx, cy) }, size: { value: size } },
      vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float strength, time, size; uniform vec3 tint; uniform vec2 centre; varying vec2 u;
        void main(){
          vec2 q = (u - centre) * 2.;
          float a = exp(-dot(q, q) * 3.) * smoothstep(0., .2, min(min(u.x, 1. - u.x), min(u.y, 1. - u.y)));
          a *= .86 + .14 * sin(u.x * 23. + time * 1.3) * sin(u.y * 17. - time * .9 + sin(u.x * 9. + time * .5));
          gl_FragColor = vec4(tint * a * strength * size, 1.);
        }`,
      transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    })));
    mesh.name = 'bulb';   // so the pit's mirror takes it
    mesh.raycast = () => {};
    group.add(mesh);
    return mesh;
  };
  const spray = glowCard(5.6, 4.4, .5, .3, .55);
  spray.position.set(W.x, .9, -4.7);
  const pool = glowCard(5, 2.8, .5, .5, .5);
  pool.rotation.x = -PI / 2;
  pool.position.set(W.x, WATER + .006, -4.1);

  // The same light thrown forward through the wheel: its shadow, huge and turning, on whatever the camera faces
  // (bench, stairs, the wall behind the camera, people's backs). No shadow map: a picture of the wheel as cookie.
  const thrown = new T.SpotLight(GREEN, 0, 0, 1.3, .6, 1);
  thrown.position.set(W.x, 1.7, -5.45);
  thrown.target.position.set(W.x, .9, 3);
  thrown.map = kit.own(L.canvasTexture(256, 256, (g, S) => {
    const c = S / 2;
    g.fillStyle = '#6a6a6a'; g.fillRect(0, 0, S, S);
    g.fillStyle = '#fff'; g.beginPath(); g.arc(c, c, c * .62, 0, 7); g.fill();
    g.filter = 'blur(2px)';
    g.strokeStyle = g.fillStyle = '#000';
    for (const [rad, wide] of [[.62, 11], [.4, 5], [.11, 16]]) { g.lineWidth = wide; g.beginPath(); g.arc(c, c, c * rad, 0, 7); g.stroke(); }
    for (let i = 0; i < 16; i++) {
      const a = i * PI / 8, x = Math.cos(a), y = Math.sin(a);
      g.lineWidth = 9; g.beginPath(); g.moveTo(c + x * c * .6, c + y * c * .6); g.lineTo(c + x * c * .72, c + y * c * .72); g.stroke();
      if (i % 2) continue;
      g.lineWidth = 8; g.beginPath(); g.moveTo(c, c); g.lineTo(c + x * c * .62, c + y * c * .62); g.stroke();
    }
  }));
  group.add(thrown, thrown.target);

  const falling = createFalling(kit, W, R, time);
  group.add(falling.mesh);
  lampSet.lampPos.value[practicals.length].copy(green.position).setY(WATER + .3);

  const hemi = new T.HemisphereLight(0x4a5e6a, 0x2a1e14, .22);
  // Window light, raking through the spokes so their shadows sweep the floor.
  const sun = L.createSpotKey({ color: 0x9fb8cc, intensity: 45, distance: 16, angle: .72, size: 512 });
  sun.position.set(WIN.x - .3, 3.45, -5.35);
  sun.target.position.set(.5, -.1, .2);
  const spill = new T.PointLight(0x7f9cb0, 7, 7, 2);
  spill.position.set(WIN.x, 2.7, BACK + .6);
  // Grey light from the roof lanterns overhead once it is day; dark at night.
  const roof = new T.DirectionalLight(0xd2d8da, 0);
  roof.position.set(-2, 6, 4);
  group.add(hemi, sun, sun.target, spill, roof);

  const skies = {
    night: { glass: [.16, .22, .29], sun: [0x9fb8cc, 45], spill: 8, hemi: [0x4a5e6a, 0x2a1e14, .22], roof: 0, fog: 0x0a1014, lamps: true, exposure: 1.45 },
    first: { glass: [.62, .66, .74], sun: [0xc6cddc, 90], spill: 15, hemi: [0x8a96a4, 0x3a2e22, .7], roof: .5, fog: 0x151a1f, lamps: true, exposure: 1.4 },
    day: { glass: [1.15, 1.18, 1.2], sun: [0xdde3e6, 130], spill: 26, hemi: [0xc4ccd0, 0x6a5e50, 2], roof: 2.6, fog: 0x2c3234, lamps: false, exposure: 1.45 },
  };
  // ---------- what a shot or a story piece may change (round2/leads/afterlight/places/HOOKS.md) ----------
  let port = 0, held = null, node = '', since = null, rate = SPEED, goal = SPEED, angle = 0, night = true, graded = false;
  const nearHome = near.light.position.clone();
  const apply = metres => {
    const y = WATER + Math.max(0, Math.min(.9, metres)) * RISE;
    water.position.y = mirror.height = falling.level.value = y;
    pool.position.y = y + .006;
    flooded = y > -.05;
  };
  // Every view but the two-shot by the wheel (pump-entry, lit by the ray tracing team) gets the pump house's
  // own light: the green water behind, the far lantern low, nothing flat.
  const lampTo = (lamp, k) => lamp.light.color.set(LAMP).multiplyScalar(k);
  const grade = () => {
    const on = graded = night && node !== 'pump-entry';
    green.intensity = on ? 9 : 0;
    thrown.intensity = on ? 7 : 0;
    glowing.value = on ? 1 : 0;
    lampSet.lampCol.value[practicals.length].setFromColor(new T.Color(GREEN)).multiplyScalar(on ? 1.6 : 0);
    // the two warm lamps on the right are low in every scene: the brick behind people must not out-shine them
    if (night) { hemi.intensity = on ? .1 : .16; lampTo(practicals[0], .55); lampTo(practicals[2], .8); lampTo(near, on ? .6 : 1); }
    if (group.parent) /** @type {any} */ (group.parent).environmentIntensity =on ? .2 : .6;
    set.rig = on ? { key: .45, rim: .8 } : undefined;
  };

  const set = {
    group, fog, time, practicals, background,
    /** the tide wheel: rad/s (0 stops it), reached smoothly */
    turn(speed = SPEED) { goal = speed; },
    /** water over the n-th iron step (1..4) until the scene changes; 0 or nothing: the tide again */
    step(n = 0) { held = n ? STEP_AT[Math.min(4, n)] : null; apply(held ?? port); },
    /** moves.js passes a move's `wheel` here: {ear: [x, y, z]} is a lamp behind an ear, the face left dark */
    hold(want) {
      near.light.position.copy(nearHome);
      if (!graded) return;
      lampTo(near, .6);
      set.rig = { key: .45, rim: .8 };
      if (!want?.ear) return;
      near.light.position.set(.../** @type {[number, number, number]} */ (want.ear));
      lampTo(near, .16);
      set.rig = { key: .12, rim: .3 };
    },
    exposure: 1.45,
    envIntensity: .6,
    envAt: [0, 1.6, .3],
    mirrors: [reflection, { render() {} }, { render() {} }],
    hide: [water, spray, pool, falling.mesh],
    light(mode) {
      const sky = skies[mode] ?? skies.day;
      glass.color.setRGB(...sky.glass);
      sun.color.set(sky.sun[0]); sun.intensity = sky.sun[1];
      spill.intensity = sky.spill;
      hemi.color.set(sky.hemi[0]); hemi.groundColor.set(sky.hemi[1]); hemi.intensity = sky.hemi[2];
      roof.intensity = sky.roof;
      fog.color.set(sky.fog); background.set(sky.fog);
      set.exposure = sky.exposure;
      // Lamps out by colour: index.js owns their intensity, and a hidden light would recompile.
      for (const lamp of practicals) lamp.light.color.set(sky.lamps ? LAMP : 0);
      lampSet.lampCol.value.forEach((c, i) => c.copy(lampColors[i]).multiplyScalar(sky.lamps ? 1 : 0));
      kit.materials.bulb.color.setRGB(...(sky.lamps ? [8, 4.8, 2.2] : [.2, .16, .12]));
      night = mode === 'night';
      grade();
    },
    water(metres = 0) {
      port = metres;
      apply(held ?? port);
    },
    write(entries, current) {
      stage.write(entries, current);
      if ((current?.id ?? '') !== node) { node = current?.id ?? ''; held = since = null; goal = SPEED; apply(port); }
      grade();
    },
    choose: staged.choose,
    clock: staged.setClock,
    tick(t, dt = .016, camera) {
      rate += (goal - rate) * Math.min(1, dt * 1.6);
      angle -= rate * dt;
      // it labours: a slow catch and release, the groan
      wheel.rotation.z = angle - .015 * Math.sin(t * 2.3) * Math.min(1, rate / SPEED);
      falling.angle.value = wheel.rotation.z + (wheel.parent !== group ? wheel.parent.rotation.z : 0);   // pumps.js jolts it
      falling.rate.value = rate;
      thrown.shadow.camera.up.set(Math.sin(falling.angle.value), Math.cos(falling.angle.value), 0);   // turns the cookie
      // the second call: the water climbs from the first step to the third while he talks
      if (node === 'little' && held === null) {
        since ??= t;
        apply(Math.max(port, Math.min(STEP_AT[3], port + (t - since) * .006)));
      }
      needle.rotation.z = -.9 + .05 * Math.sin(t * 1.3) + .018 * Math.sin(t * 8.1);
      staged.tick(t, needle);
      stage.tick(dt, camera);
    },
    anchors: stage.merge({
      mara: { p: [.65, 0, .15], yaw: -PI / 2 },
      sil: { p: [-.65, 0, .15], yaw: PI / 2 },
      teo: { p: [-1.2, 0, -.55], yaw: -.78 },
      ines: { p: [-.3, 0, -.8], yaw: -.3 },
      table: { p: [B.x, B.y, B.z], yaw: 0 },
      window: { p: WIN.toArray(), yaw: 0 },
      gauge: { p: G.toArray(), yaw: 0 },
      mug: { p: [MUG.x, MUG.y + .06, MUG.z], yaw: 0 },
      wheel: { p: W.toArray(), yaw: 0 },
      steps: { p: [2.1, -.2, -2.0], yaw: 0 },
      water: { p: [1.2, WATER, -2.1], yaw: 0 },
    }),
    walk: {
      floorY: 0,
      polygon: [[-3.4, -.95], [3.4, -.95], [3.4, 3.6], [-3.4, 3.6]],
      blocks: [{ x: B.x - .3, z: B.z, r: .4 }, { x: B.x + .3, z: B.z, r: .4 }, { x: G.x, z: G.z, r: .25 }],
    },
  };
  return set;
}

// Water the wheel lifts and sheds, the splash where its paddles break the surface, and a leak from the roof:
// one instanced draw, every drop placed by the shader from the wheel's angle and the clock.
function createFalling(kit, centre, radius, time) {
  const SHED = 30 * 16, SPLASH = 120, LEAK = 36, r = rng(91);
  const geometry = kit.own(new T.InstancedBufferGeometry());
  const quad = new T.PlaneGeometry(1, 1);
  geometry.index = quad.index;
  geometry.setAttribute('position', quad.attributes.position);
  geometry.instanceCount = SHED + SPLASH + LEAK;
  const seed = new Float32Array(geometry.instanceCount * 4), kind = new Float32Array(geometry.instanceCount);
  for (let i = 0; i < geometry.instanceCount; i++) {
    seed.set([i % 16, r(), r() - .5, r()], i * 4);
    kind[i] = i < SHED ? 0 : i < SHED + SPLASH ? 1 : 2;
  }
  geometry.setAttribute('seed', new T.InstancedBufferAttribute(seed, 4));
  geometry.setAttribute('kind', new T.InstancedBufferAttribute(kind, 1));
  const uniforms = { time, angle: { value: 0 }, rate: { value: SPEED }, level: { value: WATER }, centre: { value: centre }, radius: { value: radius } };
  const material = kit.own(new T.ShaderMaterial({
    uniforms,
    vertexShader: `
      attribute vec4 seed; attribute float kind;
      uniform float time, angle, rate, level, radius; uniform vec3 centre;
      varying float shine; varying vec2 u;
      void main(){
        float life = kind > 1.5 ? 1.15 : kind > .5 ? .55 : .9;
        float age = fract(time / life + seed.y) * life;
        vec3 p, v = vec3(0.);
        shine = 0.;
        if (kind < .5) {
          float a = seed.x * .3926991 + angle + rate * age;   // where the paddle was when the drop left it
          vec2 d = vec2(cos(a), sin(a));
          p = centre + vec3(d * (radius - .02 + seed.w * .14), seed.z * .92);
          if (d.x < .25 && p.y > level + .04) shine = mix(1., .3, clamp((p.y - level) / 2.6, 0., 1.)) * smoothstep(.25, -.2, d.x);
          v = vec3(d.y, -d.x, 0.) * radius * rate * .7;
        } else if (kind < 1.5) {
          float side = seed.x < 8. ? -1. : 1.;
          float reach = sqrt(max(0., radius * radius - (centre.y - level) * (centre.y - level)));
          p = vec3(centre.x + side * reach + seed.z * .2, level, centre.z + (fract(seed.w * 7.3) - .5) * .9);
          v = vec3(side * (seed.w - .3) * .7, .5 + seed.w * 1.4, seed.z * .5);
          shine = .8;
        } else {
          p = vec3(1.05 + seed.z * .025, 5.7, -2.05 + (seed.w - .5) * .025);
          shine = .7;
        }
        p += v * age - vec3(0., 4.9 * age * age, 0.);
        if (p.y < level) shine = 0.;
        float speed = abs(v.y - 9.8 * age);
        vec4 mv = viewMatrix * vec4(p, 1.);
        mv.xy += position.xy * vec2(.011, .016 + .022 * speed) * (shine > 0. ? 1. : 0.);
        u = position.xy * 2.;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying float shine; varying vec2 u;
      void main(){
        float a = max(0., 1. - u.x * u.x) * max(0., 1. - u.y * u.y) * shine;
        gl_FragColor = vec4(vec3(.34, .52, .46) * a, 1.);
      }`,
    transparent: true, blending: T.AdditiveBlending, depthWrite: false,
  }));
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'falling';
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  return { mesh, angle: uniforms.angle, rate: uniforms.rate, level: uniforms.level };
}
