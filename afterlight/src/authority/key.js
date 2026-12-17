import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const BOW = -.71;
const EYE = -.025;
const TOP = .12;
const clamp = T.MathUtils.clamp;
const point = (x, y, z) => new T.Vector3(x, y, z);

// The die is drawn in the plane of the desk, with positive z toward the
// operator. Small radii survive at the roots of the teeth even on low.
function fillet(path, corners, radius) {
  function toward(p, q) {
    const dx = q[0] - p[0], dz = q[1] - p[1];
    const t = Math.min(.39, radius / Math.hypot(dx, dz));
    return [p[0] + dx * t, p[1] + dz * t];
  }
  const n = corners.length;
  corners.forEach((p, i) => {
    const a = toward(p, corners[(i + n - 1) % n]);
    const b = toward(p, corners[(i + 1) % n]);
    if (i) path.lineTo(...a);
    else path.moveTo(...a);
    path.quadraticCurveTo(...p, ...b);
  });
  path.closePath();
  return path;
}

function blank(high) {
  const shoulder = [
    [-1.23, -.147], [-1.21, -.182], [-1.147, -.182], [-1.121, -.123],
    [-1.045, -.123], [-1.002, -.162], [-.99, -.216], [-.924, -.283],
    [-.833, -.292], [-.799, -.345], [-.621, -.345], [-.587, -.292],
    [-.496, -.283], [-.43, -.216], [-.417, -.139], [-.367, -.1],
  ];
  const outline = fillet(new T.Shape(), [
    [-2.439, -.032], [-2.323, -.147], ...shoulder,
    ...shoulder.slice().reverse().map(([x, z]) => [x, -z]),
    [-1.344, .147], [-1.4, .085], [-1.461, .085], [-1.513, .147],
    [-1.587, .147], [-1.674, .048], [-1.722, .048], [-1.81, .147],
    [-1.867, .147], [-1.915, .095], [-1.969, .095], [-2.002, .144],
    [-2.068, .144], [-2.139, .064], [-2.2, .064], [-2.253, .12],
    [-2.301, .12], [-2.439, .029],
  ], .016);
  const eye = new T.Path();
  const sides = high ? 80 : 48;
  for (let i = 0; i < sides; i++) {
    const a = TAU * i / sides;
    const x = BOW + .111 * Math.cos(a), z = .111 * Math.sin(a);
    if (i) eye.lineTo(x, z);
    else eye.moveTo(x, z);
  }
  eye.closePath();
  outline.holes.push(eye);
  for (const s of [-1, 1]) {
    const x = BOW + s * .217;
    outline.holes.push(fillet(new T.Path(), [
      [x, -.102], [x + .052, -.022], [x + .052, .022],
      [x, .102], [x - .052, .022], [x - .052, -.022],
    ], .016));
  }
  return outline;
}

// Single-stroke steel letter punches. Each character is struck separately.
// The stamp is cut into the same relief, oxide and polish fields as the file
// marks so the lettering also changes under a moving specular highlight.
const punches = {
  B: ['0008', '005071735404', '045475776808'],
  E: ['70000878', '0464'], L: ['000878'], W: ['00182844586870'],
  A: ['08304078', '1555'], T: ['0080', '4048'], H: ['0008', '7078', '0474'],
  R: ['08005071735404', '4478'], O: ['105071776818070110'],
  K: ['0008', '7005', '3378'], S: ['701001035475776808'],
  0: ['105071776818070110', '0662'], 4: ['5058', '500575'],
};

