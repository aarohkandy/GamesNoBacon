// The port across the water: real street fronts (Poly Haven's modular facades, baked flat into
// assets/textures/city-*.jpg) on blocks with slate roofs and chimneys, climbing a hill at the back.
// Lit windows are rooms with a floor, a back wall and a lamp, so they move as the camera moves.
// Haze takes each row further away. One instanced draw for every building; the sea's mirror
// renders them too, so they stand in the water.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from './lib.js';

const V = (x, y, z) => new T.Vector3(x, y, z);
const UP = V(0, 1, 0);
// floors of each atlas cell, in the order the bake lays them out (4 across, 2 down)
export const FLOORS = [4, 3, 3, 4, 3, 4, 4, 3];
const TONES = [[1, .62, .3], [1, .74, .46], [1, .55, .22], [.93, .8, .56]];

// One block: walls (part 0), two roof slopes and gables (1), two chimneys (2). Unit size, base at y 0.
function block() {
  const parts = [];
  const tag = (g, part) => {
    g.setAttribute('part', new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(part), 1));
    g.deleteAttribute('uv');
    parts.push(g.index ? g.toNonIndexed() : g);
  };
  for (const [ry, z] of [[0, .5], [Math.PI, .5], [Math.PI / 2, .5], [-Math.PI / 2, .5]])
    tag(new T.PlaneGeometry(1, 1).translate(0, .5, z).rotateY(ry), 0);
  // roof: y in units of its own height, above the walls (the shader lifts it)
  const slope = (s) => {
    const g = new T.BufferGeometry();
    const a = [-.52, 0, .54 * s], b = [.52, 0, .54 * s], c = [.52, 1, 0], d = [-.52, 1, 0];
    const tri = s > 0 ? [a, b, c, a, c, d] : [b, a, d, b, d, c];
    g.setAttribute('position', new T.Float32BufferAttribute(tri.flat(), 3));
    g.computeVertexNormals();
    return g;
  };
  tag(slope(1), 1);
  tag(slope(-1), 1);
  for (const s of [1, -1]) {
    const g = new T.BufferGeometry();
    const tri = [[.5 * s, 0, .5 * s], [.5 * s, 0, -.5 * s], [.5 * s, 1, 0]];
    g.setAttribute('position', new T.Float32BufferAttribute(tri.flat(), 3));
    g.computeVertexNormals();
    tag(g, 3); // gable end: brick
  }
  for (const x of [-.3, .26]) tag(new T.BoxGeometry(.07, .8, .12).translate(x, .85, -.12), 2);
  return mergeGeometries(parts);
}

const HASH = `float h13(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }`;

/** arcs: [x, z, length, angle, rows] each a shore facing +Z before turning by angle.
 * smoke: [arc, place along it -.5..5] of the working chimney. ferries: [arc, start -.5..5] each.
 * haze: lighter air where the houses meet the water. hill: index of the arc whose back rows climb.
 * plain: soft fronts in heavier haze (the quay, where the crisp ones read as a toy model).
 * Returns reflect(water) for sets whose water has no mirror. */
