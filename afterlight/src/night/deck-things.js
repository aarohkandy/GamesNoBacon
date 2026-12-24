// What Sil's deck place puts aboard (deck.js): the bilge pump and the water it takes, the bed under its
// canvas, two pillows and the glove, the crate with the chart and two cups. All its own meshes; dispose() frees them.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const PI = Math.PI;

function rng(seed) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

export function buildDeckThings(ctx, set, gloveShape, {uniform = false} = {}) {
  const made = [];
  const own = x => (made.push(x), x);
  const root = new T.Group();
  root.name = 'sils-deck';
  const r = rng(7);

  // ---------- surfaces ----------
  function canvas(w, h, draw, {color = true, repeat = 0} = {}) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = own(new T.CanvasTexture(c));
    if (color) t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 8;
    if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat, repeat); }
    return t;
  }
  const mat = (o) => own(new T.MeshStandardMaterial(o));
  const mottle = (g, w, h, n, dark, light, size = 6) => {
    for (let i = 0; i < n; i++) {
      g.fillStyle = r() < .5 ? dark : light;
      g.beginPath();
      g.ellipse(r() * w, r() * h, 1 + r() * size, 1 + r() * size * .6, r() * 3, 0, 7);
      g.fill();
    }
  };
  const weave = (base, dark, light, repeat) => canvas(256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 3) { g.fillStyle = r() < .5 ? dark : light; g.fillRect(0, y, w, 1); }
    for (let x = 0; x < w; x += 3) { g.fillStyle = r() < .5 ? dark : light; g.fillRect(x, 0, 1, h); }
    mottle(g, w, h, 900, dark, light, 3);
  }, {repeat});
  const woodMap = canvas(512, 256, (g, w, h) => {
    g.fillStyle = '#5a4330'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2) { g.fillStyle = `rgba(${r() < .5 ? '30,18,10' : '150,115,80'},${r() * .35})`; g.fillRect(0, y + r() * 3, w, 1 + r() * 2); }
    for (let x = 0; x < w; x += 128) { g.fillStyle = '#1d130c'; g.fillRect(x, 0, 4, h); for (const y of [20, h - 20]) { g.beginPath(); g.arc(x + 18, y, 4, 0, 7); g.fill(); } }
    mottle(g, w, h, 500, '#2a1c1044', '#8a6a4a22', 14);
  });
  const wood = mat({map:woodMap, roughness:.62, bumpMap:woodMap, bumpScale:.6});
  const iron = mat({color:0x2a2c2b, roughness:.46, metalness:.75});
  const brass = mat({color:0x9c7c45, roughness:.34, metalness:.9});

  let target = root;
  function mesh(geometry, material, x = 0, y = 0, z = 0, into = target) {
    const m = new T.Mesh(own(geometry), material);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    into.add(m);
    return m;
  }
  const tube = (points, radius, seg = 24, radial = 10) => new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p => V(...p))), seg, radius, radial);
  const rbox = (w, h, d, rad = .012) => new RoundedBoxGeometry(w, h, d, 3, Math.min(rad, w / 2.2, h / 2.2, d / 2.2));

  // ---------- the bilge pump: a wheel to turn, a hose down the hatch and one over the rail ----------
  // built facing +z, then turned to whoever stands at it
  const R = .17, pumpGroup = new T.Group();
  pumpGroup.position.set(-.25, 0, -1.15);
  pumpGroup.rotation.y = -.5;
  root.add(pumpGroup);
  mesh(new T.CylinderGeometry(.11, .14, .06, 24), iron, 0, .03, -.02, pumpGroup);
  mesh(new T.CylinderGeometry(.045, .055, .84, 18), iron, 0, .45, -.02, pumpGroup);
  mesh(new T.CylinderGeometry(.13, .13, .16, 32), iron, 0, .93, 0, pumpGroup).rotation.x = PI / 2;
  mesh(new T.TorusGeometry(.122, .012, 8, 36), brass, 0, .93, .082, pumpGroup);
  for (let i = 0; i < 8; i++) mesh(new T.SphereGeometry(.012, 10, 8), brass, Math.cos(i * PI / 4) * .1, .93 + Math.sin(i * PI / 4) * .1, .084, pumpGroup);
  mesh(new T.CylinderGeometry(.05, .065, .12, 18), brass, 0, 1.1, 0, pumpGroup);
  const canvasHose = mat({color:0x4a4232, roughness:.82});
  mesh(tube([[-.3, .78, -1.22], [-.42, .2, -1.42], [-.8, .045, -1.6], [-1.6, .045, -1.5], [-2.12, .1, -1.55], [-2.2, .9, -1.55], [-2.36, 1.09, -1.55], [-2.49, .93, -1.55]], .036, 80, 10), canvasHose);
  mesh(tube([[-.18, .78, -1.22], [0, .25, -1.4], [.35, .05, -1.6], [.72, .09, -1.8], [.9, .02, -1.86]], .032, 40, 10), canvasHose);
  mesh(new T.TorusGeometry(.04, .009, 8, 20), brass, -2.49, .932, -1.55).rotation.set(PI / 2, -.5, 0);
  const wheel = new T.Group();
  wheel.position.set(0, .93, .12);
  pumpGroup.add(wheel);
  mesh(new T.TorusGeometry(R, .016, 10, 48), brass, 0, 0, 0, wheel);
  for (let i = 0; i < 3; i++) {
    const a = i * PI * 2 / 3 + .35;
    mesh(tube([[0, 0, 0], [Math.cos(a) * R * .55 - Math.sin(a) * .025, Math.sin(a) * R * .55 + Math.cos(a) * .025, .006], [Math.cos(a) * R, Math.sin(a) * R, 0]], .011, 12, 8), brass, 0, 0, 0, wheel);
  }
  mesh(new T.CylinderGeometry(.035, .035, .05, 20), iron, 0, 0, 0, wheel).rotation.x = PI / 2;
  mesh(new T.CylinderGeometry(.01, .01, .1, 10), iron, R, 0, .045, wheel).rotation.x = PI / 2;
  mesh(new T.CylinderGeometry(.022, .026, .085, 14), wood, R, 0, .085, wheel).rotation.x = PI / 2;
  let angle = .9;
  wheel.rotation.z = angle;
  pumpGroup.updateMatrixWorld(true);

  // the water leaving over the side
  const streamMat = mat({color:0x9fc4cc, roughness:.15, metalness:0, transparent:true, opacity:0, depthWrite:false, emissive:0x10282e});
  const stream = mesh(tube([[-2.49, .92, -1.55], [-2.6, .78, -1.55], [-2.7, .35, -1.54], [-2.74, -.4, -1.53], [-2.76, -1.35, -1.53]], .028, 30, 8), streamMat);
  stream.castShadow = false;

  // the water she has taken: a skin over the boards, ragged at the edge, sliding as the hull rolls
  const ripples = canvas(256, 256, (g, w, h) => {
    const data = g.createImageData(w, h), at = (x, y) => Math.sin(x * PI * 2 / w * 3 + Math.sin(y * PI * 2 / h * 2) * 2) + Math.sin(y * PI * 2 / h * 5 + x * PI * 2 / w) * .6 + Math.sin((x + y) * PI * 2 / w * 9) * .25;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, dx = at(x + 1, y) - at(x - 1, y), dy = at(x, y + 1) - at(x, y - 1);
      data.data.set([128 - dx * 200, 128 - dy * 200, 255, 255], i);
    }
    g.putImageData(data, 0, 0);
  }, {color:false, repeat:2});
  const pool = canvas(256, 256, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) {
      const a = r() * 7, q = r() * w * .27, x = w / 2 + Math.cos(a) * q, y = h / 2 + Math.sin(a) * q, s = 20 + r() * 34;
      const fade = g.createRadialGradient(x, y, s * .5, x, y, s);
      fade.addColorStop(0, '#fff'); fade.addColorStop(1, '#fff0');
      g.fillStyle = fade; g.fillRect(x - s, y - s, s * 2, s * 2);
    }
  }, {color:false});
  const bilgeMat = mat({color:0x0b1b20, roughness:.06, metalness:.25, transparent:true, opacity:.82, depthWrite:false, normalMap:ripples, normalScale:new T.Vector2(.5, .5), alphaMap:pool, envMapIntensity:2.2});
  const bilge = mesh(new T.PlaneGeometry(2.9, 3.2), bilgeMat, -.55, .022, -.9);
  bilge.rotation.x = -PI / 2;
  bilge.castShadow = false;

  // ---------- her bed, under canvas, forward of the bench: her lantern burns just past the pillows ----------
  const BED = V(0, 0, -1.55), bedGroup = new T.Group();
  bedGroup.position.copy(BED);
  root.add(bedGroup);
  target = bedGroup;
  for (const z of [1.15, 2.02]) {
    mesh(rbox(.5, .4, .42, .02), wood, -1.52, .2, z);
    for (const y of [.05, .35]) mesh(rbox(.52, .05, .44, .008), wood, -1.52, y, z);
  }
  const ticking = canvas(256, 256, (g, w, h) => {
    g.fillStyle = '#b9ad93'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#3f4a5e';
    for (let x = 8; x < w; x += 32) { g.fillRect(x, 0, 6, h); g.fillRect(x + 10, 0, 2, h); }
    mottle(g, w, h, 500, '#5a4a3022', '#fff8e81a', 12);
  }, {repeat:1});
  mesh(rbox(.96, .15, 1.42, .065), mat({map:ticking, roughness:.92}), -1.74, .52, 1.52);

  const wool = weave('#5c6650', '#2f3628', '#8a9376', 3);
  const blanketGeo = new T.PlaneGeometry(1.2, .86, 60, 44);
  blanketGeo.rotateX(-PI / 2);
  {
    const at = blanketGeo.attributes.position;
    for (let i = 0; i < at.count; i++) {
      let x = at.getX(i);
      const z = at.getZ(i);
      let y = Math.sin(x * 11 + z * 5) * .011 + Math.sin(z * 17 - x * 7) * .008 + Math.max(0, Math.sin((x * .7 + z) * 8)) ** 6 * .03;
      const over = x - .46; // the side toward us hangs down
      if (over > 0) { x = .46 + .05 * Math.sin(Math.min(over, .1) / .1 * PI / 2) + Math.sin(z * 19) * .012; y -= over * 1.35 - .012; }
      // the head end is thrown back into a fold
      const fold = z - .3;
      if (fold > 0) y += Math.sin(Math.min(1, fold / .13) * PI) * .05;
      at.setXYZ(i, x, y, z);
    }
    blanketGeo.computeVertexNormals();
  }
  mesh(blanketGeo, mat({map:wool, bumpMap:wool, bumpScale:1.5, roughness:1, side:T.DoubleSide}), -1.74, .615, 1.3);

  const linen = weave('#cfc6b0', '#a89e88', '#e6ddc8', 2);
  const creases = canvas(256, 256, (g, w, h) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
    g.lineCap = 'round';
    for (let i = 0; i < 40; i++) {
      const x = r() * w, y = r() * h;
      g.strokeStyle = r() < .5 ? '#60606070' : '#a8a8a870';
      g.lineWidth = 2 + r() * 5;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + r() * 60 - 30, y + r() * 60 - 30, x + r() * 90 - 45, y + r() * 90 - 45); g.stroke();
    }
  }, {color:false});
  /** A pillow: two skins meeting in a seam, thick in the middle, pinched at the corners; `dent` where a head lay. */
  function pillow(w, d, thick, dent, material) {
    const n = 34, at = [], uv = [], index = [];
    for (const side of [1, -1]) {
      const base = at.length / 3;
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
        const u = i / n * 2 - 1, v = j / n * 2 - 1;
        const fill = Math.max(0, (1 - u ** 4) * (1 - v ** 4)) ** .55;
        const press = side > 0 ? 1 - dent * Math.exp(-((u + .1) ** 2 + v * v) * 5) : .45;
        at.push(u * w / 2 * (1 - .085 * (1 - v * v)), side * thick / 2 * fill * press + Math.sin(u * 9 + v * 4) * Math.sin(v * 7) * .004 * fill,
          v * d / 2 * (1 - .1 * (1 - u * u)));
        uv.push(i / n, j / n);
      }
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const a = base + j * (n + 1) + i, b = a + 1, c = a + n + 1, e = c + 1;
        if (side > 0) index.push(a, c, b, b, c, e); else index.push(a, b, c, b, e, c);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    return mesh(g, material);
  }
  const linenMat = mat({map:linen, bumpMap:creases, bumpScale:2.2, roughness:.93});
  const sils = pillow(.46, .34, .15, .42, linenMat);
  sils.position.set(-1.99, .652, 1.93);
  sils.rotation.y = .1;
  const hers = pillow(.45, .33, .14, .3, linenMat);
  const REST = V(-1.49, .65, 1.9);
  hers.position.copy(REST);
  hers.rotation.y = -.14;

  // canvas over the head of the bed: two iron uprights, the slack sheet between them and the rail
  mesh(new T.CylinderGeometry(.02, .024, 2, 10), iron, -1.14, 1, .82);
  for (const z of [.82, 2.34]) {
    mesh(tube([[-1.14, 1.98, z], [-1.7, 2.05, z], [-2.36, 1.72, z]], .014, 20, 8), iron);
    mesh(new T.CylinderGeometry(.018, .018, .8, 8), iron, -2.34, 1.34, z);
  }
  mesh(tube([[-1.14, 1.98, 2.34], [-1.75, 1.8, 2.45], [-2.34, 1.3, 2.36]], .007, 16, 5), iron);
  const duck = canvas(256, 256, (g, w, h) => {
    g.fillStyle = '#66583f'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2) { g.fillStyle = `rgba(0,0,0,${r() * .12})`; g.fillRect(0, y, w, 1); }
    g.fillStyle = '#4b402c';
    for (const x of [6, 126, 246]) { g.fillRect(x, 0, 4, h); for (let y = 4; y < h; y += 9) { g.fillStyle = '#9a8a66'; g.fillRect(x + 1, y, 2, 4); g.fillStyle = '#4b402c'; } }
    mottle(g, w, h, 260, '#1a160c30', '#b8a87812', 18);
  });
  const tarp = new T.PlaneGeometry(1.26, 1.56, 30, 30);
  {
    const at = tarp.attributes.position, pos = [];
    for (let i = 0; i < at.count; i++) {
      const u = at.getX(i) / 1.26 + .5, v = at.getY(i) / 1.56 + .5; // u: rail to the uprights, v: along the bed
      const x = -2.38 + u * 1.3;
      const y = 1.73 + Math.sin(u * PI * .62) * .3 + u * .12 - Math.sin(v * PI) * Math.sin(u * PI) * .1
        + Math.sin(v * 23) * .006 * Math.sin(u * PI) - (u > .95 ? (u - .95) * 1.6 + Math.abs(Math.sin(v * PI * 5)) * (u - .95) : 0);
      pos.push(x, y, .8 + v * 1.56);
    }
    tarp.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    tarp.computeVertexNormals();
  }
  const canvasMat = mat({map:duck, bumpMap:duck, bumpScale:1.2, roughness:.78, side:T.DoubleSide});
  mesh(tarp, canvasMat);

  // ---------- the glove: a real hand's shape, knitted, a red bird stitched on the back ----------
  const gloveAt = V(-1.47, .628, 1.83);
  const gloveGroup = new T.Group();
  bedGroup.add(gloveGroup);
  if (gloveShape) {
    const g = own(gloveShape.clone()), p = g.attributes.position, uv = [];
    for (let i = 0; i < p.count; i++) uv.push(p.getX(i) * 14, p.getY(i) * 14);
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    const knit = canvas(128, 128, (c, w, h) => {
      c.fillStyle = '#6f8494'; c.fillRect(0, 0, w, h);
      c.lineWidth = 3; c.lineCap = 'round';
      for (let y = 0; y < h + 8; y += 8) for (let x = 0; x < w; x += 8) {
        c.strokeStyle = r() < .5 ? '#a9bcc8' : '#8499a8';
        c.beginPath(); c.moveTo(x + 1, y - 6); c.lineTo(x + 4, y); c.lineTo(x + 7, y - 6); c.stroke();
      }
    }, {repeat:1});
    const yarn = mat({map:knit, bumpMap:knit, bumpScale:2, roughness:1, side:T.DoubleSide});
    const hand = new T.Mesh(g, yarn);
    hand.castShadow = hand.receiveShadow = true;
    gloveGroup.add(hand);
    // the ribbed cuff it was pulled off by
    const rib = canvas(128, 64, (c, w, h) => {
      c.fillStyle = '#566d80'; c.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 8) { c.fillStyle = '#34485a'; c.fillRect(x, 0, 3, h); }
      c.fillStyle = '#9d2c22'; c.fillRect(0, 10, w, 7);
    });
    const cuff = mesh(new T.CylinderGeometry(.031, .034, .065, 24, 4, true), mat({map:rib, bumpMap:rib, bumpScale:2, roughness:1, side:T.DoubleSide}), 0, -.022, 0, gloveGroup);
    cuff.scale.z = .62;
    // the back of the hand faces -z: lay an embroidered patch on it, vertex by vertex
    const patch = new T.PlaneGeometry(.062, .066, 16, 16), at = patch.attributes.position;
    const ray = new T.Raycaster();
    hand.updateMatrixWorld(true);
    let last = -.02;
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i) - .002, y = at.getY(i) + .052;
      ray.set(V(x, y, -.2), V(0, 0, 1));
      const hit = ray.intersectObject(hand)[0];
      if (hit) last = hit.point.z;
      at.setXYZ(i, x, y, last - .0016);
    }
    patch.computeVertexNormals();
    const birds = canvas(256, 272, (c) => {
      // two birds in red floss: body, two raised wings, a forked tail, laid down in short stitches
      const bird = (x, y, s, turn) => {
        c.save(); c.translate(x, y); c.rotate(turn); c.scale(s, s);
        const shape = new Path2D('M-46 6 C-20 -4 -12 -8 -4 -40 C6 -20 8 -12 14 -8 C26 -30 40 -38 56 -40 C44 -22 36 -6 24 2 L40 2 L26 8 C20 20 2 24 -12 16 L-42 34 L-30 14 L-52 20 Z');
        c.save(); c.clip(shape);
        c.fillStyle = '#8e1b14'; c.fill(shape);
        c.lineWidth = 3.4; c.lineCap = 'round';
        for (let i = 0; i < 260; i++) {
          const px = r() * 120 - 60, py = r() * 90 - 45;
          c.strokeStyle = ['#c9342a', '#b3261d', '#dd4a38', '#7a140f'][(r() * 4) | 0];
          c.beginPath(); c.moveTo(px, py); c.lineTo(px + 9, py - 4); c.stroke();
        }
        c.restore();
        c.fillStyle = '#e8dfca'; c.beginPath(); c.arc(16, -2, 3.2, 0, 7); c.fill();
        c.restore();
      };
      bird(118, 92, 1.45, -.25);
      bird(152, 196, 1.05, .2);
    });
    const stitched = mesh(patch, mat({map:birds, transparent:true, depthWrite:false, roughness:.7, side:T.DoubleSide,
      emissive:0x1c0503, polygonOffset:true, polygonOffsetFactor:-4}), 0, 0, 0, gloveGroup);
    stitched.castShadow = false;
  } else mesh(rbox(.09, .03, .15, .015), mat({color:0x6f8494, roughness:1}), 0, .06, 0, gloveGroup);
  // flat on the ticking, back up, fingers toward the rail and the head end
  const lie = new T.Quaternion().setFromEuler(new T.Euler(PI / 2, 0, .95, 'YXZ'));
  gloveGroup.position.copy(gloveAt);
  gloveGroup.quaternion.copy(lie);

  // ---------- beside Sil: a crate, the chart, two cups, a lamp ----------
  target = root;
  mesh(rbox(.62, .5, .52, .02), wood, 1.66, .25, -.3);
  for (const y of [.04, .48]) mesh(rbox(.65, .05, .55, .008), wood, 1.66, y, -.3);
  const chartMap = canvas(1024, 768, (g, w, h) => {
    g.fillStyle = '#cdbf9b'; g.fillRect(0, 0, w, h);
    mottle(g, w, h, 1600, '#7a643c14', '#efe6c81c', 16);
    // water and land, as an old harbour sheet prints them
    g.fillStyle = '#a9b7ae';
    g.beginPath(); g.moveTo(0, 250); g.bezierCurveTo(200, 190, 290, 420, 470, 350); g.bezierCurveTo(640, 290, 700, 90, 1024, 150);
    g.lineTo(1024, 540); g.bezierCurveTo(820, 500, 700, 640, 520, 590); g.bezierCurveTo(330, 540, 180, 680, 0, 620); g.fill();
    g.strokeStyle = '#4b4230'; g.lineWidth = 3; g.stroke();
    g.strokeStyle = '#4b423055'; g.lineWidth = 1.5;
    for (const [dy, a] of [[26, 1], [-22, 1], [54, .6]]) {
      g.globalAlpha = a; g.beginPath(); g.moveTo(0, 440 + dy); g.bezierCurveTo(230, 330 + dy, 420, 560 + dy, 620, 430 + dy); g.bezierCurveTo(760, 340 + dy, 880, 300 + dy, 1024, 340 + dy); g.stroke();
    }
    g.globalAlpha = 1;
    g.strokeStyle = '#4b423033'; g.lineWidth = 1;
    for (let x = 64; x < w; x += 128) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 64; y < h; y += 128) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.fillStyle = '#3c3322'; g.font = 'italic 19px Georgia, serif';
    for (let i = 0; i < 90; i++) g.fillText(String(1 + ((r() * 14) | 0)), 30 + r() * 960, 260 + r() * 330);
    g.font = '700 30px Georgia, serif'; g.fillText('B E L L W E A T H E R   R E A C H', 70, 70);
    g.font = 'italic 22px Georgia, serif'; g.fillText('soundings in feet, at lowest springs', 70, 104); g.fillText('Upper Orchards', 744, 110);
    // the orchards: rows of small printed crowns
    g.strokeStyle = '#4d5b38'; g.lineWidth = 2.5;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(752 + i * 30 + (j % 2) * 12, 140 + j * 26, 7, 0, 7); g.stroke(); }
    // grease pencil: the run, ringed twice, and the word
    g.strokeStyle = '#8f1d14'; g.lineCap = 'round'; g.lineWidth = 9;
    g.setLineDash([26, 18]); g.beginPath(); g.moveTo(150, 480); g.bezierCurveTo(360, 420, 560, 520, 700, 340); g.lineTo(830, 215); g.stroke(); g.setLineDash([]);
    for (const k of [0, 1]) { g.beginPath(); g.ellipse(838 + k * 6, 178 - k * 5, 128 - k * 8, 80 + k * 6, -.08 + k * .12, .2 + k, 6.4 + k); g.stroke(); }
    g.save(); g.translate(560, 232); g.rotate(-.08); g.fillStyle = '#8f1d14'; g.font = '700 66px "Bradley Hand", "Marker Felt", "Comic Sans MS", cursive'; g.fillText('SUNDAYS', -40, 0); g.restore();
    // rings from a wet cup, and the folds
    g.strokeStyle = '#6a4a2238'; g.lineWidth = 7; g.beginPath(); g.arc(250, 650, 52, 0, 5.4); g.stroke(); g.beginPath(); g.arc(300, 668, 52, 1, 6); g.stroke();
    for (const x of [w / 3, w * 2 / 3]) { const f = g.createLinearGradient(x - 14, 0, x + 14, 0); f.addColorStop(0, '#0000'); f.addColorStop(.5, '#4a3a1c40'); f.addColorStop(.62, '#fff6d830'); f.addColorStop(1, '#0000'); g.fillStyle = f; g.fillRect(x - 14, 0, 28, h); }
  });
  const sheet = new T.PlaneGeometry(.6, .45, 30, 20);
  {
    const at = sheet.attributes.position;
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i), y = at.getY(i);
      at.setZ(i, Math.abs(Math.sin((x + .3) / .2 * PI)) * .006 + Math.max(0, x - .24) * .3 * Math.max(0, -y) * 1.6);
    }
    sheet.computeVertexNormals();
  }
  const chart = mesh(sheet, mat({map:chartMap, roughness:.82}), 1.64, .512 + .012, -.31);
  chart.rotation.set(-PI / 2, 0, -.34);

  const enamel = canvas(256, 128, (g, w, h) => {
    g.fillStyle = '#d9d4c4'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#23365a'; g.fillRect(0, 0, w, 9);
    mottle(g, w, h, 120, '#4a3a2a1c', '#ffffff22', 7);
  });
  const enamelMat = mat({map:enamel, roughness:.22, side:T.DoubleSide});
  const chipMat = mat({color:0x17120e, roughness:.55, metalness:.5});
  const scratched = canvas(256, 256, (g, w, h) => {
    g.fillStyle = '#cfc9b8'; g.beginPath(); g.arc(128, 128, 128, 0, 7); g.fill();
    g.strokeStyle = '#4a4034'; g.lineWidth = 9; g.beginPath(); g.arc(128, 128, 112, 0, 7); g.stroke();
    mottle(g, w, h, 160, '#5a4a3a20', '#ffffff18', 9);
    // the M, scored with a nail: several passes, none quite on the last
    g.lineCap = 'round';
    for (let pass = 0; pass < 5; pass++) {
      g.strokeStyle = pass < 4 ? '#3a2c20' : '#a89478'; g.lineWidth = pass < 4 ? 4.5 : 2;
      g.beginPath();
      [[74, 180], [86, 76], [128, 142], [170, 74], [186, 182]].forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x + (r() - .5) * 9, y + (r() - .5) * 9));
      g.stroke();
    }
  });
  const baseMat = mat({map:scratched, roughness:.35});
  function mug(x, z, turn, chipped) {
    const g = new T.Group();
    const profile = [[0, 0], [.04, 0], [.047, .006], [.049, .09], [.052, .097], [.048, .1], [.044, .094], [.042, .012], [0, .01]].map(([a, b]) => new T.Vector2(a, b));
    mesh(new T.LatheGeometry(profile, 36), enamelMat, 0, 0, 0, g);
    mesh(new T.TorusGeometry(.027, .0075, 10, 24, PI * 1.25), enamelMat, .052, .052, 0, g).rotation.z = -PI * .62;
    // turned half round so the letter stands upright when the cup comes over in your fingers
    const base = mesh(new T.CircleGeometry(.043, 36).rotateX(PI / 2).rotateY(PI), chipped ? baseMat : chipMat, 0, -.0012, 0, g);
    base.castShadow = false;
    if (chipped) for (const [a, s] of [[.35, 1], [.55, .65]]) {
      const c = mesh(new T.CircleGeometry(.009 * s, 7), chipMat, Math.sin(a) * .0525, .093, Math.cos(a) * .0525, g);
      c.rotation.y = a;
    }
    g.position.set(x, .53, z);
    g.rotation.y = turn;
    root.add(g);
    return g;
  }
  const chipped = mug(1.47, -.19, -.5, true);
  mug(1.585, -.125, 2.3, false);
  // the hurricane lamp whose light the piece moves here
  const lampAt = V(1.85, .7, -.48);
  mesh(new T.CylinderGeometry(.05, .058, .045, 20), brass, lampAt.x, .535, lampAt.z);
  const glass = mesh(new T.CylinderGeometry(.038, .044, .11, 20, 1, true), mat({color:0xffd9a0, roughness:.1, transparent:true, opacity:.35, depthWrite:false, emissive:0xffa040, emissiveIntensity:.7, side:T.DoubleSide}), lampAt.x, .615, lampAt.z);
  glass.castShadow = false;
  const flame = mesh(new T.SphereGeometry(.012, 10, 8), own(new T.MeshBasicMaterial({color:0xffe2a8})), lampAt.x, .61, lampAt.z);
  flame.scale.y = 2.2;
  flame.castShadow = false;
  mesh(new T.CylinderGeometry(.026, .044, .03, 20), brass, lampAt.x, .685, lampAt.z);
  mesh(new T.TorusGeometry(.055, .004, 6, 30, PI), iron, lampAt.x, .69, lampAt.z);
  for (const side of [-1, 1]) mesh(new T.CylinderGeometry(.004, .004, .17, 6), iron, lampAt.x + side * .052, .615, lampAt.z);

  // the slip she signed, nailed to the crate by the throttle
  if (uniform) {
    const slip = canvas(256, 320, (g, w, h) => {
      g.fillStyle = '#d8ceb0'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#1c160e'; g.textAlign = 'center';
      g.font = '900 30px Georgia, serif'; g.fillText('CITY', w / 2, 44); g.fillText('REQUISITION', w / 2, 78);
      g.fillRect(20, 96, w - 40, 3);
      g.font = '22px "Courier New", monospace'; g.fillText('THE QUINCE', w / 2, 134); g.fillText('UNTIL MORNING', w / 2, 164);
      for (let y = 196; y < 250; y += 18) g.fillRect(30, y, w - 60, 2);
      g.font = '34px "Bradley Hand", cursive'; g.fillStyle = '#122a5a'; g.fillText('M. Venn', w / 2, 292);
    });
    const paper = mesh(new T.PlaneGeometry(.17, .21), mat({map:slip, roughness:.9, side:T.DoubleSide}), 1.344, .33, -.3);
    paper.rotation.set(0, -PI / 2, .05, 'YXZ');
    mesh(new T.SphereGeometry(.009, 8, 6), iron, 1.34, .425, -.3);
  }

  ctx.add(root, set.scene);

  // ---------- what the piece asks of them ----------
  let spill = 0, water = 1;
  const pump = {
    hub:pumpGroup.localToWorld(V(0, .93, .2)),
    grip(into) { return pumpGroup.localToWorld(into.set(Math.cos(angle) * R, .93 + Math.sin(angle) * R, .22)); },
    turn(total, p) {
      const next = .9 - total;
      spill = Math.max(spill, Math.min(1, Math.abs(next - angle) * 8));
      angle = next;
      wheel.rotation.z = angle;
      water = 1 - p * .92;
    },
    dry() { water = .08; },
  };
  const bunk = {
    at:V(-1.5, .74, 1.85).add(BED),
    pillows:V(-1.62, .76, 1.86).add(BED),
    glove:gloveAt.clone().add(BED),
    /** her pillow up and over toward the other */
    lift(p) {
      const e = p * p * (3 - 2 * p);
      hers.position.set(REST.x - e * .24, REST.y + Math.sin(e * PI * .62) * .25, REST.z - e * .13);
      hers.rotation.set(e * .35, -.14 - e * .25, e * .75);
    },
    edge(into) { hers.updateWorldMatrix(true, false); return into.set(.2, .02, .07).applyMatrix4(hers.matrixWorld); },
    takeGlove(at, k) {
      gloveGroup.position.copy(at).sub(BED);
      gloveGroup.quaternion.copy(lie).slerp(new T.Quaternion().setFromEuler(new T.Euler(0, -.6, .5)), k);
    },
    gone() { gloveGroup.visible = false; },
  };
  return {
    pump, bunk,
    chart:{at:V(1.64, .56, -.36)},
    cups:{at:V(1.47, .66, -.19), mesh:chipped},
    slip:{at:V(1.33, .36, -.3)},
    lanternAt:set.props ? set.props.mark('lamp', V()).add(V(0, .08, 0)) : V(-1.97, .72, .73),
    tableLampAt:lampAt.clone().add(V(-.06, .1, .08)),
    tick(dt, t, heel) {
      ripples.offset.set(t * .06 + Math.sin(t * .9) * .12 * heel, t * .035);
      // the whole pool slides to the low side and back
      bilge.position.x = -.55 + Math.sin(t * .9) * .16 * heel;
      bilge.scale.setScalar(.35 + .65 * water ** .5);
      bilgeMat.opacity = .84 * Math.min(1, water * 2.5);
      bilge.visible = water > .09;
      spill = Math.max(0, spill - dt * 1.6);
      streamMat.opacity = .55 * spill;
      stream.visible = spill > .02;
      stream.position.x = Math.sin(t * 23) * .004;
      flame.scale.set(1, 2.2 + Math.sin(t * 13) * .25 + Math.sin(t * 7.3) * .2, 1);
    },
    dispose() { for (const x of made) x.dispose?.(); },
  };
}
