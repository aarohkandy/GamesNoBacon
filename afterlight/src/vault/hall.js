import * as T from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { sin, cos, PI } = Math;
const TAU = PI * 2;
const V = (x, y, z) => new T.Vector3(x, y, z);
const mirrorLayer = 7;
const bays = [4.5, 1, -2.5, -6, -9.5, -13, -16.5];
const exhibits = [
  { side: -1, z: 1, title: 'INTAKE   /   01' },
  { side: 1, z: -6, title: 'ACCOUNTS   /   02' },
  { side: -1, z: -13, title: 'RETURNS   /   03' },
];

function canvasMap(width, height, paint) {
  const el = document.createElement('canvas');
  el.width = width;
  el.height = height;
  paint(el.getContext('2d'), width, height);
  const map = new T.CanvasTexture(el);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 2;
  return map;
}

function radial(colors) {
  return canvasMap(128, 128, ctx => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [stop, shade] of colors) g.addColorStop(stop, shade);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
}

function stroke(c, x, y, u, v, style, width = 1) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(u, v);
  c.lineWidth = width;
  c.strokeStyle = style;
  c.stroke();
}

function curve(points, radius, segments = 24, sides = 6) {
  return new T.TubeGeometry(new T.CatmullRomCurve3(points), segments, radius, sides);
}

function arch(x, y, z, width, rise, radius, span = PI) {
  return curve(Array.from({ length: 33 }, (_, i) => {
    const a = i * span / 32;
    return V(x + width * cos(a), y + rise * sin(a), z);
  }), radius, 32, 7);
}

function lathe(profile, count) {
  return new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), count);
}

function join(parts) {
  const expanded = parts.map(g => g.index ? g.toNonIndexed() : g);
  const merged = mergeGeometries(expanded);
  if (!merged) throw new Error('Vault geometry has incompatible attributes');
  for (const item of new Set([...parts, ...expanded])) item.dispose();
  return merged;
}

// Bake the stationary fittings together by finish. Moving lights and the
// inspector's artifacts stay outside these batches.
function workshop(root) {
  const batches = new Map();
  function add(geometry, material, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
    if (rz) geometry.rotateZ(rz);
    if (rx) geometry.rotateX(rx);
    if (ry) geometry.rotateY(ry);
    geometry.translate(x, y, z);
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material).push(geometry);
  }
  function box(mat, x, y, z, w, h, d, radius = 0, ry = 0) {
    const shape = radius ? new RoundedBoxGeometry(w, h, d, 1, radius) : new T.BoxGeometry(w, h, d);
    add(shape, mat, x, y, z, ry);
  }
  function rod(mat, a, b, r, segments = 6) {
    const delta = b.clone().sub(a);
    const geometry = new T.CylinderGeometry(r, r, delta.length(), segments, 1, true);
    geometry.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), delta.normalize()));
    const c = a.clone().lerp(b, 0.5);
    add(geometry, mat, c.x, c.y, c.z);
  }
  function finish() {
    for (const [material, parts] of batches) {
      const batch = new T.Mesh(join(parts), material);
      batch.name = material.name || 'Archive fittings';
      if (!material.transparent || material.userData.reflect) batch.layers.enable(mirrorLayer);
      if (material.transparent) batch.renderOrder = material.userData.order || 0;
      root.add(batch);
    }
    batches.clear();
  }
  return { add, box, rod, finish };
}

function materials(high, random) {
  const loader = new T.TextureLoader();
  function image(name, u = 1, v = 1) {
    const path = new URL('../../assets/models/' + name + '.jpg', import.meta.url).href;
    const texture = loader.load(path, undefined, undefined, err => console.error('Vault material missing at ' + path, err));
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = high ? 4 : 2;
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.repeat.set(u, v);
    return texture;
  }
  const finish = (name, map, color, roughness, metalness, bumpScale = 0.025) =>
    new T.MeshStandardMaterial({ name, map, color, roughness, metalness,
      bumpMap: high && map ? map : null, bumpScale });
  const bronze = image('vault-bronze');
  const slate = image('vault-slate');
  const brass = finish('Burnished fillets', bronze, 0xffe6af, 0.31, 0.61);
  brass.emissive.setRGB(0.038, 0.012, 0.003);
  brass.emissiveMap = bronze;
  const metal = finish('Cast iron', bronze, 0x65818c, 0.47, 0.57);
  const gilt = finish('Exposed brass', null, 0xb38652, 0.38, 0.75);
  const salt = finish('Salt deposits', image('city-stone', 4, 3), 0x778c95, 0.82, 0);
  const brick = finish('Barrel vault brick', image('city-brick', 5.25, 9.4), 0x8b9b9a, 0.81, 0);
  brick.side = T.DoubleSide;
  const stone = finish('Weathered limestone', slate, 0xadbac0, 0.67, 0.06);
  const black = finish('Black enamel', null, 0x0f181a, 0.39, 0.55);
  const door = finish('The Office of Works', image('vault-doors'), 0xffeac1, 0.38, 0.39, 0.061);
  door.emissiveMap = door.map;
  door.emissive.setRGB(0.39, 0.22, 0.095);
  const light = new T.MeshBasicMaterial({ name: 'Threshold', color: new T.Color(4.2, 1.62, 0.38) });
  const shade = new T.MeshBasicMaterial({
    name: 'Contact shade', map: radial([[0, '#000000d0'], [0.6, '#000000a0'], [1, '#00000000']]),
    transparent: true, depthWrite: false, toneMapped: false,
  });
  const lampHalo = radial([[0, '#fff9e6ff'], [0.18, '#ffd8a28a'], [0.48, '#ff9d502a'], [1, '#ff782900']]);
  const spill = new T.MeshBasicMaterial({
    name: 'Warm spill', map: lampHalo, color: 0xffb066, transparent: true,
    depthWrite: false, blending: T.AdditiveBlending, opacity: 0.41, side: T.DoubleSide, forceSinglePass: true,
  });
  spill.userData.reflect = true;
  const glass = canvasMap(high ? 768 : 384, high ? 768 : 384, (c, w) => {
    c.scale(w / 768, w / 768);
    const glow = c.createRadialGradient(404, 243, 1, 350, 377, 535);
    glow.addColorStop(0, '#b3dee0');
    glow.addColorStop(0.49, '#6fa5ae');
    glow.addColorStop(1, '#224151');
    c.fillStyle = glow;
    c.fillRect(0, 0, 768, 768);
    for (let i = 0; i < 6300; i++) {
      const x = random() * 768, y = random() * 768;
      const h = 0.67 + random() ** 9 * 93;
      stroke(c, x, y, x + h * 0.044, y - h, '#102c3d2f', random() * 3);
      stroke(c, x, y, x + 1, y - 2, '#e4ffff52', 1.3);
    }
    for (let i = 0; i <= 8; i++) {
      const p = i * 96;
      stroke(c, p, 0, p, 768, '#132d36d2', 5);
      stroke(c, 0, p, 768, p, '#0a1d23c3', 4);
      if (i % 2 === 0) stroke(c, p, 0, p, 768, '#091d26', 11);
    }
  });
  const window = new T.MeshBasicMaterial({
    name: 'Clerestory', map: glass, side: T.DoubleSide, color: new T.Color(1.29, 1.74, 1.89),
  });
  return { brass, metal, gilt, salt, brick, stone, black, door, light, shade, spill, window, bronze, slate, lampHalo };
}

