// Nine years ago, as the body remembers it: black water coming up, hard light from a high grating,
// the sea-gate wheel. Everything else is silhouette.
import * as T from 'three';
import * as L from './lib.js';
import { DRY } from './dry.js';
import { mist } from './quay.js';
import { createCity } from './city.js';
import { addFronts } from './street.js';
import { makeClockFace } from './clock.js';
import { inHand, redPencil } from './signs.js';
import { STREET } from '../street-on.js';

const { box, cyl, rod, tube, V } = L;
const PI = Math.PI;

// The night street at recording:3 (STREET): the water outside goes from DEEP to the sill of the window with the
// paper boat, as the wheel goes. Road, fronts and her window stand this far from where they used to.
const DEEP = -1.7, SILL = .95, TOWN = [-2.7, 3.62, 6], ROAD = -6.4 + TOWN[1];
const streetAt = p => DEEP + (SILL - DEEP) * p; // the street water's height
const FLICKER = 1.1; // seconds a lamp takes to die once the water is at it
const ROOM = { w: 1.5, h: 1.9, d: .55 }; // what is behind her window
// its three lamps: x, z, and the height of the bulb, which is where the water puts it out (p .5, .67, .92). They go
// out from the far side of the street in toward her window, and all stand clear of the wheel's rim (acts.js).
const LAMPS = [[8.05, -9, streetAt(.5)], [7.6, -10.6, streetAt(.67)], [5.9, -9.4, streetAt(.92)]];

