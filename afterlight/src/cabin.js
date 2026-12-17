import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const DESK = -1.205;
const { sin, cos, PI } = Math;
const vec = (x, y, z) => new T.Vector3(x, y, z);

function paint(width, height, draw, color = true) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new T.CanvasTexture(canvas);
  if (color) texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function radial(stops) {
  return paint(128, 128, c => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, value] of stops) g.addColorStop(at, value);
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
}

function line(c, x, y, x2, y2, color, weight = 1) {
  c.strokeStyle = color;
  c.lineWidth = weight;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x2, y2);
  c.stroke();
}

// A damp carbon-copy envelope. Tide stains have bled across the cancelling ink.
function postmark(random) {
  return paint(768, 464, (c, w, h) => {
    const paper = c.createLinearGradient(0, 0, 0, h);
    paper.addColorStop(0, '#927050');
    paper.addColorStop(0.16, '#beaa87');
    paper.addColorStop(0.7, '#c5ae85');
    paper.addColorStop(1, '#998364');
    c.fillStyle = paper;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 13000; i++) {
      c.fillStyle = random() > 0.52 ? '#3a2a1933' : '#ffe5ac30';
      c.fillRect(random() * w, random() * h, random() * 5, random() * 1.6);
    }
    c.fillStyle = '#453522';
    c.font = 'bold 19px monospace';
    c.fillText('OFFICE OF RETURNS', 35, 49);
    line(c, 34, 61, 246, 61, '#4a301d', 2);
    c.font = '14px monospace';
    c.fillText('BELLWEATHER  /  09–117', 35, 82);
    c.font = 'italic 48px Georgia, serif';
    c.fillText('Mara Venn', 213, 222);
    c.font = 'italic 33px Georgia, serif';
    c.fillText('Low Bell', 222, 301);
    for (let i = 0; i < 3; i++) line(c, 194, 240 + 75 * i, 633, 240 + 75 * i, '#685039a1', 1.2);
    c.save();
    c.translate(425, 351);
    c.rotate(-0.105);
    c.font = 'italic 27px Georgia, serif';
    c.fillStyle = '#26322bc9';
    c.fillText('Return via quay 14', 0, 0);
    for (const y of [8, 12]) line(c, 147, y, 224 + random() * 16, y - 4, '#25312991', 1.8);
    c.restore();
    c.save();
    c.translate(644, 111);
    c.rotate(-0.18);
    c.strokeStyle = '#742d18b8';
    c.lineWidth = 6;
    for (const radius of [61, 49]) {
      c.beginPath();
      c.arc(0, 0, radius, 0, TAU);
      c.stroke();
    }
    c.fillStyle = '#742d18c4';
    c.font = 'bold 23px monospace';
    c.fillText('DUE', -20, 9);
    for (let i = 0; i < 4; i++) line(c, -169, -25 + 16 * i, -38, -25 + 16 * i, '#692d1d90', 3);
    c.restore();
    for (let i = 0; i < 36; i++) {
      const x = random() * w, y = (i % 2 ? h : 0) + 40 * (random() - 0.5);
      const stain = c.createRadialGradient(x, y, 0, x, y, 14 + random() * 133);
      stain.addColorStop(0, '#39230d29');
      stain.addColorStop(0.82, '#30170216');
      stain.addColorStop(1, '#41281000');
      c.fillStyle = stain;
      c.fillRect(0, 0, w, h);
    }
  });
}

function calibration() {
  return paint(512, 160, (c, w, h) => {
    const g = c.createRadialGradient(232, 144, 14, 246, 117, 295);
    g.addColorStop(0, '#ffe9a3');
    g.addColorStop(0.72, '#ba6824');
    g.addColorStop(1, '#341f13');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let row = 0; row < 2; row++) {
      const y = 30 + row * 73;
      line(c, 15, y, 496, y, '#2e1b11', 2);
      for (let i = 0; i <= 70; i++) {
        const x = 18 + i * 6.77;
        line(c, x, y, x, y + (i % 5 === 0 ? 19 : 8), '#3c230e', 1.4);
        if (i % 10 === 0) {
          c.fillStyle = '#321702';
          c.font = '16px monospace';
          c.fillText(String(14 + 3 * i + 100 * row), x - 12, y + 38);
        }
      }
    }
    line(c, 298, 0, 300, h, '#87200d', 4);
  });
}

function wetGlass(random, high) {
  return paint(high ? 2048 : 1024, high ? 640 : 320, (c, w, h) => {
    c.scale(w / 2048, h / 640);
    for (let i = 0; i < 300; i++) {
      const x = random() * 2048, y = random() * 650;
      const length = 13 + 213 * random() ** 2;
      const wash = c.createLinearGradient(x, y - length, x, y);
      wash.addColorStop(0, '#b9e9f100');
      wash.addColorStop(1, '#c8e8e917');
      line(c, x + 3.5, y - length, x, y, wash, random() * 2 + 0.4);
    }
    for (let i = 0; i < 6900; i++) {
      const x = random() * 2048, y = random() * 640;
      const r = 0.4 + 2.6 * random() ** 5;
      const ry = r * (1.1 + random() * 1.3);
      c.fillStyle = '#020f174a';
      c.beginPath();
      c.ellipse(x, y, r, ry, 0.06, 0, TAU);
      c.fill();
      c.strokeStyle = '#beeafd70';
      c.lineWidth = Math.min(0.91, r * 0.65);
      c.beginPath();
      c.ellipse(x, y, r, ry, 0.06, 0.64, 2.4);
      c.stroke();
    }
  });
}