function arches({ add, box, rod, mat, high }) {
  const { salt, brick, stone, metal, brass, gilt, window, black } = mat;
  // Central nave and two deeper galleries. Both ends close, so turning back
  // from a case reveals the same structural rhythm as walking in.
  const ceiling = new T.CylinderGeometry(4.33, 4.33, 30.18, 40, 1, true, -PI / 2, PI);
  add(ceiling, brick, 0, 6.35, -5.85, 0, -PI / 2);
  for (const side of [-1, 1]) {
    box(salt, side * 13.26, 5.14, -5.9, 0.47, 10.37, 30.2);
    box(salt, side * 8.67, 9.17, -5.9, 8.79, 0.45, 30.2);
    box(stone, side * 8.77, 4.36, -5.9, 9.12, 0.2, 30.2);
    box(metal, side * 4.16, 4.3, -5.9, 0.33, 0.45, 30.2, 0.038);
    for (const h of [4.11, 4.47, 5.36, 6.29, 6.51]) box(brass, side * 4.09, h, -5.9, 0.19, 0.054, 30.2);
    for (let i = 0; i < 95; i++) {
      const z = -20.2 + i * 0.303;
      rod(metal, V(side * 4.125, 4.42, z), V(side * 4.125, 5.36, z), 0.019);
    }
    for (const z of bays) {
      add(new T.PlaneGeometry(3.08, 2.83), window, side * 7.41, 7.27, z, -side * PI / 2);
      for (const j of [-1, 0, 1]) box(black, side * 7.32, 7.28, z + j * 1.54, 0.16, 2.99, 0.071);
      box(metal, side * 7.36, 5.82, z, 0.25, 0.12, 3.38);
    }
  }

  for (let i = 0; i <= 8; i++) {
    const z = 6.25 - 3.5 * i;
    if (z < -20.5) continue;
    add(arch(0, 6.33, z, 4.18, 4.19, 0.146), metal);
    add(arch(0, 6.33, z, 3.83, 3.82, 0.063), brass);
    for (let j = 1; j < 18; j++) {
      const a = j * PI / 18, b = a + PI / 18;
      rod(metal, V(3.83 * cos(a), 6.33 + 3.82 * sin(a), z), V(4.17 * cos(b), 6.33 + 4.17 * sin(b), z), 0.032);
    }
    if (high) add(arch(0, 6.33, z + 0.134, 4.15, 4.16, 0.023), gilt);
    for (const side of [-1, 1]) {
      const x = side * 4.12;
      box(stone, x, 0.52, z, 0.726, 1.04, 0.786, 0.036);
      add(lathe([[0.34, 0.93], [0.34, 1.1], [0.24, 1.19], [0.22, 5.94],
        [0.31, 6.12], [0.38, 6.18], [0.38, 6.41]], 14), metal, x, 0, z);
      for (const y of [0.29, 1.062, 1.23, 4.02, 5.93, 6.18]) {
        const radius = y < 1.2 || y > 6 ? 0.367 : 0.257;
        add(new T.CylinderGeometry(radius, radius, 0.066, 14), brass, x, y, z);
      }
      rod(metal, V(x, 3.41, z), V(x, 4.28, z + 0.84), 0.058);
      rod(metal, V(x, 3.41, z), V(x, 4.28, z - 0.84), 0.058);
      box(metal, side * 7.38, 6.62, z, 0.39, 4.38, 0.41, 0.03);
    }
  }
  for (const z of [-2.5, -9.5, -16.5]) {
    // A recessed prism skylight between each pair of iron ribs.
    add(new T.PlaneGeometry(2.68, 2.81), window, 0, 10.235, z, 0, PI / 2);
    for (const side of [-1, 1]) {
      box(metal, side * 1.344, 10.22, z, 0.112, 0.255, 2.97);
      box(metal, 0, 10.22, z + side * 1.428, 2.795, 0.2, 0.101);
      box(brass, side * 0.674, 10.188, z, 0.034, 0.108, 2.838);
    }
    box(metal, 0, 10.153, z, 0.111, 0.19, 2.863);
    box(metal, 0, 10.178, z, 2.713, 0.164, 0.053);
  }
  for (const x of [-2.92, -1.58, 0, 1.58, 2.92]) {
    const y = 6.35 + Math.sqrt(4.15 ** 2 - x * x);
    box(metal, x, y, -5.9, 0.108, 0.15, 30.2);
  }
}

function plate(text) {
  const map = canvasMap(1024, 128, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#3b2a1c');
    g.addColorStop(0.47, '#231e16');
    g.addColorStop(1, '#584128');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#a67e42';
    c.lineWidth = 6;
    c.strokeRect(6, 6, w - 12, h - 12);
    c.textAlign = 'center';
    c.fillStyle = '#ffdc99';
    c.font = 'bold 69px Georgia, serif';
    c.fillText(text, w / 2, 88);
    for (const x of [34, w - 34]) {
      c.beginPath();
      c.arc(x, h / 2, 7, 0, TAU);
      c.fill();
    }
  });
  return new T.MeshBasicMaterial({ name: text, map });
}

