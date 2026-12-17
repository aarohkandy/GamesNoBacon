import * as THREE from 'three';
import { createFlash } from './taggers.js';

// The bind pose for every joint is identity. Vertices are authored in joint
// space, so the whole athlete can share a single draw call and shadow pass.
const kits = {
  a: {
    shell: 0xe45b22, highlight: 0xff893f, shade: 0x9c381c, panel: 0x522d26,
    pants: 0x373943, patch: 0xffdc87, glass: 0x713222, tint: 0xf79539, rim: 0xffcb60,
  },
  b: {
    shell: 0x127397, highlight: 0x28aac0, shade: 0x194762, panel: 0x163853,
    pants: 0x202d42, patch: 0x7bf7e0, glass: 0x0a394e, tint: 0x18abc9, rim: 0x6eead8,
  },
};
const ink = 0x111b27, rubber = 0x202933, textile = 0x303c49, piping = 0x556777;
const aluminum = 0x9daeb5, white = 0xf3edd8;
const sides = [-1, 1];
const geometryCache = new Map();
// Keep the team cues in the yoke, helmet band and radio ID. Rain shells
// use a darker coated fabric so their seams stay readable in blue light.
const rainKits = {
  a: {
    shell: 0xb85432, highlight: 0xdc6939, shade: 0x65403b, panel: 0x343338,
    pants: 0x29303a, patch: 0xf9bf71, glass: 0x40251e, tint: 0xf19c4e, rim: 0xfbd195,
  },
  b: {
    shell: 0x23637c, highlight: 0x3896ac, shade: 0x284659, panel: 0x1c303d,
    pants: 0x252f40, patch: 0x8ddfd6, glass: 0x0e293d, tint: 0x52b6d2, rim: 0xacfff6,
  },
};

function repeatMap(data, width, height, channel = 0) {
  const map = new THREE.DataTexture(data, width, height);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.channel = channel;
  map.needsUpdate = true;
  return map;
}

// Small, deterministic swatches are shared by the whole squad. The second
// UV set addresses four horizontal strips for fabric, rubber, coated shell
// and glass. Varying roughness here lets highlights break up across a fold.
function kitMaterial(wet) {
  const n = 96;
  const weave = new Uint8Array(n * n * 4);
  const normal = new Uint8Array(n * n * 4);
  const finish = new Uint8Array(n * n * 16);
  const relief = new Float32Array(n * n);
  const rough = wet ? [139, 99, 74, 39] : [225, 165, 109, 52];
  const metal = [0, 5, 31, 99];
  let seed = 4291;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = x + y * n;
      const thread = ((x + y) & 3) === 0 ? 1 : 0;
      const grain = random();
      const value = 251 - thread * 12 - grain * 14 - (x % 16 === 0 || y % 16 === 0 ? 9 : 0);
      weave.set([value, value, value, 255], i * 4);
      relief[i] = (thread * 0.09 + grain * 0.07) * (wet ? 0.6 : 1);
      const water = Math.sin((x + y) * Math.PI / 12) * Math.cos(y * Math.PI / 16)
        + Math.sin((x - y) * Math.PI / 24) * 0.74 + Math.cos(x * Math.PI / 8) * 0.44;
      for (let f = 0; f < 4; f++) {
        const variation = (grain - 0.5) * 20 + water * (wet ? 21 : 8);
        const sample = rough[f] + variation * (f === 3 ? 0.22 : 1);
        finish.set([255, Math.max(24, Math.min(255, sample)), metal[f], 255], (x + f * n + y * 4 * n) * 4);
      }
    }
  }
  if (wet) {
    // Wrap shallow droplet profiles across tile edges before differentiating.
    for (let i = 0; i < 100; i++) {
      const cx = random() * n, cy = random() * n, radius = 0.65 + random() ** 2 * 1.82;
      for (let y = Math.floor(cy) - 3; y <= cy + 4; y++) {
        for (let x = Math.floor(cx) - 3; x <= cx + 3; x++) {
          const d = ((x - cx) ** 2 + ((y - cy) * 0.74) ** 2) / (radius ** 2);
          if (d >= 1) continue;
          const j = ((x + n) % n) + ((y + n) % n) * n;
          relief[j] += 0.67 * Math.sqrt(1 - d);
        }
      }
    }
  }
  const at = (x, y) => relief[(x + n) % n + ((y + n) % n) * n];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = at(x - 1, y) - at(x + 1, y);
      const dy = at(x, y - 1) - at(x, y + 1);
      const scale = 127 / Math.sqrt(dx * dx + dy * dy + 1);
      normal.set([128 + scale * dx, 128 + scale * dy, 128 + scale, 255], 4 * (x + y * n));
    }
  }
  const finishes = repeatMap(finish, n * 4, n, 1);
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, map: repeatMap(weave, n, n), roughness: 1, metalness: 1,
    roughnessMap: finishes, metalnessMap: finishes, normalMap: repeatMap(normal, n, n),
    envMapIntensity: wet ? 1.14 : 0.83,
  });
  material.name = wet ? 'Rain shell' : 'Ripstop';
  material.normalScale.setScalar(wet ? 0.53 : 0.23);
  return material;
}
const cloth = kitMaterial(false);
const rainShell = kitMaterial(true);
const groundMat = new THREE.MeshBasicMaterial({
  vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
});

function makeRig() {
  const bones = [];
  function joint(name, parent) {
    const bone = new THREE.Bone();
    bone.name = name;
    bone.userData.paletteIndex = bones.length;
    bones.push(bone);
    if (parent) parent.add(bone);
    return bone;
  }
  const root = joint('Pelvis');
  const torso = joint('Spine', root);
  const head = joint('Helmet', torso);
  const pack = joint('Telemetry pack', torso);
  const limbs = sides.map(side => {
    const label = side < 0 ? 'L' : 'R';
    return {
      side,
      thigh: joint('Thigh.' + label, root), shin: joint('Shin.' + label, root),
      foot: joint('Shoe.' + label, root), upper: joint('Sleeve.' + label, torso),
      lower: joint('Forearm.' + label, torso), hand: joint('Glove.' + label, torso),
    };
  });
  return { bones, root, torso, head, pack, limbs };
}