function grain(random, high) {
  return paint(high ? 1024 : 512, high ? 512 : 256, (c, w, h) => {
    c.fillStyle = '#909090';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < w * 5; i++) {
      const x = random() * w, y = random() * h;
      const length = 1 + random() ** 2 * w * 0.21;
      line(c, x, y, x + length, y + 5 * random() - 2.5, random() > 0.5 ? '#fcfcfc5b' : '#00000060', 0.2 + random() * 1.3);
    }
    for (let i = 0; i < 335; i++) {
      const x = random() * w, y = random() * h, radius = 0.46 + random() ** 4 * 6;
      c.fillStyle = '#36363693';
      c.beginPath();
      c.ellipse(x, y, radius * 1.57, radius, random() - 0.5, 0, TAU);
      c.fill();
    }
  }, false);
}

function tube(points, radius, segments, radial = 6) {
  return new T.TubeGeometry(new T.CatmullRomCurve3(points), segments, radius, radial);
}

// The same centreline drives both the twisted strands and their contact shadow.
function coilPath() {
  const rope = [];
  for (let i = 0; i <= 100; i++) {
    const t = i / 100, a = t * TAU * 4.35;
    const r = 0.245 + t * 0.314 + 0.012 * sin(3 * a);
    rope.push(vec(-1.674 + r * 1.23 * cos(a), DESK + 0.033 + 0.002 * sin(a * 2)
      + 0.019 * (1 - t), -0.135 + r * 0.79 * sin(a)));
  }
  rope.push(vec(-2.276, DESK + 0.033, 0.057), vec(-2.548, DESK + 0.032, -0.061),
    vec(-2.813, DESK + 0.031, 0.022), vec(-2.943, DESK + 0.022, 0.078));
  return new T.CatmullRomCurve3(rope);
}

// The marks lie in desk coordinates so rings and pencil strokes cross the
// varnish on adjoining boards. Keep the worn edges broken, not outlined.
function worktop(random, high, coil) {
  return paint(high ? 2048 : 1024, high ? 1024 : 512, (c, w) => {
    c.scale(w / 2048, w / 2048);
    c.translate(1024, 672);
    const score = (x, y, dx, dy, strength) => {
      line(c, x, y, x + dx, y + dy, '#120b09ad', strength + 0.65);
      line(c, x, y + 1.4, x + dx * 0.88, y + 1.4 + dy * 0.88, '#eabd7875', strength);
    };
    for (let i = 0; i < 770; i++) {
      const x = random() * 2048 - 1024, y = random() * 1024 - 672;
      const length = 1 + random() ** 7 * 58;
      score(x, y, length, (random() - 0.5) * length * 0.66, random() * 1.5 + 0.5);
    }
    for (const z of [-1.2825, -0.6375, 0.0075, 0.6525]) {
      for (let i = 0; i < 82; i++) {
        const x = -1010 + random() * 2020;
        const y = z * 320 + (random() > 0.5 ? 4.5 : -4.5);
        score(x, y, 2 + random() ** 3 * 39, random() - 0.5, 1 + 1.8 * random());
      }
    }
    for (const [x, y, r] of [[266, -291, 82], [-244, 151, 71], [280, -302, 79]]) {
      for (let i = 0; i < 23; i++) {
        c.beginPath();
        const start = random() * TAU;
        c.arc(x, y, r + random() * 4, start, start + random() * 1.3);
        c.strokeStyle = i % 3 ? '#100c0738' : '#e1b17832';
        c.lineWidth = random() * 4.5;
        c.stroke();
      }
    }
    // Five graphite tally marks, and where the pencil first caught the wood.
    for (let i = 0; i < 4; i++) {
      const x = 184 + i * 11;
      line(c, x, 48 + random() * 8, x - 7, 84 + random() * 7, '#1a1110bc', 3);
    }
    line(c, 168, 81, 224, 51, '#100b0996', 3);
    line(c, 171, 83, 222, 53, '#dcc1924a', 1.5);
    // Tight local occlusion under the radio and letter bundle. A second,
    // wider penumbra on the desk remains visible at grazing camera angles.
    for (const [x, y, width, depth, angle] of [[-2.31, -1.58, 1.92, 0.81, 0], [1.38, -0.24, 1.14, 0.68, 0.29]]) {
      c.save();
      c.translate(x * 320, y * 320);
      c.rotate(angle);
      c.shadowColor = '#050506';
      c.shadowBlur = 21;
      c.fillStyle = '#050505ed';
      c.fillRect(-width * 160, -depth * 160, width * 320, depth * 320);
      c.restore();
    }
    c.lineCap = c.lineJoin = 'round';
    c.strokeStyle = '#050405e5';
    c.shadowColor = '#030405';
    c.shadowBlur = high ? 10 : 5;
    c.lineWidth = 19;
    c.beginPath();
    for (const p of coil.getPoints(188)) c.lineTo(p.x * 320, p.z * 320);
    c.stroke();
  });
}

