// Inside the Quince's wheelhouse: varnished walnut, running glass, the wheel, the shortwave.
// Bow is -Z. The rest of the boat and the harbor are really there, below the windows.
import * as T from 'three';
import * as L from './lib.js';
import { DRY } from './dry.js';
import { buildFerry, ferryMaterials, FERRY_MODELS } from './ferry.js';
import { createCity } from './city.js';
import { oilskinGeometry } from './oilskin.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { FONT, text, at, paper, enamel, marks, createWriting } from './signs.js';

const { box, cyl, tube, rod, V } = L;
const PI = Math.PI;
const WHEEL = 0x6a5446, PERIOD = 9, PASS = 1.5, BEAM = 90;
const HW = 1.6, HD = 1.7, HEIGHT = 2.36, SILL = .98, HEAD = 1.98;

export default async function wheelhouse(kit) {
  L.commonMaterials(kit);
  ferryMaterials(kit);
  const models = await kit.models([...FERRY_MODELS, 'vintage_radio_transceiver', 'seadogs_compass']);
  const group = new T.Group();
  group.name = 'Wheelhouse';
  const batch = L.createBatch(kit);
  const time = { value: 0 };
  const fog = new T.FogExp2(0x111c28, .014);
  const walnut = kit.pbr('walnut', 'dark_wood', .55, { mean: [.135, .105, .08], roughness: .3, normal: .8 });
  walnut.userData.noShadow = false;
  walnut.userData.grain = true;
  kit.pbr('floor', 'weathered_brown_planks', 1.6, { mean: [.12, .09, .064], roughness: .45 });
  kit.std('oilskin', { color: 0x66673f, roughness: .42 });
  kit.std('enamel', { color: 0xb9c2b8, roughness: .25, metalness: .1 });

  batch.base.makeTranslation(0, -2.52, 1.32).multiply(new T.Matrix4().makeRotationY(PI / 2));
  const ferryLamps = buildFerry(kit, batch, group, models, { glow: .8, wheelhouse: false });
  batch.base.identity();

  batch.add('floor', box(HW * 2, .1, HD * 2), { p: [0, -.05, 0] });
  batch.add('walnut', box(HW * 2 + .2, .1, HD * 2 + .2), { p: [0, HEIGHT + .05, 0], tint: 0xc4c4c4 });
  for (let z = -1.2; z <= 1.3; z += .62) batch.add('walnut', box(HW * 2, .1, .1), { p: [0, HEIGHT - .05, z], tint: 0xd0d0d0 });

  // Walls: panelling below the sill, deep timber mullions, a header above.
  const panes = [];
  function wall(cx, cz, turn, width, count) {
    const place = new T.Matrix4().makeRotationY(turn).premultiply(new T.Matrix4().makeTranslation(cx, 0, cz));
    const put = (name, g, x, y, z, tint) => batch.add(name, g, { tint, matrix: place.clone().multiply(new T.Matrix4().makeTranslation(x, y, z)) });
    put('walnut', box(width, SILL, .1), 0, SILL / 2, -.05);
    put('walnut', box(width, HEIGHT - HEAD, .12), 0, (HEIGHT + HEAD) / 2, -.05);
    put('walnut', box(width, .06, .2), 0, SILL, .02, 0xd8c8b8);
    put('walnut', box(width, .05, .15), 0, HEAD, 0, 0xc0b0a0);
    put('walnut', box(width, .1, .03), 0, .06, .01, 0xb4b4b4);
    const step = width / count;
    for (let i = 0; i <= count; i++) {
      put('walnut', box(.1, HEAD - SILL, .14), -width / 2 + i * step, (SILL + HEAD) / 2, -.03);
      if (i < count) {
        const x = -width / 2 + (i + .5) * step;
        // Raised panel with a moulded edge.
        put('walnut', box(step - .2, .6, .025), x, .5, .008, 0xd0c4bc);
        for (const [w, h, dx, dy] of [[step - .16, .035, 0, .315], [step - .16, .035, 0, -.315], [.035, .66, (step - .2) / 2, 0], [.035, .66, -(step - .2) / 2, 0]]) put('walnut', box(w, h, .045), x + dx, .5 + dy, .012, 0xe0d0c0);
        for (const c of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) put('brass', new T.SphereGeometry(.011, 6, 4), x + c[0] * (step / 2 - .085), (SILL + HEAD) / 2 + c[1] * .44, .045);
        panes.push({ w: step - .1, h: HEAD - SILL, m: place.clone().multiply(new T.Matrix4().makeTranslation(x, (SILL + HEAD) / 2, -.07)) });
      }
    }
  }
  wall(0, -HD, 0, HW * 2, 3);
  wall(-HW, 0, PI / 2, HD * 2, 3);
  wall(HW, 0, -PI / 2, HD * 2, 3);
  // Back wall with the door.
  for (const x of [-1.08, 1.32]) batch.add('walnut', box(x < 0 ? 1.04 : .56, HEIGHT, .1), { p: [x, HEIGHT / 2, HD + .05] });
  batch.add('walnut', box(1.6, .36, .1), { p: [.24, HEIGHT - .18, HD + .05] });
  batch.add('walnut', box(1.56, 2.0, .06), { p: [.24, 1, HD + .09], tint: 0xc4b4a8 });
  batch.add('brass', new T.TorusGeometry(.17, .025, 8, 22), { p: [.24, 1.5, HD + .05] });
  batch.add('glassDark', new T.CircleGeometry(.16, 22), { p: [.24, 1.5, HD + .055], r: [0, PI, 0] });
  batch.add('brass', new T.SphereGeometry(.035, 8, 6), { p: [.85, 1.0, HD] });
  // An oilskin and a coil of line on the hooks.
  batch.add('oilskin', oilskinGeometry(), { p: [-1.15, 1.235, HD - .14] });
  batch.add('brass', box(.16, .03, .06), { p: [-1.15, 1.79, HD - .03] });
  for (let i = 0; i < 3; i++) batch.add('rope', new T.TorusGeometry(.2 - i * .012, .018, 6, 24), { p: [1.35, 1.45 - i * .012, HD - .05 - i * .02] });

  // The wheel, on its pedestal.
  const wheel = V(0, 1.02, -.92);
  batch.add('walnut', box(.34, .9, .3), { p: [0, .45, -1.14] });
  batch.add('brass', box(.36, .03, .32), { p: [0, .9, -1.14] });
  // old brass, turned: dull, scratched; bright only on the beads a hand or a line has rubbed
  const scratched = (() => {
    const N = 128, data = new Uint8Array(N * N * 4).fill(255), r = L.rng(7);
    for (let i = 0; i < N * N; i++) data[i * 4 + 1] = 185 + r() * 40;
    for (let k = 0; k < 90; k++) {
      let x = r() * N, y = r() * N;
      const a = r() * PI, bright = r() < .5 ? 110 : 250;
      for (let n = 6 + r() * 22; n > 0; n--, x += Math.cos(a), y += Math.sin(a)) data[(((y | 0) % N + N) % N * N + ((x | 0) % N + N) % N) * 4 + 1] = bright;
    }
    const map = kit.own(new T.DataTexture(data, N, N));
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.needsUpdate = true;
    return map;
  })();
  kit.std('oldBrass', { color: 0x54401f, roughness: .72, roughnessMap: scratched, metalness: .85 });
  kit.std('wornBrass', { color: 0xa8864a, roughness: .36, roughnessMap: scratched, metalness: .9 });
  const turned = (profile, z, sides = 32) => batch.add('oldBrass', new T.LatheGeometry(profile.map(([x, y]) => new T.Vector2(x, y)), sides), { p: [0, wheel.y, z], r: [PI / 2, 0, 0] });
  // flange, shaft, shoulder
  turned([[0, 0], [.062, 0], [.062, .008], [.05, .012], [.034, .018], [.027, .03], [.027, .052], [.043, .056], [.043, .066], [0, .066]], -.99, 24);
  batch.add('walnut', new T.TorusGeometry(.36, .032, 10, 48), { p: wheel.toArray(), tint: WHEEL });
  batch.add('oldBrass', new T.TorusGeometry(.27, .009, 6, 40), { p: wheel.toArray() });
  // the hub, then its washer, hex nut and the key proud of the shaft
  turned([[0, 0], [.06, 0], [.072, .008], [.078, .016], [.07, .02], [.074, .03], [.074, .044], [.066, .05], [.078, .056], [.076, .066], [.062, .07], [.04, .074], [.03, .084], [.034, .086], [.034, .09], [0, .09]], -.955);
  turned([[0, 0], [.029, 0], [.029, .016], [.022, .02], [.012, .021], [.011, .034], [.007, .038], [0, .038]], -.866, 6);
  batch.add('wornBrass', new T.TorusGeometry(.077, .0035, 6, 36), { p: [0, wheel.y, -.894] });
  batch.add('wornBrass', box(.011, .05, .007), { p: [0, wheel.y - .006, -.842], r: [0, 0, .45] });
  const handle = new T.LatheGeometry([[0, 0], [.02, 0], [.014, .025], [.027, .075], [.018, .12], [0, .13]].map(([x, y]) => new T.Vector2(x, y)), 10);
  for (let i = 0; i < 8; i++) {
    const a = i * PI / 4, c = Math.cos(a), s = Math.sin(a);
    rod(batch, 'walnut', [wheel.x, wheel.y, wheel.z], [wheel.x + c * .36, wheel.y + s * .36, wheel.z], .018, { seg: 8, tint: WHEEL });
    batch.add('walnut', handle, { p: [wheel.x + c * .385, wheel.y + s * .385, wheel.z], r: [0, 0, a - PI / 2], tint: WHEEL });
  }
  // Console shelf under the front windows, compass in its binnacle, gauges.
  batch.add('walnut', box(HW * 2, .06, .42), { p: [0, .9, -HD + .2] });
  batch.add('walnut', box(HW * 2, .86, .06), { p: [0, .43, -HD + .38], tint: 0xc4c4c4 });
  batch.add('brass', cyl(.12, .1, .1, 24), { p: [.52, .98, -HD + .2] });
  batch.model(models.seadogs_compass, { p: [.52, 1.03, -HD + .2], s: 2.4 });
  for (const x of [-.55, -.3]) {
    batch.add('brass', new T.TorusGeometry(.082, .016, 8, 24), { p: [x, .72, -HD + .42] });
    batch.add('enamel', new T.CircleGeometry(.075, 24), { p: [x, .72, -HD + .42] });
    batch.add('tar', box(.006, .06, .004), { p: [x + .012, .74, -HD + .425], r: [0, 0, -.6] });
  }
  // Engine telegraph.
  batch.add('brass', cyl(.035, .06, .86, 14), { p: [-.95, .43, -1.05] });
  batch.add('brass', cyl(.15, .15, .09, 24), { p: [-.95, .98, -1.05], r: [0, 0, PI / 2] });
  batch.add('enamel', new T.CircleGeometry(.12, 24), { p: [-.9, .98, -1.05], r: [0, PI / 2, 0] });
  rod(batch, 'brass', [-.88, .98, -1.05], [-.86, 1.18, -.96], .012);
  batch.add('timber', new T.SphereGeometry(.028, 10, 8), { p: [-.86, 1.19, -.955] });
  // Enamel mug on a hook.
  batch.add('enamel', cyl(.042, .036, .09, 16, true), { p: [1.02, 1.93, -HD + .12], r: [0, 0, .35] });
  batch.add('enamel', new T.TorusGeometry(.026, .007, 6, 14), { p: [1.0, 1.98, -HD + .12] });

  // Shortwave shelf on the starboard side.
  batch.add('walnut', box(.44, .05, .95), { p: [HW - .2, .9, .1] });
  for (const z of [-.3, .5]) rod(batch, 'brass', [HW - .02, .55, z], [HW - .36, .88, z], .012);
  batch.model(models.vintage_radio_transceiver, { p: [HW - .2, 1.035, .1], r: [0, -PI / 2, 0] });
  batch.add('tar', tube([[HW - .3, .93, .42], [HW - .42, .7, .5], [HW - .25, .75, .62], [HW - .05, 1.1, .6]], .008, 30, 5));

  // Chart table to port, with the chart spread under weights.
  batch.add('walnut', box(.62, .05, 1.0), { p: [-HW + .31, .835, .45] });
  for (const z of [.02, .88]) batch.add('walnut', box(.05, .82, .05), { p: [-HW + .56, .41, z] });
  kit.std('chart', {
    roughness: .8,
    map: kit.own(L.canvasTexture(384, 512, (g, W, H) => {
      g.fillStyle = '#a99b78'; g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(40,50,50,.35)'; g.lineWidth = 1;
      for (let x = 0; x < W; x += 48) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
      for (let y = 0; y < H; y += 48) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      g.strokeStyle = '#3a3326'; g.lineWidth = 3;
      for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(40 + k * 14, 0); g.bezierCurveTo(180 - k * 20, 150, 20 + k * 30, 300, 150 + k * 25, H); g.stroke(); }
      g.strokeStyle = '#8c3a2a'; g.setLineDash([9, 7]); g.beginPath(); g.moveTo(90, 460); g.quadraticCurveTo(250, 320, 300, 80); g.stroke();
      g.fillStyle = '#3a3326'; g.font = 'italic 24px Georgia'; g.fillText('Low Bell', 225, 62); g.fillText('South Channel', 165, 280);
      // soundings: one to a grid square at most, fixed, and none near a name (the chart fills the screen at ferry-promise)
      const names = [['Low Bell', 225, 62], ['South Channel', 165, 280]].map(([t, x, y]) => [x, x + g.measureText(t).width, y - 6]);
      g.font = '13px Georgia'; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let j = 0; j < 11; j++) for (let i = 0; i < 8; i++) {
        const x = 24 + i * 48 + (i * 13 + j * 7) % 11 - 5, y = 24 + j * 48 + (i * 5 + j * 11) % 9 - 4;
        const underSlip = x > 170 && x < 350 && y < 140; // the gate slip pinned there has its own lettering
        if ((i * 7 + j * 5) % 4 === 0 || underSlip || names.some(([a, b, mid]) => x > a - 28 && x < b + 28 && Math.abs(y - mid) < 42)) continue;
        g.fillText((i * 5 + j * 3 + i * j) % 14 + 1, x, y);
      }
    })),
  });
  batch.add('chart', new T.PlaneGeometry(.52, .66).rotateX(-PI / 2), { p: [-HW + .33, .8615, .58], r: [0, .12, 0] });
  batch.add('brass', cyl(.035, .04, .045, 14), { p: [-HW + .16, .885, .88] });

  // Caged lamp under the deckhead, off to starboard so it rakes across faces.
  batch.add('iron', cyl(.1, .12, .04, 16), { p: [.95, HEIGHT - .11, -.95] });
  rod(batch, 'iron', [.95, HEIGHT - .1, -.95], [.95, 2.16, -.95], .012);
  // A shaded lamp on a bracket over the chart: a warm pool on the paper, the shade keeping it off the deckhead.
  const chartLamp = L.lantern(kit, batch, group, [-1.22, 1.5, .5], { power: 6, distance: 5, size: .45 });
  chartLamp.light.color.set(0xffa04a);
  batch.add('brass', cyl(.035, .15, .09, 18, true), { p: [-1.22, 1.6, .5] });
  rod(batch, 'brass', [-HW + .05, 1.78, .5], [-1.22, 1.66, .5], .011);
  // The telegraph dial and the shortwave dial are lit from inside.
  kit.basic('dialGlow', { color: new T.Color(1.5, 1.05, .55) });
  batch.add('dialGlow', new T.RingGeometry(.082, .112, 28), { p: [-.897, .98, -1.05], r: [0, PI / 2, 0] });
    for (const [x, y, z, color, power] of [[-.78, 1.04, -1.0, 0xffc47c, .3]]) {
    const light = new T.PointLight(color, power, 2.4, 2);
    light.position.set(x, y, z);
    group.add(light);
  }
  // The shortwave dial is the light in here: green from below on whoever leans into it, amber from the chart behind.
  kit.basic('dialGreen', { color: new T.Color(1.1, 1.1, 1.1), map: kit.own(L.canvasTexture(400, 130, (g, W, H) => {
    const lit = g.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, W * .55);
    lit.addColorStop(0, '#8fe0ab'); lit.addColorStop(1, '#245c41');
    g.fillStyle = '#14100a'; g.fillRect(0, 0, W, H);
    g.fillStyle = lit; g.fillRect(12, 12, W - 24, H - 24);
    g.fillStyle = '#082016'; g.font = 'bold 30px Georgia'; g.textAlign = 'center';
    g.fillRect(28, 76, W - 56, 4);
    for (let i = 0; i <= 30; i++) g.fillRect(34 + i * 11.07 - 2, i % 5 ? 66 : 54, i % 5 ? 3 : 5, i % 5 ? 14 : 26);
    for (let i = 0; i <= 6; i++) g.fillText((6 + i / 10).toFixed(1), 34 + i * 55.33, 45);
    g.font = '17px Georgia'; g.fillText('SHORTWAVE  MHz', W / 2, 105);
    g.fillStyle = '#c2301c'; g.fillRect(34 + 1.2 * 55.33 - 3, 18, 6, H - 36); // where the dial stands as the call begins
  })) });
  batch.add('dialGreen', new T.PlaneGeometry(.2, .065), { p: [HW - .347, 1.07, .1], r: [0, -PI / 2, 0] });
  // (2 cm off the baked spot, so its green reaches the walls live)
  const dial = new T.PointLight(0x6dffb0, .06, .35, 2) // a hand's width round the dial: the room never goes green;
  dial.position.set(HW - .42, 1.1, .1);
  group.add(dial);
  batch.build(group);

  // Rain on the glass: beads and a few runners (lib.js PANE), flaring while the searchlight passes.
  const beamLit = { value: 0 };
  const glass = kit.own(new T.ShaderMaterial({
    name: 'wet glass', transparent: true, depthWrite: false, side: T.DoubleSide,
    uniforms: { wetTime: time, beamLit },
    vertexShader: `varying vec3 wPos; void main(){ wPos = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(wPos,1.); }`,
    fragmentShader: `uniform float wetTime, beamLit; varying vec3 wPos;
      ${L.PANE}
      void main(){
        // the beam is on the port side: that glass blazes, the rest catches a little
        float lit = beamLit * (.2 + .8 * smoothstep(.2, -1.4, wPos.x));
        float outside = step(1.75, abs(cameraPosition.z)) ;
        vec4 w = paneWater(vec2(wPos.x + wPos.z, wPos.y), wPos, wetTime, vec3(.15, .23, .28) * (1. - .6 * outside) + vec3(.5, .55, .62) * lit,
          vec3(-1.22, 1.5, .5), vec3(2.4, 1.25, .45), vec3(-5., 2.25, -1.3), vec3(7., 7.5, 8.) * beamLit);
        float alpha = .022 + w.a * .978;
        gl_FragColor = vec4(mix(vec3(.008, .016, .022) + vec3(.03, .035, .045) * lit, w.rgb, w.a / alpha), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const glazing = panes.map(({ w, h, m }) => {
    const mesh = new T.Mesh(kit.own(new T.PlaneGeometry(w, h)), glass);
    mesh.applyMatrix4(m);
    mesh.renderOrder = 4;
    group.add(mesh);
    return mesh;
  });

  // Aft: lights beside the door and in it, with the same storm sky and drowned roofs in them, so a camera that
  // looks back still has heads, coat and door against something pale.
  const aft = kit.own(new T.ShaderMaterial({
    name: 'aft sky', uniforms: { wetTime: time, beamLit },
    vertexShader: `varying vec3 wPos; void main(){ wPos = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(wPos,1.); }`,
    fragmentShader: `uniform float wetTime, beamLit; varying vec3 wPos;
      float h(float n){ return fract(sin(n * 127.1) * 43758.5453); }
      ${L.PANE}
      void main(){
        float u = wPos.x * 9., roof = 1.14 + .13 * h(floor(u)) + .05 * step(.8, h(floor(u * 3.)));
        vec3 sky = mix(vec3(.19, .29, .33), vec3(.045, .075, .1), smoothstep(1.25, 2., wPos.y));
        sky *= .85 + .3 * sin(wPos.x * 4.3 + wPos.y * 7. + wetTime * .05) * sin(wPos.x * 2.1 - wPos.y * 3.);
        vec3 col = mix(vec3(.008, .013, .018), sky, smoothstep(roof - .004, roof + .004, wPos.y));
        vec4 w = paneWater(wPos.xy, wPos, wetTime, sky * (1.3 + 4. * beamLit), vec3(-1.22, 1.5, .5), vec3(1.6, .85, .3), vec3(.95, 2.2, .35), vec3(.5, .34, .18));
        col = mix(col, w.rgb, w.a);
        gl_FragColor = vec4(col, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const frames = L.createBatch(kit);
  kit.std('aftFrame', { color: 0x140e0a, roughness: .5 });
  for (const [x, w] of [[-1.08, .84], [1.32, .42]]) {
    const pane = new T.Mesh(kit.own(new T.PlaneGeometry(w, HEAD - SILL)), aft);
    pane.name = 'aft sky';
    pane.position.set(x, (SILL + HEAD) / 2, HD - .004);
    pane.rotation.y = PI;
    group.add(pane);
    for (const dx of [-w / 2, 0, w / 2]) frames.add('aftFrame', box(dx ? .06 : .035, HEAD - SILL + .06, .04), { p: [x + dx, (SILL + HEAD) / 2, HD - .02] });
    for (const y of [SILL, HEAD]) frames.add('aftFrame', box(w + .06, .055, .06), { p: [x, y, HD - .03] });
  }
  const port = new T.Mesh(kit.own(new T.CircleGeometry(.155, 24)), aft);
  port.name = 'aft sky';
  port.position.set(.24, 1.5, HD + .044);
  port.rotation.y = PI;
  group.add(port);
  frames.build(group);

  const shore = new T.Group();
  group.add(shore);
  // its own air, a third of the cabin's: the roofs stay black on the sky
  const townAir = { color: new T.Color() };
  const city = createCity(kit, shore, {
    waterY: -3.92, seed: 21, fog: townAir, time, haze: 1.2,
    hill: -1, // one row, low: a band of roofs with the whole sky over it
    arcs: [[0, -75, 130, 0, 1], [-60, -10, 110, PI / 2, 1], [58, -16, 90, -PI / 2, 1], [0, 70, 110, PI, 1],
      [-55, -65, 45, PI / 4, 1], [55, -62, 45, -PI / 4, 1], [55, 55, 45, -3 * PI / 4, 1], [-55, 55, 45, 3 * PI / 4, 1]],
  });

  townAir.color.copy(fog.color).multiplyScalar(.6);
  city.lights(.22);
  // wet air between the boat and the town: the roofs melt into the sky, no hard black edge
  const mist = new T.Mesh(kit.own(new T.CylinderGeometry(40, 40, 30, 48, 1, true).translate(0, 11, 0)), kit.own(new T.ShaderMaterial({
    name: 'town mist', side: T.BackSide, transparent: true, depthWrite: false,
    uniforms: { tone: { value: new T.Color(0x4a606c) } },
    vertexShader: `varying float h; void main(){ h = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform vec3 tone; varying float h;
      void main(){
        gl_FragColor = vec4(tone, .5 * smoothstep(-4., -2.5, h) * (1. - smoothstep(4., 24., h)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })));
  mist.name = 'town mist';
  mist.renderOrder = -5;
  mist.raycast = () => {};
  group.add(mist);

  group.add(new T.HemisphereLight(0x4a5a6e, 0x1a120c, .18));
  // Cold harbor light through the front glass.
  const moon = new T.DirectionalLight(0x8aa4c4, .65);
  moon.position.set(-3, 3, -6);
  group.add(moon);
  const key = L.createSpotKey({ intensity: .35, distance: 7, angle: 1.2 });
  key.castShadow = false; // the one shadow lamp is the searchlight
  key.position.set(-1.15, 1.8, .05);
  key.target.position.set(-.2, .7, -.55);
  group.add(key, key.target);

  const practicals = [chartLamp, ...ferryLamps];
  L.blockers(kit, group, [
    [.1, HEIGHT, HD * 2, -HW - .05, HEIGHT / 2, 0], [.1, HEIGHT, HD * 2, HW + .05, HEIGHT / 2, 0],
    [HW * 2, HEIGHT, .1, 0, HEIGHT / 2, -HD - .05], [HW * 2, HEIGHT, .1, 0, HEIGHT / 2, HD + .08],
    [HW * 2, .1, HD * 2, 0, HEIGHT + .05, 0],
  ]);
  // the first four are windows across the water, for their reflections
  const lampSet = L.lampUniforms([{ p: [-9, -1.5, -66], power: 40 }, { p: [12, -1, -64], power: 30 }, { p: [-28, 0, -52], power: 26 }, { p: [34, -1, -12], power: 22 }, ...ferryLamps, { p: [-14, 1, -40], power: 16 }, { p: [18, 0, -34], power: 14 }, { p: [-30, 1, -10], power: 14 }]);
  const water = L.createWater(kit, { y: -3.92, time, lamps: lampSet, fog, swell: 1.3 });
  city.reflect(water);
  const rain = L.createRain(kit, { time, lamps: lampSet, count: 1400, area: 18, floor: -3.9, dry: DRY.wheelhouse });
  group.add(water, rain, L.createSky(kit, { low: 0x66818d, high: 0x1a2933, glow: 0x1c2a33 }));

  // The chart lamp hangs at head height, and in the close shots its shade fills a quarter of the frame.
  // It is merged into meshes the baked light is keyed to, so it cannot be moved: its triangles are
  // folded to a point while a camera is near, and its light stays.
  const lamp = new T.Vector3(-1.22, 1.55, .5);
  let parts = null, folded = false;
  const lampParts = () => {
    const found = [], v = new T.Vector3();
    group.traverse(o => {
      if (!(o instanceof T.Mesh) || !/^(brass|iron|bulb)$/.test(o.name)) return;
      const position = o.geometry.attributes.position, at = [];
      for (let i = 0; i < position.count; i += 3) {
        if ([0, 1, 2].every(k => v.fromBufferAttribute(position, i + k).x < -1
          && Math.abs(v.y - 1.59) < .24 && Math.abs(v.z - lamp.z) < .17)) at.push(i, i + 1, i + 2);
      }
      if (at.length) found.push({ position, at, saved: at.map(i => new T.Vector3().fromBufferAttribute(position, i)) });
    });
    return found;
  };
  const fold = camera => {
    const near = camera.position.distanceTo(lamp) < 2.2;
    if (near === folded) return;
    folded = near;
    parts ??= lampParts();
    for (const { position, at, saved } of parts) {
      at.forEach((i, j) => { const to = near ? lamp : saved[j]; position.setXYZ(i, to.x, to.y, to.z); });
      position.needsUpdate = true;
    }
  };

  // The searchlight: outside the port windows, sweeping the drowned city. The real frames throw the bars.
  // Only its target and its intensity ever move.
  const search = new T.SpotLight(0xeaf4ff, 0, 14, .23, .25, 2);
  search.position.set(-5, 2.25, -1.3);
  search.castShadow = true;
  search.shadow.mapSize.set(1024, 1024);
  search.shadow.camera.near = 1;
  search.shadow.bias = -.0005;
  search.shadow.normalBias = .02;
  search.shadow.radius = 2;
  const home = [0, 1.45, -.6], aimAt = V(...home);
  search.target.position.copy(aimAt);
  group.add(search, search.target);

  // the shaft outside, and the rain falling through it
  const shaft = new T.Mesh(kit.own(new T.CylinderGeometry(1, .04, 1, 32, 1, true).translate(0, .5, 0)), kit.own(new T.ShaderMaterial({
    name: 'beam', transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
    uniforms: { wetTime: time, beamLit },
    vertexShader: `varying vec3 wPos, wN; varying float along;
      void main(){ along = position.y; wPos = (modelMatrix*vec4(position,1.)).xyz; wN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix*viewMatrix*vec4(wPos,1.); }`,
    fragmentShader: `uniform float wetTime, beamLit; varying vec3 wPos, wN; varying float along;
      float h(float n){ return fract(sin(n * 127.1) * 43758.5453); }
      void main(){
        float soft = pow(abs(dot(normalize(wN), normalize(cameraPosition - wPos))), 1.6);
        float u = (wPos.z + wPos.x * .73) * 34., c = floor(u);
        float y = fract(wPos.y * (1.3 + h(c + 2.)) + wetTime * (7. + 4. * h(c)) + h(c + 4.) * 9.);
        float drop = step(.55, h(c + 7.)) * smoothstep(.22, .04, abs(fract(u) - .5)) * smoothstep(0., .08, y) * smoothstep(.55, .1, y);
        gl_FragColor = vec4(vec3(.72, .82, .95) * beamLit * soft * (.05 + .9 * drop) * smoothstep(0., .25, along), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })));
  shaft.name = 'beam';
  shaft.frustumCulled = false;
  shaft.renderOrder = 3;
  shaft.raycast = () => {};
  group.add(shaft);

  // beam(s, at): the light stands on `at` s seconds from now, and comes round every 9 s after that.
  let due = 3;
  const beam = (seconds = 0, at = home) => { due = time.value + seconds; aimAt.fromArray(at); };
  const toward = new T.Vector3(), UP = new T.Vector3(0, 1, 0);
  const sweep = t => {
    const since = t - due, k = since < -PASS / 2 ? -PASS : ((since + PERIOD / 2) % PERIOD) - PERIOD / 2;
    const rise = Math.min(1, Math.max(0, (PASS / 2 - Math.abs(k)) / (PASS * .25)));
    beamLit.value = rise * rise * (3 - 2 * rise);
    search.intensity = BEAM * beamLit.value;
    search.target.position.copy(aimAt);
    search.target.position.z += Math.max(-1, Math.min(1, k / (PASS / 2))) * .7;
    search.target.updateMatrixWorld();
    toward.subVectors(search.target.position, search.position).normalize();
    const reach = (-1.75 - search.position.x) / toward.x;
    shaft.position.copy(search.position);
    shaft.quaternion.setFromUnitVectors(UP, toward);
    shaft.scale.set(reach * .23, reach, reach * .23);
  };
  sweep(0);
  group.userData.beam = beam;

  const loaded = sleepers(kit);
  group.add(loaded);
  sway(kit.materials.oilskin, time);

  const writing = written(kit, group);

  const made = {
    group, fog, time, practicals,
    rig: { key: .12, rim: .3, look: .3 },
    oneShadow: true,
    beam,
    /** the ferry route: people asleep on the floor under blankets */
    load(on) { loaded.visible = Boolean(on); },
    write: (list, node) => {
      writing.write(list);
      if (node) loaded.visible = /^Sil.s boat/.test(node.place ?? '');
    },
    tick: (t, _dt, camera) => {
      fold(camera);
      sweep(t);
      // a camera on the radio itself (the insert, the tuner): the cabin lamp's warm edge falls on wood and brass
      const off = camera.position.distanceTo(dial.position),
        atRadio = off < 1.45 || off < 2.3 && camera.position.y > 1.8;
      // seen from outside through the front glass, the one warm lamp comes round to their faces, from port
      const outside = camera.position.z < -HD - .2;
      const profile = camera.position.x > 1.2 && Math.abs(camera.position.z + .62) < .3; // Sil side-on, the lamp beyond them
      if (made.closeKey) made.closeKey.base = outside ? 3.2 : atRadio ? 2.2 : .9;
      if (outside) key.position.set(-.98, 1.25, -1.29); // low, some 55 degrees off the faces
      else if (profile) key.position.set(-.9, 1.6, -1.25);
      else key.position.set(-1.15, 1.8, .05);
      if (atRadio) key.target.position.set(HW - .2, .95, .15);
      else if (outside) key.target.position.set(-.1, 1.4, -.5);
      else if (profile) key.target.position.set(0, 1.45, -.65);
      else key.target.position.set(-.2, .7, -.55);
      key.target.updateMatrixWorld();
      townAir.color.copy(fog.color).multiplyScalar(.6); // follows first light
      // the bake's fill would grey the dark: this is a night cabin with two small lamps
      const gain = made.bake?.gain;
      if (gain) { gain.lamp = .9; gain.sky = .55; }
      // the harbour rolls outside: she is what moves
      shore.rotation.z = water.rotation.z = .025 * Math.sin(t * .5);
    },
    // not a practical (the baked lamp tint follows those), so film.js eases it on faces by name
    closeKey: { light: key, base: key.intensity },
    background: new T.Color(0x111c28),
    exposure: 1.15,
    envIntensity: .2,
    envAt: [0, 1.45, 0],
    mirrors: [],
    water(m) { shore.position.y = -m; },
    hide: [water, rain, mist, shaft, ...glazing],
    anchors: {
      sil_helm: { p: [0, 0, -.55], yaw: PI },
      mara_door: { p: [.55, 0, 1.2], yaw: PI + .35 },
      mara_radio: { p: [.82, 0, .1], yaw: PI / 2 },
      table: { p: [-HW + .34, .869, .45], yaw: -PI / 2 },
      radio: { p: [HW - .42, 1.08, .1], yaw: -PI / 2 },
      window: { p: [0, 1.48, -HD], yaw: 0 },
      engine: { p: [.5, .9, -.85], yaw: 0 },
      wheel: { p: wheel.toArray(), yaw: 0 },
      glass: { p: [0, 1.5, -HD - .06], yaw: 0 },
      photo: { p: [HW - .52, 1.14, .3], yaw: -PI / 2 },
      order: { p: [-HW + .38, .877, .29], yaw: PI / 2 },
      slip: { p: [-HW + .43, .878, .66], yaw: PI / 2 },
      lantern: { p: [-HW + .34, 1.02, .45], yaw: PI / 2 },
      coat: { p: [.55, 1.2, 1.2], yaw: PI },
      door: { p: [.24, 1.2, HD], yaw: PI },
      water: { p: [-2, -3.9, -9], yaw: 0 },
      bridge: { p: [0, 1.4, -22], yaw: 0 },
    },
    walk: {
      floorY: 0,
      polygon: [[-.85, -.55], [1.05, -.55], [1.05, 1.45], [-.85, 1.45]],
      blocks: [],
    },
  };
  return made;
}

// Six asleep under grey blankets, and one child's shoe. Shapes only: no face to get wrong.
function sleepers(kit) {
  const out = new T.Group(), batch = L.createBatch(kit);
  kit.std('blanket', { color: 0x77797a, roughness: .96 });
  kit.std('shoe', { color: 0x6a1c14, roughness: .5 });
  const lump = (sx, sy, sz, seed) => {
    const g = new T.SphereGeometry(1, 28, 18), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      // folds run down the cloth, and it spreads where it meets the floor
      const fold = 1 + .09 * Math.sin(Math.atan2(z, x) * 7 + seed + y * 3) * (1 - y * y) + .05 * Math.sin(x * 9 + z * 7 + seed * 3);
      const skirt = y < 0 ? 1 + .25 * -y : 1;
      p.setXYZ(i, x * sx * fold * skirt, Math.max(y, -.35) * sy * fold, z * sz * fold * skirt);
    }
    g.computeVertexNormals();
    return g;
  };
  const lying = (x, z, yaw, seed) => {
    const dx = Math.sin(yaw), dz = Math.cos(yaw);
    batch.add('blanket', lump(.23, .2, .5, seed), { p: [x, .07, z], r: [0, yaw, 0] });
    batch.add('blanket', lump(.13, .13, .13, seed + 2), { p: [x + dx * .5, .09, z + dz * .5] });
    batch.add('blanket', lump(.15, .15, .2, seed + 4), { p: [x - dx * .22, .11, z - dz * .22], r: [0, yaw + .3, 0] });
  };
  const sitting = (x, z, yaw, seed, s = 1) => {
    const dx = Math.sin(yaw), dz = Math.cos(yaw);
    batch.add('blanket', lump(.25 * s, .42 * s, .22 * s, seed), { p: [x, .3 * s, z], r: [0, yaw, 0] });
    batch.add('blanket', lump(.115 * s, .13 * s, .12 * s, seed + 1), { p: [x + dx * .08, .76 * s, z + dz * .08] });
    batch.add('blanket', lump(.16 * s, .2 * s, .2 * s, seed + 3), { p: [x + dx * .24 * s, .16 * s, z + dz * .24 * s], r: [0, yaw, 0] });
  };
  lying(1.33, .2, 0, 1);
  lying(-1.32, -.45, 0, 5);
  sitting(1.3, 1.28, -PI * .75, 2);
  sitting(1.28, -.95, -PI * .4, 3, .95);
  sitting(1.2, .9, -PI / 2, 4, .72);
  sitting(-1.28, 1.38, PI * .75, 6);
  batch.add('shoe', new RoundedBoxGeometry(.065, .035, .15, 2, .015), { p: [1.02, .02, .56], r: [0, .7, 0] });
  batch.add('shoe', new RoundedBoxGeometry(.06, .045, .07, 2, .02), { p: [.996, .05, .53], r: [0, .7, 0] });
  batch.build(out);
  out.visible = false;
  return out;
}

// The oilskin on its hook goes with the roll of the boat (its shape, which the bake keys on, stays).
function sway(material, time) {
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.uniforms.swayTime = time;
    shader.vertexShader = 'uniform float swayTime;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ntransformed.x += sin(swayTime * .5 + .6) * .06 * max(0., 1.79 - position.y);');
  };
  material.customProgramCacheKey = () => key + '|sway';
}

// The starter the lantern goes into, and everything the story writes in this room.
function written(kit, group) {
  const writing = createWriting(group);
  const column = new T.Group(), metal = L.createBatch(kit);
  metal.add('iron', cyl(.055, .085, .72, 16), { p: [.5, .36, -.85] });
  metal.add('iron', cyl(.12, .11, .04, 24), { p: [.5, .72, -.85] });
  metal.add('brass', new T.TorusGeometry(.085, .013, 10, 32), { p: [.5, .745, -.85], r: [PI / 2, 0, 0] });
  metal.add('tar', tube([[.5, .5, -.9], [.62, .2, -1.1], [.5, .05, -1.3]], .016, 16));
  metal.build(column);
  column.add(at(enamel(kit, .13, .05, (g, W, H) => text(g, 'ENGINE START', W / 2, H / 2 + 1, H * .34, { font: FONT.plate, weight: '800', max: W * .84 })), [.5, .6, -.78]));
  group.add(column);

  const flat = (object, p, turn) => {
    object.rotation.order = 'YXZ';
    return at(object, p, [-PI / 2, turn, 0]);
  };
  // Teo's switch: a label he made for it, years ago, in crayon
  const lever = new T.Group(), parts = L.createBatch(kit);
  parts.add('walnut', new RoundedBoxGeometry(.05, .12, .17, 2, .012), { p: [HW - .405, .985, -.2] });
  parts.add('brass', cyl(.006, .009, .045, 10), { p: [HW - .445, 1.01, -.14], r: [0, 0, PI / 2 - .5] });
  parts.add('brass', new T.SphereGeometry(.012, 12, 10), { p: [HW - .466, 1.02, -.14] });
  parts.build(lever);
  writing.add(/^SWITCH: TEO/, lever, at(paper(kit, .105, .085, (g, W, H, r) => {
    g.lineCap = g.lineJoin = 'round';
    const scrawl = (color, width, path) => {
      g.strokeStyle = color;
      for (let k = 0; k < 3; k++) {
        g.lineWidth = width * (.5 + r() * .4); g.globalAlpha = .7;
        g.save(); g.translate(r() * 3 - 1.5, r() * 3 - 1.5); g.beginPath(); path(); g.stroke(); g.restore();
      }
      g.globalAlpha = 1;
    };
    scrawl('#b8261c', 8, () => {
      const x = W * .5, y = H * .32, R = H * .2;
      g.arc(x, y, R, 0, 6.4);
      for (let i = 0; i < 6; i++) { g.moveTo(x, y); g.lineTo(x + Math.cos(i * 1.05) * R * 1.3, y + Math.sin(i * 1.05) * R * 1.3); }
    });
    g.fillStyle = '#23458a';
    for (let k = 0; k < 3; k++) { g.globalAlpha = .6; text(g, 'TEO', W / 2 + r() * 3 - 1.5, H * .78 + r() * 3 - 1.5, H * .3, { font: FONT.child, weight: '700' }); }
  }, { tint: '#e4dcc2', torn: false, ppm: 4000, curl: 0 }), [HW - .432, .985, -.225], [0, -PI / 2, .04]));
  writing.add(/^DIAL:/, at(marks(kit, .11, .035, (g, W, H) => text(g, '6420', W / 2, H / 2, H * .9, { font: FONT.hand, max: W * .94 }), { color: '#ffd9a0', ppm: 3200, grain: .25, glow: .4 }), [HW - .352, 1.12, .1], [0, -PI / 2, -.03]));
  writing.add(/^SLIP:/, flat(paper(kit, .2, .11, (g, W, H) => {
    g.fillStyle = '#2a241a';
    text(g, 'CITY REQUISITION', W / 2, H * .2, H * .15, { font: FONT.type, weight: '700', max: W * .9 });
    g.fillRect(W * .06, H * .33, W * .88, 3);
    text(g, 'VESSEL: QUINCE', W * .08, H * .48, H * .11, { font: FONT.type, align: 'left' });
    text(g, 'SIGNED BY', W * .08, H * .66, H * .11, { font: FONT.type, align: 'left' });
    text(g, 'M. VENN', W * .5, H * .76, H * .22, { font: FONT.script, color: '#1b2750' });
  }, { tint: '#d9b9a4' }), [-HW + .43, .879, .66], PI / 2));
  writing.add(/^GREASE-PENCIL LINE/, at(marks(kit, .9, .07, (g, W, H) => {
    g.lineWidth = H * .16;
    g.beginPath(); g.moveTo(8, H * .55); g.quadraticCurveTo(W * .35, H * .42, W * .62, H * .52); g.quadraticCurveTo(W * .82, H * .58, W - 8, H * .47); g.stroke();
    g.lineWidth = H * .1;
    g.beginPath(); g.moveTo(W * .5, H * .12); g.lineTo(W * .5, H * .9); g.stroke();
  }, { color: '#fff3cf', grain: .35, glow: .5 }), [0, 1.5, -HD - .05]));

  // the recording they are copying at every port: one reel labelled, the copies stacked behind it
  const reels = new T.Group(), tape = L.createBatch(kit);
  const reel = (x, y, z) => {
    for (const dy of [0, .022]) {
      tape.add('enamel', new T.TorusGeometry(.062, .006, 6, 36), { p: [x, y + dy, z], r: [PI / 2, 0, 0], tint: 0x9a9a92 });
      for (let k = 0; k < 3; k++) tape.add('enamel', box(.12, .004, .012), { p: [x, y + dy, z], r: [0, k * PI / 3, 0], tint: 0x9a9a92 });
    }
    tape.add('tar', cyl(.048, .048, .018, 28), { p: [x, y + .011, z] });
  };
  reel(-HW + .27, .868, .8);
  for (let i = 0; i < 3; i++) reel(-HW + .14, .868 + i * .032, .62 + i * .006);
  tape.build(reels);
  writing.add(/^RECORDING TAPE/, reels, flat(paper(kit, .085, .036, (g, W, H) => {
    g.fillStyle = '#1b160e';
    text(g, 'RELEASE', W / 2, H * .56, H * .66, { font: FONT.hand, max: W * .9 });
  }, { tint: '#e6dcbc', torn: false, ppm: 4000, curl: 0 }), [-HW + .27, .902, .8], PI / 2));

  writing.add(/^WANTED:/, at(paper(kit, .3, .4, (g, W, H) => {
    g.fillStyle = '#17120c';
    text(g, 'WANTED', W / 2, H * .15, H * .15, { font: FONT.serif, weight: '900', max: W * .9 });
    g.fillRect(W * .08, H * .25, W * .84, 5);
    text(g, 'M. VENN', W / 2, H * .43, H * .16, { font: FONT.plate, weight: '900', max: W * .9 });
    text(g, 'IMPERSONATION', W / 2, H * .6, H * .09, { font: FONT.plate, weight: '800', max: W * .9, color: '#8a1a14' });
    text(g, 'of an officer of the Port', W / 2, H * .72, H * .045, { max: W * .9 });
    text(g, 'Report to any harbour office', W / 2, H * .82, H * .04, { max: W * .9 });
  }, { tint: '#d6c9a2' }), [-.28, 1.38, HD + .055], [0, PI, .025]));
  return writing;
}
