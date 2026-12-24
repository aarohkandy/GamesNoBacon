// The signal tower (PLAN.md 4.6 her room, 4.10 On Air): two pieces.
// Her room: what Voss was going to say tonight. Drag three cords home, and three balled pages, smoothed by hand,
// say what she has written most winters and never sent.
// On Air: the talk key with a whole city listening. Every sentence lights windows across the water.
import * as T from 'three';
import { runPlace } from './place.js';
import { createTalk, talkCards } from './talk.js';

const PI = Math.PI;
const V = (x, y, z) => new T.Vector3(x, y, z);
const HAND = '"Bradley Hand", "Segoe Print", "Segoe Script", cursive';
const DESK = .78; // the top of the tower set's desk
const SHEET = [.3, .18]; // a half sheet, landscape
const ease = k => k * k * (3 - 2 * k);
const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ---------- what both pieces share ----------

/** The things a piece makes, so they can all be let go of at the end. */
function workshop(ctx, set) {
  const owned = new Set(), undo = [];
  const own = thing => { owned.add(thing); return thing; };
  const mat = options => own(new T.MeshStandardMaterial({roughness:.8, ...options}));
  const mesh = (geometry, material, p, into) => {
    const m = new T.Mesh(own(geometry), material);
    if (p) m.position.copy(p);
    m.castShadow = m.receiveShadow = true;
    return into ? (into.add(m), m) : ctx.add(m, set.scene);
  };
  const paint = (w, h, draw) => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext('2d'), w, h);
    const texture = own(new T.CanvasTexture(canvas));
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
  };
  return {
    own, mat, mesh, paint,
    /** Change something of the set's and have it put back at the end. */
    change(target, key, value) {
      const was = target[key];
      target[key] = value;
      undo.push(() => { target[key] = was; });
    },
    onEnd(fn) { undo.push(fn); },
    end() {
      for (const fn of undo.reverse()) fn();
      for (const thing of owned) thing.dispose();
    },
  };
}

/** Only the two of them up here: the walk-ons (and what they hold) leave the room while the piece runs. */
function clearRoom(shop, set) {
  const walkons = set.data.group.children.filter(o => o.name === 'walk-on' && o.visible);
  const loose = set.data.group.children.filter(o => o.isMesh && o.name === '' && o.visible
    && walkons.some(w => Math.hypot(o.position.x - w.position.x, o.position.z - w.position.z) < .9));
  for (const o of [...walkons, ...loose]) shop.change(o, 'visible', false);
}

/** Warm the new materials before they are first drawn, so nothing stutters on the first look. */
async function warm(ctx, set) {
  const r = ctx.renderer;
  if (!r?.compileAsync) return;
  const target = new T.WebGLRenderTarget(1, 1, {type:T.HalfFloatType}), was = r.getRenderTarget();
  r.setRenderTarget(target);
  const done = r.compileAsync(set.scene, new T.PerspectiveCamera(40, 2.39, .08, 600));
  r.setRenderTarget(was);
  await done.catch(() => {});
  target.dispose();
}

/**
 * The port's lamps (the set's own points, street by street) as a wave from the tower: `level` is how much of the
 * city is awake before she speaks, to(metres) lets the answer run outward, and each new lamp flickers up and
 * then swells with her voice.
 */
