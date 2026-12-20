// Dimensions here are millimetres in the helmet's bind space. The two pupil
// centres land 64 mm apart after the head bone's non-uniform scaling.
const rubber = 0x202933, ink = 0x111b27;

function skin(head, { loft, patch }) {
  // The brow comes forward again above the recessed sockets. Keep the
  // sunless temples and the return under the cheekbones in the same skin.
  loft(head, 0xb27c5b, [
    [-0.068, 0.178, 0.208, 0, -0.012, 0, 0.53],
    [-0.043, 0.201, 0.226, 0, -0.012, 0, 1.06, 0, 0xbf8160],
    [-0.025, 0.202, 0.224, 0, -0.009, 0, 0.93],
    [-0.007, 0.189, 0.209, 0, -0.008, 0, 0.51, 0, 0xa36d52],
    [0.018, 0.202, 0.235, 0, -0.007, 0, 0.94],
    [0.059, 0.201, 0.236, 0, -0.003, 0, 0.49],
  ], 16, 0.91, true, (p, side, front, row) => {
    const cheek = Math.max(0, front) * side ** 2;
    if (row === 1 || row === 2) {
      p.y += 0.012 * cheek;
      p.z -= (row === 1 ? 0.026 : 0.014) * cheek;
    }
    if (row >= 4) p.z += (row === 5 ? 0.012 : 0.003) * cheek;
  });

  // Carry the nasal plane into the forehead. The flare at the bottom tucks
  // inside the mask, leaving the upper bridge visible between the seals.
  patch(head, 0xb78061, [
    [0.028, -0.052, -0.115, -0.152],
    [0.021, -0.029, -0.116, -0.155],
    [0.018, -0.006, -0.108, -0.139],
    [0.024, 0.024, -0.111, -0.116],
  ].map(([x, y, edge, height]) => [
    [-x, y, edge, 0.45], [-x * 0.32, y, height + 0.003, 0.84],
    [0, y, height, 1.05], [x * 0.32, y, height + 0.003, 0.86], [x, y, edge, 0.46],
  ]));
}

function gaiter(head, { kit, loft, patch }) {
  // The seam runs over the nose to the chin. Bias the cloth across it, with
  // the outer ends of each fold pulled upward toward the elastic ear loops.
  const seam = [];
  const rows = [
    [-0.144, 0.151, 0.17, 0, -0.024, 0, 0.65],
    [-0.126, 0.157, 0.206, 0, -0.026, 0.004, 1.05, 0.004],
    [-0.114, 0.148, 0.202, 0, -0.027, 0.002, 0.57, -0.004],
    [-0.094, 0.184, 0.231, 0, -0.024, 0.003, 1.27, -0.006],
    [-0.082, 0.185, 0.221, 0, -0.025, 0.003, 0.60, -0.002],
    [-0.066, 0.202, 0.237, 0, -0.019, 0.002, 1.19, 0.003],
    [-0.055, 0.211, 0.239, 0, -0.015, 0.001, 0.96, 0.002, kit.webbing],
    [-0.047, 0.208, 0.235, 0, -0.014, 0.001, 0.66, 0.002, ink],
  ];
  const count = 16;
  loft(head, kit.panel, rows, count, 1, true, (p, side, front, row) => {
    // A half-step puts a vertex directly on the bridge. Preserve the fold
    // depth already supplied by the lathe, including its slight asymmetry.
    const angle = Math.atan2(side, front) - Math.PI / count;
    const f = Math.cos(angle), s = Math.sin(angle);
    const face = Math.max(0, f);
    const nape = Math.max(0, -f);
    const fit = Math.min(1, row / 6);
    const bridge = face ** 13;
    const [, width, depth, , z] = rows[row];
    const fold = p.x / side - width / 2;
    p.x = s * (width / 2 + fold + 0.009 * nape * fit);
    p.z = z - f * (depth / 2 + fold) - fit * (0.035 * bridge + 0.005 * face - 0.014 * nape);
    p.y += fit * (0.035 * bridge - 0.013 * face + 0.017 * s * s + 0.016 * nape);
    if (row === 3 || row === 5) {
      p.y += 0.008 * face * Math.abs(s);
      p.z -= 0.006 * face * s * (row === 3 ? 1 : -1);
    }
    if (f > 0.999) {
      seam.push([[-0.003, p.y, p.z + 0.0005, 0.49], [0, p.y, p.z - 0.0015, 0.87],
        [0.003, p.y, p.z + 0.0005, 0.59]]);
    }
  });
  patch(head, kit.webbing, seam);
}

