// The ferry pieces' own things (ferries.js): a rope, a hand lamp on a pole, ship's blankets that drape
// over whoever is there, a wet biscuit tin of sealed letters, and the camera the hands are posed against.
import * as T from 'three';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const smooth = k => { const t = Math.min(1, Math.max(0, k)); return t * t * (3 - 2 * t); };

/** Seeded, so every run's cloth and paper wear the same creases. */
function noise(seed) {
  let s = seed >>> 0 || 1;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

function canvasMap(w, h, draw, {repeat = false} = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  if (repeat) map.wrapS = map.wrapT = T.RepeatWrapping;
  return map;
}

function speckle(g, w, h, r, count, colors, size = 2) {
  for (let i = 0; i < count; i++) {
    g.fillStyle = colors[r() * colors.length | 0];
    g.fillRect(r() * w, r() * h, 1 + r() * size, 1 + r() * size);
  }
}

/** Everything a piece makes: meshes to add, and their geometry and maps given back when it ends. */
export function createProps(ctx, set) {
  const owned = [];
  const own = o => (owned.push(o), o);
  const std = options => own(new T.MeshStandardMaterial(options));
  const mesh = (geometry, material, shadow = true) => {
    const m = new T.Mesh(own(geometry), material);
    m.castShadow = m.receiveShadow = shadow;
    return m;
  };
  const add = object => ctx.add(object, set.scene);
  ctx.signal.addEventListener('abort', () => queueMicrotask(() => owned.forEach(o => o.dispose())), {once:true});
  return {own, std, mesh, add, dispose:() => owned.forEach(o => o.dispose())};
}

/**
 * The camera of a piece, kept here too so a hand can be posed against it. cam(pos, look, fov, seconds).
 * sway(x, y) knocks it for a moment (a heeling deck).
 */
export function createCameraRig(ctx) {
  const camera = new T.PerspectiveCamera(35, 2.39, .08, 600);
  const now = {p:V(), look:V(), fov:35};
  let from = null, to = null, t = 0, secs = 0, knock = 0, knockX = 0, knockY = 0, time = 0;
  const apply = () => {
    const k = !secs || ctx.reducedMotion ? 1 : smooth(t / secs);
    now.p.lerpVectors(from.p, to.p, k);
    now.look.lerpVectors(from.look, to.look, k);
    now.fov = T.MathUtils.lerp(from.fov, to.fov, k);
    const roll = knock > 0 && !ctx.reducedMotion ? Math.sin(time * 6.5) * knock : 0;
    const pos = now.p.clone().add(V(roll * knockX * .4, roll * knockY, 0));
    const look = now.look.clone().add(V(roll * knockX, roll * knockY * 2.2, 0));
    ctx.cam(pos, look, now.fov, 0);
    camera.position.copy(pos);
    camera.fov = now.fov;
    camera.lookAt(look);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  };
  ctx.frame(dt => {
    if (!to) return;
    time += dt;
    t += dt;
    knock = Math.max(0, knock - dt * .12);
    apply();
  });
  return {
    camera,
    cam(pos, look, fov = 35, seconds = 0) {
      const next = {p:V(...pos), look:V(...look), fov};
      from = to ? {p:now.p.clone(), look:now.look.clone(), fov:now.fov} : next;
      to = next;
      t = 0;
      secs = seconds;
      apply();
    },
    sway(x = .05, y = .03) { knock = .1; knockX = x * 10; knockY = y * 10; },
    /** A point in front of the camera: x, y in picture units (-1..1), depth in metres. */
    at(x, y, depth, into = V()) {
      const tan = Math.tan(camera.fov * Math.PI / 360);
      return into.set(x * tan * camera.aspect * depth, y * tan * depth, -depth).applyMatrix4(camera.matrixWorld);
    },
  };
}

/**
 * Build what a set can now show before it is first drawn (the film draws into an HDR target, so compile
 * for one), hidden things included: no freeze when the blanket, the tin or a hand first appears.
 */
export async function warm(ctx, set, camera) {
  const renderer = ctx.renderer;
  if (!renderer?.compileAsync) return;
  const target = new T.WebGLRenderTarget(1, 1, {type:T.HalfFloatType}), was = renderer.getRenderTarget();
  const hidden = [];
  set.scene.traverse(o => { if (!o.visible && !o.isLight && !o.name.startsWith('townsfolk')) { hidden.push(o); o.visible = true; } });
  renderer.setRenderTarget(target);
  const built = renderer.compileAsync(set.scene, camera);
  renderer.setRenderTarget(was);
  for (const o of hidden) o.visible = false;
  await built.catch(error => console.warn('Afterlight ferry warm', error));
  target.dispose();
}

// ---- rope ----
export function createRope(props, {radius = .02, segments = 72, sides = 7} = {}) {
  const map = props.own(canvasMap(64, 64, (g, w, h) => {
    const r = noise(5);
    g.fillStyle = '#8a734c';
    g.fillRect(0, 0, w, h);
    for (let i = -2; i < 6; i++) { // the lay of three strands
      g.strokeStyle = '#4a3b24';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(i * 16, 0);
      g.lineTo(i * 16 + 32, h);
      g.stroke();
      g.strokeStyle = '#c4ab7c';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(i * 16 + 8, 0);
      g.lineTo(i * 16 + 40, h);
      g.stroke();
    }
    speckle(g, w, h, r, 500, ['#3a2d1a88', '#d8c49a66'], 1);
  }, {repeat:true}));
  const material = props.std({map, roughness:.62, color:0xb8ab90});
  const count = (segments + 1) * (sides + 1);
  const geometry = new T.BufferGeometry();
  const position = new Float32Array(count * 3), normal = new Float32Array(count * 3), uv = new Float32Array(count * 2), index = [];
  for (let i = 0; i < segments; i++) for (let j = 0; j < sides; j++) {
    const a = i * (sides + 1) + j, b = a + sides + 1;
    index.push(a, b, a + 1, b, b + 1, a + 1);
  }
  geometry.setAttribute('position', new T.BufferAttribute(position, 3).setUsage(T.DynamicDrawUsage));
  geometry.setAttribute('normal', new T.BufferAttribute(normal, 3).setUsage(T.DynamicDrawUsage));
  geometry.setAttribute('uv', new T.BufferAttribute(uv, 2).setUsage(T.DynamicDrawUsage));
  geometry.setIndex(index);
  const rope = props.mesh(geometry, material);
  rope.frustumCulled = false;
  const tangent = V(), side = V(), up = V(), point = V(), next = V();
  /** Run the rope through these points (at least two). */
  rope.userData.run = points => {
    const lengths = [0];
    for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + points[i].distanceTo(points[i - 1]));
    const total = lengths.at(-1) || 1;
    const sample = (d, into) => {
      let i = 1;
      while (i < points.length - 1 && lengths[i] < d) i++;
      const span = lengths[i] - lengths[i - 1] || 1;
      return into.lerpVectors(points[i - 1], points[i], Math.min(1, Math.max(0, (d - lengths[i - 1]) / span)));
    };
    side.set(0, 0, 1);
    for (let i = 0; i <= segments; i++) {
      const d = total * i / segments;
      sample(d, point);
      sample(Math.min(total, d + total / segments), next);
      if (i < segments) tangent.copy(next).sub(point).normalize();
      up.crossVectors(tangent, side).normalize();
      if (up.lengthSq() < .5) up.set(0, 1, 0);
      side.crossVectors(up, tangent).normalize();
      for (let j = 0; j <= sides; j++) {
        const a = j / sides * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = (i * (sides + 1) + j);
        const nx = up.x * c + side.x * s, ny = up.y * c + side.y * s, nz = up.z * c + side.z * s;
        position.set([point.x + nx * radius, point.y + ny * radius, point.z + nz * radius], k * 3);
        normal.set([nx, ny, nz], k * 3);
        uv.set([d / (radius * 6), j / sides], k * 2);
      }
    }
    for (const name of ['position', 'normal', 'uv']) geometry.attributes[name].needsUpdate = true;
  };
  return rope;
}