function cityWave(ctx, shop, set, level) {
  const port = set.data.group.children.find(o => o.isPoints && o.material.isPointsMaterial);
  if (!port) return {to() {}, level() {}, voice() {}};
  shop.change(port, 'visible', false);
  const size = ctx.renderer?.getDrawingBufferSize(new T.Vector2()).y ?? 720;
  const uniforms = {wave:{value:0}, level:{value:level}, swell:{value:0}, time:{value:0}, scale:{value:size / 2}};
  const material = shop.own(new T.ShaderMaterial({
    uniforms, vertexColors:true, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:`uniform float wave, level, swell, time, scale; varying vec3 tone;
      void main(){
        float d = length(position.xz), n = fract(sin(dot(position.xz, vec2(12.9898,78.233)))*43758.5453);
        float since = wave - d - n*9.;
        float on = step(0., since) * (since < 5. ? step(.5, fract(since*1.7 + n)) * .6 + .4 : 1.);
        float awake = max(on * (1. + swell*.7), level * step(.35, n));
        tone = color * awake * (1. + .12*sin(time*3. + n*40.));
        vec4 mv = modelViewMatrix * vec4(position, 1.);
        gl_PointSize = max(1.5, (.5 + .35*on*swell) * scale / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader:`varying vec3 tone;
      void main(){
        float r = length(gl_PointCoord - .5) * 2.;
        float a = smoothstep(1., .25, r);
        if (a * (tone.r + tone.g + tone.b) < .004) discard;
        gl_FragColor = vec4(tone, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const lamps = new T.Points(port.geometry, material);
  lamps.raycast = () => {};
  lamps.frustumCulled = false;
  ctx.add(lamps, set.scene);
  let target = 0, voice = 0, want = 0;
  ctx.frame((dt, t) => {
    uniforms.time.value = t;
    uniforms.wave.value = ctx.reducedMotion ? target : Math.min(target, uniforms.wave.value + dt * 17);
    want = Math.max(0, want - dt * 2.4);
    voice += (want - voice) * Math.min(1, dt * 7);
    uniforms.swell.value = voice * (.75 + .25 * Math.sin(t * 11));
  });
  return {
    to(metres) { target = Math.max(target, metres); },
    level(value) { uniforms.level.value = value; },
    /** Call while she talks: the lamps she has woken breathe with it. */
    voice() { want = 1; },
  };
}

/**
 * The set's own red caged lamp by the microphone is her key: dark until the microphone is open.
 * on(0..1); it is put back as the set had it at the end.
 */
function airLamp(ctx, shop, set) {
  let glass = null, light = null;
  set.data.group.traverse(o => {
    if (o.isMesh && o.material?.name === 'onAir') glass = o.material;
    if (o.isPointLight && o.color.r > .5 && o.color.g < .1) light = o;
  });
  const red = light?.color.clone(), was = glass?.emissiveIntensity;
  const lamp = {on(k) {
    if (glass) glass.emissiveIntensity = .06 + k * 3.2;
    light?.color.copy(red).multiplyScalar(.015 + k);
  }};
  shop.onEnd(() => {
    if (glass) glass.emissiveIntensity = was;
    light?.color.copy(red);
  });
  lamp.on(0);
  return lamp;
}

/** Lightning behind the rain: the cold lamp at the windows flares twice. Never with reduced motion. */
function lightning(ctx, set) {
  if (ctx.reducedMotion) return;
  const was = set.rim.intensity;
  let age = 0;
  const off = ctx.frame(dt => {
    age += dt;
    set.rim.intensity = was + (age < .09 || (age > .2 && age < .26) ? 46 : 0);
    if (age > .4) { set.rim.intensity = was; off(); }
  });
  ctx.cue('thunder');
}

/** A cold lamp at the windows (the storm's sky and the city), aimed at `at`. */
function skyRim(shop, set, at, intensity) {
  shop.change(set.rim, 'intensity', intensity);
  set.rim.color.set(0x6f93bd);
  set.rim.position.set(-.6, 2.3, -3);
  set.rim.target.position.copy(at);
  set.rim.angle = .9;
  set.rim.target.updateMatrixWorld();
  shop.onEnd(() => { set.rim.intensity = 0; });
}

function turnTo(ctx, actor, yaw, seconds = 1.6) {
  const from = actor.root.rotation.y, delta = Math.atan2(Math.sin(yaw - from), Math.cos(yaw - from));
  let age = 0;
  const off = ctx.frame(dt => {
    age += dt;
    const k = ctx.reducedMotion ? 1 : ease(Math.min(1, age / seconds));
    actor.root.rotation.y = from + delta * k;
    if (k === 1) off();
  });
}

/** Seconds since the player last touched anything. */
function idleClock(ctx) {
  let age = 0;
  const poke = () => { age = 0; };
  for (const type of ['pointerdown', 'pointermove', 'keydown']) ctx.listen(window, type, poke);
  ctx.frame(dt => { age += dt; });
  return {get seconds() { return age; }, poke};
}

const el = (tag, className, into, html = '') => {
  const node = document.createElement(tag);
  node.className = className;
  node.innerHTML = html;
  into.append(node);
  return node;
};

// ---------- the page she balls up ----------

function scribble(g, r, x, y, w) {
  g.beginPath();
  g.moveTo(x, y);
  for (let i = 0; i <= w; i += 14) g.lineTo(x + i, y + Math.sin(i * .21 + r() * 2) * 7 * r() + (r() - .5) * 5);
  g.stroke();
}

/** The paper: her hand, what she crossed out, and (only the third) what she meant. */
function pageArt(shop, lines, seed) {
  return shop.paint(1024, 614, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#cfc3a4'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(108,82,46,${r() * .07})`;
      g.beginPath(); g.ellipse(r() * w, r() * h, 3 + r() * 40, 3 + r() * 30, r() * PI, 0, PI * 2); g.fill();
    }
    g.strokeStyle = 'rgba(70,90,120,.2)'; g.lineWidth = 2;
    for (let y = 110; y < h; y += 74) { g.beginPath(); g.moveTo(40, y + 26); g.lineTo(w - 40, y + 26); g.stroke(); }
    // what she started and struck out
    g.strokeStyle = 'rgba(30,26,40,.5)'; g.lineWidth = 3.5; g.lineCap = 'round';
    for (let k = 0; k < (lines.length > 1 ? 3 : 4); k++) {
      const y = lines.length > 1 ? 60 + k * 44 : 340 + k * 62, x = 80 + r() * 60, wide = 240 + r() * 420;
      scribble(g, r, x, y, wide);
      g.lineWidth = 2; scribble(g, r, x - 8, y - 4, wide + 20); g.lineWidth = 3.5;
    }
    g.fillStyle = '#171420'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const top = lines.length > 1 ? 330 : 190, size = lines.length > 1 ? 92 : 150;
    lines.forEach((text, i) => {
      g.font = `600 ${size}px ${HAND}`;
      const fit = Math.min(1, (w - 90) / g.measureText(text).width);
      g.save();
      g.translate(w / 2 + (r() - .5) * 20, top + i * size * 1.2);
      g.rotate((r() - .5) * .04);
      g.scale(fit, 1);
      g.fillText(text, 0, 0);
      g.restore();
    });
  });
}

/** A sheet that is a ball at k 0 and lies flat at k 1, creases still in it. */
function crumpled(shop, texture, seed) {
  const geometry = new T.PlaneGeometry(SHEET[0], SHEET[1], 18, 12), r = rng(seed);
  const flat = geometry.attributes.position.array.slice(), uv = geometry.attributes.uv;
  const ball = new Float32Array(flat.length), crease = new Float32Array(flat.length / 3);
  const folds = Array.from({length:7}, () => ({a:r() * PI, o:(r() - .5) * .2, d:(r() - .5) * .008}));
  for (let i = 0; i < crease.length; i++) {
    const u = uv.getX(i), v = uv.getY(i), th = u * PI * 2 + v * 1.7, ph = v * PI * .92 + .12;
    const dir = [Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)];
    // by direction, so the two edges that meet at the back of the ball agree
    const h = Math.abs(Math.sin(Math.round(dir[0] * 97) * 12.99 + Math.round(dir[1] * 97) * 78.23 + Math.round(dir[2] * 97) * 37.72 + seed) * 43758.5);
    const radius = .026 + .022 * (h - Math.floor(h));
    ball.set([dir[0] * radius, dir[1] * radius, dir[2] * radius], i * 3);
    const x = flat[i * 3], y = flat[i * 3 + 1];
    for (const f of folds) crease[i] += f.d * Math.max(0, 1 - Math.abs(x * Math.cos(f.a) + y * Math.sin(f.a) - f.o) / .035);
  }
  const material = shop.mat({map:texture, side:T.DoubleSide, color:0xfff0d8, roughness:.93, emissive:0xffedd0, emissiveMap:texture, emissiveIntensity:.09, flatShading:true});
  const mesh = shop.mesh(geometry, material);
  const position = geometry.attributes.position;
  let was = -1;
  mesh.userData.open = k => {
    if (k === was) return;
    was = k;
    const e = ease(k), loose = Math.sin(e * PI) * .016;
    for (let i = 0; i < crease.length; i++) {
      for (let c = 0; c < 3; c++) {
        const to = flat[i * 3 + c] + (c === 2 ? crease[i] * e : 0);
        position.array[i * 3 + c] = ball[i * 3 + c] + (to - ball[i * 3 + c]) * e + (c === 2 ? Math.sin(i * 1.7) * loose : 0);
      }
    }
    material.emissiveIntensity = .09 + e * .1;
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  };
  mesh.userData.open(0);
  return mesh;
}

// ---------- the furniture of her room ----------

/** The little exchange on the desk: three lamps dark, three sockets, three cords lying loose. */
function exchange(shop) {
  const walnut = shop.mat({color:0x2b1a10, roughness:.45}), brass = shop.mat({color:0xa88445, roughness:.3, metalness:.85});
  const x = .24, z = -.63;
  shop.mesh(new T.BoxGeometry(.5, .05, .15), walnut, V(x, DESK + .025, z));
  shop.mesh(new T.BoxGeometry(.5, .085, .025), walnut, V(x, DESK + .07, z - .075));
  const lines = [['KITCHENS', 0x7c1f17], ['CALLS', 0x23583a], ['GATES', 0x17151a]].map(([name, color], i) => {
    const px = x + (i - 1) * .155;
    const rubber = shop.mat({color, roughness:.55});
    const socket = V(px, DESK + .052, z + .02);
    shop.mesh(new T.TorusGeometry(.021, .0065, 8, 20).rotateX(PI / 2), brass, socket);
    shop.mesh(new T.CircleGeometry(.017, 16).rotateX(-PI / 2), shop.mat({color:0x050403}), V(px, DESK + .0515, z + .02));
    const glass = shop.mat({color:0x3a2410, roughness:.15, emissive:0xffa340, emissiveIntensity:0});
    shop.mesh(new T.SphereGeometry(.017, 16, 12), glass, V(px, DESK + .113, z - .075));
    shop.mesh(new T.TorusGeometry(.019, .004, 6, 18).rotateX(PI / 2), brass, V(px, DESK + .1, z - .075));
    const label = shop.paint(256, 64, (g, w, h) => {
      g.fillStyle = '#9c8350'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#150f06'; g.font = '700 38px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(name, w / 2, h / 2 + 2);
    });
    shop.mesh(new T.PlaneGeometry(.11, .028), shop.mat({map:label, roughness:.4, metalness:.4}), V(px, DESK + .026, z + .0765));
    const start = V(px + .02, DESK + .013, z + .12 - (i === 1 ? .012 : 0));
    const plug = new T.Group();
    shop.mesh(new T.CylinderGeometry(.013, .014, .05, 14), rubber, V(0, .025, 0), plug);
    shop.mesh(new T.CylinderGeometry(.009, .009, .02, 10), brass, V(0, -.008, 0), plug);
    shop.mesh(new T.SphereGeometry(.0085, 10, 8), brass, V(0, -.02, 0), plug);
    plug.position.copy(start);
    plug.rotation.z = PI / 2 - (i - 1) * .25;
    const cord = shop.mesh(new T.BufferGeometry(), rubber);
    const root = V(px, DESK + .06, z - .09);
    const draw = () => {
      const head = V(0, .05, 0).applyEuler(plug.rotation).add(plug.position);
      const low = Math.max(DESK + .008, Math.min(head.y, DESK + .02));
      const curve = new T.CatmullRomCurve3([root, V(px - .06, DESK + .01, z - .02), V(px - .07, low, z + .1),
        V((px + head.x) / 2 - .03, Math.max(low, (head.y + DESK) / 2 - .02), (z + .14 + head.z) / 2), head]);
      cord.geometry.dispose();
      cord.geometry = shop.own(new T.TubeGeometry(curve, 30, .0065, 7));
    };
    plug.userData.line = i;
    draw();
    return {name, plug, socket, start, glass, draw, home:false};
  });
  return lines;
}

/** The wastepaper basket, full. Every ball in it is a page she did not send. */
function basket(shop, at, texture) {
  const r = rng(11);
  const wicker = shop.mat({color:0x5a4128, roughness:.85, side:T.DoubleSide});
  shop.mesh(new T.CylinderGeometry(.19, .145, .3, 24, 1, true), shop.mat({color:0x3a2918, roughness:.9, side:T.DoubleSide}), V(at.x, .15, at.z));
  for (let i = 0; i < 30; i++) {
    const a = i / 30 * PI * 2;
    const stake = shop.mesh(new T.CylinderGeometry(.006, .006, .31, 5), wicker, V(at.x + Math.cos(a) * .17, .155, at.z + Math.sin(a) * .17));
    stake.rotation.set(Math.sin(a) * .145, 0, -Math.cos(a) * .145);
  }
  for (const [y, rr] of [[.015, .147], [.08, .158], [.16, .17], [.24, .183], [.3, .192]]) {
    shop.mesh(new T.TorusGeometry(rr, y > .29 ? .012 : .007, 6, 40).rotateX(PI / 2), wicker, V(at.x, y, at.z));
  }
  const geometry = shop.own(new T.IcosahedronGeometry(.045, 1));
  const p = geometry.attributes.position, seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const key = [p.getX(i), p.getY(i), p.getZ(i)].map(n => n.toFixed(4)).join();
    if (!seen.has(key)) seen.set(key, .68 + r() * .6);
    p.setXYZ(i, p.getX(i) * seen.get(key), p.getY(i) * seen.get(key), p.getZ(i) * seen.get(key));
  }
  geometry.computeVertexNormals();
  const paper = shop.mat({map:texture, color:0xd8d0c0, roughness:.95, flatShading:true});
  const balls = new T.InstancedMesh(geometry, paper, 52);
  const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler();
  for (let i = 0; i < 52; i++) {
    const out = i >= 42; // the ones that missed
    const a = r() * PI * 2, d = out ? .24 + r() * .28 : Math.sqrt(r()) * .13;
    const y = out ? .034 : .06 + (i / 42) * .25;
    m.compose(V(at.x + Math.cos(a) * d, y, at.z + Math.sin(a) * d * (out ? .7 : 1)), q.setFromEuler(e.set(r() * 6, r() * 6, r() * 6)), V(1, 1, 1).multiplyScalar(.8 + r() * .35));
    balls.setMatrixAt(i, m);
  }
  balls.castShadow = balls.receiveShadow = true;
  balls.computeBoundingSphere();
  return balls;
}

/** The recording disc in its sleeve, never cut. */
function blankDisc(shop) {
  const at = V(-.2, DESK + .006, -.53);
  shop.mesh(new T.CylinderGeometry(.078, .078, .006, 48), shop.mat({color:0x08090a, roughness:.22, metalness:.3}), at);
  for (const rr of [.045, .06, .07]) shop.mesh(new T.TorusGeometry(rr, .0008, 4, 48).rotateX(PI / 2), shop.mat({color:0x333438, roughness:.3}), V(at.x, at.y + .0034, at.z));
  const label = shop.paint(128, 128, (g, w) => {
    g.fillStyle = '#c9bb98'; g.beginPath(); g.arc(w / 2, w / 2, w / 2, 0, 7); g.fill();
    g.fillStyle = '#4a3a22'; g.beginPath(); g.arc(w / 2, w / 2, 5, 0, 7); g.fill();
  });
  shop.mesh(new T.CircleGeometry(.025, 24).rotateX(-PI / 2), shop.mat({map:label}), V(at.x, at.y + .0038, at.z));
  return at;
}

// ---------- her room ----------

// left to right: the window she stands at, the desk, the basket
const VIEWS = [
  {pos:[-.3, 1.95, -.2], look:[1.6, .2, -6], fov:46},
  {pos:[.1, 1.7, .5], look:[.05, 1.14, -.9], fov:44},
  {pos:[-.02, 1.3, .66], look:[.6, .42, -.2], fov:36},
];
const SPOT = V(-1.15, 0, -2.4); // where Voss stands, her back to you
const BASKET = V(.66, 0, -.14);
const STREET = V(24, -11, -32); // our street: the hole in the grid of lamps, ahead and to the right
const PAGE_AT = V(-.36, DESK + .016, -.58); // smoothed out on the desk, left of the microphone
const PAGE_SHOT = {pos:[-.36, 1.24, -.28], look:[-.36, .8, -.585], fov:34};
const PLUGS = {pos:[.19, 1.46, .02], look:[.24, .84, -.58], fov:40};

/** A piece of her room as the place engine takes it (place.js). Built per run: it holds this run's things. */
function herRoom(ctx) {
  let shop = null, voss = null, city = null, lines = null, balls = null, disc = null, awake = 1.15, pagesRead = 0;
  const TEXTS = [['STAY CALM'], ['STAY CALM'], ['THE ORDER WAS MINE.', 'NOT ODA VENN’S.']];
  const BALLS = [V(.58, .335, -.08), V(.71, .345, -.17), V(.64, .35, -.22)];
  const vossHead = () => voss ? voss.head(new T.Vector3()) : V(SPOT.x, 1.6, SPOT.z);

  /** Three cords, pulled out. Drag each home, or tap it; a lamp lights and the room wakes a third further. */
  async function plugIn(room) {
    const set = room.set;
    await room.walk(PLUGS);
    ctx.tip('Drag the three cords home.');
    const layer = el('div', '', ctx.root);
    layer.style.cssText = 'position:absolute;inset:0;pointer-events:none';
    const table = new T.Mesh(shop.own(new T.PlaneGeometry(3, 2).rotateX(-PI / 2)));
    table.position.set(.2, DESK + .05, -.5);
    table.updateMatrixWorld();
    const idle = idleClock(ctx);
    let drag = null, dragged = false, plugged = 0, finish = () => {};
    const all = new Promise(resolve => { finish = resolve; });

    const wake = line => {
      plugged++;
      ctx.cue('brass');
      const from = set.data.exposure, goal = awake * (.7 + .1 * plugged);
      let age = 0;
      const off = ctx.frame(dt => {
        age += dt;
        set.data.exposure = from + (goal - from) * Math.min(1, age / 1.2);
        line.glass.emissiveIntensity = Math.min(1, age * 3) * 2.6;
        if (age > 1.2) off();
      });
      if (line.name === 'KITCHENS') city.level(.75);
      if (line.name === 'GATES') ctx.cue('rotate');
      if (line.name === 'CALLS') { ctx.cue('phone'); ctx.say('r1').catch(() => {}); }
      if (plugged === 3) finish();
    };
    const seat = line => {
      if (line.home) return;
      line.home = true;
      idle.poke();
      const from = line.plug.position.clone(), tilt = line.plug.rotation.z, top = line.socket.clone().setY(line.socket.y + .07);
      const home = line.socket.clone().setY(line.socket.y + .016);
      let age = 0;
      const off = ctx.frame(dt => {
        age += dt;
        const k = ctx.reducedMotion ? 1 : Math.min(1, age / .55);
        if (k < .65) line.plug.position.lerpVectors(from, top, ease(k / .65));
        else line.plug.position.lerpVectors(top, home, ease((k - .65) / .35));
        line.plug.rotation.z = tilt * (1 - ease(Math.min(1, k / .65)));
        line.draw();
        if (k === 1) { off(); wake(line); }
      });
    };
    const rings = lines.map(line => {
      const b = el('button', 'night-ring', layer);
      b.type = 'button';
      b.setAttribute('aria-label', 'Push the ' + line.name.toLowerCase() + ' cord home');
      b.style.pointerEvents = 'auto';
      b.addEventListener('pointerdown', e => {
        if (line.home || e.button !== 0) return;
        e.preventDefault();
        dragged = false;
        drag = {line, x:e.clientX, y:e.clientY, moved:false};
      });
      b.addEventListener('click', () => { if (!dragged) seat(line); dragged = false; });
      return {b, line, put:null};
    });
    const offs = [
      ctx.listen(window, 'pointermove', e => {
        if (!drag) return;
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) drag.moved = true;
        const hit = drag.moved && ctx.pick(e, [table]);
        if (!hit) return;
        drag.line.plug.position.set(T.MathUtils.clamp(hit.point.x, -.1, .6), DESK + .075, T.MathUtils.clamp(hit.point.z, -.75, -.35));
        drag.line.draw();
      }),
      ctx.listen(window, 'pointerup', () => {
        if (!drag) return;
        const {line, moved} = drag;
        drag = null;
        if (!moved) return; // the click that follows seats it
        dragged = true; // and the click that follows a drag does nothing
        if (line.plug.position.distanceTo(line.socket) < .14) seat(line);
        else { line.plug.position.copy(line.start); line.draw(); }
      }),
      ctx.listen(window, 'keydown', e => {
        if (e.key.toLowerCase() !== 'e' || e.repeat) return;
        e.preventDefault();
        const next = lines.find(line => !line.home);
        if (next) seat(next);
      }, true),
    ];
    offs.push(ctx.frame(() => {
      const size = ctx.root.getBoundingClientRect();
      for (const ring of rings) {
        const p = ctx.screen(ring.line.plug.position);
        ring.b.hidden = ring.line.home || !p?.seen;
        if (ring.b.hidden) continue;
        const x = Math.min(size.width - 30, Math.max(30, p.x));
        // the picture breathes; the ring only moves when the thing really has
        if (!ring.put || Math.hypot(x - ring.put.x, p.y - ring.put.y) > 3) {
          ring.put = {x, y:p.y};
          ring.b.style.translate = `${Math.round(x)}px ${Math.round(p.y)}px`;
        }
      }
      // nobody is kept waiting
      const next = lines.find(line => !line.home);
      if (next && !drag && idle.seconds > 14) seat(next);
    }));
    await all;
    offs.forEach(off => off());
    layer.remove();
    ctx.tip('');
    city.level(1);
    lightning(ctx, set);
    await room.walk(VIEWS[1], 1.4);
    await ctx.wait(1.2);
  }

  const fly = (object, to, rotation, seconds = .8) => new Promise(resolve => {
    const from = object.position.clone(), q0 = object.quaternion.clone(), q1 = new T.Quaternion().setFromEuler(rotation);
    let age = 0;
    const off = ctx.frame(dt => {
      age += dt;
      const k = ctx.reducedMotion ? 1 : ease(Math.min(1, age / seconds));
      object.position.lerpVectors(from, to, k);
      object.position.y += Math.sin(k * PI) * .12;
      object.quaternion.slerpQuaternions(q0, q1, k);
      if (k === 1) { off(); resolve(); }
    });
  });

  /** Her turned to face you (or away), and her head with her. */
  const turnVoss = (room, yaw, head, seconds) => {
    if (voss) turnTo(ctx, voss, yaw, seconds);
    room.look(voss, head);
  };

  /** One ball out of the basket, smoothed flat by holding. STAY CALM, STAY CALM, and then what she meant. */
  async function smooth(room, sheet) {
    const written = TEXTS[pagesRead];
    const art = pageArt(shop, written, 31 + pagesRead * 7);
    ctx.tip('');
    ctx.cue('ink');
    room.walk(PAGE_SHOT, 1.1);
    await fly(sheet, PAGE_AT.clone().setY(PAGE_AT.y + .035), new T.Euler(-PI / 2, 0, .04), 1);
    room.lamp(PAGE_AT, .9);
    // it is her own paper that shows as it opens
    sheet.material.map = sheet.material.emissiveMap = art;
    let opened = 0;
    await room.hold('Smooth it flat', {seconds:1.6, onProgress:p => {
      if (p > opened + .24 || p < opened - .3) { opened = p; ctx.cue('ink'); }
      sheet.userData.open(p * .97);
      sheet.position.y = PAGE_AT.y + .035 * (1 - p);
    }});
    sheet.userData.open(1);
    sheet.position.y = PAGE_AT.y;
    ctx.cue('ink');
    pagesRead++;
    room.said.textContent = written.join(' ');
    await ctx.wait(pagesRead < 3 ? 1.9 : 3.2);
    if (pagesRead === 1) {
      turnVoss(room, PI - .7, 'me');
      await room.say('r2');
    }
    if (pagesRead < 3) {
      const n = pagesRead - 1;
      ctx.cue('ink');
      room.walk(VIEWS[2], 1.1);
      await fly(sheet, V(-.66 + n * .03, DESK + .008 + n * .003, -.7), new T.Euler(-PI / 2, 0, .3 - n * .45), .9);
    } else await truth(room, sheet);
    room.lamp(null);
  }

  async function truth(room, sheet) {
    await room.say('t1');
    // every ball in the basket is this page
    sheet.visible = false;
    room.walk({pos:[.3, 1.08, .5], look:[BASKET.x, .2, BASKET.z], fov:30}, 2.2);
    await room.say('t2');
    await ctx.wait(1.2);
    room.walk({pos:[-.5, 1.62, -.85], look:[SPOT.x, 1.54, SPOT.z], fov:24}, 1.6);
    turnVoss(room, PI / 2 + .25, [2, 1.5, -2.4], 2.2); // her profile against the glass
    await room.say('t3');
    await ctx.wait(.7);
    await room.say('t4');
    await ctx.wait(1.6);
    sheet.visible = true;
    room.walk(PAGE_SHOT, 1.2);
    await ctx.wait(.8);
    const back = el('button', 'place-out', ctx.root, 'Put it back'); // where this place keeps its way out
    back.type = 'button';
    const idle = idleClock(ctx);
    let off = () => {};
    const kept = await Promise.race([
      room.hold('Keep it', {seconds:1.4, idle:0, onProgress:p => { sheet.position.y = PAGE_AT.y + p * .07; sheet.scale.setScalar(1 - p * .12); }}).then(() => true),
      new Promise(resolve => {
        back.addEventListener('click', () => resolve(false));
        off = ctx.frame(() => { if (idle.seconds > 14) resolve(false); });
      }),
    ]);
    off();
    back.remove();
    ctx.root.querySelector('.night-btn')?.remove();
    if (kept) {
      room.mark('page');
      ctx.cue('ink');
      await fly(sheet, V(.04, .82, .25), new T.Euler(-1.4, .4, .5), 1); // into your coat
      sheet.visible = false;
    } else {
      sheet.scale.setScalar(1);
      await fly(sheet, PAGE_AT, new T.Euler(-PI / 2, 0, -.1), .9);
    }
    turnVoss(room, PI - .5, 'me', 2);
  }

  async function findWindow(room) {
    const from = VIEWS[0];
    await room.walk(from, .6);
    ctx.tip('');
    await room.hold('Find your window', {seconds:2, onProgress:p => {
      const k = ease(p);
      room.walk({pos:from.pos, look:V(...from.look).lerp(STREET, k), fov:from.fov - k * 28}, 0);
    }});
    await room.walk({pos:from.pos, look:STREET, fov:18}, 0);
    await ctx.wait(.9);
    await room.say('r3');
    await ctx.wait(.8);
  }

  const ask = (id, label, key, drop) => ({id, label, at:() => vossHead().add(V(0, -drop, 0)), say:[], after:'cords', async run(room) {
    turnVoss(room, 1.25, 'me', 1.2); // her shoulder to you, her face half to the glass
    await room.walk({pos:[-.35, 1.66, -.7], look:vossHead().add(V(.12, -.1, 0)), fov:26}, 1.3);
    await room.say(key);
    await ctx.wait(.5);
    turnVoss(room, PI + .25, [-6, 1.3, -30], 1.4);
  }});
  // its place in the basket, also once it is read: afterwards you are still facing the basket
  const page = (i, label) => ({id:'page' + i, label, after:'cords', verb:'hold', at:BALLS[i],
    run:room => smooth(room, balls[i])});

  const PLACE = {
    set:'tower', cast:['ines'],
    question:'What was she going to say tonight?',
    views:VIEWS, start:1,
    lamps:[[.34, 1.04, -.66], [.2, .94, -.79]],
    async enter(room) {
      const set = room.set;
      shop = workshop(ctx, set);
      room.onEnd(() => shop.end());
      room.said = el('p', '', ctx.root);
      room.said.setAttribute('aria-live', 'polite');
      room.said.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)';
      voss = set.actors.ines;
      clearRoom(shop, set);
      // the jacks the set keeps plugged in: tonight they are pulled, and lie where hers would
      const jacks = set.data.group.children.find(o => o.name === 'prop' && o.position.distanceTo(V(.22, DESK, -.56)) < .05);
      if (jacks) shop.change(jacks, 'visible', false);
      // she stands at her window with her back to you
      if (voss) { voss.place(SPOT, PI + .25); voss.play('idle_1'); }
      room.look(voss, [-6, 1.3, -30]);
      skyRim(shop, set, V(SPOT.x, 1.5, SPOT.z), 9);
      awake = set.data.exposure ?? 1;
      shop.change(set.data, 'exposure', awake * .7); // the room asleep
      lines = exchange(shop);
      const scrawl = shop.paint(256, 256, (g, w) => {
        g.fillStyle = '#cfc6ae'; g.fillRect(0, 0, w, w);
        g.strokeStyle = 'rgba(30,26,40,.6)'; g.lineWidth = 3;
        const r = rng(3);
        for (let y = 20; y < w; y += 24) scribble(g, r, 14 + r() * 20, y, 150 + r() * 80);
      });
      ctx.add(basket(shop, BASKET, scrawl), set.scene);
      balls = BALLS.map((p, i) => {
        const ball = crumpled(shop, scrawl, 21 + i * 13);
        ball.position.copy(p);
        ball.rotation.set(i, i * 2, 0);
        return ball;
      });
      disc = blankDisc(shop);
      PLACE.things.find(t => t.id === 'disc').at = disc;
      city = cityWave(ctx, shop, set, .4);
      airLamp(ctx, shop, set); // nobody is on the air yet
      await warm(ctx, set);
      ctx.cue('radio');
    },
    things:[
      {id:'cords', label:'Three cords, pulled out', at:[.24, DESK + .1, -.55], required:true, run:plugIn},
      page(0, 'A balled page'), page(1, 'Another'), page(2, 'The one on top'),
      {id:'disc', label:'A disc, never cut', after:'cords', verb:'look', at:[0, 0, 0], shot:{pos:[-.18, 1.3, -.05], look:[-.2, DESK, -.55], fov:24},
        write:{text:'NINE YEARS AGO.\nNOT RECORDED.'}},
      {id:'window', label:'Your window', after:'cords', at:STREET, glow:0, run:findWindow},
    ],
    asks:[ask('sleep', 'Do you sleep here?', 'r4', 0), ask('say', 'What will you say?', 'r5', .34)],
    out:{label:'Stand with her at the desk'},
  };
  return PLACE;
}

