// The engineer's office, and the two rooms built from the same shell:
// 'office' desk, green lamp, rain window, the flat brass authority key and its white tag.
// 'vault'  the same desk before ten thousand brass lanterns. 'ward' four iron beds.
// light('night'|'first'|'day'); ledger(true) lays Mara's red notebook on the desk.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as L from './lib.js';
import { createCity } from './city.js';
import { createStage } from './city-stage.js';
import { stageOffice } from './office-stage.js';
import { roof } from './heights.js';

const { box, cyl, tube, rod, rng, V } = L;
const PI = Math.PI;
const X0 = -4.6, X1 = 2.6, Z0 = -2.8, Z1 = 3.3, H = 3.2, WIDE = X1 - X0, CX = (X0 + X1) / 2;
const DESK = .78;

const round = (w, h, d, r = .012) => new RoundedBoxGeometry(w, h, d, 2, r);
const lathe = (points, seg = 16) => new T.LatheGeometry(points.map(([x, y]) => new T.Vector2(x, y)), seg);

export default async function office(kit, name = 'office') {
  L.commonMaterials(kit);
  const ward = name === 'ward', vault = name === 'vault';
  const models = await kit.models(['wooden_crate_02', 'wooden_bucket_01', 'industrial_wall_lamp', 'hanging_industrial_lamp',
    'vintage_radio_transceiver', 'vintage_telephone_wall_clock', 'painted_wooden_chair_01']);
  const group = new T.Group();
  group.name = ward ? 'Fever ward' : vault ? 'Municipal vault' : 'Office of Works';
  const batch = L.createBatch(kit);
  const r = rng(ward ? 71 : 17);
  const time = { value: 0 };
  const fog = new T.FogExp2(vault ? 0x120c08 : 0x0b1014, vault ? .05 : .012);
  materials(kit);
  if (ward) tiles(kit);

  shell(kit, batch, group, r, { vault, ward });
  const office_ = !vault && !ward;
  const view = vault || ward ? null : windowWall(kit, batch, group, time, fog);
  if (vault) lanterns(kit, batch, group, r, time);

  const practicals = [], lamps = [], glows = [];
  const lamp = (entry) => {
    practicals.push(entry);
    lamps.push([entry.light, entry.light.color.clone(), entry.day]);
    if (entry.glow) glows.push(entry.glow);
  };
  const hung = (p, power, distance, size = 1) => {
    const entry = L.lantern(kit, batch, group, p, { power, distance, size });
    entry.glow.material.opacity = .32;
    entry.glow.scale.setScalar(.6 * size);
    lamp(entry);
    return entry;
  };

  let anchors;
  if (ward) {
    anchors = beds(kit, batch, group, models, r);
    bath(kit, batch);
    // One cold skylight over the drained bath throws the beds' contact shadows.
    const spot = L.createSpotKey({ color: 0x9ab8c8, intensity: 26, distance: 9, angle: 1.1 });
    spot.position.set(-1.1, H - .08, -.9);
    spot.target.position.set(-.9, 0, -.6);
    spot.shadow.bias = -.0015;
    spot.shadow.normalBias = .05;
    spot.shadow.radius = 3;
    group.add(spot, spot.target);
    lamp({ p: [-1.1, H - .08, -.9], light: spot, power: 1, day: 1 });
    // two candles, and nothing else warm: the bed table and the stool at the far bed
    for (const [x, y, z, power] of [[.22, .74, .16, 2.4], [-.2, .74, -2.35, 3]]) {
      batch.add('enamel', cyl(.05, .055, .012, 16), { p: [x, y + .006, z] });
      batch.add('enamel', cyl(.016, .018, .11, 10), { p: [x, y + .065, z], tint: 0xe8d8b0 });
      batch.add('shadeLit', new T.SphereGeometry(.011, 8, 6), { p: [x, y + .14, z], s: [1, 2.2, 1] });
      const light = new T.PointLight(0xffa040, power, 3, 2);
      light.position.set(x, y + .2, z);
      group.add(light);
      lamp({ p: [x, y + .2, z], light, power: 1, day: 0 });
    }
  } else {
    anchors = desk(kit, batch, group, r, lamp, office_);
    furniture(kit, batch, group, models, r, vault);
    if (vault) {
      // Only two lamps in the aisle are real; they stand in for the glow of all the others.
      for (const z of [-5.5, -12]) {
        const light = new T.PointLight(0xffa14a, 9, 9, 2);
        light.position.set(-.2, 2.1, z);
        group.add(light);
        practicals.push({ p: [-.2, 2.1, z], light, power: 1 });
      }
    }
  }
  batch.build(group);
  // The story's papers, boards and walk-ons (office-stage.js).
  const stage = createStage(kit, group);
  const staged = await stageOffice(kit, group, stage, models, name);

  L.blockers(kit, group, [
    [.1, H, Z1 - Z0, X0 - .05, H / 2, (Z0 + Z1) / 2], [.1, H, Z1 - Z0, X1 + .05, H / 2, (Z0 + Z1) / 2],
    [WIDE, H, .1, CX, H / 2, Z1 + .05], [WIDE, .1, Z1 - Z0, CX, H + .05, (Z0 + Z1) / 2],
    ...(vault ? [[WIDE, .9, .1, CX, .45, Z0 - .05]] : [[WIDE, H, .1, CX, H / 2, Z0 - .05]]),
  ]);

  const fill = new T.HemisphereLight(vault ? 0x8a8690 : 0x7890a8, vault ? 0x3c2e24 : 0x343438, .3);
  const daylight = new T.SpotLight(0x8fb4d0, 16, 10, 1.25, .9, 2); // the city behind her, on her edges
  daylight.position.set(1.1, 2.35, -2.55);
  daylight.target.position.set(-.4, .5, .6);
  if (vault) {
    daylight.color.set(0xffc084);
    daylight.position.set(-.5, 2.7, Z0 + .1);
    daylight.target.position.set(.1, .4, 1);
  }
  group.add(fill, daylight, daylight.target);

  const sky = {
    night: { pane: [.6, .8, 1.15], spill: office_ ? 9 : ward ? 3 : 22, fill: office_ ? .05 : .09, lamps: 1, exposure: office_ ? 1.15 : 1.25 },
    first: { pane: [1.9, 1.7, 1.65], spill: 34, fill: 1, lamps: 1, exposure: 1.2 },
    // by day a soft window key, little fill so one side of a face stays in shade, and the desk lamp low
    day: { pane: [4.2, 4.5, 4.8], spill: 88, fill: 2.8, lamps: 0, exposure: .92, key: 0xc7c8c4, air: 0x8c95a1, floor: 0x443a33 },
  };
  const bulbs = [kit.materials.bulb, kit.materials.shadeLit].map(m => [m, m.color.clone()]);
  const shade = kit.materials.greenGlass;

  const { book, ...marks } = anchors;
  if (book) book.visible = false;
  const set = {
    group, fog, time, practicals,
    background: fog.color.clone(),
    exposure: office_ ? 1.15 : 1.25,
    envIntensity: ward ? .5 : .2,
    // the camera's own lamps would fill her face; here the green lamp and the window do the work
    ...(ward ? {} : { rig: { key: .12, rim: .55, look: vault ? .45 : .3 } }),
    envAt: [-.9, 1.7, 1.2],
    mirrors: [],
    hide: view ? [view.glass] : [],
    anchors: stage.merge(marks),
    write: stage.write,
    ...(staged.clock ? { clock: staged.clock } : {}),
    tick(t, dt = .016, camera = undefined) { stage.tick(dt, camera); },
    walk: { floorY: 0, polygon: [[-4.2, .9], [2.2, .9], [2.2, 2.9], [-4.2, 2.9]], blocks: [] },
    light(when = 'night') {
      const s = sky[when] ?? sky.night;
      // Lamps go out by colour: the flame flicker owns their intensity.
      for (const [light, color, day] of lamps) light.color.copy(color).multiplyScalar(when === 'day' ? day ?? 0 : s.lamps);
      for (const [m, color] of bulbs) m.color.copy(color).multiplyScalar(s.lamps || .02);
      for (const glow of glows) glow.visible = !!s.lamps;
      shade.emissiveIntensity = (when === 'day' ? .45 : s.lamps) * .55;
      view?.outside?.color.setRGB(...s.pane);
      view?.sky?.(when);
      daylight.intensity = vault ? 16 : s.spill;
      if (!vault) {
        daylight.color.set(s.key ?? 0x8fb4d0);
        fill.color.set(s.air ?? 0x7890a8);
        fill.groundColor.set(s.floor ?? 0x343438);
      }
      fill.intensity = vault ? .03 : s.fill;
      set.exposure = s.exposure;
      set.background.copy(fog.color);
    },
    ledger(on) { if (book) book.visible = !!on; },
  };
  return set;
}