export default async function memory(kit) {
  L.commonMaterials(kit);
  const group = new T.Group();
  group.name = 'Low Bell sea gate';
  const batch = L.createBatch(kit);
  const time = { value: 0 };
  const fog = new T.FogExp2(0x06121a, .03);
  kit.pbr('gate', 'rusty_metal_02', 1.7, { mean: [.075, .1, .105], roughness: .55, metalness: .4 });
  kit.pbr('wool', 'hessian_230', .4, { color: 0x9a4a3c, roughness: 1, side: T.DoubleSide });
  kit.std('paper', { color: 0xc8c0aa, roughness: .9, side: T.DoubleSide });
  // one coat of signal red over old iron: the colour of the thing the whole night turns on
  kit.std('wheelRed', { color: 0xa81a12, roughness: .9, metalness: .2, roughnessMap: kit.map('rusty_metal_02_rough'), normalMap: kit.map('rusty_metal_02_nor') });
  kit.materials.wheelRed.userData.tile = .8;
  kit.std('black', { color: 0x020303, roughness: .9 });

  // (STREET: it ends at the gate; past it there is only the street, seen from above)
  batch.add('stone', box(14, .2, STREET ? 9.7 : 14), { p: [0, -.45, STREET ? .15 : -2], tint: 0x8a9698 });
  // The gate: riveted plates between girders.
  // a window to the street, right of the wheel: nothing of the gate stands in it
  // (STREET: taller and wider, so the eye at the wheel sees down into the street through it)
  const WIN = STREET ? { x0: 1.05, x1: 4.95, y0: .2, y1: 3.9 } : { x0: 1.35, x1: 4.45, y0: .95, y1: 3.45 };
  const inWindow = (x, y) => x > WIN.x0 && x < WIN.x1 && y > WIN.y0 && y < WIN.y1;
  for (let x = -4.5; x <= 4.5; x += 1.5) {
    if (x > WIN.x0 && x < WIN.x1) {
      batch.add('gate', box(.2, WIN.y0 + .4, .28), { p: [x, (WIN.y0 - .4) / 2, -4.6] });
      batch.add('gate', box(.2, 5.6 - WIN.y1, .28), { p: [x, (5.6 + WIN.y1) / 2, -4.6] });
      continue;
    }
    batch.add('gate', box(.2, 6, .28), { p: [x, 2.6, -4.6] });
    batch.add('gate', box(.42, 6, .05), { p: [x, 2.6, -4.44] });
    for (let y = .15; y < 5; y += .3) for (const dx of [-.15, .15]) if (!inWindow(x + dx, y)) batch.add('iron', new T.SphereGeometry(.024, 5, 4), { p: [x + dx, y, -4.4] });
  }
  { // the plates, cut out round the window
    const wall = new T.Matrix4().makeTranslation(0, -.4, -4.72);
    batch.add('gate', L.pierced(10.4, 5.8, .14, [[5.2 + WIN.x0, WIN.y0 + .4, WIN.x1 - WIN.x0, WIN.y1 - WIN.y0]]), { matrix: wall });
    const w = WIN.x1 - WIN.x0, h = WIN.y1 - WIN.y0, cx = (WIN.x0 + WIN.x1) / 2, cy = (WIN.y0 + WIN.y1) / 2;
    for (const y of [WIN.y0, WIN.y1]) batch.add('timber', box(w + .24, .12, .3), { p: [cx, y, -4.68] });
    for (const x of [WIN.x0, WIN.x1]) batch.add('timber', box(.12, h + .12, .3), { p: [x, cy, -4.68] });
    if (!STREET) batch.add('timber', box(.055, h, .07), { p: [cx, cy, -4.76] });
    batch.add('timber', box(w, .055, .07), { p: [cx, WIN.y0 + h * (STREET ? .9 : .68), -4.76] });
  }
  for (const y of [1.2, 2.75, 4.3]) {
    if (y > WIN.y0 && y < WIN.y1) {
      batch.add('gate', box(5 + WIN.x0, .16, .34), { p: [(WIN.x0 - 5) / 2, y, -4.6] });
      batch.add('gate', box(5 - WIN.x1, .16, .34), { p: [(WIN.x1 + 5) / 2, y, -4.6] });
    } else batch.add('gate', box(10, .16, .34), { p: [0, y, -4.6] });
  }
  // High gantry and rails, to break the light.
  for (let x = -5; x <= 5; x += .42) batch.add('iron', box(.07, .06, 1.7), { p: [x, 4.55, -3.4] });
  for (const z of [-2.55, -4.2]) batch.add('iron', box(10.4, .14, .1), { p: [0, 4.5, z] });
  for (let x = -5; x <= 5; x += .9) rod(batch, 'iron', [x, 4.55, -2.55], [x, 5.45, -2.55], .025);
  rod(batch, 'iron', [-5, 5.45, -2.55], [5, 5.45, -2.55], .035);
  // Pipes and a ladder at the sides.
  for (const [x, z, rad] of [[-3.4, -3.6, .26], [-2.95, -3.9, .14], [4.75, -3.6, .26]]) {
    batch.add('gate', cyl(rad, rad, 6, 16), { p: [x, 2.6, z] });
    for (let y = .5; y < 5; y += 1.3) batch.add('iron', new T.TorusGeometry(rad + .02, .04, 6, 20), { p: [x, y, z], r: [PI / 2, 0, 0] });
  }
  for (const x of [-2.4, -2]) rod(batch, 'iron', [x, 0, -4.2], [x, 4.6, -4.2], .028);
  for (let y = .3; y < 4.5; y += .3) rod(batch, 'iron', [-2.4, y, -4.2], [-2, y, -4.2], .018);
  batch.add('brick', box(.5, 6, 8), { p: [-5.4, 2.6, -1], tint: 0xb0a49c });
  batch.add('brick', box(.5, 6, 8), { p: [5.4, 2.6, -1], tint: 0xb0a49c });

  // The wheel on its spindle, facing her.
  const W = V(0, 1.12, -.9), R = .56;
  batch.add('gate', cyl(.11, .15, 1.6, 18), { p: [0, W.y, -1.75], r: [PI / 2, 0, 0] });
  batch.add('gate', box(.7, 1.5, .55), { p: [0, .55, -2.75] });
  batch.add('gate', cyl(.32, .32, .2, 20), { p: [0, W.y, -2.45], r: [PI / 2, 0, 0] });
  for (let i = 0; i < 8; i++) batch.add('iron', new T.SphereGeometry(.036, 6, 4), { p: [Math.cos(i * PI / 4) * .25, W.y + Math.sin(i * PI / 4) * .25, -2.33] });
  const wheel = new T.Group();
  wheel.position.copy(W);
  const spin = L.createBatch(kit);
  spin.add('wheelRed', new T.TorusGeometry(R, .058, 18, 96));
  spin.add('wheelRed', new T.TorusGeometry(R * .2, .03, 12, 32), { p: [0, 0, .05] });
  spin.add('wheelRed', cyl(.12, .14, .14, 32), { r: [PI / 2, 0, 0] });
  spin.add('iron', cyl(.07, .07, .2, 6), { r: [PI / 2, 0, 0] });
  for (let i = 0; i < 6; i++) {
    const a = i * PI / 3 + PI / 6;
    spin.add('iron', new T.SphereGeometry(.018, 8, 6), { p: [Math.cos(a) * .095, Math.sin(a) * .095, .075] });
    const b = i * PI / 3;
    spin.add('wheelRed', cyl(.026, .03, .13, 12), { p: [Math.cos(b) * (R + .09), Math.sin(b) * (R + .09), 0], r: [0, 0, b - PI / 2] });
  }
  for (let i = 0; i < 6; i++) {
    const a = i * PI / 3;
    spin.add('wheelRed', tube([[0, 0, 0], [Math.cos(a + .2) * R * .5, Math.sin(a + .2) * R * .5, -.07], [Math.cos(a) * R, Math.sin(a) * R, 0]], .032, 14, 8));
  }
  spin.build(wheel);
  group.add(wheel);

  // The painted board by the window: what the wheel does, in a picture.
  kit.std('board', { map: kit.own(gateBoard()), roughness: .65, emissive: 0x141008, emissiveIntensity: 1 });
  batch.add('timber', box(1.34, .98, .07), { p: [-1.42, 2.1, -4.4] });
  batch.add('board', new T.PlaneGeometry(1.24, .88), { p: [-1.42, 2.1, -4.36], keepUV: true });
  // and the same promise on the floor: an arrow from the wheel to the window over the street
  kit.std('arrow', { color: 0xc99a1c, roughness: .5 });
  const way = V(2.6, 0, -4.2).sub(V(.55, 0, -.9)), turn = Math.atan2(way.x, way.z), long = way.length();
  batch.add('arrow', box(.16, .012, long - .5), { p: [.55 + way.x * .42, -.34, -.9 + way.z * .42], r: [0, turn, 0] });
  batch.add('arrow', new T.ConeGeometry(.3, .5, 3).rotateX(PI / 2).scale(1, .03, 1), { p: [.55 + way.x * .9, -.34, -.9 + way.z * .9], r: [0, turn, 0] });
  batch.build(group);

  // The alarm: a bell up on the gantry and a rope that hangs where she can reach it.
  const bell = new T.Group(), alarm = L.createBatch(kit);
  bell.position.set(-1.55, 3.55, -1.3);
  alarm.add('brass', new T.LatheGeometry([[0, .34], [.07, .33], [.12, .24], [.14, .08], [.23, 0]].map(([x, y]) => new T.Vector2(x, y)), 28), { p: [0, -.34, 0] });
  alarm.add('iron', box(.34, .07, .08), { p: [0, .04, 0] });
  alarm.add('rope', tube([[.12, 0, 0], [.14, -.9, .02], [.12, -1.7, 0], [.13, -2.25, .02]], .016, 24));
  alarm.add('rope', new T.SphereGeometry(.05, 12, 8), { p: [.13, -2.28, .02], s: [1, 1.8, 1] });
  alarm.build(bell);
  group.add(bell);

  // The clock, over the board.
  const clock = makeClockFace(kit, .34);
  clock.mesh.position.set(-1.42, 3.05, -4.38);
  group.add(clock.mesh);

  // Through the window: our street, below the gate, and the hill with its hospital.
  const far = L.createBatch(kit), wall = STREET ? L.createBatch(kit) : far;
  const town = new T.Group();
  if (STREET) town.position.set(TOWN[0], TOWN[1], TOWN[2]);
  // STREET: everything out there, in one piece. It is this high only for the wheel (calm); before that it lies as
  // low as it always did, so the hill and its hospital stand over the roofs.
  const outside = new T.Group();
  group.add(outside);
  outside.add(town);
  L.wet(kit.pbr('road', 'cobblestone_floor_08', 2.3, { mean: [.075, .07, .062] }), { time }, null, { puddles: 1 });
  far.add('road', new T.PlaneGeometry(40, 20).rotateX(-PI / 2), { p: [8, -6.4, -15] });
  wall.add('stone', box(40, 4.4, .5), { p: [8, -5.6, -5.6], tint: 0x55605c });
  await addFronts(kit, far, [['frontB', [-4, -6.4, -19], 0], ['frontB', [8, -6.4, -19.6], 0], ['frontB', [20, -6.4, -20], 0]]);
  if (!STREET) for (const [x, z] of [[4, -15], [11, -16], [17, -15]]) {
    far.add('iron', cyl(.06, .09, 3, 8), { p: [x, -4.9, z] });
    far.add('bulb', new T.SphereGeometry(.11, 10, 8), { p: [x, -3.3, z] });
  }
  far.build(town, { shadows: false });
  if (!STREET) for (const x of [4, 11, 17]) {
    const lamp = new T.PointLight(0xffb266, 26, 13, 2);
    lamp.position.set(x, -3.1, -16.4);
    group.add(lamp);
  }
  // STREET: each lamp has a bulb and a light of its own, to be put out one at a time
  const glow = new T.Color(2.6, 1.05, .28), posts = L.createBatch(kit);
  const lamps = !STREET ? [] : LAMPS.map(([x, z, y]) => {
    posts.add('iron', cyl(.05, .09, y - ROAD, 8), { p: [x, (y + ROAD) / 2 - .1, z] });
    posts.add('iron', cyl(.12, .25, .1, 12), { p: [x, y + .21, z] });
    for (const dx of [-.14, .14]) posts.add('iron', box(.025, .3, .025), { p: [x + dx, y + .02, z] });
    posts.add('iron', box(.34, .05, .1), { p: [x, y - .15, z] });
    const skin = kit.own(new T.MeshBasicMaterial({ color: glow.clone() }));
    const bulb = new T.Mesh(kit.own(new T.SphereGeometry(.16, 14, 10)), skin);
    bulb.position.set(x, y, z);
    const light = new T.PointLight(0xffb266, 17, 10, 2);
    light.position.set(x - .1, y + .1, z - .45);
    outside.add(bulb, light);
    return { x, y, z, skin, light, died: null, dark: false };
  });
  if (STREET) {
    wall.build(group, { shadows: false });
    posts.build(outside, { shadows: false });
    kit.materials.paneLit.color.multiplyScalar(.045); // nobody else is awake: the only warm thing left is hers
    Object.assign(kit.materials.glassDark, { roughness: .5, metalness: .1 }); // no bright points left in their dark panes
  }
  // the window with the paper boat: hers
  const home = new T.Group();
  home.position.set(10.7, -1.5, -19.3);
  const room = STREET ? herRoom(kit) : null;
  const roomGlass = kit.own(new T.MeshBasicMaterial({ color: new T.Color(.012, .016, .022) }));
  const paperBoat = L.createBatch(kit);
  if (room) {
    // the water stops just under its sill
    home.position.set(8.9, SILL + .07 + ROOM.h / 2 - TOWN[1], -18.65);
    home.add(room.group);
  } else {
    home.add(new T.Mesh(kit.own(new T.PlaneGeometry(1.2, 1.5)), roomGlass));
    paperBoat.add('paper', new T.CylinderGeometry(.34, .2, .2, 4, 1).scale(1, 1, .35), { p: [0, -.45, .08] });
    paperBoat.add('paper', new T.ConeGeometry(.17, .38, 4).scale(1, 1, .25), { p: [0, -.17, .08] });
    paperBoat.add('timber', box(1.34, .08, .1), { p: [0, -.78, .06] });
    paperBoat.add('timber', box(1.34, .08, .1), { p: [0, .78, .06] });
    for (const x of [-.63, 0, .63]) paperBoat.add('timber', box(.05, 1.56, .06), { p: [x, 0, x ? .06 : -.01] });
    paperBoat.build(home);
  }
  town.add(home);
  const hers = home.position.clone().add(town.position);
  // STREET: the black water in it
  const street = STREET ? streetWater(kit, { time, fog, lamps, window: hers }) : null;
  if (street) outside.add(street);
  const rainLamps = L.lampUniforms(STREET ? lamps.map(l => ({ p: [l.x, l.y, l.z], power: 9 })) : [4, 11, 17].map(x => ({ p: [x, -3.1, -16.4], power: 40 })));
  const rainLit = rainLamps.lampCol.value.map(c => c.clone());
  // the hill and the hospital with its red cross
  createCity(kit, group, { waterY: -9, seed: 51, fog: { color: new T.Color(0x0d1620) }, time, ferries: [], smoke: [9, 0], arcs: [[30, -52, 100, 0, 2]] });
  const ward = new T.Group();
  ward.position.set(42, 12, -92);
  const stone = kit.own(new T.MeshBasicMaterial({ color: new T.Color(.085, .1, .12), fog: false }));
  const lit = kit.own(new T.MeshBasicMaterial({ color: new T.Color(1.5, 1.15, .7), fog: false }));
  const cross = kit.own(new T.MeshBasicMaterial({ color: new T.Color(3.2, .06, .03), fog: false }));
  const slab = (w, h, d, x, y, z, m) => {
    const mesh = new T.Mesh(kit.own(box(w, h, d)), m);
    mesh.position.set(x, y, z);
    ward.add(mesh);
  };
  slab(22, 8, 4, 0, 0, 0, stone);
  slab(7, 6, 4.2, 0, 6, 0, stone);
  slab(60, 10, 3, 0, -9, -1, stone);
  for (let i = -5; i <= 5; i++) for (const y of [-1.6, 1.4]) if ((i * 7 + (y > 0 ? 3 : 0) + 40) % 5 > 1) slab(.7, 1.1, .1, i * 1.9, y, 2.05, lit);
  for (const [w, x, y] of [[23, 0, 4.3], [8, 0, 9.3]]) slab(w, .5, 4.6, x, y, 0, stone);
  for (const x of [-9, -5, 6, 9.5]) slab(.8, 2, .8, x, 5, 0, stone);
  slab(3.2, 1, .1, 0, 6.4, 2.2, cross);
  slab(1, 3.2, .1, 0, 6.4, 2.2, cross);
  group.add(ward);
  // A child's paper boat and one small shoe, lifted by the rising water.
  const adrift = new T.Group(), drift = L.createBatch(kit);
  const hull = new T.ConeGeometry(.11, .34, 4).rotateZ(PI / 2).scale(1, .42, .7);
  drift.add('paper', hull, { p: [.62, .02, .45], r: [0, .5, 0] });
  drift.add('paper', new T.ConeGeometry(.07, .13, 4), { p: [.62, .09, .45], r: [0, .5, 0], s: [1, 1, .25] });
  drift.add('wool', box(.11, .07, .24), { p: [1.05, 0, .1], r: [.1, -.8, .12] });
  drift.add('wool', cyl(.05, .055, .07, 12), { p: [1.11, .06, .045], r: [.1, -.8, .12] });
  drift.build(adrift);
  group.add(adrift);
  L.blockers(kit, group, [[11, 6, .4, 0, 3, -4.6], [.5, 6, 8, -5.4, 3, -1], [.5, 6, 8, 5.4, 3, -1]]);

  // Lamps: two high and hot behind the grating, one low and dying by the wall.
  const lampBatch = L.createBatch(kit);
  const high = L.lantern(kit, lampBatch, group, [-1.7, 4.05, -3.9], { power: 30, distance: 12, size: 1.5 });
  const side = L.lantern(kit, lampBatch, group, [-3.05, 2.5, -3.95], { power: 9, distance: 8 });
  lampBatch.build(group);
  const practicals = [high, side];

  group.add(new T.HemisphereLight(0x35707c, 0x2e261e, .3));
  const back = new T.DirectionalLight(0x6fb0c4, .25);
  back.position.set(4, 5, -3);
  group.add(back);
  const key = L.createSpotKey({ color: 0xffc084, intensity: 130, distance: 12, angle: .6 });
  key.position.set(-1.9, 4.6, -2.3);
  key.target.position.set(.15, .5, -.5);
  group.add(key, key.target);
  // Cold light pooled against the gate, so wheel and people read as shapes in front of it.
  const gateLight = new T.PointLight(0x58a8c0, STREET ? 1.6 : 7, 9, 2);
  gateLight.position.set(-.4, 2.3, -3.6);
  group.add(gateLight);
  // The shaft down the ladder is the story: it pools on whoever stands under it, and the
  // wheel's near side catches it.
  const spill = new T.PointLight(0xffc084, 11, 6, 2);
  spill.position.set(1.6, 3.0, -2.4);
  const glint = new T.PointLight(0xffc084, 3.2, 3.2, 2);
  glint.position.set(-.75, 1.75, .05);
  group.add(glint);
  group.add(spill);

  // Hard shafts: soft-edged cones of lit spray.
  const shaftMaterial = kit.own(new T.ShaderMaterial({
    name: 'shaft', transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    uniforms: { wetTime: time, tint: { value: new T.Color(0xffc084) }, strength: { value: STREET ? .13 : .32 } },
    vertexShader: `varying vec2 vUv; varying vec3 n, view, wPos; void main(){ vUv = uv; wPos = (modelMatrix*vec4(position,1.)).xyz;
      n = normalize(mat3(modelMatrix)*normal); view = cameraPosition - wPos; gl_Position = projectionMatrix*viewMatrix*vec4(wPos,1.); }`,
    fragmentShader: `uniform float wetTime, strength; uniform vec3 tint; varying vec2 vUv; varying vec3 n, view, wPos;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
      float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+1.),f.x), f.y); }
      void main(){
        float edge = pow(abs(dot(normalize(n), normalize(view))), 2.2);
        float dust = .35 + 1.3 * noise(vec2(vUv.x * 14., wPos.y * .7 - wetTime * .5)) * noise(vec2(vUv.x * 31. + 4., wPos.y * 2. + wetTime));
        float along = smoothstep(0., .55, vUv.y) * (.35 + .65 * vUv.y) * smoothstep(0., .5, wPos.y);
        float near = smoothstep(.4, 2., length(view));
        gl_FragColor = vec4(tint * edge * dust * along * near * strength, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const shafts = /** @type {[number[], number[], number][]} */ ([[[-1.9, 4.7, -2.6], [.2, 0, -.7], .8], [[-3.1, 4.7, -3.4], [-2.2, 0, -1.6], .5]]).map(([from, to, radius]) => {
    const a = V(...from), b = V(...to), d = a.clone().sub(b);
    const mesh = new T.Mesh(kit.own(new T.CylinderGeometry(.14, radius, d.length(), 28, 1, true)), shaftMaterial);
    mesh.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
    mesh.position.copy(a).add(b).multiplyScalar(.5);
    mesh.renderOrder = 3;
    group.add(mesh);
    return mesh;
  });

  const mirror = L.createMirror(kit, .2, kit.quality === 'low' ? 480 : 640, kit.quality === 'low' ? 270 : 360);
  const lampSet = L.lampUniforms(practicals.map(x => ({ p: x.p, power: x.power * .35 })));
  const water = L.createWater(kit, { y: .02, size: 40, time, lamps: lampSet, mirror, fog, swell: 2.4, sky: STREET ? [0x0b1315, 0x030708] : [0x123440, 0x071820], rain: 0 });
  water.position.z = 15.4; // it stops at the gate: the street beyond is dry, so far
  // No rain under this roof: it falls past the window.
  const rain = L.createRain(kit, { time, lamps: rainLamps, count: 1700, area: 12, height: 11, floor: STREET ? DEEP : -6.4, dry: DRY.memory }); // the street, beyond the glass
  const splashes = L.createSplashes(kit, { time, lamps: lampSet, rect: [-3, 3, -4.3, 1.5, .1], count: 260, dry: DRY.memory });
  const haze = mist(kit, { time, lamps: lampSet, fog, y: .5, rects: [[-5, 5, -4.4, -1.6]], density: .24 });
  group.add(water, rain, splashes);
  // (STREET: no mist: from over the rim its flat sheets end in a straight pale edge across the window)
  if (!STREET) group.add(haze);

  // her red pencil is in her fingers all night
  const pencil = redPencil(kit.own);
  group.add(pencil);
  const holdPencil = inHand(pencil, 'oda');

  let since = null, held = null, pulled = 0, swing = 0, extra = 0, flooded = null;
  let turned = 0, woken = false; // STREET: how far the water has come, and whether the bell has been answered
  /** STREET: the outside where the wheel needs it, or `far`: where it lies with the switch off, the hill over it */
  const sink = far => {
    const [x, y, z] = far ? TOWN.map(v => -v) : [0, 0, 0];
    outside.position.set(x, y, z);
    street.visible = !far;
    street.material.uniforms.winPos.value.set(hers.x + x, hers.y + y, hers.z + z);
    lamps.forEach((lamp, i) => {
      for (const u of [street.material.uniforms, rainLamps]) u.lampPos.value[i].set(lamp.x + x, lamp.y + y, lamp.z + z);
    });
  };
  /** her window over the street: a night light, and full once the bell wakes it */
  const lightHome = on => {
    if (!room) return void roomGlass.color.setRGB(.012 + 1.6 * on, .016 + .9 * on, .022 + .4 * on);
    room.light(on); // a child's night lamp, and then the whole room
    street.material.uniforms.winCol.value.setRGB(.17 + 1.9 * on, .1 + 1.08 * on, .06 + .48 * on);
  };
  return {
    group, fog, time, practicals,
    background: new T.Color(0x02090c),
    exposure: 1.1,
    envIntensity: .3,
    envAt: [0, 1.5, .5],
    mirrors: [mirror],
    /** STREET: {p: how far the water has come, lamps: how many of the three are out} */
    street: () => STREET ? { p: turned, lamps: lamps.filter(l => l.dark).length } : null,
    /** STREET: a new line of the script; the water is back down before the wheel, and stays where it got to after */
    calm(line) {
      if (!STREET) return;
      if (line < 4) {
        turned = 0;
        woken = false;
        for (const lamp of lamps) Object.assign(lamp, { died: null, dark: false });
      }
      sink(line < 3);
      this.anchors.street.p = hers.clone().add(outside.position).toArray();
    },
    /** the window lights full, on the water */
    wake() { woken = true; lightHome(1); pulled = 1; },
    light() {}, // nine years ago: its hour never changes
    clock: clock.set,
    /** her window over the street: dark until the bell wakes it */
    home(on = 1) { lightHome(woken ? 1 : on); },
    /** 0..1: the rope pulled down, the bell swinging */
    pull(k) { pulled = k; },
    water: metres => { extra = metres; },
    /** the water at this height (null: as it was), and rising while the wheel is turned (acts.js) */
    flood: y => { flooded = y; },
    rise: p => {
      if (!STREET) { flooded = .5 + .5 * p; return; }
      turned = Math.min(1, Math.max(0, p));
      // the room floods too, never below the street: that is what hides the street's water from underneath
      flooded = Math.max(.08 + .25 * turned, streetAt(turned));
    },
    hold: angle => { held = angle; }, // a close shot through the spokes stops them clear of the face
    hide: [water, rain, splashes, haze, ...shafts, ...(street ? [street] : [])],
    tick(t) {
      holdPencil(group.parent);
      since ??= t;
      const level = Math.min(1.3, Math.min(.52, .06 + (t - since) * .018) + extra);
      water.position.y = (flooded ?? level) + .02 * Math.sin(t * 1.7) * (flooded === null ? 1 : .3);
      splashes.material.uniforms.origin.value.y = water.position.y + .01;
      mirror.height = water.position.y;
      adrift.position.y = water.position.y + .03;
      adrift.rotation.y = .02 * Math.sin(t * .7);
      wheel.rotation.z = held ?? -.35 * Math.min(12, t - since) - .06 * Math.sin(t * 2.1);
      swing += (pulled - swing) * .12;
      bell.rotation.z = .05 * swing * Math.sin(t * 9); // a long rope: a small swing at the top is a big one at the hand
      bell.position.y = 3.55 - .12 * swing;
      if (!street) return;
      // as the water comes the gate room sinks into the dark, and the eye goes out to the street
      const dim = 1 - .6 * Math.min(1, turned * 4);
      gateLight.intensity = outside.position.y ? 1.6 : 0; // over the street there is no cold pool from nowhere
      // up by the wheel the room's water lies heavy: at full ripple it drew the wheel out into red threads
      water.material.uniforms.swell.value = 2.4 - 1.9 * Math.min(1, turned * 1.6);
      spill.intensity = 11 * (.45 + .55 * dim);
      shaftMaterial.uniforms.strength.value = .13 * dim;
      const y = streetAt(turned);
      street.position.y = y + .012 * Math.sin(t * 1.3);
      room.sway(t);
      lamps.forEach((lamp, i) => {
        const reached = y >= lamp.y - .14; // the water is at its globe
        lamp.died = reached ? lamp.died ?? t : null;
        const age = reached ? t - lamp.died : 0;
        lamp.dark = age >= FLICKER;
        const k = !reached ? 1 : lamp.dark ? 0 : (Math.sin(age * 31) + Math.sin(age * 73) > .2 ? .9 : .07) * (1 - .6 * age / FLICKER);
        lamp.light.intensity = 17 * k;
        lamp.skin.color.copy(glow).multiplyScalar(k).addScalar(.004);
        street.material.uniforms.lampCol.value[i].set(1, .55, .2).multiplyScalar(k);
        rainLamps.lampCol.value[i].copy(rainLit[i]).multiplyScalar(k);
      });
    },
    anchors: {
      oda: { p: [0, 0, -.4], yaw: PI },
      ines: { p: [2.05, 0, -3], yaw: -.6 },
      wheel: { p: W.toArray(), yaw: 0 },
      window: { p: [2.9, 2.3, -4.7], yaw: 0 },
      street: { p: STREET ? hers.toArray() : [10.7, -1.5, -19.3], yaw: 0 },
      board: { p: [-1.42, 2.1, -4.36], yaw: 0 },
      rope: { p: [-1.42, 1.3, -1.28], yaw: 0 },
      clock: { p: [-1.42, 3.05, -4.36], yaw: 0 },
      water: { p: [.9, .3, .6], yaw: 0 },
    },
    walk: { floorY: 0, polygon: [[-2, -.3], [2, -.3], [2, 2.5], [-2, 2.5]], blocks: [] },
  };
}

// Behind her window, at a child's size: a paper boat on the sill, a lamp left burning low, a bear, and a curtain
// that moves in the draught. All of it is drawn with its own light: light(0) is the night, light(1) the room woken.
function herRoom(kit) {
  const { w, h, d } = ROOM, floor = -h / 2, group = new T.Group(), shades = [];
  const paint = (night, full, extra = {}) => {
    const material = kit.own(new T.MeshBasicMaterial({ fog: false, ...extra }));
    shades.push([material, new T.Color(...night), new T.Color(...full)]);
    return material;
  };
  const put = (geometry, material, x, y, z) => {
    const mesh = new T.Mesh(kit.own(geometry), material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };
  const map = kit.own(nightRoom());
  put(new T.PlaneGeometry(w, h), paint([.3, .17, .085], [1.6, .97, .47], { map }), 0, 0, -d);
  const side = paint([.04, .022, .012], [.55, .3, .13]);
  put(new T.PlaneGeometry(d, h).rotateY(PI / 2), side, -w / 2, 0, -d / 2);
  put(new T.PlaneGeometry(d, h).rotateY(-PI / 2), side, w / 2, 0, -d / 2);
  put(new T.PlaneGeometry(w, d).rotateX(PI / 2), paint([.022, .012, .007], [.35, .2, .09]), 0, h / 2, -d / 2);
  put(new T.PlaneGeometry(w, d).rotateX(-PI / 2), paint([.09, .05, .025], [.8, .46, .2]), 0, floor + .003, -d / 2);
  // the lamp on a little table at the back
  const wood = paint([.012, .007, .004], [.26, .14, .065]);
  put(box(.34, .34, .26), wood, .56, floor + .17, -.35);
  put(cyl(.05, .075, .05, 16), wood, .56, floor + .365, -.35);
  put(cyl(.014, .014, .18, 8), wood, .56, floor + .47, -.35);
  put(new T.CylinderGeometry(.1, .18, .22, 24, 1, true), paint([1.25, .66, .24], [1.9, 1.2, .55], { side: T.DoubleSide }), .52, floor + .64, -.35);
  // the bear
  const fur = paint([.02, .01, .006], [.24, .115, .05]), bear = [-.37, floor, -.2];
  const lump = (r, x, y, z, s = [1, 1, 1]) => put(new T.SphereGeometry(r, 16, 12).scale(...s), fur, bear[0] + x, bear[1] + y, bear[2] + z);
  lump(.11, 0, .13, 0, [1, 1.15, .9]);
  lump(.088, 0, .32, .01);
  for (const x of [-.07, .07]) {
    lump(.036, x, .4, 0);
    lump(.045, x, .045, .1, [1, 1, 1.7]);
    lump(.04, x * 1.6, .17, .05, [1, 1.6, 1]);
  }
  // the paper boat, folded as children fold them: a shallow hull with pointed ends and one peak
  const folded = points => new T.ExtrudeGeometry(new T.Shape(points.map(([x, y]) => new T.Vector2(x, y))), { depth: .06, bevelEnabled: false });
  // (pale in the dim room, and a sharp dark shape once the room is bright behind it)
  put(folded([[-.19, 0], [.19, 0], [.34, .15], [-.34, .15]]), paint([.45, .34, .24], [.022, .012, .007]), .03, floor + .016, -.08);
  put(folded([[-.14, .15], [0, .15], [0, .42]]), paint([.6, .46, .33], [.065, .036, .02]), .03, floor + .016, -.075);
  put(folded([[0, .15], [.14, .15], [0, .42]]), paint([.33, .24, .16], [.02, .011, .006]), .03, floor + .016, -.075);
  // the curtain, drawn half back on the left
  const cloth = new T.PlaneGeometry(1, 1, 16, 20), at = cloth.attributes.position, shade = [], rest = [];
  for (let i = 0; i < at.count; i++) {
    const u = at.getX(i) + .5, v = at.getY(i) + .5, lit = .45 + .55 * Math.max(0, Math.sin(u * 19 + 1.2 + v * .8));
    rest.push([u, v]);
    shade.push(lit, lit, lit);
  }
  cloth.setAttribute('color', new T.Float32BufferAttribute(shade, 3));
  const drape = put(cloth, paint([.11, .028, .018], [.7, .17, .085], { vertexColors: true, side: T.DoubleSide }), 0, 0, -.1);
  drape.frustumCulled = false;
  const sway = t => {
    rest.forEach(([u, v], i) => {
      const loose = u * u * (1 - .85 * v), gust = Math.sin(t * .9) + .6 * Math.sin(t * 2.3 + v * 3);
      at.setXYZ(i,
        -w / 2 + u * (.18 + .07 * (1 - v) * (1 - v)) + loose * .045 * gust,
        floor + .02 + v * (h - .02),
        .022 * Math.sin(u * 19 + v * .8) + loose * .06 * Math.sin(t * 1.4 + v * 5));
    });
    at.needsUpdate = true;
  };
  sway(0);
  // the window's own frame and its stone, deep enough to stand proud of the house front
  const frame = L.createBatch(kit);
  for (const y of [floor - .014, -floor]) frame.add('timber', box(w + .06, .05, .06), { p: [0, y, 0] });
  for (const x of [-w / 2, w / 2]) frame.add('timber', box(.055, h, .06), { p: [x, 0, 0] });
  frame.add('timber', box(w, .035, .04), { p: [0, .46, 0] });
  for (const x of [-w / 2 - .07, w / 2 + .07]) frame.add('stone', box(.13, h + .2, d + .08), { p: [x, 0, -d / 2], tint: 0x8a8e88 });
  frame.add('stone', box(w + .38, .17, d + .14), { p: [0, h / 2 + .09, -d / 2 + .02], tint: 0x7d827e });
  frame.add('stone', box(w + .38, .14, d + .2), { p: [0, floor - .071, -d / 2 + .06], tint: 0x9aa09a });
  frame.build(group);
  const light = on => { for (const [material, night, full] of shades) material.color.lerpColors(night, full, on); };
  light(0);
  return { group, light, sway };
}

// the back wall of it: warmest round the lamp, falling away into the corners
function nightRoom() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 160;
  const g = c.getContext('2d');
  const lamp = g.createRadialGradient(76, 128, 2, 72, 104, 136);
  lamp.addColorStop(0, '#ffffff'); lamp.addColorStop(.25, '#e8c9a0'); lamp.addColorStop(.62, '#8a6a52'); lamp.addColorStop(1, '#3a2c28');
  g.fillStyle = lamp; g.fillRect(0, 0, 128, 160);
  g.fillStyle = 'rgba(30,16,10,.35)'; // a picture on the wall, and a shelf
  g.fillRect(34, 46, 26, 32); g.fillRect(70, 40, 46, 4); g.fillRect(78, 26, 8, 14); g.fillRect(94, 30, 14, 10);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}

// The water in our street: black and heavy. No sky in it, only what still burns: each lamp a long streak broken
// by the ripples coming down the street, and her window.
function streetWater(kit, { time, fog, lamps, window }) {
  const material = kit.own(new T.ShaderMaterial({
    name: 'street water',
    uniforms: {
      wetTime: time, fogColor: { value: fog.color }, fogDensity: { value: fog.density },
      lampPos: { value: lamps.map(l => new T.Vector3(l.x, l.y, l.z)) },
      lampCol: { value: lamps.map(() => new T.Vector3(1, .55, .2)) },
      winPos: { value: window.clone() }, winHalf: { value: new T.Vector2(ROOM.w / 2, ROOM.h / 2) }, winCol: { value: new T.Color(.3, .18, .09) },
    },
    vertexShader: `varying vec3 wPos; void main(){ wPos = (modelMatrix * vec4(position,1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(wPos,1.); }`,
    fragmentShader: `
      uniform float wetTime, fogDensity; uniform vec3 fogColor, lampPos[3], lampCol[3], winPos, winCol; uniform vec2 winHalf;
      varying vec3 wPos;
      float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + 1.), f.x), f.y); }
      // slow heavy swell, and crests lying across the street that come toward the gate
      float height(vec2 p){
        float t = wetTime;
        return vnoise(p * .6 + vec2(t * .12, -t * .28)) * .8 + vnoise(p * vec2(.9, 2.6) + vec2(t * .2, -t * .9)) * .3
             + vnoise(p * vec2(2.7, 6.3) + vec2(-t * .4, -t * 1.6)) * .09;
      }
      void main(){
        vec2 p = wPos.xz;
        float range = distance(cameraPosition, wPos), e = .04, h = height(p);
        vec2 slope = vec2(height(p + vec2(e, 0.)) - h, height(p + vec2(0., e)) - h) / e * .075 / (1. + range * .025);
        vec3 N = normalize(vec3(-slope.x, 1., -slope.y));
        vec3 view = normalize(cameraPosition - wPos);
        vec3 R = reflect(-view, N);
        float fres = .03 + .97 * pow(1. - clamp(dot(N, view), 0., 1.), 4.);
        vec3 color = vec3(.0005, .0007, .0008) + vec3(.007, .0075, .008) * fres;
        // the ripples tear every reflection: short uneven strokes, each moving on its own
        float t = wetTime;
        float sway = vnoise(vec2(p.x * 1.6 + t * .3, p.y * 2.7 - t * 1.4)) - .5, shiver = vnoise(vec2(p.x * 5.3 - t * .6, p.y * 7.9 - t * 2.7)) - .5;
        float broken = .12 + 1.9 * smoothstep(.36, .74, vnoise(vec2(p.x * 2.6 + sway * 3., p.y * 6.3 + shiver * 2. - t * 2.)));
        for (int i = 0; i < 3; i++) {
          vec3 D = lampPos[i] - wPos;
          vec2 to = normalize(D.xz), ray = normalize(R.xz);
          float side = ray.x * to.y - ray.y * to.x + sway * .035 + shiver * .02, up = R.y / length(R.xz) - D.y / length(D.xz);
          float streak = exp(-side * side / .0016) * exp(-up * up / .07) * step(0., dot(ray, to));
          float pool = exp(-side * side / .03) * exp(-up * up / .2) * step(0., dot(ray, to));
          color += lampCol[i] * (streak * 6. + pool * .16) * broken;
        }
        if (R.z < -.01) {
          vec3 at = wPos + R * ((winPos.z - wPos.z) / R.z);
          float across = smoothstep(.16, -.28, abs(at.x + sway * .95 + shiver * .5 - winPos.x) - winHalf.x * .78);
          // up the window is down the picture: strongest under the sill, dying toward the gate
          float high = (at.y - winPos.y + winHalf.y) / (2. * winHalf.y) + sway * .3;
          float fade = smoothstep(-.3, .08, high) * exp(-max(high, 0.) * 1.5) * smoothstep(2., .9, high);
          // narrow strands side by side, cut at uneven places
          float strand = smoothstep(.3, .72, vnoise(vec2(p.x * 6.5 + sway * 4., p.y * 1.7 - t * .9)));
          float cut = smoothstep(.22, .68, vnoise(vec2(p.x * 1.9 + shiver * 2., p.y * 9.5 + sway * 5. - t * 2.3)));
          color += winCol * across * fade * (.08 + strand * cut * 2.6);
        }
        float f = 1. - exp(-pow(range * fogDensity * .8, 2.));
        gl_FragColor = vec4(mix(color, fogColor * .35, f), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const mesh = new T.Mesh(kit.own(new T.PlaneGeometry(40, 40).rotateX(-PI / 2)), material);
  mesh.position.set(3, DEEP, -24.8); // from just outside the gate wall to far past the fronts
  mesh.name = 'street water';
  return mesh;
}

// The gate, painted for anyone on duty: shut, the sea goes to the hill; open, it goes down our street.
function gateBoard() {
  const c = document.createElement('canvas');
  c.width = 620;
  c.height = 440;
  const g = c.getContext('2d');
  g.fillStyle = '#d8cfae'; g.fillRect(0, 0, 620, 440);
  const house = (x, y, w) => {
    g.fillStyle = '#2b2721'; g.fillRect(x, y, w, w * .8);
    g.beginPath(); g.moveTo(x - 8, y); g.lineTo(x + w / 2, y - w * .55); g.lineTo(x + w + 8, y); g.fill();
    g.fillStyle = '#e3b23c'; g.fillRect(x + w * .3, y + w * .2, w * .4, w * .32);
  };
  // the sea on the left, the gate wheel in the middle
  g.fillStyle = '#2f5266'; g.fillRect(0, 150, 150, 290);
  g.strokeStyle = '#d8cfae'; g.lineWidth = 6;
  for (let y = 190; y < 430; y += 44) { g.beginPath(); g.moveTo(14, y); g.quadraticCurveTo(48, y - 16, 76, y); g.quadraticCurveTo(105, y + 16, 138, y); g.stroke(); }
  g.fillStyle = '#4a4238'; g.fillRect(150, 110, 30, 330);
  g.strokeStyle = '#b3231a'; g.lineWidth = 12;
  g.beginPath(); g.arc(165, 150, 48, 0, 7); g.stroke();
  for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(165, 150); g.lineTo(165 + Math.cos(i * 1.047) * 48, 150 + Math.sin(i * 1.047) * 48); g.stroke(); }
  // open: the water runs down to the street
  g.strokeStyle = '#2f5266'; g.lineWidth = 34; g.lineCap = 'butt';
  g.beginPath(); g.moveTo(182, 370); g.lineTo(330, 370); g.stroke();
  g.fillStyle = '#2f5266'; g.beginPath(); g.moveTo(322, 325); g.lineTo(386, 370); g.lineTo(322, 415); g.fill();
  house(400, 350, 56); house(474, 350, 56); house(548, 350, 56);
  // the hill above, dry, with its hospital
  g.fillStyle = '#6d6a4c'; g.beginPath(); g.moveTo(250, 290); g.quadraticCurveTo(440, 90, 620, 150); g.lineTo(620, 290); g.fill();
  g.fillStyle = '#efe9d6'; g.fillRect(455, 90, 110, 80);
  g.fillStyle = '#b3231a'; g.fillRect(498, 100, 24, 60); g.fillRect(480, 118, 60, 24);
  g.fillStyle = '#1d1a16'; g.font = '900 54px Georgia, serif'; g.textAlign = 'center';
  g.fillText('OPEN', 262, 338);
  g.font = '700 30px Georgia, serif';
  g.fillText('SEA GATE', 96, 60);
  g.fillText('OUR STREET', 500, 428);
  g.fillText('THE HILL', 510, 262);
  g.font = '700 38px Georgia, serif';
  g.fillText('OPEN = WATER TO OUR STREET', 400, 40, 420);
  g.fillText('NOT THE HILL', 400, 78, 420);
  // nine years of spray
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = `rgba(${i % 3 ? '80,62,40' : '40,52,50'},${.08 + (i * 37 % 19) / 100})`;
    g.fillRect(i * 263 % 620, i * i * 89 % 440, 1 + i % 4, 1 + i % 3);
  }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
