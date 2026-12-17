// All dimensions are in the avatar's bind space. Sew the equipment into the
// existing indexed skin so neither team needs an accessory draw or material.
const ink = 0x111b27, rubber = 0x202933, metal = 0x9daeb5;
const sides = [-1, 1];

export const kits = {
  a: {
    jacket: 0x806754, yoke: 0xa55739, webbing: 0x74654d, helmet: 0x51483b,
    shell: 0xb45432, highlight: 0xdc733e, shade: 0x6a4032, panel: 0x494339,
    pants: 0x534f44, patch: 0xf2af63, glass: 0x342a23, tint: 0x8c6645, rim: 0xeacdaa,
  },
  b: {
    jacket: 0x475c70, yoke: 0x526f8b, webbing: 0x435365, helmet: 0xc2cdd0,
    shell: 0x31658a, highlight: 0x6699b7, shade: 0x324b64, panel: 0x2b3949,
    pants: 0x303d4e, patch: 0xb8d9e7, glass: 0x222d38, tint: 0x526d7e, rim: 0xd5e2df,
  },
};

// The wet reflective colors stay on narrow identification tabs. Most of the
// field jacket is waxed drill for Ember and cold blue ripstop for Tide.
export const rainKits = {
  a: {
    jacket: 0x705548, yoke: 0xa84b30, webbing: 0x635741, helmet: 0x433c33,
    shell: 0xc55631, highlight: 0xf77b39, shade: 0x65403b, panel: 0x343338,
    pants: 0x433e36, patch: 0xf9bf71, glass: 0x33261e, tint: 0x805135, rim: 0xfbd195,
  },
  b: {
    jacket: 0x354a60, yoke: 0x406685, webbing: 0x364958, helmet: 0xa8bfc8,
    shell: 0x176e88, highlight: 0x30c3cc, shade: 0x284659, panel: 0x1c303d,
    pants: 0x252f40, patch: 0x8ddfd6, glass: 0x182433, tint: 0x496776, rim: 0xacfff6,
  },
};