function engrave(width, height, random) {
  const field = new Uint8Array(width * height);
  const scale = width / 2.4;
  function cut(x0, z0, x1, z1, thickness) {
    const x = (x0 + 2.55) * scale, y = (z0 + .45) * scale;
    const dx = (x1 - x0) * scale, dy = (z1 - z0) * scale;
    const inv = 1 / Math.max(.0001, dx * dx + dy * dy);
    const radius = thickness * scale * .5;
    const margin = radius + 1;
    const right = Math.ceil(x + Math.max(dx, 0) + margin);
    const bottom = Math.ceil(y + Math.max(dy, 0) + margin);
    for (let j = Math.floor(y + Math.min(dy, 0) - margin); j <= bottom; j++) {
      for (let i = Math.floor(x + Math.min(dx, 0) - margin); i <= right; i++) {
        const t = clamp(((i - x) * dx + (j - y) * dy) * inv, 0, 1);
        const a = i - x - t * dx, b = j - y - t * dy;
        const depth = clamp((radius + .6 - Math.sqrt(a * a + b * b)) / (radius * .69 + .6), 0, 1);
        const k = j * width + i;
        field[k] = Math.max(field[k], 255 * depth);
      }
    }
  }
  function line(points, thickness = .006) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      cut(a[0], a[1], b[0], b[1], thickness);
    }
  }
  function legend(text, cx, cz, pitch, size, weight) {
    for (let i = 0; i < text.length; i++) {
      const x = cx + (i - (text.length - 1) / 2) * pitch + (random() - .5) * .002;
      const z = cz + (random() - .5) * .003;
      for (const path of punches[text[i]]) {
        const points = [];
        for (let j = 0; j < path.length; j += 2) {
          points.push([x + (Number(path[j]) - 3.5) * pitch * .095, z + (Number(path[j + 1]) - 4) * size / 8]);
        }
        line(points, weight);
      }
    }
  }
  legend('BELLWEATHER', -1.785, -.059, .089, .081, .011);
  legend('WORKS', BOW, -.205, .064, .065, .0085);
  legend('04', -1.081, 0, .052, .065, .008);
  // Three sluice arches over water, the countermark on the Works bond.
  for (let i = -1; i <= 1; i++) {
    const x = BOW + i * .069;
    const arch = [[x - .027, .227]];
    for (let j = 0; j <= 10; j++) {
      const a = Math.PI * j / 10;
      arch.push([x - .027 * Math.cos(a), .195 - .031 * Math.sin(a)]);
    }
    arch.push([x + .027, .227]);
    line(arch, .012);
  }
  for (const z of [.241, .263]) {
    line(Array.from({ length: 37 }, (_, i) => [BOW - .111 + .222 * i / 36, z + .006 * Math.sin(TAU * i / 12)]), .008);
  }
  for (const s of [-1, 1]) {
    const ridge = [[-.269, -.128], [-.253, -.194], [-.201, -.25], [-.106, -.258],
      [-.072, -.31], [.072, -.31], [.106, -.258], [.201, -.25], [.253, -.194], [.269, -.128]];
    line(ridge.map(([x, z]) => [x + BOW, z * s]), .007);
    for (const d of [-1, 1]) {
      const x = BOW + d * .216, z = .165 * s;
      line([[x, z - .029], [x + .021, z], [x, z + .029], [x - .021, z], [x, z - .029]], .007);
    }
    for (let i = 0; i < 5; i++) {
      const x = BOW + (i - 2) * .023;
      cut(x, s * .288, x, s * .288, .008);
    }
  }
  return field;
}

function texture(data, width, height, high, color = false) {
  const map = new T.DataTexture(data, width, height, T.RGBAFormat);
  if (color) map.colorSpace = T.SRGBColorSpace;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = high ? 4 : 2;
  map.needsUpdate = true;
  return map;
}