function buildKit(team, rig) {
  const kit = kits[team];
  const { root, torso, head, pack } = rig;
  const positions = [], colors = [], rainColors = [], indices = [], weights = [], faces = [], uv = [], finishUV = [];
  const paint = new THREE.Color(), wetPaint = new THREE.Color();
  const weather = new Map(Object.keys(kit).map(key => [kit[key], rainKits[team][key]]));
  const unitBox = new THREE.BoxGeometry();
  const point = new THREE.Vector3(), tilt = new THREE.Euler();
  let finish = 0;

  function surface(bone, color) {
    paint.setHex(color);
    const dome = bone === head && color === kit.shell;
    wetPaint.setHex(dome ? 0x38434f : (weather.get(color) ?? color));
    if (color === kit.glass || color === kit.tint || color === kit.rim || color === aluminum) finish = 3;
    else if (bone === head && color !== rubber && color !== ink) finish = 2;
    else if (color === rubber || color === ink || color === piping) finish = 1;
    else finish = 0;
  }

  function vertex(bone, v, shade, u, t) {
    // The helmet sits above a narrow gaiter. Its visor still covers the
    // simulation's eye pivot while leaving the neck visible in silhouette.
    if (bone === head) positions.push(v.x * 0.763, v.y * 0.814 + 0.029, v.z * 0.819);
    else positions.push(v.x, v.y, v.z);
    colors.push(paint.r * shade, paint.g * shade, paint.b * shade);
    // Mud dries first at exposed ridges on the shins and sole edges.
    const boot = bone.name.startsWith('Shoe');
    const shin = bone.name.startsWith('Shin');
    const dust = (boot || shin) ? (boot ? 0.16 : 0.082) * (0.55 + 0.45 * Math.sin(129 * v.x + 54 * v.y + 83 * v.z)) : 0;
    const canvas = finish === 0 && (bone === pack || (bone === torso && v.z > 0.05));
    const wear = canvas ? 0.045 * Math.pow(Math.abs(Math.sin(83 * v.x + 107 * v.y - 51 * v.z)), 5) : 0;
    const density = shade * (1 - dust - wear);
    rainColors.push(wetPaint.r * density + 0.117 * dust + 0.24 * wear,
      wetPaint.g * density + 0.091 * dust + 0.19 * wear, wetPaint.b * density + 0.071 * dust + 0.145 * wear);
    // Identity binds let the hem follow the belt through a crouch. The
    // opposite gradient pins the radio straps while letting its base settle.
    const blend = bone === torso ? 1 - THREE.MathUtils.smoothstep(v.y, 0.052, 0.235)
      : bone === pack ? THREE.MathUtils.smoothstep(v.y, 0.217, 0.477) : 0;
    indices.push(bone.userData.paletteIndex, bone === pack ? torso.userData.paletteIndex : 0, 0, 0);
    weights.push(1 - blend, blend, 0, 0);
    uv.push(u * 7.5, t * 7.5);
    const strip = Math.max(0.035, Math.min(0.965, (u + 0.46) * 0.493));
    finishUV.push((finish + strip) * 0.25, t * 2.21);
    return positions.length / 3 - 1;
  }

  function box(bone, color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    surface(bone, color);
    tilt.set(rx, ry, rz);
    const pos = unitBox.getAttribute('position');
    const start = positions.length / 3;
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(pos, i);
      point.set(point.x * w, point.y * h, point.z * d).applyEuler(tilt);
      point.x += x;
      point.y += y;
      point.z += z;
      vertex(bone, point, 0.93 + 0.07 * (pos.getY(i) + 0.5), point.x + point.z, point.y + point.z);
    }
    for (const index of unitBox.index.array) faces.push(start + index);
  }

  // Stitch each row of a tapered cross section into an indexed mesh. Shared
  // side vertices let light roll across a sleeve or helmet. The separate cap
  // vertices preserve the hard edge on the bottom of a cuff or boot.
  function loft(bone, color, rows, count = 10, exponent = 0.88, open = false) {
    surface(bone, color);
    const curve = a => Math.sign(a) * Math.pow(Math.abs(a), exponent);
    const first = positions.length / 3;
    const width = Math.max(...rows.map(row => row[1])) * Math.PI;
    const caps = [[], []];
    for (let r = 0; r < rows.length; r++) {
      const [y, w, d, x = 0, z = 0, crease = 0, shade = 1] = rows[r];
      for (let i = 0; i < count; i++) {
        const a = (i + 0.5) * Math.PI * 2 / count;
        const fold = crease * (0.57 * Math.sin(a * 2 + r * 0.7) + 0.43 * Math.cos(a * 3 - r));
        point.set(x + curve(Math.sin(a)) * (w / 2 + fold), y + 0.67 * fold, z - curve(Math.cos(a)) * (d / 2 + fold));
        const edge = r === 0 ? 0.82 : (r === rows.length - 1 ? 0.94 : 1);
        vertex(bone, point, shade * edge * (1 + 3 * fold), i / count * width, y);
        if (!open && (r === 0 || r === rows.length - 1)) caps[r === 0 ? 0 : 1].push(point.clone());
        if (r === 0) continue;
        const a0 = first + (r - 1) * count + i;
        const b0 = first + (r - 1) * count + (i + 1) % count;
        faces.push(a0, a0 + count, b0 + count, a0, b0 + count, b0);
      }
    }
    for (const [top, cap] of caps.entries()) {
      const start = positions.length / 3;
      for (const v of cap) vertex(bone, v, top ? 1 : 0.72, v.x, v.z);
      for (let i = 1; i < count - 1; i++) faces.push(start, start + i + top, start + i + 1 - top);
    }
  }

  // Narrow face-on seam tape lies just proud of the textile. It follows
  // curved panels instead of adding a row of solid boxes to every seam.
  function tape(bone, color, path, w, front = false) {
    surface(bone, color);
    let previous = -1, u = 0;
    for (let i = 0; i < path.length; i++) {
      const [x, y, z] = path[i];
      const before = path[Math.max(0, i - 1)], after = path[Math.min(path.length - 1, i + 1)];
      const dx = after[0] - before[0], dy = after[1] - before[1];
      const k = (front ? -1 : 1) * w / (2 * Math.max(0.0001, Math.hypot(dx, dy)));
      u += Math.hypot(x - before[0], y - before[1]);
      const a = vertex(bone, point.set(x + dy * k, y - dx * k, z), 0.84, u, 0);
      vertex(bone, point.set(x - dy * k, y + dx * k, z), 1, u, w);
      if (i) faces.push(previous, a, a + 1, previous, a + 1, previous + 1);
      previous = a;
    }
  }

  // A broad, slightly squared belt line runs under the gathered hem. The
  // uneven rows include a deep fold where the two straps pull the shell in.
  loft(root, kit.pants, [[-0.115, 0.294, 0.212], [-0.056, 0.382, 0.265, 0, 0.008, 0.006],
    [0.005, 0.395, 0.276, 0, 0.005, 0.007], [0.09, 0.36, 0.248]], 12, 0.76);
  loft(root, ink, [[0.012, 0.397, 0.281], [0.052, 0.399, 0.283], [0.087, 0.388, 0.275]], 12, 0.72);
  box(root, aluminum, 0, 0.045, -0.14, 0.081, 0.045, 0.017);
  box(root, ink, 0, 0.045, -0.151, 0.039, 0.024, 0.008);
  loft(torso, kit.shell, [
    [0.057, 0.382, 0.259], [0.083, 0.396, 0.282, 0, 0.005, 0.005],
    [0.101, 0.413, 0.294, -0.003, 0.007, 0.011], [0.117, 0.393, 0.27, 0, 0.003, 0.012, 0.7],
    [0.143, 0.409, 0.29, 0.002, 0.006, 0.014], [0.163, 0.385, 0.269, 0, 0.004, 0.011, 0.78],
    [0.189, 0.402, 0.279, -0.003, 0.003, 0.009], [0.242, 0.386, 0.257, 0, 0, 0.01, 0.8],
    [0.33, 0.417, 0.278], [0.393, 0.447, 0.298, 0, -0.009, 0.006],
    [0.477, 0.448, 0.268], [0.537, 0.275, 0.214],
  ], 14, 0.75);
  loft(torso, kit.shade, [[0.059, 0.389, 0.279, 0, 0.003], [0.079, 0.406, 0.289, 0, 0.005, 0.004]],
    12, 0.72, true);
  loft(torso, kit.highlight, [[0.431, 0.448, 0.294], [0.476, 0.46, 0.295, 0, -0.005, 0.007],
    [0.511, 0.399, 0.271, 0, 0, 0.005], [0.543, 0.258, 0.21]], 12, 0.8, true);
  loft(torso, kit.panel, [[0.172, 0.388, 0.265, 0, 0.007, 0.004, 0.72],
    [0.198, 0.416, 0.295, 0, 0.005, 0.006], [0.23, 0.406, 0.288, 0, 0, 0.008, 0.78],
    [0.282, 0.421, 0.309, 0, 0, 0.009], [0.357, 0.453, 0.321, 0, 0, 0.007],
    [0.399, 0.45, 0.318, 0, -0.003, 0.009], [0.446, 0.404, 0.282, 0, -0.008, 0.006]],
    12, 0.74, true);
  loft(torso, textile, [[0.502, 0.242, 0.213], [0.525, 0.239, 0.205], [0.548, 0.193, 0.186, 0, -0.012]], 10, 0.88, true);
  loft(torso, ink, [[0.516, 0.18, 0.179], [0.549, 0.157, 0.169, 0, -0.012, 0.006],
    [0.564, 0.164, 0.173, 0, -0.013, 0.005, 0.8], [0.577, 0.156, 0.162, 0, -0.02],
    [0.598, 0.15, 0.163, 0, -0.024, 0.006], [0.672, 0.147, 0.166, 0, -0.036]], 12, 0.88, true);
  loft(torso, kit.shade, [[0.514, 0.252, 0.217], [0.535, 0.217, 0.207, 0, -0.01, 0.004]], 10, 0.88, true);
  // A folded hood sits behind the narrow collar and above the radio.
  loft(torso, kit.panel, [[0.465, 0.216, 0.079, 0, 0.112], [0.486, 0.29, 0.115, 0, 0.099, 0.009],
    [0.512, 0.279, 0.123, 0, 0.085, 0.012], [0.529, 0.232, 0.104, 0, 0.079, 0.008, 0.76],
    [0.551, 0.212, 0.084, 0, 0.071, 0.007]], 12);
  tape(torso, piping, [[-0.106, 0.52, 0.128], [-0.058, 0.512, 0.149], [0, 0.507, 0.158],
    [0.058, 0.512, 0.149], [0.106, 0.52, 0.128]], 0.005);
  box(torso, ink, 0, 0.39, -0.161, 0.264, 0.171, 0.035, -0.054);
  box(torso, kit.shade, 0, 0.393, -0.183, 0.223, 0.118, 0.019, -0.054);
  box(torso, kit.shell, 0, 0.408, -0.195, 0.202, 0.067, 0.008, -0.054);
  // The crest appears on the bib, pack, helmet, and shoulder guards.
  for (const s of sides) {
    box(torso, white, s * 0.031, 0.411, -0.201, 0.065, 0.016, 0.004, 0, 0, s * 0.395);
    box(torso, rubber, s * 0.124, 0.453, -0.137, 0.058, 0.183, 0.038, 0.181, 0, -s * 0.077);
    box(torso, rubber, s * 0.126, 0.526, -0.019, 0.058, 0.042, 0.224, 0.096);
    box(torso, aluminum, s * 0.129, 0.466, -0.161, 0.059, 0.023, 0.011);
    box(torso, ink, s * 0.141, 0.334, -0.14, 0.04, 0.159, 0.041, -0.166, 0, s * 0.085);
    box(torso, kit.panel, s * 0.124, 0.252, -0.149, 0.092, 0.139, 0.061, -0.073);
    box(torso, textile, s * 0.124, 0.294, -0.184, 0.093, 0.052, 0.015, -0.073);
    box(torso, piping, s * 0.124, 0.275, -0.195, 0.025, 0.04, 0.009);
    box(root, textile, s * 0.182, 0.024, 0.043, 0.064, 0.133, 0.119, 0.04, 0, s * 0.115);
    box(root, rubber, s * 0.206, 0.055, 0.043, 0.023, 0.047, 0.124);
    box(root, kit.highlight, s * 0.219, 0.051, 0.045, 0.009, 0.015, 0.074);
  }
  box(torso, rubber, 0, 0.248, -0.155, 0.133, 0.116, 0.054, -0.05);
  for (let i = 0; i < 3; i++) box(torso, piping, 0, 0.218 + 0.032 * i, -0.185, 0.121, 0.011, 0.009);
  // Soft pannier with an inset lid, a convex marked pocket and offsets
  // along the seams where the loaded fabric bulges around the webbing.
  loft(pack, 0x293440, [
    [0.173, 0.178, 0.081, 0, 0.154], [0.19, 0.229, 0.117, 0, 0.153, 0.005, 0.83],
    [0.224, 0.264, 0.148, 0.002, 0.149, 0.006], [0.27, 0.25, 0.135, 0, 0.151, 0.006, 0.76],
    [0.328, 0.263, 0.146, -0.002, 0.148, 0.006], [0.381, 0.248, 0.135, 0, 0.147, 0.005],
    [0.432, 0.231, 0.127, 0, 0.144, 0.004], [0.474, 0.174, 0.085, 0, 0.129],
  ], 12, 0.73);
  loft(pack, kit.shade, [[0.227, 0.148, 0.044, 0, 0.198], [0.251, 0.207, 0.068, 0, 0.2, 0.005],
    [0.314, 0.216, 0.073, 0, 0.201, 0.004], [0.391, 0.195, 0.061, 0, 0.196, 0.005],
    [0.424, 0.156, 0.042, 0, 0.184]], 10, 0.66, true);
  loft(pack, kit.shell, [[0.249, 0.155, 0.036, 0, 0.213], [0.269, 0.184, 0.052, 0, 0.219, 0.005],
    [0.294, 0.194, 0.05, 0, 0.22, 0.003, 0.87], [0.34, 0.195, 0.056, 0, 0.221, 0.003],
    [0.385, 0.181, 0.046, 0, 0.215], [0.402, 0.166, 0.037, 0, 0.206]], 12, 0.8, true);
  loft(pack, textile, [[0.393, 0.18, 0.06, 0, 0.199], [0.412, 0.214, 0.081, 0, 0.188, 0.004],
    [0.438, 0.202, 0.073, 0, 0.166, 0.005], [0.459, 0.162, 0.056, 0, 0.144]], 10, 0.72);
  tape(pack, white, [[-0.068, 0.354, 0.244], [-0.035, 0.34, 0.252], [0, 0.327, 0.253],
    [0.035, 0.34, 0.252], [0.068, 0.354, 0.244]], 0.017);
  tape(pack, piping, [[-0.089, 0.412, 0.221], [-0.049, 0.405, 0.23], [0, 0.404, 0.233],
    [0.049, 0.405, 0.23], [0.089, 0.412, 0.221]], 0.006);
  for (const s of sides) {
    // Shoulder yoke, webbing and curved load straps share the jacket bones.
    tape(torso, kit.shade, [[s * 0.079, 0.497, 0.136], [s * 0.134, 0.469, 0.135],
      [s * 0.178, 0.456, 0.105], [s * 0.215, 0.455, 0.068]], 0.038);
    tape(torso, rubber, [[s * 0.105, 0.52, 0.087], [s * 0.135, 0.47, 0.141],
      [s * 0.125, 0.415, 0.166], [s * 0.114, 0.372, 0.186]], 0.039);
    tape(torso, piping, [[s * 0.122, 0.495, 0.122], [s * 0.14, 0.468, 0.146],
      [s * 0.132, 0.417, 0.169]], 0.004);
    box(torso, piping, s * 0.133, 0.446, 0.158, 0.044, 0.017, 0.013, -0.28, 0, s * 0.21);
    tape(torso, kit.patch, [[s * 0.131, 0.423, 0.149], [s * 0.164, 0.428, 0.121],
      [s * 0.199, 0.435, 0.098], [s * 0.218, 0.446, 0.073]], 0.012);
    tape(torso, kit.shade, [[s * 0.151, 0.416, -0.143], [s * 0.182, 0.426, -0.118],
      [s * 0.218, 0.442, -0.082]], 0.023, true);
    tape(torso, kit.patch, [[s * 0.151, 0.416, -0.145], [s * 0.182, 0.426, -0.12],
      [s * 0.218, 0.442, -0.084]], 0.009, true);
    tape(torso, ink, [[s * 0.107, 0.233, 0.197], [s * 0.159, 0.22, 0.127],
      [s * 0.185, 0.218, 0.093], [s * 0.208, 0.221, 0.039]], 0.034);
    tape(torso, 0x76665c, [[s * 0.031, 0.092, 0.154], [s * 0.089, 0.097, 0.149],
      [s * 0.157, 0.113, 0.117], [s * 0.199, 0.143, 0.06]], 0.004);
    tape(pack, kit.shade, [[s * 0.071, 0.26, 0.235], [s * 0.084, 0.283, 0.238],
      [s * 0.086, 0.338, 0.24], [s * 0.079, 0.385, 0.231]], 0.007);
    for (let i = 0; i < 7; i++) {
      const y = 0.273 + 0.017 * i;
      const z = 0.239 + 0.0035 * Math.sin(i * 0.7);
      tape(pack, kit.highlight, [[s * 0.079, y - 0.004, z], [s * 0.079, y + 0.004, z - 0.0006]], 0.0026);
    }
    // Side gusset and compression loops turn away from the ID pocket.
    tape(pack, rubber, [[s * 0.098, 0.223, 0.201], [s * 0.119, 0.275, 0.194],
      [s * 0.118, 0.351, 0.193], [s * 0.104, 0.397, 0.189]], 0.019);
    for (let i = 0; i < 3; i++) {
      const y = 0.259 + 0.042 * i;
      tape(pack, 0x59626b, [[s * 0.102, y, 0.207], [s * 0.119, y + 0.001, 0.196],
        [s * 0.128, y + 0.006, 0.17]], 0.009);
    }
  }
  tape(pack, kit.patch, [[-0.057, 0.218, 0.222], [0, 0.214, 0.226], [0.057, 0.218, 0.222]], 0.009);
  loft(torso, ink, [[0.323, 0.037, 0.042, -0.151, 0.122], [0.35, 0.048, 0.061, -0.151, 0.126],
    [0.454, 0.044, 0.056, -0.149, 0.124], [0.472, 0.035, 0.042, -0.149, 0.119]], 8, 0.69);
  box(torso, rubber, -0.152, 0.53, 0.122, 0.008, 0.126, 0.009, -0.119);

  // A soft neck gaiter under a hard-shell helmet and a wraparound visor.
  loft(head, rubber, [
    [-0.131, 0.149, 0.17, 0, -0.013], [-0.092, 0.207, 0.223, 0, -0.008],
    [0.012, 0.243, 0.246], [0.128, 0.232, 0.221],
  ], 10);
  loft(head, kit.shade, [[-0.123, 0.168, 0.169, 0, -0.036], [-0.084, 0.216, 0.197, 0, -0.039],
    [-0.031, 0.229, 0.189, 0, -0.038]], 8);
  box(head, ink, 0, -0.071, -0.137, 0.101, 0.061, 0.027, -0.153);
  for (let i = 0; i < 3; i++) box(head, piping, 0, -0.088 + i * 0.016, -0.153, 0.07, 0.006, 0.008);
  loft(head, ink, [[-0.037, 0.243, 0.195, 0, -0.059], [-0.008, 0.286, 0.214, 0, -0.057],
    [0.079, 0.291, 0.218, 0, -0.05]], 10, 0.61);
  // One curved lens with a dark gasket and a graduated mirror coating. The
  // reflection from the scene probe follows the actor's pitch and bearing.
  const visor = [
    [-0.037, 0.089, kit.glass, 0.36], [-0.022, 0.121, kit.glass, 0.58],
    [-0.004, 0.137, kit.glass, 0.95], [0.017, 0.139, kit.tint, 0.34],
    [0.031, 0.139, kit.tint, 0.82], [0.052, 0.136, kit.glass, 1.13],
    [0.068, 0.124, kit.glass, 0.44],
  ];
  const seal = [], lensColumns = 17;
  for (const [row, [y, w, color, shade]] of visor.entries()) {
    surface(head, color);
    for (let i = 0; i < lensColumns; i++) {
      const v = 2 * i / (lensColumns - 1) - 1;
      const x = w * Math.sin(v * 1.36);
      const depth = -0.181 + 0.107 * (1 - Math.cos(v * 1.36)) + 2.9 * (y - 0.014) ** 2;
      point.set(x, y - 0.005 * v * v, depth);
      if (!row) seal.push([x, point.y, depth - 0.001]);
      const j = vertex(head, point, shade * (1 - 0.37 * v * v), x, y);
      if (row && i) {
        const k = j - lensColumns;
        faces.push(k - 1, j - 1, j, k - 1, j, k);
      }
    }
  }
  tape(head, rubber, seal, 0.009, true);
  tape(head, kit.rim, [[-0.067, 0.046, -0.167], [-0.043, 0.045, -0.176],
    [-0.018, 0.045, -0.181]], 0.0025, true);
  loft(head, ink, [[0.062, 0.306, 0.33], [0.102, 0.315, 0.336]], 12);
  loft(head, kit.shell, [
    [0.081, 0.322, 0.347], [0.115, 0.324, 0.349, 0, 0.003],
    [0.145, 0.313, 0.337, 0, 0.006], [0.178, 0.291, 0.313, 0, 0.011],
    [0.206, 0.251, 0.269, 0, 0.014], [0.228, 0.19, 0.213, 0, 0.017],
    [0.242, 0.111, 0.133, 0, 0.019], [0.247, 0.046, 0.062, 0, 0.019],
  ], 20, 0.95);
  loft(head, kit.highlight, [[0.074, 0.319, 0.357, 0, -0.006], [0.096, 0.327, 0.365, 0, -0.007]], 12);
  box(head, kit.panel, 0, 0.1, -0.167, 0.217, 0.036, 0.065, 0.032);
  box(head, kit.patch, 0, 0.101, -0.202, 0.084, 0.014, 0.007);
  if (team === 'a') {
    box(head, kit.patch, 0, 0.235, 0.006, 0.049, 0.02, 0.157, 0.01);
    box(head, kit.patch, 0, 0.193, -0.106, 0.049, 0.021, 0.115, -0.765);
    box(head, kit.patch, 0, 0.139, -0.159, 0.049, 0.066, 0.013, -0.282);
  } else {
    box(head, kit.panel, 0, 0.083, -0.184, 0.251, 0.021, 0.117, -0.058);
    for (const s of sides) box(head, kit.highlight, s * 0.049, 0.232, 0.016, 0.031, 0.027, 0.166);
  }
  for (const s of sides) {
    loft(head, ink, [[-0.047, 0.037, 0.053, s * 0.126, 0.03], [-0.018, 0.056, 0.108, s * 0.125, 0.027],
      [0.044, 0.059, 0.111, s * 0.126, 0.021], [0.085, 0.041, 0.069, s * 0.12, 0.018]]);
    loft(head, kit.panel, [[-0.037, 0.023, 0.055, s * 0.15, 0.03], [0.003, 0.041, 0.099, s * 0.147, 0.026],
      [0.038, 0.039, 0.096, s * 0.147, 0.021], [0.067, 0.028, 0.055, s * 0.144, 0.018]]);
    box(head, kit.highlight, s * 0.166, 0.017, 0.026, 0.011, 0.049, 0.053, -0.137);
    box(head, ink, s * 0.172, 0.014, 0.026, 0.008, 0.027, 0.025);
    box(head, kit.panel, s * 0.153, 0.127, -0.004, 0.029, 0.036, 0.131);
    for (let i = 0; i < 3; i++) {
      box(head, kit.shade, s * 0.131, 0.171, -0.041 + 0.042 * i, 0.031, 0.012, 0.018, 0, 0, -s * 0.753);
    }
    box(head, kit.patch, s * 0.076, 0.113, 0.152, 0.036, 0.023, 0.016, 0, s * 0.47);
    tape(head, kit.shade, [[s * 0.051, 0.205, 0.138], [s * 0.086, 0.172, 0.146],
      [s * 0.111, 0.146, 0.129]], 0.01);
  }

  for (const { side: s, thigh, shin, foot, upper, lower, hand } of rig.limbs) {
    // Tapered ripstop trousers, outer thigh pocket, compact knee guards.
    loft(thigh, kit.pants, [[-0.421, 0.13, 0.144], [-0.372, 0.161, 0.176, 0, 0, 0.008],
      [-0.353, 0.147, 0.166, 0, -0.004, 0.009, 0.76], [-0.317, 0.166, 0.196, 0, -0.009, 0.013],
      [-0.285, 0.158, 0.182, 0, -0.003, 0.005, 0.77], [-0.219, 0.181, 0.216, 0, -0.006, 0.007],
      [-0.152, 0.205, 0.226, 0, -0.002, 0.009], [-0.06, 0.202, 0.222, 0, 0.006, 0.009],
      [0.028, 0.18, 0.199, 0, 0.006], [0.066, 0.136, 0.164]], 12);
    loft(thigh, kit.panel, [[-0.295, 0.167, 0.197, 0, -0.004], [-0.261, 0.185, 0.211, 0, -0.006]]);
    box(thigh, piping, s * 0.078, -0.319, 0.007, 0.008, 0.08, 0.008, 0.08, 0, -s * 0.066);
    box(thigh, rubber, s * 0.078, -0.193, 0.001, 0.055, 0.171, 0.142, 0.045);
    box(thigh, textile, s * 0.107, -0.151, 0.002, 0.025, 0.074, 0.144, 0.045);
    box(thigh, kit.shell, s * 0.121, -0.137, -0.001, 0.007, 0.023, 0.124, 0.045);
    box(thigh, piping, s * 0.109, -0.208, 0.008, 0.01, 0.058, 0.033, 0.045);
    tape(thigh, textile, [[-s * 0.061, -0.152, 0.096], [0, -0.166, 0.111],
      [s * 0.049, -0.162, 0.092], [s * 0.074, -0.16, 0.073]], 0.009);
    tape(thigh, piping, [[-s * 0.056, -0.148, 0.097], [0, -0.162, 0.113], [s * 0.049, -0.158, 0.094]], 0.003);
    loft(shin, kit.pants, [[-0.407, 0.117, 0.119], [-0.338, 0.13, 0.137, 0, 0.006, 0.011],
      [-0.307, 0.137, 0.142, 0, 0.012, 0.009, 0.72], [-0.276, 0.151, 0.154, 0, 0.019, 0.012],
      [-0.245, 0.144, 0.153, 0, 0.018, 0.008, 0.82], [-0.176, 0.155, 0.182, 0, 0.023, 0.009],
      [-0.128, 0.16, 0.184, 0, 0.016, 0.009], [-0.081, 0.146, 0.161, 0, 0, 0.007],
      [0.02, 0.154, 0.15], [0.055, 0.135, 0.12]], 12);
    loft(shin, rubber, [[-0.103, 0.144, 0.162], [-0.083, 0.157, 0.178],
      [-0.007, 0.161, 0.178], [0.041, 0.149, 0.157], [0.068, 0.109, 0.12]]);
    loft(shin, piping, [[-0.083, 0.161, 0.181], [-0.072, 0.163, 0.182]]);
    box(shin, textile, s * 0.071, -0.186, -0.001, 0.014, 0.117, 0.021, 0.131);
    for (let i = 0; i < 4; i++) box(shin, piping, s * 0.08, -0.222 + i * 0.023,
      -0.005 + 0.003 * i, 0.003, 0.012, 0.004, 0.131);
    loft(shin, textile, [[-0.1, 0.116, 0.054, 0, -0.066], [-0.033, 0.162, 0.092, 0, -0.068],
      [0.042, 0.147, 0.07, 0, -0.063], [0.077, 0.111, 0.05, 0, -0.051]], 8, 0.53);
    box(shin, kit.shade, 0, -0.023, -0.116, 0.091, 0.032, 0.011);
    box(shin, kit.highlight, 0, -0.021, -0.124, 0.064, 0.009, 0.005);
    tape(shin, 0x696c6d, [[-0.041, -0.057, -0.103], [-0.017, -0.062, -0.106],
      [0.022, -0.057, -0.107]], 0.003, true);
    tape(shin, kit.patch, [[-0.044, -0.068, 0.081], [0, -0.072, 0.093], [0.044, -0.068, 0.081]], 0.009);
    loft(shin, kit.shade, [[-0.335, 0.136, 0.142, 0, 0.009], [-0.301, 0.144, 0.15, 0, 0.016]]);
    loft(foot, ink, [[-0.091, 0.125, 0.272, 0, -0.054], [-0.08, 0.14, 0.295, 0, -0.059],
      [-0.063, 0.148, 0.306, 0, -0.061], [-0.047, 0.146, 0.294, 0, -0.06]], 12, 0.62);
    loft(foot, 0x55534e, [[-0.067, 0.15, 0.302, 0, -0.059], [-0.056, 0.151, 0.307, 0, -0.062]], 12, 0.62);
    loft(foot, rubber, [[-0.048, 0.151, 0.296, 0, -0.057], [-0.008, 0.145, 0.282, 0, -0.059],
      [0.013, 0.143, 0.223, 0, -0.034], [0.039, 0.134, 0.175, 0, -0.009],
      [0.089, 0.134, 0.158, 0, 0.002], [0.11, 0.141, 0.149, 0, 0.002]], 12, 0.7);
    box(foot, kit.shade, 0, 0.012, 0.073, 0.096, 0.057, 0.02);
    box(foot, kit.highlight, s * 0.074, -0.014, -0.07, 0.008, 0.018, 0.105, 0.227);
    for (let i = 0; i < 3; i++) box(foot, piping, 0, 0.039 - 0.014 * i, -0.082 - 0.023 * i, 0.085, 0.011, 0.014, 0.528);

    // Windbreaker sleeves and layered foam gloves. Both arms point down in
    // local coordinates; the pose solver rotates them toward the tagger.
    loft(upper, kit.shell, [[-0.317, 0.119, 0.123], [-0.28, 0.142, 0.147, 0, 0, 0.01],
      [-0.255, 0.13, 0.137, 0, 0.005, 0.006, 0.75], [-0.227, 0.151, 0.164, 0, 0, 0.012],
      [-0.196, 0.141, 0.157, 0, -0.002, 0.007, 0.86], [-0.155, 0.153, 0.166, 0, 0, 0.006],
      [-0.067, 0.173, 0.182, 0, 0, 0.005], [0.01, 0.173, 0.181],
      [0.042, 0.152, 0.161], [0.066, 0.098, 0.112]], 12);
    loft(upper, kit.highlight, [[-0.057, 0.177, 0.185], [-0.015, 0.181, 0.19],
      [0.02, 0.171, 0.178], [0.053, 0.134, 0.15], [0.071, 0.085, 0.096], [0.077, 0.044, 0.052]], 12);
    loft(upper, kit.shade, [[-0.197, 0.155, 0.163], [-0.128, 0.164, 0.179]]);
    loft(upper, kit.patch, [[-0.173, 0.164, 0.174], [-0.154, 0.166, 0.179]]);
    tape(upper, kit.shade, [[-s * 0.062, -0.048, 0.066], [0, -0.041, 0.094],
      [s * 0.051, -0.036, 0.08], [s * 0.08, -0.019, 0.048]], 0.012);
    tape(upper, kit.patch, [[-s * 0.066, -0.061, 0.065], [0, -0.055, 0.094],
      [s * 0.053, -0.049, 0.081], [s * 0.081, -0.031, 0.049]], 0.006);
    box(upper, kit.panel, s * 0.079, -0.087, 0, 0.022, 0.091, 0.099);
    for (const t of sides) box(upper, white, s * 0.092, -0.078, t * 0.019, 0.006, 0.015, 0.044, -t * 0.425);
    loft(lower, kit.shell, [[-0.273, 0.089, 0.094], [-0.236, 0.117, 0.125, 0, 0, 0.006],
      [-0.209, 0.115, 0.119, 0, 0, 0.009, 0.73], [-0.178, 0.131, 0.138, 0, -0.004, 0.01],
      [-0.141, 0.129, 0.138, 0, 0, 0.006, 0.79], [-0.093, 0.147, 0.145, 0, 0, 0.01],
      [-0.052, 0.143, 0.151], [0.03, 0.125, 0.127]]);
    loft(lower, kit.panel, [[-0.141, 0.139, 0.145], [-0.09, 0.154, 0.16],
      [-0.014, 0.153, 0.155], [0.033, 0.132, 0.14], [0.054, 0.085, 0.097]]);
    loft(lower, rubber, [[-0.094, 0.078, 0.105, s * 0.039, 0.023], [-0.052, 0.092, 0.122, s * 0.038, 0.026],
      [-0.005, 0.095, 0.134, s * 0.037, 0.026], [0.034, 0.071, 0.101, s * 0.031, 0.022]]);
    loft(lower, ink, [[-0.294, 0.092, 0.094], [-0.262, 0.103, 0.109], [-0.224, 0.124, 0.129]]);
    box(lower, textile, s * 0.054, -0.22, 0, 0.03, 0.085, 0.1);
    box(lower, kit.patch, s * 0.072, -0.218, 0, 0.009, 0.046, 0.069);
    loft(hand, rubber, [[-0.055, 0.058, 0.073], [-0.037, 0.085, 0.101],
      [0.019, 0.093, 0.11], [0.042, 0.082, 0.101], [0.052, 0.067, 0.083]], 10, 0.72);
    box(hand, textile, s * 0.041, 0.002, 0.004, 0.014, 0.067, 0.073);
    box(hand, kit.shade, s * 0.049, 0.01, 0.012, 0.006, 0.023, 0.055);
    box(hand, rubber, -s * 0.036, 0.036, 0.002, 0.027, 0.031, 0.079, -0.24);
    for (let i = 0; i < 4; i++) {
      const y = 0.032 - i * 0.021;
      loft(hand, ink, [[y - 0.01, 0.052, 0.016, 0, -0.049], [y, 0.074, 0.029, 0, -0.049],
        [y + 0.009, 0.059, 0.018, 0, -0.048]], 6);
    }
  }

  unitBox.dispose();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(faces);
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('uv1', new THREE.Float32BufferAttribute(finishUV, 2));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  geometry.computeVertexNormals();
  // The alternate kit shares the vertex/index buffers and skeleton. Only
  // the color attribute changes when the player switches weather.
  const rain = new THREE.BufferGeometry();
  rain.setIndex(geometry.index);
  for (const [name, attribute] of Object.entries(geometry.attributes)) rain.setAttribute(name, attribute);
  rain.setAttribute('color', new THREE.Float32BufferAttribute(rainColors, 3));
  return { dry: geometry, wet: rain };
}