export function fieldHelmet({ head }, { kit, rescue, loft, box, tape }) {
  // The helmet bone has its own scale. The cheekbones are 15 cm apart
  // after binding, with the two eyes centred 64 mm apart under the brow.
  loft(head, 0xb27c5b, [
    [-0.106, 0.135, 0.185, 0, -0.021], [-0.064, 0.18, 0.217, 0, -0.014, 0, 0.69],
    [-0.04, 0.205, 0.226, 0, -0.012, 0, 1.1], [-0.023, 0.197, 0.219, 0, -0.009, 0, 0.78],
    [-0.006, 0.19, 0.215, 0, -0.008, 0, 0.69], [0.017, 0.202, 0.236, 0, -0.007],
    [0.035, 0.201, 0.242, 0, -0.005], [0.079, 0.199, 0.229, 0, 0.004],
  ], 12, 0.91, true);
  loft(head, 0xa16f52, [[-0.048, 0.052, 0.042, 0, -0.128], [-0.032, 0.038, 0.048, 0, -0.133],
    [-0.011, 0.023, 0.037, 0, -0.126], [0.021, 0.025, 0.03, 0, -0.114]], 6, 0.75, true);
  // The mask rides up over the bridge and dips under each cheekbone.
  // The jaw tapers on the way down to the folded neck seal.
  loft(head, kit.panel, [
    [-0.144, 0.151, 0.17, 0, -0.024], [-0.128, 0.153, 0.202, 0, -0.025, 0.005, 0.87, 0.004],
    [-0.115, 0.146, 0.204, 0, -0.027, 0.003, 0.64, -0.004],
    [-0.088, 0.186, 0.229, 0, -0.023, 0.006, 1.12, -0.005],
    [-0.07, 0.193, 0.23, 0, -0.021, 0.003, 0.71, 0.003],
    [-0.054, 0.209, 0.237, 0, -0.015, 0.002, 1.13, 0.002, kit.webbing],
    [-0.046, 0.21, 0.235, 0, -0.014, 0.002, 0.77, 0.002, ink],
  ], 14, 0.94, true, (p, side, front, row) => {
    const bridge = Math.max(0, front) ** 11;
    const fit = Math.min(1, row / 5);
    p.y += fit * (0.04 * bridge - 0.019 * Math.max(0, front) + 0.016 * side * side);
    p.z -= fit * (0.037 * bridge + 0.004 * front);
  });
  tape(head, kit.webbing, [[0, -0.116, -0.136], [0, -0.085, -0.156],
    [0, -0.058, -0.163], [0, -0.041, -0.165]], 0.006, true);

  // Slim smoke lenses sit close to the eye socket. Shape the brow, the
  // shadow under it and a reflected sliver of skylight on the same shell.
  box(head, rubber, 0, 0.004, -0.14, 0.031, 0.01, 0.009);
  for (const s of sides) {
    const x = s * 0.051;
    loft(head, kit.glass, [
      [-0.032, 0.044, 0.013, x, -0.132, 0, 0.74, 0, rubber],
      [-0.026, 0.068, 0.019, x, -0.135, 0, 1.1, 0, kit.tint],
      [-0.011, 0.088, 0.021, x, -0.136, 0, 0.88, 0, kit.tint],
      [0.003, 0.096, 0.021, x, -0.136], [0.01, 0.099, 0.024, x, -0.136, 0, 0.82, 0, ink],
      [0.016, 0.087, 0.022, x, -0.134, 0, 1, 0, rubber],
    ], 8, 0.8, true, p => {
      p.y += (s * p.x - 0.043) * 0.16;
      p.z += 4.3 * p.x * p.x;
    });
    const glass = (u, y, depth) => [s * u, y + (u - 0.043) * 0.16, depth + 4.3 * u * u];
    tape(head, rescue ? 0x899696 : 0xb49f82, [glass(0.022, -0.01, -0.149),
      glass(0.043, -0.008, -0.15), glass(0.065, -0.009, -0.149)], 0.008, true);
    tape(head, ink, [glass(0.042, -0.014, -0.151), glass(0.042, -0.002, -0.151)], 0.013, true);
    tape(head, kit.tint, [glass(0.026, -0.003, -0.152), glass(0.049, 0.001, -0.152),
      glass(0.084, 0.004, -0.151)], 0.003, true);

    // Tapered temple arms feed into the ear cups and their angled yokes.
    box(head, ink, s * 0.106, 0.012, -0.068, 0.012, 0.014, 0.09, 0.095, s * 0.21);
    loft(head, rubber, [[-0.054, 0.033, 0.058, s * 0.117, 0.015],
      [-0.024, 0.065, 0.102, s * 0.12, 0.015], [0.029, 0.072, 0.119, s * 0.12, 0.027],
      [0.061, 0.039, 0.085, s * 0.116, 0.03]], 8, 0.83);
    box(head, kit.webbing, s * 0.152, 0.003, 0.018, 0.013, 0.052, 0.062, 0.25);
    box(head, ink, s * 0.154, 0.039, 0.031, 0.017, 0.091, 0.021, 0.45, 0, s * 0.11);
  }
  box(head, rubber, -0.106, -0.043, -0.083, 0.009, 0.009, 0.165, -0.31, 0.5);
  box(head, ink, -0.064, -0.07, -0.156, 0.034, 0.019, 0.021, 0, 0.22);

  // A high forward brow leaves space for the glasses, with a lower tail
  // behind the ears. The shell narrows and shifts back towards its crest.
  const skirt = (p, side, front) => {
    const lip = Math.min(1, Math.max(0, (0.172 - p.y) / 0.11));
    p.y += lip * (0.012 * front - 0.021 * Math.max(0, -front) + 0.006 * side * side);
    p.z += lip * 0.016 * Math.max(0, -front);
  };
  if (rescue) {
    // Pale search helmet with a deep rain peak, lamp and rear neck guard.
    loft(head, kit.helmet, [
      [0.04, 0.311, 0.346, 0, 0.01], [0.079, 0.31, 0.337, 0, 0.01],
      [0.147, 0.284, 0.313, 0, 0.013], [0.19, 0.238, 0.257, 0, 0.027],
      [0.221, 0.143, 0.183, 0, 0.047], [0.235, 0.058, 0.13, 0, 0.058],
    ], 14, 0.92, false, skirt);
    loft(head, kit.shade, [[0.033, 0.34, 0.433, 0, -0.027],
      [0.049, 0.329, 0.419, 0, -0.027]], 14, 0.85, false, skirt);
    loft(head, kit.shell, [[0.067, 0.321, 0.356, 0, 0.01],
      [0.107, 0.312, 0.346, 0, 0.012]], 14, 0.87, true, skirt);
    loft(head, rubber, [[0.077, 0.083, 0.047, 0, -0.166], [0.091, 0.109, 0.058, 0, -0.165],
      [0.116, 0.109, 0.055, 0, -0.16], [0.13, 0.078, 0.044, 0, -0.155]], 6, 0.47);
    box(head, kit.rim, 0, 0.102, -0.191, 0.068, 0.025, 0.012, -0.17);
    for (const s of sides) {
      box(head, kit.patch, s * 0.057, 0.071, 0.19, 0.057, 0.025, 0.012, 0, s * 0.3);
      box(head, kit.shade, s * 0.107, 0.179, 0.02, 0.014, 0.02, 0.118, -0.16, 0, s * 0.76);
    }
  } else {
    // The interceptors use squat, cloth-covered helmets with taped rails.
    loft(head, kit.helmet, [
      [0.027, 0.291, 0.327, 0, 0.011], [0.054, 0.309, 0.345, 0, 0, 0.005],
      [0.096, 0.301, 0.338, 0, 0.004, 0.004], [0.14, 0.281, 0.312, 0, 0.012, 0.006],
      [0.192, 0.222, 0.238, 0, 0.027, 0.005], [0.217, 0.143, 0.158, 0, 0.041, 0.004],
      [0.226, 0.076, 0.092, 0, 0.049],
    ], 14, 0.81, false, skirt);
    loft(head, kit.shell, [[0.053, 0.32, 0.356, 0, 0], [0.091, 0.315, 0.351, 0, 0.004]], 14, 0.81, true, skirt);
    box(head, ink, 0, 0.093, -0.164, 0.085, 0.069, 0.027, -0.266);
    box(head, kit.webbing, 0, 0.101, -0.178, 0.053, 0.03, 0.014, -0.266);
    for (const s of sides) {
      box(head, kit.patch, s * 0.081, 0.083, -0.16, 0.047, 0.022, 0.012, 0, -s * 0.43);
      box(head, rubber, s * 0.147, 0.111, -0.024, 0.019, 0.029, 0.114, -0.19);
      box(head, kit.webbing, s * 0.155, 0.112, -0.036, 0.009, 0.012, 0.067, -0.19);
      box(head, rubber, s * 0.14, 0.093, 0.064, 0.02, 0.034, 0.082, 0.66, s * 0.16);
    }
    tape(head, kit.patch, [[-0.066, 0.116, 0.18], [-0.039, 0.149, 0.179],
      [-0.017, 0.176, 0.167]], 0.023);
  }
}