function materials(kit) {
  // Uneven gloss so brass, leather and enamel never shine as one sheet.
  const blotch = (lo, hi, seed) => kit.own(L.canvasTexture(128, 128, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = `rgb(0,${(lo + hi) / 2 * 255 | 0},0)`;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) {
      g.fillStyle = `rgba(0,${(lo + r() * (hi - lo)) * 255 | 0},0,.45)`;
      g.beginPath(); g.ellipse(r() * w, r() * h, 1 + r() * 7, 1 + r() * 3, r() * PI, 0, PI * 2); g.fill();
    }
  }, { color: false, repeat: true }));
  const rough = blotch(.55, 1, 3);
  kit.std('brass', { color: 0x9a7436, roughness: .5, metalness: .9, roughnessMap: rough });
  kit.std('leather', { color: 0x45584a, roughness: .8, roughnessMap: rough, bumpMap: rough, bumpScale: 1.2 });
  kit.std('enamel', { color: 0xb8bdb0, roughness: .55, roughnessMap: rough });
  const glow = kit.own(L.canvasTexture(128, 64, (g, w, h) => {
    const s = rng(5);
    g.fillStyle = '#0b2a18'; g.fillRect(0, 0, w, h);
    const hot = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w * .5);
    hot.addColorStop(0, '#4f9a60'); hot.addColorStop(1, 'rgba(10,40,22,0)');
    g.fillStyle = hot; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${s() < .5 ? '0,0,0' : '140,220,150'},.12)`; g.fillRect(s() * w, s() * h, 1 + s() * 2, 4 + s() * 18); }
  }));
  kit.std('greenGlass', { color: 0x0c3f27, roughness: .09, metalness: .15, emissive: 0xffffff, emissiveMap: glow, emissiveIntensity: .55, side: T.DoubleSide });
  kit.basic('shadeLit', { color: new T.Color(2.2, 1.7, .9) });
  const cloth = (name, color, tile) => {
    const m = kit.std(name, { color, roughness: .95, normalMap: kit.map('hessian_230_nor'), side: T.DoubleSide });
    m.normalScale.setScalar(.5);
    m.userData.tile = tile;
  };
  cloth('linen', 0xbdb9ab, .22);
  cloth('wool', 0x55564c, .3);
  cloth('redCloth', 0x8a241c, .09);
  cloth('oilskin', 0x6d6234, .6);
  kit.pbr('boards', 'weathered_brown_planks', 1.7, { mean: [.11, .084, .062], roughness: .62 });
  kit.pbr('walnut', 'dark_wood', .9, { mean: [.16, .13, .105], roughness: .5, normal: .8 }).userData.noShadow = false;
  kit.pbr('wall', 'plastered_wall_04', 2.3, { color: 0x8f9484, roughness: .9 }).userData.noShadow = true;
}

// A small drawn sheet: paper, and whatever `draw` puts on it.
function sheet(kit, name, w, h, draw) {
  kit.std(name, {
    roughness: .88,
    map: kit.own(L.canvasTexture(w, h, (g) => {
      const r = rng(w + h);
      g.fillStyle = '#c2b695'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) {
        g.fillStyle = `rgba(90,70,40,${r() * .07})`;
        g.beginPath(); g.arc(r() * w, r() * h, r() * 9, 0, PI * 2); g.fill();
      }
      draw(g, w, h, r);
    })),
  });
}
const script = (g, x, y, length, r) => {
  g.beginPath();
  g.moveTo(x, y);
  for (let i = 4; i < length; i += 4) g.lineTo(x + i, y + (r() - .5) * 5);
  g.stroke();
};
const flat = (w, h) => new T.PlaneGeometry(w, h).rotateX(-PI / 2);

function shell(kit, batch, group, r, { vault, ward }) {
  const deep = Z1 - Z0, mid = (Z0 + Z1) / 2;
  batch.add('boards', box(WIDE, .1, deep), { p: [CX, -.05, mid] });
  batch.add('boards', box(WIDE, .1, deep), { p: [CX, H + .05, mid], tint: 0x6a645c });
  for (let z = Z0 + .5; z < Z1; z += 1.25) batch.add('timber', box(WIDE, .2, .16), { p: [CX, H - .1, z], tint: 0x8a8078 });
  for (const x of [X0 - .08, X1 + .08]) batch.add('wall', box(.16, H, deep), { p: [x, H / 2, mid] });
  batch.add('wall', box(WIDE, H, .16), { p: [CX, H / 2, Z1 + .08] });
  // The back wall, pierced for the rain window or thrown open to the vault.
    if (vault) {
    // thrown open to the aisle
    for (const [a, b] of [[X0, -2.15], [1.75, X1]]) batch.add('wall', box(b - a, H, .18), { p: [(a + b) / 2, H / 2, Z0 - .09] });
    for (const x of [-2.15, 1.75]) batch.add('walnut', box(.12, H, .24), { p: [x, H / 2, Z0 - .09] });
    batch.add('walnut', box(3.9, .14, .24), { p: [-.2, 3.02, Z0 - .09] });
  } else if (ward) batch.add('wall', box(WIDE, H, .18), { p: [CX, H / 2, Z0 - .09] });
  else for (const [a, b] of [[X0, GLASS0], [GLASS1, X1]]) batch.add('wall', box(b - a, H, .18), { p: [(a + b) / 2, H / 2, Z0 - .09] });
  // Tongue-and-groove wainscot, every board its own shade, one replaced in new wood.
  const wains = (x, z, turn, length, skip) => {
    for (let s = -length / 2 + .075; s < length / 2; s += .15) {
      const bx = x + Math.cos(turn) * s, bz = z - Math.sin(turn) * s;
      if (skip?.(bx)) continue;
      const fresh = Math.abs(bx - 2.25) < .08 && z === Z0;
      batch.add('walnut', box(.142, 1.0 + (r() - .5) * .008, .025), { p: [bx, .5, bz], r: [0, turn, 0], tint: fresh ? 0xf4ffe8 : new T.Color(0xd6d4cc).multiplyScalar(.75 + r() * .35) });
    }
    batch.add('walnut', box(length, .06, .06), { p: [x, 1.03, z], r: [0, turn, 0], tint: 0xc0b0a0 });
    batch.add('walnut', box(length, .1, .05), { p: [x, .05, z], r: [0, turn, 0], tint: 0x706860 });
  };
  wains(CX, Z0 + .014, 0, WIDE);
  wains(CX, Z1 - .014, PI, WIDE);
  if (!ward) {
    wains(X0 + .014, mid, PI / 2, deep);
    wains(X1 - .014, mid, -PI / 2, deep);
  }

  if (ward) return;
  // Repairs and damp on the plaster.
  batch.add('wall', box(.62, .48, .012), { p: [X1 - .004, 2.35, 1.35], r: [0, PI / 2, 0], tint: 0xd8d0bc });
  for (const [y, z] of [[2.55, 1.62], [2.55, 1.08], [2.15, 1.62], [2.15, 1.08]]) batch.add('iron', new T.SphereGeometry(.012, 6, 4), { p: [X1 - .012, y, z] });
  const stain = kit.own(L.canvasTexture(128, 256, (g, w, h) => {
    const s = rng(9);
    for (let i = 0; i < 90; i++) {
      const y = s() ** 2 * h * .8;
      g.fillStyle = `rgba(55,42,22,${.05 + s() * .06})`;
      g.beginPath(); g.ellipse(w / 2 + (s() - .5) * w * .6 * (1 - y / h), y, 4 + s() * 22, 8 + s() * 30, 0, 0, PI * 2); g.fill();
    }
  }));
  const damp = kit.std('damp', { map: stain, transparent: true, depthWrite: false, roughness: .5, polygonOffset: true, polygonOffsetFactor: -2 });
  damp.userData.noShadow = true;
  for (const [x, y, z, turn, w, h] of [[2.25, 2.3, Z0 + .002, 0, .7, 1.8], [X1 - .002, 2.4, -1.7, -PI / 2, 1.1, 1.6], [-2.6, 2.2, Z0 + .002, 0, 1.2, 2]]) {
    if (ward || x > 2) batch.add('damp', new T.PlaneGeometry(w, h), { p: [x, y, z], r: [0, turn, 0] });
  }

  // Heating pipes along the ceiling, with a clamped and rag-wrapped repair.
  for (const [y, rad] of [[2.93, .05], [2.79, .028]]) {
    batch.add('iron', cyl(rad, rad, deep, 10), { p: [X1 - .1, y, mid], r: [PI / 2, 0, 0], tint: 0xb8a090 });
    for (let z = Z0 + .7; z < Z1; z += 1.4) batch.add('brass', new T.TorusGeometry(rad + .006, .012, 6, 14), { p: [X1 - .1, y, z] });
  }
  batch.add('wool', cyl(.064, .06, .24, 10, true), { p: [X1 - .1, 2.93, -.55], r: [PI / 2, 0, 0], tint: 0xc8c0a8 });
  for (const z of [-.63, -.47]) batch.add('rope', new T.TorusGeometry(.066, .009, 5, 12), { p: [X1 - .1, 2.93, z] });
  batch.add('iron', cyl(.035, .035, 2.9, 10), { p: [X1 - .1, 1.45, Z0 + .12], tint: 0xb8a090 });
  // Radiator under the window side.
  
  // The door out, behind whoever stands before the desk.
  batch.add('walnut', round(1.02, 2.2, .07), { p: [-.9, 1.1, Z1 - .04], tint: 0xb0a090 });
  for (const y of [.55, 1.45]) batch.add('walnut', round(.76, .62, .03), { p: [-.9, y, Z1 - .085], tint: 0x8a7a70 });
  // The corridor lamp is still burning behind the frosted light over the door.
  batch.add('glassLit', new T.PlaneGeometry(.66, .3), { p: [-.9, 1.98, Z1 - .09], r: [0, PI, 0], tint: new T.Color(.6, .55, .48), keepUV: true });
  batch.add('brass', new T.SphereGeometry(.033, 10, 8), { p: [-.52, 1.05, Z1 - .11] });
}

function rainWindow(kit, batch, group, time) {
  const x = 1.1, y = 1.775, w = 1.7, h = 1.55;
  for (const dx of [-w / 2 + .035, 0, w / 2 - .035]) batch.add('walnut', box(.07, h, .1), { p: [x + dx, y, Z0 - .06] });
  for (const dy of [-h / 2 + .035, .22, h / 2 - .035]) batch.add('walnut', box(w, .06, .1), { p: [x, y + dy, Z0 - .06] });
  batch.add('walnut', round(w + .2, .07, .3), { p: [x, 1.0, Z0 + .03], tint: 0xd0c0b0 });
  batch.add('walnut', box(w + .16, .09, .05), { p: [x, y + h / 2 + .03, Z0 + .02] });
  // One cracked pane held with gummed paper.
  batch.add('linen', box(.3, .22, .003), { p: [x - .55, 1.3, Z0 - .076], r: [0, 0, .09], tint: 0x8a7050 });
  for (const [px, py, len, a] of [[-.4, 1.46, .34, .8], [-.33, 1.55, .2, -.5], [-.52, 1.47, .18, 1.5]]) batch.add('enamel', box(len, .003, .002), { p: [x + px, py, Z0 - .074], r: [0, 0, a] });
  batch.add('brass', box(.02, .12, .02), { p: [x + .06, 1.55, Z0 - .005] });

  // The drowned port outside: overcast, roofs, cranes, a few late windows.
  const skyline = kit.own(L.canvasTexture(512, 480, (g, W, H) => {
    const s = rng(31);
    const up = g.createLinearGradient(0, 0, 0, H);
    up.addColorStop(0, '#2c3a47'); up.addColorStop(.6, '#66737c'); up.addColorStop(1, '#3a4249');
    g.fillStyle = up; g.fillRect(0, 0, W, H);
    for (const [base, color] of /** @type {[number, string][]} */ ([[300, '#2e383f'], [345, '#1b2227'], [400, '#0e1215']])) {
      g.fillStyle = color;
      for (let px = -20; px < W;) {
        const bw = 34 + s() * 70, top = base - s() * 75;
        g.beginPath(); g.moveTo(px, H); g.lineTo(px, top); g.lineTo(px + bw / 2, top - 8 - s() * 26); g.lineTo(px + bw, top); g.lineTo(px + bw, H); g.fill();
        if (s() < .6) for (const dx of [.62, .76]) g.fillRect(px + bw * dx, top - 30 - s() * 12, 6, 40);
        g.fillStyle = 'rgba(150,170,185,.12)';
        g.fillRect(px, top, bw, 2);
        for (let wy = top + 9; wy < H - 20; wy += 17) for (let wx = px + 6; wx < px + bw - 8; wx += 12) if (s() < .7) g.fillRect(wx, wy, 5, 8);
        g.fillStyle = color;
        px += bw + s() * 6;
      }
    }
    g.strokeStyle = '#141a1f'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(90, 330); g.lineTo(100, 90); g.lineTo(110, 330); g.moveTo(100, 95); g.lineTo(235, 150); g.stroke();
    for (let i = 0; i < 22; i++) {
      g.fillStyle = s() < .8 ? '#c48a42' : '#8fa8b0';
      g.fillRect(s() * W, 320 + s() * 120, 4, 7);
    }
    // Black water with the windows' streaks in it.
    g.fillStyle = '#0a1014'; g.fillRect(0, 440, W, 40);
  }));
  const outside = kit.own(new T.MeshBasicMaterial({ map: skyline, fog: false, color: new T.Color(.55, .75, 1.1) }));
  const port = new T.Mesh(kit.own(new T.PlaneGeometry(2.9, 2.7)), outside);
  port.position.set(x + .15, y, Z0 - .62);
  group.add(port);

  // Standing beads and slow runs on the glass.
  const glass = new T.Mesh(kit.own(new T.PlaneGeometry(w, h)), kit.own(new T.ShaderMaterial({
    name: 'rain glass', transparent: true, depthWrite: false, uniforms: { wetTime: time },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform float wetTime; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      void main(){
        vec2 m = vUv * vec2(${w.toFixed(2)}, ${h.toFixed(2)});
        float glint = 0., shade = 0.;
        for (int k = 0; k < 2; k++) {
          vec2 q = m * (k == 0 ? 34. : 71.), c = floor(q);
          vec2 d = fract(q) - .5 - (vec2(h(c), h(c + 7.)) - .5) * .55;
          float r = .1 + .2 * h(c + 3.), body = step(.66, h(c + 11.)) * smoothstep(r, r * .7, length(d * vec2(1.3, 1.)));
          glint += body * smoothstep(.02, -.22, d.y + abs(d.x) * .5) * (.4 + h(c));
          shade += body;
        }
        float lane = floor(m.x * 22.), x = fract(m.x * 22.) - .5 + sin(m.y * 17. + lane) * .12;
        float head = fract(m.y * .55 + wetTime * (.05 + .18 * h(vec2(lane, 2.))) + h(vec2(lane, 9.)));
        float run = step(.68, h(vec2(lane, 5.))) * smoothstep(.13, .02, abs(x)) * pow(head, 7.);
        gl_FragColor = vec4(vec3(.5, .62, .72) * (glint + run * .7) * .45, clamp(.04 + shade * .22 + glint * .3 + run * .35, 0., .8));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })));
  glass.position.set(x, y, Z0 - .09);
  glass.renderOrder = 4;
  glass.raycast = () => {};
  group.add(glass);
  return { outside, glass };
}

// Her office's back wall: floor to ceiling glass, and nine metres down the city she drowned.
const GLASS0 = -3.4, GLASS1 = 1.8, TOWN = -12;
function windowWall(kit, batch, group, time, fog) {
  const w = GLASS1 - GLASS0, x = (GLASS0 + GLASS1) / 2;
  for (let i = 0; i <= 4; i++) batch.add('iron', box(.07, H, .11), { p: [GLASS0 + i * w / 4, H / 2, Z0 - .05] });
  for (const [y, h] of [[.05, .1], [2.55, .05], [H - .08, .16]]) batch.add('iron', box(w, h, .12), { p: [x, y, Z0 - .05] });
  batch.add('brass', box(w, .035, .05), { p: [x, 1.0, Z0 + .06] });

  const glass = new T.Mesh(kit.own(new T.PlaneGeometry(w, H)), kit.own(new T.ShaderMaterial({
    name: 'rain glass', transparent: true, depthWrite: false, uniforms: { wetTime: time, tone: { value: new T.Color(.5, .62, .72) } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform float wetTime; uniform vec3 tone; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      void main(){
        vec2 m = vUv * vec2(${w.toFixed(2)}, ${H.toFixed(2)});
        float glint = 0., shade = 0.;
        for (int k = 0; k < 2; k++) {
          vec2 q = m * (k == 0 ? 36. : 80.), c = floor(q);
          vec2 d = fract(q) - .5 - (vec2(h(c), h(c + 7.)) - .5) * .55;
          float r = .1 + .2 * h(c + 3.), body = step(.74, h(c + 11.)) * smoothstep(r, r * .7, length(d * vec2(1.3, 1.)));
          glint += body * smoothstep(.02, -.22, d.y + abs(d.x) * .5) * (.4 + h(c));
          shade += body;
        }
        float lane = floor(m.x * 17.), x = fract(m.x * 17.) - .5 + sin(m.y * 17. + lane) * .12;
        float head = fract(m.y * .55 + wetTime * (.05 + .18 * h(vec2(lane, 2.))) + h(vec2(lane, 9.)));
        float run = step(.7, h(vec2(lane, 5.))) * smoothstep(.1, .02, abs(x)) * pow(head, 7.);
        gl_FragColor = vec4(tone * (glint + run * .7) * .4, clamp(.025 + shade * .16 + glint * .25 + run * .28, 0., .7));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })));
  glass.position.set(x, H / 2, Z0 - .06);
  glass.renderOrder = 4;
  glass.raycast = () => {};
  group.add(glass);

  const far = L.createBatch(kit);
  const roofs = rng(12);
  // the nearest roofs, straight down
  for (let i = 0; i < 16; i++) roof(far, roofs, { x: -30 + i * 4 + (roofs() - .5) * 3, z: -16 - roofs() * 16, y: TOWN + .8 + roofs() * 2.5, w: 4 + roofs() * 2.5, len: 4 + roofs() * 4, rise: 1.4 + roofs() * 1.4, turn: roofs() * PI, lit: roofs() < .55 ? (roofs() < .5 ? 1 : -1) : 0 });
  far.build(group, { shadows: false });
  const city = createCity(kit, group, {
    waterY: TOWN, seed: 12, fog, time, ferries: [], hill: 3,
    arcs: [[0, -44, 80, 0, 3], [-40, -30, 46, PI / 3, 2], [40, -30, 46, -PI / 3, 2], [0, -100, 180, 0, 3]],
  });
  // and while you talk, the low streets go out: another block every twenty seconds
  const houses = /** @type {T.Mesh<T.BufferGeometry, T.ShaderMaterial>} */ (group.getObjectByName('city'));
  houses.material.uniforms.dying = time;
  const gone = houses.material.fragmentShader.replace('if (pick < vWho.z && night > .5) {',
    'if (pick < vWho.z && night > .5 && fract(sin(floor(wPos.x / 9.) * 12.9898) * 43758.5453) > mod(floor(dying / 20.), 8.) * .11) {');
  houses.material.fragmentShader = 'uniform float dying;\n' + gone;
  // lamps still burning in the streets below
  const spots = [];
  for (let i = 0; i < 260; i++) spots.push((roofs() - .5) * 90, TOWN + .6 + roofs() * .8, -9 - roofs() ** 1.6 * 60);
  const points = new T.BufferGeometry();
  points.setAttribute('position', new T.Float32BufferAttribute(spots, 3));
  const embers = new T.Points(kit.own(points), kit.own(new T.PointsMaterial({ color: new T.Color(3.2, 1.5, .45), size: .22, fog: false })));
  embers.raycast = () => {};
  group.add(embers);
  const water = L.createWater(kit, { y: TOWN, time, fog, lamps: L.lampUniforms([{ p: [-9, TOWN + 2, -20], power: 14 }, { p: [8, TOWN + 2, -28], power: 14 }, { p: [-24, TOWN + 2, -44], power: 14 }, { p: [22, TOWN + 2, -40], power: 14 }]) });
  city.reflect(water);
  const dome = L.createSky(kit);
  water.raycast = () => {};
  group.add(water, dome);
  const SKY = { night: [0x0b1014, 0x2b3947, 0x060a11, 1], first: [0x3d4a59, 0x8d7775, 0x222c40, .7], day: [0x7d868c, 0x9aa2a6, 0x58636d, .06] };
  return {
    glass,
    sky(when) {
      const [air, low, high, lit] = SKY[when] ?? SKY.night;
      fog.color.set(air);
      dome.material.uniforms.low.value.set(low);
      dome.material.uniforms.high.value.set(high);
      water.material.uniforms.skyLow.value.set(low).multiplyScalar(.7);
      water.material.uniforms.skyHigh.value.set(high);
      city.lights(lit);
      embers.visible = when === 'night' || !SKY[when];
    },
  };
}

// Pale mint bath tile, 15 cm, with the dirt of years in its joints.
function tiles(kit) {
  const map = kit.own(L.canvasTexture(512, 512, (g, w) => {
    const r = rng(41), step = w / 4;
    g.fillStyle = '#4c4a3c'; g.fillRect(0, 0, w, w);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const v = r() * 16 - 8;
      g.fillStyle = `rgb(${158 + v},${186 + v},${172 + v})`;
      g.fillRect(x * step + 3, y * step + 3, step - 6, step - 6);
      for (let i = 0; i < 26; i++) {
        g.fillStyle = `rgba(70,62,40,${r() * .09})`;
        g.beginPath(); g.arc(x * step + r() * step, y * step + r() ** .4 * step, r() * 9, 0, PI * 2); g.fill();
      }
      if (r() < .09) { g.strokeStyle = 'rgba(50,48,38,.7)'; g.beginPath(); g.moveTo(x * step + r() * step, y * step); g.lineTo(x * step + r() * step, y * step + step); g.stroke(); }
    }
  }, { repeat: true }));
  for (const [name, color] of [['boards', 0x8a9a92], ['wall', 0xb4c4bc]]) kit.std(name, { map, color, roughness: .18 }).userData.tile = .6;
}

// The room was a swimming bath: the tide line round the walls, the depth painted at the end, the ladder.
function bath(kit, batch) {
  const deep = Z1 - Z0, mid = (Z0 + Z1) / 2;
  for (const x of [X0 + .004, X1 - .004]) batch.add('tar', box(.006, .07, deep), { p: [x, 1.6, mid] });
  for (const z of [Z0 + .004, Z1 - .004]) batch.add('tar', box(WIDE, .07, .006), { p: [CX, 1.6, z] });
  const depth = kit.std('depthMark', { transparent: true, depthWrite: false, roughness: .3, map: kit.own(L.canvasTexture(384, 128, (g, w, h) => {
    g.fillStyle = '#17202a'; g.font = '700 96px Georgia'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('3.0 m', w / 2, h / 2);
  })) });
  depth.userData.noShadow = true;
  for (const x of [-2.6, .9]) batch.add('depthMark', new T.PlaneGeometry(.75, .25), { p: [x, 2.05, Z0 + .006] });
  batch.add('tar', box(WIDE, .14, .008), { p: [CX, 2.55, Z0 + .005], tint: 0x9ab0c0 });
  for (const z of [.55, 1.05]) batch.add('brass', tube([[X1 - .1, 0, z], [X1 - .1, 2.1, z], [X1 - .08, 2.4, z], [X1 - .005, 2.45, z]], .022, 32, 8), { tint: 0xe8f0ff });
  for (let y = .3; y < 2; y += .32) batch.add('brass', cyl(.018, .018, .5, 8), { p: [X1 - .1, y, .8], r: [PI / 2, 0, 0], tint: 0xe8f0ff });
}

// The engineer's desk and everything on it. Returns the anchors.
function desk(kit, batch, group, r, lamp, black) {
  if (black) kit.std('blackDesk', { color: 0x0b0b0e, roughness: .13, metalness: .25 });
  batch.add(black ? 'blackDesk' : 'walnut', round(1.72, .055, .84), { p: [0, DESK - .03, 0], tint: black ? 0xffffff : 0xe8d8c4 });
  if (!black) batch.add('leather', box(1.36, .004, .6), { p: [0, DESK - .001, .02] });
  for (const x of [-.6, .6]) {
    batch.add('walnut', box(.42, .66, .72), { p: [x, .39, -.01], tint: 0xb8a898 });
    for (const y of [.57, .38, .17]) {
      // Drawer fronts face Ines; the lowest right one has lost its pull and wears a loop of cord.
      batch.add('walnut', round(.36, .165, .022, .006), { p: [x, y, -.38], tint: 0xf0e0d0 });
      if (x > 0 && y < .2) batch.add('rope', new T.TorusGeometry(.028, .006, 6, 14), { p: [x, y - .02, -.396] });
      else batch.add('brass', round(.09, .018, .022, .006), { p: [x, y, -.4] });
    }
    for (const dx of [-.19, .19]) for (const dz of [-.33, .31]) batch.add('walnut', box(.05, .08, .05), { p: [x + dx, .04, dz] });
  }
  batch.add('walnut', box(.8, .5, .03), { p: [0, .46, .33], tint: 0x988878 });
  // A leg shimmed with a folded notice.
  batch.add('linen', box(.09, .022, .07), { p: [.8, .012, .33], r: [0, .4, 0], tint: 0xd0c0a0 });

  // Green banker's lamp.
  const lx = -.68, lz = -.24; // back left, out of the line of an insert
  batch.add('brass', lathe([[0, 0], [.11, 0], [.105, .014], [.05, .026], [.018, .05], [0, .05]], 24), { p: [lx, DESK, lz] });
  batch.add('brass', tube([[lx, DESK + .03, lz], [lx, DESK + .24, lz - .03], [lx, DESK + .35, lz - .01], [lx, DESK + .365, lz + .03]], .009, 20));
  const hood = new T.CylinderGeometry(.075, .075, .32, 24, 1, true, 0, PI);
  batch.add('greenGlass', hood, { p: [lx, DESK + .34, lz + .04], r: [0, 0, PI / 2] });
  for (const dx of [-.16, .16]) {
    batch.add('greenGlass', new T.CircleGeometry(.075, 16, 0, PI), { p: [lx + dx, DESK + .34, lz + .04], r: [PI / 2, PI / 2, 0] });
    batch.add('brass', new T.SphereGeometry(.011, 8, 6), { p: [lx + dx, DESK + .34, lz + .04] });
  }
  // The shade is a half-barrel along x; brass beads run its two open edges.
  for (const dz of [-.075, .075]) batch.add('brass', cyl(.0055, .0055, .33, 8), { p: [lx, DESK + .34, lz + .04 + dz], r: [0, 0, PI / 2] });
  batch.add('brass', new T.SphereGeometry(.018, 10, 8), { p: [lx, DESK + .42, lz + .04], s: [1, .6, 1] });
  batch.add('shadeLit', cyl(.016, .016, .22, 10), { p: [lx, DESK + .355, lz + .04], r: [0, 0, PI / 2] });
  rod(batch, 'brass', [lx + .1, DESK + .33, lz + .08], [lx + .1, DESK + .25, lz + .09], .002);
  const spot = L.createSpotKey({ color: 0xffc084, intensity: 4.5, distance: 5, angle: 1.35 });
  spot.position.set(lx, DESK + .345, lz + .05);
  spot.target.position.set(lx + .22, DESK - .3, lz + .2);
  spot.shadow.camera.near = .05;
  spot.shadow.bias = -.002;
  spot.shadow.radius = 2;
  group.add(spot, spot.target);
  lamp({ p: [lx, DESK + .34, lz], light: spot, power: .6, day: .7 });
  // The same lamp off the papers: warm from below, on the visitor and on whoever leans in.
  const bounce = new T.PointLight(0xffd090, black ? .9 : 2, black ? 3 : 4.5, 2);
  bounce.position.set(lx + .25, DESK + (black ? .34 : .6), lz + .45);
  group.add(bounce);
  lamp({ p: [lx + .25, DESK + .6, lz + .35], light: bounce, power: .3 });

  // The authority key, flat brass, its ring through a white card tag with an empty line.
  const key = new T.Matrix4().makeRotationY(-.35).setPosition(.1, DESK + .008, .17);
  const part = (g, x, z, tint, material = 'brass') => batch.add(material, g, { tint, matrix: key.clone().multiply(new T.Matrix4().makeTranslation(x, 0, z)) });
  const bow = new T.Shape().absarc(0, 0, .036, 0, PI * 2);
  bow.holes.push(new T.Path().absarc(-.006, 0, .016, 0, PI * 2, true));
  part(new T.ExtrudeGeometry(bow, { depth: .007, bevelEnabled: true, bevelSize: .002, bevelThickness: .002, bevelSegments: 2, curveSegments: 20 }).rotateX(PI / 2), -.07, 0, 0xffe6b0);
  part(round(.12, .008, .018, .003), .02, 0, 0xffe6b0);
  for (const [x, len] of [[.052, .034], [.072, .024]]) part(round(.013, .007, len, .002), x, len / 2, 0xffe6b0);
  part(new T.TorusGeometry(.024, .0028, 6, 24).rotateX(PI / 2), -.115, 0, 0xffffff);
  sheet(kit, 'tag', 256, 128, (g) => {
    g.strokeStyle = '#3a3328'; g.lineWidth = 3;
    g.fillStyle = '#e8e2d0'; g.fillRect(0, 0, 256, 128);
    g.fillStyle = '#3a3328'; g.font = 'bold 17px Georgia'; g.fillText('WORKS · AUTHORITY', 30, 42);
    g.font = 'italic 19px Georgia'; g.fillText('name', 42, 96);
    g.beginPath(); g.moveTo(98, 98); g.lineTo(236, 98); g.stroke();
  });
  const tag = new T.Shape([[-.052, -.024], [.038, -.024], [.055, 0], [.038, .024], [-.052, .024]].map(p => new T.Vector2(...p)));
  batch.add('enamel', new T.ExtrudeGeometry(tag, { depth: .002, bevelEnabled: false }).rotateX(PI / 2), { p: [-.085, DESK + .004, .235], r: [0, .5, 0], tint: 0xf4f0e0 });
  batch.add('tag', flat(.092, .046), { p: [-.086, DESK + .0047, .2355], r: [0, .5, 0] });
  batch.add('rope', tube([[-.008, DESK + .012, .128], [-.045, DESK + .006, .17], [-.04, DESK + .006, .21]], .0022, 16, 4));

  // Work in progress: orders, a gate plan, ledgers, pencil, mug, stamp.
  sheet(kit, 'order', 256, 360, (g, w, h, s) => {
    g.fillStyle = '#2d2a22'; g.font = 'bold 21px Georgia'; g.fillText('OFFICE OF WORKS', 30, 40);
    g.font = '15px Georgia'; g.fillText('Gate order · 02:13', 30, 68);
    g.strokeStyle = 'rgba(40,36,28,.75)'; g.lineWidth = 1.4;
    for (let y = 100; y < 300; y += 22) script(g, 28, y, 120 + s() * 80, s);
    g.strokeStyle = '#842c20'; g.lineWidth = 3; g.strokeRect(150, 305, 74, 30);
  });
  sheet(kit, 'plan', 512, 360, (g, w, h) => {
    g.strokeStyle = 'rgba(46,62,78,.8)'; g.lineWidth = 3;
    g.strokeRect(20, 20, w - 40, h - 40);
    for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(40, 90 + k * 80); g.bezierCurveTo(180, 60 + k * 90, 300, 160 + k * 40, 470, 80 + k * 90); g.stroke(); }
    for (const [x, y] of [[130, 100], [300, 180], [380, 270]]) { g.beginPath(); g.arc(x, y, 18, 0, PI * 2); g.stroke(); }
    g.fillStyle = '#2f3c4a'; g.font = 'italic 22px Georgia';
    g.fillText('South Quay', 150, 80); g.fillText('Pump station', 270, 232); g.fillText('South Channel', 60, 300);
    g.strokeStyle = '#8c3a2a'; g.setLineDash([10, 8]); g.beginPath(); g.moveTo(130, 118); g.lineTo(380, 252); g.stroke();
  });
  batch.add('plan', flat(.66, .46), { p: [.42, DESK + .002, -.08], r: [0, -.12, 0] });
  batch.add('order', flat(.21, .3), { p: [-.29, DESK + .004, .13], r: [0, .14, 0] });
  batch.add('order', flat(.21, .3), { p: [-.32, DESK + .003, .11], r: [0, -.08, 0], tint: 0xd0c8b0 });
  // Rolled plans and weights.
  for (const [x, z, a] of [[.52, -.33, .06], [.6, -.27, -.1]]) batch.add('enamel', cyl(.022, .022, .5, 12), { p: [x, DESK + .022, z], r: [0, a, PI / 2], tint: 0xc8b894 });
  batch.add('brass', cyl(.028, .034, .03, 14), { p: [.72, DESK + .017, .1] });
  // Pencils.
  for (const [x, z, a, tint] of [[-.33, .3, .9, 0xb04030], [.3, .28, 1.9, 0xc89850]]) batch.add('enamel', cyl(.0048, .0048, .17, 6), { p: [x, DESK + .006, z], r: [PI / 2, 0, a], tint });
  // Ledgers, not squared up.
  let y = DESK;
  for (const [t, tint, a] of [[.05, 0x5a7060, .08], [.035, 0x8a5040, -.12], [.045, 0x607080, .2]]) {
    batch.add('leather', round(.25, t, .33, .008), { p: [.68, y + t / 2, .22], r: [0, a, 0], tint: new T.Color(tint).multiplyScalar(2) });
    batch.add('linen', box(.235, t * .66, .006), { p: [.68 + Math.sin(a) * .165, y + t / 2, .22 + Math.cos(a) * .163], r: [0, a, 0] });
    y += t;
  }
  // Enamel mug with a chipped rim and cold tea.
  batch.add('enamel', cyl(.042, .037, .095, 20, true), { p: [-.72, DESK + .048, .18] });
  batch.add('tar', new T.CircleGeometry(.039, 20).rotateX(-PI / 2), { p: [-.72, DESK + .07, .18], tint: 0x7a5030 });
  batch.add('tar', new T.TorusGeometry(.042, .003, 5, 24).rotateX(PI / 2), { p: [-.72, DESK + .096, .18] });
  batch.add('enamel', new T.TorusGeometry(.027, .007, 8, 16), { p: [-.767, DESK + .048, .18] });
  batch.add('walnut', lathe([[0, .1], [.02, .09], [.008, .05], [.024, .02], [.026, 0], [0, 0]]), { p: [-.05, DESK, -.27] });
  // Spike of pink slips.
  batch.add('iron', cyl(.002, .002, .16, 6), { p: [.22, DESK + .08, -.3] });
  for (let i = 0; i < 14; i++) batch.add('linen', box(.085, .002, .11), { p: [.22 + (r() - .5) * .012, DESK + .006 + i * .0045, -.3], r: [0, r() * 1.2, 0], tint: 0xe8a898 });

  // Mara's red notebook: its own meshes, so the story can put it there or not.
  const book = new T.Group();
  for (const [g, material, p] of /** @type {[T.BufferGeometry, string, number[]][]} */ ([[round(.13, .024, .19, .006), 'redCloth', [0, .012, 0]], [box(.124, .016, .004), 'linen', [0, .012, .0952]], [box(.008, .027, .192), 'tar', [.035, .012, 0]]])) {
    const mesh = new T.Mesh(kit.own(g), kit.materials[material]);
    const count = g.attributes.position.count;
    g.setAttribute('color', new T.BufferAttribute(new Float32Array(count * 3).fill(1), 3));
    mesh.position.fromArray(p);
    mesh.castShadow = mesh.receiveShadow = true;
    book.add(mesh);
  }
  book.position.set(.38, DESK + .001, .23);
  book.rotation.y = -.28;
  group.add(book);

  return {
    mara: { p: [.35, 0, .82], yaw: PI },
    ines: { p: [-.1, 0, -.74], yaw: 0 },
    sil: { p: [-1.25, 0, .4], yaw: PI * .7 },
    teo: { p: [1.3, 0, -.12], yaw: -PI / 2 },
    table: { p: [.1, DESK, .15], yaw: 0 },
    window: { p: [1.1, 1.75, Z0], yaw: 0 },
    key: { p: [.06, DESK + .01, .18], yaw: 0 },
    notebook: { p: [.38, DESK + .02, .23], yaw: 0 },
    book,
  };
}

function chair(batch, x, z, turn, mended) {
  const place = new T.Matrix4().makeRotationY(turn).setPosition(x, 0, z);
  const put = (name, g, px, py, pz, tint, rx = 0) => batch.add(name, g, { tint, matrix: place.clone().multiply(new T.Matrix4().makeRotationX(rx).setPosition(px, py, pz)) });
  put('walnut', round(.44, .045, .42, .02), 0, .46, 0, 0xe0d0c0);
  const leg = lathe([[.014, 0], [.022, .03], [.017, .08], [.024, .24], [.018, .4], [.022, .45]], 10);
  for (const [dx, dz] of [[-.18, .17], [.18, .17], [-.18, -.17], [.18, -.17]]) put('walnut', leg, dx, 0, dz, 0xc8b8a8);
  for (const dx of [-.19, .19]) put('walnut', round(.04, .52, .035), dx, .73, -.21, 0xc8b8a8, -.1);
  put('walnut', round(.46, .09, .028), 0, .96, -.235, 0xe0d0c0, -.1);
  for (const dx of [-.07, .07]) put('walnut', round(.045, .42, .016, .006), dx, .7, -.21, 0xd0c0b0, -.1);
  if (mended) for (let i = 0; i < 5; i++) put('brass', new T.TorusGeometry(.028, .0035, 5, 12), .19, .66 + i * .012, -.208, 0xb8a080, PI / 2);
}

// Shelves, cabinet, coat, wall things and floor clutter round the desk.
function furniture(kit, batch, group, models, r, vault) {
  chair(batch, -.28, -1.45, .25, true);
  chair(batch, 2.05, 1.7, -PI / 2 + .3, false);
  // Ledger shelves on the right wall.
  for (const [y, z0, z1] of [[1.55, .0, 2.3], [2.02, -.2, 2.3], [2.48, .2, 2.1]]) {
    batch.add('walnut', box(.28, .035, z1 - z0), { p: [X1 - .15, y, (z0 + z1) / 2] });
    for (const z of [z0 + .15, z1 - .15]) rod(batch, 'iron', [X1 - .01, y - .22, z], [X1 - .25, y - .02, z], .01);
    for (let z = z0 + .06; z < z1 - .08;) {
      const t = .04 + r() * .05, h = .24 + r() * .13;
      if (r() < .12) { z += .1; continue; }
      const lean = r() < .08 ? .2 : 0;
      batch.add('leather', round(.2 + r() * .04, h, t, .008), { p: [X1 - .14, y + .018 + h / 2, z + t / 2], r: [lean, 0, 0], tint: new T.Color().setHSL([.02, .09, .3, .58][r() * 4 | 0], .35, .35 + r() * .35) });
      batch.add('linen', box(.004, .05, t * .7), { p: [X1 - .265, y + .02 + h * .7, z + t / 2], r: [lean, 0, 0], tint: 0xd0c0a0 });
      z += t + .004;
    }
  }
  // Card cabinet under the lantern.
  batch.add('walnut', round(.5, 1.34, .62, .015), { p: [X1 - .27, .67, -.95], tint: 0xc0b0a0 });
  for (let i = 0; i < 5; i++) for (const dz of [-.15, .15]) {
    const y = .17 + i * .25, open = i === 3 && dz > 0 ? .1 : 0;
    batch.add('walnut', round(.03, .21, .27, .006), { p: [X1 - .53 - open, y, -.95 + dz], tint: 0xe8d8c8 });
    batch.add('brass', box(.008, .05, .1), { p: [X1 - .55 - open, y + .03, -.95 + dz] });
    batch.add('linen', box(.004, .032, .075), { p: [X1 - .556 - open, y + .03, -.95 + dz] });
    batch.add('brass', new T.SphereGeometry(.014, 8, 6), { p: [X1 - .555 - open, y - .045, -.95 + dz] });
    if (open) batch.add('walnut', box(.1, .16, .24), { p: [X1 - .48, y - .01, -.95 + dz], tint: 0x807060 });
  }
  // Oilskin and cap on hooks by the door.
  batch.add('walnut', box(.03, .1, .9), { p: [X1 - .015, 1.72, 2.75] });
  const hang = (top, bottom, len, seed, x, y, z, rx = 0) => {
    const g = new T.CylinderGeometry(top, bottom, len, 28, 10);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i)), low = .5 - p.getY(i) / len;
      const fold = 1 + (Math.sin(a * 9 + seed) * .12 + Math.sin(a * 4 + seed * 2) * .1) * low + .05 * Math.sin(p.getY(i) * 23 + a * 3);
      p.setXYZ(i, p.getX(i) * fold * .5, p.getY(i), p.getZ(i) * fold);
    }
    g.computeVertexNormals();
    batch.add('wool', g, { p: [x, y, z], r: [rx, 0, 0], tint: 0xa4aec6 });
  };
  hang(.17, .26, .98, 1, X1 - .15, 1.12, 2.55);
  hang(.045, .17, .13, 2, X1 - .14, 1.67, 2.55);
  for (const side of [-1, 1]) hang(.065, .05, .72, 3 + side, X1 - .15, 1.24, 2.55 + side * .23, -side * .09);
  for (const side of [-1, 1]) batch.add('wool', box(.02, .22, .08), { p: [X1 - .25, 1.56, 2.55 + side * .05], r: [side * .45, 0, 0], tint: 0xb0bad0 });
  for (let i = 0; i < 4; i++) batch.add('brass', new T.SphereGeometry(.014, 8, 6), { p: [X1 - .28, 1.42 - i * .17, 2.52] });
  batch.add('wool', lathe([[0, .09], [.07, .085], [.1, .05], [.14, .012], [.145, 0]], 18), { p: [X1 - .12, 1.77, 3.02], r: [0, 0, .5] });
  // Bucket under the drip, crates of unanswered post, a wall lamp long dead.
  batch.model(models.wooden_bucket_01, { p: [1.95, 0, -2.05] });
  batch.model(models.wooden_crate_02, { p: [-2.6, 0, .9], r: [0, .3, 0] });
  batch.model(models.wooden_crate_02, { p: [-2.62, .47, .93], r: [0, -.1, 0], s: .8 });
  batch.model(models.industrial_wall_lamp, { p: [X1 - .01, 2.3, -.1], r: [0, -PI / 2, 0] });
  for (let i = 0; i < 26; i++) {
    batch.add('linen', box(.19, .006, .12), { p: [-2.45 + (r() - .5) * .25, .86 + i * .0065, .95 + (r() - .5) * .15], r: [0, (r() - .5) * .8, 0], tint: [0xd8c8a8, 0xc0b090, 0xe8d8b8][i % 3] });
  }
  // The wall clock: its hands are the story's (office-stage.js).
  const cy = 2.3, cz = -1.0;
  batch.add('walnut', cyl(.21, .21, .08, 32), { p: [X1 - .045, cy, cz], r: [0, 0, PI / 2] });
  batch.add('brass', new T.TorusGeometry(.176, .013, 8, 36), { p: [X1 - .087, cy, cz], r: [0, PI / 2, 0] });
  // Pinned on the wall: the gate plan and old orders.
  const pin = (name, w, h, x, y, a) => {
    batch.add(name, new T.PlaneGeometry(w, h), { p: [x, y, Z0 + .008], r: [0, 0, a] });
    batch.add('brass', new T.SphereGeometry(.012, 6, 4), { p: [x, y + h / 2 - .03, Z0 + .014] });
  };
  if (ward) {
    pin('plan', 1.2, .84, -1.35, 1.95, .015);
    pin('order', .25, .35, -2.3, 1.85, -.07);
    pin('order', .22, .31, -.45, 1.55, .11);
  }
  // The harbour map, framed, on the wall behind whoever stands before the desk.
  if (!vault) {
    batch.add('plan', new T.PlaneGeometry(1.38, .97), { p: [.78, 1.93, Z1 - .02], r: [0, PI, 0] });
    for (const y of [-.52, .52]) batch.add('walnut', box(1.52, .075, .05), { p: [.78, 1.93 + y, Z1 - .025], tint: 0xc0b0a0 });
    for (const x of [-.725, .725]) batch.add('walnut', box(.075, 1.04, .05), { p: [.78 + x, 1.93, Z1 - .025], tint: 0xc0b0a0 });
  }
  // A thin rug, worn through where the chair goes.
  batch.add('wool', box(2.3, .008, 1.6), { p: [0, .004, .3], r: [0, .03, 0], tint: 0xb87c66 });
  batch.add('burlap', box(.5, .002, .34), { p: [-.2, .009, -.55], r: [0, .3, 0], tint: 0x706050 });
}

// Cloth over a mattress: flat on top, falling in folds past the edges.
function drape(width, length, halfW, halfL, top, seed) {
  const g = new T.PlaneGeometry(width, length, 40, 64).rotateX(-PI / 2);
  const s = rng(seed), p1 = s() * 6, p2 = s() * 6;
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), z = p.getZ(i);
    const overX = Math.max(0, Math.abs(x) - halfW), overZ = Math.max(0, z - halfL);
    let y = top + .014 * Math.sin(x * 11 + z * 7 + p1) * Math.sin(z * 5 - x * 3 + p2) + .006 * Math.sin(z * 31 + x * 17);
    if (overX) x = Math.sign(x) * (halfW + overX * .16 + Math.sin(z * 19 + p1) * overX * .14);
    if (overZ) z = halfL + overZ * .16 + Math.sin(x * 23 + p2) * overZ * .14;
    y -= Math.max(overX, overZ) * .95;
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

function beds(kit, batch, group, models, r) {
  // Head at local -z. Two along the back wall, one on each side wall.
  const spots = /** @type {[number, number, number, boolean][]} */ ([[-1.55, -1.72, 0, false], [.95, -1.72, 0, true], [1.55, 2.3, -PI / 2, false], [-3.55, -.9, PI / 2, false]]);
  spots.forEach(([x, z, turn, turned], n) => {
    const place = new T.Matrix4().makeRotationY(turn).setPosition(x, 0, z);
    const put = (name, g, px = 0, py = 0, pz = 0, tint) => batch.add(name, g, { tint, matrix: place.clone().multiply(new T.Matrix4().makeTranslation(px, py, pz)) });
    const bar = (a, b, rad) => {
      const from = V(...a).applyMatrix4(place), to = V(...b).applyMatrix4(place);
      rod(batch, 'iron', from.toArray(), to.toArray(), rad, { seg: 8, tint: 0xc0c4c0 });
    };
    for (const [end, h] of [[-.98, 1.12], [.98, .82]]) {
      for (const dx of [-.45, .45]) {
        bar([dx, 0, end], [dx, h - .08, end], .024);
        put('brass', new T.SphereGeometry(.032, 10, 8), dx, h + .01, end);
      }
      put('iron', tube([[-.45, h - .08, end], [-.34, h, end], [0, h + .02, end], [.34, h, end], [.45, h - .08, end]], .018, 20), 0, 0, 0, 0xc0c4c0);
      bar([-.45, .5, end], [.45, .5, end], .014);
      for (let i = -3; i <= 3; i++) bar([i * .11, .5, end], [i * .11, h - .01, end], .008);
    }
    for (const dx of [-.45, .45]) bar([dx, .4, -.98], [dx, .4, .98], .02);
    // Striped ticking mattress, sheet, turned fold, grey blanket, pillow.
    put('burlap', round(.86, .16, 1.9, .06), 0, .48, 0, 0xc8c0b0);
    put('linen', drape(1.16, turned ? .9 : 1.42, .44, turned ? .34 : .66, .592, n + 2), 0, 0, turned ? .5 : .22);
    put('linen', round(.92, .035, .2, .015), 0, .612, turned ? .04 : -.46);
    put('wool', drape(1.14, .52, .455, .24, .628, n + 9), 0, 0, .66, n % 2 ? 0xd0c8b8 : 0xffffff);
    const pillow = round(.6, .13, .36, .06);
    const p = pillow.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i), pz = p.getZ(i), py = p.getY(i);
      p.setY(i, py * (1 - .55 * Math.exp(-(px * px * 40 + pz * pz * 60))) + .006 * Math.sin(px * 27 + pz * 19));
    }
    pillow.computeVertexNormals();
    put('linen', pillow, n % 2 ? .04 : -.02, .64, -.7);
    // Name card wired to the foot rail.
    put('enamel', box(.14, .09, .006), .18, .68, 1.0, 0xe8e0c8);
    if (n === 0) {
      // A cracked rail splinted and bound.
      put('timber', box(.035, .34, .035), .48, .24, .98);
      for (const y of [.12, .2, .34]) put('rope', new T.TorusGeometry(.038, .008, 5, 12).rotateX(PI / 2), .462, y, .98);
    }
    if (n === 1) {
      put('wool', round(.42, .06, .3, .025), 0, .2, .5, 0x8a7060);
      put('tar', round(.1, .09, .26, .04), -.2, .05, .72);
      put('tar', round(.1, .09, .26, .04), -.06, .05, .76);
    }
  });

  // Bedside table with basin, jug, bandage rolls and a clipboard.
  const tx = .1, tz = .06, ty = .74;
  batch.add('enamel', round(.56, .03, .4, .01), { p: [tx, ty - .015, tz] });
  for (const [dx, dz] of [[-.25, -.17], [.25, -.17], [-.25, .17], [.25, .17]]) rod(batch, 'iron', [tx + dx, 0, tz + dz], [tx + dx, ty - .02, tz + dz], .012);
  batch.add('enamel', lathe([[0, .012], [.08, .012], [.125, .07], [.14, .072], [.128, .062], [.085, 0], [0, 0]], 28), { p: [tx - .12, ty, tz] });
  batch.add('tar', new T.TorusGeometry(.14, .0035, 5, 32).rotateX(PI / 2), { p: [tx - .12, ty + .072, tz] });
  batch.add('enamel', lathe([[0, 0], [.055, 0], [.068, .08], [.042, .15], [.052, .19]], 20), { p: [tx + .17, ty, tz - .08] });
  batch.add('enamel', new T.TorusGeometry(.045, .009, 8, 16), { p: [tx + .235, ty + .1, tz - .08] });
  for (const [dx, dz] of [[.07, .12], [.16, .09]]) batch.add('linen', cyl(.028, .028, .06, 14), { p: [tx + dx, ty + .028, tz + dz], r: [PI / 2, 0, dx * 4] });
  batch.add('linen', drape(.2, .24, .07, .09, .004, 40), { p: [tx + .26, ty, tz + .12], r: [0, .3, 0] });
  // A stool for the lamp, a chair for whoever sits up, buckets, folded sheets.
  batch.add('walnut', cyl(.19, .19, .04, 24), { p: [-.2, .72, -2.35] });
  for (let i = 0; i < 3; i++) rod(batch, 'walnut', [-.2 + Math.cos(i * 2.1) * .2, 0, -2.35 + Math.sin(i * 2.1) * .2], [-.2 + Math.cos(i * 2.1) * .1, .71, -2.35 + Math.sin(i * 2.1) * .1], .02);
  chair(batch, -2.35, 1.15, 2.2, true);
  batch.model(models.wooden_bucket_01, { p: [-2.7, 0, -2.3] });
  batch.model(models.wooden_crate_02, { p: [-3.9, 0, 1.4], r: [0, .2, 0] });
  for (let i = 0; i < 6; i++) batch.add('linen', round(.5, .05, .36, .022), { p: [-3.9 + (r() - .5) * .04, .5 + i * .047, 1.4], r: [0, (r() - .5) * .2, 0], tint: i % 2 ? 0xe8e4d8 : 0xffffff });
  // A canvas screen half drawn between the beds and the door.
  for (const [x, z, a] of [[-3.0, 2.98, .12], [-2.3, 2.96, -.2]]) {
    for (const dx of [-.37, .37]) rod(batch, 'iron', [x + Math.cos(a) * dx, 0, z - Math.sin(a) * dx], [x + Math.cos(a) * dx, 1.68, z - Math.sin(a) * dx], .014);
    const cloth = new T.PlaneGeometry(.72, 1.35, 30, 4);
    const p = cloth.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 38) * .022 * (1.3 - p.getY(i) / 1.35));
    cloth.computeVertexNormals();
    batch.add('linen', cloth, { p: [x, .96, z], r: [0, a, 0], tint: 0xc8c0a8 });
  }

  return {
    mara: { p: [.35, 0, .82], yaw: PI },
    ines: { p: [-.25, 0, -.74], yaw: 0 },
    sil: { p: [-1.3, 0, .35], yaw: PI * .7 },
    teo: { p: [1.3, 0, -.12], yaw: -PI / 2 },
    table: { p: [tx, ty, tz], yaw: 0 },
    window: { p: [1.1, 1.75, Z0], yaw: 0 },
  };
}

// Ten thousand lanterns from Low Bell, racked to the dark.
function lanterns(kit, batch, group, r, time) {
  const COUNT = 4700, LEVELS = 11, STEP = .34, PITCH = .28, START = -3.2;
  // an aisle 3.6 m wide between two walls of them
  const AT = -.2, rows = [-1.8, 1.8, -3.0, 3.0, -4.2, 4.2].map(x => x + AT);
  // the burned street: a black gap in the left wall
  const gap = (x, col, level) => x < AT && col > 8 && col < 16 && level > 2 && level < 6;
  const columns = Math.ceil(COUNT / (rows.length * LEVELS)) + 4;
  const end = START - columns * PITCH;
  
  batch.add('stone', box(11, 6, .2), { p: [AT, 3, end - .6], tint: 0x504840 });
  for (const x of rows) {
    for (let k = 0; k < LEVELS; k++) batch.add('timber', box(.3, .028, Z0 - end - .4), { p: [x, .1 + k * STEP, (Z0 + end) / 2 - .2], tint: 0x9a8a78 });
    for (let z = START + .16; z > end; z -= PITCH * 5) {
      batch.add('iron', box(.045, LEVELS * STEP + .3, .045), { p: [x - .15, (LEVELS * STEP + .3) / 2, z] });
      batch.add('iron', box(.045, LEVELS * STEP + .3, .045), { p: [x + .15, (LEVELS * STEP + .3) / 2, z] });
    }
  }
  // A ladder left against the racks.
  for (const z of [-5.2, -5.65]) rod(batch, 'timber', [AT - .65, 0, z], [AT - 1.34, 3.5, z], .025);
  for (let i = 1; i < 12; i++) rod(batch, 'timber', [AT - .65 - i * .057, i * .29, -5.2], [AT - .65 - i * .057, i * .29, -5.65], .016);

  const cap = cyl(.014, .075, .05, 6, true).translate(0, .11, 0);
  const foot = cyl(.062, .072, .035, 6).translate(0, -.1, 0);
  // Past a few metres the posts and ring are under a pixel: cap and foot only.
  const plain = mergeGeometries([cap, foot]);
  const cage = mergeGeometries([
    cap, foot,
    ...[0, 1, 2, 3].map(i => cyl(.006, .006, .19, 3, true).translate(Math.cos(i * PI / 2 + .5) * .056, 0, Math.sin(i * PI / 2 + .5) * .056)),
    new T.TorusGeometry(.026, .004, 3, 5).translate(0, .155, 0),
  ]);
  const chimney = lathe([[.036, -.085], [.052, -.02], [.028, .085]], 6);
  const flame = kit.own(L.canvasTexture(32, 64, (g, w, h) => {
    g.fillStyle = '#5a2a0c'; g.fillRect(0, 0, w, h);
    g.translate(w / 2, h * .58); g.scale(.62, 1);
    const glow = g.createRadialGradient(0, 0, 1, 0, 0, h * .42);
    glow.addColorStop(0, '#fff6d8'); glow.addColorStop(.2, '#ffc468'); glow.addColorStop(.55, '#b4581c'); glow.addColorStop(1, '#3a1a08');
    g.fillStyle = glow; g.fillRect(-w, -h, w * 2, h * 2);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = 'rgba(15,6,2,.7)'; g.fillRect(0, 0, w, 7);
  }, { repeat: true }));
  flame.repeat.set(4, 1);
  const glass = kit.own(new T.MeshBasicMaterial({ map: flame, side: T.DoubleSide }));
  // every flame breathes on its own; one, near the desk, goes out while you watch and comes back
  glass.onBeforeCompile = shader => {
    shader.uniforms.flameTime = time;
    shader.vertexShader = 'uniform float flameTime;\nvarying float breath;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 where = instanceMatrix[3].xyz;
      float phase = where.x * 41. + where.y * 17. + where.z * 29.;
      breath = .84 + .12 * sin(flameTime * 6.3 + phase) + .07 * sin(flameTime * 17. + phase * 1.7);
      if (abs(where.x - 1.6) < .05 && abs(where.z + 4.32) < .12 && where.y > 1.4 && where.y < 1.7) breath *= 1. - .96 * smoothstep(.55, .6, fract(flameTime / 26. + .4));`);
    shader.fragmentShader = 'varying float breath;\n' + shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= breath;');
  };
  const brass = kit.std('lanternBrass', { color: 0xa87c3a, roughness: .42, metalness: .85, vertexColors: false, emissive: 0x2a1404 });
  const NEAR = 40 * rows.length * LEVELS;
  const cages = new T.InstancedMesh(kit.own(cage), brass, NEAR);
  const far = new T.InstancedMesh(kit.own(plain), brass, COUNT);
  cages.count = far.count = 0;
  const glows = new T.InstancedMesh(kit.own(chimney), glass, COUNT);
  const m = new T.Matrix4(), q = new T.Quaternion(), up = V(0, 1, 0), at = V(), one = V(1, 1, 1), c = new T.Color();
  let n = 0;
  for (let col = 0; n < COUNT; col++) {
    for (let level = 0; level < LEVELS && n < COUNT; level++) {
      for (const x of rows) {
        if (n >= COUNT) break;
        if (r() < .025 || gap(x, col, level)) continue; // claimed, and not put back
        at.set(x + (r() - .5) * .05, .1 + level * STEP + .132, START - col * PITCH + (r() - .5) * .05);
        const s = .9 + r() * .18;
        m.compose(at, q.setFromAxisAngle(up, r() * PI * 2), one.setScalar(s));
        const tier = cages.count < NEAR && col < 42 ? cages : far;
        tier.setMatrixAt(tier.count++, m);
        glows.setMatrixAt(n, m);
        // Most burn low and steady; some gutter; a few are out.
        const burn = r() < .035 ? .05 : .55 + r() ** 3 * 2.2;
        glows.setColorAt(n, c.setRGB(burn, burn * (.82 + r() * .18), burn * (.6 + r() * .3)));
        // Name tags on the near rows.
        if (col < 26 && Math.abs(x - AT) < 2 && r() < .3) {
          const face = Math.sign(AT - x);
          batch.add('enamel', new T.PlaneGeometry(.055, .075), { p: [at.x + face * .1, at.y - .1, at.z + .03], r: [0, face * PI / 2, (r() - .5) * .5], tint: 0xe0d0a8 });
        }
        n++;
      }
    }
  }
  // the polished floor gives them back: the flames again, upside down under a dark glaze
  const under = new T.InstancedMesh(glows.geometry, glass, n);
  const flip = new T.Matrix4().makeScale(1, -1, 1);
  for (let i = 0; i < n; i++) {
    glows.getMatrixAt(i, m);
    under.setMatrixAt(i, m.premultiply(flip));
    glows.getColorAt(i, c);
    under.setColorAt(i, c.multiplyScalar(.6));
  }
  under.name = 'lantern flames in the floor';
  under.raycast = () => {};
  under.computeBoundingSphere();
  const floor = new T.Mesh(kit.own(new T.PlaneGeometry(11, Z0 - end + 1).rotateX(-PI / 2)),
    kit.own(new T.MeshStandardMaterial({ color: 0x0a0705, roughness: .14, metalness: .2, transparent: true, opacity: .8 })));
  floor.position.set(AT, .002, (Z0 + end - 1) / 2);
  floor.receiveShadow = true;
  group.add(under, floor);
  const chalk = kit.std('chalkName', { transparent: true, depthWrite: false, roughness: 1, emissive: 0x3a342a, map: kit.own(L.canvasTexture(512, 80, (g, w, h) => {
    g.fillStyle = '#ddd6c4'; g.font = '600 52px "Bradley Hand", "Segoe Print", cursive'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('OUR STREET', w / 2, h / 2);
  })) });
  chalk.userData.noShadow = true;
  batch.add('chalkName', new T.PlaneGeometry(1.6, .25), { p: [AT - 1.63, .1 + 3 * STEP - .08, START - 12 * PITCH], r: [0, PI / 2, 0] });
  batch.add('tar', box(.02, 3 * STEP, 7 * PITCH), { p: [AT - 1.99, .1 + 4.5 * STEP, START - 12 * PITCH] });
  glows.name = 'lantern flames';
  cages.name = far.name = 'lantern cages';
  for (const mesh of [cages, far, glows]) {
    mesh.raycast = () => {};
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
}