// One translucent draw for the body's diffuse shadow and two independently
// planted soles. Keep the projection in actor space so yaw does not pull a
// supporting foot's shadow around while the opposite foot steps.
const rim = Array.from({ length: 16 }, (_, i) => {
  const a = i * Math.PI / 8;
  return [Math.cos(a), Math.sin(a)];
});
const fanSize = rim.length + 1;
function contactGeometry() {
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.Float32BufferAttribute(new Float32Array(3 * fanSize * 3), 3);
  const color = new THREE.Float32BufferAttribute(new Float32Array(3 * fanSize * 4), 4);
  const indices = [];
  for (let id = 0; id < 3; id++) {
    const center = id * fanSize;
    for (let i = 0; i < rim.length; i++) {
      indices.push(center, center + 1 + (i + 1) % rim.length, center + 1 + i);
    }
    for (let i = 0; i < fanSize; i++) color.setXYZW(center+i, .012, .018, .032, 0);
  }
  geometry.setAttribute('position', position.setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color', color.setUsage(THREE.DynamicDrawUsage));
  geometry.setIndex(indices);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.45);
  return geometry;
}

function projectShadow(geometry, id, x, z, rx, rz, yaw, alpha) {
  const center = id * fanSize;
  const { position, color } = geometry.attributes;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  position.setXYZ(center, x, 0, z);
  color.setW(center, alpha);
  for (let i = 0; i < rim.length; i++) {
    const dx = rx * rim[i][0], dz = rz * rim[i][1];
    position.setXYZ(center + i + 1, x + c * dx + s * dz, 0, z + c * dz - s * dx);
  }
}
const down = new THREE.Vector3(0, -1, 0);
const direction = new THREE.Vector3(), segment = new THREE.Vector3(), bend = new THREE.Vector3();
const origin = new THREE.Vector3(), target = new THREE.Vector3(), middle = new THREE.Vector3();
const clamp = THREE.MathUtils.clamp;