function entrances({ add, box, rod, mat }) {
  const { metal, brass, gilt, stone, door, salt, light, window, spill, black } = mat;
  for (const sign of [1, -1]) {
    const z = sign === 1 ? -20.55 : 9;
    const front = z + sign * 0.19;
    const angle = sign === 1 ? 0 : PI;
    box(salt, 0, 5.54, z - sign * 0.21, 26.43, 11.44, 0.42);
    box(black, 0, 1.739, front - sign * 0.059, 2.83, 3.49, 0.114);
    const surface = new T.PlaneGeometry(2.544, 3.4);
    add(surface, door, 0, 1.733, front + sign * 0.009, angle);
    for (const x of [-1.59, 1.59]) {
      box(stone, x, 1.866, front, 0.478, 3.723, 0.552, 0.041);
      box(brass, x, 1.9, front + sign * 0.267, 0.194, 3.25, 0.042, 0.018);
      for (const h of [0.122, 0.317, 3.343, 3.604]) box(metal, x, h, front, 0.562, 0.102, 0.638, 0.021);
    }
    box(stone, 0, 3.77, front, 3.818, 0.43, 0.565, 0.037);
    add(new T.PlaneGeometry(2.01, 0.242), plate(sign === 1 ? 'OFFICE OF WORKS' : 'SOUTH QUAY'), 0, 3.77, front + sign * 0.29, angle);
    for (const x of [-1.295, 0, 1.295]) {
      box(sign === 1 ? light : brass, x, 1.713, front + sign * 0.013, x === 0 ? 0.017 : 0.031, 3.4, 0.007);
      if (sign === 1) add(new T.PlaneGeometry(0.57, 5.4), spill, x, 1.673, front + sign * 0.034, angle);
    }
    for (const h of [0.038, 3.458]) box(sign === 1 ? light : gilt, 0, h, front + sign * 0.01, 2.65, 0.049, 0.025);
    for (const x of [-0.255, 0.255]) {
      rod(gilt, V(x, 0.898, front + sign * 0.131), V(x, 1.437, front + sign * 0.131), 0.027, 10);
      for (const h of [0.924, 1.41]) add(new T.CylinderGeometry(0.054, 0.065, 0.112, 16), brass,
        x, h, front + sign * 0.062, 0, PI / 2);
    }
    // A radial fanlight, a stepped limestone surround and an iron oculus.
    add(arch(0, 3.85, front, 2.243, 1.69, 0.167), stone);
    add(arch(0, 3.85, front + sign * 0.148, 2.235, 1.69, 0.04), brass);
    add(new T.CircleGeometry(1.738, 48).scale(1, 0.725, 1), window, 0, 7.28, front, angle);
    for (const r of [0.42, 0.55, 1.72, 1.876]) {
      add(new T.TorusGeometry(r, r < 1 ? 0.034 : 0.09, 8, 54).scale(1, 0.725, 1),
        r === 1.876 ? stone : brass, 0, 7.28, front + sign * 0.074);
    }
    for (let i = 0; i < 18; i++) {
      const a = i * TAU / 18;
      rod(metal, V(0.55 * cos(a), 7.28 + 0.399 * sin(a), front + sign * 0.083),
        V(1.73 * cos(a), 7.28 + 1.254 * sin(a), front + sign * 0.083), 0.024);
    }
    for (const x of [-3.275, 3.275]) {
      box(metal, x, 3.2, front, 0.452, 6.4, 0.458, 0.04);
      for (const shift of [-0.17, 0.17]) {
        box(brass, x + shift, 3.2, front + sign * 0.219, 0.032, 6.37, 0.035);
      }
    }
  }
}

function lightPool(root, name, color, intensity, distance, x, y, z) {
  const light = new T.PointLight(color, intensity, distance, 2);
  light.position.set(x, y, z);
  light.name = name;
  light.layers.enable(mirrorLayer);
  root.add(light);
  return light;
}

function recess(kit, exhibit) {
  const { root, add, box, mat } = kit;
  const { metal, brass, gilt, black, light, spill } = mat;
  const { side, z, title } = exhibit;
  const face = -side * PI / 2;
  box(black, side * 3.185, 1.41, z, 0.026, 1.17, 1.5);
  box(brass, side * 2.805, 0.775, z, 0.73, 0.09, 1.49, 0.01);
  box(metal, side * 2.443, 0.738, z, 0.039, 0.149, 1.523, 0.006);
  add(new T.PlaneGeometry(0.956, 0.116), plate(title), side * 2.417, 0.745, z, face);
  for (const dz of [-0.746, 0.746]) {
    box(brass, side * 2.771, 1.402, z + dz, 0.649, 1.216, 0.041);
    box(gilt, side * 2.473, 1.404, z + dz, 0.039, 1.222, 0.033);
  }
  box(metal, side * 2.826, 2.036, z, 0.744, 0.08, 1.542, 0.011);
  box(gilt, side * 2.482, 2.038, z, 0.071, 0.086, 1.554, 0.007);
  box(light, side * 2.71, 1.982, z, 0.143, 0.021, 0.735);
  add(new T.PlaneGeometry(1.12, 0.79), spill, side * 3.164, 1.54, z, face);
  lightPool(root, title, 0xffbf86, 3.08, 2.13, side * 2.57, 1.863, z);
}

