// The signal tower (PLAN.md 4.6 her room, 4.10 On Air): two pieces.
// Her room: what Voss was going to say tonight. Drag three cords home, and three balled pages, smoothed by hand,
// say what she has written most winters and never sent.
// On Air: the talk key with a whole city listening. Every sentence lights windows across the water.
import * as T from 'three';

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
  const geometry = new T.PlaneGeometry(SHEET[0], SHEET[1], 40, 26), r = rng(seed);
  const flat = geometry.attributes.position.array.slice(), uv = geometry.attributes.uv;
  const ball = new Float32Array(flat.length), crease = new Float32Array(flat.length / 3);
  const folds = Array.from({length:7}, () => ({a:r() * PI, o:(r() - .5) * .2, d:(r() - .5) * .008}));
  const bumps = Array.from({length:9}, () => ({x:r() * 2 - 1, y:r() * 2 - 1, z:r() * 2 - 1, f:2 + r() * 4}));
  for (let i = 0; i < crease.length; i++) {
    const u = uv.getX(i), v = uv.getY(i), th = u * PI * 2 + v * 1.7, ph = v * PI * .92 + .12;
    const dir = [Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)];
    let k = 1;
    for (const b of bumps) k += .14 * Math.sin((dir[0] * b.x + dir[1] * b.y + dir[2] * b.z) * b.f * 3);
    const radius = .042 * T.MathUtils.clamp(k, .55, 1.45);
    ball.set([dir[0] * radius, dir[1] * radius, dir[2] * radius], i * 3);
    const x = flat[i * 3], y = flat[i * 3 + 1];
    for (const f of folds) crease[i] += f.d * Math.max(0, 1 - Math.abs(x * Math.cos(f.a) + y * Math.sin(f.a) - f.o) / .035);
  }
  const material = shop.mat({map:texture, side:T.DoubleSide, roughness:.93, emissive:0xffffff, emissiveMap:texture, emissiveIntensity:.05, flatShading:true});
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
    material.emissiveIntensity = .05 + e * .2;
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

const VIEWS = {
  basket:{pos:V(-.02, 1.22, .62), look:V(.62, .3, -.16), fov:34, label:'The basket'},
  desk:{pos:V(.1, 1.7, .5), look:V(.05, 1.14, -.9), fov:44, label:'The desk'},
  window:{pos:V(-.55, 2.15, -.75), look:V(9, -7.5, -15), fov:42, label:'The window'},
};
const ORDER = ['window', 'desk', 'basket']; // left to right in the room
const HELD = V(.2, 1.14, -.1);
const PAGE_SHOT = {pos:V(.2, 1.3, .42), look:V(.2, 1.125, -.12), fov:27};