function poseSegment(bone, from, to, length) {
  segment.subVectors(to, from);
  bone.position.copy(from);
  bone.scale.y = Math.max(0.001, segment.length() / length);
  bone.quaternion.setFromUnitVectors(down, segment.normalize());
}

// Solve a knee or elbow on the plane between the two endpoints and the pole.
// The grip and soles stay attached as the jacket leans and shoulders sway.
function jointBetween(first, second, upper, lower, poleX, poleY, poleZ) {
  direction.subVectors(target, origin);
  const distance = Math.max(0.001, direction.length());
  direction.divideScalar(distance);
  const along = (distance * distance + upper * upper - lower * lower) / (2 * distance);
  const height = Math.sqrt(Math.max(0, upper * upper - along * along));
  bend.set(poleX, poleY, poleZ);
  bend.addScaledVector(direction, -direction.dot(bend)).normalize();
  middle.copy(origin).addScaledVector(direction, along).addScaledVector(bend, height);
  poseSegment(first, origin, middle, upper);
  poseSegment(second, middle, target, lower);
}

const vertical = new THREE.Vector3(0, 1, 0);
const identity = new THREE.Quaternion();

// Work in continuous world yaw. Each stance foot keeps its own heading until
// lifted, even when the camera or a network snapshot crosses the +/-PI seam.
function createPivot() {
  const shoes = [{ yaw: 0, lift: 0 }, { yaw: 0, lift: 0 }];
  let previous, lastTime, facing = 0, hips = 0, velocity = 0;
  let active = -1, phase = 0, from = 0, to = 0, turning = false;

  function advance(yaw, time, step, reset, walking, moving, crouch) {
    if (previous == null || reset || time - lastTime > 0.45 || time < lastTime) {
      facing = hips = yaw;
      velocity = 0;
      active = -1;
      turning = false;
      for (const shoe of shoes) { shoe.yaw = yaw; shoe.lift = 0; }
    } else {
      facing += Math.atan2(Math.sin(yaw - previous), Math.cos(yaw - previous));
    }
    previous = yaw;
    lastTime = time;

    // Exact critically damped response for this frame's aim sample.
    const error = hips - facing;
    const rate = 15 + 8 * moving + 11 * THREE.MathUtils.smoothstep(Math.abs(error), 0.86, 2.4);
    const decay = Math.exp(-rate * step);
    const impulse = velocity + rate * error;
    hips = facing + (error + impulse * step) * decay;
    velocity = (velocity - rate * impulse * step) * decay;

    if (walking) {
      active = -1;
      turning = false;
      for (const shoe of shoes) {
        shoe.yaw = THREE.MathUtils.damp(shoe.yaw, hips, 22, step);
        shoe.lift = THREE.MathUtils.damp(shoe.lift, 0, 24, step);
      }
    } else {
      const left = Math.abs(facing - shoes[0].yaw), right = Math.abs(facing - shoes[1].yaw);
      if (active < 0) {
        // Ignore small aim corrections. Once moving, gather the trailing foot.
        turning = Math.max(left, right) > (turning ? 0.035 : 0.21);
        if (turning) {
          active = left === right ? Number(facing < shoes[0].yaw) : Number(right > left);
          from = to = shoes[active].yaw;
          phase = 0;
        }
      }
      if (active >= 0) {
        const foot = shoes[active], anchor = shoes[1 - active];
        const span = 1.04;
        if (phase < 0.55) to = clamp(facing, anchor.yaw - span, anchor.yaw + span);
        const hurry = THREE.MathUtils.smoothstep(Math.max(left, right), 1.1, 2.2);
        phase = Math.min(1, phase + step / (0.137 + 0.024 * crouch - 0.058 * hurry));
        foot.yaw = THREE.MathUtils.lerp(from, to, THREE.MathUtils.smoothstep(phase, 0, 1));
        foot.lift = (0.05 - 0.012 * crouch) * Math.sin(Math.PI * phase) ** 2 * clamp(Math.abs(to - from) * 2, 0.4, 1);
        if (phase === 1) { foot.lift = 0; active = -1; }
      }
      for (let i = 0; i < 2; i++) {
        if (i !== active) shoes[i].lift = THREE.MathUtils.damp(shoes[i].lift, 0, 24, step);
      }
    }
    // A sustained spin can outrun even the quicker steps. Release both
    // anchors together at the leg's twist limit so the knees never reverse.
    const release = clamp(0, hips - 1.2 - Math.min(shoes[0].yaw, shoes[1].yaw),
      hips + 1.2 - Math.max(shoes[0].yaw, shoes[1].yaw));
    if (release) {
      shoes[0].yaw += release;
      shoes[1].yaw += release;
      from += release;
      to += release;
    }
    return hips - facing;
  }
  return { advance, shoes, offset: i => shoes[i].yaw - facing };
}