function castBrass(high) {
  let seed = 162804;
  const random = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
  const w = high ? 1024 : 640, h = w * 3 / 8;
  const size = w * h;
  const die = engrave(w, h, random);
  const patina = new Float32Array(size / 4);
  const albedo = new Uint8ClampedArray(size * 4);
  const relief = new Uint8ClampedArray(size * 4);
  const ease = x => x * x * (3 - 2 * x);
  // Corrosion blooms at several scales. The long grain follows the draw of
  // the stock, broken up by salts in the pits and oxide at the stamp edges.
  for (let step = w / 16, weight = .57; step >= 1; step /= 2, weight *= .66) {
    const nx = Math.ceil(w * .5 / step) + 1;
    const ny = Math.ceil(h * .5 / step * 1.37) + 1;
    const field = Float32Array.from({ length: nx * ny }, () => random() - .5);
    for (let y = 0, k = 0; y < h / 2; y++) {
      const v = y / step * 1.37, j = Math.floor(v), fy = ease(v - j);
      for (let x = 0; x < w / 2; x++, k++) {
        const u = x / step, i = Math.floor(u), fx = ease(u - i), q = j * nx + i;
        const a = field[q] * (1 - fx) + field[q + 1] * fx;
        const b = field[q + nx] * (1 - fx) + field[q + nx + 1] * fx;
        patina[k] += weight * (a + (b - a) * fy);
      }
    }
  }
  for (let j = 0, k = 0; j < h; j++) {
    const z = j / h * .9 - .45;
    const milling = (random() - .5) * 8;
    for (let i = 0; i < w; i++, k++) {
      const x = i / w * 2.4 - 2.55;
      const grain = random() - .5;
      const pit = random() < .023 ? random() : 0;
      const stamp = die[k] / 255;
      const cut = x < -1.216 && z > .013 && z < .037;
      const edge = Math.abs(x - BOW) < .15 && x > BOW && Math.abs(z) < .05;
      const stain = patina[(j >> 1) * (w >> 1) + (i >> 1)];
      const age = stain + grain * .093 + (cut ? .31 : 0) + (edge ? .16 : 0);
      const oxide = clamp((age - .195) * 7.4, 0, 1);
      const tide = clamp((age + .065) * 3.48, 0, 1);
      const shadow = 1 - stamp * .8;
      const light = milling + grain * 31 - pit * 113 - tide * 72 + stain * 22;
      const p = k * 4;
      albedo[p] = (223 + light - oxide * 88) * shadow;
      albedo[p + 1] = (166 + light * .98 + oxide * 6) * shadow;
      albedo[p + 2] = (93 + light * .67 + oxide * 28) * shadow;
      albedo[p + 3] = 255;
      relief[p] = 159 + grain * 13 + stain * 48 - pit * 92 - stamp * 132 - (cut ? 43 : 0);
      relief[p + 1] = 91 + grain * 23 + tide * 55 + oxide * 57 + stamp * 96 + pit * 74;
      relief[p + 2] = 247 - oxide * 151 - tide * 23 - stamp * 103 - pit * 85;
      relief[p + 3] = 255;
    }
  }
  // Abrasion cuts through the patina, leaving a bright lip and a shallow scar.
  for (let i = 0; i < w * 1.47; i++) {
    const x = random() * w, y = random() * h;
    const length = (random() ** 3 * .117 + .004) * w;
    const angle = i % 4 ? (random() - .5) * .13 : random() * TAU;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    for (let j = 0; j < length; j++) {
      const u = Math.floor(x + j * dx), v = Math.floor(y + j * dy);
      if (u < 0 || u >= w || v < 0 || v >= h) break;
      const p = 4 * (u + v * w);
      const etch = Math.sin(Math.PI * j / length) * (i % 3 ? 32 : 73);
      albedo[p] += etch;
      albedo[p + 1] += etch;
      albedo[p + 2] += etch * .83;
      relief[p] -= etch * .94;
      relief[p + 1] -= etch * .72;
    }
  }
  const map = texture(new Uint8Array(albedo.buffer), w, h, high, true);
  const wear = texture(new Uint8Array(relief.buffer), w, h, high);
  return new T.MeshStandardMaterial({
    name: 'Bellweather · Works 04', map, vertexColors: true, roughness: .93,
    roughnessMap: wear, metalness: .77, metalnessMap: wear, bumpMap: wear, envMapIntensity: 1.35,
    bumpScale: high ? .0039 : .0031,
  });
}

