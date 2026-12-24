// The street going under: the quay's black flood water, its depth taken from the street's camber, so it
// stands first in the two gutters, then over the stones, then up the first steps; and what it carries off.
import * as T from 'three';
import { createFlood } from './flood.js';

// metres of water above the setts, by the story clock (hours): the wall breaks at two, gone by morning
const TIDE = [[1.26, -.05], [1.283, .014], [1.3, .058], [1.333, .1], [1.75, .22], [2, .3], [5, .3]];
function depthAt(h) {
  if (h >= 5 && h < 22) return .014;
  if (h >= 22 || h <= TIDE[0][0]) return TIDE[0][1];
  const i = TIDE.findIndex(([at]) => h <= at);
  if (i < 0) return .3;
  const [a, from] = TIDE[i - 1], [b, to] = TIDE[i];
  return from + (to - from) * (h - a) / (b - a);
}

/** rect = [x0, x1, z0, z1]; pierced: up to four [x, z] of things standing in it; models.wooden_crate_02 floats. */
export function createStreetFlood(kit, group, { rect, pierced, time, lamps, mirror, fog, models }) {
  const mesh = createFlood(kit, { rect, pierced, time, lamps, mirror, fog });
  const material = mesh.material;
  material.uniforms.level = { value: -.05 };
  const bed = `
        float side = (abs(wPos.x - .1) - 2.1) * 1.4, gutter = exp(-side * side); // not pow(): side goes negative
        float bed = .046 - gutter * .046 + (n(p * .9 + wetTime * .04) - .5) * .034 + (n(p * 6.5) - .5) * .016;
        float depth = smoothstep(0., .028, level - bed);
`;
  material.fragmentShader = material.fragmentShader
    .replace('uniform float wetTime, shore, fogDensity;', 'uniform float wetTime, shore, fogDensity, level;')
    .replace(/\n\s*float depth = smoothstep\([^\n]*;\n/, bed);
  if (!material.fragmentShader.includes('level - bed')) console.warn('Afterlight street flood: flood.js changed, no depth');
  group.add(mesh);

  // what floats: a crate, a fish box and a lantern still alight
  const things = [];
  const float = (object, x, z, turn, draught, lean) => {
    object.traverse(o => { o.raycast = () => {}; });
    group.add(object);
    things.push({ object, x, z, turn, draught, lean });
  };
  if (models?.wooden_crate_02) {
    const crate = models.wooden_crate_02.clone();
    crate.scale.setScalar(.62);
    float(crate, 1.55, -1.75, .7, .16, .16);
  }
  const box = new T.Group(), wood = kit.own(new T.MeshStandardMaterial({ color: 0x8a7454, roughness: .55 }));
  const slat = (w, h, d, x, y, z) => {
    const part = new T.Mesh(kit.own(new T.BoxGeometry(w, h, d)), wood);
    part.position.set(x, y, z);
    box.add(part);
  };
  slat(.52, .02, .32, 0, 0, 0);
  for (const s of [-1, 1]) { slat(.52, .09, .018, 0, .05, s * .15); slat(.018, .09, .3, s * .25, .05, 0); }
  const silver = kit.own(new T.MeshStandardMaterial({ color: 0x9aa6ac, roughness: .18, metalness: .65 }));
  const fish = kit.own(new T.SphereGeometry(.5, 12, 8).scale(.2, .035, .065));
  for (const [x, z, a] of [[-.08, -.06, .2], [.06, .02, -.35], [-.02, .08, 2.9]]) {
    const one = new T.Mesh(fish, silver);
    one.position.set(x, .032, z);
    one.rotation.y = a;
    box.add(one);
  }
  float(box, -.55, 1.25, .5, .03, .09);
  const lamp = new T.Group();
  const iron = kit.own(new T.MeshStandardMaterial({ color: 0x14100c, roughness: .45, metalness: .7 }));
  const glass = new T.Mesh(kit.own(new T.CylinderGeometry(.055, .065, .15, 10)), kit.own(new T.MeshBasicMaterial({ color: new T.Color(1, .55, .2).multiplyScalar(5) })));
  glass.position.y = .09;
  const base = new T.Mesh(kit.own(new T.CylinderGeometry(.08, .09, .05, 10)), iron);
  const hood = new T.Mesh(kit.own(new T.CylinderGeometry(.025, .082, .06, 10)), iron);
  hood.position.y = .195;
  const ring = new T.Mesh(kit.own(new T.TorusGeometry(.045, .006, 6, 16)), iron);
  ring.position.y = .26;
  lamp.add(glass, base, hood, ring);
  float(lamp, .75, 2.15, 0, .02, .22);

  let target = -.05, hours = -1, since = 0, flood = 0, level = -.05;
  const apply = t => {
    level = Math.max(target + (target > 0 ? Math.min(.035, since * .0025) : 0), flood || -.05);
    material.uniforms.level.value = level;
    mesh.position.y = level;
    for (const { object, x, z, turn, draught, lean } of things) {
      // aground until there is enough water to lift it
      const afloat = level > draught * .5;
      object.position.set(
        x + (afloat ? Math.sin(t * .21 + x * 4) * .06 : 0),
        Math.max(.005, level - draught * .5) + (afloat ? Math.sin(t * 1.4 + z * 3) * .006 : 0),
        z + (afloat ? Math.sin(t * .17 + z * 5) * .05 : 0));
      object.rotation.set(afloat ? lean * .4 + Math.sin(t * .9 + x) * .05 : lean, turn + (afloat ? Math.sin(t * .11 + z) * .3 : 0), afloat ? Math.sin(t * 1.1 + z) * .06 : 0);
      object.visible = level > 0;
    }
  };
  apply(0);

  return {
    mesh,
    /** 12 ring points in the water; 0-3 are what was given, 4-11 free for whoever wades */
    legs: material.uniforms.legs.value,
    get level() { return Math.max(0, level); },
    clock(h) {
      if (h === hours) return;
      hours = h;
      target = depthAt(h);
      since = 0;
      apply(0);
    },
    flood(m) { flood = m; apply(0); },
    tick(t, dt) { since += dt; apply(t); },
  };
}