async function herRoom(ctx) {
  const set = await ctx.direct('tower', ['mara', 'ines']);
  const shop = workshop(ctx, set), marks = [];
  try {
    const voss = set.actors.ines, mara = set.actors.mara;
    if (mara) mara.root.visible = false; // her own eyes
    clearRoom(shop, set);
    // the jacks the set keeps plugged in: tonight they are pulled, and lie where hers would
    const jacks = set.data.group.children.find(o => o.name === 'prop' && o.position.distanceTo(V(.22, DESK, -.56)) < .05);
    if (jacks) shop.change(jacks, 'visible', false);
    // she stands at her window with her back to you
    const spot = V(-1.15, 0, -2.4);
    if (voss) { voss.place(spot, PI + .25); voss.play('idle_1'); }
    set.looks.ines = V(-6, 1.3, -30);
    const headAt = () => voss ? voss.head(new T.Vector3()) : V(spot.x, 1.6, spot.z);
    skyRim(shop, set, V(spot.x, 1.5, spot.z), 9);
    const lamp = {p:V(.36, 1.04, -.64), power:0, distance:3}; // at the desk lamp's bulb: it burns up as the room wakes
    set.lamp = lamp;
    const awake = set.data.exposure ?? 1;
    shop.change(set.data, 'exposure', awake * .7);

    const lines = exchange(shop);
    const winText = shop.paint(256, 256, (g, w) => {
      g.fillStyle = '#cfc6ae'; g.fillRect(0, 0, w, w);
      g.strokeStyle = 'rgba(30,26,40,.6)'; g.lineWidth = 3;
      const r = rng(3);
      for (let y = 20; y < w; y += 24) scribble(g, r, 14 + r() * 20, y, 150 + r() * 80);
    });
    const basketAt = V(.66, 0, -.14);
    ctx.add(basket(shop, basketAt, winText), set.scene);
    const TEXTS = [['STAY CALM'], ['STAY CALM'], ['THE ORDER WAS MINE.', 'NOT ODA VENN’S.']];
    const balls = [V(.58, .335, -.08), V(.71, .345, -.17), V(.64, .35, -.22)].map((p, i) => {
      const ball = crumpled(shop, winText, 21 + i * 13);
      ball.position.copy(p);
      ball.rotation.set(i, i * 2, 0);
      return {ball, p, open:false};
    });
    const disc = blankDisc(shop);
    const city = cityWave(ctx, shop, set, .4);
    airLamp(ctx, shop, set); // nobody is on the air yet
    // our street: the hole in the grid of lamps, ahead and to the right
    const street = V(24, -11, -32);
    await warm(ctx, set);

    let view = 'desk';
    const look = (name, seconds = 1.3) => { view = name; const v = VIEWS[name]; ctx.cam(v.pos, v.look, v.fov, seconds); };
    look('desk', 0);
    ctx.cue('radio');

    // ---- the screen ----
    const idle = idleClock(ctx);
    const pad = el('div', 'night-pad', ctx.root);
    pad.style.cssText = 'position:absolute;inset:0;pointer-events:auto;touch-action:none';
    const layer = el('div', '', ctx.root);
    layer.style.cssText = 'position:absolute;inset:0;pointer-events:none';
    const hidden = el('p', '', ctx.root);
    hidden.setAttribute('aria-live', 'polite');
    hidden.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)';
    const sides = [-1, 1].map(dir => {
      const b = el('button', 'night-side', ctx.root);
      b.type = 'button';
      b.style.cssText = `position:absolute;${dir < 0 ? 'left' : 'right'}:var(--pad);top:50%;translate:0 -50%;min-height:48px;padding:8px 14px;pointer-events:auto;font:400 clamp(13px,1vw,18px)/1.3 var(--serif);letter-spacing:.1em;text-transform:uppercase;color:#f3ecdd;text-shadow:0 1px 3px #000,0 0 12px #000`;
      b.addEventListener('click', () => turn(dir));
      return b;
    });
    const tray = el('div', 'night-cards', ctx.root);
    tray.style.pointerEvents = 'none';

    let busy = false, woken = false, done = false, pagesRead = 0, drag = null, leave = null;
    const turn = dir => {
      const i = ORDER.indexOf(view) + dir;
      if (busy || !ORDER[i]) return;
      idle.poke();
      writing?.remove();
      look(ORDER[i]);
    };
    ctx.listen(window, 'keydown', e => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); turn(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); turn(1); }
      else if (e.key === 'e' && !busy) { e.preventDefault(); (layer.querySelector('.night-ring:focus') ?? layer.querySelector('.night-ring'))?.click(); }
    }, true);
    let swipe = null;
    pad.addEventListener('pointerdown', e => { swipe = e.clientX; });
    pad.addEventListener('pointerup', e => {
      if (swipe != null && Math.abs(e.clientX - swipe) > 60) turn(e.clientX < swipe ? 1 : -1);
      swipe = null;
    });

    let writing = null;
    const note = text => { writing?.remove(); writing = ctx.writing(text); };
    const ring = (name, at, run) => {
      const b = el('button', 'night-ring', layer);
      b.type = 'button';
      b.setAttribute('aria-label', name);
      b.style.pointerEvents = 'auto';
      return {b, at, run};
    };
    const act = async (fn, {quiet = true} = {}) => {
      busy = true;
      writing?.remove();
      if (quiet) ctx.quiet(); // a cord going home does not cut off the voice the last one woke
      try { await fn(); } finally { busy = false; idle.poke(); }
    };

    // ---- the cords (required) ----
    const floor = new T.Mesh(shop.own(new T.PlaneGeometry(3, 2).rotateX(-PI / 2)));
    floor.position.set(.2, DESK + .05, -.5);
    floor.updateMatrixWorld();
    const seat = line => new Promise(resolve => {
      if (line.home) { resolve(); return; }
      line.home = true;
      const from = line.plug.position.clone(), tilt = line.plug.rotation.z, top = line.socket.clone().setY(line.socket.y + .07);
      let age = 0;
      const off = ctx.frame(dt => {
        age += dt;
        const k = ctx.reducedMotion ? 1 : Math.min(1, age / .55);
        if (k < .65) line.plug.position.lerpVectors(from, top, ease(k / .65));
        else line.plug.position.lerpVectors(top, V(line.socket.x, line.socket.y + .016, line.socket.z), ease((k - .65) / .35));
        line.plug.rotation.z = tilt * (1 - ease(Math.min(1, k / .65)));
        line.draw();
        if (k === 1) { off(); resolve(); }
      });
    }).then(() => {
      ctx.cue('brass');
      let age = 0;
      const off = ctx.frame(dt => {
        age += dt;
        line.glass.emissiveIntensity = Math.min(1, age * 3) * 2.6;
        if (age > .4) off();
      });
      wake(line);
    });
    let plugged = 0, dragged = false;
    const wake = line => {
      plugged++;
      const goal = awake * (.7 + .1 * plugged);
      let age = 0;
      const from = set.data.exposure;
      const off = ctx.frame(dt => {
        age += dt;
        set.data.exposure = from + (goal - from) * Math.min(1, age / 1.2);
        if (age > 1.2) off();
      });
      if (line.name === 'KITCHENS') city.level(.75);
      if (line.name === 'GATES') ctx.cue('rotate');
      if (line.name === 'CALLS') { ctx.cue('phone'); ctx.say('r1').catch(() => {}); }
      if (plugged === 3) {
        woken = true;
        city.level(1);
        lightning(ctx, set);
        ctx.tip('What was she going to say tonight? Look around.');
        offer();
      }
    };
    ctx.frame(() => { lamp.power = .25 * plugged + (view === 'basket' || busy ? .5 : 0); });
    const grab = line => e => {
      if (busy || line.home) return;
      e.preventDefault();
      dragged = false;
      drag = {line, x:e.clientX, y:e.clientY, moved:false};
    };
    ctx.listen(window, 'pointermove', e => {
      if (!drag) return;
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) drag.moved = true;
      if (!drag.moved) return;
      const hit = ctx.pick(e, [floor]);
      if (!hit) return;
      drag.line.plug.position.set(T.MathUtils.clamp(hit.point.x, -.25, .65), DESK + .075, T.MathUtils.clamp(hit.point.z, -.75, -.35));
      drag.line.draw();
    });
    ctx.listen(window, 'pointerup', () => {
      if (!drag) return;
      const {line, moved} = drag;
      drag = null;
      if (!moved) return; // the click that follows seats it
      dragged = true; // and the click that follows a drag does nothing
      if (line.plug.position.distanceTo(line.socket) < .14) seat(line);
      else { line.plug.position.copy(line.start); line.draw(); }
    });

    // ---- the pages ----
    const flatStack = [];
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
    const facing = () => new T.Euler(Math.atan2(PAGE_SHOT.pos.y - HELD.y, PAGE_SHOT.pos.z - HELD.z) * -1, 0, 0);
    const smooth = item => act(async () => {
      const written = TEXTS[pagesRead];
      item.open = true;
      const sheet = item.ball;
      const art = pageArt(shop, written, 31 + pagesRead * 7);
      ctx.cam(PAGE_SHOT.pos, PAGE_SHOT.look, PAGE_SHOT.fov, 1.1);
      ctx.cue('ink');
      await fly(sheet, HELD, facing(), 1);
      // it is her own paper that shows as it opens
      sheet.material.map = sheet.material.emissiveMap = art;
      const b = el('button', 'night-btn', ctx.root, 'Smooth it flat');
      b.type = 'button';
      let opened = 0;
      await ctx.hold(b, {seconds:1.6, onProgress:p => {
        if (p > opened + .24 || p < opened - .3) { opened = p; ctx.cue('ink'); }
        sheet.userData.open(p * .97);
      }});
      b.remove();
      sheet.userData.open(1);
      ctx.cue('ink');
      pagesRead++;
      hidden.textContent = written.join(' ');
      await ctx.wait(pagesRead < 3 ? 1.9 : 3.2);
      if (pagesRead === 1) {
        if (voss) turnTo(ctx, voss, PI - .7);
        set.looks.ines = V(.2, 1.3, .4);
        await ctx.say('r2');
      }
      if (pagesRead < 3) {
        const n = pagesRead - 1;
        flatStack.push(sheet);
        ctx.cue('ink');
        await fly(sheet, V(-.42 + n * .02, DESK + .013 + n * .002, -.52), new T.Euler(-PI / 2, 0, .3 - n * .45, 'XYZ'), .9);
        look('basket', 1.1);
        ctx.tip(pagesRead === 1 ? 'There are more.' : 'One more on top.');
      } else await truth(sheet);
    });
    const truth = async sheet => {
      ctx.tip('');
      await ctx.say('t1');
      // every ball in the basket is this page
      ctx.cam(V(.3, 1.05, .46), V(.66, .2, -.15), 30, 2.2);
      sheet.visible = false;
      await ctx.say('t2');
      await ctx.wait(1.2);
      ctx.cam(V(.1, 1.62, -.75), V(spot.x, 1.52, spot.z), 22, 1.6);
      if (voss) turnTo(ctx, voss, PI / 2 + .35, 2.2); // her profile against the glass
      set.looks.ines = V(2, 1.5, -2);
      await ctx.say('t3');
      await ctx.wait(.7);
      await ctx.say('t4');
      await ctx.wait(1.6);
      sheet.visible = true;
      ctx.cam(PAGE_SHOT.pos, PAGE_SHOT.look, PAGE_SHOT.fov, 1.2);
      await ctx.wait(.8);
      const keep = el('button', 'night-btn', ctx.root, 'Keep it');
      keep.type = 'button';
      const back = el('button', 'night-skip', ctx.root, 'Put it back');
      back.type = 'button';
      back.style.opacity = '.9';
      const kept = await Promise.race([
        ctx.hold(keep, {seconds:1.4, idle:0, onProgress:p => { sheet.position.y = HELD.y - p * .035; sheet.scale.setScalar(1 - p * .12); }}).then(() => true),
        new Promise(resolve => {
          back.addEventListener('click', () => resolve(false));
          const off = ctx.frame(() => { if (idle.seconds > 14) { off(); resolve(false); } });
        }),
      ]);
      keep.remove();
      back.remove();
      if (kept) {
        marks.push('page');
        ctx.cue('ink');
        await fly(sheet, V(.04, .82, .25), new T.Euler(-1.4, .4, .5), 1);
        sheet.visible = false;
      } else {
        sheet.scale.setScalar(1);
        await fly(sheet, V(-.36, DESK + .02, -.5), new T.Euler(-PI / 2, 0, -.1, 'XYZ'), .9);
      }
      look('desk', 1.6);
      if (voss) turnTo(ctx, voss, PI - .5, 2);
      set.looks.ines = V(.1, 1.3, .3);
      ctx.tip('');
    };

    // ---- the disc and the window ----
    let heard = false;
    const readDisc = () => act(async () => {
      ctx.cam(V(-.18, 1.3, -.05), V(-.2, DESK, -.55), 24, 1);
      ctx.cue('select');
      note('NINE YEARS AGO.\nNOT RECORDED.');
      await ctx.wait(3.4);
      writing?.remove();
      look(view, 1);
    });
    let found = false;
    const findWindow = () => act(async () => {
      const b = el('button', 'night-btn', ctx.root, 'Find your window');
      b.type = 'button';
      const far = VIEWS.window, at = street.clone();
      await ctx.hold(b, {seconds:2, onProgress:p => {
        const k = ease(p);
        ctx.cam(far.pos, far.look.clone().lerp(at, k), far.fov - k * 24, 0);
      }});
      b.remove();
      found = true;
      ctx.cam(far.pos, at, 18, 0);
      await ctx.wait(.9);
      await ctx.say('r3');
      await ctx.wait(.8);
      look('window', 1.4);
    });

    // ---- the things, and where they are on the screen ----
    const things = [
      ...lines.map(line => {
        const thing = ring('Push the ' + line.name.toLowerCase() + ' cord home', () => line.plug.position, () => act(() => seat(line), {quiet:false}));
        thing.view = 'desk';
        thing.gone = () => line.home;
        thing.b.addEventListener('pointerdown', grab(line));
        return thing;
      }),
      ...balls.map(item => Object.assign(ring('Pick up a balled page', () => item.ball.position, () => smooth(item)),
        {view:'basket', gone:() => item.open})),
      Object.assign(ring('Look at the recording disc', () => disc, () => { heard = true; return readDisc(); }),
        {view:'desk', gone:() => heard || !woken}),
      Object.assign(ring('Look for your window', () => street, findWindow),
        {view:'window', gone:() => found}),
    ];
    for (const thing of things) thing.b.addEventListener('click', () => {
      if (!busy && !dragged) thing.run().catch(() => {});
      dragged = false;
    });

    // ---- the asks, and the way out ----
    const asks = [['Do you sleep here?', 'r4'], ['What will you say?', 'r5']];
    const card = (label, onClick) => {
      const b = el('button', 'night-card', tray, `<span><strong>${label}</strong></span>`);
      b.type = 'button';
      b.style.cssText = 'pointer-events:auto;flex:0 1 auto';
      b.addEventListener('click', () => { if (!busy) onClick(b); });
      return b;
    };
    const offer = () => {
      for (const [label, key] of asks) {
        card(label, b => act(async () => {
          b.remove();
          if (voss) turnTo(ctx, voss, .65, 1.2);
          set.looks.ines = V(.1, 1.45, .4);
          const was = view;
          ctx.cam(V(.05, 1.66, -.2), headAt().add(V(.1, -.1, 0)), 22, 1);
          await ctx.say(key);
          await ctx.wait(.5);
          look(was, 1);
        }));
      }
      card('Stand with her at the desk', () => { done = true; leave?.(); });
    };
    ctx.tip('What was she going to say tonight? Drag the three cords home.');

    const box = () => ctx.root.getBoundingClientRect();
    ctx.frame(() => {
      const size = box();
      for (const thing of things) {
        const p = ctx.screen(thing.at());
        const show = !busy && !thing.gone() && view === thing.view && p?.seen;
        thing.b.hidden = !show;
        if (!show) continue;
        // the picture breathes; the ring only moves when the thing really has
        const x = Math.min(size.width - 30, Math.max(30, p.x));
        if (!thing.put || Math.hypot(x - thing.put.x, p.y - thing.put.y) > 3) {
          thing.put = {x, y:p.y};
          thing.b.style.translate = `${Math.round(x)}px ${Math.round(p.y)}px`;
        }
      }
      const i = ORDER.indexOf(view);
      sides.forEach((b, side) => {
        const to = ORDER[i + (side ? 1 : -1)];
        b.hidden = busy || !to;
        if (to) b.textContent = side ? VIEWS[to].label + '  ›' : '‹  ' + VIEWS[to].label;
      });
      tray.hidden = busy;
      // nobody is kept waiting
      if (busy || drag) return;
      const next = lines.find(line => !line.home);
      if (next && idle.seconds > 14) { idle.poke(); look('desk'); seat(next); }
      else if (woken && idle.seconds > 30) { done = true; leave?.(); }
    });
    await new Promise(resolve => {
      if (done) resolve();
      leave = resolve;
      ctx.signal.addEventListener('abort', resolve, {once:true});
    });
    return {marks};
  } finally {
    shop.end();
  }
}