/** A sag between two points: `drop` metres at the middle. */
export function sag(a, b, drop, steps = 10, floor = -Infinity) {
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = V().lerpVectors(a, b, t);
    p.y -= Math.sin(Math.PI * t) * drop;
    if (p.y < floor) p.y = floor;
    out.push(p);
  }
  return out;
}

// ---- the lamp held out over the water ----
export function createHandLamp(props) {
  const group = new T.Group();
  const brass = props.std({color:0x8a6a34, roughness:.38, metalness:.9});
  const soot = props.std({color:0x1b1a18, roughness:.6, metalness:.5});
  const glass = props.own(new T.MeshStandardMaterial({color:0xffc98a, emissive:0xff9a3c, emissiveIntensity:1.4,
    transparent:true, opacity:.55, roughness:.1, depthWrite:false}));
  const flame = props.own(new T.MeshBasicMaterial({color:new T.Color(5, 2.9, 1.2)}));
  const body = new T.Group();
  const base = props.mesh(new T.LatheGeometry([[0, 0], [.075, 0], [.085, .02], [.06, .05], [.045, .065]].map(([x, y]) => new T.Vector2(x, y)), 20), brass);
  const top = props.mesh(new T.LatheGeometry([[.05, .2], [.075, .22], [.05, .26], [.02, .275], [.02, .3], [0, .31]].map(([x, y]) => new T.Vector2(x, y)), 20), brass);
  const globe = props.mesh(new T.LatheGeometry([[.043, .065], [.062, .11], [.06, .16], [.048, .2]].map(([x, y]) => new T.Vector2(x, y)), 20), glass, false);
  const fire = props.mesh(new T.SphereGeometry(.014, 10, 8).scale(1, 1.9, 1), flame, false);
  fire.position.y = .12;
  body.add(base, top, globe, fire);
  for (let i = 0; i < 4; i++) {
    const wire = props.mesh(new T.CylinderGeometry(.004, .004, .2, 5), soot, false);
    const a = i * Math.PI / 2 + .4;
    wire.position.set(Math.cos(a) * .07, .14, Math.sin(a) * .07);
    body.add(wire);
  }
  const bail = props.mesh(new T.TorusGeometry(.055, .005, 6, 24, Math.PI), soot, false);
  bail.position.y = .3;
  body.add(bail);
  body.position.y = -.36;
  group.add(body);
  group.userData.flame = fire;
  return group;
}