export function createCity(kit, group, { waterY, arcs, fog, time, seed = 5, smoke: stack = [0, .09], ferries = [[0, -.1], [1, .2]], haze = 0, hill = 0, plain = false }) {
  const r = rng(seed);
  const BINS = 256, columns = new Float32Array(arcs.length * 3 * BINS * 3), span = arcs.map(a => a[2] + 24);
  const atlas = kit.map('city-colour', true), mask = kit.map('city-mask');
  atlas.wrapS = atlas.wrapT = mask.wrapS = mask.wrapT = T.ClampToEdgeWrapping;

  const inst = [];   // x y z angle | w h d cell | seed row lit
  const solid = [];  // cranes, towers, the hill itself: shapes in the haze
  const add = (geometry, far, at, angle = 0, turn = null) => {
    if (turn) geometry.applyQuaternion(turn); else geometry.rotateY(angle);
    geometry.translate(at.x, at.y, at.z);
    geometry.setAttribute('far', new T.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count).fill(far), 1));
    solid.push(geometry.index ? geometry.toNonIndexed() : geometry);
  };
  const strut = (a, b, radius, far) => {
    const way = b.clone().sub(a);
    add(new T.CylinderGeometry(radius, radius, way.length(), 5), far, a.clone().addScaledVector(way, .5), 0,
      new T.Quaternion().setFromUnitVectors(UP, way.normalize()));
  };
  /** @type {any} */
  let chimney = null;

  arcs.forEach(([cx, cz, length, angle, rows = 2], arc) => {
    const along = V(Math.cos(angle), 0, -Math.sin(angle)), back = V(-Math.sin(angle), 0, -Math.cos(angle));
    const centre = V(cx, waterY, cz);
    const spot = (s, deep) => centre.clone().addScaledVector(along, s).addScaledVector(back, deep);
    const climbs = arc === hill;
    for (let row = 0; row < rows + (climbs ? 3 : 0); row++) {
      // the hill: each row behind stands higher on the slope
      const lift = climbs && row >= 2 ? (row - 1) * 6.5 : row * .6;
      for (let s = -length / 2 - row * 4; s < length / 2 + row * 4;) {
        const w = 7 + r() * 7, d = 6 + r() * 2;
        let cell = Math.floor(r() * 8);
        if (row === 0 && r() < .5) cell = [3, 4, 5, 7][Math.floor(r() * 4)]; // warehouses on the waterfront
        const tall = (FLOORS[cell] * 3 + .6) * (row === 0 ? .72 + r() * .2 : .66 + r() * .22);
        const at = spot(s + w / 2, row * 13 + r() * 3 + (climbs && row > 2 ? (row - 2) * 6 : 0));
        const lit = r() < .14 ? .6 : .1 + r() * .2;
        inst.push([at.x, waterY + .5 + lift, at.z, angle + (r() - .5) * .08, w, tall, d, cell, r() * 997, row, lit]);
        if (lift > 1) add(new T.BoxGeometry(w + 1.5, lift, d), Math.min(1, row / 4), at.clone().setY(waterY + lift / 2), angle);
        if (row < 3) {
          const tone = TONES[Math.floor(r() * TONES.length)];
          const power = (.3 + r() * 1.4) * [1, .7, .5][row];
          const bin = (at.clone().sub(centre).dot(along) / span[arc] + .5) * BINS, wide = 1.4 * BINS / span[arc];
          for (let b = Math.max(0, Math.floor(bin - wide * 3)); b < Math.min(BINS, bin + wide * 3); b++) {
            const k = Math.exp(-(((b + .5 - bin) / wide) ** 2)) * power;
            for (let c = 0; c < 3; c++) columns[((arc * 3 + row) * BINS + b) * 3 + c] += tone[c] * k;
          }
        }
        // a church, a yard crane: what tells one stretch of shore from another
        const extra = r();
        if (row === 1 && extra < .07) {
          add(new T.BoxGeometry(2.6, 8, 2.6), .35, at.clone().setY(waterY + lift + tall + 2), angle);
          add(new T.CylinderGeometry(.01, 1.8, 8, 4).rotateY(Math.PI / 4), .35, at.clone().setY(waterY + lift + tall + 10), angle);
        } else if (row === 1 && extra < .14) {
          const head = at.clone().setY(waterY + lift + tall + 7), jib = head.clone().addScaledVector(along, w * .9).setY(head.y + 2);
          strut(at.clone().setY(waterY + lift + tall), head, .25, .35);
          strut(head.clone().addScaledVector(along, -2.4), jib, .16, .35);
          strut(jib, jib.clone().setY(head.y - 3), .04, .35);
        }
        s += w + (r() < .14 ? 2.5 + r() * 3 : .05);
      }
    }
    if (arc === stack[0]) {
      const foot = spot(length * stack[1], 9);
      add(new T.CylinderGeometry(.7, 1.1, 24, 10), .25, foot.clone().setY(waterY + 12));
      add(new T.CylinderGeometry(.9, .9, .6, 10), .25, foot.clone().setY(waterY + 24));
      chimney = { top: foot.clone().setY(waterY + 24.5), wind: along.clone() };
    }
    // the quay wall the houses stand on
    add(new T.BoxGeometry(length + 6, 1.4, 2.5), 0, spot(0, -3.6).setY(waterY), angle);
  });

  const geometry = kit.own(new T.InstancedBufferGeometry());
  const base = block();
  for (const [name, attr] of Object.entries(base.attributes)) geometry.setAttribute(name, attr);
  geometry.instanceCount = inst.length;
  const pack = (offset, size) => new T.InstancedBufferAttribute(
    Float32Array.from(inst.flatMap(i => Array.from({ length: size }, (_, k) => i[offset + k] ?? 0))), size);
  geometry.setAttribute('at', pack(0, 4));
  geometry.setAttribute('box', pack(4, 4));
  geometry.setAttribute('who', pack(8, 3));

  const night = { value: 1 }, power = { value: 1 };
  const uniforms = {
    fogColor: { value: fog.color }, base: { value: waterY }, haze: { value: haze }, night,
    atlas: { value: atlas }, maskMap: { value: mask }, power,
  };
  const AIR = `uniform vec3 fogColor; uniform float base, haze, night;
    vec3 air(){ return fogColor * mix(3.1, 1.45, smoothstep(.01, .16, dot(fogColor, vec3(.3,.6,.1)))); }
    vec3 hazed(vec3 c, vec3 w){
      float dist = distance(cameraPosition.xz, w.xz);
      float far = 1. - exp(-max(dist - 25., 0.) / 210.);
      float low = (1. - smoothstep(0., 7., w.y - base)) * smoothstep(20., 90., dist);
      // by day the air is thinner, or every front turns to one pale sheet
      c = mix(c, air(), clamp(${plain ? 'far + low * (.22 + haze * .5)' : 'far * mix(.6, 1., night) + low * (mix(.1, .22, night) + haze * .5)'}, 0., .95));
      return c;
    }`;
  const material = kit.own(new T.ShaderMaterial({
    name: 'city', uniforms,
    vertexShader: `attribute float part; attribute vec4 at, box; attribute vec3 who;
      varying vec3 wPos, lPos, wNormal, eyeL; varying float vPart; varying vec3 vBox; varying vec3 vWho; varying vec2 face;
      void main(){
        vPart = part; vWho = who; vBox = box.xyz;
        float c = cos(at.w), s = sin(at.w);
        mat3 turn = mat3(c, 0., -s, 0., 1., 0., s, 0., c);
        // one in three has a flat roof behind a parapet; the rest pitch as they please
        float roof = ${plain ? '1.3 + fract(who.x * .37) * 1.9' : 'fract(who.x * .617) < .32 ? .18 + fract(who.x * .91) * .3 : 1. + fract(who.x * .37) * 2.6'};
        vec3 p = position;
        if (part < .5) p *= box.xyz;
        else p = vec3(p.x * box.x, box.y + p.y * roof, p.z * box.z);
        lPos = p;
        wPos = at.xyz + turn * p;
        wNormal = turn * normal;
        face = vec2(box.w, abs(normal.x) > .5 ? box.z : box.x);
        eyeL = transpose(turn) * (cameraPosition - at.xyz);
        gl_Position = projectionMatrix * viewMatrix * vec4(wPos, 1.);
      }`,
    fragmentShader: `${AIR} ${HASH}
      uniform sampler2D atlas, maskMap; uniform float power;
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(h13(vec3(i, 1.)), h13(vec3(i + vec2(1., 0.), 1.)), f.x), mix(h13(vec3(i + vec2(0., 1.), 1.)), h13(vec3(i + 1., 1.)), f.x), f.y); }
      varying vec3 wPos, lPos, wNormal, eyeL; varying float vPart; varying vec3 vBox; varying vec3 vWho; varying vec2 face;
      void main(){
        vec3 n = normalize(wNormal);
        float moon = .55 + .45 * max(dot(n, normalize(vec3(-.45, .7, .55))), 0.);
        vec3 sky = air();
        // street lamps: a warm pool low on the wall, a different one for every house
        float lamp = step(.45, fract(vWho.x * .71)) * exp(-max(lPos.y - 2.2, 0.) * .5)
          * exp(-pow((lPos.x + lPos.z - (fract(vWho.x * .13) - .5) * vBox.x) * .45, 2.));
        float side = max(dot(n, normalize(vec3(.75, .45, .5))), 0.);
        vec3 light = ${plain ? 'sky * moon * 1.5' : 'sky * mix(.45 + 1.3 * side, moon * 1.5, night)'} + vec3(1., .62, .3) * lamp * 1.3 * night + (1. - night) * vec3(${plain ? '.55' : '.2 + .6 * side'});
        vec3 c;
        if (vPart < .5) {
          // metres along the wall, from its left corner
          float u = abs(lPos.z) < vBox.z * .4999 ? lPos.z * sign(-lPos.x) + vBox.z * .5 : lPos.x * sign(lPos.z) + vBox.x * .5;
          float v = lPos.y;
          float floors = face.x < .5 ? 4. : face.x < 2.5 ? 3. : face.x < 3.5 ? 4. : face.x < 4.5 ? 3. : face.x < 6.5 ? 4. : 3.;
          float high = floors * 3. + .6;
          // shorter blocks lose whole floors from the middle, never the cornice
          float vv = v > vBox.y - .9 ? high - (vBox.y - v) : v;
          vec2 cell = vec2(mod(face.x, 4.), floor(face.x / 4.));
          vec2 local = vec2(fract(u / 12. + fract(vWho.x * .29)), clamp(vv / 12.8, .002, high / 12.8 - .002));
          vec2 uv = vec2((cell.x + clamp(local.x, .002, .998)) / 4., (1. - cell.y + local.y) / 2.);
          vec2 cont = vec2(u / 48., vv / 25.6);
          vec3 wall = textureGrad(atlas, uv, dFdx(cont), dFdy(cont)).rgb;
          float glass = textureGrad(maskMap, uv, dFdx(cont), dFdy(cont)).r;
          wall *= mix(vec3(1.), vec3(.62, .66, .72) + .5 * fract(vWho.x * vec3(.173, .311, .533)), .55);
          ${plain ? '' : `// no two fronts the same stuff: brick, ochre wash, soot, lime, green paint
          float stuff = fract(vWho.x * .7137 + .3);
          wall *= stuff < .28 ? vec3(1.2, .66, .5) : stuff < .48 ? vec3(1.1, .86, .52) : stuff < .68 ? vec3(.46, .46, .49)
            : stuff < .82 ? vec3(1.25, 1.18, 1.02) : vec3(.62, .76, .68);
          // rain runs down from the cornice and the sills, plaster patches, damp
          float run = vn(vec2(u * 1.9 + vWho.x, v * .16)) * .65 + vn(vec2(u * 5.3, v * .5 + vWho.x)) * .35;
          wall *= 1. - .6 * smoothstep(.48, .82, run) * (.35 + .65 * smoothstep(0., vBox.y, v));
          wall *= .68 + .6 * vn(vec2(u * .27 + vWho.x * 3., v * .33));
          // the flood's mark: black green up to the tide, a rim of salt above it
          float tide = v - .9 - .5 * vn(vec2(u * .8, vWho.x));
          wall *= mix(vec3(.2, .27, .22), vec3(1.), smoothstep(-.05, .12, tide));
          wall += vec3(.05, .052, .045) * smoothstep(.34, .1, tide) * smoothstep(.02, .12, tide) * vn(vec2(u * 7., v * 9.));`}
          wall *= .55 + .45 * smoothstep(0., 2.5, v);
          c = wall * light * .9;
          if (glass > .2) {
            float bay = floor(u / 3. + fract(vWho.x * .29) * 4.), storey = floor(vv / 3.);
            float pick = h13(vec3(bay, storey + 7. * floor(face.y), vWho.x));
            vec3 glassC = sky * (.35 + .9 * pow(1. - abs(dot(normalize(cameraPosition - wPos), n)), 3.)) + vec3(.004, .006, .008);
            ${plain ? '' : `// each window its own: a dirty pane, a drawn blind, boards nailed over, a black hole
            float kind = h13(vec3(bay + 17., storey, vWho.x * 3.));
            vec2 pane = vec2(fract(u / 3. + fract(vWho.x * .29) * 4.), fract(vv / 3.));
            glassC *= .12 + 1.15 * h13(vec3(storey, bay, vWho.x + 9.));
            if (kind < .22) glassC = vec3(.075, .048, .028) * light * (.45 + .8 * step(.16, fract(pane.y * 5. + .18 * pane.x))) * (.6 + vn(pane * vec2(3., 30.)));
            else if (kind < .4) glassC = mix(glassC, vec3(.2, .18, .13) * light, step(.3 + .5 * h13(vec3(kind, bay, 2.)), pane.y));
            else if (kind < .55) glassC = vec3(.004, .005, .007);`}
            if (pick < vWho.z && night > .5) {
              // a room 3 m square and 3 m deep behind this bay
              vec3 t = vec3(cross(vec3(0., 1., 0.), n));
              vec3 view = normalize(wPos - cameraPosition);
              vec3 rd = vec3(dot(view, t), view.y, max(-dot(view, n), .08));
              vec3 ro = vec3(mod(u + fract(vWho.x * .29) * 12., 3.) - 1.5, mod(vv, 3.) - 1.6, 0.);
              vec3 hit = (sign(rd) * vec3(1.5, 1.5, 1.5) - ro) / (rd + 1e-4);
              hit.z = (3. - ro.z) / rd.z;
              float k = min(min(hit.x, hit.y), hit.z);
              vec3 q = ro + rd * k;
              vec3 tone = pick < vWho.z * .25 ? vec3(1., .74, .46) : pick < vWho.z * .7 ? vec3(1., .57, .25) : vec3(.95, .8, .55);
              vec3 lampAt = vec3((h13(vec3(vWho.x, bay, storey)) - .5) * 2., .5, 1.8);
              float lit = .06 + 1. / (1. + 1.4 * dot(q - lampAt, q - lampAt));
              float surf = k == hit.y ? (rd.y < 0. ? .35 : .8) : k == hit.x ? .55 : .75;
              // furniture and a figure or two against the back wall
              if (k == hit.z && q.y < -.5 + .5 * step(.6, h13(floor(vec3(q.x * 1.3, 1., pick * 90.))))) surf = .18;
              vec3 room = tone * surf * lit * (2.2 + 4.5 * h13(vec3(pick, bay, 3.)));
              // curtains
              float open = h13(vec3(storey, bay, vWho.x + 4.)) * 1.3 + .25;
              if (abs(ro.x) > open) room = tone * .1 * (1. + .4 * sin(ro.x * 26.));
              glassC = room * power + glassC * .25;
            }
            c = mix(c, glassC, smoothstep(.2, .7, glass));
          }
        } else if (vPart < 1.5) {
          // slate in courses, wet enough to take the sky
          float course = fract(lPos.y * 3.2), tile = fract(lPos.x * 2.1 + step(.5, fract(lPos.y * 1.6)) * .5);
          float slate = .75 + .5 * h13(floor(vec3(lPos.x * 2.1 + step(.5, fract(lPos.y * 1.6)) * .5, lPos.y * 3.2, vWho.x)));
          slate *= .7 + .3 * smoothstep(0., .25, course) * smoothstep(0., .08, tile);
          c = vec3(.04, .045, .055) * slate * light + sky * .22 * max(n.y, 0.) * slate;
        } else {
          c = vec3(.09, .05, .035) * (.8 + .4 * h13(floor(lPos * 4.))) * light;
        }
        gl_FragColor = vec4(hazed(c, wPos), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const houses = new T.Mesh(geometry, material);
  houses.name = 'city';
  houses.frustumCulled = false;
  houses.raycast = () => {};
  houses.onBeforeRender = () => {
    const { r: red, g, b } = fog.color;
    night.value = red * .3 + g * .6 + b * .1 < .1 ? 1 : 0;
    hullMaterial.visible = night.value > 0;
  };
  group.add(houses);

  const walls = new T.Mesh(kit.own(mergeGeometries(solid.map(g => (g.deleteAttribute('uv'), g)))), kit.own(new T.ShaderMaterial({
    name: 'city-iron', uniforms,
    vertexShader: `attribute float far; varying float vFar; varying vec3 wPos;
      void main(){ vFar = far; wPos = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(wPos,1.); }`,
    fragmentShader: `${AIR} varying float vFar; varying vec3 wPos;
      void main(){
        vec3 c = mix(fogColor * .7, air(), vFar * .55);
        gl_FragColor = vec4(hazed(c, wPos), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })));
  solid.forEach(g => g.dispose());
  walls.name = 'city-iron';
  walls.raycast = () => {};
  group.add(walls);

  if (chimney) {
    const quad = new T.PlaneGeometry(), smoke = new T.InstancedBufferGeometry();
    smoke.index = quad.index;
    smoke.setAttribute('position', quad.attributes.position);
    smoke.setAttribute('uv', quad.attributes.uv);
    smoke.instanceCount = 26;
    smoke.setAttribute('seed', new T.InstancedBufferAttribute(Float32Array.from({ length: 26 }, (_, i) => i / 26), 1));
    const puffs = new T.Mesh(kit.own(smoke), kit.own(new T.ShaderMaterial({
      name: 'smoke', transparent: true, depthWrite: false,
      uniforms: { ...uniforms, time, top: { value: chimney.top }, wind: { value: chimney.wind } },
      vertexShader: `attribute float seed; uniform float time; uniform vec3 top, wind; varying vec2 st; varying float fade, k;
        void main(){
          k = fract(seed + time * .022);
          vec3 c = top + wind * (k * k * 22. + sin(seed * 40. + time * .3) * k) + vec3(0., k * 12., 0.);
          vec4 eye = viewMatrix * modelMatrix * vec4(c, 1.);
          eye.xy += position.xy * (2. + k * 9.);
          st = uv * 2. - 1.;
          fade = smoothstep(0., .03, k) * (1. - k);
          gl_Position = projectionMatrix * eye;
        }`,
      fragmentShader: `${AIR} varying vec2 st; varying float fade, k;
        void main(){
          float puff = 1. - smoothstep(.2, 1., length(st + .18 * sin(st.yx * 5. + k * 30.)));
          gl_FragColor = vec4(air() * (1.3 - .4 * k), puff * fade * .45);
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
    for (let w = 0; w < 4; w++) part(.32, .34, 1.34, -1.3 + w * .6, 1.2, [1.6, .9, .42]);
    part(.07, 1.8, .07, 1.4, 1.5, [.008, .012, .018]);
    part(.16, .16, .16, 1.4, 2.5, [2.4, 1.8, 1.1]);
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
    /** How bright the lit rooms are; 0 = the whole city dark. */
    lights(level) { power.value = level; },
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
            town *= .52 * mix(.12, 1.6, smoothstep(.34, .7, ripple));
            color = mix(color, fogColor * 2.6, exp(-best / 9.) * .55);
          }
        }
        float f = 1. - exp(`)
        .replace('gl_FragColor = vec4(mix(color, fogColor, f), 1.);', 'gl_FragColor = vec4(mix(color, fogColor, f) + town * (1. - f * .6), 1.);');
      if (!material.fragmentShader.includes('town * (1. - f * .6)') || !material.fragmentShader.includes('uniform vec4 cityShore')) throw new Error('city: the water shader has changed');
    },
  };
}