export function fieldHarness({ torso, pack }, { kit, rescue, box, loft, tape }) {
  // A folded canvas pouch hangs between the two rigid side carriers.
  loft(torso, kit.webbing, [
    [0.162, 0.098, 0.039, 0, -0.152], [0.182, 0.139, 0.072, 0, -0.162, 0.004],
    [0.207, 0.14, 0.084, 0, -0.162, 0.005], [0.225, 0.129, 0.074, 0, -0.16, 0.005, 0.65, -0.01],
    [0.243, 0.142, 0.08, 0, -0.164, 0.004], [0.289, 0.133, 0.072, 0, -0.159, 0.004],
    [0.312, 0.108, 0.054, 0, -0.15],
  ], 8, 0.48);
  tape(torso, kit.panel, [[-0.063, 0.268, -0.194], [-0.042, 0.263, -0.206],
    [0, 0.257, -0.211], [0.042, 0.26, -0.206], [0.063, 0.267, -0.194]], 0.04, true);
  box(torso, rubber, 0.017, 0.243, -0.212, 0.025, 0.061, 0.009, -0.06);
  box(torso, 0x928269, 0.017, 0.234, -0.218, 0.032, 0.012, 0.006);
  for (const s of sides) {
    const x = s * 0.124;
    tape(torso, ink, [[x, 0.184, -0.176], [x, 0.196, -0.179], [x, 0.263, -0.183]], 0.02, true);
    for (let i = -2; i <= 2; i++) {
      const start = x + i * 0.017;
      tape(torso, 0x9f937a, [[start, 0.278, -0.193], [start + 0.009, 0.278, -0.193]], 0.003, true);
    }
  }
  if (rescue) {
    // Sewn shoulder floats, a rescue whistle and a short chest strap. Two
    // rows of reflective tape continue across the bag and both upper arms.
    for (const s of sides) {
      loft(torso, kit.yoke, [
        [0.291, 0.054, 0.052, s * 0.092, -0.155],
        [0.322, 0.084, 0.069, s * 0.095, -0.167, 0.003],
        [0.41, 0.094, 0.084, s * 0.112, -0.157, 0.004],
        [0.463, 0.095, 0.079, s * 0.125, -0.131, 0.003],
        [0.51, 0.082, 0.09, s * 0.125, -0.085],
        [0.543, 0.059, 0.114, s * 0.123, -0.019],
      ], 8, 0.7);
      tape(torso, kit.patch, [[s * 0.107, 0.38, -0.201], [s * 0.115, 0.422, -0.195],
        [s * 0.13, 0.469, -0.17]], 0.034, true);
      tape(torso, kit.patch, [[s * 0.12, 0.481, -0.156], [s * 0.122, 0.515, -0.13]], 0.034, true);
    }
    box(torso, rubber, 0, 0.337, -0.199, 0.232, 0.029, 0.01);
    box(torso, metal, -0.013, 0.337, -0.208, 0.054, 0.036, 0.012);
    box(torso, 0xd89545, -0.126, 0.308, -0.196, 0.018, 0.069, 0.019, 0.12, 0, 0.17);
    for (const y of [0.315, 0.367]) {
      tape(pack, kit.patch, [[-0.094, y, 0.23], [-0.051, y, 0.249], [0, y, 0.255],
        [0.051, y, 0.249], [0.094, y, 0.23]], 0.027);
    }
    // A water-resistant throw bag lashed low to the moving base of the pack.
    loft(pack, kit.yoke, [
      [0.107, 0.274, 0.064, 0, 0.188], [0.122, 0.343, 0.095, 0, 0.191, 0.004],
      [0.15, 0.377, 0.123, 0, 0.19, 0.007], [0.181, 0.366, 0.113, 0, 0.191, 0.005],
      [0.202, 0.33, 0.092, 0, 0.185], [0.218, 0.249, 0.064, 0, 0.18],
    ], 10, 0.59);
    for (const s of sides) {
      tape(pack, ink, [[s * 0.097, 0.109, 0.212], [s * 0.099, 0.121, 0.241],
        [s * 0.1, 0.152, 0.256], [s * 0.097, 0.183, 0.251],
        [s * 0.094, 0.208, 0.231], [s * 0.085, 0.257, 0.24]], 0.028);
      box(pack, metal, s * 0.099, 0.168, 0.253, 0.037, 0.016, 0.008);
    }
  } else {
    // A lockable document wallet riding high and close to the chest. The
    // retaining strap goes over its lid and an off-center seal secures it.
    loft(torso, kit.webbing, [[0.322, 0.191, 0.03, 0.009, -0.181],
      [0.347, 0.228, 0.044, 0.01, -0.184], [0.421, 0.227, 0.039, 0.009, -0.177],
      [0.441, 0.198, 0.032, 0.009, -0.17]], 8, 0.48);
    box(torso, kit.panel, 0.01, 0.411, -0.2, 0.223, 0.052, 0.013, -0.09);
    box(torso, kit.shell, 0.056, 0.417, -0.209, 0.104, 0.03, 0.007, -0.09);
    box(torso, kit.patch, 0.079, 0.417, -0.214, 0.027, 0.025, 0.003, -0.09, 0, -0.32);
    box(torso, ink, -0.048, 0.38, -0.209, 0.034, 0.118, 0.013, -0.06);
    box(torso, metal, -0.048, 0.36, -0.219, 0.04, 0.021, 0.007);
    for (let i = 0; i < 3; i++) {
      box(torso, kit.webbing, 0.017 + i * 0.017, 0.41, -0.214, 0.006, 0.014, 0.004);
    }
    // A diagonal pull tab on the retaining strap.
    tape(pack, ink, [[-0.067, 0.229, 0.229], [-0.043, 0.274, 0.25],
      [0, 0.333, 0.256], [0.049, 0.393, 0.244], [0.089, 0.443, 0.194]], 0.052);
    tape(pack, kit.patch, [[-0.034, 0.286, 0.255], [0, 0.333, 0.258],
      [0.039, 0.38, 0.252]], 0.026);
    // Compact battery pouch counterbalances the radio on the other side.
    loft(pack, kit.webbing, [[0.217, 0.048, 0.061, 0.124, 0.167],
      [0.249, 0.069, 0.082, 0.133, 0.17, 0.004],
      [0.329, 0.065, 0.077, 0.134, 0.175], [0.351, 0.056, 0.062, 0.131, 0.172]], 8, 0.6);
    box(pack, kit.panel, 0.136, 0.317, 0.213, 0.062, 0.047, 0.012);
    box(pack, ink, 0.135, 0.307, 0.223, 0.025, 0.048, 0.008);
  }
}