// A shallow wrap around the orbit. The same curve carries the lens tint,
// the visible lids and the reflection. This keeps them aligned at oblique
// views and lets the whole head use the existing opaque skinned draw.
function orbit(head, { kit, patch, rescue }, side) {
  function panel(color, rows) {
    patch(head, color, rows.map(row => {
      const samples = row.map(([x, y, z, light]) => [side * x / 1000, y / 1000, z / 1000, light]);
      return side < 0 ? samples.reverse() : samples;
    }));
  }
  const lens = (x, y, offset, light = 1) => [
    x, y, -147 + 0.00447 * x ** 2 + 0.008 * (y + 8) ** 2 - offset, light,
  ];
  const edge = [10, 21, 32, 46, 65, 85, 100];
  const bottom = [-11, -25, -32, -33, -29, -19, -3];
  const top = [5, 5.8, 7.7, 9.5, 10.8, 10.2, 9];
  const sweep = (height, offset, light) => edge.map((x, i) => lens(x, height[i], offset, light));
  const middle = edge.map((x, i) => lens(x, bottom[i] * 0.52 + top[i] * 0.48,
    0.6, [0.31, 0.87, 1.13, 1.18, 0.99, 0.68, 0.27][i]));
  panel(kit.tint, [sweep(bottom, 0, 0.49), middle, sweep(top, 0, 0.31)]);
  const gasket = sweep(bottom.map(y => y - 3.2), -2.4, 0.53);
  const inside = gasket.map(([x,y,z], i) => [x, y - 1, z + [11, 24, 27, 31, 34, 41, 34][i], 0.27]);
  panel(kit.glass, [inside, gasket, sweep(bottom, 0, 0.9)]);
  // Return the rubber seal to the temples and nose so it has a continuous
  // silhouette in profile, even as the wearer turns to track another player.
  panel(rubber, [
    [inside[0], gasket[0]], [[10, -3, -134, 0.3], middle[0]],
    [[10, 12.5, -124, 0.43], lens(10, 8, 2, 0.64)],
  ]);
  panel(rubber, [
    [gasket[6], inside[6]], [middle[6], [101, 1, -75, 0.46]],
    [lens(100, 12, 2, 0.81), [101, 15, -78, 0.52]],
  ]);
  panel(rubber, [sweep(top, 0, 0.54), sweep(top.map(y => y + 3), 2, 1.11),
    sweep(top.map(y => y + 6), -1, 1.21), sweep(top.map(y => y + 7.5), -21, 0.68)]);
  // The tail of the brow tapers toward the temple, just above the gasket.
  panel(0x392720, [
    [[13, 13, -124, 0.45], [26, 14, -124, 0.8], [48, 19, -114, 0.64],
      [65, 20, -103, 0.71], [82, 14, -79, 0.81]],
    [[14, 19, -124, 0.85], [28, 23, -124, 1.02], [49, 27, -115, 1.03],
      [66, 25, -103, 0.96], [82, 15.2, -79, 0.89]],
  ]);

  // Tuck the iris under the upper lid. Soft shadow in the corners of the
  // almond keeps the whites from becoming two bright strips at a distance.
  const xs = [23, 30, 37, 43, 50, 57, 63.5];
  const low = [-12.2, -14, -15.2, -15.6, -14.9, -12.6, -9.1];
  const high = [-11.3, -8.5, -6.6, -5.6, -5.5, -6.5, -8.4];
  const rim = (line, step, height, light) => xs.map((x, i) => {
    const round = 1 - ((x - 43) / 24) ** 2;
    return lens(x, line[i] + step * round, height + 2 * round, light * (0.42 + round * 0.58));
  });
  const lid = rescue ? 0x716f6c : 0x96674d;
  panel(rescue ? 0xabb8be : 0xd3bfa7, [rim(low, 0, 1.9, 0.81), rim(high, 0, 1.9, 0.42)]);
  panel(lid, [rim(low, -7, 1.7, 0.48), rim(low, -3.8, 2.9, 0.88), rim(low, 0, 1.9, 0.48)]);
  panel(ink, [rim(high, 0, 3.6, 0.45), rim(high, 2.4, 3.6, 0.57)]);
  panel(lid, [rim(high, 2.4, 3.6, 0.86), rim(high, 6.4, 2, 0.51)]);
  panel(rescue ? 0x355054 : 0x654125, [
    [lens(37, -14, 5, 0.41), lens(42, -16, 5.1, 1.37), lens(47, -14, 5, 0.57)],
    [lens(34.4, -9.1, 5, 0.67), lens(42, -9, 5.8, 0.43), lens(49.6, -9.1, 5, 0.62)],
    [lens(35.2, -6.9, 5.4, 0.24), lens(42, -5.8, 5.5, 0.21), lens(48.6, -5.7, 5.4, 0.19)],
  ]);
  panel(0x110f10, [
    [lens(38.9, -12.3, 6.2), lens(45.2, -12.3, 6.2)],
    [lens(37.5, -8.1, 6.4), lens(46.5, -8.1, 6.4)],
    [lens(38.5, -6.5, 6.2), lens(45.5, -5.7, 6.2)],
  ]);
  // One soft catch light per eye on the same side of both corneas.
  const glint = 42 - 3 * side;
  panel(kit.rim, [
    [lens(glint - 1.1, -8.8, 6.9, 0.52), lens(glint + 1.1, -8.6, 6.9, 0.38)],
    [lens(glint - 0.9, -6.8, 6.9, 0.96), lens(glint + 1.1, -6.6, 6.9, 0.74)],
  ]);
  panel(kit.rim, [
    [lens(65, -2.5, 2.1, 0.14), lens(80, 0.7, 2.3, 0.31), lens(92, 1.3, 2.5, 0.13)],
    [lens(65, -2, 2.1, 0.16), lens(80, 3, 2.3, 0.37), lens(92, 2, 2.5, 0.14)],
  ]);
}

export function fieldFace(head, apparel) {
  skin(head, apparel);
  gaiter(head, apparel);
  // A saddle between the two upper rims, resting against the nasal bridge.
  apparel.patch(head, rubber, [
    [[-0.014, 0.002, -0.146, 0.72], [-0.006, 0.004, -0.15, 0.61],
      [0.006, 0.004, -0.15, 0.61], [0.014, 0.002, -0.146, 0.72]],
    [[-0.014, 0.01, -0.149], [-0.006, 0.012, -0.151],
      [0.006, 0.012, -0.151], [0.014, 0.01, -0.149]],
    [[-0.014, 0.012, -0.125, 0.59], [-0.006, 0.014, -0.126, 0.69],
      [0.006, 0.014, -0.126, 0.69], [0.014, 0.012, -0.125, 0.59]],
  ]);
  for (const side of [-1, 1]) orbit(head, apparel, side);
}