/** A pole from a to b (a boat hook). Returns the mesh; .userData.set(a, b) moves it. */
export function createPole(props, radius = .018) {
  const wood = props.std({color:0x5a4330, roughness:.55});
  const iron = props.std({color:0x2a2a28, roughness:.4, metalness:.8});
  const group = new T.Group();
  const shaft = props.mesh(new T.CylinderGeometry(radius, radius * 1.1, 1, 10), wood);
  const tip = props.mesh(new T.CylinderGeometry(radius * 1.25, radius * 1.25, .12, 10), iron);
  group.add(shaft, tip);
  const d = V(), up = V(0, 1, 0);
  group.userData.set = (a, b) => {
    d.subVectors(b, a);
    const len = d.length();
    shaft.position.lerpVectors(a, b, .5);
    shaft.scale.y = len;
    shaft.quaternion.setFromUnitVectors(up, d.normalize());
    tip.position.copy(b);
    tip.quaternion.copy(shaft.quaternion);
  };
  return group;
}

// ---- ship's blankets ----
const WOOL = [['#56606a', '#9a3b2a'], ['#6a5f4e', '#27414a'], ['#4d5548', '#b08a3c']];
function woolMap(props, i) {
  const [base, stripe] = WOOL[i % WOOL.length];
  return props.own(canvasMap(256, 256, (g, w, h) => {
    const r = noise(40 + i);
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    speckle(g, w, h, r, 9000, ['#00000030', '#ffffff1c', '#20140a30'], 2);
    for (let y = 0; y < h; y += 4) { g.fillStyle = y % 8 ? '#00000014' : '#ffffff0c'; g.fillRect(0, y, w, 2); }
    g.fillStyle = stripe;
    g.fillRect(0, h * .08, w, 9);
    g.fillRect(0, h * .14, w, 4);
    g.fillRect(0, h * .86, w, 4);
    g.fillRect(0, h * .92 - 9, w, 9);
    speckle(g, w, h, r, 2500, [base + '90'], 3);
  }));
}

/**
 * A blanket as a grid. Draped height is the highest of the floor and whatever lies under it (capsules
 * [a, b, radius] in world space), falling away at `slope`. area: {x, z, w, d, yaw, floor}.
 * .userData.set(k, from): k 0 folded where `from` = {p, quaternion} holds it, 1 draped.
 */
