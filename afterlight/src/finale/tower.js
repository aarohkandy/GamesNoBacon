import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { sin, cos, PI } = Math;
const TAU = 2 * PI;
const V = (x, y, z) => new T.Vector3(x, y, z);
const Z = -1.65;

// A drop sheet in the plane of the window. The two components of the
// surface normal bend the distant panorama. Long thin tracks sit below
// the larger beads and catch much less light than their curved edges.
function windowWater(random, high) {
  const w = high ? 1792 : 896, h = high ? 768 : 384;
  const scale = w / 1792;
  const data = new Uint8Array(w * h * 4);
  function drop(x, y, rx, ry, alpha, lean) {
    const y0 = Math.max(0, Math.floor(y - ry)), y1 = Math.min(h - 1, Math.ceil(y + ry));
    for (let j = y0; j <= y1; j++) {
      const v = (j - y) / ry, cx = x + lean * v;
      const x0 = Math.max(0, Math.floor(cx - rx)), x1 = Math.min(w - 1, Math.ceil(cx + rx));
      for (let i = x0; i <= x1; i++) {
        const u = (i - cx) / rx;
        const r = u * u + v * v;
        if (r > 1) continue;
        const offset = (j * w + i) * 4;
        const coverage = alpha * Math.min(1, (1 - r) * 4.5);
        if (coverage < data[offset + 3]) continue;
        data[offset] = 128 + 121 * u;
        data[offset + 1] = 128 + 121 * v;
        data[offset + 2] = r * 255;
        data[offset + 3] = coverage;
      }
    }
  }
  for (let i = 0; i < (high ? 10200 : 5100); i++) {
    const x = random() * w, y = random() * h;
    const radius = (0.6 + random() ** 5 * 2.07) * scale + 0.34;
    const height = radius * (1.02 + random() * 1.18);
    if (i < 26) { // the few that have run
      const length = 6 + random() ** 2 * 40 * scale;
      const drift = length * (0.018 + 0.015 * random());
      drop(x + drift, y + length, 0.5 + radius * 0.54, length, 28 + random() * 58, drift);
    } else if (i < 235) random(), random(), random(); // the city behind keeps its layout
    drop(x, y, radius, height, 98 + random() * 149, height * 0.042);
  }
  const map = new T.DataTexture(data, w, h);
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

function addGlass({ root, random, high, skyline, owned }) {
  const drops = windowWater(random, high);
  owned.add(drops);
  const glass = new T.ShaderMaterial({
    uniforms: { city: { value: skyline }, drops: { value: drops } },
    transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: `
      varying vec2 st;
      varying vec2 panorama;
      varying vec4 reflections;
      void main() {
        st = uv;
        vec3 world = (modelMatrix * vec4(position, 1.)).xyz;
        vec3 ray = world - cameraPosition;
        panorama = vec2(0.5 + atan(ray.x, -ray.z) / 1.72,
                        0.5 + (cameraPosition.y + 51. * ray.y / length(ray.xz)) / 38.);
        // Mirror the two practical lights behind the glass and intersect
        // their virtual sight lines with the pane as the camera leans.
        vec3 hood = vec3(-1.771, 1.84, -2.13) - cameraPosition;
        vec3 lamp = vec3(0.75, 1.335, -3.218) - cameraPosition;
        reflections = vec4(ray.xy - hood.xy * ray.z / hood.z,
                           ray.xy - lamp.xy * ray.z / lamp.z);
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
    fragmentShader: `
      varying vec2 st;
      varying vec2 panorama;
      varying vec4 reflections;
      uniform sampler2D drops;
      uniform sampler2D city;
      void main() {
        vec4 d = texture2D(drops, st);
        vec2 normal = d.rg * 2. - 1.;
        vec3 refracted = texture2D(city, panorama - normal * vec2(0.030,0.062)).rgb;
        float rim = clamp(0.24 + 0.78 * dot(normal, vec2(-0.64,-0.77)), 0., 1.);
        float glint = rim * rim * (0.16 + d.b);
        vec3 bead = refracted * 0.58 + vec3(0.38,0.52,0.58) * glint;
        float fog = 0.018 + 0.072 * pow(1. - st.y, 5.);
        vec2 left = (reflections.xy + 0.041 * d.a * normal) * vec2(3.2,5.3);
        vec2 right = (reflections.zw + 0.041 * d.a * normal) * vec2(4.4,6.5);
        float warm = max(0., 1. - min(dot(left,left), dot(right,right)));
        vec3 reflection = mix(vec3(0.058,0.102,0.119), vec3(0.8,0.36,0.11), warm);
        float opacity = fog + 0.095 * warm * warm;
        bead += warm * glint * vec3(0.53,0.18,0.03);
        gl_FragColor = vec4(mix(reflection, bead, min(1., d.a * 3.)),
                            min(0.84, opacity + d.a * 0.76));
        #include <colorspace_fragment>
      }`,
  });
  // Interpolate the panorama projection over the glass instead of evaluating
  // trigonometry for every screen pixel, especially on high-DPI displays.
  const sheet = new T.Mesh(new T.PlaneGeometry(6.08, 2.62, 30, 12), glass);
  sheet.name = 'Rain on the observation windows';
  sheet.position.set(0, 1.9, Z);
  sheet.rotation.x = -0.028;
  sheet.renderOrder = 3;
  root.add(sheet);
}

// One profiled texture serves the lights behind the rain and the tungsten
// halo inside. The dark outer ring prevents double exposure at sprite edges.
function haloMap() {
  const size = 64, pixels = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const r = Math.hypot(i % size - 31.5, Math.floor(i / size) - 31.5) / 32;
    const intensity = (0.67 * Math.exp(-r * r * 48) + 0.36 * Math.exp(-r * r * 5)) * Math.max(0, 1 - r ** 4);
    pixels.set([255, 255, 255, Math.min(255, intensity * 255)], 4 * i);
  }
  const map = new T.DataTexture(pixels, size, size);
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

function rainOutside({ root, high, random }) {
  const count = high ? 710 : 280;
  const seeds = Array.from({ length: count }, () => [random(), random(), random(), random()]);
  const geometry = new T.BufferGeometry();
  const positions = new T.BufferAttribute(new Float32Array(count * 6), 3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position', positions);
  // each thread has its own strength, and fades to nothing at its upper end
  const shade = new T.BufferAttribute(new Float32Array(count * 6), 3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('color', shade);
  const lines = new T.LineSegments(geometry, new T.LineBasicMaterial({
    color: 0x94bed4, vertexColors: true, opacity: 0.42, transparent: true, depthWrite: false, toneMapped: false,
    blending: T.AdditiveBlending,
  }));
  lines.name = 'Rain beyond the glass';
  lines.frustumCulled = false;
  lines.renderOrder = 2;
  root.add(lines);
  return (time, dt) => {
    const crosswind = 0.054 * sin(0.65 * time) + 0.078;
    const shutter = 0.84 + Math.min(dt, 1 / 30) * 9.6;
    for (let i = 0; i < count; i++) {
      const [u, v, d, speed] = seeds[i];
      const z = -1.86 - d * 6.4;
      const y = 4.65 - (v * 7 + time * (3.7 + speed * 3.7)) % 7;
      const x = ((u * 17 + time * (0.39 + 0.31 * speed)) % 17) - 8.5 + y * crosswind;
      const length = (0.055 + 0.114 * speed) * shutter;
      positions.setXYZ(i * 2, x, y, z);
      positions.setXYZ(i * 2 + 1, x + length * crosswind, y + length, z);
      // bright only near the lamp behind the glass (mirrored at the pane)
      const near = (x - 0.75) ** 2 + (y - 1.33) ** 2 + (z + 3.2) ** 2;
      const b = (0.04 + 0.96 * ((i * 0.618) % 1) ** 4) * (0.12 + 1.6 / (1 + near * 0.7));
      shade.setXYZ(i * 2, b, b * (0.9 + 0.1 * speed), b * 0.95);
    }
    positions.needsUpdate = true;
    shade.needsUpdate = true;
  };
}

function addCity({ root, skyline, box, place, random, halo, high }) {
  const horizon = new T.MeshBasicMaterial({ map: skyline, color: 0xc8d7e2, toneMapped: false });
  const wrap = new T.PlaneGeometry(3.5, 38, 84, 1);
  const { position, uv } = wrap.attributes;
  for (let i = 0; i < position.count; i++) {
    const a = position.getX(i);
    position.setXYZ(i, 51 * sin(a), position.getY(i), -51 * cos(a));
    uv.setX(i, 0.5 + a / 1.72);
  }
  place(wrap, horizon);

  const iron = new T.MeshBasicMaterial({ color: 0x0b1d25, toneMapped: false });
  const haze = new T.MeshBasicMaterial({ color: 0x19343e, toneMapped: false });
  const lit = new T.MeshBasicMaterial({ color: 0xdca970, toneMapped: false });
  const red = new T.MeshBasicMaterial({ color: 0xef4c29, toneMapped: false });
  // The nearer roofs and telegraph wires pass across the distant shore at
  // different speeds when the listener leans to inspect the console.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const d = 10 + i * 3.13;
      const x = side * (0.64 + 0.11 * random()) * d;
      const y = -d * (0.047 + random() * 0.076);
      const width = 2.34 + random() * 1.96;
      box(i % 2 ? haze : iron, width, 6, 2.5, x, y - 3, -d);
      box(iron, width + 0.15, 0.105, 2.65, x, y, -d);
      box(iron, 0.31, 0.99, 0.36, x - 0.57, y + 0.485, -d);
      box(haze, 0.4, 0.09, 0.42, x - 0.57, y + 0.99, -d);
      for (let j = 0; j < 5; j++) {
        const wx = x + 0.163 * (j - 2) * width;
        box(random() < 0.34 ? lit : haze, 0.16, 0.33, 0.024, wx, y - 0.5, -d + 1.253);
      }
    }
    const mast = side * 7.29;
    box(iron, 0.045, 3.75, 0.045, mast, 0.22, -13.46);
    for (const h of [1.38, 1.71]) box(iron, 0.83, 0.037, 0.055, mast, h, -13.46);
    box(red, 0.035, 0.069, 0.054, mast, 2.13, -13.46);
    for (const h of [1.45, 1.76]) {
      const span = new T.CatmullRomCurve3([V(mast, h, -13.46), V(mast * 1.54, h - 0.35, -14.1), V(mast * 2.2, h + 0.42, -15)]);
      place(new T.TubeGeometry(span, 14, 0.011, 4), iron);
    }
  }

  // Quay lamps, windows and distant mastheads separated in three depth bands.
  for (const [distance, size, density] of [[16, 0.56, 52], [29, 0.9, 110], [41, 0.78, 180]]) {
    const points = [], colors = [];
    for (let i = 0; i < density * (high ? 1 : 0.54); i++) {
      const d = distance + 3 * random();
      const a = (random() - 0.5) * 1.64;
      if (Math.abs(a) < 0.17 && random() > 0.17) continue;
      const h = 1.6 + d * (0.068 - 0.171 * random() ** 0.8);
      points.push(d * sin(a), h, -d * cos(a));
      const color = new T.Color(random() < 0.19 ? 0xa1d0dd : 0xffbb72);
      color.multiplyScalar(0.18 + random() ** 4 * 0.84);
      colors.push(color.r, color.g, color.b);
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    const lights = new T.Points(geometry, new T.PointsMaterial({
      vertexColors: true, map: halo, size, opacity: 0.76, blending: T.AdditiveBlending,
      transparent: true, depthWrite: false, toneMapped: false,
    }));
    lights.name = 'Quayside lights at ' + distance + 'm';
    lights.renderOrder = -3;
    root.add(lights);
  }

  const x = 8.47, y = 2.33, z = -27.9;
  place(new T.CylinderGeometry(0.29, 0.83, 8, 16), haze, x, y - 4.26, z);
  place(new T.CylinderGeometry(0.51, 0.33, 0.22, 16), iron, x, y - 0.31, z);
  place(new T.ConeGeometry(0.399, 0.28, 14), iron, x, y + 0.36, z);
  place(new T.CylinderGeometry(0.16, 0.16, 0.4, 10), lit, x, y, z);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU;
    box(iron, 0.029, 0.49, 0.029, x + 0.268 * sin(a), y, z + 0.268 * cos(a));
  }
  const glow = new T.Sprite(new T.SpriteMaterial({
    map: halo, color: 0xffcf93, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false,
  }));
  glow.scale.setScalar(2.8);
  glow.position.set(x, y, z + 0.33);
  glow.renderOrder = -1;
  root.add(glow);

  const cone = new T.PlaneGeometry(18, 3.2).translate(9, 0, 0);
  const beam = new T.Mesh(cone, new T.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, blending: T.AdditiveBlending,
    side: T.DoubleSide, forceSinglePass: true,
    vertexShader: `
      varying vec2 st;
      void main() {
        st = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 st;
      void main() {
        float r = (st.y - 0.5) / (0.026 + st.x * 0.38);
        float scatter = 0.21 * exp(-2.4*r*r) * pow(1. - st.x, 1.65);
        gl_FragColor = vec4(0.69,0.77,0.71,scatter);
        #include <colorspace_fragment>
      }`,
  }));
  beam.name = 'Harbor sweep';
  beam.position.set(x, y, z);
  beam.renderOrder = -2;
  root.add(beam);
  return time => {
    beam.rotation.y = 3.57 + time * 0.221;
    glow.material.opacity = 0.47 + 0.52 * Math.max(0, -sin(beam.rotation.y)) ** 8;
    red.color.setHex(0xef4c29).multiplyScalar(0.15 + 0.85 * Math.max(0, cos(time * 2.4)) ** 6);
  };
}

function structure({ box, place, cable, random, finish }) {
  const { paint, oak, rubber, bronze, nickel } = finish;
  box(oak, 6.24, 0.1, 5.7, 0, -0.05, 1.1);
  box(paint, 6.22, 0.16, 5.8, 0, 3.24, 1.1);
  box(rubber, 6.25, 0.68, 0.16, 0, 0.34, -1.658);
  box(rubber, 6.22, 0.12, 0.24, 0, 3.154, -1.65);
  box(oak, 6.14, 0.079, 0.384, 0, 0.681, -1.51, 0.009);
  box(bronze, 6.14, 0.009, 0.014, 0, 0.698, -1.315, 0.003);
  box(paint, 6.14, 0.052, 0.135, 0, 0.745, -1.61, 0.008);
  box(rubber, 6.14, 0.016, 0.06, 0, 0.779, -1.627);
  for (let i = -5; i <= 5; i++) {
    box(oak, 0.549, 0.628, 0.041, i * 0.555, 0.322, -1.551, 0.005);
  }
  for (const side of [-1, 1]) {
    box(paint, 0.138, 3.24, 5.77, side * 3.07, 1.62, 1.1);
    box(oak, 0.132, 3.2, 0.187, side * 2.944, 1.58, -1.542, 0.028);
    for (const x of [side * 1.36, side * 2.736]) {
      box(rubber, 0.127, 2.48, 0.128, x, 1.934, -1.642, 0.008);
      box(paint, 0.096, 2.48, 0.137, x, 1.934, -1.582, 0.013);
      box(bronze, 0.008, 2.46, 0.015, x + side * 0.043, 1.935, -1.512, 0.003);
      for (let j = 0; j < 8; j++) {
        const y = 0.813 + j * 0.313;
        place(new T.CylinderGeometry(0.009, 0.013, 0.006, 9).rotateX(PI / 2), nickel, x, y, -1.511);
        place(new T.BoxGeometry(0.012, 0.0025, 0.002).rotateZ(PI * random()), rubber, x, y, -1.507);
      }
      // The worn locking dog closes over the sill, below the speaker's face.
      box(bronze, 0.077, 0.114, 0.017, x, 0.916, -1.507, 0.006);
      place(new T.CylinderGeometry(0.022, 0.027, 0.061, 12).rotateX(PI / 2), nickel, x, 0.922, -1.473);
      place(new T.CapsuleGeometry(0.009, 0.102, 2, 7).rotateZ(side * 0.42), bronze, x + 0.02 * side, 0.871, -1.44);
    }
    for (let i = 0; i < 4; i++) {
      const x = side * (2.78 + i * 0.038);
      cable(rubber, 0.013, [V(x, 3.11, -1.49), V(x, 2.49, -1.451), V(x - side * 0.08, 1.12, -1.5), V(x, 0.64, -1.41)]);
    }
  }
}

function receivingRack({ box, place, cable, finish, high, root, halo }) {
  const { paint, rubber, bronze, nickel, amber, paper, oak } = finish;
  const x = -2.106;
  box(oak, 0.638, 1.61, 0.424, x, 0.814, -1.262, 0.026);
  box(rubber, 0.592, 1.52, 0.031, x, 0.817, -1.047, 0.01);
  for (const side of [-1, 1]) box(bronze, 0.017, 1.513, 0.021, x + side * 0.296, 0.813, -1.026, 0.004);
  for (let i = 0; i < 5; i++) {
    const y = 1.461 - 0.198 * i;
    box(paint, 0.55, 0.188, 0.026, x, y, -1.027, 0.008);
    box(rubber, 0.201, 0.091, 0.024, x + 0.118, y + 0.019, -1.01, 0.006);
    box(i === 0 ? amber : paper, 0.176, 0.064, 0.011, x + 0.118, y + 0.019, -0.996, 0.004);
    for (let j = 0; j < 8; j++) {
      box(rubber, 0.002, j % 3 ? 0.008 : 0.014, 0.002, x + 0.047 + j * 0.02, y + 0.039, -0.99);
    }
    place(new T.BoxGeometry(0.004, 0.052, 0.003).rotateZ(0.35 - i * 0.18), rubber, x + 0.12, y + 0.016, -0.989);
    for (const dx of [-0.21, -0.089, 0.047, 0.107, 0.171, 0.236]) {
      const isDial = dx < 0;
      const py = isDial ? y : y - 0.058;
      const r = isDial ? 0.041 : 0.013;
      place(new T.CylinderGeometry(r, r, 0.024, 14).rotateX(PI / 2), nickel, x + dx, py, -1.008);
      place(new T.CylinderGeometry(r * 0.72, r * 0.77, 0.033, 10).rotateX(PI / 2),
        !isDial && i === 1 && dx > 0.14 ? amber : rubber, x + dx, py, -0.992);
    }
  }
  // A pair of jumper leads drops out of the operator's sight line.
  for (const i of [0, 1]) {
    const a = x + 0.109 + i * 0.061;
    cable(i ? rubber : bronze, 0.008, [V(a, 1.403, -0.992), V(a, 1.39, -0.897),
      V(a + 0.016, 1.28, -0.88), V(a + 0.049, 0.83 + i * 0.08, -0.836),
      V(a - 0.088, 0.745 + i * 0.06, -0.88), V(a - 0.062, 0.81 + i * 0.198, -0.99)]);
  }
  const lampX = -1.771, lampZ = -1.17;
  cable(bronze, 0.014, [V(x, 1.61, -1.29), V(x, 1.922, -1.29), V(x + 0.074, 2.033, -1.26),
    V(lampX, 2.084, lampZ), V(lampX, 2.00, lampZ)]);
  place(new T.CylinderGeometry(0.042, 0.056, 0.102, 14), bronze, lampX, 1.992, lampZ);
  const profile = [[0.028, 0.092], [0.051, 0.087], [0.083, 0.07], [0.13, 0.023], [0.174, -0.04], [0.171, -0.051]];
  place(new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)).reverse(), high ? 32 : 17), paint, lampX, 1.89, lampZ);
  place(new T.TorusGeometry(0.171, 0.005, 5, 28).rotateX(PI / 2), bronze, lampX, 1.843, lampZ);
  place(new T.CylinderGeometry(0.162, 0.164, 0.008, 28), amber, lampX, 1.841, lampZ);
  place(new T.SphereGeometry(0.048, 16, 8), amber, lampX, 1.84, lampZ);
  const sconce = new T.PointLight(0xffa656, 0.89, 2.07, 2);
  sconce.position.set(lampX, 1.78, lampZ + 0.05);
  const pool = new T.Sprite(new T.SpriteMaterial({
    map: halo, color: 0xff9952, opacity: 0.4, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false,
  }));
  pool.position.set(lampX, 1.825, lampZ + 0.116);
  pool.scale.set(0.77, 0.41, 1);
  pool.renderOrder = 4;
  root.add(sconce, pool);
}

function nightShift({ box, place, cable, finish }) {
  const { paint, rubber, bronze, paper, oak } = finish;
  // The hand-wound station clock reads 01:52 when Mara opens the circuit.
  const cx = 2.06, cy = 1.788;
  box(paint, 0.78, 0.079, 0.045, 2.414, cy, -1.567, 0.008);
  place(new T.CylinderGeometry(0.213, 0.221, 0.104, 36).rotateX(PI / 2), rubber, cx, cy, -1.484);
  place(new T.CylinderGeometry(0.189, 0.193, 0.015, 40).rotateX(PI / 2), paper, cx, cy, -1.428);
  place(new T.TorusGeometry(0.194, 0.012, 7, 44), bronze, cx, cy, -1.411);
  for (let i = 0; i < 60; i++) {
    const major = i % 5 === 0, a = -i * TAU / 60;
    const tick = new T.BoxGeometry(major ? 0.008 : 0.002, major ? 0.025 : 0.009, 0.003);
    place(tick.translate(0, major ? 0.159 : 0.167, 0).rotateZ(a), rubber, cx, cy, -1.418);
  }
  for (const [length, angle] of [[0.104, (1 + 52 / 60) / 12], [0.141, 52 / 60]]) {
    const hand = new T.BoxGeometry(0.009, length, 0.004).translate(0, 0.43 * length, 0).rotateZ(-TAU * angle);
    place(hand, rubber, cx, cy, -1.414);
  }
  place(new T.CylinderGeometry(0.013, 0.013, 0.01, 12).rotateX(PI / 2), bronze, cx, cy, -1.409);

  // An empty steam-bent oak chair, its back just above the console.
  const x = 2.044, z = -1.026;
  box(oak, 0.552, 0.071, 0.52, x, 0.532, z + 0.19, 0.029);
  for (const dx of [-0.232, 0.232]) {
    for (const dz of [-0.017, 0.397]) {
      place(new T.CylinderGeometry(0.022, 0.017, 0.512, 9), oak, x + dx, 0.26, z + dz);
    }
  }
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.208;
    place(new T.CylinderGeometry(0.013, 0.014, 0.664, 8).rotateX(-0.061), oak,
      x + sin(a) * 0.436, 0.879, z - 0.038 + (1 - cos(a)) * 0.436);
  }
  const rail = [];
  for (let i = -5; i <= 5; i++) {
    const a = i * 0.136;
    rail.push(V(x + sin(a) * 0.436, 1.183 + cos(a) * 0.024, z - 0.057 + (1 - cos(a)) * 0.436));
  }
  cable(oak, 0.035, rail);
  for (const y of [1.108, 1.113]) cable(bronze, 0.002, rail.map(v => V(v.x, y, v.z)));
}

function assemble(root) {
  const batches = new Map();
  const place = (geometry, material, x = 0, y = 0, z = 0) => {
    geometry.translate(x, y, z);
    if (!batches.has(material)) batches.set(material, []);
    if (geometry.index) {
      const expanded = geometry.toNonIndexed();
      geometry.dispose();
      geometry = expanded;
    }
    batches.get(material).push(geometry);
  };
  const box = (material, w, h, d, x, y, z, radius = 0) =>
    place(radius ? new RoundedBoxGeometry(w, h, d, 1, radius) : new T.BoxGeometry(w, h, d), material, x, y, z);
  const cable = (material, radius, points) =>
    place(new T.TubeGeometry(new T.CatmullRomCurve3(points), Math.max(16, 3 * points.length), radius, 7), material);
  function bake() {
    for (const [material, parts] of batches) {
      const geometry = parts.length === 1 ? parts[0] : mergeGeometries(parts);
      if (!geometry) throw new Error('Mismatched geometry in the broadcast room');
      if (parts.length > 1) for (const part of parts) part.dispose();
      geometry.clearGroups();
      const mesh = new T.Mesh(geometry, material);
      mesh.name = 'Bellweather · ' + (material.name || 'harbor');
      root.add(mesh);
    }
    batches.clear();
  }
  return { place, box, cable, bake };
}

/**
 * @param {T.Scene} scene
 * @param {{camera?: T.PerspectiveCamera, renderer?: T.WebGLRenderer, quality?: string, motion?: boolean}} options
 */
export function createTower(scene, { quality = 'high', motion = true } = {}) {
  const root = new T.Group();
  root.name = 'Bellweather · broadcast tower';
  const high = quality === 'high';
  const owned = new Set();
  const loader = new T.TextureLoader();
  let seed = 19230715;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const image = name => {
    const url = new URL('../../assets/models/' + name + '.jpg', import.meta.url).href;
    const map = loader.load(url, undefined, undefined, error => console.error('Could not load ' + url, error));
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = high ? 4 : 2;
    owned.add(map);
    return map;
  };
  const skyline = image('tower-skyline');
  skyline.wrapS = T.MirroredRepeatWrapping;
  const oak = image('cabin-oak'), paint = image('cabin-paint'), brass = image('boat-brass');
  const halo = haloMap();
  owned.add(halo);
  const finish = {
    paint: new T.MeshStandardMaterial({ name: 'enameled iron', map: paint, color: 0x959b9e, metalness: 0.48, roughness: 0.44, bumpMap: paint, bumpScale: 0.016 }),
    oak: new T.MeshStandardMaterial({ name: 'worn walnut', map: oak, color: 0xb19c85, roughness: 0.39, bumpMap: oak, bumpScale: 0.013 }),
    bronze: new T.MeshStandardMaterial({ name: 'tarnished brass', map: brass, color: 0xd8ad74, metalness: 0.82, roughness: 0.42 }),
    nickel: new T.MeshStandardMaterial({ name: 'latches', color: 0x92816a, metalness: 0.77, roughness: 0.37 }),
    rubber: new T.MeshStandardMaterial({ name: 'black fittings', color: 0x12171a, roughness: 0.57 }),
    amber: new T.MeshBasicMaterial({ name: 'pilot lamps', color: 0xffcd89, toneMapped: false }),
    paper: new T.MeshStandardMaterial({ name: 'aged ivory', color: 0xb1a07d, roughness: 0.68 }),
  };
  const kit = { ...assemble(root), root, high, random, finish, halo, skyline, owned };
  structure(kit);
  receivingRack(kit);
  nightShift(kit);
  const sweep = addCity(kit);
  addGlass(kit);
  const rain = rainOutside(kit);
  kit.bake();
  const sky = new T.HemisphereLight(0x9fb9cc, 0x392720, 0.44);
  const windowLight = new T.DirectionalLight(0x83c3e8, 1.64);
  windowLight.position.set(-2.22, 3.7, -4.7);
  root.add(sky, windowLight);
  scene.add(root);
  let closed = false, lastTime = -1;
  function update(timeSec, dt = 0) {
    const time = motion ? timeSec : 0;
    if (closed || time === lastTime) return;
    lastTime = time;
    sweep(time);
    rain(time, dt);
  }
  update(0);
  function dispose() {
    if (closed) return;
    closed = true;
    root.removeFromParent();
    root.traverse(part => {
      if (part instanceof T.Mesh || part instanceof T.LineSegments || part instanceof T.Points || part instanceof T.Sprite) {
        owned.add(part.geometry);
        owned.add(part.material);
      } else if (part instanceof T.Light) {
        owned.add(part);
      }
    });
    for (const resource of owned) resource.dispose();
    owned.clear();
    root.clear();
  }
  return { update, dispose };
}