function racks(kit) {
  const { add, box, rod, mat, random, high } = kit;
  const { brass, metal, gilt, shade, black, stone } = mat;
  const lamps = [];
  const shelves = [0.207, 0.82, 1.428, 2.065, 2.673, 3.281, 3.89];
  for (const side of [-1, 1]) {
    for (const z of bays) {
      const display = exhibits.find(e => e.z === z && e.side === side);
      const x = side * 2.895;
      box(metal, x, 0.109, z, 0.754, 0.202, 2.964, 0.024);
      box(brass, x, 0.127, z, 0.776, 0.042, 2.988);
      add(new T.PlaneGeometry(2.87, 4.024), shade, x, 0.009, z, 0, -PI / 2);
      for (const dz of [-1.472, 1.472]) {
        for (const offset of [-0.283, 0.283]) {
          const px = x + offset;
          box(metal, px, 2.062, z + dz, 0.098, 4.089, 0.114, 0.012);
          box(brass, px - side * 0.049, 2.052, z + dz, 0.023, 3.861, 0.038);
          if (high) {
            for (const y of shelves) {
              add(new T.CylinderGeometry(0.023, 0.022, 0.018, 6), gilt, px - side * 0.058, y - 0.032, z + dz, 0, 0, PI / 2);
            }
          }
        }
        const front = x - side * 0.312;
        for (const h of [0.82, 2.065, 3.89]) {
          rod(brass, V(front, h - 0.241, z + dz), V(front, h - 0.038, z + dz * 0.876), 0.017);
        }
        add(new T.PlaneGeometry(1.57, 0.896), shade, front, 0.011, z + dz, 0, -PI / 2);
        rod(metal, V(x - 0.29, 0.2, z + dz), V(x + 0.29, 2.058, z + dz), 0.022);
        rod(metal, V(x + 0.29, 2.058, z + dz), V(x - 0.29, 3.88, z + dz), 0.022);
      }
      box(metal, x, 3.966, z, 0.746, 0.158, 3.067, 0.027);
      box(brass, x, 4.026, z, 0.768, 0.033, 3.077);
      box(black, x, 3.906, z, 0.774, 0.039, 3.088);
      if (display) recess(kit, display);
      for (let row = 0; row < shelves.length; row++) {
        const y = shelves[row];
        const split = display && row >= 1 && row <= 3;
        for (const dz of split ? [-1.094, 1.094] : [0]) {
          const w = split ? 0.699 : 2.922;
          box(metal, x, y - 0.03, z + dz, 0.64, 0.06, w);
          box(brass, x - side * 0.321, y - 0.029, z + dz, 0.031, 0.052, w);
          box(gilt, x - side * 0.336, y - 0.014, z + dz, 0.008, 0.009, w);
        }
        if (row === shelves.length - 1) break;
        for (let col = -2; col <= 2; col++) {
          if (display && (row === 1 || row === 2) && Math.abs(col) < 2) continue;
          const age = random();
          add(new T.PlaneGeometry(0.471, 0.394), shade, x - side * 0.066, y + 0.0014,
            z + col * 0.563, 0, -PI / 2);
          lamps.push({
            x: x - side * (0.037 + random() * 0.057), y: y + 0.002,
            z: z + col * 0.563 + (random() - 0.5) * 0.057, side,
            size: 0.83 + random() * 0.184, angle: (random() - 0.5) * 0.94,
            fire: age < 0.161 ? 0.025 : 0.157 + 1.46 * age ** 2.47, tint: random(), close: true,
          });
        }
      }
    }
    // Receding stockrooms and a second register on the upper gallery.
    // The open back of each case lets players see the full depth of the archive.
    for (const [x, base] of [[5.985, 0.11], [9.135, 0.11], [11.64, 0.11], [9.46, 4.57]]) {
      if (!high && x === 9.135) continue;
      box(stone, side * x, base, -5.9, 0.61, 0.18, 27.47);
      for (let i = 0; i < 11; i++) box(metal, side * x - 0.22, base + 1.91, -19.53 + i * 2.73, 0.08, 4.006, 0.085);
      for (let row = 0; row < 6; row++) {
        const y = base + row * 0.62 + 0.1;
        box(metal, side * x, y - 0.028, -5.9, 0.54, 0.056, 27.37);
        for (let col = 0; col < 49; col++) {
          if (random() < 0.075) continue;
          lamps.push({ x: x * side, y, z: col * 0.559 - 19.35, side,
            angle: 0, size: 0.91, fire: 0.09 + random() ** 2 * 0.91, tint: random(), close: false });
        }
      }
    }
  }
  return lamps;
}

// One stamp atlas for all the paper tags. The cards curl at their bottom
// edge and turn on the string, leaving the exhibit recesses unobstructed.
function recordTags({ add, rod, mat, random }, lamps) {
  const atlas = canvasMap(1024, 768, c => {
    for (let i = 0; i < 8; i++) {
      c.save();
      c.translate(256 * (i % 4), i < 4 ? 0 : 384);
      const color = ['#c5a96e', '#aa865a', '#baa587', '#d2b78a'][i % 4];
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(8, 47);
      c.lineTo(47, 6);
      c.lineTo(209, 6);
      c.lineTo(248, 47);
      c.lineTo(248, 373);
      c.lineTo(8, 377);
      c.closePath();
      c.fill();
      for (let j = 0; j < 500; j++) {
        c.fillStyle = j % 2 ? '#532c0f1c' : '#f9dda924';
        c.fillRect(11 + random() * 228, 47 + random() * 315, 1 + random() * 8, random() * 4);
      }
      c.fillStyle = '#432c1d';
      c.textAlign = 'center';
      c.font = 'bold 22px Georgia, serif';
      c.fillText('RETURNS', 128, 99);
      c.font = 'bold 38px monospace';
      c.fillText(String(714 + 391 * i).padStart(4, '0'), 128, 167);
      for (let j = 0; j < 3; j++) stroke(c, 31, 206 + j * 43, 224, 206 + j * 43, '#62381a99', 2);
      for (const radius of [18, 9]) {
        c.fillStyle = radius === 18 ? '#74512f' : '#201914';
        c.beginPath();
        c.arc(128, 41, radius, 0, TAU);
        c.fill();
      }
      c.fillStyle = i < 5 ? '#85391e' : '#2b5449';
      c.fillRect(9, 323, 237, 22);
      if (i % 3 === 0) {
        c.strokeStyle = '#9f361baf';
        c.lineWidth = 9;
        c.beginPath();
        c.arc(164, 258, 57, 0, TAU);
        c.stroke();
      }
      c.restore();
    }
  });
  const paper = new T.MeshStandardMaterial({
    name: 'Unclaimed returns', map: atlas, roughness: 0.87, alphaTest: 0.4,
    side: T.DoubleSide, emissive: 0x453523, emissiveMap: atlas,
  });
  for (const lamp of lamps) {
    if (!lamp.close || lamp.y < 0.5 || random() > 0.243) continue;
    const { side, y } = lamp;
    const z = lamp.z + 0.091 * (random() - 0.5);
    if (exhibits.some(e => e.side === side && Math.abs(e.z - z) < 0.875 && y < 2.35)) continue;
    const card = new T.PlaneGeometry(0.108, 0.164, 1, 3);
    const { uv, position } = card.attributes;
    const cell = Math.floor(random() * 8);
    for (let i = 0; i < uv.count; i++) {
      position.setZ(i, 0.026 * (1 - uv.getY(i)) ** 2);
      uv.setXY(i, (uv.getX(i) + cell % 4) / 4, (uv.getY(i) + Math.floor(cell / 4)) / 2);
    }
    card.computeVertexNormals();
    const twist = (random() - 0.5) * 0.39;
    const x = side * 2.516;
    add(card, paper, x, y - 0.143, z, -side * PI / 2 + twist, 0, twist);
    rod(mat.brass, V(side * 2.541, y - 0.021, z), V(x, y - 0.082, z - side * twist * 0.066), 0.0026, 4);
    add(new T.CylinderGeometry(0.009, 0.012, 0.02, 6), mat.gilt, side * 2.547, y - 0.019, z, 0, 0, PI / 2);
  }
}