// The folded linen wiper peeks out from under the receiver's forward foot.
function addWiper({ place, shadow, random, high }) {
  const linen = paint(512, 256, c => {
    c.fillStyle = '#445051';
    c.fillRect(0, 0, 512, 256);
    for (const y of [12, 17, 222, 230, 236]) {
      line(c, 0, y, 512, y, '#ad9777', y === 222 ? 6 : 2);
    }
    for (let i = 0; i < 512; i += 2) {
      line(c, i, 0, i, 256, i % 4 ? '#181e1f60' : '#ffe3ad27');
      line(c, 0, i / 2, 512, i / 2, random() > 0.5 ? '#12191961' : '#ffdca638');
    }
    for (let x = 4; x < 508; x += 7) line(c, x, 246, x + 4, 246, '#b5ac8c9b', 1.4);
  });
  const rag = new T.MeshStandardMaterial({ color: 0x77888d, map: linen, roughness: 0.94, bumpMap: linen, bumpScale: 0.015, side: T.DoubleSide });
  const cloth = new T.PlaneGeometry(0.78, 0.42, high ? 38 : 20, high ? 21 : 12);
  const p = cloth.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const fold = sin(x * 26 + y * 4) + 0.6 * cos(x * 10 - y * 14);
    const edge = Math.max(0, y + 0.17);
    p.setXYZ(i, x + 0.022 * cos(11 * y + x), y + 0.014 * sin(x * 19) + 0.005 * random(),
      0.005 + edge * (0.046 + 0.025 * fold) + 0.003 * cos(x * 42 + y * 22));
  }
  cloth.computeVertexNormals();
  place(cloth, rag, -2.25, DESK + 0.003, -1.104, -PI / 2, -0.09);
  shadow(-2.25, -1.104, 1.11, 0.59, -0.09);
}

function addDesk({ place, box, metal, wood, wet, rubber, random, high, shadow, coil }) {
  // Derive a continuous UV from the slats so a new knot starts on every board.
  for (let i = 0; i < 8; i++) {
    const z = 1.62 - i * 0.645;
    const board = new RoundedBoxGeometry(13, 0.165, 0.636, 1, 0.012);
    const { position, uv } = board.attributes;
    for (let j = 0; j < position.count; j++) {
      uv.setXY(j, (position.getX(j) + 6.5) / 13, 0.5 - (z + position.getZ(j) + 0.6) / 5.34);
    }
    place(board, wet, 0, DESK - 0.0825, z);
    for (const x of [-2.35, 2.35]) {
      place(new T.CylinderGeometry(0.028, 0.028, 0.005, 12), metal, x, DESK, z + 0.19);
      box(rubber, [0.039, 0.002, 0.006], [x, DESK + 0.002, z + 0.19], 0, random() * PI);
    }
  }
  box(wood, [13, 0.37, 5.2], [0, DESK - 0.34, -0.62], 0.04);
  const wear = new T.MeshBasicMaterial({
    map: worktop(random, high, coil), transparent: true, opacity: 0.78, depthWrite: false, toneMapped: false,
  });
  place(new T.PlaneGeometry(6.4, 3.2), wear, 0, DESK + 0.0006, -0.5, -PI / 2);
  shadow(0, 0, 1.48, 1.39);
  shadow(0, 0, 1.07, 1.02);
  shadow(-0.018, 0.026, 0.94, 0.95);
  // Tiny convex beads catch the actual lantern and sky lights as the view moves.
  const beads = new T.MeshStandardMaterial({ color: 0x2c241d, roughness: 0.11, metalness: 0.46 });
  for (let i = 0; i < (high ? 86 : 32); i++) {
    const x = (random() - 0.5) * 5.8, z = 0.91 - random() * 2.55;
    if (x * x + z * z < 0.39) continue;
    const r = 0.004 + 0.021 * random() ** 3;
    place(new T.SphereGeometry(r, 7, 4, 0, TAU, 0, PI / 2).scale(1.45, 0.45, 1),
      beads, x, DESK + 0.0005, z);
  }
}

