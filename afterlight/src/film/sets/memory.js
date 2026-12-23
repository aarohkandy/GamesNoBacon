// Nine years ago, as the body remembers it: black water coming up, hard light from a high grating,
// the sea-gate wheel. Everything else is silhouette.
import * as T from 'three';
import * as L from './lib.js';
import { mist } from './quay.js';

const { box, cyl, rod, tube, rng, V } = L;
const PI = Math.PI;

export default async function memory(kit) {
  L.commonMaterials(kit);
  const group = new T.Group();
  group.name = 'Low Bell sea gate';
  const batch = L.createBatch(kit);
  const r = rng(9);
  const time = { value: 0 };
  const fog = new T.FogExp2(0x02090c, .085);
  kit.pbr('gate', 'rusty_metal_02', 1.7, { mean: [.075, .1, .105], roughness: .55, metalness: .4 });
  kit.pbr('wool', 'hessian_230', .4, { color: 0x9a4a3c, roughness: 1, side: T.DoubleSide });
  kit.std('paper', { color: 0xc8c0aa, roughness: .9, side: T.DoubleSide });
  kit.pbr('wheelRed', 'rusty_painted_metal', 1.3, { color: 0xb05048, roughness: .55, metalness: .35 });
  kit.std('black', { color: 0x020303, roughness: .9 });

  batch.add('stone', box(14, .2, 14), { p: [0, -.45, -2], tint: 0x8a9698 });
  // The gate: riveted plates between girders.
  for (let x = -4.5; x <= 4.5; x += 1.5) {
    batch.add('gate', box(.2, 6, .28), { p: [x, 2.6, -4.6] });
    batch.add('gate', box(.42, 6, .05), { p: [x, 2.6, -4.44] });
    for (let y = .15; y < 5; y += .3) for (const dx of [-.15, .15]) batch.add('iron', new T.SphereGeometry(.024, 5, 4), { p: [x + dx, y, -4.4] });
  }
  for (let y = 0; y < 3; y++) for (let x = -3.75; x <= 3.75; x += 1.5) batch.add('gate', box(1.3, 1.42, .08), { p: [x, .4 + y * 1.5, -4.72], tint: r() < .4 ? 0x9a9a9a : 0xffffff });
  for (const y of [1.2, 2.75, 4.3]) batch.add('gate', box(10, .16, .34), { p: [0, y, -4.6] });
  // High gantry and rails, to break the light.
  for (let x = -5; x <= 5; x += .42) batch.add('iron', box(.07, .06, 1.7), { p: [x, 4.55, -3.4] });
  for (const z of [-2.55, -4.2]) batch.add('iron', box(10.4, .14, .1), { p: [0, 4.5, z] });
  for (let x = -5; x <= 5; x += .9) rod(batch, 'iron', [x, 4.55, -2.55], [x, 5.45, -2.55], .025);
  rod(batch, 'iron', [-5, 5.45, -2.55], [5, 5.45, -2.55], .035);
  // Pipes and a ladder at the sides.
  for (const [x, z, rad] of [[-3.4, -3.6, .26], [-2.95, -3.9, .14], [3.6, -3.2, .32]]) {
    batch.add('gate', cyl(rad, rad, 6, 16), { p: [x, 2.6, z] });
    for (let y = .5; y < 5; y += 1.3) batch.add('iron', new T.TorusGeometry(rad + .02, .04, 6, 20), { p: [x, y, z], r: [PI / 2, 0, 0] });
  }
  for (const x of [2.75, 3.15]) rod(batch, 'iron', [x, 0, -4.2], [x, 4.6, -4.2], .028);
  for (let y = .3; y < 4.5; y += .3) rod(batch, 'iron', [2.75, y, -4.2], [3.15, y, -4.2], .018);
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
  spin.add('wheelRed', new T.TorusGeometry(R, .052, 14, 56));
  spin.add('wheelRed', cyl(.13, .13, .15, 24), { r: [PI / 2, 0, 0] });
  spin.add('iron', cyl(.05, .05, .19, 12), { r: [PI / 2, 0, 0] });
  for (let i = 0; i < 6; i++) {
    const a = i * PI / 3;
    spin.add('wheelRed', tube([[0, 0, 0], [Math.cos(a + .2) * R * .5, Math.sin(a + .2) * R * .5, -.07], [Math.cos(a) * R, Math.sin(a) * R, 0]], .032, 14, 8));
  }
  spin.build(wheel);
  group.add(wheel);

  // Her mother's red coat, still on the hook by the ladder.
  batch.build(group);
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
  const side = L.lantern(kit, lampBatch, group, [3.0, 2.5, -3.95], { power: 9, distance: 8 });
  lampBatch.build(group);
  const practicals = [high, side];

  group.add(new T.HemisphereLight(0x35707c, 0x2e261e, 2.3));
  const back = new T.DirectionalLight(0x6fb0c4, .75);
  back.position.set(4, 5, -3);
  group.add(back);
  const key = L.createSpotKey({ color: 0xffc084, intensity: 130, distance: 12, angle: .6 });
  key.position.set(-1.9, 4.6, -2.3);
  key.target.position.set(.15, .5, -.5);
  group.add(key, key.target);
  // Cold light pooled against the gate, so wheel and people read as shapes in front of it.
  const gateLight = new T.PointLight(0x58a8c0, 7, 9, 2);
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
    uniforms: { wetTime: time, tint: { value: new T.Color(0xffc084) }, strength: { value: .32 } },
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
  const shafts = /** @type {[number[], number[], number][]} */ ([[[-1.9, 4.7, -2.6], [.2, 0, -.7], .8], [[-3.1, 4.7, -3.4], [-2.2, 0, -1.6], .5], [[1.4, 4.7, -3.6], [2.4, 0, -2.6], .45]]).map(([from, to, radius]) => {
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
  const water = L.createWater(kit, { y: .02, size: 40, time, lamps: lampSet, mirror, fog, swell: 2.4, sky: [0x123440, 0x071820] });
  // Water sheeting off the gantry.
  const rain = L.createRain(kit, { time, lamps: lampSet, count: 1700, area: 12, height: 5, floor: 0 });
  const splashes = L.createSplashes(kit, { time, lamps: lampSet, rect: [-3, 3, -4.3, 1.5, .1], count: 260 });
  const haze = mist(kit, { time, lamps: lampSet, fog, y: .5, rects: [[-5, 5, -4.4, -1.6]], density: .24 });
  group.add(water, rain, splashes, haze);

  let since = null, held = null;
  return {
    group, fog, time, practicals,
    background: new T.Color(0x02090c),
    exposure: 1.1,
    envIntensity: .6,
    envAt: [0, 1.5, .5],
    mirrors: [mirror],
    light() {}, // nine years ago: its clock does not move
    hold: angle => { held = angle; }, // a close shot through the spokes stops them clear of the face
    hide: [water, rain, splashes, haze, ...shafts],
    tick(t) {
      since ??= t;
      const level = Math.min(.52, .06 + (t - since) * .018);
      water.position.y = level + .02 * Math.sin(t * 1.7);
      splashes.material.uniforms.origin.value.y = water.position.y + .01;
      mirror.height = water.position.y;
      adrift.position.y = water.position.y + .03;
      adrift.rotation.y = .02 * Math.sin(t * .7);
      wheel.rotation.z = held ?? -.35 * Math.min(12, t - since) - .06 * Math.sin(t * 2.1);
    },
    anchors: {
      oda: { p: [0, 0, -.4], yaw: PI },
      ines: { p: [2.05, 0, -3], yaw: -.6 },
      wheel: { p: W.toArray(), yaw: 0 },
      water: { p: [.9, .3, .6], yaw: 0 },
    },
    walk: { floorY: 0, polygon: [[-2, -.3], [2, -.3], [2, 2.5], [-2, 2.5]], blocks: [] },
  };
}