function cutStock(outline, high) {
  const sections = [];
  function press(shape, base, top, bevel) {
    const geometry = new T.ExtrudeGeometry(shape, {
      curveSegments: high ? 4 : 2, depth: top - base - 2 * bevel,
      bevelThickness: bevel, bevelSize: bevel * .9, bevelSegments: high ? 4 : 2,
    });
    geometry.rotateX(Math.PI / 2).translate(0, top - bevel, 0);
    sections.push(geometry);
  }
  press(outline, .02, TOP, .011);
  // Proud lands flank the milled channel. The channel breaks out at the tip.
  const lands = [
    [[-2.411, .007], [-2.411, -.035], [-2.317, -.134], [-1.241, -.134], [-1.241, .007]],
    [[-2.369, .041], [-1.247, .041], [-1.279, .063], [-1.568, .063], [-1.61, .045], [-2.328, .054]],
  ];
  for (const land of lands) press(fillet(new T.Shape(), land, .009), .119, .129, .0036);
  for (const x of [-1.207, -1.163]) {
    const ridge = [[x - .009, -.165], [x + .009, -.165], [x + .009, .165], [x - .009, .165]];
    press(fillet(new T.Shape(), ridge, .006), .116, .133, .005);
  }
  for (const [r, size] of [[.123, .007], [.134, .0035]]) {
    const ring = new T.TorusGeometry(r, size, high ? 10 : 6, high ? 80 : 48);
    ring.rotateX(Math.PI / 2).translate(BOW, TOP, 0);
    sections.push(ring.toNonIndexed());
    ring.dispose();
  }
  const stock = mergeGeometries(sections);
  if (!stock) throw new Error('Failed to join the authority key');
  for (const piece of sections) piece.dispose();
  const { position: p, normal: n, uv } = stock.attributes;
  const shades = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    uv.setXY(i, (x + 2.55) / 2.4, (z + .45) / .9);
    // The side wall of a pressed blank stays dark. Every shoulder that
    // brushes against the lock sheds oxide and catches a thin rim of gold.
    const slope = Math.abs(n.getY(i));
    const polish = Math.sin(slope * Math.PI) * .53;
    const underside = clamp((y - .019) * 20, 0, 1);
    const shade = (.62 + .38 * slope + polish) * (.52 + .48 * underside);
    shades.set([shade, shade * (.96 + polish * .17), shade * (.85 + polish * .32)], i * 3);
  }
  stock.setAttribute('color', new T.BufferAttribute(shades, 3));
  return stock;
}