function addLetters({ place, box, wood, rubber, cord, shadow, random }) {
  const x = 1.36, z = -0.24, angle = -0.29;
  const paper = new T.MeshStandardMaterial({ color: 0x90775a, roughness: 0.82 });
  const ink = new T.MeshStandardMaterial({ map: postmark(random), roughness: 0.69 });
  const wax = new T.MeshStandardMaterial({ color: 0x701d11, roughness: 0.41 });
  shadow(x, z, 1.99, 1.24);
  for (let i = 0; i < 7; i++) {
    box(paper, [1.16, 0.0125, 0.702], [x + random() * 0.07, DESK + 0.007 + i * 0.0127, z],
      0.004, angle + (random() - 0.5) * 0.17);
  }
  const top = DESK + 0.09;
  const envelope = new T.PlaneGeometry(1.168, 0.71, 17, 9);
  const pos = envelope.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setZ(i, 0.009 * (pos.getX(i) + 0.38) ** 4 + random() * 0.002);
  }
  envelope.computeVertexNormals();
  place(envelope, ink, x, top + 0.002, z, -PI / 2, angle);
  const local = (u, y, v) => vec(x + u * cos(angle) + v * sin(angle), y, z - u * sin(angle) + v * cos(angle));
  for (const u of [-0.326, -0.314]) {
    place(tube([local(u, DESK, -0.354), local(u, top, -0.36), local(u, top + 0.009, -0.327),
      local(u, top + 0.01, 0), local(u, top + 0.009, 0.341), local(u, top, 0.36), local(u, DESK, 0.36)], 0.006, 24), cord);
  }
  const seal = local(-0.32, top + 0.011, 0.121);
  place(new T.CylinderGeometry(0.072, 0.081, 0.017, 14).scale(1.1, 1, 0.89), wax, seal.x, seal.y, seal.z);
  place(new T.TorusGeometry(0.049, 0.006, 5, 24), wax, seal.x, seal.y + 0.009, seal.z, PI / 2);

  const red = new T.MeshStandardMaterial({ color: 0x9d3019, roughness: 0.47 });
  const raw = new T.MeshStandardMaterial({ color: 0xc3925a, roughness: 0.8 });
  // A broad carpenter's pencil, sharpened on two faces and worn through at the end.
  const pencil = (geometry, material, offset) => {
    geometry.rotateZ(PI / 2).scale(1, 0.66, 1.15).translate(offset, 0, 0);
    place(geometry, material, 1.23, DESK + 0.029, 0.457, 0, -0.17);
  };
  pencil(new T.CylinderGeometry(0.042, 0.043, 0.876, 8), red, 0);
  pencil(new T.CylinderGeometry(0.016, 0.042, 0.144, 8), raw, -0.51);
  pencil(new T.CylinderGeometry(0.004, 0.015, 0.055, 7), rubber, -0.608);
  pencil(new T.CylinderGeometry(0.041, 0.035, 0.016, 8), wood, 0.446);
  shadow(1.17, 0.447, 1.36, 0.13, -0.17);
}

function radioPlate(knobs, random) {
  return paint(1024, 464, (c, w, h) => {
    c.fillStyle = '#202a29';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#a58c5a77';
    c.lineWidth = 2;
    c.strokeRect(8, 8, w - 16, h - 16);
    for (const [dx, dy, r, label] of knobs) {
      const x = w * (0.5 + dx / 1.784), y = h * (0.5 - (dy + 0.712) / 0.802);
      const radius = (r + 0.008) * 574;
      const wear = c.createRadialGradient(x, y, radius * 0.9, x, y, radius + 19);
      wear.addColorStop(0, '#000100eb');
      wear.addColorStop(0.3, '#121511bb');
      wear.addColorStop(1, '#5a4e3100');
      c.fillStyle = wear;
      c.fillRect(x - radius - 20, y - radius - 20, radius * 2 + 40, radius * 2 + 40);
      c.save();
      c.translate(x, y);
      c.font = 'bold 14px monospace';
      c.textAlign = 'center';
      c.fillStyle = '#b09c73';
      c.fillText(label, 0, radius + 18);
      for (let i = -8; i <= 8; i++) {
        const a = i * 0.237, end = radius + (i % 4 ? 6 : 12);
        line(c, sin(a) * radius, -cos(a) * radius, sin(a) * end, -cos(a) * end, '#bda77c', 2);
      }
      c.restore();
    }
    for (let i = 0; i < 2600; i++) {
      const x = random() * w, y = random() * h;
      const rim = x < 17 || x > w - 17 || y < 18 || y > h - 18;
      c.fillStyle = rim ? '#b18d5d85' : random() < 0.56 ? '#85765964' : '#070c0d99';
      c.fillRect(x, y, 1 + random() ** 5 * (rim ? 15 : 5), 0.4 + random() * 2);
    }
  });
}

