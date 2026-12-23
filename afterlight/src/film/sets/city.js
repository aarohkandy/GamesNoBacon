// The city across the water, three depths deep in mist: groups of lit rooms in different warm tones,
// cranes, one working chimney and two ferries crossing. Its greys come from the set's fog, so it
// follows the sky from night to day.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createBatch, rng } from './lib.js';

const V = (x, y, z) => new T.Vector3(x, y, z);
const UP = V(0, 1, 0);
const TONES = [[1, .52, .24], [1, .7, .42], [1, .4, .13], [.92, .78, .56]];

// The colour of the air over the water, from the fog: much lifted at night, barely by day.
const AIR = `uniform vec3 fogColor; uniform float base;
  vec3 air(){ return fogColor * mix(3.6, 1.45, smoothstep(.01, .16, dot(fogColor, vec3(.3,.6,.1)))); }`;

/** smoke: [arc, place along it -.5..5] of the working chimney. ferries: [arc, start -.5..5] each. */
export function createCity(kit, group, { waterY, arcs, fog, time, seed = 5, smoke: stack = [0, .09], ferries = [[0, -.1], [1, .2]] }) {
  const r = rng(seed);
  const uniforms = { fogColor: { value: fog.color }, base: { value: waterY }, time };
  const solid = [];
  const add = (geometry, depth, at, angle = 0, turn = null) => {
    if (turn) geometry.applyQuaternion(turn); else geometry.rotateY(angle);
    geometry.translate(at.x, at.y, at.z);
    geometry.setAttribute('depth', new T.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count).fill(depth), 1));
    solid.push(geometry);
  };
  const strut = (a, b, radius, depth) => {
    const way = b.clone().sub(a);
    add(new T.CylinderGeometry(radius, radius, way.length(), 5), depth, a.clone().addScaledVector(way, .5), 0,
      new T.Quaternion().setFromUnitVectors(UP, way.normalize()));
  };
  if (!kit.materials.farLight) kit.basic('farLight', { color: 0xffffff, fog: false });
  const lights = createBatch(kit);
  let chimney = /** @type {{ top: T.Vector3, wind: T.Vector3 } | null} */ (null);

  arcs.forEach(([cx, cz, length, angle], arc) => {
    const along = V(Math.cos(angle), 0, -Math.sin(angle)), back = V(-Math.sin(angle), 0, -Math.cos(angle));
    const centre = V(cx, waterY, cz);
    const spot = (s, deep) => centre.clone().addScaledVector(along, s).addScaledVector(back, deep);
    for (let row = 0; row < 3; row++) {
      for (let s = -length / 2 - row * 4; s < length / 2 + row * 4;) {
        const w = 3 + r() * 6, h = 2.2 + r() * 4.2 + row * 3.4, d = 4;
        const at = spot(s + w / 2, row * 15 + r() * 3);
        add(new T.BoxGeometry(w, h, d), row / 2, at.clone().setY(waterY + h / 2), angle);
        const kind = row ? r() : 1;
        if (kind < .09) {   // a gasholder in its frame
          add(new T.CylinderGeometry(w * .4, w * .4, 2.4, 12), row / 2, at.clone().setY(waterY + h + 1.2), angle);
          for (const off of [-.44, 0, .44]) add(new T.BoxGeometry(.18, 4.2, .18), row / 2, at.clone().addScaledVector(along, off * w).setY(waterY + h + 2.1), angle);
          add(new T.BoxGeometry(w * .9, .16, .16), row / 2, at.clone().setY(waterY + h + 4.1), angle);
        } else if (kind < .16) {   // a church
          add(new T.BoxGeometry(1.7, 4, 1.7), row / 2, at.clone().setY(waterY + h + 2), angle);
          add(new T.CylinderGeometry(.01, 1.15, 4.4, 4).rotateY(Math.PI / 4), row / 2, at.clone().setY(waterY + h + 6.2), angle);
          add(new T.BoxGeometry(.14, 1.1, .14), row / 2, at.clone().setY(waterY + h + 8.8), angle);
        } else if (kind < .22) {   // a yard crane
          const head = at.clone().setY(waterY + h + 5.5), jib = head.clone().addScaledVector(along, w * .8).setY(waterY + h + 7);
          strut(at.clone().setY(waterY + h), head, .2, row / 2);
          strut(head.clone().addScaledVector(along, -1.8), jib, .13, row / 2);
          strut(jib, jib.clone().setY(waterY + h + 3.5), .04, row / 2);
        } else if (kind > .34 && r() < .8) {
          const roof = new T.CylinderGeometry(.01, w * .71, 1 + r() * 2.2, 4).rotateY(Math.PI / 4).scale(1, 1, .6);
          roof.computeBoundingBox();
          add(roof, row / 2, at.clone().setY(waterY + h - roof.boundingBox.min.y), angle);
        }
        if (r() < .45) add(new T.BoxGeometry(.55, 2.2, .55), row / 2, at.clone().addScaledVector(along, w * .25).setY(waterY + h + 1), angle);
        // Rooms come in groups: a family's two windows, a whole floor of a lodging house.
        const tone = TONES[Math.floor(r() * TONES.length)];
        for (let g = Math.floor(r() * (row === 2 ? 3.6 : 4.6)); g > 0; g--) {
          const wide = 1 + Math.floor(r() * 3), tall = r() < .7 ? 1 : 2;
          const x0 = (r() - .5) * Math.max(.2, w - wide * .7 - .5) - (wide - 1) * .35;
          const y0 = .8 + Math.floor(r() * Math.max(1, (h - tall * .9) / 1.15)) * 1.15;
          const power = (.45 + r() * r() * 2) * [1, .72, .52][row];
          for (let i = 0; i < wide; i++) for (let j = 0; j < tall; j++) {
            if (r() < .18) continue;
            const p = at.clone().addScaledVector(along, x0 + i * .7).addScaledVector(back, -d / 2 - .06);
            lights.add('farLight', new T.PlaneGeometry(.42, .62), { p: [p.x, waterY + y0 + j * .95, p.z], r: [0, angle, 0], tint: new T.Color(...tone).multiplyScalar(power) });
          }
        }
        s += w + (r() < .15 ? 3 : .2);
      }
    }
    for (let i = 0; i < 2; i++) {
      const at = spot((r() - .5) * length, 8), top = 16 + r() * 8;
      for (const off of [-1.6, 1.6]) strut(at.clone().addScaledVector(along, off), at.clone().setY(waterY + top), .2, .5);
      const jib = at.clone().addScaledVector(along, (r() - .5) * 18).setY(waterY + top + 2 + r() * 5);
      const head = at.clone().setY(waterY + top), mast = at.clone().setY(waterY + top + 3);
      strut(head, jib, .16, .5); strut(mast, jib, .06, .5); strut(head, mast, .11, .5);
      lights.add('farLight', new T.BoxGeometry(.2, .2, .2), { p: [mast.x, mast.y + .2, mast.z], tint: new T.Color(2.5, .12, .05) });
    }
    if (arc === stack[0]) {
      const foot = spot(length * stack[1], 7);
      add(new T.CylinderGeometry(.5, .85, 13, 10), .12, foot.clone().setY(waterY + 6.5));
      add(new T.CylinderGeometry(.66, .66, .45, 10), .12, foot.clone().setY(waterY + 13));
      chimney = { top: foot.clone().setY(waterY + 13.3), wind: along.clone() };
    }
  });

  const walls = new T.Mesh(kit.own(mergeGeometries(solid)), kit.own(new T.ShaderMaterial({
    name: 'city', uniforms,
    vertexShader: `attribute float depth; varying float far; varying vec3 wPos;
      void main(){ far = depth; wPos = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(wPos,1.); }`,
    fragmentShader: `${AIR} varying float far; varying vec3 wPos;
      void main(){
        vec3 sky = air();
        vec3 c = mix(fogColor * 1.15, sky, far * .78);
        // mist lies on the water and swallows the feet of each row
        float low = 1. - smoothstep(0., 3.5 + far * 4., wPos.y - base);
        c = mix(c, sky * 1.2, low * (.3 + far * .45));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })));
  solid.forEach(g => g.dispose());
  walls.name = 'city';
  walls.raycast = () => {};
  group.add(walls);
  lights.build(group, { shadows: false });

  if (chimney) {
    const quad = new T.PlaneGeometry(), smoke = new T.InstancedBufferGeometry();
    smoke.index = quad.index;
    smoke.setAttribute('position', quad.attributes.position);
    smoke.setAttribute('uv', quad.attributes.uv);
    smoke.instanceCount = 26;
    smoke.setAttribute('seed', new T.InstancedBufferAttribute(Float32Array.from({ length: 26 }, (_, i) => i / 26), 1));
    const puffs = new T.Mesh(kit.own(smoke), kit.own(new T.ShaderMaterial({
      name: 'smoke', transparent: true, depthWrite: false,
      uniforms: { ...uniforms, top: { value: chimney.top }, wind: { value: chimney.wind } },
      vertexShader: `attribute float seed; uniform float time; uniform vec3 top, wind; varying vec2 st; varying float fade, k;
        void main(){
          k = fract(seed + time * .022);
          vec3 c = top + wind * (k * k * 15. + sin(seed * 40. + time * .3) * k) + vec3(0., k * 9., 0.);
          vec4 eye = viewMatrix * modelMatrix * vec4(c, 1.);
          eye.xy += position.xy * (1.3 + k * 6.);
          st = uv * 2. - 1.;
          fade = smoothstep(0., .03, k) * (1. - k);
          gl_Position = projectionMatrix * eye;
        }`,
      fragmentShader: `${AIR} varying vec2 st; varying float fade, k;
        void main(){
          float puff = 1. - smoothstep(.2, 1., length(st + .18 * sin(st.yx * 5. + k * 30.)));
          gl_FragColor = vec4(air() * (1.5 - .4 * k), puff * fade * .55);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })));
    puffs.name = 'chimney smoke';
    puffs.frustumCulled = false;
    puffs.raycast = () => {};
    group.add(puffs);
  }

  // Two ferries working the water in front of the first and second shores.
  const hullMaterial = kit.own(new T.MeshBasicMaterial({ name: 'ferryLight', vertexColors: true, fog: false }));
  ferries.forEach(([arc, start], i) => {
    const [cx, cz, length, angle] = arcs[arc];
    const parts = [];
    const part = (w, h, d, x, y, c) => {
      const g = new T.BoxGeometry(w, h, d).translate(x, y, 0);
      g.setAttribute('color', new T.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => c).flat(), 3));
      parts.push(g);
    };
    part(5.5, .7, 1.6, 0, .35, [.006, .009, .014]);
    part(2.6, .9, 1.3, -.4, 1.15, [.008, .012, .018]);
    for (let w = 0; w < 4; w++) part(.32, .34, 1.34, -1.3 + w * .6, 1.2, [1.9, .95, .38]);
    part(.07, 1.8, .07, 1.4, 1.5, [.008, .012, .018]);
    part(.22, .22, .22, 1.4, 2.5, [3, 2.2, 1.2]);
    const boat = new T.Mesh(kit.own(mergeGeometries(parts)), hullMaterial);
    parts.forEach(g => g.dispose());
    boat.name = 'ferry lights';
    const along = V(Math.cos(angle), 0, -Math.sin(angle)), back = V(-Math.sin(angle), 0, -Math.cos(angle));
    const way = i ? -1 : 1, run = length * .7;
    boat.rotation.y = angle + (way > 0 ? 0 : Math.PI);
    const sail = () => {
      const s = ((time.value * (.9 - i * .3) + run * (start + .5)) % run) - run / 2;
      boat.position.set(cx, waterY, cz).addScaledVector(along, s * way).addScaledVector(back, -11 - i * 5);
      boat.updateMatrixWorld();
    };
    boat.onBeforeRender = sail;
    boat.frustumCulled = false;
    boat.raycast = () => {};
    group.add(boat);
    sail();
  });
}