export function sleeveMark(upper, s, { kit, rescue, box, loft, tape }) {
  // Short runs of topstitch across the sloping front and back join.
  for (const z of sides) {
    for (let i = -2; i <= 2; i++) {
      const edge = (x) => [x, -0.029 - s * x * 0.151, z * (0.099 - 4.4 * x ** 2)];
      tape(upper, 0xc0a685, [edge(i * 0.019 - 0.005), edge(i * 0.019 + 0.005)], 0.003, z < 0);
    }
  }
  loft(upper, kit.shell, [[-0.198, 0.159, 0.168], [-0.117, 0.174, 0.185]], 10, 0.86, true);
  if (rescue) {
    for (const y of [-0.189, -0.15]) {
      loft(upper, kit.patch, [[y, 0.174, 0.187], [y + 0.022, 0.177, 0.19]], 10, 0.86, true);
    }
  } else {
    loft(upper, kit.highlight, [[-0.187, 0.171, 0.179], [-0.133, 0.177, 0.189]], 10, 0.86, true);
  }
  box(upper, kit.panel, s * 0.081, -0.078, 0, 0.019, 0.084, 0.099);
  if (rescue) {
    for (const y of [-0.063, -0.094]) box(upper, kit.patch, s * 0.093, y, 0, 0.005, 0.013, 0.069);
  } else {
    box(upper, kit.patch, s * 0.093, -0.079, 0, 0.005, 0.064, 0.021, -s * 0.54);
  }
}