function addRadio({ place, box, metal, rubber, cord, shadow, high, enamel, random, coil }) {
  const x = -2.31, z = -1.58;
  const dial = new T.MeshBasicMaterial({ map: calibration(), color: 0xb59768, toneMapped: false });
  shadow(x, z, 2.68, 1.38);
  box(enamel, [1.93, 0.96, 0.81], [x, DESK + 0.485, z], 0.089);
  box(metal, [1.841, 0.856, 0.052], [x, -0.712, z + 0.401], 0.025);
  box(rubber, [1.812, 0.825, 0.053], [x, -0.712, z + 0.408], 0.021);
  const knobs = /** @type {Array<[number,number,number,string]>} */ ([
    [-0.563, -0.561, 0.164, 'TUNING'], [-0.544, -0.91, 0.072, 'GAIN'],
    [-0.222, -0.91, 0.08, 'BAND'], [0.166, -0.9, 0.149, 'VOLUME'], [0.575, -0.91, 0.078, 'TONE'],
  ]);
  const plate = new T.MeshStandardMaterial({ map: radioPlate(knobs, random), color: 0xbeb8ab, roughness: 0.61, metalness: 0.25 });
  place(new T.PlaneGeometry(1.784, 0.802), plate, x, -0.712, z + 0.436);
  box(metal, [1.043, 0.323, 0.065], [x + 0.203, -0.536, z + 0.435], 0.026);
  place(new T.PlaneGeometry(0.978, 0.256), dial, x + 0.203, -0.536, z + 0.469);
  for (const [dx, dy, r] of knobs) {
    place(new T.CylinderGeometry(r, r, 0.043, 24), metal, x + dx, dy, z + 0.45, PI / 2);
    place(new T.CylinderGeometry(r * 0.78, r * 0.87, 0.127, 24), rubber, x + dx, dy, z + 0.522, PI / 2);
    const a = dx * 3.7;
    const mark = new T.BoxGeometry(0.009, r * 0.45, 0.004).translate(0, r * 0.49, 0).rotateZ(a);
    place(mark, metal, x + dx, dy, z + 0.587);
    place(new T.TorusGeometry(r * 0.69, 0.004, 4, 22), rubber, x + dx, dy, z + 0.586);
    if (high) {
      for (let i = 0; i < 24; i++) {
        const angle = i * TAU / 24;
        const rib = new T.BoxGeometry(0.009, 0.01, 0.091).rotateX(0.073).translate(0, r * 0.826, 0).rotateZ(angle);
        place(rib, rubber, x + dx, dy, z + 0.524);
      }
    }
  }
  // The louvers vent the receiver's valve compartment, above its case seam.
  for (let i = 0; i < 10; i++) box(rubber, [0.008, 0.27, 0.022], [x + 0.965, -0.634, z - 0.205 + i * 0.042]);
  box(rubber, [0.009, 0.012, 0.669], [x + 0.965, -0.885, z]);
  for (let i = 0; i < 8; i++) box(rubber, [0.62, 0.01, 0.017], [x, -0.235, z - 0.2 + i * 0.055]);
  for (let i = 0; i < 2; i++) {
    const px = x + (i ? -0.809 : 0.809);
    for (const y of [-0.35, -1.074]) {
      place(new T.CylinderGeometry(0.022, 0.024, 0.008, 8), metal, px, y, z + 0.438, PI / 2);
      place(new T.BoxGeometry(0.032, 0.005, 0.003).rotateZ(random() * PI), rubber, px, y, z + 0.443);
    }
  }

  // Gather the fibres over the final few centimetres of the cut end.
  function lay(geometry) {
    const { path, tubularSegments: n, radialSegments: sides } = geometry.parameters;
    const p = geometry.attributes.position;
    const rings = high ? 4 : 2;
    const tip = new T.Vector3();
    for (let j = 0; j < rings; j++) {
      const center = path.getPointAt(1 - j / n);
      const scale = j === 0 ? 0.04 : 0.56 + 0.44 * j / rings;
      for (let k = 0; k <= sides; k++) {
        const i = (n - j) * (sides + 1) + k;
        tip.fromBufferAttribute(p, i).lerp(center, 1 - scale);
        p.setXYZ(i, tip.x, tip.y, tip.z);
      }
    }
    place(geometry, cord);
  }
  if (high) {
    const n = 430;
    const frames = coil.computeFrenetFrames(n, false);
    const centerline = coil.getSpacedPoints(n);
    for (let j = 0; j < 3; j++) {
      const strand = centerline.map((v, i) => {
        const a = (j / 3 + 71 * i / n) * TAU;
        const r = 0.014 * Math.min(1, (n - i) / 4);
        return v.clone().addScaledVector(frames.normals[i], r * cos(a))
          .addScaledVector(frames.binormals[i], r * sin(a));
      });
      lay(tube(strand, 0.017, n, 5));
    }
    // Short whipping, wound perpendicular to the last turn of the braid.
    const binding = [], length = coil.getLength();
    for (let i = 0; i <= 36; i++) {
      const a = i * TAU / 9;
      binding.push(coil.getPointAt(1 - (0.126 + i * 0.001) / length)
        .addScaledVector(frames.normals[n], 0.031 * cos(a))
        .addScaledVector(frames.binormals[n], 0.031 * sin(a)));
    }
    place(tube(binding, 0.0046, 36, 4), cord);
  } else {
    lay(new T.TubeGeometry(coil, 184, 0.031, 6));
  }
  shadow(-1.685, -0.128, 1.76, 1.2);
  shadow(-1.64, -0.09, 1.48, 0.88);
  shadow(-2.558, -0.026, 0.94, 0.18);
}

