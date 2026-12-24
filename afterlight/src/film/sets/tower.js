// The signal tower: a round broadcast room high over the port. One microphone, a patch
// board, black, green and red cords, rain on the glass. light('night'|'first'|'day').
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as L from './lib.js';
import { DRY } from './dry.js';
import { roof, skies } from './heights.js';
import { createStage } from './city-stage.js';
import { stageTower } from './tower-stage.js';

const { box, cyl, tube, rod, rng, V } = L;
const PI = Math.PI;
const R = 3.25, H = 3, BAYS = 10, STEP = PI * 2 / BAYS, WIDE = 2 * R * Math.tan(STEP / 2), SILL = .52, HEAD = 2.55;
const BOARD = 2, DOOR = 6; // the two solid bays
const WATER = -12; // low enough to look down on, high enough that its roofs still show over the sills
const DESK = { x: -.1, y: .78, z: -.85 };

export default async function tower(kit) {
  L.commonMaterials(kit);
  const models = await kit.models(['vintage_radio_transceiver', 'painted_wooden_chair_01']);
  kit.pbr('floor', 'weathered_brown_planks', 1.6, { mean: [.11, .084, .062], roughness: .5 });
  kit.pbr('walnut', 'dark_wood', .9, { mean: [.15, .122, .1], roughness: .52, normal: .8 });
  kit.pbr('lime', 'plastered_wall_04', 2.2, { color: 0x8c8878, roughness: .9, normal: 1.3, side: T.DoubleSide });
  // the sill walls under the panes hold a little of the lamps and the city: behind a dark shoulder, not a black sheet
  const lime = kit.materials.lime;
  lime.emissive.set(0x30200f);
  lime.emissiveMap = lime.map;
  kit.std('pot', { color: 0x7a4632, roughness: .85 });
  kit.std('paper', { color: 0xb4aa90, roughness: .95 });
  kit.std('bakelite', { color: 0x17130f, roughness: .28 });
  kit.std('enamel', { color: 0x9aa296, roughness: .3, metalness: .1 });
  kit.std('cordGreen', { color: 0x2e5a3c, roughness: .7 });
  kit.std('cordRed', { color: 0x80271f, roughness: .7 });
  kit.std('onAir', { color: 0x4a0a06, roughness: .15, emissive: 0xff1008, emissiveIntensity: 3 });
  kit.std('pilot', { color: 0x300806, roughness: .2, emissive: 0xff2a10, emissiveIntensity: 2.2 });

  const group = new T.Group();
  group.name = 'Signal tower';
  const batch = L.createBatch(kit);
  const r = rng(29);
  const time = { value: 0 };
  const fog = new T.FogExp2(0x0d141c, .011);

  batch.add('floor', new T.CircleGeometry(R + .25, 40).rotateX(-PI / 2));

  // Ten bays of wall. `put` places in the bay's own frame: x along the wall, +z into the room.
  const panes = [];
  const bay = i => {
    const m = new T.Matrix4().makeRotationY(i * STEP).multiply(new T.Matrix4().makeTranslation(0, 0, -R));
    return (name, g, x, y, z, tint, turn = [0, 0, 0]) => batch.add(name, g, {
      tint, matrix: m.clone().multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(...turn)).setPosition(x, y, z)),
    });
  };
  for (let i = 0; i < BAYS; i++) {
    const put = bay(i);
    const solid = i === BOARD || i === DOOR;
    put('lime', box(WIDE, SILL, .18), 0, SILL / 2, -.09);
    put('walnut', box(WIDE, .14, .03), 0, .07, .015, 0x807870);
    put('walnut', box(WIDE + .02, .055, .26), 0, SILL, .02, 0xd0c0b0);
    put('lime', box(WIDE, H - HEAD, .18), 0, (H + HEAD) / 2, -.09, 0x8a8a8a);
    put('walnut', box(WIDE + .02, .09, .09), 0, HEAD, .02);
    // Corner post, with bolt heads.
    put('walnut', box(.15, H, .18), WIDE / 2, H / 2, -.04, 0xb0a090);
    for (const y of [.95, 1.7, 2.45]) put('iron', new T.SphereGeometry(.022, 8, 6), WIDE / 2 - .02, y, .055);
    if (solid) {
      put('lime', box(WIDE, HEAD - SILL, .18), 0, (HEAD + SILL) / 2, -.09, i === DOOR ? 0xc8c0b0 : 0xb0a898);
      continue;
    }
    for (const x of [-WIDE / 2 + .1, 0, WIDE / 2 - .1]) put('iron', box(.05, HEAD - SILL, .08), x, (HEAD + SILL) / 2, -.06, 0xb0b8b8);
    put('iron', box(WIDE, .045, .07), 0, 2.27, -.06, 0xb0b8b8);
    for (const x of [-WIDE / 4, WIDE / 4]) put('brass', box(.025, .09, .03), x * .12, 1.45, -.01);
    for (let k = 0; k < 6; k++) put('walnut', box(.02, SILL - .2, .012), -WIDE / 2 + (k + .5) * WIDE / 6, SILL / 2, .006, 0x908478);
    panes.push(new T.PlaneGeometry(WIDE - .14, HEAD - SILL).translate(0, (HEAD + SILL) / 2, -R - .09).rotateY(i * STEP));
  }
  // Cap: a boarded cone on ten rafters.
  const cone = new T.ConeGeometry(R / Math.cos(STEP / 2) + .1, 1.15, BAYS, 1, true, PI + STEP / 2);
  batch.add('lime', cone, { p: [0, H + .57, 0], tint: 0x6a645c });
  for (let i = 0; i < BAYS; i++) {
    const a = i * STEP + STEP / 2;
    rod(batch, 'walnut', [Math.sin(a) * (R + .05), H - .02, Math.cos(a) * (R + .05)], [0, H + 1.08, 0], .055, { seg: 5 });
  }
  batch.add('walnut', new T.TorusGeometry(R * .55, .05, 5, BAYS), { p: [0, H + .47, 0], r: [PI / 2, 0, PI / 2] });

  // Patch board on its bay: sockets, two needle gauges, a pilot lamp, cords left in.
  const board = bay(BOARD);
  const boardM = new T.Matrix4().makeRotationY(BOARD * STEP).multiply(new T.Matrix4().makeTranslation(0, 0, -R));
  const onBoard = (x, y, z = .1) => V(x, y, z).applyMatrix4(boardM).toArray();
  board('walnut', box(1.5, 1.3, .08), 0, 1.45, .04);
  board('bakelite', box(1.34, .66, .02), 0, 1.3, .085);
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 12; col++) {
      board('brass', new T.TorusGeometry(.019, .006, 5, 10), -.6 + col * .109, 1.07 + row * .115, .1);
      if (row === 2) board('paper', box(.07, .022, .004), -.6 + col * .109, 1.355, .097, r() < .25 ? 0x807860 : 0xffffff, [0, 0, (r() - .5) * .08]);
    }
  }
  for (const x of [-.38, .12]) {
    board('brass', new T.TorusGeometry(.105, .018, 8, 24), x, 1.87, .09);
    board('enamel', new T.CircleGeometry(.1, 24), x, 1.87, .086);
    for (let k = -4; k <= 4; k++) board('tar', box(.005, .018, .002), x + Math.sin(k * .22) * .078, 1.85 + Math.cos(k * .22) * .078, .09, 0xffffff, [0, 0, -k * .22]);
    board('tar', box(.006, .09, .003), x + (x < 0 ? -.02 : .025), 1.895, .093, 0xffffff, [0, 0, x < 0 ? .45 : -.6]);
  }
  board('brass', cyl(.045, .05, .03, 16), .5, 1.87, .095, 0xffffff, [PI / 2, 0, 0]);
  board('pilot', new T.SphereGeometry(.028, 10, 8), .5, 1.87, .11);
  // Door with a porthole, a coat on the hook beside it.
  const door = bay(DOOR);
  door('walnut', box(.95, 2.1, .06), -.2, 1.05, .03, 0x9a8a80);
  for (const x of [-.45, -.2, .05]) door('walnut', box(.012, 1.9, .012), x, 1.02, .066, 0x605850);
  door('brass', new T.TorusGeometry(.13, .022, 8, 22), -.2, 1.6, .07);
  door('glassDark', new T.CircleGeometry(.12, 20), -.2, 1.6, .07);
  door('brass', new T.SphereGeometry(.035, 10, 8), .17, 1.02, .09);
  door('brass', box(.16, .03, .07), .62, 1.78, .04);
  const coat = new T.CylinderGeometry(.11, .25, 1.05, 24, 6, true);
  const cp = coat.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    const a = Math.atan2(cp.getZ(i), cp.getX(i)), k = 1 + .14 * Math.sin(a * 7 + cp.getY(i) * 3) * (.6 - cp.getY(i));
    cp.setXYZ(i, cp.getX(i) * k, cp.getY(i), cp.getZ(i) * k * .45);
  }
  coat.computeVertexNormals();
  door('burlap', coat, .62, 1.22, .14, 0x4a5058);

  // The desk: walnut top, iron-strapped legs, a drawer half out.
  const { x, y, z } = DESK;
  const add = (name, g, p, rot, tint) => batch.add(name, g, { p: [x + p[0], p[1], z + p[2]], r: rot, tint });
  add('walnut', box(1.6, .055, .74), [0, y - .028, 0], undefined, 0xb8aca0);
  for (const sx of [-.72, .72]) for (const sz of [-.3, .3]) add('walnut', box(.075, y - .05, .075), [sx, (y - .05) / 2, sz]);
  add('walnut', box(1.44, .14, .03), [0, y - .13, -.32]);
  add('walnut', box(1.44, .025, .6), [0, .22, 0], undefined, 0x908880);
  add('walnut', box(.5, .12, .5), [.4, y - .125, .14], undefined, 0xc0b0a0);
  add('brass', box(.1, .02, .02), [.4, y - .12, .395]);

  // The microphone, the thing the room is for: ring, four springs, a ribbed capsule.
  const mz = .14, my = y + .34;
  add('iron', cyl(.09, .115, .035, 24), [0, y + .018, mz]);
  add('brass', cyl(.013, .016, .16, 12), [0, y + .11, mz]);
  add('brass', new T.TorusGeometry(.115, .011, 8, 36), [0, my, mz]);
  add('brass', box(.04, .05, .03), [0, my - .13, mz]);
  add('bakelite', cyl(.055, .055, .1, 24), [0, my, mz]);
  add('brass', new T.SphereGeometry(.055, 24, 10, 0, PI * 2, 0, PI / 2), [0, my + .05, mz]);
  add('brass', new T.SphereGeometry(.055, 24, 10, 0, PI * 2, PI / 2, PI / 2), [0, my - .05, mz]);
  for (let k = -3; k <= 3; k++) add('brass', new T.TorusGeometry(.057, .0035, 5, 28), [0, my + k * .015, mz], [PI / 2, 0, 0]);
  for (const a of [.75, 2.4, 3.9, 5.5]) {
    const c = Math.cos(a), s = Math.sin(a);
    add('brass', tube(Array.from({ length: 25 }, (_, i) => {
      const u = i / 24, rr = .056 + u * .058;
      return [c * rr - s * .007 * Math.sin(u * PI * 10), s * rr + c * .007 * Math.sin(u * PI * 10), .007 * Math.cos(u * PI * 10)];
    }), .0028, 48, 4), [0, my, mz]);
  }

  // Amplifier with its dials, headphones laid down, script pages, a stopped pencil, a mug ring.
  add('bakelite', box(.42, .2, .24), [-.48, y + .1, -.16], [0, .28, 0]);
  add('brass', box(.43, .012, .25), [-.48, y + .206, -.16], [0, .28, 0]);
  for (const [dx, rr] of [[-.11, .045], [.03, .028], [.12, .028]]) {
    add('brass', cyl(rr, rr, .02, 18), [-.48 + dx * .96 + .035, y + .11, -.16 - dx * .28 + .122], [PI / 2, 0, .28]);
    add('bakelite', cyl(rr * .6, rr * .7, .03, 12), [-.48 + dx * .96 + .037, y + .11, -.16 - dx * .28 + .132], [PI / 2, 0, .28]);
  }
  add('bakelite', new T.TorusGeometry(.085, .009, 8, 24, PI), [.45, y + .014, .04], [-PI / 2, 0, .7]);
  for (const s of [-1, 1]) {
    add('bakelite', cyl(.045, .05, .035, 18), [.45 + s * .065, y + .02, .04 - s * .055]);
    add('brass', new T.TorusGeometry(.028, .004, 5, 16), [.45 + s * .065, y + .039, .04 - s * .055], [PI / 2, 0, 0]);
  }
  for (let i = 0; i < 5; i++) add('paper', box(.21, .0015, .29), [-.24 + (r() - .5) * .05, y + .002 + i * .0017, .17 + (r() - .5) * .04], [0, (r() - .5) * .4, 0], 0xc8c8c8 + i * 0x0a0a0a);
  for (let i = 0; i < 9; i++) add('tar', box(.1 + r() * .05, .0008, .004), [-.25, y + .011, .07 + i * .022], [0, .06, 0]);
  add('walnut', cyl(.005, .005, .17, 6), [-.1, y + .012, .22], [0, .9, PI / 2], 0xffb070);
  add('enamel', cyl(.045, .04, .095, 16, true), [.67, y + .048, -.18]);
  add('enamel', new T.TorusGeometry(.028, .007, 6, 12), [.72, y + .048, -.18]);
  add('redPaint', box(.2, .045, .27), [.26, y + .023, -.21], [0, -.2, 0]);
  add('paper', box(.19, .02, .26), [.262, y + .03, -.21], [0, -.2, 0]);

  // Desk lamp: a weighted foot, a swan neck, a tin shade.
  const lx = .6, lz = .16;
  add('brass', cyl(.075, .09, .025, 20), [lx, y + .012, lz]);
  add('brass', tube([[0, 0, 0], [.03, .2, -.02], [-.03, .36, -.03], [-.14, .37, -.02]], .008, 24), [lx, y + .02, lz]);
  add('cordGreen', cyl(.035, .115, .1, 24, true), [lx - .16, y + .35, lz - .02]);
  add('brass', new T.TorusGeometry(.115, .004, 5, 28), [lx - .16, y + .3, lz - .02], [PI / 2, 0, 0]);
  add('bulb', new T.SphereGeometry(.028, 10, 8), [lx - .16, y + .31, lz - .02]);
  const desk = new T.PointLight(L.WARM, 2.4, 2.8, 2); // shaded: the script, and a little up the wall beside it
  desk.position.set(x + lx - .16, y + .26, z + lz);
  group.add(desk);

  // The cords. Desk to board across the floor, spares coiled, one hanging pulled.
  const low = .018;
  const cord = (name, pts, radius = .011) => batch.add(name, tube(pts, radius, pts.length * 14, 5), {});
  cord('rubber', [[x - .66, y + .08, z - .22], [x - .86, y - .1, z - .4], [-1.15, low, z - .35], [-1.7, low, z + .3], [-2.3, low, -.55], onBoard(-.3, .5, .25), onBoard(-.49, 1.07)]);
  cord('cordGreen', [[x - .3, y - .02, z - .34], [x - .5, .35, z - .45], [-1.3, low, z - .1], [-1.55, low, .55], [-2.45, low, .2], onBoard(0, .45, .2), onBoard(-.05, 1.185)]);
  cord('cordRed', [onBoard(.27, 1.53), onBoard(.3, 1.05, .22), onBoard(.1, .78, .2), onBoard(-.1, 1.02, .18), onBoard(-.17, 1.415)]);
  cord('cordGreen', [onBoard(.49, 1.3), onBoard(.52, .7, .2), onBoard(.4, .02, .28), onBoard(.75, .02, .5), onBoard(.55, .02, .8)]);
  cord('rubber', [onBoard(-.27, 1.53), onBoard(-.4, 1.15, .2), onBoard(-.55, .95, .17), onBoard(-.6, 1.3)]);
  cord('cordRed', [[x + .02, y + .03, z + mz + .1], [x + .2, y + .015, z + .02], [x + .08, y + .015, z - .3], [x + .1, .5, z - .42], [.3, low, z - .7], [-.6, low, z - .95], [-1.6, low, -1.6], onBoard(.6, .4, .2), onBoard(.6, 1.07)], .009);
  // Spares, coiled by someone in a hurry, a tail left out.
  for (const [name, cx, cz] of /** @type {[string, number, number][]} */ ([['cordRed', 1.55, -1.5], ['rubber', -2.2, 1.0]])) {
    cord(name, Array.from({ length: 34 }, (_, k) => {
      const a = k * PI / 4, rr = .17 + (r() - .5) * .06 + (k > 30 ? (k - 30) * .07 : 0);
      return [cx + Math.cos(a) * rr * 1.15, low + Math.max(0, 30 - k) * .0022, cz + Math.sin(a) * rr];
    }), .01);
  }

  // Two cords let down from the rafters, plugs on their ends: they swing with the wind in the tower.
  const hung = /** @type {[number, number, number, string][]} */ ([[1.02, -.12, 1.86, 'cordRed'], [1.27, -.55, 1.62, 'rubber']]).map(([hx, hz, end, name]) => {
    const pivot = new T.Group(), top = 3.2, len = top - end;
    pivot.position.set(hx, top, hz);
    const line = new T.Mesh(kit.own(tube([[0, 0, 0], [.03, -len * .35, .01], [-.02, -len * .7, -.01], [0, -len, 0]], .009, 40, 6)), kit.materials[name]);
    const plug = new T.Mesh(kit.own(cyl(.016, .02, .09, 10)), kit.materials.brass);
    plug.position.y = -len - .04;
    pivot.add(line, plug);
    group.add(pivot);
    return pivot;
  });

  // A stool pushed back, a chart chest under the windows, fuel tin, spare valves, a plate.
  batch.add('walnut', cyl(.19, .19, .05, 24), { p: [.95, .5, -.45] });
  for (let i = 0; i < 4; i++) {
    const a = i * PI / 2 + .4;
    rod(batch, 'walnut', [.95 + Math.cos(a) * .12, .48, -.45 + Math.sin(a) * .12], [.95 + Math.cos(a) * .21, 0, -.45 + Math.sin(a) * .21], .022);
  }
  batch.add('iron', new T.TorusGeometry(.17, .008, 5, 24), { p: [.95, .17, -.45], r: [PI / 2, 0, 0] });
  const chest = bay(1);
  chest('walnut', box(1.15, .5, .46), .05, .25, .26, 0xb0a090);
  for (const cx of [-.42, .52]) chest('iron', box(.05, .52, .48), cx, .26, .26);
  chest('paper', cyl(.035, .035, .7, 12), -.05, .54, .2, 0xd0c8b0, [0, .1, PI / 2]);
  chest('paper', cyl(.03, .03, .55, 12), .06, .54, .34, 0xb0a890, [0, -.15, PI / 2]);
  chest('enamel', cyl(.11, .09, .02, 20), .4, .51, .3);
  for (let i = 0; i < 4; i++) chest('glassDark', cyl(.022, .028, .09, 10), -.42 + i * .075, .545, .4);
  const hurricane = bay(7);
  hurricane('walnut', box(.5, .42, .4), 0, .21, .42, 0x9a8a78);
  hurricane('redPaint', box(.24, .3, .14), .45, .15, .28);
  batch.base.identity();

  // ON AIR: the only red thing in the port, a caged lamp by the microphone. It is Mara's key.
  const air = [x + .3, y, z + .06];
  batch.add('iron', cyl(.05, .065, .03, 20), { p: [air[0], y + .015, air[2]] });
  batch.add('brass', cyl(.012, .012, .09, 10), { p: [air[0], y + .07, air[2]] });
  batch.add('onAir', new T.SphereGeometry(.045, 20, 14), { p: [air[0], y + .155, air[2]], s: [1, 1.25, 1] });
  for (let i = 0; i < 4; i++) batch.add('iron', new T.TorusGeometry(.058, .003, 5, 28), { p: [air[0], y + .155, air[2]], r: [0, i * PI / 4, 0], s: [1, 1.2, 1] });
  batch.add('iron', cyl(.02, .02, .016, 10), { p: [air[0], y + .228, air[2]] });
  // The lamp's edge on her: a red light just past her face as the lens sees it, so brow, nose, lips and hand
  // carry one clear line and the rest of her stays dark. It follows the ON AIR lamp's own strength.
  const edge = new T.PointLight(0xff1a0c, 0, 1.5, 2);
  group.add(edge);
  let face = null;
  const head = V(), away = V();
  // a pea bulb in a cage, not a flare: it tints what leans over it and no more
  const red = new T.PointLight(0xff1a0c, .9, 1.9, 2);
  red.position.set(air[0] - .08, y + .2, air[2] + .12);
  group.add(red);
  const lamps = [
    { p: red.position.toArray(), light: red, glow: null, power: 1.4, color: 0xff1a0c },
    { p: desk.position.toArray(), light: desk, glow: null, power: .5 },
  ];
  batch.build(group);
  // The story's papers, boards, line keys and visitors (tower-stage.js).
  const stage = createStage(kit, group);
  const staged = await stageTower(kit, group, stage, models, { radius: R, doorTurn: DOOR * STEP });

  // Rain on the glass: standing beads and crooked runs, lit from inside by the lamps.
  const glassLight = { value: new T.Color() };
  const glass = kit.own(new T.ShaderMaterial({
    name: 'wet glass', transparent: true, depthWrite: false, side: T.DoubleSide,
    uniforms: { wetTime: time, tone: glassLight },
    vertexShader: `varying vec3 wPos; void main(){ wPos = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(wPos,1.); }`,
    fragmentShader: `uniform float wetTime; uniform vec3 tone; varying vec3 wPos;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      void main(){
        vec2 m = vec2(atan(wPos.x, wPos.z) * 3.25, wPos.y);
        float glint = 0., shade = 0.;
        for (int k = 0; k < 2; k++) {
          vec2 q = m * (k == 0 ? 34. : 78.), c = floor(q);
          vec2 d = fract(q) - .5 - (vec2(h(c), h(c + 7.)) - .5) * .55;
          float r = .1 + .2 * h(c + 3.);
          float body = step(.7, h(c + 11.)) * smoothstep(r, r * .7, length(d * vec2(1.25, 1.)));
          glint += body * smoothstep(.02, -.22, d.y + abs(d.x) * .5) * (.4 + h(c));
          shade += body;
        }
        float lane = floor(m.x * 19.);
        float x = fract(m.x * 19.) - .5 + sin(m.y * 17. + lane) * .12;
        float head = fract(m.y * .55 + wetTime * (.05 + .18 * h(vec2(lane, 2.))) + h(vec2(lane, 9.)));
        float run = step(.72, h(vec2(lane, 5.))) * smoothstep(.11, .02, abs(x)) * pow(head, 7.);
        glint += run * .6; shade += run * .6;
        float fogged = smoothstep(1.0, .52, wPos.y) * .12;
        gl_FragColor = vec4(tone * (glint + fogged * .25), clamp(.03 + fogged + shade * .18 + glint * .4, 0., .8));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const glazing = new T.Mesh(kit.own(mergeGeometries(panes)), glass);
  panes.forEach(g => g.dispose());
  glazing.renderOrder = 4;
  group.add(glazing);

  // Below: the tower's own shaft, the nearest roofs, and the port out to the horizon.
  const under = L.createBatch(kit);
  under.add('brick', cyl(R + .35, R + .9, -WATER, 20, true), { p: [0, WATER / 2 - .1, 0], tint: 0x8a807a });
  under.add('stone', new T.TorusGeometry(R + .42, .14, 6, 40), { p: [0, -.12, 0], r: [PI / 2, 0, 0] });
  for (let i = 0; i < 34; i++) {
    const a = i * 2.4 + r(), d = 11 + i * .9 + r() * 4;
    roof(under, r, { x: Math.sin(a) * d, z: Math.cos(a) * d, y: WATER + .6 + r() * 3.5, w: 4 + r() * 3, len: 5 + r() * 5, rise: 1.6 + r() * 1.6, turn: r() * PI, lit: r() < .4 ? (r() < .5 ? 1 : -1) : 0 });
  }
  under.build(group, { shadows: false });
  const city = createStreets(kit, WATER, time);
  group.add(city.group);

  const hemi = new T.HemisphereLight();
  const sun = new T.DirectionalLight(); // through the windows; the walls stop nothing without shadows
  group.add(hemi, sun);
  // The one shadow: from the cap, so desk, stool and boots sit on something.
  const key = L.createSpotKey({ intensity: 10, distance: 8, angle: 1.1, size: 1024 });
  key.position.set(-.9, 2.8, .5);
  key.target.position.set(0, 0, -.7);
  group.add(key, key.target);

  // The camera stops at the wall.
  const stop = new T.Mesh(kit.own(cyl(R - .12, R - .12, 4, 20, true)), kit.own(new T.MeshBasicMaterial({ visible: false, side: T.BackSide })));
  stop.position.y = 1.8;
  stop.name = 'blocker';
  group.add(stop);

  const lampSet = L.lampUniforms([lamps[0]]); // the city's lamps draw their own reflections
  const water = L.createWater(kit, { y: WATER, time, lamps: lampSet, fog, swell: 1.2 });
  const rain = L.createRain(kit, { time, lamps: lampSet, count: 1600, area: 22, height: 16, floor: -7, dry: DRY.tower });
  const sky = L.createSky(kit);
  group.add(water, rain, sky);

  const set = {
    group, fog, time,
    practicals: lamps,
    background: new T.Color(0x0d141c),
    exposure: 1.15,
    envIntensity: .18,
    rig: { key: .05, rim: .3, look: .1, face: 1.45 }, // the film's own warm lights stay low: the lamp is red; the face's key is up
    envAt: [0, 1.6, .3],
    mirrors: [],
    hide: [water, rain, glazing],
    anchors: stage.merge({
      mara: { p: [-.7, 0, .15], yaw: PI / 2 },
      sil: { p: [.65, 0, .3], yaw: -PI / 2 },
      ines: { p: [.55, 0, -.02], yaw: -PI / 2 },
      teo: { p: [1.5, 0, -.7], yaw: -PI / 2 },
      table: { p: [x, y, z + .14], yaw: 0 },
      // the one microphone, faced from Mara's side of the desk (moments.js)
      microphone: { p: [0, y + .34, .14], yaw: -PI / 2 },
      window: { p: [0, 1.55, -R + .1], yaw: 0 },
    }),
    write: stage.write,
    clock: staged.clock,
    walk: {
      floorY: 0,
      polygon: Array.from({ length: 10 }, (_, i) => [Math.sin(i * STEP) * 2.6, Math.cos(i * STEP) * 2.6]),
      blocks: [{ x: -.55, z: -.85, r: .45 }, { x: .35, z: -.85, r: .45 }, { x: .95, z: -.45, r: .22 }],
    },
    water(metres = 0) { water.position.y = WATER + metres; city.tide(metres); },
  };
  skies(kit, set, { sky, water, hemi, sun, lamps, lampSet });
  const day = set.light;
  let dark = true, sunAt = 0, hemiAt = 0;
  const tone = new T.Color();
  set.light = name => {
    day(name);
    dark = name !== 'day' && name !== 'first';
    // by night the room is black but for her red lamp: the sky and the moon through the panes only hint
    if (name !== 'day') { hemi.intensity = name === 'first' ? hemi.intensity * .6 : .22; sun.intensity *= name === 'first' ? .5 : .2; }
    sunAt = sun.intensity; hemiAt = hemi.intensity;
    // one shadow lamp: from the cap by day; by night it lies on the floor under the windows, the city's answer from below
    if (dark) { key.position.set(0, .12, -2.3); key.target.position.set(-.2, 1.9, .2); key.color.set(0xffa860); }
    else { key.position.set(-.9, 2.8, .5); key.target.position.set(0, 0, -.7); key.color.set(name === 'day' ? 0xc8d4da : L.WARM); key.intensity = 10; }
    // Glass takes the sky's tone by day, the lamps' by night.
    tone.set({ first: 0x9a8a88, day: 0xaab2b6 }[name] ?? 0x4a5a70);
    glassLight.value.copy(tone);
    kit.materials.pilot.emissiveIntensity = name === 'day' ? .15 : 2.2;
    kit.materials.onAir.emissiveIntensity = name === 'day' ? .2 : 3;
    city.power(name === 'day' ? 0 : name === 'first' ? .4 : 1);
  };
  // The answer. Reach 0..100 is the whole port (metres of the plan; 125 takes the last of the horizon).
  set.answer = (from, to, seconds = 8) => city.answer(from, to, seconds);
  set.voice = level => { city.hear(level); };
  set.face = actor => { face = actor; };
  const write = set.write;
  set.write = (entries, node) => {
    if (node?.id === 'spire-entry') city.answer(0, 0, 0); // a new night in the tower: nobody has spoken yet
    // the court's one lamp: the shaded desk lamp opens up over the two pages
    const court = node?.id === 'spire-injunction';
    desk.intensity = court ? 3.5 : 1.7;
    desk.distance = court ? 2.8 : 1.8;
    if (court) desk.color.set(L.WARM);
    write(entries, node);
  };
  // skies() ticks the sky's share of the light; in this dark room much less of it, and the story's boards turn
  const sky_ = set.tick;
  set.tick = (t, dt = .016, camera = undefined) => {
    sky_();
    const scene = /** @type {any} */ (set.group.parent);
    if (scene?.isScene) scene.environmentIntensity *= dark ? .2 : .65;
    // lightning: a double stroke every half minute or so
    const beat = (t + 21) % 31, flash = dark ? Math.max(0, 1 - Math.abs(beat - .08) / .08) + .7 * Math.max(0, 1 - Math.abs(beat - .34) / .14) : 0;
    sun.intensity = sunAt + flash * 5;
    hemi.intensity = hemiAt + flash * .7;
    glassLight.value.copy(tone).multiplyScalar(1 + flash * 6);
    const lit = city.tick(dt);
    if (dark) key.intensity = 16 * lit.wave * (1 + .5 * lit.voice);
    time.value = t;
    hung.forEach((pivot, i) => { pivot.rotation.z = Math.sin(t * (1.1 + i * .23) + i * 2) * .035; pivot.rotation.x = Math.sin(t * .8 + i) * .02; });
    stage.tick(dt, camera);
    edge.intensity = 0;
    if (dark && face?.root.visible && camera) {
      face.head(head);
      const yaw = face.root.rotation.y, fx = Math.sin(yaw), fz = Math.cos(yaw);
      away.subVectors(head, camera.position).setY(0).normalize();
      // beyond her and ahead of her nose, a little below: where the lamp on the desk would catch a profile
      edge.position.set(head.x + away.x * .34 + fx * .42, head.y - .16, head.z + away.z * .34 + fz * .42);
      edge.intensity = .5 * Math.min(1.2, red.color.r);
    }
  };
  set.light('night');
  return set;
}

// ---------- the port at night, street by street ----------
// Lamps on a crooked grid of streets, the drowned upper storeys between them, their reflections in the water.
// Every lamp knows how far it is from the tower (`reach`), so the answer can run outward through them; all of
// it is built once and only uniforms change.
function createStreets(kit, waterY, time) {
  const r = rng(53), c = Math.cos(.42), s = Math.sin(.42), FAR = 300;
  const families = [0, 1].map(() => {
    const list = [];
    // streets and alleys: a few are lit well, some not at all
    for (let v = -FAR - 10; v < FAR; v += 11 + r() * 8) list.push({ v, phase: r() * 6, amp: 2 + r() * 4, gain: r() < .2 ? 0 : r() < .28 ? 1.5 : .5 });
    return list;
  });
  const wob = (line, u) => line.v + Math.sin(u * .035 + line.phase) * line.amp;
  // our street: Low Bell, ahead and to the right, is a black hole in it
  const hole = (x, z) => ((x * .43 - z * .9 - 68) / 36) ** 2 + ((x * .9 + z * .43) / 15) ** 2 < 1;
  const avenue = (x, z) => ({ along: -x * .25 - z * .97, side: x * .97 - z * .25 });
  // whole quarters without power: the lower town goes dark, a block of it at a time
  const quarter = (x, z) => Math.sin(x * .047 + 1.3 + Math.sin(z * .031) * 2) * Math.sin(z * .039 + 4.1 + Math.sin(x * .023) * 2);

  // no two alike: most lamps are very weak, a few are strong
  const spots = [], tints = [], seeds = [], sizes = [];
  const lamp = (x, z, gain = 1, high = 0) => {
    const d = Math.hypot(x, z);
    if (d < 14 || d > FAR || hole(x, z)) return;
    spots.push(x, waterY + 2 + r() * 1.5 + high, z);
    const k = r(), tone = k < .55 ? [1, .46, .12] : k < .84 ? [1, .66, .3] : k < .95 ? [1, .86, .66] : [.62, .8, 1];
    const strength = r() ** 3.5, g = gain * (.12 + strength * 2.2);
    tints.push(tone[0] * g, tone[1] * g, tone[2] * g);
    seeds.push(r());
    sizes.push(.45 + r() * .5 + strength * .9);
  };
  families.forEach((list, f) => {
    for (const line of list) {
      if (!line.gain) continue;
      for (let u = -FAR; u < FAR;) {
        const w = wob(line, u), a = f ? w : u, b = f ? u : w;
        const x = a * c - b * s, z = a * s + b * c, d = Math.hypot(x, z);
        u += (d < 110 ? 1.5 : d < 190 ? 2.6 : 5) * (.75 + r() * .5);
        const main = avenue(x, z), power = quarter(x, z);
        if (main.along > 0 && Math.abs(main.side) < 7) continue;
        // thick down at the harbour, thinning up the far slopes, nothing in a dead quarter
        if (power < -.22 ? r() > .025 : r() < (d < 130 ? .1 : d < 210 ? .35 : .7)) continue;
        lamp(x + (r() - .5) * .5, z + (r() - .5) * .5, line.gain * (power < -.22 ? .3 : 1), d > 210 ? (d - 210) * .07 * r() : 0);
      }
    }
  });
  for (let d = 20; d < FAR; d += (d < 140 ? 2.8 : 5) * (.8 + r() * .4)) { // one wide way out to the far shore
    for (const side of [-4.5, 4.5]) lamp(-d * .25 + side * .97, -d * .97 - side * .25, 1.5);
  }
  // the quays: long curving rows right on the water, broken where the power is out
  for (const [radius, sway, gain] of [[37, 3, 1.3], [78, 7, 1.1], [152, 12, .8]]) {
    for (let a = 0; a < PI * 2; a += (1.5 + r() * .8) / radius) {
      const d = radius + Math.sin(a * 3 + radius) * sway, x = Math.sin(a) * d, z = Math.cos(a) * d;
      if (quarter(x, z) > -.35) lamp(x, z, gain);
    }
  }

  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(spots, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(tints, 3));
  geometry.setAttribute('seed', new T.Float32BufferAttribute(seeds, 1));
  geometry.setAttribute('size', new T.Float32BufferAttribute(sizes, 1));
  kit.own(geometry);

  const uniforms = { uWave: { value: 0 }, uVoice: { value: 0 }, uPower: { value: 1 }, uTime: time, uHeight: { value: 1080 }, uWater: { value: waterY } };
  // how lit a lamp at `reach` is: dim, then a flicker as the answer gets to it, a crest on the front, then her voice
  const WAKE = `uniform float uWave, uVoice, uPower, uTime;
    float wake(float reach, float n) {
      float since = uWave - reach - n * 5.;
      float on = step(0., since) * (since < 4. ? mix(.15, 1., step(.45, fract(since * 1.4 + n * 7.))) : 1.);
      float crest = step(0., since) * exp(-since * .22);
      float asleep = fract(n * 13.7) < .2 ? .34 : .07;
      return uPower * max(asleep, on * (.8 + .9 * crest + .65 * uVoice));
    }`;
  const lampMaterial = reflect => kit.own(new T.ShaderMaterial({
    name: reflect ? 'street reflections' : 'street lamps', uniforms, vertexColors: true, transparent: true,
    depthWrite: false, blending: T.AdditiveBlending, defines: reflect ? { REFLECT: 1 } : {},
    vertexShader: `${WAKE}
      uniform float uHeight, uWater; attribute float seed, size; varying vec3 tone; varying float vSeed;
      void main(){
        vec3 p = (modelMatrix * vec4(position, 1.)).xyz;
        float d = length(p.xz);
        float lit = wake(d / 2.6, seed);
        #ifdef REFLECT
          float h = p.y - uWater, k = h / max(cameraPosition.y - uWater + h, .1);
          p = vec3(mix(p.x, cameraPosition.x, k), uWater + .05, mix(p.z, cameraPosition.z, k));
        #endif
        vec4 mv = viewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        float px = size * (1.3 + .25 * uVoice * step(.5, lit)) * projectionMatrix[1][1] * uHeight * .5 / max(-mv.z, 1.);
        #ifdef REFLECT
          px *= 5.5; // long, broken streaks on the black water
        #endif
        gl_PointSize = max(px, 1.3);
        // haze takes the far ones, and cools what is left of them
        float clear = exp(-d * .0085);
        tone = mix(vec3(.45, .55, .75), vec3(1.), clear) * color * lit * 2.6 * clear * min(1., px / 1.3);
        vSeed = seed;
      }`,
    fragmentShader: `uniform float uTime; varying vec3 tone; varying float vSeed;
      void main(){
        vec2 q = gl_PointCoord - .5;
        #ifdef REFLECT
          float broken = .5 + .5 * sin(q.y * 38. - uTime * 3.1 + vSeed * 40. + sin(q.y * 17. + uTime * 1.7) * 2.);
          float a = exp(-q.x * q.x * 420.) * max(0., 1. - abs(q.y) * 2.) * smoothstep(.2, .8, broken) * .5;
        #else
          float rr = length(q) * 2.;
          float a = smoothstep(.46, .16, rr) + .3 * exp(-rr * rr * 5.) * smoothstep(1., .7, rr);
        #endif
        if (a * max(tone.r, tone.g) < .003) discard;
        gl_FragColor = vec4(tone, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const group = new T.Group();
  const size = new T.Vector4();
  for (const reflect of [false, true]) {
    const points = new T.Points(geometry, lampMaterial(reflect));
    points.raycast = () => {};
    points.frustumCulled = false;
    points.renderOrder = 2;
    points.onBeforeRender = renderer => { uniforms.uHeight.value = renderer.getCurrentViewport(size).w; };
    group.add(points);
  }
  // night/tower.js still draws its own wave over the lamps it finds here; hidden, and gone once it calls answer()
  const old = new T.Points(geometry, kit.own(new T.PointsMaterial({ size: .3, vertexColors: true, fog: false })));
  old.visible = false;
  old.raycast = () => {};

  // The houses: what is left above the water, gabled, warmed from the street below when the street wakes.
  const shape = new T.Shape([[-.5, 0], [.5, 0], [.5, .62], [0, 1], [-.5, .62]].map(([x, y]) => new T.Vector2(x, y)));
  const house = kit.own(new T.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false }).translate(0, 0, -.5));
  const places = [], n = [];
  const clearOfStreets = (x, z, gap) => {
    const a = x * c + z * s, b = -x * s + z * c;
    return families.every((list, f) => list.every(line => Math.abs((f ? a : b) - wob(line, f ? b : a)) > gap));
  };
  for (let i = 0; i < 40000 && places.length < 2600; i++) {
    const angle = r() * PI * 2, d = 24 + r() ** .8 * 200, x = Math.sin(angle) * d, z = Math.cos(angle) * d;
    const main = avenue(x, z);
    if ((main.along > 0 && Math.abs(main.side) < 8) || !clearOfStreets(x, z, 2.6)) continue;
    places.push(new T.Matrix4().compose(V(x, waterY - .2, z), new T.Quaternion().setFromAxisAngle(V(0, 1, 0), -.42 + (r() < .5 ? 0 : PI / 2) + (r() - .5) * .2),
      V(3 + r() * 2, 1.8 + r() ** 2 * 3.2, 3 + r() * 3.5)));
    n.push(r());
  }
  house.setAttribute('seed', new T.InstancedBufferAttribute(new Float32Array(n), 1));
  const walls = new T.InstancedMesh(house, kit.own(new T.ShaderMaterial({
    name: 'drowned houses', uniforms,
    vertexShader: `uniform float uWater; attribute float seed; varying vec3 wPos, wNormal; varying float vSeed, vReach;
      void main(){
        mat4 m = modelMatrix * instanceMatrix;
        vec4 w = m * vec4(position, 1.);
        wPos = w.xyz; vSeed = seed; vReach = length(m[3].xz) / 2.6;
        wNormal = normalize(mat3(m) * (normal / vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz))));
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `${WAKE}
      uniform float uWater; varying vec3 wPos, wNormal; varying float vSeed, vReach;
      void main(){
        vec3 nn = normalize(wNormal);
        float lit = wake(vReach, vSeed), high = max(wPos.y - uWater, 0.);
        vec3 col = vec3(.0022, .0038, .0068);
        float roof = smoothstep(.25, .5, nn.y);
        col = mix(col, vec3(.007, .012, .020) * (.6 + .8 * vSeed) * (1. + .5 * nn.x), roof);
        col += vec3(.20, .075, .016) * lit * exp(-high / 1.5) * (1. - roof);
        col += vec3(.012, .0055, .0015) * lit * roof;
        float along = dot(wPos.xz, vec2(-nn.z, nn.x));
        vec2 cell = floor(vec2(along / .9, high / 1.2)), f = fract(vec2(along / .9, high / 1.2));
        float pane = step(.3, f.x) * step(f.x, .7) * step(.3, f.y) * step(f.y, .75) * (1. - roof);
        float pick = fract(sin(dot(cell + vSeed * 91., vec2(12.99, 78.23))) * 43758.5);
        col += vec3(1.4, .7, .22) * pane * step(.9, pick) * smoothstep(.2, .9, lit);
        col *= exp(-length(wPos.xz) * .0045);
        gl_FragColor = vec4(col, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })), places.length);
  places.forEach((m, i) => walls.setMatrixAt(i, m));
  walls.computeBoundingSphere();
  walls.raycast = () => {};
  group.add(walls, old);

  let target = 0, rate = 0, voice = 0, heard = 0;
  return {
    group,
    power(k) { uniforms.uPower.value = k; },
    tide(metres) { group.position.y = metres; uniforms.uWater.value = waterY + metres; },
    hear(level) { heard = level; },
    answer(from, to, seconds) {
      target = to;
      uniforms.uWave.value = seconds > 0 ? from : to;
      rate = seconds > 0 ? Math.abs(to - from) / seconds : 0;
    },
    tick(dt) {
      const at = uniforms.uWave.value;
      uniforms.uWave.value = at + Math.sign(target - at) * Math.min(Math.abs(target - at), rate * dt);
      voice += (heard - voice) * Math.min(1, dt * (heard > voice ? 18 : 5));
      uniforms.uVoice.value = voice;
      return { wave: Math.min(1, uniforms.uWave.value / 100), voice };
    },
  };
}