// ---------- on air ----------

/** A stand-in for the talk key (owner B): hold it, or Space; a quick click keeps it down until the next. */
function talkKey(ctx) {
  const verb = ctx.reducedMotion ? 'Press' : 'Hold', off = ctx.reducedMotion ? 'Press again' : 'Let go';
  const key = el('button', 'night-key', ctx.root, `<span><i class="night-lamp"></i> <b>${verb} to talk</b></span><small>${verb}: you are on air. ${off}: you hear them.</small>`);
  key.type = 'button';
  key.hidden = true;
  const lamp = key.querySelector('.night-lamp'), words = key.querySelector('b');
  let down = false, since = 0, now = 0;
  const changed = new Set();
  const set = value => {
    if (down === value) return;
    down = value;
    since = now;
    key.toggleAttribute('data-down', down);
    key.setAttribute('aria-pressed', String(down));
    lamp.classList.toggle('on', down);
    words.textContent = down ? 'On air' : verb + ' to talk';
    ctx.cue(down ? 'radio' : 'select');
    for (const fn of [...changed]) fn(down);
  };
  ctx.frame(dt => { now += dt; });
  const press = () => { if (!ctx.paused && !key.hidden) set(!down); };
  const release = () => { if (!ctx.reducedMotion && down && now - since > .3) set(false); };
  key.addEventListener('pointerdown', e => { e.preventDefault(); press(); });
  key.addEventListener('click', e => { if (e.detail === 0) press(); }); // a screen reader's press: it toggles
  ctx.listen(window, 'pointerup', release);
  ctx.listen(window, 'pointercancel', release);
  const space = e => e.code === 'Space' || (e.key === 'Enter' && e.target === key);
  ctx.listen(window, 'keydown', e => {
    if (!space(e) || key.hidden) return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat) press();
  }, true);
  ctx.listen(window, 'keyup', e => { if (space(e) && !key.hidden) { e.preventDefault(); release(); } }, true);
  return {
    el:key,
    get down() { return down; },
    set,
    show(on) { key.hidden = !on; },
    on(fn) { changed.add(fn); return () => changed.delete(fn); },
    /** Resolves when the key is (or goes) `state`. After `idle` seconds it goes there by itself. */
    until(state, idle = 14) {
      return new Promise(resolve => {
        if (down === state) { resolve(); return; }
        let age = 0;
        const off = ctx.frame(dt => { age += dt; if (idle && age >= idle) set(state); });
        const on = value => { if (value !== state) return; off(); changed.delete(on); resolve(); };
        changed.add(on);
      });
    },
  };
}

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

    const LAMP = {pos:V(.52, 1.18, -.2), look:V(.08, 1.0, -.8), fov:27};
    const SHOULDER = {pos:V(.55, 2.4, 2.1), look:V(-.2, -.35, -5), fov:46};
    const HANDS = {pos:V(-.72, 1.22, -.1), look:V(-.2, .93, -.66), fov:30};
    const EYES = {pos:V(.3, 1.6, -1.55), look:V(-.24, 1.56, -.25), fov:17};
    const cam = (shot, seconds) => ctx.cam(shot.pos, shot.look, shot.fov, seconds);
    cam(LAMP, 0);
    cam({pos:LAMP.pos.clone().add(V(-.06, .01, -.05)), look:LAMP.look, fov:LAMP.fov}, 5);

    const key = talkKey(ctx);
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
    cam(SHOULDER, 2);
    key.show(true);
    ctx.tip('The whole city is listening. Hold: you talk. Let go: you listen.');
    await key.until(true);
    ctx.tip('');

    // ---- the cards, one at a time, while the key is down ----
    const cards = [['t6', 30], ['t7', 62], [played ? 't8' : 't9', 90]]; // metres of city that have heard her
    const LABEL = {t6:'This is Mara Venn. I carry the lanterns home.', t7:'The sea wall breaks at two. Get to high ground.',
      t8:'Oda Venn held that wheel as long as she could.', t9:'Nobody here can tell you what Oda Venn did.'};
    let sent = 0;
    for (const [line, lights] of cards) {
      for (;;) {
        await key.until(true);
        const tray = el('div', 'night-cards', ctx.root);
        const b = el('button', 'night-card', tray, `<span class="number">1</span><span><strong>${LABEL[line]}</strong></span>`);
        b.type = 'button';
        const picked = await new Promise(resolve => {
          let age = 0;
          const off = [];
          const end = value => { off.forEach(f => f()); tray.remove(); resolve(value); };
          b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); end(true); });
          b.addEventListener('click', () => end(true));
          off.push(ctx.listen(window, 'keydown', e => { if (e.key === '1' && !e.repeat) { e.preventDefault(); e.stopPropagation(); end(true); } }, true));
          off.push(ctx.frame(dt => { age += dt; if (age > 14) end(true); }));
          off.push(key.on(down => { if (!down) end(false); }));
        });
        if (picked) break;
        ctx.tip('Hold the key to talk.');
      }
      ctx.tip('');
      ctx.cue('select');
      const speaking = ctx.say(line);
      city.to(lights);
      const breathing = ctx.frame(() => city.voice());
      if (sent === 1) lightning(ctx, set);
      cam(sent === 2 ? EYES : SHOULDER, sent === 2 ? 2.4 : 1.4);
      await speaking;
      breathing();
      sent++;
      await ctx.wait(.5);
    }

    // ---- let go, and someone answers ----
    cam(SHOULDER, 1.2);
    ctx.tip('Let go. Listen.');
    await key.until(false, 9);
    ctx.tip('');
    await ctx.wait(.5);
    ctx.cue('phone');
    cam(LAMP, 1.6);
    await ctx.say('t11');
    await ctx.wait(.4);
    ctx.tip('Hold: say it again.');
    await key.until(true, 9);
    ctx.tip('');
    cam(HANDS, 1.1);
    await ctx.wait(1.1);

    // Teo, on the loudspeaker, into your open microphone
    let age = 0, inTime = false;
    ctx.cue('radio');
    const speaking = ctx.say('t12');
    const stopCounting = ctx.frame(dt => { age += dt; });
    const grace = ctx.timers ? 2 * ctx.timers : Infinity; // no clock with timers off, twice as long with long ones
    const off = key.on(down => { if (!down && age <= grace) inTime = true; });
    if (!key.down) inTime = true; // she let go before he got a word out
    await speaking;
    await ctx.wait(.3);
    stopCounting();
    off();
    if (inTime && sent >= 2) marks.push('aired');
    if (key.down) { await key.until(false, 2); }
    key.show(false);
    cam(SHOULDER, 2);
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
  {id:'tower', at:[{node:'spire-entry', line:0}], run:herRoom},
  {id:'onair', at:['spire-case', 'spire-calls', 'spire-orders'].map(node => ({node, line:0})),
    if:state => !state.flags.spirePatch, run:onAir},
];
