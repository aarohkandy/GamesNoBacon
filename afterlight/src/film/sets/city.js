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
const AIR = `uniform vec3 fogColor; uniform float base, haze;
  vec3 air(){ return fogColor * mix(3.6, 1.45, smoothstep(.01, .16, dot(fogColor, vec3(.3,.6,.1)))); }`;

/** smoke: [arc, place along it -.5..5] of the working chimney. ferries: [arc, start -.5..5] each.
 * haze: lighter air where the houses meet the water. Returns reflect(water), which lays each column
 * of lit windows into that set's water as a broken warm streak. */
export function createCity(kit, group, { waterY, arcs, fog, time, seed = 5, smoke: stack = [0, .09], ferries = [[0, -.1], [1, .2]], haze = 0 }) {
  const r = rng(seed);
  const uniforms = { fogColor: { value: fog.color }, base: { value: waterY }, haze: { value: haze }, time };
  // Lit window columns along each shore: one texture line per row of houses.
  const BINS = 256, columns = new Float32Array(arcs.length * 3 * BINS * 3), span = arcs.map(a => a[2] + 24);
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
            const bin = (p.clone().sub(centre).dot(along) / span[arc] + .5) * BINS, wideBins = .5 * BINS / span[arc];
            for (let b = Math.max(0, Math.floor(bin - wideBins * 3)); b < Math.min(BINS, bin + wideBins * 3); b++) {
              const k = Math.exp(-(((b + .5 - bin) / wideBins) ** 2)) * power;
              for (let c = 0; c < 3; c++) columns[((arc * 3 + row) * BINS + b) * 3 + c] += tone[c] * k;
            }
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
        c = mix(c, sky * 1.5, (1. - smoothstep(0., 2.8, wPos.y - base)) * haze);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })));
  solid.forEach(g => g.dispose());
  walls.name = 'city';
  // By day the fog takes the houses, so their windows (which take none) go out with them.
  walls.onBeforeRender = () => {
    const { r, g, b } = fog.color;
    kit.materials.farLight.visible = hullMaterial.visible = r * .3 + g * .6 + b * .1 < .1;
  };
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

  return {
    /** @param {T.Mesh} water the set's water from createWater, at waterY, before its first frame */
    reflect(water) {
      const material = /** @type {T.ShaderMaterial} */ (water.material);
      const data = new Uint8Array(arcs.length * 3 * BINS * 4);
      for (let i = 0; i < data.length / 4; i++) for (let c = 0; c < 3; c++) data[i * 4 + c] = Math.min(255, columns[i * 3 + c] * 85);
      const map = kit.own(new T.DataTexture(data, BINS, arcs.length * 3));
      map.magFilter = map.minFilter = T.LinearFilter;
      map.needsUpdate = true;
      Object.assign(material.uniforms, {
        cityColumns: { value: map }, citySpan: { value: span },
        cityShore: { value: arcs.map(([cx, cz, , angle]) => new T.Vector4(cx, cz, Math.cos(angle), -Math.sin(angle))) },
      });
      material.fragmentShader = material.fragmentShader
        .replace('void main(){\n        vec2 p = wPos.xz;', `uniform sampler2D cityColumns;
      uniform vec4 cityShore[${arcs.length}]; uniform float citySpan[${arcs.length}];
      void main(){
        vec2 p = wPos.xz;`)
        .replace('float f = 1. - exp(', `vec3 town = vec3(0.);
        {
          vec2 dir = -view.xz; float flatLength = max(length(dir), 1e-4); dir /= flatLength;
          float rise = view.y / flatLength, best = 1e5; int hit = -1;
          for (int i = 0; i < ${arcs.length}; i++) {
            vec2 along = cityShore[i].zw, back = vec2(along.y, -along.x), rel = p - cityShore[i].xy;
            float facing = dot(dir, back);
            if (facing < .25) continue;
            float t = (-.5 - dot(rel, back)) / facing;
            if (t <= 0. || t >= best || abs(dot(rel + dir * t, along)) > citySpan[i] * .5) continue;
            best = t; hit = i;
          }
          if (hit >= 0) {
            vec2 along = cityShore[hit].zw, back = vec2(along.y, -along.x), rel = p - cityShore[hit].xy;
            for (int row = 0; row < 3; row++) {
              float t = best + float(row) * 15. / dot(dir, back);
              float s = dot(rel + dir * t, along) + slope.x * min(t, 40.) * .22;
              // rise * t: how high above the water is the thing mirrored here; the ripples draw it out
              town += texture(cityColumns, vec2(s / citySpan[hit] + .5, (float(hit * 3 + row) + .5) / ${arcs.length * 3}.)).rgb
                * exp(-max(rise * t - 3., 0.) / 7.);
            }
            float ripple = vnoise(vec2(dot(p, vec2(-dir.y, dir.x)) * .8, dot(p, dir) * .42 - wetTime * .5));
            town *= .34 * mix(.12, 1.6, smoothstep(.34, .7, ripple));
            color = mix(color, fogColor * 2.6, exp(-best / 9.) * .55);
          }
        }
        float f = 1. - exp(`)
        .replace('gl_FragColor = vec4(mix(color, fogColor, f), 1.);', 'gl_FragColor = vec4(mix(color, fogColor, f) + town * (1. - f * .6), 1.);');
      if (!material.fragmentShader.includes('town * (1. - f * .6)') || !material.fragmentShader.includes('uniform vec4 cityShore')) throw new Error('city: the water shader has changed');
    },
  };
}