// Two turns of a continuous spring strip, with the split above the bow. The
// flat return occupies the gap below both stocks. The upright sections pass
// through the centres of the bow and ferrule before leaning back over the desk.
function splitRing(high) {
  const course = new T.CatmullRomCurve3([
    [BOW, .048], [-.701, .133], [-.651, .236], [-.549, .322], [-.408, .361],
    [-.276, .349], [-.163, .299], [-.074, .211], [-.035, .123], [EYE, .044],
    [-.029, .024], [-.04, .012], [-.058, .0067], [-.082, .0063],
    [-.18, .0063], [-.38, .0063], [-.565, .0063], [-.65, .0063],
    [-.679, .0064], [-.698, .012], [-.708, .026],
  ].map(([x, y]) => point(x, y, 0)), true);
  course.arcLengthDivisions = 620;
  function centre(t) {
    const p = course.getPointAt(t - Math.floor(t));
    p.z = (t - 1.1) * .0275 - Math.max(0, p.y - .056) * .51;
    return p;
  }
  const steps = high ? 398 : 220, sides = high ? 14 : 10;
  const position = [], colors = [], index = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps, t = .14 + u * 1.92;
    const p = centre(t);
    const tangent = centre(t + .0003).sub(centre(t - .0003)).normalize();
    const n = point(-tangent.y, tangent.x, 0).normalize();
    const b = tangent.clone().cross(n);
    const lift = T.MathUtils.smoothstep(p.y, .01, .06);
    const taper = .69 + .31 * T.MathUtils.smoothstep(Math.min(u, 1 - u), 0, .006);
    const radius = (.0049 + .0087 * lift) * taper;
    const stain = .81 + .11 * Math.sin(t * 38) + .07 * Math.sin(111 * t);
    for (let j = 0; j < sides; j++) {
      const angle = TAU * j / sides;
      const q = p.clone().addScaledVector(n, Math.cos(angle) * radius)
        .addScaledVector(b, Math.sin(angle) * .0113 * taper);
      position.push(q.x, q.y, q.z);
      const v = stain * (.56 + .44 * lift) * (1 - .19 * Math.abs(Math.sin(angle)));
      colors.push(v, v * (.87 + stain * .17), v * (.79 + stain * .28));
      if (i === steps) continue;
      const a = i * sides + j, c = i * sides + (j + 1) % sides;
      index.push(a, c, c + sides, a, c + sides, a + sides);
    }
  }
  for (let j = 1; j < sides - 1; j++) {
    const end = steps * sides;
    index.push(0, j + 1, j, end, end + j, end + j + 1);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

// Scan-convert the actual blank, including each piercing. A tight ambient
// shadow and a displaced penumbra keep the teeth in contact with the leather
// without a scene-sized shadow map.
function contact(outline, high) {
  const w = high ? 320 : 224, h = w * .375;
  const span = 3, left = -2.75, scale = w / span;
  const shape = outline.extractPoints(5);
  const edges = [];
  for (const loop of [shape.shape, ...shape.holes]) {
    for (let i = 0; i < loop.length; i++) edges.push([loop[i], loop[(i + 1) % loop.length]]);
  }
  const mask = new Float32Array(w * h);
  for (let j = 0; j < h; j++) {
    const z = (j - h / 2) / scale, crossings = [];
    for (const [a, b] of edges) {
      if ((a.y > z) === (b.y > z)) continue;
      const x = a.x + (b.x - a.x) * (z - a.y) / (b.y - a.y);
      crossings.push(Math.round((x - left) * scale));
    }
    crossings.sort((a, b) => a - b);
    for (let q = 0; q < crossings.length; q += 2) {
      mask.fill(1, j * w + crossings[q], j * w + crossings[q + 1]);
    }
    if (Math.abs(z) < .023) mask.fill(1, j * w + Math.round((BOW - left) * scale), j * w + Math.round((EYE - left) * scale));
  }
  function blur(radius) {
    const r = Math.round(radius * scale), n = 2 * r + 1;
    const field = mask.slice(), temp = new Float32Array(w * h);
    for (let pass = 0; pass < 3; pass++) {
      for (let y = 0; y < h; y++) {
        let sum = 0;
        for (let x = 0, k = y * w; x < w; x++, k++) {
          if (x + r < w) sum += field[k + r];
          if (x > r) sum -= field[k - r - 1];
          temp[k] = sum / n;
        }
      }
      for (let x = 0; x < w; x++) {
        let sum = 0;
        for (let y = 0, k = x; y < h; y++, k += w) {
          if (y + r < h) sum += temp[k + r * w];
          if (y > r) sum -= temp[k - (r + 1) * w];
          field[k] = sum / n;
        }
      }
    }
    return field;
  }
  const tight = blur(.016), broad = blur(.048);
  const pixels = new Uint8Array(w * h * 4);
  const offset = -Math.round(.031 * scale) + Math.round(.043 * scale) * w;
  for (let i = 0; i < tight.length; i++) {
    const alpha = .68 * tight[i] + .43 * (broad[i - offset] || 0);
    pixels[i * 4 + 3] = Math.min(242, alpha * 255);
  }
  const map = texture(pixels, w, h, high);
  const plane = new T.PlaneGeometry(span, h / scale);
  plane.rotateX(-Math.PI / 2).translate(left + span / 2, .001, 0);
  const uv = plane.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  return new T.Mesh(plane, new T.MeshBasicMaterial({
    name: '04 · impression on leather', map, transparent: true, depthWrite: false, toneMapped: false,
  }));
}

/** The host owns the lights, the desk and the motion of the assembly.
 * @returns {{update: (t: number, dt: number) => void, dispose: () => void}}
 */
export function createAuthorityKey(group, { quality = 'high' } = {}) {
  const high = quality !== 'low';
  const root = new T.Group();
  root.name = 'Office of Works · authority key';
  const shape = blank(high);
  const key = new T.Mesh(cutStock(shape, high), castBrass(high));
  const ring = new T.Mesh(splitRing(high), new T.MeshStandardMaterial({
    name: '04 · split spring steel', color: 0xc2c7cc, vertexColors: true,
    metalness: .88, roughness: .265,
  }));
  const shadow = contact(shape, high);
  for (const mesh of [key, ring, shadow]) {
    mesh.name = mesh.material.name;
    mesh.castShadow = mesh.receiveShadow = mesh !== shadow;
    root.add(mesh);
  }
  group.add(root);
  let disposed = false;
  return {
    update() {
      if (disposed) return;
      // Leave the shadow on the blotter as the signed tag lifts off it.
      const lift = Math.max(0, group.position.y);
      shadow.position.y = -lift;
      shadow.material.opacity = Math.exp(-21 * lift);
      shadow.visible = lift < .22;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      key.material.map.dispose();
      key.material.bumpMap.dispose();
      shadow.material.map.dispose();
      for (const mesh of [key, ring, shadow]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      root.clear();
    },
  };
}