export function createBlanket(props, i, area, capsules = []) {
  const nx = 40, nz = 48, {x, z, w, d, yaw = 0, floor = 0, slope = 2.6} = area;
  const r = noise(70 + i * 13);
  const waves = Array.from({length:6}, () => [r() * 14 - 7, r() * 14 - 7, r() * 6.3, .004 + r() * .007]);
  const geometry = new T.PlaneGeometry(w, d, nx, nz).rotateX(-Math.PI / 2);
  const flat = geometry.attributes.position.array.slice();
  const draped = new Float32Array(flat.length);
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const ab = V(), ap = V();
  for (let k = 0; k < flat.length; k += 3) {
    const lx = flat[k], lz = flat[k + 2];
    const wx = x + lx * cos + lz * sin, wz = z - lx * sin + lz * cos;
    let h = floor + .012;
    for (const [a, b, radius] of capsules) {
      ab.subVectors(b, a);
      ap.set(wx - a.x, 0, wz - a.z);
      const flatLength = ab.x * ab.x + ab.z * ab.z;
      const t = flatLength > 1e-6 ? Math.min(1, Math.max(0, (ap.x * ab.x + ap.z * ab.z) / flatLength)) : (ab.y > 0 ? 1 : 0);
      const px = a.x + ab.x * t, py = a.y + ab.y * t, pz = a.z + ab.z * t;
      const dist = Math.hypot(wx - px, wz - pz);
      const top = dist < radius ? py + Math.sqrt(radius * radius - dist * dist) : py - (dist - radius) * slope;
      h = Math.max(h, top);
    }
    let fold = 0;
    for (const [fx, fz, phase, amp] of waves) fold += Math.sin(lx * fx + lz * fz + phase) * amp;
    draped.set([wx + fold * .4, h + Math.abs(fold), wz + fold * .4], k);
  }
  const material = props.std({map:woolMap(props, i), roughness:.95, side:T.DoubleSide});
  const blanket = props.mesh(geometry, material);
  blanket.frustumCulled = false;
  const p = V(), folded = V();
  const position = geometry.attributes.position;
  blanket.userData.set = (k, from = null) => {
    const travel = smooth(k / .85), open = smooth((k - .12) / .88);
    for (let v = 0, n = 0; n < position.count; n++, v += 3) {
      p.fromArray(draped, v);
      if (k < 1 && from) {
        // folded in thirds and then in half: a square thick slab in the arms
        const fx = flat[v] / w, fz = flat[v + 2] / d;
        const tri = t => Math.abs(((t + .5) * 3 % 2 + 2) % 2 - 1) - .5;
        folded.set(tri(fx) * w / 3, .012 * (Math.round((fx + .5) * 3) + Math.round((fz + .5) * 2) * 3) * .45, tri(fz) * d / 4)
          .applyQuaternion(from.quaternion).add(from.p);
        p.set(T.MathUtils.lerp(folded.x, p.x, open), T.MathUtils.lerp(folded.y, p.y, open) + Math.sin(Math.PI * travel) * .16,
          T.MathUtils.lerp(folded.z, p.z, open));
      }
      position.setXYZ(n, p.x, p.y, p.z);
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
  };
  blanket.userData.set(1);
  return blanket;
}

/** What a blanket lies over: a person's limbs as capsules, from their bones. */
export function bodyOf(actor, {head = false, arms = true} = {}) {
  actor.root.updateMatrixWorld(true);
  const bones = actor.person.bones;
  const at = name => bones['Bip01 ' + name].getWorldPosition(V());
  const list = [
    [at('Pelvis'), at('Spine2'), .17], [at('Spine2'), at('Neck'), .14],
    ...['L', 'R'].flatMap(s => [
      [at(s + ' Thigh'), at(s + ' Calf'), .105], [at(s + ' Calf'), at(s + ' Foot'), .075],
      ...(arms ? [[at(s + ' UpperArm'), at(s + ' Forearm'), .07], [at(s + ' Forearm'), at(s + ' Hand'), .055]] : []),
    ]),
  ];
  if (head) list.push([at('Head'), at('Head'), .13]);
  return list;
}

// ---- the tin ----
const HANDS = [
  ['italic 34px "Snell Roundhand", "Segoe Script", cursive', '#1f2a44'],
  ['30px "Courier New", monospace', '#2b2620'],
  ['italic 32px Georgia, serif', '#3a2418'],
  ['34px "Bradley Hand", "Comic Neue", cursive', '#23303a'],
];
const MONTHS = ['JAN', 'MAR', 'APR', 'JUN', 'JUL', 'SEP', 'NOV', 'DEC'];
function envelopeMap(props, i, back) {
  return props.own(canvasMap(512, 340, (g, w, h) => {
    const r = noise(200 + i * 7 + (back ? 3 : 0));
    g.fillStyle = ['#c9bc98', '#d3c8a8', '#bfae8a', '#cfc3a6'][i % 4];
    g.fillRect(0, 0, w, h);
    speckle(g, w, h, r, 2600, ['#6a552e22', '#fff8e01a', '#40301a18'], 2);
    g.strokeStyle = '#6a583844';
    g.lineWidth = 2;
    g.strokeRect(3, 3, w - 6, h - 6);
    // where the sea got at it
    const stain = g.createRadialGradient(w * r(), h, 10, w * .5, h * 1.1, w * .6);
    stain.addColorStop(0, '#54432088');
    stain.addColorStop(.7, '#54432030');
    stain.addColorStop(1, '#54432000');
    g.fillStyle = stain;
    g.fillRect(0, 0, w, h);
    if (back) { // the flap, stuck down and never lifted
      g.beginPath();
      g.moveTo(4, 6);
      g.lineTo(w / 2, h * .62);
      g.lineTo(w - 4, 6);
      g.fillStyle = '#0000000f';
      g.fill();
      g.strokeStyle = '#4a3a2088';
      g.lineWidth = 3;
      g.stroke();
      g.beginPath();
      g.moveTo(4, h - 6);
      g.lineTo(w * .42, h * .5);
      g.moveTo(w - 4, h - 6);
      g.lineTo(w * .58, h * .5);
      g.stroke();
      return;
    }
    const [font, ink] = HANDS[i % HANDS.length];
    g.fillStyle = ink;
    g.font = font.replace(/(\d+)px/, (_, n) => (n * 1.12 | 0) + 'px');
    g.textBaseline = 'alphabetic';
    const tilt = (r() - .5) * .03;
    g.save();
    g.translate(70, 160);
    g.rotate(tilt);
    g.fillText('Mara Venn', 0, 0);
    g.fillText('c/o The Quince', 26, 48);
    g.fillText('South Quay', 52, 96);
    g.restore();
    // stamp and postmark
    g.fillStyle = ['#7a3a32', '#35586a', '#6a6a34'][i % 3];
    g.fillRect(w - 98, 24, 68, 82);
    g.strokeStyle = '#e8ddc0';
    g.setLineDash([5, 4]);
    g.strokeRect(w - 98, 24, 68, 82);
    g.setLineDash([]);
    g.strokeStyle = '#2a262099';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(w - 128, 80, 42, 0, 7);
    g.stroke();
    g.fillStyle = '#2a2620cc';
    g.font = 'bold 19px "Courier New", monospace';
    g.textAlign = 'center';
    g.fillText('BELLWEATHER', w - 128, 70);
    g.fillText(`${3 + i * 3 % 26} ${MONTHS[i % MONTHS.length]}`, w - 128, 96);
  }));
}

/** An envelope, .17 by .112 m, standing on its bottom edge, its address toward +Z. */
export function createEnvelope(props, i) {
  const w = .17, h = .112;
  const edge = props.std({color:0xbfb191, roughness:.9});
  // held up, its face is turned from the chart lamp: a little of the paper's own light stands for the bounce off the table
  const face = envelopeMap(props, i, false);
  const front = props.std({map:face, roughness:.82, emissive:0x4a3f2c, emissiveMap:face});
  const back = props.std({map:envelopeMap(props, i, true), roughness:.82});
  const geometry = new T.BoxGeometry(w, h, .0022).translate(0, h / 2, 0);
  return props.mesh(geometry, [edge, edge, edge, edge, front, back]);
}

/**
 * A biscuit tin, wet from the spray, with sealed letters standing in it. Its front is +Z, the lid is
 * hinged at the back. .userData.lid(k) opens it; .userData.letters are the envelopes, front first.
 */
export function createTin(props) {
  const W = .2, D = .13, H = .085, t = .003;
  const paint = props.own(canvasMap(512, 256, (g, w, h) => {
    const r = noise(9);
    g.fillStyle = '#1e3c46';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#b89a52';
    g.lineWidth = 8;
    g.strokeRect(18, 18, w - 36, h - 36);
    g.lineWidth = 2;
    g.strokeRect(34, 34, w - 68, h - 68);
    g.fillStyle = '#cbb06a';
    g.textAlign = 'center';
    g.font = 'bold 52px Georgia, serif';
    g.fillText('CARVELL’S', w / 2, h * .44);
    g.font = '30px Georgia, serif';
    g.fillText('SHIP BISCUIT', w / 2, h * .66);
    speckle(g, w, h, r, 700, ['#7a4a2a', '#4a2a16', '#9a9a92'], 5);
    for (let i = 0; i < 80; i++) { // chips at the edges, down to the metal and rust
      const edgeY = r() < .5 ? r() * 16 : h - r() * 16;
      g.fillStyle = r() < .5 ? '#6a3a1e' : '#8a8a80';
      g.beginPath();
      g.ellipse(r() * w, edgeY, 3 + r() * 16, 2 + r() * 7, 0, 0, 7);
      g.fill();
    }
  }));
  const painted = props.std({map:paint, roughness:.2, metalness:.45});
  const inside = props.std({color:0x8a877c, roughness:.34, metalness:.85});
  const group = new T.Group();
  const wall = (w, h, d, x, y, z, material = painted) => {
    const m = props.mesh(new T.BoxGeometry(w, h, d), material);
    m.position.set(x, y, z);
    group.add(m);
  };
  wall(W, t, D, 0, t / 2, 0, inside);
  wall(W, H, t, 0, H / 2, D / 2);
  wall(W, H, t, 0, H / 2, -D / 2);
  wall(t, H, D, -W / 2, H / 2, 0);
  wall(t, H, D, W / 2, H / 2, 0);
  const lid = new T.Group();
  lid.position.set(0, H, -D / 2);
  const top = props.mesh(new T.BoxGeometry(W + .008, .012, D + .008), [inside, inside, painted, inside, inside, inside]);
  top.position.set(0, .006, D / 2);
  const rim = props.mesh(new T.BoxGeometry(W + .01, .02, t), painted);
  rim.position.set(0, -.002, D + .005);
  lid.add(top, rim);
  group.add(lid);
  const letters = [];
  for (let i = 0; i < 9; i++) {
    const e = createEnvelope(props, i);
    e.position.set((i % 3 - 1) * .003, t + .001, D / 2 - .016 - i * .011);
    e.rotation.x = -.06 - i * .004;
    e.userData.home = {p:e.position.clone(), q:e.quaternion.clone()};
    letters.push(e);
    group.add(e);
  }
  // beads of spray on the lid
  const water = props.own(new T.MeshStandardMaterial({color:0x9ab4bc, roughness:.02, metalness:.2, transparent:true, opacity:.6}));
  const bead = props.own(new T.SphereGeometry(1, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2));
  const r = noise(3);
  for (let i = 0; i < 46; i++) {
    const m = new T.Mesh(bead, water);
    const size = .0016 + r() * r() * .005;
    m.scale.set(size, size * .6, size);
    m.position.set((r() - .5) * (W - .02), .012, D / 2 + (r() - .5) * (D - .02));
    lid.add(m);
  }
  group.userData = {lid:k => { lid.rotation.x = -1.95 * smooth(k); }, letters, depth:D, height:H};
  return group;
}

// ---- foam where someone is in the water ----
export function createRing(props, seed) {
  const map = props.own(canvasMap(256, 256, (g, w, h) => {
    const r = noise(seed);
    for (let i = 0; i < 1500; i++) {
      const a = r() * 7, d = 34 + (r() * r()) * 88;
      g.fillStyle = `rgba(150,175,180,${.05 + r() * .22 * (1 - (d - 34) / 90)})`;
      g.beginPath();
      g.ellipse(w / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d, 1 + r() * 6, 1 + r() * 2, a + Math.PI / 2, 0, 7);
      g.fill();
    }
  }));
  const material = props.std({map, transparent:true, depthWrite:false, roughness:.5, color:0x8fa2a6});
  const ring = props.mesh(new T.PlaneGeometry(1.3, 1.3).rotateX(-Math.PI / 2), material, false);
  ring.renderOrder = 3;
  return ring;
}