function addWheelhouse({ place, box, metal, wood, rubber, high, random, enamel }) {
  const keel = enamel;
  box(keel, [20, 3, 0.26], [0, -2.11, -3.39]);
  box(wood, [20, 0.145, 0.33], [0, -0.612, -3.32], 0.025);
  box(metal, [20, 0.018, 0.358], [0, -0.554, -3.337], 0.008);
  box(rubber, [20, 0.083, 0.15], [0, -0.515, -3.431], 0.012);
  box(rubber, [20, 0.034, 0.108], [0, -0.698, -3.226], 0.009);
  // Overlapping kick plates and the radio lead tucked up below the sill.
  for (let i = -3; i <= 3; i++) {
    const x = -0.33 + i * 1.59;
    const plate = new RoundedBoxGeometry(1.584, 0.612, 0.055, 1, 0.012);
    const uv = plate.attributes.uv;
    const shift = random();
    for (let j = 0; j < uv.count; j++) uv.setX(j, uv.getX(j) + shift);
    place(plate, keel, x + 0.795, -0.993, -3.232);
    box(rubber, [0.053, 0.553, 0.015], [x, -0.962, -3.2]);
    box(keel, [0.04, 0.553, 0.027], [x + 0.004, -0.962, -3.19], 0.006);
    for (const y of [-0.778, -1.124]) {
      place(new T.CylinderGeometry(0.012, 0.018, 0.011, 8), metal, x + 0.004, y, -3.174, PI / 2);
    }
    const sag = random() * 0.03 + 0.015;
    place(tube([vec(x, -0.74, -3.158), vec(x + 0.74, -0.74 - sag, -3.16), vec(x + 1.59, -0.74, -3.158)], 0.014, 12), rubber);
    box(metal, [0.023, 0.058, 0.041], [x, -0.74, -3.16], 0.006);
  }
  box(keel, [20, 2.4, 0.29], [0, 3.843, -3.39]);
  for (const x of [-8.41, -5.21, -1.92, 1.26, 4.46, 7.66]) {
    box(rubber, [0.236, 3.48, 0.159], [x, 1.027, -3.413], 0.029);
    box(keel, [0.177, 3.48, 0.21], [x, 1.027, -3.34], 0.029);
    box(metal, [0.021, 3.48, 0.049], [x + 0.077, 1.027, -3.262], 0.009);
    for (let i = 0; i < 6; i++) {
      const y = -0.38 + i * 0.574;
      place(new T.CylinderGeometry(0.021, 0.026, 0.013, 8), metal, x - 0.022, y, -3.23, PI / 2);
      place(new T.BoxGeometry(0.029, 0.006, 0.003).rotateZ(random() * PI), rubber, x - 0.022, y, -3.222);
    }
  }
  // Two glass runs share the same baked fine beads. The heavier rain is
  // another layer outside the windows and moves at several different depths.
  const drops = wetGlass(random, high);
  drops.wrapS = T.RepeatWrapping;
  drops.repeat.x = 2;
  const glass = new T.MeshBasicMaterial({
    map: drops, transparent: true, opacity: 0.76, toneMapped: false, depthWrite: false,
  });
  place(new T.PlaneGeometry(20, 3.24), glass, 0, 1.065, -3.427);
}

function weatherOutside(root, random, high) {
  const count = high ? 964 : 368;
  const geom = new T.BufferGeometry();
  const points = new T.BufferAttribute(new Float32Array(count * 6), 3);
  points.setUsage(T.DynamicDrawUsage);
  geom.setAttribute('position', points);
  const rain = new T.LineSegments(geom, new T.LineBasicMaterial({
    color: 0x7aafbc, transparent: true, opacity: 0.13, depthWrite: false, toneMapped: false,
  }));
  rain.name = 'Wind across the quay';
  rain.frustumCulled = false;
  rain.renderOrder = -1;
  root.add(rain);
  const drops = Array.from({ length: count }, () =>
    [random() * 21, random() * 7, -3.6 - random() * 6.1, 3.78 + random() * 4.6]);
  return time => {
    const gust = 0.17 * sin(time * 1.13) + 0.09 * sin(time * 0.72);
    for (let i = 0; i < count; i++) {
      const [u, v, z, speed] = drops[i];
      const x = (u + time * speed * 0.146) % 21 - 10.5 + gust;
      const y = 4.6 - (time * speed + v) % 7;
      points.setXYZ(i * 2, x, y, z);
      points.setXYZ(i * 2 + 1, x + speed * 0.004, y - speed * 0.028, z);
    }
    points.needsUpdate = true;
  };
}

