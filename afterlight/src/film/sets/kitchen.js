// Her kitchen by day, as she kept it: the one warm, bright place in the game. Sun through a
// four-paned window over the table, flour on the board, a stove with a pot on it.
// The camera is usually her own eyes (anchor 'eye').
import * as T from 'three';
import * as L from './lib.js';

const { box, cyl, rng } = L;
const PI = Math.PI;

export default async function kitchen(kit) {
  L.commonMaterials(kit);
  const ids = ['painted_wooden_table', 'painted_wooden_chair_01', 'brass_pot_01', 'pot_enamel_01', 'wooden_cutting_board',
    'barrel_stove', 'jug_01', 'painted_wooden_shelves', 'wooden_bowl_01', 'wooden_spoon', 'food_apple_01', 'tea_set_01', 'standing_picture_frame_01', 'wicker_basket_01',
    'yellow_onion', 'wine_bottles_01', 'vintage_oil_lamp', 'wall_clock', 'brass_pan_01', 'ceramic_pot', 'potted_plant_04',
    'book_encyclopedia_set_01', 'painted_wooden_stool', 'rubber_boots'];
  const m = await kit.models(ids);
  const group = new T.Group();
  group.name = 'Her kitchen';
  const batch = L.createBatch(kit);
  const r = rng(8);
  const time = { value: 0 };
  const fog = new T.FogExp2(0x6a5a48, .004);
  kit.pbr('boards', 'weathered_brown_planks', 1.8, { mean: [.2, .14, .09], roughness: .62 });
  kit.pbr('lime', 'plastered_wall_04', 2.4, { mean: [.46, .4, .29], roughness: .95, normal: 1.2 });
  kit.pbr('dado', 'plastered_wall_04', 1.8, { mean: [.11, .17, .15], roughness: .7 });
  kit.std('cloth', { color: 0xbfb6a2, roughness: .95 });
  kit.std('flour', { color: 0xd8d2c2, roughness: 1, transparent: true, opacity: .4, depthWrite: false });

  batch.add('boards', box(5.2, .1, 5), { p: [0, -.05, 0] });
  // the window wall, then the other three
  const back = new T.Matrix4().makeTranslation(0, 0, -1.9);
  batch.add('lime', L.pierced(5.2, 2.7, .3, [[1.55, 1.02, 1.5, 1.2]]), { matrix: back });
  batch.add('lime', box(.2, 2.7, 4.6), { p: [-2.6, 1.35, .3] });
  batch.add('lime', box(.2, 2.7, 4.6), { p: [2.6, 1.35, .3] });
  batch.add('lime', box(5.4, 2.7, .2), { p: [0, 1.35, 2.6] });
  batch.add('boards', box(5.4, .1, 4.8), { p: [0, 2.75, .3], tint: 0x9a8a78 });
  for (const x of [-1.6, 0, 1.6]) batch.add('timber', box(.14, .16, 4.6), { p: [x, 2.62, .3] });
  for (const [w, x] of [[1.55, -1.825], [2.15, 1.525]]) batch.add('dado', box(w, .98, .03), { p: [x, .49, -1.885] });
  batch.add('dado', box(1.5, .98, .03), { p: [-.3, .49, -1.885] });
  batch.add('timber', box(5.2, .05, .06), { p: [0, 1.0, -1.87] });
  batch.add('dado', box(.03, .98, 4.6), { p: [-2.49, .49, .3] });
  batch.add('dado', box(.03, .98, 4.6), { p: [2.49, .49, .3] });
  // the window: frame, bars, sill, a jar and the day outside (rooftops bleached by the light)
  const wx = -1.05, wy = 1.02, ww = 1.5, wh = 1.2;
  for (const x of [wx, wx + ww / 2, wx + ww]) batch.add('whitePaint', box(.06, wh, .07), { p: [x, wy + wh / 2, -2.08] });
  for (const y of [wy, wy + wh / 2, wy + wh]) batch.add('whitePaint', box(ww + .06, .05, .07), { p: [wx + ww / 2, y, -2.08] });
  batch.add('whitePaint', box(ww + .26, .05, .36), { p: [wx + ww / 2, wy - .02, -1.92] });
  for (const s of [-1, 1]) {
    const curtain = new T.PlaneGeometry(.42, 1.36, 14, 8);
    const at = curtain.attributes.position;
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i), y = at.getY(i);
      at.setZ(i, .045 * Math.sin(x * 46) * (.6 - y * .5));
      at.setX(i, x * (.75 + .3 * Math.abs(y - .1)));
    }
    curtain.computeVertexNormals();
    kit.materials.curtain ??= kit.pbr('curtain', 'hessian_230', .4, { color: 0xd8b878, side: T.DoubleSide, roughness: 1, normal: .4, emissive: 0x2a1c08 });
    batch.add('curtain', curtain, { p: [wx + ww / 2 + s * .86, wy + .58, -1.8] });
  }
  batch.add('iron', cyl(.012, .012, 2.3, 8), { p: [wx + ww / 2, 2.3, -1.8], r: [0, 0, PI / 2] });

  // table under the window, two chairs, what she was doing
  const top = .76;
  batch.model(m.painted_wooden_table, { p: [-.3, 0, -.62], s: .79, tint: 0xc8b59a });
  batch.model(m.painted_wooden_chair_01, { p: [-1.2, 0, -.55], r: [0, PI / 2 + .15, 0], tint: 0x9c8468 });
  batch.model(m.painted_wooden_chair_01, { p: [.5, 0, .25], r: [0, PI + .5, 0], tint: 0x9c8468 });
  batch.model(m.wooden_cutting_board, { p: [-.15, top + .012, -.42], r: [0, .12, 0] });
  batch.model(m.wooden_bowl_01, { p: [-.66, top, -.7] });
  for (const [x, z] of [[-.66, -.72], [-.6, -.66], [-.71, -.65]]) batch.model(m.food_apple_01, { p: [x, top + .05, z], r: [0, r() * 6, 0] });
  batch.model(m.wooden_spoon, { p: [.12, top + .02, -.5], r: [0, .9, 0] });
  batch.model(m.jug_01, { p: [.22, top, -.82], r: [0, -.6, 0] });
  batch.model(m.standing_picture_frame_01, { p: [wx + .3, wy + .01, -1.86], r: [0, .2, 0] });
  batch.model(m.pot_enamel_01, { p: [wx + 1.2, wy + .01, -1.88], s: .55 });
  // dough and a dusting of flour
  batch.add('cloth', new T.SphereGeometry(.09, 20, 12).scale(1.25, .55, 1), { p: [-.12, top + .06, -.42], tint: 0xf0dcb4 });
  for (let i = 0; i < 900; i++) {
    const a = r() * PI * 2, d = r() * r() * .34;
    batch.add('flour', new T.CircleGeometry(.0012 + r() * .0038, 6).rotateX(-PI / 2), { p: [-.14 + Math.cos(a) * d, top + .027 + r() * .001, -.42 + Math.sin(a) * d * .7] });
  }

  // the stove and its pipe, the shelves, the pans
  batch.model(m.barrel_stove, { p: [1.85, 0, -1.3], r: [0, -.5, 0] });
  batch.add('iron', cyl(.07, .07, 1.7, 12), { p: [1.85, 1.85, -1.5] });
  batch.model(m.brass_pot_01, { p: [1.8, .86, -1.25] });
  batch.model(m.painted_wooden_shelves, { p: [-2.2, 0, -.9], r: [0, PI / 2, 0] });
  batch.model(m.tea_set_01, { p: [-2.2, 1.02, -.9], r: [0, PI / 2, 0] });
  batch.add('timber', box(1.2, .04, .2), { p: [1.55, 1.72, -1.8] });
  batch.model(m.pot_enamel_01, { p: [1.2, 1.74, -1.8] });
  batch.model(m.wooden_bowl_01, { p: [1.62, 1.74, -1.8] });
  batch.model(m.jug_01, { p: [1.98, 1.74, -1.8], r: [0, 2, 0], s: .8 });
  batch.model(m.wicker_basket_01, { p: [1.6, 0, .2] });
  // lived in: onions out of the basket, bottles, herbs on the sill, the lamp she lights at dusk, pans
  // within reach of the stove, his boots left by the wall, a clock
  for (const [x, z, a] of [[-.02, -.72, 0], [.07, -.66, 2], [-.09, -.64, 4]]) batch.model(m.yellow_onion, { p: [x, top, z], r: [0, a, 0] });
  batch.model(m.vintage_oil_lamp, { p: [-.92, top, -.5], r: [0, .7, 0] });
  batch.model(m.potted_plant_04, { p: [wx + .7, wy + .01, -1.9], s: .7 });
  batch.model(m.ceramic_pot, { p: [wx + .98, wy + .01, -1.9], s: .7 });
  batch.model(m.wine_bottles_01, { p: [2.25, 1.74, -1.78], s: .8 });
  batch.model(m.brass_pan_01, { p: [1.93, .9, -1.34], r: [0, 2.3, 0] });
  batch.model(m.book_encyclopedia_set_01, { p: [-2.2, 1.45, -.9], r: [0, PI / 2, 0], s: .8 });
  batch.model(m.painted_wooden_stool, { p: [1.15, 0, -.95], tint: 0x9c8468 });
  batch.model(m.rubber_boots, { p: [-2.2, 0, .55], r: [0, 1.9, 0] });
  batch.model(m.wall_clock, { p: [.62, 1.98, -1.86] });
  // a cloth over the chair back and the peel of this morning on the board
  const towel = new T.PlaneGeometry(.26, .52, 10, 14);
  const fold = towel.attributes.position;
  for (let i = 0; i < fold.count; i++) {
    const x = fold.getX(i), y = fold.getY(i);
    fold.setZ(i, .022 * Math.sin(x * 34 + y * 5) + (y > .12 ? (y - .12) * -.5 : 0));
  }
  towel.computeVertexNormals();
  kit.pbr('towel', 'hessian_230', .3, { color: 0xcfc3a8, side: T.DoubleSide, roughness: 1, normal: .6 });
  batch.add('towel', towel, { p: [-1.33, .72, -.57], r: [0, PI / 2 + .15, 0] });

  // a child's drawing pinned up, two children at a ship's wheel
  kit.std('drawing', { map: kit.own(childDrawing()), roughness: .9 });
  batch.add('drawing', new T.PlaneGeometry(.34, .26), { p: [.86, 1.58, -1.865], r: [0, 0, .05], keepUV: true });
  L.blockers(kit, group, [[5.2, 3, .3, 0, 1.4, -2.05], [.3, 3, 5, -2.65, 1.4, 0], [.3, 3, 5, 2.65, 1.4, 0]]);
  batch.build(group);

  // outside the glass: pale sky and roofs, soft enough to read as daylight
  const sky = kit.own(new T.MeshBasicMaterial({ map: kit.own(outside()), color: new T.Color(2.1, 1.9, 1.6), toneMapped: true }));
  const view = new T.Mesh(kit.own(new T.PlaneGeometry(4.2, 2.8)), sky);
  view.position.set(wx + ww / 2, 1.7, -3.1);
  group.add(view);

  // the sun through the panes; its shadow lays the bars across the table and floor
  const sun = new T.DirectionalLight(0xffd9a4, 4.2);
  sun.position.set(-2.2, 3.6, -4.6);
  sun.target.position.set(.1, .5, .1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 12 });
  sun.shadow.bias = -.0004;
  sun.shadow.normalBias = .02;
  group.add(sun, sun.target, new T.HemisphereLight(0xffe4bc, 0x4a2e1c, .2));
  const fill = new T.PointLight(0xffc890, 1.4, 7, 2);
  fill.position.set(.9, 1.9, 1.3);
  const bounce = new T.PointLight(0xffe0b0, 2.2, 4, 2);
  bounce.position.set(-.3, 1.5, -1.4);
  const glow = new T.PointLight(0xffb060, 1.4, 2.4, 2);
  glow.position.set(-.92, top + .26, -.45);
  const stove = new T.PointLight(0xff8c48, 1.6, 2.6, 2);
  stove.position.set(1.7, .45, -.85);
  group.add(fill, bounce, glow, stove);

  // the beam in the flour dust
  const motes = dust(kit, time);
  group.add(motes);

  return {
    group, fog, time, practicals: [],
    background: new T.Color(0x6a5a48),
    exposure: 1.05,
    envIntensity: .35,
    envAt: [0, 1.4, .6],
    mirrors: [],
    hide: [motes],
    light() {}, // a memory: its hour never changes
    anchors: {
      eye: { p: [.1, 1.55, .72], yaw: PI },
      old_man: { p: [-.35, 0, -1.3], yaw: .25 },
      oda: { p: [.1, 0, .6], yaw: PI },
      mara: { p: [.1, 0, .6], yaw: PI },
      table: { p: [-.3, top, -.6], yaw: 0 },
      lantern: { p: [-.3, top + .16, -.6], yaw: 0 },
      lane: { p: [-.35, 1.2, -1.3], yaw: 0 },
    },
    walk: { floorY: 0, polygon: [[-1.5, .2], [1.5, .2], [1.5, 2], [-1.5, 2]], blocks: [] },
  };
}