export function createAthlete(team, createTagger) {
  const rig = makeRig();
  const { root, torso, head, pack, limbs } = rig;
  const group = new THREE.Group();
  group.name = 'Crosswind athlete ' + team;
  if (!geometryCache.has(team)) geometryCache.set(team, buildKit(team, rig));
  const kit = geometryCache.get(team);
  const body = new THREE.SkinnedMesh(kit.dry, cloth);
  body.name = 'Athlete';
  body.castShadow = true;
  body.receiveShadow = true;
  body.add(root);
  body.bind(new THREE.Skeleton(rig.bones));
  body.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.81, 0), 1.43);
  const shadow = new THREE.Mesh(contactGeometry(), groundMat);
  const sole = new THREE.Vector3(), soleHeading = new THREE.Vector3();
  shadow.name = 'Foot contact';
  shadow.position.y = 0.013;
  shadow.renderOrder = 1;
  group.add(body, shadow);

  const rack = new Map();
  const flashes = new Map();
  const socket = new THREE.Group();
  socket.name = 'Tagger mount';
  torso.add(socket);
  let gun, current, elapsed = 0, stride = 0, crouch = 0, moving = 0, fall = 0, prevAlive = true;
  const fallSign = team === 'a' ? -1 : 1;
  const carry = new THREE.Vector3();
  const inverseRoll = new THREE.Quaternion(), hipTurn = new THREE.Quaternion();
  const upperPose = new THREE.Quaternion(), footTurn = new THREE.Quaternion();
  const pivot = createPivot();
  let airborne = 0, rhythm = 0, hasRhythm = false;

  function update(state, dt) {
    const step = clamp(dt, 0, 0.1);
    elapsed += step;
    const alive = state.alive !== false;
    const storm = state.mapId === 'storm';
    body.material = storm ? rainShell : cloth;
    body.geometry = storm ? kit.wet : kit.dry;
    if (!hasRhythm && state.id != null) {
      // Stable timing per player keeps a squad from marching in lockstep.
      let hash = 0;
      for (const letter of String(state.id)) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0;
      rhythm = (hash % 89) * 2.39996;
      stride = rhythm;
      hasRhythm = true;
    }
    const time = state.time ?? elapsed;
    const speed = alive ? clamp(state.speed ?? 0, 0, 6) : 0;
    const pitch = clamp(state.pitch ?? 0, -1.18, 1.18);
    const deploying = state.interact > 0 ? 1 : 0;
    const reload = state.reload > 0 && state.reloadTime > 0
      ? Math.sin(Math.PI * clamp(state.reload / state.reloadTime, 0, 1)) : 0;
    const fireAge = state.fireAge ?? 10;
    const kick = fireAge < 0.18 ? Math.sin(17.45 * fireAge) * Math.exp(-16 * fireAge) : 0;
    if (state.gun && state.gun !== gun) {
      gun = state.gun;
      if (current) current.visible = false;
      if (!rack.has(gun)) {
        const tagger = createTagger(gun, true);
        const flash = createFlash(gun);
        tagger.add(flash);
        flashes.set(gun, flash);
        rack.set(gun, tagger);
        socket.add(tagger);
      }
      current = rack.get(gun);
      current.visible = true;
    }
    if (gun) {
      const flash = flashes.get(gun);
      flash.visible = alive && fireAge >= 0 && fireAge < 0.061;
      if (flash.visible) {
        flash.scale.setScalar(1.1 - fireAge * 8);
        flash.rotation.z = fireAge * 46;
      }
    }
    const respawn = alive && !prevAlive;
    if (respawn) { crouch = state.crouch ? 1 : 0; moving = airborne = 0; }
    prevAlive = alive;
    fall = alive ? 0 : Math.min(1, fall + step * 2.15);
    const drop = THREE.MathUtils.smoothstep(fall, 0, 1);
    const requested = state.crouch ? 1 : 0;
    airborne = THREE.MathUtils.damp(airborne, alive && state.grounded === false ? 1 : 0, 22, step);
    shadow.visible = state.grounded !== false;
    crouch = THREE.MathUtils.damp(crouch, requested, 20, step);
    moving = THREE.MathUtils.damp(moving, Math.min(1, speed / 4.8), 13, step);
    const walking = speed > 0.35 || state.grounded === false || !alive;
    const turn = step || state.yaw != null ? (1 - drop) * pivot.advance(state.yaw ?? group.rotation.y,
      time, step, respawn, walking, moving, crouch) : 0;
    const leftLift = pivot.shoes[0].lift, rightLift = pivot.shoes[1].lift;
    // The renderer supplies motion in aim space. Express it in hip space.
    const lateral = clamp(state.strafe ?? 0, -1, 1), longitudinal = clamp(state.forward ?? 1, -1, 1);
    const c = Math.cos(turn), s = Math.sin(turn);
    const strafe = lateral * c + longitudinal * s, forward = longitudinal * c - lateral * s;
    const aim = state.aim ? 1 : 0;
    const cadence = 5.7 + speed * 1.31 + 0.29 * Math.sin(rhythm);
    stride += step * cadence * Math.min(1, speed * 2) * (1 - 0.74 * airborne);
    const swing = Math.sin(stride), pass = Math.cos(stride);
    const gait = moving * (1 - 0.84 * airborne);
    const sway = swing * gait, support = pass * gait;
    const breath = Math.sin(time * 2.6 + rhythm) * 0.003 * (1 - moving);
    const hipHeight = 0.898 - crouch * 0.4814 - 0.24 * (leftLift + rightLift)
      - gait * (1 - 0.63 * crouch) * (0.032 + 0.024 * Math.cos(stride * 2)) + breath;
    const transfer = 0.28 * (leftLift - rightLift) - 0.027 * support * (1 - 0.45 * Math.abs(strafe));
    const hipTwist = 0.129 * sway * forward + 0.042 * support * strafe;
    const hipRoll = 0.049 * support - 0.023 * sway * strafe;
    root.position.set(transfer, THREE.MathUtils.lerp(hipHeight, 0.248, drop), 0.085 * crouch);
    root.rotation.set(0.089 * drop, hipTwist, hipRoll + fallSign * drop * 1.533);
    torso.rotation.set(-0.31 * crouch - 0.134 * moving * (1 - 0.75 * crouch) - 0.14 * deploying + 0.132 * pitch + 0.035 * kick,
      -(1.48 - 0.31 * aim) * hipTwist - 0.041, -0.74 * hipRoll - 0.028 * sway + 0.035 * reload - 0.066 * strafe * gait);
    head.position.set(0.012, 0.652, -0.058);
    head.rotation.set(0.78 * pitch - torso.rotation.x - 0.41 * deploying - 0.23 * reload,
      -root.rotation.y - torso.rotation.y, -0.18 * fallSign * drop + 0.018 * sway - 0.23 * hipRoll);

    // Aim stays anchored as the pelvis and shoulders counter-rotate.
    const loose = 1 - 0.76 * aim;
    const load = gait * (1 - drop) * (1 - 0.42 * crouch);
    pack.position.set(-0.003 * support * load, 0.0055 * Math.sin(stride * 2 - 0.78) * load,
      0.0035 * (1 - Math.cos(stride * 2 - 0.45)) * load);
    pack.rotation.set(0.007 * sway * load, -0.019 * support * load, 0.013 * sway * load);
    const aimAngle = pitch - torso.rotation.x - 0.46 * reload - 0.77 * deploying + 0.13 * kick;
    socket.rotation.set(aimAngle - 0.037 * support * loose, 0.041 - 0.3 * reload + 0.36 * hipTwist,
      0.51 * reload - (0.063 * moving + 0.034 * sway) * loose - 0.43 * deploying, 'YXZ');
    carry.set(0, -0.017, -0.347 + 0.046 * reload + 0.074 * kick).applyQuaternion(socket.quaternion);
    socket.position.set(0.103 - 0.043 * aim + 0.013 * sway * loose,
      0.504 + 0.054 * aim - 0.095 * deploying - 0.028 * gait * loose, -0.012).add(carry);
    socket.visible = drop < 0.74;

    // Rotate the pelvis around its own stance and retain the composed upper
    // pose. A fast turn should never pull the tagger or helmet off target.
    hipTurn.setFromAxisAngle(vertical, turn);
    upperPose.copy(root.quaternion).multiply(torso.quaternion);
    root.position.applyQuaternion(hipTurn);
    root.quaternion.premultiply(hipTurn);
    inverseRoll.copy(root.quaternion).invert();
    torso.quaternion.copy(inverseRoll).multiply(upperPose);

    for (const { side, thigh, shin, foot, upper, lower, hand } of limbs) {
      const phase = side * swing;
      // Heel recovery and toe clearance overlap briefly at running speed.
      // A narrow lateral step keeps the ankles from crossing on a strafe.
      const flight = Math.max(0, (speed - 3.2) * 0.063);
      const lift = Math.max(0, (pass * side + flight) / (1 + flight)) * gait;
      const travel = phase * gait * (0.337 - 0.143 * crouch);
      const reach = 0.157 + 0.074 * crouch + gait * (0.085 * Math.abs(strafe) - 0.039);
      origin.set(0.093 * side, -0.007, 0);
      const shoe = side < 0 ? 0 : 1;
      footTurn.setFromAxisAngle(vertical, pivot.offset(shoe) * (1 - drop));
      target.set(
        side * reach + travel * strafe * 0.319,
        0.093 - hipHeight + lift * (0.179 - 0.064 * crouch - 0.043 * phase) + pivot.shoes[shoe].lift,
        side * (0.112 * (1 - gait) + 0.079 * crouch + 0.045 * gait * Math.abs(strafe)) - travel * forward - 0.017 * crouch,
      );
      target.y += airborne * (0.145 - 0.082 * side);
      target.z += airborne * (0.214 * side - 0.024 * clamp(state.vy ?? 0, -4, 4));
      target.applyQuaternion(footTurn);
      target.x -= root.position.x;
      target.z -= root.position.z;
      if (drop > 0) {
        // Let the legs slide sideways on landing, keeping both shoes above
        // the floor while the pelvis rolls onto one side.
        target.x = THREE.MathUtils.lerp(target.x, 0.677 * fallSign + 0.055 * side, drop);
        target.y = 0.105 - root.position.y + 0.073 * drop + lift * 0.141 * (1 - drop);
        target.z = THREE.MathUtils.lerp(target.z, -0.17 + side * 0.206, THREE.MathUtils.smoothstep(drop, 0, 0.44));
      }
      target.applyQuaternion(inverseRoll);
      jointBetween(thigh, shin, 0.418, 0.407,
        0.23 * side + 0.197 * gait * strafe + 0.75 * drop * fallSign, Math.sin(drop * Math.PI) * 0.66, -1);
      foot.position.copy(target);
      const rollThrough = lift * (-0.37 + 0.64 * phase);
      foot.rotation.set(rollThrough - 0.19 * airborne, -0.16 * side - 0.21 * strafe * gait,
        0.055 * side * drop - 0.061 * lift * side);
      footTurn.premultiply(inverseRoll);
      if (drop > 0) footTurn.slerp(identity, drop);
      foot.quaternion.premultiply(footTurn);

      if (shadow.visible) {
        sole.set(0, -.088, -.055).applyQuaternion(foot.quaternion).add(foot.position)
          .applyQuaternion(root.quaternion).add(root.position);
        soleHeading.set(0, 0, 1).applyQuaternion(foot.quaternion).applyQuaternion(root.quaternion);
        const height = Math.max(0, sole.y - .006);
        const strength = .84 * Math.exp(-14 * height) * (1 - drop);
        projectShadow(shadow.geometry, 1 + shoe, sole.x, sole.z, .142 + .34 * height, .242 + .22 * height,
          Math.atan2(soleHeading.x, soleHeading.z), strength);
      }

      const right = side > 0;
      const armSwing = side * sway * loose;
      origin.set(side * (0.213 - 0.031 * drop), 0.475 + 0.013 * armSwing, 0.015 * armSwing);
      if (right) target.set(0.011, -0.091, 0.099);
      else if (gun === 'pulse') target.set(-0.034, -0.084, 0.057);
      else target.set(-0.015, -0.065, -0.18);
      target.applyQuaternion(socket.quaternion).add(socket.position);
      if (!right) {
        target.x -= 0.143 * reload + 0.123 * deploying;
        target.y -= 0.128 * reload + 0.083 * deploying;
        target.z += 0.247 * reload;
      }
      hand.position.copy(target);
      hand.quaternion.copy(socket.quaternion);
      hand.rotateZ(side * 0.19 - 0.061 * armSwing);
      if (!right) hand.rotateX(-0.44 * (gun !== 'pulse' ? 1 : 0));
      target.x += side * 0.032;
      target.y -= 0.022;
      target.z += 0.032;
      jointBetween(upper, lower, 0.305, 0.291, side * (0.49 - 0.42 * drop + 0.147 * armSwing),
        -1, 0.41 + 0.12 * armSwing - 0.051 * crouch);
    }
    if (shadow.visible) {
      shadow.position.y = storm ? .013 : .023;
      projectShadow(shadow.geometry, 0, 0, 0, .56 + .68 * drop, .46 + .14 * moving,
        turn * (1 - drop), .39 + .12 * crouch + .18 * drop);
      shadow.geometry.attributes.position.needsUpdate = true;
      shadow.geometry.attributes.color.needsUpdate = true;
    }
  }

  update({ alive: true }, 0);
  function dispose() {
    body.skeleton.dispose();
    shadow.geometry.dispose();
    // The taggers and athlete geometry are shared. Flashes belong only to
    // this rig, with one material shared between each flash's two elements.
    for (const flash of flashes.values()) {
      const materials = new Set();
      for (const child of flash.children) {
        child.geometry.dispose();
        materials.add(child.material);
      }
      for (const material of materials) material.dispose();
    }
    flashes.clear();
    rack.clear();
  }
  return { group, update, dispose };
}