function addBay({ root, place, image, random, high, box }) {
  // The far shore is a photographic cyclorama. Nearer quays, the actual
  // rotating beacon and rippling water are separate objects in world space.
  const map = image('harbor');
  const sky = new T.MeshBasicMaterial({ map, toneMapped: false, color: 0xa3cbd1 });
  const shore = new T.PlaneGeometry(91, 38.8, 36, 1);
  const p = shore.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i) / 44;
    p.setXYZ(i, 44 * sin(a), p.getY(i), 44 * (1 - cos(a)));
  }
  place(shore, sky, 0, 5.63, -44);
  const sea = new T.PlaneGeometry(87, 42, high ? 68 : 34, high ? 32 : 16);
  sea.rotateX(-PI / 2);
  const uv = sea.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 0.297);
  const water = new T.Mesh(sea, new T.MeshBasicMaterial({ map, color: 0x88a8b5, toneMapped: false }));
  water.name = 'Harbor chop';
  water.position.set(0, -1.855, -24);
  root.add(water);

  // A cylindrical wash of light on the salt-streaked masonry keeps the distant
  // tower in the bay's exposure, independent of the moving lamp on the desk.
  const masonry = paint(512, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, 0);
    for (const [stop, color] of [[0, '#11272b'], [0.11, '#274144'], [0.3, '#10282e'], [0.73, '#08191f'], [1, '#11272b']]) g.addColorStop(stop, color);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 1800; i++) {
      c.fillStyle = random() > 0.5 ? '#65848524' : '#02090e42';
      c.fillRect(random() * w, random() * h, 0.4 + random() * 3, 2 + random() ** 4 * 60);
    }
    for (let y = 24; y < h; y += 19) line(c, 0, y, w, y, '#030d117a', 1.3);
    const soot = c.createLinearGradient(0, 0, 0, h);
    soot.addColorStop(0, '#080f14ee');
    soot.addColorStop(0.08, '#0b151a00');
    soot.addColorStop(0.75, '#071d2200');
    soot.addColorStop(1, '#020a10e0');
    c.fillStyle = soot;
    c.fillRect(0, 0, w, h);
  });
  const cast = new T.MeshBasicMaterial({ map: masonry, toneMapped: false });
  const edge = new T.MeshBasicMaterial({ color: 0x091821, toneMapped: false });
  const glow = new T.MeshBasicMaterial({ color: new T.Color(2.6, 1.52, 0.45) });
  const x = 6.01, z = -20.5, y = 2.35;
  place(new T.CylinderGeometry(0.346, 0.675, 3.72, 24), cast, x, y - 2.24, z);
  place(new T.CylinderGeometry(0.774, 0.92, 0.47, 18), edge, x, -1.73, z);
  place(new T.CylinderGeometry(0.708, 0.755, 0.085, 18), cast, x, -1.481, z);
  const watch = new T.MeshBasicMaterial({ color: 0x996034, toneMapped: false });
  for (const [height, a] of [[-0.84, -0.54], [0.16, 0.09], [1.18, -0.54]]) {
    const r = 0.675 - (height + 1.75) * 0.0885;
    box(edge, [0.143, 0.265, 0.054], [x + r * sin(a), height, z + r * cos(a)], 0.01, a);
    if (height > 0) box(watch, [0.067, 0.169, 0.022], [x + (r + 0.022) * sin(a), height, z + (r + 0.022) * cos(a)], 0, a);
  }
  for (const [dy, r, h] of [[-0.42, 0.484, 0.13], [-0.33, 0.57, 0.07], [0.26, 0.439, 0.064]]) {
    place(new T.CylinderGeometry(r, r, h, 20), edge, x, y + dy, z);
  }
  place(new T.ConeGeometry(0.479, 0.32, 18), cast, x, y + 0.438, z);
  place(new T.CylinderGeometry(0.015, 0.027, 0.52, 8), edge, x, y + 0.72, z);
  place(new T.CylinderGeometry(0.237, 0.237, 0.435, 16), glow, x, y, z);
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8;
    place(new T.CylinderGeometry(0.026, 0.026, 0.62, 6), edge, x + cos(a) * 0.349, y, z + sin(a) * 0.349);
    place(new T.CylinderGeometry(0.012, 0.013, 0.27, 5), edge, x + cos(a) * 0.549, y - 0.174, z + sin(a) * 0.549);
  }
  place(new T.TorusGeometry(0.551, 0.018, 4, 24), edge, x, y - 0.048, z, PI / 2);
  const beamMap = paint(512, 96, (c, w, h) => {
    for (let i = 0; i < w; i++) {
      const t = i / w, half = 3 + 44 * Math.pow(t, 0.92);
      const g = c.createLinearGradient(0, h / 2 - half, 0, h / 2 + half);
      g.addColorStop(0, '#ffd89e00');
      g.addColorStop(0.5, '#ffe1aa');
      g.addColorStop(1, '#ffd89e00');
      c.fillStyle = g;
      c.globalAlpha = 0.51 * (1 - t) ** 2;
      c.fillRect(i, 0, 1, h);
    }
  });
  const beam = new T.Mesh(new T.PlaneGeometry(17, 3.1).translate(8.5, 0, 0), new T.MeshBasicMaterial({
    map: beamMap, side: T.DoubleSide, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    toneMapped: false, forceSinglePass: true,
  }));
  beam.position.set(x, y, z);
  beam.name = 'North light';
  beam.renderOrder = -3;
  root.add(beam);

  const glowMap = radial([[0, '#ffffff'], [0.23, '#ffffffd9'], [0.39, '#ffffffa0'], [0.44, '#ffffffaa'], [0.52, '#ffffff40'], [1, '#ffffff00']]);
  const beacon = new T.Sprite(new T.SpriteMaterial({
    color: 0xffb560, map: glowMap, transparent: true, blending: T.AdditiveBlending, depthWrite: false,
  }));
  beacon.position.set(x, y, z + 0.431);
  beacon.scale.setScalar(1.46);
  beacon.renderOrder = -2;
  root.add(beacon);
  const positions = [], colors = [];
  for (let i = 0; i < (high ? 114 : 66); i++) {
    const px = (random() - 0.5) * 37;
    const pz = -15 - random() * 21;
    const py = -1.42 + Math.pow(random(), 3) * 2.31;
    if (Math.abs(px) < 2.1 || Math.abs(px - x) < 0.7) continue;
    if (i % 8 === 0) {
      place(new T.CylinderGeometry(0.019, 0.041, py + 1.97, 6), edge, px, (py - 1.97) / 2, pz);
    }
    const color = new T.Color(random() < 0.26 ? 0x73bdc8 : 0xffab57).multiplyScalar(0.32 + random() * 0.71);
    positions.push(px, py, pz);
    colors.push(color.r, color.g, color.b);
  }
  const lights = new T.BufferGeometry();
  lights.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  lights.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const distant = new T.Points(lights, new T.PointsMaterial({
    size: 0.67, map: glowMap, transparent: true, opacity: 0.68, vertexColors: true,
    blending: T.AdditiveBlending, depthWrite: false, toneMapped: false,
  }));
  distant.name = 'Mooring lights';
  distant.renderOrder = -4;
  root.add(distant);

  const wave = sea.attributes.position;
  if (wave instanceof T.BufferAttribute) wave.setUsage(T.DynamicDrawUsage);
  return time => {
    const a = time * 0.26 + 2.76;
    beam.rotation.y = a;
    beacon.material.opacity = 0.38 + 0.41 * Math.max(0, -sin(a)) ** 4;
    for (let i = 0; i < wave.count; i++) {
      const u = wave.getX(i), v = wave.getZ(i);
      wave.setY(i, 0.083 * sin(v * 1.4 + time * 1.73 + u * 0.83) + 0.046 * sin(u * 1.8 - time + v * 2.32));
    }
    wave.needsUpdate = true;
  };
}