function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'));
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}

const childDrawing = () => canvas(340, 260, g => {
  g.fillStyle = '#e8dfc6'; g.fillRect(0, 0, 340, 260);
  g.lineCap = 'round'; g.lineWidth = 5;
  g.strokeStyle = '#b3352a';
  g.beginPath(); g.arc(170, 130, 52, 0, 7); g.stroke();
  for (let i = 0; i < 8; i++) { const a = i * PI / 4; g.beginPath(); g.moveTo(170, 130); g.lineTo(170 + Math.cos(a) * 70, 130 + Math.sin(a) * 70); g.stroke(); }
  g.strokeStyle = '#2d3f6e';
  for (const [x, s] of [[65, 1], [280, .75]]) {
    g.beginPath(); g.arc(x, 210 - 90 * s, 18 * s, 0, 7); g.moveTo(x, 210 - 72 * s); g.lineTo(x, 210 - 25 * s); g.lineTo(x - 16 * s, 222);
    g.moveTo(x, 210 - 25 * s); g.lineTo(x + 16 * s, 222); g.moveTo(x - 24 * s, 210 - 55 * s); g.lineTo(x + 24 * s, 210 - 55 * s); g.stroke();
  }
  g.fillStyle = '#2d3f6e'; g.font = '30px "Bradley Hand", cursive'; g.fillText('MARA   TEO', 92, 40);
});