function lanternGlass(random) {
  return canvasMap(384, 256, (c, w, h) => {
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#1d1008');
    sky.addColorStop(0.29, '#95562b');
    sky.addColorStop(0.67, '#fba751');
    sky.addColorStop(1, '#652205');
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i++) {
      const x = random() * w;
      stroke(c, x, 0, x + random() * 5, h, i % 2 ? '#fff0a11c' : '#351d0d19', 1.8 * random());
    }
    for (let i = 0; i < 4; i++) {
      const x = 48 + i * 96;
      const flame = c.createRadialGradient(x, 152, 0, x, 152, 44);
      flame.addColorStop(0, '#fffef2');
      flame.addColorStop(0.146, '#fff0b0');
      flame.addColorStop(0.59, '#ffa336a0');
      flame.addColorStop(1, '#ff8e2b00');
      c.save();
      c.translate(0, -152);
      c.scale(1, 2);
      c.fillStyle = flame;
      c.fillRect(x - 60, 74, 121, 181);
      c.restore();
      stroke(c, x - 31, 36, x - 32, 186, '#fff2d08c', 2);
      stroke(c, x + 38, 0, x + 38, h, '#441e088c', 2.2);
      stroke(c, x - 2, 244, x, 179, '#58200db0', 3);
    }
    for (let i = 0; i < 730; i++) {
      c.fillStyle = i % 3 ? '#40170644' : '#fff5c546';
      c.fillRect(random() * w, random() * h, 0.5 + random() * 3, 0.7 + random() * 1.6);
    }
  });
}

function lanternShell(close, high) {
  const n = close ? (high ? 16 : 12) : 7;
  const parts = [];
  if (close) {
    parts.push(lathe([[0, 0], [0.141, 0], [0.146, 0.019], [0.125, 0.032], [0.132, 0.044],
      [0.123, 0.063], [0.101, 0.077], [0.093, 0.088]], n));
    parts.push(lathe([[0.091, 0.314], [0.144, 0.324], [0.141, 0.341], [0.114, 0.348],
      [0.105, 0.369], [0.062, 0.392], [0.062, 0.422], [0.08, 0.426], [0.038, 0.448], [0, 0.451]], n));
    for (const y of [0.106, 0.279]) parts.push(new T.TorusGeometry(0.127, 0.006, 4, n).rotateX(PI / 2).translate(0, y, 0));
    for (let j = 0; j < 4; j++) {
      const a = (j + 0.5) * PI / 2;
      const p = (r, y) => V(r * cos(a), y, r * sin(a));
      parts.push(curve([p(0.117, 0.031), p(0.145, 0.089), p(0.145, 0.286), p(0.115, 0.347)], 0.008, 5, 4));
    }
    parts.push(curve([V(-0.123, 0.329, 0), V(-0.144, 0.431, 0), V(-0.068, 0.494, 0),
      V(0.072, 0.494, 0), V(0.144, 0.431, 0), V(0.123, 0.329, 0)], 0.0067, 14, 4));
    if (high) {
      for (const x of [-0.144, 0.144]) {
        parts.push(new T.CylinderGeometry(0.012, 0.012, 0.046, 7).rotateZ(PI / 2).translate(x, 0.328, 0));
      }
    }
  } else {
    parts.push(lathe([[0.143, 0], [0.13, 0.056], [0.094, 0.079]], n));
    parts.push(lathe([[0.111, 0.307], [0.146, 0.335], [0.065, 0.386], [0.042, 0.43]], n));
    for (const x of [-0.108, 0.108]) {
      parts.push(new T.BoxGeometry(0.014, 0.302, 0.012).translate(x, 0.19, 0.084));
    }
  }
  return join(parts);
}

