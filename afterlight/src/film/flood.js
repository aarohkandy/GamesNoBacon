// The water the player sent, seen. After "Send the water through the market" and before the ending's first line:
// her hand lets go of the lever, the quarter's lamps go out street by street under the tower window, the water comes
// under the market gate, and one blue apron is left floating. No words, no controls, nobody dying.
// prepare() builds and compiles all of it while the choice stands on screen; play() only moves what is there.
// film.js draws through draw(); finish() puts every set back as it was.
import * as T from 'three';
import { ready, nextFrame } from './ready.js';
import { holdLamps } from './facelight.js';
import { handPlace } from './acts.js';

const TOWER = 2.8, WINDOW = 6.6, BELL = 9, WIDE = 10.5, MARKET = 11.7, END = 14.6;
const HOLD = 8, CAP = 34; // seconds of unpaused wall clock: after that the story goes on whatever happened
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const smooth = (a, b, x) => T.MathUtils.smoothstep(x, a, b);
const lerp = T.MathUtils.lerp;
const GONE = new Error('the story went on first'); // chosen before it was ready: nothing to report
const seeded = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;

// ---------- the tower: the quarter's lamps, seen from the window ----------
function towerPart(set) {
  const found = [];
  set.data.group.traverse(o => { if (o.isPoints && /^street (lamps|reflections)$/.test(o.material.name)) found.push(o); });
  if (found.length !== 2 || !set.hand) throw new Error('flood: the tower has changed');
  let levers = null;
  set.data.group.traverse(o => { if (o.name === 'prop' && o.position.distanceTo(V(.24, .781, -.55)) < .02) levers = o; });
  if (!levers) throw new Error('flood: no levers');
  const uOut = {value:0};
  // the quarter's own streets, thick enough to read as rows from up here
  const r = seeded(91), spots = [], tints = [], seeds = [], sizes = [];
  const WATER = -12;
  for (let row = 0; row < 6; row++) { // evenly spaced as the window sees them: equal steps of one over the distance
    const z = -1 / (1 / 68 + (row + .5) / 6 * (1 / 20 - 1 / 68));
    for (let x = -17; x < 14; x += 1.5 + r() * .9) {
      spots.push(x, WATER + 2.5 + r() * .5, z + (r() - .5) * .8 + Math.sin(x * .2) * .5);
      const g = .7 + r() * .8, pale = r() < .15;
      tints.push(g, (pale ? .8 : .5) * g, (pale ? .5 : .15) * g);
      seeds.push(r());
      sizes.push(.7 + r() * .6);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(spots, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(tints, 3));
  geometry.setAttribute('seed', new T.Float32BufferAttribute(seeds, 1));
  geometry.setAttribute('size', new T.Float32BufferAttribute(sizes, 1));
  const swaps = [], added = [];
  for (const points of found) {
    const was = points.material, line = 'float lit = wake(d / 2.6, seed);';
    if (!was.vertexShader.includes(line)) throw new Error('flood: the street lamps’ shader has changed');
    const material = new T.ShaderMaterial({
      name:was.name + ' going out', uniforms:{...was.uniforms, uOut}, defines:{...was.defines}, fragmentShader:was.fragmentShader,
      vertexColors:true, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
      vertexShader:'uniform float uOut;\n' + was.vertexShader.replace(line, `${line}
        if (p.x > -18. && p.x < 15. && p.z > -68. && p.z < -20.) {
          float row = floor((-1. / p.z - 1. / 68.) / (1. / 20. - 1. / 68.) * 6.);
          float since = uOut - row - seed * .35;
          lit = max(lit, .75) * (since < 0. ? 1. : since < .5 ? step(.5, fract(since * 6.)) : 0.);
        }`),
    });
    swaps.push([points, was, material]);
    const mine = new T.Points(geometry, material);
    mine.onBeforeRender = points.onBeforeRender;
    mine.frustumCulled = false;
    mine.renderOrder = 2;
    mine.raycast = () => {};
    mine.visible = false;
    points.parent.add(mine);
    added.push(mine);
  }
  return {set, levers, uOut, swaps, added};
}

// ---------- the market: the water and what it lifts ----------
const NOISE = `
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + 1.), f.x), f.y); }`;

function waterMesh(set, lamps) {
  const mirror = set.data.mirrors?.[0];
  if (!mirror || !set.data.fog) throw new Error('flood: the market has changed');
  const uniforms = {
    ...mirror.uniforms, lampPos:{value:lamps.pos}, lampCol:{value:lamps.col.map(c => c.clone())},
    fogColor:{value:set.data.fog.color}, fogDensity:{value:set.data.fog.density},
    time:{value:0}, front:{value:-9}, level:{value:0}, crest:{value:0}, moon:{value:0},
  };
  const material = new T.ShaderMaterial({
    name:'the sent water', uniforms, transparent:true, depthWrite:true,
    vertexShader:`uniform float time, front, level, crest; varying vec3 wPos; varying float behind;
      ${NOISE}
      void main(){
        vec3 p = (modelMatrix * vec4(position, 1.)).xyz;
        float d = front + (n2(vec2(p.x * 1.4, time * 1.3)) - .5) * 1.1 - p.z + (n2(vec2(p.x * 5., time * 3.)) - .5) * .3;
        float up = smoothstep(-.02, .6, d), bore = (d - .28) / .24;
        p.y = .012 + up * level + exp(-bore * bore) * crest * (.7 + .6 * n2(vec2(p.x * 2.1, p.z * 2. - time * 5.)))
          + (n2(p.xz * 2.1 + vec2(0., -time * 2.4)) - .5) * .07 * up;
        behind = d; wPos = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader:`uniform float time, level, crest, moon, fogDensity; uniform vec3 fogColor, lampPos[8], lampCol[8];
      uniform sampler2D mirrorMap; uniform mat4 mirrorVP; varying vec3 wPos; varying float behind;
      ${NOISE}
      float wave(vec2 p){ return n2(p * 1.7 + vec2(time * .2, -time * 1.5)) * .6 + n2(p * 4.3 - vec2(time * .5, time * 1.9)) * .28
        + n2(p * 11. + vec2(-time, time * .6)) * .12; }
      void main(){
        if (behind < 0.) discard;
        vec2 p = wPos.xz;
        float w = wave(p), e = .05;
        vec2 slope = vec2(wave(p + vec2(e, 0.)) - w, wave(p + vec2(0., e)) - w) / e * (.045 + crest * .5);
        vec3 N = normalize(vec3(-slope.x, 1., -slope.y));
        vec3 view = normalize(cameraPosition - wPos);
        float fres = .06 + .94 * pow(1. - clamp(dot(N, view), 0., 1.), 3.);
        vec4 m = mirrorVP * vec4(wPos, 1.);
        vec2 uv = m.xy / m.w + slope * vec2(.09, .13);
        vec3 seen = textureLod(mirrorMap, uv, .6).rgb * .6 + textureLod(mirrorMap, uv + vec2(0., .02), 2.).rgb * .4;
        vec3 color = vec3(.0035, .011, .014) + seen * fres * 1.2;
        vec3 lit = vec3(.02, .035, .048);
        for (int i = 0; i < 8; i++) {
          vec3 l = lampPos[i] - wPos; float d2 = dot(l, l); vec3 ln = l * inversesqrt(d2);
          color += lampCol[i] * pow(max(dot(N, normalize(view + ln)), 0.), 240.) * 60. / (10. + d2);
          lit += lampCol[i] * max(ln.y, 0.) * .16 / (1. + d2 * .5);
        }
        // the broken white of the front, and the streaks it leaves
        float churn = n2(p * 11. + vec2(0., -time * 5.)) * .55 + n2(p * 29. - vec2(time * 3., time * 7.)) * .45;
        float foam = smoothstep(.55, 0., behind) * smoothstep(.45, .72, churn) * .8 * step(.001, crest)
          + smoothstep(.66, .86, n2(vec2(p.x * 6., p.y * 1.1 - time * 2.6))) * smoothstep(2.8, .3, behind) * .2 * step(.001, crest);
        color = mix(color, lit * 1.5, clamp(foam, 0., 1.));
        // at the end only the sky is left on it
        float shine = max(dot(N, normalize(view + normalize(vec3(-.3, .55, -.8)))), 0.);
        color += vec3(.05, .11, .17) * moon * (pow(shine, 40.) * .9 + fres * .35);
        float f = 1. - exp(-pow(length(cameraPosition - wPos) * fogDensity, 2.));
        gl_FragColor = vec4(mix(color, fogColor, f), .95);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const geometry = new T.PlaneGeometry(13.4, 11, 130, 200).rotateX(-Math.PI / 2).translate(.3, 0, .9);
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'the sent water';
  mesh.renderOrder = 3;
  return {mesh, uniforms};
}

/** A thing of wicker or wood, from the materials the set was built with (their attributes too). */
function piece(material, geometry, tint = 0xffffff) {
  const count = geometry.attributes.position.count, color = new T.Color(tint);
  const colors = new Float32Array(count * 3), pool = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    colors.set([color.r, color.g, color.b], i * 3);
    pool.set([.09, .056, .029, .8], i * 4); // the warmth the set's own things have baked into them
  }
  geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
  geometry.setAttribute('pool', new T.BufferAttribute(pool, 4));
  const mesh = new T.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}
function basket(mats, r, full = true) {
  const own = new T.Group(), q = .2;
  own.add(piece(mats.wicker, new T.LatheGeometry([[0, 0], [q * .72, 0], [q * .92, q * .5], [q, q], [q * .94, q * 1.02], [q * .86, q * .9]].map(([a, b]) => new T.Vector2(a, b)), 16)));
  for (const h of [.25, .55, .8, 1]) own.add(piece(mats.wicker, new T.TorusGeometry(q * (.78 + h * .22), q * .045, 5, 18).rotateX(Math.PI / 2).translate(0, q * h, 0), 0xc9b083));
  for (let i = 0; full && i < 12; i++) {
    const a = r() * 7, d = Math.sqrt(r()) * q * .7;
    own.add(piece(mats.root, new T.IcosahedronGeometry(q * (.2 + r() * .09), 1).scale(1, .82, 1).translate(Math.cos(a) * d, q * (.9 + (1 - d / q) * .3), Math.sin(a) * d), i % 2 ? 0xd8c8b0 : 0xffffff));
  }
  return own;
}
function stool(mats) {
  const own = new T.Group();
  own.add(piece(mats.timber, new T.CylinderGeometry(.19, .18, .05, 20).translate(0, .45, 0)));
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + .6;
    own.add(piece(mats.timber, new T.CylinderGeometry(.022, .026, .46, 8).rotateZ(Math.cos(a) * .17).rotateX(-Math.sin(a) * .17).translate(Math.cos(a) * .12, .22, Math.sin(a) * .12)));
  }
  own.add(piece(mats.timber, new T.TorusGeometry(.14, .012, 5, 24).rotateX(Math.PI / 2).translate(0, .16, 0)));
  return own;
}
function apron() {
  const canvas = Object.assign(document.createElement('canvas'), {width:384, height:512});
  const g = canvas.getContext('2d'), r = seeded(17);
  const path = () => { // a bib, a waist, a skirt that spreads
    g.beginPath();
    g.moveTo(132, 24); g.lineTo(252, 24); g.lineTo(268, 170); g.lineTo(330, 190);
    g.bezierCurveTo(352, 300, 366, 400, 356, 488); g.bezierCurveTo(250, 508, 140, 476, 30, 494);
    g.bezierCurveTo(22, 390, 40, 280, 54, 190); g.lineTo(116, 170); g.closePath();
  };
  g.lineCap = 'round';
  g.strokeStyle = '#3d618c'; g.lineWidth = 13; // neck loop and ties, trailing
  g.beginPath(); g.moveTo(136, 34); g.bezierCurveTo(60, 8, 30, 90, 96, 128); g.stroke();
  g.beginPath(); g.moveTo(248, 34); g.bezierCurveTo(300, 40, 290, 100, 344, 96); g.stroke();
  g.beginPath(); g.moveTo(60, 196); g.bezierCurveTo(20, 176, 36, 250, 8, 262); g.stroke();
  g.beginPath(); g.moveTo(322, 196); g.bezierCurveTo(376, 214, 340, 262, 378, 300); g.stroke();
  g.fillStyle = '#35577c'; path(); g.fill();
  g.save(); path(); g.clip();
  for (let i = 0; i < 2600; i++) { // the weave, and wet
    g.fillStyle = r() < .5 ? `rgba(8,18,34,${r() * .16})` : `rgba(160,192,226,${r() * .09})`;
    g.fillRect(r() * 384, r() * 512, 2 + r() * 3, 8 + r() * 22);
  }
  for (const [x, a] of [[120, .22], [190, .1], [262, .24]]) { // folds
    g.strokeStyle = `rgba(6,14,28,${a * 1.6})`; g.lineWidth = 20;
    g.beginPath(); g.moveTo(x, 190); g.bezierCurveTo(x - 22, 300, x + 24, 390, x - 8, 500); g.stroke();
  }
  g.restore();
  g.strokeStyle = '#9db7d4'; g.lineWidth = 3; g.setLineDash([11, 8]);
  g.strokeRect(108, 270, 168, 108); // the pocket
  g.beginPath(); g.moveTo(116, 176); g.lineTo(268, 176); g.stroke();
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  const material = new T.MeshStandardMaterial({map, emissiveMap:map, emissive:0xffffff, emissiveIntensity:.08, roughness:.97, envMapIntensity:.08, alphaTest:.5, side:T.DoubleSide});
  const geometry = new T.PlaneGeometry(.72, .96, 26, 34).rotateX(-Math.PI / 2);
  const mesh = new T.Mesh(geometry, material);
  mesh.rotation.y = -.34;
  mesh.renderOrder = 4;
  return {mesh, flat:Float32Array.from(geometry.attributes.position.array)};
}
/** The evacuation bell hung again on a pivot, so that it can swing; the set's merged one is folded away meanwhile. */
function bell(mats) {
  const pivot = new T.Group();
  pivot.position.set(-1.07, 2.66, -3.06);
  const swing = new T.Group();
  swing.add(piece(mats.brass, new T.LatheGeometry([[0, .27], [.07, .25], [.11, .16], [.13, .05], [.19, 0], [.17, -.01]].map(([x, y]) => new T.Vector2(x, y)), 18).translate(0, -.3, 0)));
  swing.add(piece(mats.brass, new T.SphereGeometry(.04, 10, 8).translate(0, -.33, 0)));
  swing.add(piece(mats.rope, new T.CylinderGeometry(.016, .016, 1.06, 6).translate(0, -.82, 0)));
  swing.add(piece(mats.brass, new T.TorusGeometry(.05, .012, 6, 14).translate(0, -1.38, 0)));
  pivot.add(swing);
  pivot.scale.setScalar(1.25);
  return {pivot, swing};
}

/** All the morning needs of a market: made with the set, wherever the story is. */
function marketBase(set) {
  const group = set.data.group, mats = {}, meshes = {};
  for (const o of group.children) if (o.isMesh && o.name) { mats[o.name] ??= o.material; meshes[o.name] ??= o; }
  for (const name of ['wicker', 'root', 'timber', 'brass', 'rope']) if (!mats[name]) throw new Error('flood: the market has no ' + name);
  const lampsIn = [];
  for (const o of group.children) if (o.material?.uniforms?.lampCol) lampsIn.push(o.material.uniforms.lampCol.value);
  return {set, mats, meshes, lampsIn, morning:morningPart(set, mats)};
}
/** And what the water needs besides. */
function marketPart(base) {
  const {set, mats} = base, group = set.data.group;
  const lampAt = group.children.find(o => o.material?.name === 'water')?.material.uniforms;
  if (!lampAt) throw new Error('flood: the market has no sea');
  const water = waterMesh(set, {pos:lampAt.lampPos.value, col:set.data.practicals.slice(0, 8).map(p => new T.Color(p.color).multiplyScalar(p.power))});
  const things = new T.Group();
  things.add(water.mesh);
  const r = seeded(29), floating = [];
  const stand = (object, x, z, draught, tip = 0) => {
    object.position.set(x, 0, z);
    object.rotation.y = r() * 6;
    object.userData = {x, z, draught, tip, turn:object.rotation.y, phase:r() * 6, afloat:0};
    things.add(object);
    floating.push(object);
  };
  for (const [x, z] of [[-1.35, -1.7], [1.15, -2.4], [-.3, -.55], [1.6, -.1], [-1.9, .55], [.65, .7]]) stand(basket(mats, r), x, z, .09);
  for (const [x, z, tip] of [[-.75, -2.25, 1.35], [.8, -1.15, -1.5], [-1.2, .1, 1.45], [1.05, 1.05, 0]]) stand(stool(mats), x, z, .16, tip);
  const ring = bell(mats), cloth = apron();
  cloth.mesh.visible = false;
  things.add(ring.pivot, cloth.mesh);
  things.traverse(o => { o.frustumCulled = false; o.raycast = () => {}; });
  things.visible = false;
  set.scene.add(things);
  return {...base, things, water, floating, ring, cloth};
}

// ---------- the morning after, in the same place: the water gone and its mark left ----------
const MORNING = new Set(['spire-aprons', 'spire-salt']); // the endings that choice leads to
const LINE = `
  varying vec3 w;
  ${NOISE}
  void main(){
    float top = .52 + (n2(vec2(w.x + w.z, w.x - w.z) * 2.5) - .5) * .045;
    if (w.y > top || w.y < .012) discard;
    float silt = smoothstep(top - .06, top - .022, w.y);
    gl_FragColor = vec4(mix(vec3(.003, .004, .004), vec3(.036, .027, .016), silt), mix(.6, .82, silt));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function morningPart(set, mats) {
  const stain = new T.ShaderMaterial({name:'water line', transparent:true, depthWrite:false, side:T.DoubleSide,
    polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-4, fragmentShader:LINE,
    vertexShader:'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }'});
  // the set's own built meshes (named after their material) drawn once more, only below the line
  const bare = /^(cobble|coping|root|leaf|fish|ice|lampGlass|shadeIn)$/, built = [];
  set.data.group.traverse(o => {
    if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !o.matrixAutoUpdate && o.name === o.material.name && !bare.test(o.name)
      && o.material.isMeshStandardMaterial && !o.material.transparent) built.push(o);
  });
  const tide = new T.Group(); // beside the set's own group: its camera blockers are not to see them
  const marks = built.map(o => {
    const mark = new T.Mesh(o.geometry, stain);
    o.updateWorldMatrix(true, false);
    mark.matrixAutoUpdate = false;
    mark.matrix.copy(o.matrixWorld);
    mark.renderOrder = 1;
    mark.raycast = () => {};
    mark.visible = false;
    tide.add(mark);
    return mark;
  });
  // what the water carried and put down again
  const litter = new T.Group(), r = seeded(61);
  const lay = (object, x, y, z, turn, tip) => {
    object.position.set(x, y, z);
    object.rotation.set(0, turn, tip);
    litter.add(object);
  };
  for (const [x, z, turn, tip] of [[-.45, -2.35, .4, 1.6], [1.75, -.75, 2.1, -1.65], [-2.05, .25, 4, 1.7], [.05, .95, 1.2, -1.55], [1.9, -2.15, 5.2, .12]]) {
    lay(basket(mats, r, false), x, Math.abs(tip) > 1 ? .2 : .01, z, turn, tip);
    for (let i = 0; i < 5; i++) {
      lay(piece(mats.root, new T.IcosahedronGeometry(.038 + r() * .016, 1), 0x9a8c74), x + (r() - .5) * .8, .035, z + (r() - .5) * .6, 0, 0);
    }
  }
  for (const [x, z, turn, tip] of [[-.2, -1.05, 3.6, 1.45], [-1.9, -2.3, 1.1, -1.5], [1.55, .55, 5.6, 1.5]]) lay(stool(mats), x, .17, z, turn, tip);
  litter.traverse(o => { o.raycast = () => {}; });
  litter.visible = false;
  // grey light from the whole sky; dark until the morning, and in the count of lamps from the start
  const sun = new T.HemisphereLight(0xc3ced8, 0x655c4e, 0);
  set.scene.add(litter, sun, tide);
  return {marks, litter, sun};
}

// ---------- the sound: a far roar, then only water ----------
function soundOf(ctx) {
  const out = ctx.createGain();
  out.gain.value = 0;
  out.connect(ctx.destination);
  const noise = (seconds, brown) => {
    const buffer = ctx.createBuffer(1, seconds * ctx.sampleRate, ctx.sampleRate), pcm = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < pcm.length; i++) {
      const white = Math.random() * 2 - 1;
      pcm[i] = brown ? (last = (last + .02 * white) / 1.02) * 3.5 : white;
    }
    return buffer;
  };
  const brown = noise(4, true), white = noise(3, false), sources = [];
  const layer = (buffer, type, freq, q = .7) => {
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(out);
    source.start(0, Math.random() * buffer.duration);
    sources.push(source);
    return {filter, gain:gain.gain};
  };
  const roar = layer(brown, 'lowpass', 260), deep = layer(brown, 'bandpass', 64, 1.4), rush = layer(white, 'bandpass', 700, .5),
    body = layer(brown, 'lowpass', 900), spray = layer(white, 'highpass', 3200);
  const to = (param, value) => param.setTargetAtTime(value, ctx.currentTime, .09);
  const rain = layer(white, 'bandpass', 2400, .4);
  let drip = 0;
  return {
    level:v => to(out.gain, v),
    toll() {
      const now = ctx.currentTime;
      for (const [f, loud, long] of [[294, .07, 3.2], [587, .03, 2], [702, .018, 1.4]]) {
        const osc = ctx.createOscillator(), gain = ctx.createGain();
        osc.frequency.value = f;
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(loud, now + .02);
        gain.gain.exponentialRampToValueAtTime(.0001, now + long);
        osc.connect(gain).connect(out);
        osc.start(now);
        osc.stop(now + long + .1);
      }
    },
    at(t) {
      to(rain.gain, .05 * smooth(2.6, 3.6, t) * (1 - smooth(6.6, 7.4, t)));
      const far = smooth(.7, 6.4, t) * (1 - smooth(7.6, 10.4, t)), near = smooth(6.5, 7.2, t) * (1 - smooth(9.4, 11.6, t));
      to(roar.gain, .75 * far); to(deep.gain, 1.6 * far); to(roar.filter.frequency, 180 + 420 * smooth(4, 7, t));
      const lap = .65 + .35 * Math.sin(t * 3.1) * Math.sin(t * 1.3);
      to(rush.gain, .34 * near * lap + .035 * smooth(6.6, 8, t));
      to(spray.gain, .1 * near);
      to(body.gain, smooth(6.6, 8.4, t) * (1 - .6 * smooth(10.8, 12.4, t)) * .42 * lap);
      // single drops and gulps, more of them as the rush dies away
      if (t > 8 && t > drip) {
        drip = t + .09 + Math.random() * (t > MARKET ? .32 : .2);
        const osc = ctx.createOscillator(), gain = ctx.createGain(), now = ctx.currentTime, f = 280 + Math.random() * 620;
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * (1.5 + Math.random()), now + .07);
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(.025 + Math.random() * .06, now + .012);
        gain.gain.exponentialRampToValueAtTime(.0001, now + .11);
        osc.connect(gain).connect(out);
        osc.start(now);
        osc.stop(now + .13);
        osc.onended = () => gain.disconnect();
      }
    },
    stop() {
      to(out.gain, 0);
      for (const source of sources) source.stop(ctx.currentTime + .6);
      setTimeout(() => out.disconnect(), 900);
    },
  };
}

// ---------- the piece ----------
export function createFlooding({renderer, camera, lens, lamps, carryWicks, software, targets, picture}) {
  let made = null, building = null, run = null, held = 0, where, dawn = null;
  // added to a set once, however often its build is abandoned: a second sky light would recompile the place
  const added = new WeakMap(), part = (set, make) => added.get(set) ?? added.set(set, make(set)).get(set);
  const report = {ready:0, worst:0, wait:0, ended:''};
  // the market in two parts: what the morning needs (made as the set loads), and what the water needs besides
  const dry = new WeakMap(), base = set => dry.get(set) ?? dry.set(set, marketBase(set)).get(set);
  const waterPart = set => part(set, () => marketPart(base(set)));
  const eye = new T.PerspectiveCamera(35, 2.39, .08, 600), p = V(), q = V(), look = V(), knob = V(), tmp = V();

  /** For the proof scripts, on the canvas: what happened, how long making ready took, the worst frame while it ran. */
  const mark = what => { renderer.domElement.dataset.flood = `${what} ready=${report.ready} worst=${report.worst} wait=${report.wait}`; };

  /** The market as the morning finds it. Returns {set, again(), undo()}: again() after each time the set relights itself. */
  function daybreak({set, mats, lampsIn, morning}) {
    const data = set.data, group = data.group, undo = [];
    const keep = (object, key, value) => { const was = object[key]; object[key] = value; undo.push(() => { object[key] = was; }); };
    const dim = (color, k) => { const was = color.clone(); color.multiplyScalar(k); undo.push(() => color.copy(was)); };
    const none = geometry => { geometry.setDrawRange(0, 0); undo.push(() => geometry.setDrawRange(0, Infinity)); };
    for (const mark of morning.marks) keep(mark, 'visible', true);
    keep(morning.litter, 'visible', true);
    keep(morning.sun, 'intensity', 1.5);
    // the baskets on the stalls stand empty, and no bulb has a glow round it
    for (const o of group.children) {
      if (/^(root|leaf|fish|ice)$/.test(o.name)) none(o.geometry);
      if (o.isPoints && o.material.isPointsMaterial && o.material.map) none(o.geometry);
    }
    // lamps out, all but one lantern
    data.practicals.forEach((p, i) => { if (p.light) dim(p.light.color, i === 2 ? .5 : .02); });
    group.traverse(o => { if (o.isLight && !data.practicals.some(p => p.light === o)) dim(o.color, .02); });
    const bulbs = group.getObjectByName('bulbs');
    if (bulbs) dim(bulbs.material.color, .07);
    for (const name of ['shadeIn', 'boothGlow', 'greenGlass']) if (mats[name]) dim(mats[name].color, .1);
    for (const [name, k] of [['lampGlass', .1], ['clock-face', .35], ['awningGreen', .03], ['awningBlue', .03], ['awningRust', .03]]) {
      if (mats[name]) keep(mats[name], 'emissiveIntensity', mats[name].emissiveIntensity * k);
    }
    for (const colors of new Set(lampsIn)) for (const c of colors) dim(c, .06);
    // canvas full of water: darker, slicker, and its aisle edge hanging
    for (const o of group.children) {
      if (!/^awning/.test(o.name)) continue;
      dim(o.material.color, .55);
      keep(o.material, 'roughness', .55);
      const at = o.geometry.attributes.position, was = Float32Array.from(at.array);
      for (let i = 0; i < at.count; i++) {
        const x = at.getX(i), y = at.getY(i), z = at.getZ(i);
        if (y > 1.6) at.setY(i, y - .04 - .26 * T.MathUtils.clamp((3.9 - Math.abs(x)) / 1.2, 0, 1) * (.72 + .28 * Math.sin(z * 8)));
      }
      at.needsUpdate = true;
      undo.push(() => { at.array.set(was); at.needsUpdate = true; });
    }
    // the setts hold it in pools, and it has stopped raining into them
    const setts = mats.cobble && renderer.properties.get(mats.cobble).uniforms;
    if (setts?.puddleAmount) { keep(setts.puddleAmount, 'value', 1.35); keep(setts.rainAmount, 'value', 0); }
    let fill = null;
    for (const o of group.children) { const u = o.material && renderer.properties.get(o.material).uniforms; if (u?.uSky) { fill = u; break; } }
    const hill = group.getObjectByName('hill'), air = new T.Color(0x78828a);
    return {
      set,
      again() { // what light('first' or 'day') writes each time the set is shown
        fill?.uSky.value.set(0xb6bfc6).multiplyScalar(2.3);
        if (fill) fill.uLamps.value = .08;
        data.background.copy(air);
        data.fog.color.copy(air);
        hill?.traverse(o => { if (o.material?.uniforms?.on) o.material.uniforms.on.value = 0; });
      },
      undo() { for (const back of undo.reverse()) back(); },
    };
  }
  function night() {
    dawn?.undo();
    dawn = null;
  }

  /** Camera from `a` to `b` (each [pos, look, fov]) by `k`. */
  function move(a, b, k, cam = camera) {
    cam.position.copy(p.fromArray(a[0])).lerp(q.fromArray(b[0]), k);
    look.fromArray(a[1]).lerp(q.fromArray(b[1]), k);
    cam.lookAt(look);
    cam.fov = lerp(a[2], b[2], k);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }
  const LEVER = [[[.6, 1.4, .06], [.23, .95, -.55], 33], [[.55, 1.36, -.01], [.23, .95, -.55], 31]];
  const PANE = [[[.46, 1.74, -2.2], [-2.4, -11, -40], 37], [[.46, 1.66, -2.55], [-2.4, -11.5, -40], 33]];
  const GATE = [[[.55, 1.75, 2.6], [-.25, .72, -3.2], 40], [[.35, 1.55, 2.0], [-.3, .66, -3.2], 40]];
  const RING = [[[.05, 1.85, .35], [-.85, 1.8, -3.06], 40], [[-.15, 1.83, -.05], [-.92, 1.84, -3.06], 38]];
  const APRON = [[[1.15, 1.95, 1.15], [.1, .36, -.57], 27], [[.85, 1.75, .85], [.11, .36, -.6], 25]];

  /** Draw both once into the kinds of target the lens and the mirrors use, so no pipeline waits for the first frame. */
  function warm(set, view, show) {
    if (software) return; // a test server's renderer takes minutes over it, and has nothing to build ahead
    carryWicks(set);
    eye.aspect = camera.aspect;
    move(view, view, 0, eye);
    const undo = show(), before = renderer.getRenderTarget();
    for (const target of targets) { renderer.setRenderTarget(target); renderer.render(set.scene, eye); }
    renderer.setRenderTarget(before);
    undo();
  }
  const showTower = () => {
    const {set, swaps, added} = made.tower, hand = set.hand.root, was = hand.visible;
    const before = swaps.map(([points]) => points.material), shown = added.map(o => o.visible);
    for (const [points, , material] of swaps) points.material = material;
    for (const o of added) o.visible = true;
    hand.visible = true;
    if (!run) hand.position.set(.3, .9, -.55);
    if (set.data.lean) lamps(set, false);
    return () => {
      if (set.data.lean) lamps(set);
      swaps.forEach(([points], i) => { points.material = before[i]; });
      added.forEach((o, i) => { o.visible = shown[i]; });
      hand.visible = was;
    };
  };
  const showMarket = () => {
    const {set, things, cloth, morning} = made.market;
    const shown = [things, cloth.mesh, morning.litter, ...morning.marks], before = shown.map(o => o.visible);
    for (const o of shown) o.visible = true;
    lamps(set, false);
    return () => { shown.forEach((o, i) => { o.visible = before[i]; }); lamps(set); };
  };

  async function build(stages) {
    const began = performance.now(), at = where;
    const stay = () => { if (where !== at) throw GONE; };
    const [towerSet, marketSet] = await stages(stay);
    stay();
    if (towerSet.name !== 'tower' || marketSet.name !== 'market') throw new Error('flood: not the places it needs');
    if (made?.tower.set !== towerSet || made.market.set !== marketSet) {
      night();
      made = null;
      const next = {tower:part(towerSet, towerPart), market:waterPart(marketSet), done:false};
      made = next;
      try {
        carryWicks(towerSet);
        await ready(renderer, towerSet.scene, eye, showTower);
        stay();
        carryWicks(marketSet);
        await ready(renderer, marketSet.scene, eye, showMarket);
        stay();
        // the ending's shots light faces, which is the set's other count of lamps
        await ready(renderer, marketSet.scene, eye, () => { const undo = showMarket(); lamps(marketSet, true); return undo; });
        stay();
        for (const [set, view, show] of [[towerSet, LEVER[0], showTower], [towerSet, PANE[0], showTower],
          [marketSet, GATE[0], showMarket], [marketSet, RING[0], showMarket], [marketSet, APRON[0], showMarket]]) {
          warm(set, view, show);
          await nextFrame();
          stay();
        }
      } catch (error) { made = null; throw error; }
      next.done = true;
      report.ready = Math.round(performance.now() - began);
    }
    if (!run && !report.ended) mark('ready');
  }

  /** Everything the piece touches, kept so that it can be put back. */
  const keeper = undo => (object, key) => { const was = object[key]; undo.push(() => { object[key] = was; }); };
  const colorKeeper = undo => color => { const was = color.clone(); undo.push(() => color.copy(was)); return was; };
  /** Nobody in the place, none of the film's own lamps: put back afterwards. */
  function clear(set, undo) {
    const keep = keeper(undo);
    for (const light of [set.key, set.rim, set.flame, set.look?.key, ...set.wicks]) if (light) keep(light, 'intensity');
    for (const actor of Object.values(set.actors)) { keep(actor.root, 'visible'); actor.root.visible = false; }
    set.key.intensity = set.rim.intensity = set.flame.intensity = 0;
    if (set.look) set.look.key.intensity = 0;
  }
  function takeTower(tower, undo) {
    night(); // chosen again after an ending: the water comes through a dry market
    const keep = keeper(undo), keepColor = colorKeeper(undo);
    clear(tower.set, undo);
    keep(tower.set.hand.root, 'visible');
    for (const [points, was, material] of tower.swaps) { points.material = material; undo.push(() => { points.material = was; }); }
    for (const o of tower.added) { o.visible = true; undo.push(() => { o.visible = false; }); }
    for (const light of [tower.set.key]) { keep(light.position, 'x'); keep(light.position, 'y'); keep(light.position, 'z'); }
    keepColor(tower.set.key.color);
  }
  function takeMarket(market, undo) {
    const keep = keeper(undo), keepColor = colorKeeper(undo);
    night();
    clear(market.set, undo);
    for (const axis of ['x', 'y', 'z']) { keep(market.set.rim.position, axis); keep(market.set.rim.target.position, axis); }

    // the market: nobody in it, dry setts, the gates shut
    const data = market.set.data, group = data.group;
    // the mirror must not draw the water that is sampling it
    data.hide.push(market.water.mesh);
    undo.push(() => data.hide.splice(data.hide.indexOf(market.water.mesh), 1));
    data.light?.('night');
    data.write?.(['CLOCK on the market wall: 1:54'], {id:'spire-flood', stage:[]}); // the hour of the choice
    data.clock?.(1.2);
    data.flood?.(0);
    data.water?.(0);
    const hidden = [], hill = group.getObjectByName('hill');
    group.traverse(o => { if (o.name === 'crowd' || o.name === 'walk-on' || o.name === 'puffs' || o.name === 'flood') hidden.push(o); });
    const glows = [];
    for (const child of hill?.children ?? []) {
      let lit = false;
      child.traverse(o => { if (o.isLight) lit = true; });
      if (!lit) hidden.push(child);
      if (child.material?.uniforms?.on) glows.push(child.material.uniforms.on);
    }
    if (market.set.props) hidden.push(market.set.props.group);
    for (const o of [market.set.fleet, market.set.waiting]) if (o) hidden.push(o);
    const seen = hidden.map(o => o.visible);
    undo.push(() => hidden.forEach((o, i) => { o.visible = seen[i]; }));
    for (const u of glows) keep(u, 'value');

    // every lamp that can be turned down, with what it gives now
    const flights = [];
    hill?.traverse(o => { if (o.isLight) flights.push(o); });
    const booth = group.children.filter(o => o.isPointLight && !data.practicals.some(x => x.light === o));
    for (const light of [...flights, ...booth, ...data.practicals.map(x => x.light).filter(Boolean)]) keep(light, 'intensity');
    const colours = ['bulb', 'shadeIn', 'boothGlow', 'greenGlass'].map(name => market.mats[name]).filter(Boolean)
      .map(m => [m.color, keepColor(m.color)]);
    const emissive = ['clock-face', 'lampGlass', 'awningGreen', 'awningBlue', 'awningRust'].map(name => market.mats[name]).filter(Boolean)
      .map(m => { keep(m, 'emissiveIntensity'); return [m, m.emissiveIntensity]; });
    const cols = [...new Set(market.lampsIn)].map(array => [array, array.map(c => keepColor(c))]);
    // the pools baked into the walls share one dimmer, found on whatever was compiled with it
    let pools = null;
    for (const o of group.children) { pools = o.material && renderer.properties.get(o.material).uniforms?.uLamps; if (pools) break; }
    if (pools) keep(pools, 'value');

    // the string bulbs go out one by one
    const bulbs = group.getObjectByName('bulbs'), strung = [];
    const halo = group.children.find(o => o.isPoints && o.material.isPointsMaterial && o.material.map);
    if (bulbs && halo) {
      const spots = halo.geometry.attributes.position, was = Float32Array.from(spots.array), m = new T.Matrix4(), r = seeded(53);
      for (let i = 0; i < bulbs.count; i++) {
        bulbs.getMatrixAt(i, m);
        const full = m.clone(), z = m.elements[14];
        strung.push({i, full, out:7.5 + smooth(-3.8, 2.6, z) * 3 + r() * .45, lit:true});
      }
      undo.push(() => {
        for (const b of strung) bulbs.setMatrixAt(b.i, b.full);
        bulbs.instanceMatrix.needsUpdate = true;
        spots.array.set(was);
        spots.needsUpdate = true;
      });
    }
    // the merged bell and its rope fold away while the hung one swings
    for (const mesh of [market.meshes.brass, market.meshes.rope]) {
      const at = mesh.geometry.attributes.position, was = Float32Array.from(at.array);
      for (let i = 0; i < at.count; i++) {
        const x = at.getX(i), y = at.getY(i), z = at.getZ(i);
        if (x > -1.3 && x < -.84 && z > -3.28 && z < -2.84 && y > 1.2 && y < 2.64) at.setXYZ(i, -1.07, 2.6, -3.06);
      }
      at.needsUpdate = true;
      undo.push(() => { at.array.set(was); at.needsUpdate = true; });
    }
    market.things.visible = true;
    market.cloth.mesh.visible = false;
    undo.push(() => {
      market.things.visible = false;
      for (const o of market.floating) {
        o.position.set(o.userData.x, 0, o.userData.z);
        o.rotation.set(0, o.userData.turn, 0);
        o.userData.afloat = 0;
        o.visible = true;
      }
    });
    return {hidden, glows, flights, booth, colours, emissive, cols, pools, bulbs, halo, strung};
  }

  function render(set, time, dt) {
    carryWicks(set);
    renderer.toneMappingExposure = set.data.exposure ?? 1;
    if (set.data.lean) lamps(set, false);
    lens.render(set.scene, camera, null, null, dt);
  }

  // her hand on the right-hand lever; it opens, and goes
  function towerShot(t, time, dt) {
    const {set, levers} = run.tower, k = t / TOWER;
    move(LEVER[0], LEVER[1], smooth(0, 1, k));
    set.data.update?.(time, dt, camera);
    set.key.position.set(1.3, 1.9, .35);
    set.key.target.position.set(.24, .95, -.55);
    set.key.target.updateMatrixWorld();
    set.key.color.set(0xffc088);
    set.key.intensity = 3.2;
    levers.updateMatrixWorld(true);
    levers.localToWorld(knob.set(.07, .205, .043));
    const open = smooth(.85, 1.4, t), gone = smooth(1.35, 2.5, t);
    const right = tmp.setFromMatrixColumn(camera.matrixWorld, 0);
    knob.addScaledVector(right, gone * .2).add(q.set(0, open * .035 - gone * .3, gone * .16));
    const hand = set.hand.root;
    hand.visible = gone < .995;
    const near = handPlace(0, camera.position.distanceTo(knob), camera.fov);
    set.hand.pose(camera, knob, {grip:'grip', curl:1 - .9 * open, size:near.size * 1.05, twist:.25 * open, from:[1.25, -1.9]});
    lens.set({dof:{focus:camera.position.distanceTo(levers.position) - .1, aperture:.09}});
    render(set, time, dt);
  }

  // from the window: the quarter's streets go dark from the far end toward us, and stay dark while anything is waited for
  function paneShot(t, time, dt) {
    const {set, uOut} = run.tower;
    set.hand.root.visible = false;
    set.key.intensity = 0;
    move(PANE[0], PANE[1], smooth(TOWER, WINDOW, t) + run.wait * .05); // on, slowly, while it waits
    uOut.value = run.dark; // a row each half second; slower while the market is not there
    set.data.update?.(time, dt, camera);
    lens.set({dof:null});
    render(set, time, dt);
  }

  // down there: the water under the gate; then the apron
  function marketShot(t, time, dt) {
    const {set, water, floating, ring, cloth} = run.market, kit = run.kit, data = set.data;
    const last = t >= MARKET, ringing = t >= BELL && t < WIDE;
    const [shot, from, to] = last ? [APRON, MARKET, END] : ringing ? [RING, BELL, WIDE] : [GATE, WINDOW, MARKET];
    move(shot[0], shot[1], smooth(from, to, t));
    data.update?.(time, dt, camera);
    for (const o of kit.hidden) o.visible = false;

    const front = -4.4 + Math.max(0, t - WINDOW - .35) * 2.35, level = .42 * smooth(WINDOW + .3, MARKET - .4, t) + .05;
    const u = water.uniforms;
    u.time.value = t;
    u.front.value = t < WINDOW + .35 ? -9 : front;
    u.level.value = level;
    u.crest.value = last ? 0 : .13 * (1 - smooth(8.2, 10.8, t));
    u.moon.value = smooth(10.6, 12.4, t);

    // one lamp after another; the last one on its own
    const on = (when, fade = .18) => t < when ? 1 : t < when + fade ? (Math.sin((t - when) * 90) > 0 ? .7 : .1) : 0;
    const gateLamp = on(7.8, .35), right = on(9.1, .35), final = on(10.95, .5);
    const lamps_ = data.practicals.map(x => x.light);
    for (const [light, k] of [[lamps_[0], final], [lamps_[1], right], [lamps_[2], gateLamp]]) if (light) light.intensity *= k;
    for (const light of kit.booth) light.intensity = 1.3 * on(9.7);
    for (const light of kit.flights) light.intensity *= on(8.4, .3);
    for (const glow of kit.glows) glow.value = on(8.4, .3);
    const share = t < MARKET ? .08 * final + .17 * right + .2 * gateLamp + .55 * (1 - smooth(7.6, 10.7, t)) : 0;
    for (const [color, was] of kit.colours) color.copy(was).multiplyScalar(Math.max(.02, share));
    for (const [material, was] of kit.emissive) material.emissiveIntensity = was * share;
    for (const [array, was] of kit.cols) array.forEach((c, i) => c.copy(was[i]).multiplyScalar(share));
    u.lampCol.value.forEach((c, i) => {
      const lamp = data.practicals[i];
      c.set(lamp.color).multiplyScalar(lamp.power * share);
    });
    if (kit.pools) kit.pools.value = share;
    let changed = false;
    for (const b of kit.strung) {
      if (!b.lit || t < b.out) continue;
      b.lit = false;
      changed = true;
      kit.bulbs.setMatrixAt(b.i, new T.Matrix4().makeScale(0, 0, 0));
      kit.halo.geometry.attributes.position.setY(b.i, -100);
    }
    if (changed) kit.bulbs.instanceMatrix.needsUpdate = kit.halo.geometry.attributes.position.needsUpdate = true;

    // the baskets and stools stand until it reaches them, then ride on it
    for (const o of floating) {
      const s = o.userData, deep = level * smooth(0, .6, front - s.z);
      if (deep > s.draught && front > s.z) s.afloat += dt;
      const a = s.afloat, lift = smooth(0, .8, a);
      o.visible = !last || Math.hypot(s.x - .1, s.z + .55) > .9;
      o.position.set(s.x + Math.sin(a * .8 + s.phase) * .12 * lift, Math.max(0, deep - s.draught) + Math.sin(t * 2.3 + s.phase) * .022 * lift,
        s.z + (1 - Math.exp(-a * .45)) * 1.15);
      o.rotation.set(Math.sin(t * 1.7 + s.phase) * .16 * lift, s.turn + a * .25 * Math.sin(s.phase), s.tip * smooth(.1, 1.5, a) + Math.sin(t * 2 + s.phase) * .12 * lift);
    }
    // the bell, once, by itself
    const since = t - 9.3;
    ring.swing.rotation.z = since > 0 ? .62 * Math.sin(since * 6.2) * Math.exp(-since * 1.05) : 0;

    cloth.mesh.visible = last;
    set.rim.intensity = 0;
    if (ringing) { // enough on the brass to see it go
      set.rim.position.set(.3, 3.1, -1.3);
      set.rim.target.position.set(-1.07, 2.3, -3.06);
      set.rim.target.updateMatrixWorld();
      set.rim.intensity = 22;
    }
    if (last) {
      const at = cloth.mesh.geometry.attributes.position, flat = cloth.flat;
      for (let i = 0; i < at.count; i++) {
        const x = flat[i * 3], z = flat[i * 3 + 2];
        // folds in it, and the swell going under it: here and there the water closes over an edge
        at.setY(i, Math.sin(x * 9 + t * 1.9) * .012 + Math.sin(z * 7 - t * 1.4) * .014 + Math.sin(x * 23 + z * 17) * .005);
      }
      at.needsUpdate = true;
      cloth.mesh.geometry.computeVertexNormals();
      const drift = t - MARKET;
      cloth.mesh.position.set(.04 + drift * .035, level + .05, -.6 + drift * .025);
      cloth.mesh.rotation.y = -.34 + drift * .06;
      // no lamp is left: what is on it is the sky
      set.rim.position.set(-1.6, 3.4, -1.6);
      set.rim.target.position.copy(cloth.mesh.position);
      set.rim.target.updateMatrixWorld();
      set.rim.intensity = 5 * smooth(MARKET - .2, MARKET + .7, t);
    }
    lens.set({dof:last ? {focus:camera.position.distanceTo(cloth.mesh.position), aperture:.08}
      : ringing ? {focus:camera.position.distanceTo(ring.pivot.position), aperture:.08} : null});
    render(set, time, dt);
  }

  function step(dt, time, gap) {
    let t = Math.min(END, run.t + dt);
    // the market is not there yet: stay on the dark window, rain and a far bell, then give up without it
    if (t >= WINDOW && !run.market) {
      if (made?.done) {
        run.kit = takeMarket(made.market, run.undo);
        run.market = made.market;
      } else {
        t = WINDOW - .001;
        const tolls = Math.floor((run.wait + 3) / 4);
        run.wait += Math.min(gap, 1);
        report.wait = Math.round(run.wait * 10) / 10;
        if (Math.floor((run.wait + 3) / 4) > tolls) run.sound?.toll();
        if (run.wait > HOLD && !run.skipped) {
          paneShot(t, time, dt);
          picture(); // the dark window stays up until the ending's own picture
          finish('late');
          return;
        }
      }
    }
    run.t = t;
    if (t > TOWER + .5) run.dark += dt * (made?.done ? 2 : .8);
    renderer.domElement.dataset.floodAt = t.toFixed(1); // for the route scripts' pictures
    const last = t >= END || run.skipped;
    run.sound?.at(t);
    const once = (when, key, fn) => { if (t >= when && !run.done.has(key)) { run.done.add(key); fn(); } };
    for (let row = 0; row < 6; row++) once(run.dark > row ? 0 : Infinity, 'row' + row, () => run.game.fizz());
    once(WINDOW + .35, 'burst', () => run.game.cue('splash'));
    once(7.8, 'gate', () => run.game.fizz());
    once(9.1, 'right', () => run.game.fizz());
    once(9.3, 'bell', () => run.game.cue('bell'));
    once(10.95, 'last', () => run.game.fizz());
    if (t < TOWER) towerShot(t, time, dt);
    else if (t < WINDOW) paneShot(t, time, dt);
    else marketShot(t, time, dt);
    if (last) {
      picture(); // in the same frame as the draw, or there is nothing to copy
      finish(run.skipped ? 'skipped' : 'whole');
    }
  }

  function finish(how) {
    if (!run) return;
    const over = run;
    run = null;
    held = performance.now(); // the last picture stays until the story's next one is up
    report.ended = how;
    mark(how);
    clearInterval(over.timer);
    for (const undo of over.undo.reverse()) try { undo(); } catch (error) { console.warn('Afterlight flood undo', error); }
    try { over.sound?.stop(); } catch (error) { console.warn('Afterlight flood sound', error); }
    over.resolve();
  }

  return {
    /** While the choice stands: `stages` builds or fetches [tower, market]. Safe to call again. */
    prepare(stages) {
      if (building) return;
      if (!run) { report.ended = ''; mark('preparing'); }
      building = build(stages).catch(error => {
        if (error !== GONE) console.warn('Afterlight flood not prepared', error);
        mark(error === GONE ? 'dropped' : 'failed');
      })
        .finally(() => { building = null; });
    },
    /** A market set as it is loaded, before its programs are compiled: the morning's things, hidden. */
    stock(set) { try { base(set); } catch (error) { console.warn('Afterlight morning', error); } },
    get age() { return run?.t ?? 0; },
    report,
    /** `sound`: the game's Soundscape. `volume()`: 0..1 with mute in it. `paused()`. Resolves when it is over. */
    play(towerSet, {sound, volume, paused}) {
      return new Promise(resolve => {
        run = {resolve, t:0, wait:0, dark:0, done:new Set(), game:sound, undo:[], tower:null, market:null, kit:null, sound:null, timer:0, skipped:false};
        report.worst = 0;
        report.wait = 0;
        report.ended = '';
        try {
          run.tower = part(towerSet, towerPart);
          takeTower(run.tower, run.undo);
          holdLamps(towerSet, null);
          if (sound.context) run.sound = soundOf(sound.context);
          const over = run;
          let waited = 0, last = performance.now();
          over.timer = setInterval(() => {
            const now = performance.now(), gap = (now - last) / 1000;
            last = now;
            over.sound?.level(paused() ? 0 : volume());
            if (!paused()) waited += Math.min(gap, 1);
            if (waited > CAP && run === over) { console.warn('Afterlight flood ran out of time'); finish('capped'); }
          }, 100);
        } catch (error) {
          console.warn('Afterlight flood', error);
          finish(String(error));
        }
      });
    },
    skip() { if (run) run.skipped = true; },
    /** A set has just been relit for a picture of the story at `id`. The market is the morning after for the two
        endings the choice leads to, however the player got there, and itself for anything else. */
    morning(set, id) {
      if (run || set.name !== 'market') return;
      try {
        if (!MORNING.has(id)) { if (dawn?.set === set) night(); return; }
        if (dawn && dawn.set !== set) night();
        (dawn ??= daybreak(base(set))).again();
      } catch (error) { console.warn('Afterlight morning', error); }
    },
    /** One frame of it, in place of the film's own. False when the film should draw as usual. */
    draw(gap, time) {
      if (!run) return held > 0 && performance.now() - held < 8000;
      try {
        if (run.t > .2) report.worst = Math.max(report.worst, Math.round(gap * 1000));
        step(Math.min(.25, gap), time, gap);
      } catch (error) {
        console.warn('Afterlight flood stopped', error);
        finish(String(error));
      }
      return true;
    },
    /** The story is showing something (`node`, or nothing for black): what was being built for another is let go. */
    release(node) {
      where = node;
      finish('cut off');
    },
    /** The next place is coming up. True when the water was what was on screen. */
    drop() {
      const was = held > 0;
      held = 0;
      return was;
    },
  };
}
