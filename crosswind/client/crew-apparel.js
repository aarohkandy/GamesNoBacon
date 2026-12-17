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
  // Narrow temples, jaw and a strip of skin around the glasses. The scarf
  // bunches under the cheekbones and dips down towards the left shoulder.
  loft(head, 0xb17a59, [
    [-0.126, 0.125, 0.157, 0, -0.035], [-0.086, 0.192, 0.216, 0, -0.017],
    [-0.052, 0.214, 0.235, 0, -0.015], [-0.022, 0.23, 0.244, 0, -0.008],
    [0.022, 0.232, 0.251], [0.093, 0.221, 0.233, 0, 0.009],
  ], 12, 0.88);
  loft(head, 0x996446, [[-0.047, 0.044, 0.041, 0, -0.137],
    [-0.036, 0.034, 0.045, 0, -0.14], [0.003, 0.019, 0.021, 0, -0.122]], 6);
  loft(head, kit.panel, [
    [-0.144, 0.186, 0.181, 0, -0.017], [-0.12, 0.209, 0.218, 0, -0.02, 0.008, 0.85, 0.008],
    [-0.106, 0.204, 0.212, 0, -0.024, 0.004, 0.66, -0.006],
    [-0.077, 0.227, 0.255, 0, -0.022, 0.006, 1, 0.005],
    [-0.068, 0.219, 0.25, 0, -0.024, 0.004, 0.73, 0.003],
    [-0.051, 0.225, 0.25, 0, -0.022, 0.004, 1, -0.004],
  ], 12, 0.82, true);
  tape(head, kit.webbing, [[-0.085, -0.058, -0.11], [-0.049, -0.057, -0.143],
    [0, -0.048, -0.149], [0.052, -0.057, -0.141], [0.088, -0.067, -0.105]], 0.008, true);

  // Two recessed, smoke-tinted safety lenses with a separate nose bridge.
  box(head, rubber, 0, 0.011, -0.153, 0.039, 0.017, 0.013);
  for (const s of sides) {
    const x = s * 0.065;
    loft(head, ink, [[-0.034, 0.089, 0.059, x, -0.117], [-0.023, 0.117, 0.071, x, -0.119],
      [0.024, 0.126, 0.074, x, -0.118], [0.038, 0.099, 0.062, x, -0.12]], 8, 0.66, true);
    loft(head, kit.glass, [[-0.027, 0.081, 0.039, x, -0.136], [-0.012, 0.106, 0.052, x, -0.136],
      [0.012, 0.11, 0.054, x, -0.136], [0.028, 0.097, 0.047, x, -0.135]], 8, 0.68);
    tape(head, kit.tint, [[s * 0.02, 0.006, -0.157], [x, 0.012, -0.165],
      [s * 0.111, 0.017, -0.154]], 0.009, true);
    // Hearing protection and the harness behind the temple.
    box(head, ink, s * 0.122, 0.016, -0.068, 0.02, 0.032, 0.11, 0, s * 0.14);
    loft(head, rubber, [[-0.058, 0.036, 0.058, s * 0.129, 0.018],
      [-0.029, 0.069, 0.118, s * 0.133, 0.018], [0.036, 0.071, 0.128, s * 0.135, 0.021],
      [0.069, 0.043, 0.097, s * 0.132, 0.022]], 8, 0.78);
    box(head, kit.webbing, s * 0.166, 0.003, 0.018, 0.018, 0.068, 0.083, -0.091);
    box(head, ink, s * 0.151, 0.053, 0.025, 0.017, 0.079, 0.03, -0.091);
  }
  // The boom microphone follows the left ear.
  box(head, rubber, -0.117, -0.041, -0.091, 0.012, 0.012, 0.166, -0.27, 0.42);
  box(head, ink, -0.073, -0.064, -0.163, 0.043, 0.024, 0.025, 0, 0.22);
  if (rescue) {
    // Pale search helmet with a deep rain peak, lamp and rear neck guard.
    loft(head, kit.helmet, [
      [0.044, 0.33, 0.359, 0, 0.012], [0.079, 0.324, 0.35, 0, 0.012],
      [0.152, 0.299, 0.33, 0, 0.016], [0.199, 0.245, 0.286, 0, 0.02],
      [0.227, 0.166, 0.208, 0, 0.022], [0.238, 0.088, 0.112, 0, 0.026],
    ], 14);
    loft(head, kit.shade, [[0.04, 0.353, 0.432, 0, -0.028],
      [0.056, 0.349, 0.426, 0, -0.028]], 14, 0.8);
    loft(head, kit.shell, [[0.077, 0.33, 0.362, 0, 0.012],
      [0.119, 0.322, 0.352, 0, 0.014]], 14, 0.87, true);
    box(head, rubber, 0, 0.098, -0.169, 0.127, 0.058, 0.053, -0.17);
    box(head, kit.rim, 0, 0.096, -0.198, 0.076, 0.029, 0.009, -0.17);
    for (const s of sides) {
      box(head, kit.patch, s * 0.057, 0.096, 0.182, 0.057, 0.025, 0.012, 0, s * 0.3);
      box(head, kit.shade, s * 0.115, 0.185, 0.019, 0.012, 0.018, 0.111, 0, 0, -s * 0.69);
    }
  } else {
    // The interceptors use squat, cloth-covered helmets with taped rails.
    loft(head, kit.helmet, [
      [0.034, 0.302, 0.342, 0, 0.012], [0.065, 0.318, 0.358, 0, 0.007, 0.005],
      [0.098, 0.319, 0.354, 0, 0.01, 0.004], [0.145, 0.294, 0.332, 0, 0.015, 0.006],
      [0.198, 0.241, 0.272, 0, 0.019, 0.005], [0.224, 0.15, 0.157, 0, 0.019, 0.004],
      [0.23, 0.071, 0.085, 0, 0.022],
    ], 14, 0.79);
    loft(head, kit.shell, [[0.059, 0.33, 0.37, 0, 0.007], [0.097, 0.329, 0.365, 0, 0.007]], 14, 0.79, true);
    box(head, ink, 0, 0.093, -0.164, 0.085, 0.069, 0.027, -0.266);
    box(head, kit.webbing, 0, 0.101, -0.178, 0.053, 0.03, 0.014, -0.266);
    for (const s of sides) {
      box(head, kit.patch, s * 0.081, 0.078, -0.161, 0.047, 0.022, 0.012, 0, -s * 0.43);
      box(head, rubber, s * 0.153, 0.123, 0.006, 0.021, 0.036, 0.161);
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