function lightArchive(kit, lamps, camera) {
  const { root, mat, high, random } = kit;
  const lens = new T.MeshBasicMaterial({ name: 'Recorded light', map: lanternGlass(random) });
  const close = lamps.filter(l => l.close), far = lamps.filter(l => !l.close);
  const shell = new T.MeshStandardMaterial({
    name: 'Kerosene housings', map: mat.bronze, color: 0xffe1b8, metalness: 0.62, roughness: 0.36,
    emissive: 0x321606, emissiveMap: mat.bronze, bumpMap: high ? mat.bronze : null, bumpScale: 0.012,
  });
  function instances(geometry, material, count, name, mirror = true) {
    const mesh = new T.InstancedMesh(geometry, material, count);
    mesh.name = name;
    mesh.frustumCulled = false;
    if (mirror) mesh.layers.enable(mirrorLayer);
    root.add(mesh);
    return mesh;
  }
  const distant = lathe([[0.141, 0], [0.109, 0.074], [0.119, 0.295], [0.147, 0.34], [0.05, 0.407]], 6);
  const tint = [];
  for (let i = 0; i < distant.attributes.position.count; i++) {
    const y = distant.attributes.position.getY(i);
    const value = y < 0.058 || y > 0.315 ? 0.041 : 0.91;
    tint.push(value, value, value);
  }
  distant.setAttribute('color', new T.Float32BufferAttribute(tint, 3));
  const stock = lens.clone();
  stock.vertexColors = true;
  const stores = instances(distant, stock, far.length, 'East and west stacks', false);
  const sets = [true, false].map(detail => {
    const body = instances(lanternShell(detail, high), shell, close.length, detail ? 'Hinges and curved cages' : 'Archive housings', false);
    const glass = instances(lathe(detail ? [[0.096, 0.055], [0.124, 0.102], [0.124, 0.276], [0.094, 0.327]]
      : [[0.121, 0.057], [0.119, 0.327]], detail ? 14 : 7), lens, close.length, 'The borrowed lights');
    return { glass, body };
  });
  const dummy = new T.Object3D();
  const flame = new T.Color();
  const patina = new T.Color();
  function setLamp(lamp, i, glass, body = null) {
    const { x, y, z, size, side, angle, tint, fire } = lamp;
    dummy.position.set(x, y, z);
    dummy.rotation.y = -side * PI / 2 + angle;
    const width = size * (0.902 + 0.226 * tint);
    dummy.scale.set(width, size * (0.929 + 0.115 * Math.abs(cos(11 * z))), width);
    dummy.updateMatrix();
    glass.setMatrixAt(i, dummy.matrix);
    flame.setRGB(2.33 * fire, (0.699 + 0.528 * tint) * fire, (0.224 + 0.193 * tint) * fire);
    glass.setColorAt(i, flame);
    if (body) {
      body.setMatrixAt(i, dummy.matrix);
      // Different years of manufacture share hardware but oxidize differently.
      if (tint < 0.226) patina.setRGB(0.27, 0.682, 0.778);
      else if (tint < 0.4) patina.setRGB(0.33, 0.292, 0.254);
      else patina.setRGB(0.922 + tint * 0.53, 0.633 + tint * 0.52, 0.49 + tint * 0.27);
      body.setColorAt(i, patina);
    }
  }
  far.forEach((l, i) => setLamp(l, i, stores));
  const xyz = [], glow = [];
  for (const l of close) {
    if (l.fire < 0.22) continue;
    xyz.push(l.x - 0.144 * l.side, l.y + l.size * 0.182, l.z);
    glow.push(0.94 * l.fire, 0.49 * l.fire, 0.14 * l.fire);
  }
  const sparks = new T.BufferGeometry();
  sparks.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  sparks.setAttribute('color', new T.Float32BufferAttribute(glow, 3));
  const halos = new T.Points(sparks, new T.PointsMaterial({
    map: mat.lampHalo, size: 2.34, vertexColors: true, transparent: true, depthWrite: false,
    opacity: 0.4, blending: T.AdditiveBlending,
  }));
  halos.layers.enable(mirrorLayer);
  halos.name = 'Glass bloom';
  root.add(halos);
  let last = V(Infinity, 0, 0);
  return seconds => {
    halos.material.opacity = 0.385 + 0.021 * sin(seconds * 1.08) + 0.017 * sin(seconds * 2.79);
    if (camera.position.distanceToSquared(last) < 0.1225) return;
    last = camera.position.clone();
    const counts = [0, 0];
    for (const lamp of close) {
      const d2 = (lamp.x - last.x) ** 2 + (lamp.z - last.z) ** 2 + (lamp.y - last.y) ** 2;
      const index = d2 < (high ? 31.36 : 15.21) ? 0 : 1;
      const { glass, body } = sets[index];
      setLamp(lamp, counts[index]++, glass, body);
    }
    sets.forEach(({ glass, body }, i) => {
      glass.count = body.count = counts[i];
      glass.instanceMatrix.needsUpdate = body.instanceMatrix.needsUpdate = true;
      if (glass.instanceColor) glass.instanceColor.needsUpdate = true;
      if (body.instanceColor) body.instanceColor.needsUpdate = true;
    });
  };
}

