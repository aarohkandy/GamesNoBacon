// Inside the Quince's wheelhouse: varnished walnut, running glass, the wheel, the shortwave.
// Bow is -Z. The rest of the boat and the harbor are really there, below the windows.
import * as T from 'three';
import * as L from './lib.js';
import { buildFerry, ferryMaterials, FERRY_MODELS } from './ferry.js';
import { createCity } from './city.js';
import { oilskinGeometry } from './oilskin.js';

const { box, cyl, tube, rod, V } = L;
const PI = Math.PI;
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
  batch.add('brass', cyl(.03, .03, .24, 10), { p: [0, wheel.y, -1.02], r: [PI / 2, 0, 0] });
  batch.add('walnut', new T.TorusGeometry(.36, .032, 10, 48), { p: wheel.toArray(), tint: 0xe8d0b8 });
  batch.add('brass', new T.TorusGeometry(.27, .009, 6, 40), { p: wheel.toArray() });
  batch.add('brass', cyl(.075, .075, .07, 18), { p: wheel.toArray(), r: [PI / 2, 0, 0] });
  const handle = new T.LatheGeometry([[0, 0], [.02, 0], [.014, .025], [.027, .075], [.018, .12], [0, .13]].map(([x, y]) => new T.Vector2(x, y)), 10);
  for (let i = 0; i < 8; i++) {
    const a = i * PI / 4, c = Math.cos(a), s = Math.sin(a);
    rod(batch, 'walnut', [wheel.x, wheel.y, wheel.z], [wheel.x + c * .36, wheel.y + s * .36, wheel.z], .018, { seg: 8, tint: 0xe8d0b8 });
    batch.add('walnut', handle, { p: [wheel.x + c * .385, wheel.y + s * .385, wheel.z], r: [0, 0, a - PI / 2], tint: 0xe8d0b8 });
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
      for (let i = 0; i < 90; i++) { g.font = '13px Georgia'; g.fillText((Math.random() * 14 | 0) + 1, Math.random() * W, Math.random() * H); }
    })),
  });
  batch.add('chart', new T.PlaneGeometry(.52, .66).rotateX(-PI / 2), { p: [-HW + .33, .8615, .58], r: [0, .12, 0] });
  batch.add('brass', cyl(.035, .04, .045, 14), { p: [-HW + .16, .885, .88] });

  // Caged lamp under the deckhead, off to starboard so it rakes across faces.
  batch.add('iron', cyl(.1, .12, .04, 16), { p: [.95, HEIGHT - .11, -.95] });
  rod(batch, 'iron', [.95, HEIGHT - .1, -.95], [.95, 2.16, -.95], .012);
  const ceiling = L.lantern(kit, batch, group, [.95, 2.01, -.95], { power: 2.6, distance: 6, size: .9 });
  // A shaded lamp on a bracket over the chart: a warm pool on the paper, the shade keeping it off the deckhead.
  const chartLamp = L.lantern(kit, batch, group, [-1.22, 1.5, .5], { power: 2.2, distance: 4, size: .45 });
  batch.add('brass', cyl(.035, .15, .09, 18, true), { p: [-1.22, 1.6, .5] });
  rod(batch, 'brass', [-HW + .05, 1.78, .5], [-1.22, 1.66, .5], .011);
  // The telegraph dial and the shortwave dial are lit from inside.
  kit.basic('dialGlow', { color: new T.Color(1.5, 1.05, .55) });
  batch.add('dialGlow', new T.RingGeometry(.082, .112, 28), { p: [-.897, .98, -1.05], r: [0, PI / 2, 0] });
  batch.add('dialGlow', new T.PlaneGeometry(.17, .045), { p: [HW - .345, 1.07, .1], r: [0, -PI / 2, 0] });
  for (const [x, y, z, color, power] of [[-.78, 1.04, -1.0, 0xffc47c, .45], [HW - .46, 1.1, .1, 0xe6c488, .35]]) {
    const light = new T.PointLight(color, power, 2.4, 2);
    light.position.set(x, y, z);
    group.add(light);
  }
  batch.build(group);

  // Rain on the glass: standing beads and runs that catch the lamps.
  const glass = kit.own(new T.ShaderMaterial({
    name: 'wet glass', transparent: true, depthWrite: false, side: T.DoubleSide,
    uniforms: { wetTime: time },
    vertexShader: `varying vec2 vUv; varying vec3 wPos; void main(){ vUv = uv; wPos = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(wPos,1.); }`,
    fragmentShader: `uniform float wetTime; varying vec2 vUv; varying vec3 wPos;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      void main(){
        vec2 m = vec2(wPos.x + wPos.z, wPos.y);
        float glint = 0., shade = 0.;
        for (int k = 0; k < 2; k++) { // fine standing beads: dim, rows offset so no lattice shows
          vec2 q = m * (k == 0 ? 55. : 120.) + float(k) * 17.3;
          q.x += h(vec2(floor(q.y), 3.));
          vec2 c = floor(q);
          vec2 d = fract(q) - .5 - (vec2(h(c), h(c + 7.)) - .5) * .6;
          float r = .08 + .2 * h(c + 3.) * h(c + 5.);
          float body = step(.78, h(c + 11.)) * smoothstep(r, r * .5, length(d * vec2(1.2, 1.)));
          shade += body * .6;
          glint += body * smoothstep(0., -.6 * r, d.y) * .12;
        }
        float run = 0., lit = 0.; // running drops: two streams per lane that join into one heavier drop
        for (int k = 0; k < 2; k++) {
          float n = k == 0 ? 7. : 11., u = m.x * n + float(k) * .37, lane = floor(u);
          float seed = h(vec2(lane, float(k) * 13. + 2.));
          float path = (fract(u) - .5) / n + (sin(m.y * 9. + lane * 4.1) + .5 * sin(m.y * 23. + lane) + .2 * sin(m.y * 61. + seed * 40.)) * .009;
          float period = .7 + seed * 1.1;
          float t = wetTime * (.05 + .2 * h(vec2(lane, 4.))) + seed * 9.;
          t += .025 * sin(t * 23. + seed * 6.); // stick and slip
          float split = smoothstep(0., .22, m.y - 1.2 - .7 * h(vec2(lane, 11.))); // 1 above the join
          float r = (.007 + .004 * h(vec2(lane, 8.))) * (1.45 - .45 * split), on = step(.4, h(vec2(lane, 5. + float(k))));
          for (int b = -1; b < 2; b += 2) {
            float x = path + float(b) * .017 * split;
            float above = mod(m.y + t + float(b) * .06 * split, period), dy = above > period * .5 ? above - period : above;
            float head = smoothstep(r, r * .6, length(vec2(x, dy * .7)));
            float broken = .55 + .45 * sin(m.y * 140. + lane * 3.) * sin(m.y * 53.);
            float trail = smoothstep(r * .5, r * .15, abs(x)) * exp(-above * 2.2) * broken;
            float left = smoothstep(r * .55, r * .3, length(vec2(x, (fract(m.y * 41.) - .5) / 41.)))
              * step(.55, h(vec2(floor(m.y * 41.), lane + float(b)))) * exp(-above * 2.5);
            run = max(run, on * max(head * 1.4, max(trail * .7, left)));
            lit = max(lit, on * max(head * (.25 + 1.5 * smoothstep(-r * .1, -r, dy)), max(trail * .5, left * .7)));
          }
        }
        shade += run; glint += lit;
        float side = .5 + .5 * sin(wPos.x * 2.3 + wPos.z * 1.7);
        vec3 light = mix(vec3(.3, .48, .6), vec3(.85, .62, .4), side * side);
        float alpha = clamp(.05 + shade * .2 + glint * .45, 0., .85);
        gl_FragColor = vec4(light * glint * .75 + vec3(.01, .025, .032), alpha);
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

  const shore = new T.Group();
  group.add(shore);
  const city = createCity(kit, shore, {
    waterY: -3.92, seed: 21, fog, time, haze: .4,
    arcs: [[0, -75, 130, 0], [-60, -10, 110, PI / 2], [58, -16, 90, -PI / 2], [0, 70, 110, PI],
      [-55, -65, 45, PI / 4], [55, -62, 45, -PI / 4], [55, 55, 45, -3 * PI / 4], [-55, 55, 45, 3 * PI / 4]],
  });

  group.add(new T.HemisphereLight(0x4a5a6e, 0x1a120c, 1));
  // Cold harbor light through the front glass.
  const moon = new T.DirectionalLight(0x8aa4c4, .9);
  moon.position.set(-3, 3, -6);
  group.add(moon);
  const cool = new T.PointLight(0x7590b0, .8, 5, 2); // a breath by the front glass; the window is the cold thing, not the room
  cool.position.set(-1.1, 1.7, -1.3);
  group.add(cool);
  const key = L.createSpotKey({ intensity: 13, distance: 7, angle: 1.2 });
  key.position.set(.95, 2.2, .35);
  key.target.position.set(-.2, .7, -.55);
  group.add(key, key.target);

  const practicals = [ceiling, chartLamp, ...ferryLamps];
  L.blockers(kit, group, [
    [.1, HEIGHT, HD * 2, -HW - .05, HEIGHT / 2, 0], [.1, HEIGHT, HD * 2, HW + .05, HEIGHT / 2, 0],
    [HW * 2, HEIGHT, .1, 0, HEIGHT / 2, -HD - .05], [HW * 2, HEIGHT, .1, 0, HEIGHT / 2, HD + .08],
    [HW * 2, .1, HD * 2, 0, HEIGHT + .05, 0],
  ]);
  // the first four are windows across the water, for their reflections
  const lampSet = L.lampUniforms([{ p: [-9, -1.5, -66], power: 40 }, { p: [12, -1, -64], power: 30 }, { p: [-28, 0, -52], power: 26 }, { p: [34, -1, -12], power: 22 }, ...ferryLamps, { p: [-14, 1, -40], power: 16 }, { p: [18, 0, -34], power: 14 }, { p: [-30, 1, -10], power: 14 }]);
  const water = L.createWater(kit, { y: -3.92, time, lamps: lampSet, fog, swell: 1.3 });
  city.reflect(water);
  const rain = L.createRain(kit, { time, lamps: lampSet, count: 2600, area: 18, floor: -3.9, dry: [-HW - .1, -.6, -HD - .1, HW + .1, HEIGHT + .2, HD + .1] });
  group.add(water, rain, L.createSky(kit, { low: 0x6d86a6, high: 0x1b2a40 }));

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

  return {
    group, fog, time, practicals,
    tick: (_time, _dt, camera) => fold(camera),
    // not a practical (the baked lamp tint follows those), so film.js eases it on faces by name
    closeKey: { light: key, base: key.intensity },
    background: new T.Color(0x111c28),
    exposure: 1.15,
    envIntensity: .7,
    envAt: [0, 1.45, 0],
    mirrors: [],
    water(m) { shore.position.y = -m; },
    hide: [water, rain, ...glazing],
    anchors: {
      sil_helm: { p: [0, 0, -.55], yaw: PI },
      mara_door: { p: [.55, 0, 1.2], yaw: PI + .35 },
      mara_radio: { p: [.82, 0, .1], yaw: PI / 2 },
      table: { p: [-HW + .34, .869, .45], yaw: -PI / 2 },
      radio: { p: [HW - .42, 1.08, .1], yaw: -PI / 2 },
      window: { p: [0, 1.48, -HD], yaw: 0 },
    },
    walk: {
      floorY: 0,
      polygon: [[-.85, -.55], [1.05, -.55], [1.05, 1.45], [-.85, 1.45]],
      blocks: [],
    },
  };
}