/** Build a self-contained environment. The host supplies all scene lighting. */
export function createCabin(scene, { quality = 'high' } = {}) {
  const high = quality === 'high';
  const root = new T.Group();
  root.name = 'The Quince · wheelhouse';
  let seed = 39091;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const loader = new T.TextureLoader();
  const image = name => {
    const url = new URL('../assets/models/cabin-' + name + '.jpg', import.meta.url).href;
    const map = loader.load(url, undefined, undefined, error => console.error('Could not load ' + url, error));
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = high ? 8 : 2;
    return map;
  };

  // Bake all stationary parts in the cabin's local coordinates. A hundred
  // fittings sharing one finish still cost only a single draw call.
  const batches = new Map();
  const place = (geometry, material, x = 0, y = 0, z = 0, rx = 0, ry = 0) => {
    if (rx) geometry.rotateX(rx);
    if (ry) geometry.rotateY(ry);
    geometry.translate(x, y, z);
    if (!batches.has(material)) batches.set(material, []);
    if (geometry.index) {
      const expanded = geometry.toNonIndexed();
      geometry.dispose();
      geometry = expanded;
    }
    batches.get(material).push(geometry);
  };
  const box = (material, [w, h, d], [x, y, z], bevel = 0, angle = 0) => {
    const geo = bevel ? new RoundedBoxGeometry(w, h, d, 1, bevel) : new T.BoxGeometry(w, h, d);
    place(geo, material, x, y, z, 0, angle);
  };
  const oak = image('oak');
  const paintwork = image('paint');
  paintwork.wrapS = T.MirroredRepeatWrapping;
  const relief = grain(random, high);
  const wood = new T.MeshStandardMaterial({ color: 0x887974, map: oak, roughness: 0.49 });
  const wet = new T.MeshPhysicalMaterial({
    color: 0xc3afa0, map: oak, roughness: 0.86, roughnessMap: relief, bumpMap: relief,
    bumpScale: 0.033, clearcoat: high ? 0.19 : 0, clearcoatRoughness: 0.39,
  });
  const enamel = new T.MeshStandardMaterial({
    color: 0x9ca3a9, map: paintwork, roughness: 0.89, roughnessMap: relief, metalness: 0.37,
    bumpMap: paintwork, bumpScale: 0.031,
  });
  const metal = new T.MeshStandardMaterial({
    color: 0x8c642e, metalness: 0.79, roughness: 0.71, roughnessMap: relief, bumpMap: relief, bumpScale: 0.009,
  });
  const rubber = new T.MeshStandardMaterial({ color: 0x101718, roughness: 0.52 });
  const cord = new T.MeshStandardMaterial({ color: 0x99744c, roughness: 0.85, bumpMap: relief, bumpScale: 0.039 });
  const shade = new T.MeshBasicMaterial({
    map: radial([[0, '#000000f9'], [0.47, '#000000cc'], [0.73, '#00000060'], [1, '#00000000']]),
    transparent: true, depthWrite: false, toneMapped: false,
  });
  const shadow = (x, z, w, d, angle = 0) => place(new T.PlaneGeometry(w, d), shade, x, DESK + 0.001, z, -PI / 2, angle);
  const kit = { place, box, metal, wood, wet, rubber, cord, random, high, shadow, root, image, enamel, coil: coilPath() };
  addDesk(kit);
  addWiper(kit);
  addLetters(kit);
  addRadio(kit);
  addWheelhouse(kit);
  const bay = addBay(kit);
  const rain = weatherOutside(root, random, high);
  for (const [material, geometries] of batches) {
    const merged = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries);
    if (!merged) throw new Error('Could not batch cabin geometry');
    if (geometries.length > 1) for (const geo of geometries) geo.dispose();
    const mesh = new T.Mesh(merged, material);
    mesh.receiveShadow = material === wet;
    root.add(mesh);
  }
  batches.clear();
  scene.add(root);
  let disposed = false;
  function update(elapsedSec) {
    if (disposed) return;
    rain(elapsedSec);
    bay(elapsedSec);
  }
  update(0);

  function dispose() {
    if (disposed) return;
    disposed = true;
    root.removeFromParent();
    const materials = new Set();
    const textures = new Set();
    root.traverse(child => {
      if (child instanceof T.Mesh || child instanceof T.Points || child instanceof T.LineSegments) child.geometry.dispose();
      if (child instanceof T.Mesh || child instanceof T.Points || child instanceof T.LineSegments || child instanceof T.Sprite) {
        materials.add(child.material);
      }
    });
    for (const material of materials) {
      for (const value of Object.values(material)) if (value instanceof T.Texture) textures.add(value);
      material.dispose();
    }
    for (const texture of textures) texture.dispose();
    root.clear();
  }
  return { update, dispose };
}