// The reflection camera uses a separate layer. It sees the glass, window light,
// doorway and architectural silhouettes, but skips the tiny brass fittings.
const puddleShader = {
  name: 'Broken reflections',
  uniforms: {
    tDiffuse: { value: null }, textureMatrix: { value: null }, color: { value: null },
    grain: { value: null }, seconds: { value: 0 },
  },
  vertexShader: `
    uniform mat4 textureMatrix;
    varying vec4 projected;
    varying vec3 world;
    void main() {
      world = (modelMatrix * vec4(position, 1.)).xyz;
      projected = textureMatrix * vec4(position, 1.);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform sampler2D grain;
    uniform float seconds;
    varying vec4 projected;
    varying vec3 world;
    void main() {
      vec2 p = world.xz;
      float rock = texture2D(grain, p * .24).r;
      float grit = texture2D(grain, p * 1.43).g;
      vec2 uv = projected.xy / projected.w;
      vec2 cell = floor(p * .76);
      float hash = fract(sin(dot(cell, vec2(72.7, 19.9))) * 4137.);
      float age = fract(seconds * .38 + hash * 9.7);
      vec2 r = fract(p * .76) - vec2(.37 + hash * .26, .53 - hash * .19);
      float d = length(r) - age * .23;
      float ring = sin(167. * d) * exp(-61. * abs(d)) * (1. - age);
      vec2 wobble = vec2(grit - .095, rock - .105) * vec2(.069, .15);
      uv += wobble + r * .12 * ring;
      vec2 blur = vec2(.0016, .0057) * (1. + 2.4 * grit);
      vec3 reflected = .34 * texture2D(tDiffuse, uv).rgb;
      reflected += .165 * (texture2D(tDiffuse, uv + blur).rgb + texture2D(tDiffuse, uv - blur).rgb);
      reflected += .165 * (texture2D(tDiffuse, uv + vec2(0.,blur.y * 2.)).rgb +
                           texture2D(tDiffuse, uv - vec2(0.,blur.y * 2.)).rgb);
      float grazing = 1. - clamp(normalize(cameraPosition - world).y, 0., 1.);
      float pool = smoothstep(.061, .15, rock * .66 + grit * .34);
      float amount = (.178 + .52 * grazing * grazing) * (.26 + .74 * pool);
      gl_FragColor = vec4(reflected * vec3(.93,.99,1.04), amount);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

// Pack stone relief and the crossing trails of damp and dry patches into
// two channels of a single small linear texture. Tile the octaves exactly.
function wornStone(random) {
  const size = 256;
  const values = new Float32Array(size * size);
  const ease = v => v * v * (3 - 2 * v);
  for (let n = 4, weight = 0.71; n <= size; n *= 2, weight *= 0.64) {
    const field = Float32Array.from({ length: n * n }, () => random() - 0.5);
    for (let y = 0, index = 0; y < size; y++) {
      const py = y * n / size, iy = Math.floor(py), f = ease(py - iy);
      const row = iy * n, next = (iy + 1) % n * n;
      for (let x = 0; x < size; x++, index++) {
        const px = x * n / size, ix = Math.floor(px), s = ease(px - ix), j = (ix + 1) % n;
        const near = field[row + ix] * (1 - s) + field[row + j] * s;
        const far = field[next + ix] * (1 - s) + field[next + j] * s;
        values[index] += weight * (near * (1 - f) + far * f);
      }
    }
  }
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < values.length; i++) {
    const grit = values[i] + (random() - 0.5) * 0.061;
    data[i * 4] = Math.min(255, Math.max(0, 122 + grit * 138));
    data[i * 4 + 1] = Math.min(218, Math.max(55, 126 + grit * 400));
    data[i * 4 + 3] = 255;
  }
  const map = new T.DataTexture(data, size, size, T.RGBAFormat);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return map;
}

function floor(kit, camera, renderer) {
  const { root, box, add, high, mat, random } = kit;
  const { slate, black, brass, gilt } = mat;
  const wear = wornStone(random);
  const stone = new T.MeshStandardMaterial({
    name: 'Wet flagstones', color: 0x738a91, roughness: 0.66, metalness: 0.22, map: slate,
    vertexColors: true, roughnessMap: wear, bumpMap: wear, bumpScale: high ? 0.067 : 0.037,
  });
  const underlay = new T.MeshStandardMaterial({ name: 'Drainage', color: 0x090e10, roughness: 0.28 });
  box(underlay, 0, -0.1, -5.77, 26.46, 0.169, 30.2);
  for (let row = 0; row < 24; row++) {
    const z = 8.44 - 1.242 * row;
    for (let col = -4; col <= 4; col++) {
      const x = col * 0.912 + (row % 2 ? 0.45 : 0);
      const tile = new T.PlaneGeometry(0.899, 1.23, 5, 5);
      const { position, uv } = tile.attributes;
      const u = random(), v = random(), colors = [];
      const value = 0.81 + random() * 0.31;
      for (let i = 0; i < uv.count; i++) {
        const px = uv.getX(i), py = uv.getY(i);
        const edge = px === 0 || px === 1 || py === 0 || py === 1;
        const shade = edge ? 0.34 + random() * 0.47 : value;
        colors.push(shade, shade, shade);
        if (edge) {
          position.setXYZ(i, position.getX(i) * (0.981 + random() * 0.019),
            position.getY(i) * (0.988 + random() * 0.012), -0.001 - random() * 0.006);
        }
        uv.setXY(i, u + px * 0.41, v + py * 0.56);
      }
      tile.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
      tile.computeVertexNormals();
      add(tile, stone, x, 0, z, 0, -PI / 2);
    }
  }
  for (const sign of [-1, 1]) {
    box(black, 2.181 * sign, 0.001, -5.85, 0.117, 0.019, 29.61);
    for (const x of [2.121, 2.229]) box(brass, x * sign, 0.004, -5.85, 0.019, 0.018, 29.61);
    for (const z of bays) {
      box(gilt, 2.18 * sign, 0.009, z, 0.098, 0.009, 0.048);
      box(gilt, 2.18 * sign, 0.009, z + 0.079, 0.098, 0.009, 0.017);
    }
  }
  for (const z of [-2.49, -9.52, -16.58]) {
    box(black, 0, 0.005, z, 4.206, 0.014, 0.164);
    for (let j = 0; j < 73; j++) box(brass, j * 0.058 - 2.09, 0.012, z, 0.021, 0.009, 0.153);
  }

  if (!high || !renderer.extensions.has('EXT_color_buffer_float')) return null;
  const mirror = new Reflector(new T.PlaneGeometry(7.5, 29.47), {
    textureWidth: 640, textureHeight: 384, multisample: 0, clipBias: 0.001, shader: puddleShader,
  });
  mirror.name = 'Shallow water';
  mirror.position.set(0, 0.005, -5.77);
  mirror.rotation.x = -PI / 2;
  mirror.getReflectionCamera(camera).layers.set(mirrorLayer);
  mirror.renderOrder = -5;
  const shader = /** @type {T.ShaderMaterial} */ (mirror.material);
  shader.uniforms.grain.value = slate;
  shader.transparent = true;
  shader.depthWrite = false;
  root.add(mirror);
  return { mirror, shader };
}

function atmosphere(kit) {
  const { root, add, high, random, mat } = kit;
  const cone = canvasMap(256, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, 0);
    for (const [p, alpha] of [[0, 0], [0.14, 0.27], [0.3, 0.55], [0.54, 0.61], [0.83, 0.23], [1, 0]]) {
      g.addColorStop(p, 'rgba(202,233,255,' + alpha + ')');
    }
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 42; i++) {
      const x = 28 + random() * 187;
      stroke(c, x, 0, x, h, '#e4ffff10', 0.27 + random() * 5.1);
    }
    c.globalCompositeOperation = 'destination-in';
    const fade = c.createLinearGradient(0, 0, 0, h);
    fade.addColorStop(0, '#ffffffcc');
    fade.addColorStop(0.84, '#ffffff4f');
    fade.addColorStop(1, '#ffffff00');
    c.fillStyle = fade;
    c.fillRect(0, 0, w, h);
  });
  const ray = new T.MeshBasicMaterial({
    name: 'Light through the clerestory', map: cone, color: 0x91c9da, transparent: true,
    blending: T.AdditiveBlending, opacity: 0.33, depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
  });
  const haze = new T.MeshBasicMaterial({
    name: 'Misted glass', color: 0x91c9d4, transparent: true, depthWrite: false, opacity: 0.41,
    blending: T.AdditiveBlending, side: T.DoubleSide, forceSinglePass: true,
    map: radial([[0, '#f0ffffd8'], [0.28, '#daf6ff66'], [0.53, '#aadee62c'], [1, '#90e8ef00']]),
  });
  function shaft(start, end, tangent) {
    const shape = new T.PlaneGeometry(1, 1);
    const pos = shape.attributes.position;
    for (let i = 0; i < 4; i++) {
      const top = pos.getY(i) > 0;
      const v = (top ? start : end).clone().addScaledVector(tangent, pos.getX(i) * (top ? 1.41 : 3.91));
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    add(shape, ray);
  }
  for (const { side, z } of exhibits) {
    const upper = V(-side * 7.32, 7.43, z);
    const lower = V(side * 2.64, 0.04, z - 0.84);
    shaft(upper, lower, V(0.61, side * 0.81, 0));
    shaft(upper, lower, V(0, 0, 1));
  }
  shaft(V(0, 7.35, -20.16), V(-1.06, 0, -12.52), V(1.23, 0, 0.1));
  add(new T.PlaneGeometry(7.15, 5.63), haze, 0, 7.28, -19.994);
  for (const z of [-2.5, -9.5, -16.5]) {
    const upper = V(0.19, 10.132, z);
    const lower = V(-1.08, 0.038, z + 2.044);
    shaft(upper, lower, V(1.31, -0.151, 0));
    shaft(upper, lower, V(0, 0.174, 1.126));
    add(new T.PlaneGeometry(3.712, 4.97), haze, lower.x, 0.016, lower.z, 0, -PI / 2);
    add(new T.PlaneGeometry(4.57, 6.74), haze, -0.297, 5.51, z + 1.15, 0, -0.183, -0.115);
  }

  const count = high ? 636 : 214;
  const geom = new T.BufferGeometry();
  const coords = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage);
  const original = [];
  for (let i = 0; i < count; i++) {
    original.push([random() * 8.5 - 4.25, random() * 6.3, random() * 28 - 20.3]);
  }
  geom.setAttribute('position', coords);
  const dust = new T.Points(geom, new T.PointsMaterial({
    size: 0.044, color: 0xffd399, map: mat.lampHalo, blending: T.AdditiveBlending,
    transparent: true, opacity: 0.59, depthWrite: false,
  }));
  dust.name = 'Suspended salt';
  dust.frustumCulled = false;
  root.add(dust);

  const drops = new T.BufferGeometry();
  const runs = [];
  const n = high ? 392 : 132;
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1;
    const z = bays[i % bays.length] + (random() - 0.5) * 3.036;
    runs.push([side * 7.377, random() * 2.59, z, 0.08 + 0.24 * random()]);
  }
  const glints = new T.BufferAttribute(new Float32Array(n * 6), 3).setUsage(T.DynamicDrawUsage);
  drops.setAttribute('position', glints);
  // beads that have run: each its own strength, fading out above the drop's head
  const shade = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) shade.fill(0.05 + 0.95 * ((i * 0.618) % 1) ** 4, i * 6, i * 6 + 3);
  drops.setAttribute('color', new T.BufferAttribute(shade, 3));
  const rain = new T.LineSegments(drops, new T.LineBasicMaterial({
    color: 0xd6feff, vertexColors: true, transparent: true, depthWrite: false, opacity: 0.3,
    blending: T.AdditiveBlending,
  }));
  rain.frustumCulled = false;
  rain.name = 'Rain on the high panes';
  root.add(rain);
  return seconds => {
    for (let i = 0; i < count; i++) {
      const [x, y, z] = original[i];
      coords.setXYZ(i, x + 0.247 * sin(seconds * 0.3 + y), y + 0.25 * sin(x + seconds * 0.41), z + 0.17 * cos(seconds * 0.27 + x));
    }
    coords.needsUpdate = true;
    for (let i = 0; i < n; i++) {
      const [x, t, z, v] = runs[i];
      const y = 8.455 - (t + seconds * v) % 2.54;
      glints.setXYZ(i * 2, x, y, z);
      glints.setXYZ(i * 2 + 1, x, y + v * 0.2, z + 0.004);
    }
    glints.needsUpdate = true;
  };
}

function lighting({ root, high }) {
  const air = new T.HemisphereLight(0x95c4d5, 0x9a5c33, 1.13);
  const sky = new T.DirectionalLight(0xb3e1ff, 1.09);
  sky.position.set(5, 9, -3.5);
  for (const light of [air, sky]) light.layers.enable(mirrorLayer);
  root.add(air, sky);
  const end = lightPool(root, 'The last threshold', 0xffbd6f, 6.13, 5.1, 0, 2.4, -19.02);
  const inlet = lightPool(root, 'Fanlight', 0x9edfff, 22.8, 10.4, -0.4, 5.93, -17.08);
  if (high) {
    // Two area lights approximate the thousands of individual filaments.
    // Keep the reflection camera inexpensive by omitting this indirect pass.
    RectAreaLightUniformsLib.init();
    for (const side of [-1, 1]) {
      const field = new T.RectAreaLight(0xff9c4b, 1.06, 24.8, 3.33);
      field.name = 'Banked lamplight';
      field.position.set(side * 2.66, 1.993, -5.96);
      field.lookAt(0, 1.63, -5.96);
      root.add(field);
    }
  }
  return time => {
    end.intensity = 6.13 + sin(time * 1.42) * 0.277;
    inlet.intensity = 22.8 + sin(time * 0.29) * 1.27;
  };
}

/** A 30-metre archive with three reserved bays and a free central corridor. */
export function createHall(scene, { quality, renderer, camera }) {
  const root = new T.Group();
  root.name = 'Municipal Lantern Vault';
  const previousFog = scene.fog;
  const fog = new T.FogExp2(0x11252e, 0.0315);
  const high = quality === 'high';
  let seed = 5071;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const mat = materials(high, random);
  const kit = { ...workshop(root), high, root, random, mat };
  arches(kit);
  entrances(kit);
  const lamps = racks(kit);
  recordTags(kit, lamps);
  const archive = lightArchive(kit, lamps, camera);
  const ground = floor(kit, camera, renderer);
  const particles = atmosphere(kit);
  const light = lighting(kit);
  kit.finish();
  scene.fog = fog;
  scene.add(root);
  let disposed = false;
  function update(timeSec) {
    if (disposed) return;
    archive(timeSec);
    light(timeSec);
    particles(timeSec);
    if (ground) ground.shader.uniforms.seconds.value = timeSec;
  }
  update(0);

  function dispose() {
    if (disposed) return;
    disposed = true;
    root.removeFromParent();
    if (scene.fog === fog) scene.fog = previousFog;
    if (ground) {
      ground.mirror.removeFromParent();
      ground.mirror.geometry.dispose();
      ground.mirror.dispose();
    }
    const surfaces = new Set();
    const textures = new Set();
    root.traverse(child => {
      if (child instanceof T.InstancedMesh) child.dispose();
      if (child instanceof T.Mesh || child instanceof T.LineSegments || child instanceof T.Points) {
        child.geometry.dispose();
        surfaces.add(child.material);
      }
    });
    for (const material of surfaces) {
      for (const value of Object.values(material)) if (value instanceof T.Texture) textures.add(value);
      material.dispose();
    }
    for (const texture of textures) texture.dispose();
    root.clear();
  }
  return { update, dispose };
}