const outside = () => canvas(512, 340, g => {
  const sky = g.createLinearGradient(0, 0, 0, 340);
  sky.addColorStop(0, '#c9d6de'); sky.addColorStop(.7, '#f4e6c8'); sky.addColorStop(1, '#b8a58a');
  g.fillStyle = sky; g.fillRect(0, 0, 512, 340);
  g.filter = 'blur(5px)';
  const r = rng(3);
  for (let x = -20; x < 520;) {
    const w = 50 + r() * 70, y = 205 + r() * 60;
    g.fillStyle = `rgb(${150 + r() * 30},${118 + r() * 20},${100 + r() * 15})`;
    g.fillRect(x, y, w, 340 - y);
    g.fillStyle = '#7c7470';
    g.beginPath(); g.moveTo(x - 6, y); g.lineTo(x + w / 2, y - 30 - r() * 20); g.lineTo(x + w + 6, y); g.fill();
    g.fillStyle = '#8a6a58'; g.fillRect(x + w * .7, y - 38, 10, 30);
    x += w + 4;
  }
});

function dust(kit, time) {
  const r = rng(5), count = 260;
  const p = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) p.set([-.9 + r() * 1.7, .7 + r() * 1.5, -1.7 + r() * 1.8], i * 3);
  const g = kit.own(new T.BufferGeometry());
  g.setAttribute('position', new T.BufferAttribute(p, 3));
  const points = new T.Points(g, kit.own(new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { time },
    vertexShader: `uniform float time; void main(){ vec3 p = position;
      p += .06 * vec3(sin(time * .3 + p.y * 9.), sin(time * .21 + p.x * 7.), cos(time * .27 + p.z * 8.));
      vec4 v = modelViewMatrix * vec4(p, 1.); gl_PointSize = 3.5 / -v.z; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(1., .86, .6, smoothstep(.5, .1, d) * .35); }`,
  })));
  points.raycast = () => {};
  return points;
}