// ---------- on air ----------

async function onAir(ctx) {
  const set = await ctx.direct('tower', ['mara', 'ines']);
  const shop = workshop(ctx, set), marks = [];
  try {
    const voss = set.actors.ines, mara = set.actors.mara;
    clearRoom(shop, set);
    if (mara) { mara.place(V(-.24, 0, -.22), PI); mara.play('idle_1'); }
    if (voss) { voss.place(V(1.45, 0, -1.75), -1.15); voss.play('idle_2'); }
    const played = ctx.state.flags.light === 'played';
    set.looks.mara = V(-.2, 1.1, -4);
    set.looks.ines = V(-.2, 1.4, -.3);
    skyRim(shop, set, V(-.24, 1.45, -.3), 7);

    // the key on the desk under her hand
    const paddle = new T.Group();
    paddle.position.set(-.3, DESK + .022, -.52);
    ctx.add(paddle, set.scene);
    const brass = shop.mat({color:0xa88445, roughness:.3, metalness:.85});
    shop.mesh(new T.BoxGeometry(.075, .022, .1), shop.mat({color:0x2b1a10, roughness:.45}), V(0, -.011, 0), paddle);
    const lever = shop.mesh(new T.BoxGeometry(.022, .012, .085), brass, V(0, .012, .005), paddle);
    shop.mesh(new T.SphereGeometry(.017, 14, 10), shop.mat({color:0x0d0b0a, roughness:.25}), V(0, .008, .045), lever);
    const tally = airLamp(ctx, shop, set);
    const city = cityWave(ctx, shop, set, .08);
    let onAirLamp = 0, live = false;
    await warm(ctx, set);

    const LAMP = {pos:V(-.7, 1.22, -.95), look:V(0, .98, -.72), fov:30}; // the mic, the red lamp behind it
    const SHOULDER = {pos:V(.34, 1.72, .86), look:V(-.3, 1.2, -3), fov:40}; // her head against the city
    const HANDS = {pos:V(-.82, 1.22, -.82), look:V(-.27, .82, -.5), fov:32}; // her hand on the key
    const EYES = {pos:V(.3, 1.6, -1.55), look:V(-.24, 1.56, -.25), fov:17};
    // cuts, never glides: she stands between these places, and a camera on its way would go through her head
    const cam = shot => ctx.cam(shot.pos, shot.look, shot.fov, 0);
    cam(LAMP);

    const key = createTalk(ctx, {voss:false});
    key.show(false);
    ctx.frame((dt, t) => {
      onAirLamp += ((key.down || live ? 1 : 0) - onAirLamp) * Math.min(1, dt * 18);
      tally.on(onAirLamp * (1 + .04 * Math.sin(t * 31)));
      lever.rotation.x += ((key.down ? .16 : 0) - lever.rotation.x) * Math.min(1, dt * 22);
      lever.position.y = .012 - lever.rotation.x * .03;
      if (mara) mara.person.reach('right', paddle.position.clone().add(V(.02, key.down ? .045 : .075, .06)), key.down ? 1 : .75);
    });
    await ctx.wait(.9);
    live = true;
    ctx.cue('radio');
    await ctx.wait(.4);
    await ctx.say('t5');
    await ctx.wait(.3);
    live = false;
    cam(SHOULDER);
    key.show(true);
    ctx.tip('The whole city is listening.');
    await key.until(true);
    ctx.tip('');

    // ---- her words, one card at a time; the card keys the microphone while she says it ----
    const cards = [['t6', 30], ['t7', 62], [played ? 't8' : 't9', 90]]; // metres of city that have heard her
    let sent = 0;
    for (const [line, reach] of cards) {
      await talkCards(ctx, [line]).picked;
      key.set(true, 'card');
      const speaking = ctx.say(line);
      city.to(reach);
      const breathing = ctx.frame(() => city.voice());
      if (sent === 1) lightning(ctx, set);
      cam(sent === 2 ? EYES : SHOULDER);
      await speaking;
      breathing();
      key.set(false, 'card');
      sent++;
      await ctx.wait(.5);
    }

    // ---- let go, and someone answers ----
    cam(SHOULDER);
    ctx.tip('Let go. Listen.');
    await key.until(false, 9);
    ctx.tip('');
    await ctx.wait(.5);
    ctx.cue('phone');
    cam(LAMP);
    await ctx.say('t11');
    await ctx.wait(.4);
    ctx.tip('Hold: say it again.');
    await key.until(true, 9);
    ctx.tip('');
    cam(HANDS);
    await ctx.wait(1.1);

    // Teo, on the loudspeaker, into your open microphone
    let age = 0, inTime = false;
    ctx.cue('radio');
    key.speaker('teo');
    const speaking = ctx.say('t12');
    const stopCounting = ctx.frame(dt => { age += dt; });
    const grace = ctx.timers ? 2 * ctx.timers : Infinity; // no clock with timers off, twice as long with long ones
    const off = key.on(down => { if (!down && age <= grace) inTime = true; });
    if (!key.down) inTime = true; // she let go before he got a word out
    await speaking;
    await ctx.wait(.3);
    stopCounting();
    off();
    key.speaker(null);
    if (inTime && sent >= 2) marks.push('aired');
    if (key.down) { await key.until(false, 2); }
    key.show(false);
    cam(SHOULDER);
    city.to(125);
    await ctx.wait(2.4);
    return {marks};
  } finally {
    set.actors.mara?.person.reach('right', null);
    shop.end();
  }
}

/** @type {import('./play.js').Piece[]} */
export default [
  {id:'tower', at:[{node:'spire-entry', line:0}], run:ctx => runPlace(ctx, herRoom(ctx))},
  {id:'onair', at:['spire-case', 'spire-calls', 'spire-orders'].map(node => ({node, line:0})),
    if:state => !state.flags.spirePatch, run:onAir},
];
