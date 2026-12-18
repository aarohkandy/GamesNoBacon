// Sew the bellows into the outer quarter of the thigh. The front lip sits
// further down the leg than the back, with the weight low in the pocket.
function cargo(thigh, side, { kit, rescue, patch }) {
  // Each section runs from the forward attachment around to the rear seam.
  // The ends disappear into the trouser leg even on the fullest section.
  const panel = samples => {
    const row = samples.map(([x, y, z, light]) => [side * x, y, z, light]);
    return side < 0 ? row.reverse() : row;
  };
  function section(y, fullness, drop, light, tuck = 0) {
    return panel([
      [0.037, y + 0.007, -0.078, light * 0.5],
      [0.065 + 0.009 * fullness - tuck * 0.4, y, -0.095 + tuck, light * 0.92],
      [0.078 + 0.029 * fullness - tuck, y - drop * 0.7, -0.074 + tuck * 0.5, light * 1.21],
      [0.084 + 0.041 * fullness - tuck, y - drop, -0.034, light],
      [0.082 + 0.037 * fullness - tuck, y - drop * 0.42, 0.023, light * 1.08],
      [0.071 + 0.025 * fullness - tuck, y + 0.009, 0.053, light * 0.68],
      [0.048, y + 0.014, 0.059, light * 0.5],
    ]);
  }
  patch(thigh, kit.panel, [
    section(-0.265, 0.03, 0.016, 0.52, 0.023),
    section(-0.249, 0.89, 0.019, 1.45),
    section(-0.214, 1, 0.008, 1.23),
    section(-0.167, 0.82, 0.014, 0.77),
    section(-0.127, 0.73, 0.008, 0.65, 0.027),
  ]);
  // A turned edge stands proud of the bag. Darken the underside and
  // bring the fabric back against the thigh at the top stitch line.
  patch(thigh, kit.webbing, [
    section(-0.165, 0.84, 0.02, 0.45),
    section(-0.161, 1.12, 0.018, 1.32),
    section(-0.124, 1.05, 0.011, 0.97),
    section(-0.104, 0.23, 0.009, 1.14, 0.021),
  ]);
  // Folded pull tab catches the team colour from both front and profile.
  patch(thigh, rescue ? kit.highlight : kit.shell, [
    panel([[0.087,-0.205,-0.086,0.65], [0.106,-0.202,-0.076,0.72], [0.114,-0.201,-0.057,0.59]]),
    panel([[0.087,-0.188,-0.087,1], [0.109,-0.187,-0.076,1.27], [0.113,-0.186,-0.056,0.9]]),
    panel([[0.081,-0.152,-0.085,1], [0.103,-0.151,-0.076,1.25], [0.118,-0.15,-0.056,0.83]]),
  ]);
}

function knee(shin, { kit, rescue, patch, tape }) {
  // Shape the cup over the patella, then roll each wing back into the
  // padded sleeve. A narrow return below the lip leaves a contact shadow.
  function cup(y, width, depth, wing, sweep, light) {
    return [-1,-0.92,-0.69,-0.36,0,0.36,0.69,0.92,1].map(u => {
      const bend = u * u;
      return [width * u, y + sweep * bend,
        -depth + (depth - wing) * bend * bend,
        light * (1 - 0.51 * bend + (Math.abs(u) === 0.69 ? 0.19 : 0))];
    });
  }
  patch(shin, 0x556777, [
    cup(-0.103, 0.046, 0.066, 0.025, 0.015, 0.16),
    cup(-0.091, 0.057, 0.095, 0.025, 0.017, 0.36),
    cup(-0.063, 0.074, 0.11, 0.014, 0.011, 0.59),
    cup(-0.048, 0.076, 0.112, 0.012, 0.006, 0.31),
    cup(-0.039, 0.075, 0.12, 0.012, 0.005, 0.69),
    cup(-0.006, 0.074, 0.124, 0.013, -0.005, 0.29),
    cup(0.038, 0.073, 0.112, 0.016, -0.016, 0.37),
    cup(0.055, 0.061, 0.087, 0.021, -0.024, 0.83),
    cup(0.064, 0.043, 0.045, 0.024, -0.021, 0.36),
  ]);
  // The flatter contact plate meets the rounded pad along two chamfers.
  // Leave the rolled rubber surround exposed on the sides.
  function bevel(y, w, z, edge, rise, light) {
    return [[-w,y+rise,edge,light*0.36], [-w*0.51,y,z+0.005,light*0.93],
      [0,y-0.003,z,light], [w*0.51,y,z+0.005,light*1.06], [w,y+rise,edge,light*0.42]];
  }
  patch(shin, rescue ? 0x515c66 : 0x58574f, [
    bevel(-0.034,0.045,-0.118,-0.09,0.012,0.38),
    bevel(-0.021,0.061,-0.132,-0.059,0.008,0.88),
    bevel(0.019,0.063,-0.129,-0.054,-0.006,1.14),
    bevel(0.042,0.047,-0.102,-0.071,-0.019,0.5),
  ]);
  // Abrasion along the raised leading edge is shorter on the inner half.
  tape(shin, 0x89928e, [[-0.041,-0.035,-0.108], [-0.027,-0.04,-0.119],
    [0.014,-0.04,-0.12]], 0.0028, true);
  tape(shin, kit.patch, [[-0.042,-0.075,0.08], [0,-0.078,0.091],
    [0.042,-0.075,0.08]], 0.008);
}

export function trousers({ thigh, shin, side: s }, apparel) {
  const { kit, loft, tape } = apparel;
  const dart = [], seat = [];
  // Bias the cloth under the pocket toward the inside of the knee. Keep a
  // long, taut face on the quadriceps and gather the slack at the joint.
  loft(thigh, kit.pants, [
    [-0.425,0.135,0.144],
    [-0.384,0.157,0.172,0,-0.003,0.003,1.14,s*0.007,kit.panel],
    [-0.362,0.151,0.163,0,-0.003,0.004,0.66,s*0.014],
    [-0.341,0.175,0.188,s*0.003,-0.009,0.006,1.45,s*0.017],
    [-0.319,0.164,0.178,0,-0.006,0.004,0.78,s*0.008],
    [-0.283,0.174,0.203,-s*0.003,-0.009,0.006,1.3,-s*0.012],
    [-0.249,0.173,0.202,0,-0.005,0.004,0.94,-s*0.021],
    [-0.181,0.202,0.225,0,-0.004,0.006,1.21,-s*0.012],
    [-0.124,0.209,0.227,0,0.001,0.005,1.13,s*0.012],
    [-0.099,0.196,0.21,0,0.003,0.004,0.74,s*0.017],
    [-0.056,0.214,0.226,0,0.008,0.006,1.2,s*0.02],
    [0.052,0.162,0.184,0,0.006],
  ], 10, 0.91, false, (v, side, front, row) => {
    const outside = Math.max(0, side * s);
    if (row >= 3 && row <= 6) v.y += 0.012 * front * front;
    if (row === 3 || row === 5) v.z -= 0.008 * front * (1 - outside);
    if (row >= 6 && row <= 9) v.x -= s * 0.008 * outside * outside;
    if (row >= 8 && row <= 10) v.y -= 0.017 * Math.max(0, front);
    if (row === 5 && front > 0.5) dart.push([v.x, v.y, v.z - 0.002]);
    if (row === 8 && front < -0.5) seat.push([v.x, v.y, v.z + 0.002]);
  });
  cargo(thigh, s, apparel);
  tape(thigh, kit.panel, seat, 0.008);
  tape(thigh, kit.webbing, dart.sort((a,b) => a[0]-b[0]), 0.006, true);

  // An off-centre calf bulges above the boot. The compression sleeve
  // and its retaining strap share the shin's rings through the knee bend.
  loft(shin, kit.pants, [
    [-0.407,0.116,0.119],
    [-0.348,0.129,0.136,0,0.006,0.004,0.93,-s*0.007,kit.panel],
    [-0.316,0.14,0.146,0,0.009,0.005,0.69,-s*0.009,kit.panel],
    [-0.299,0.154,0.157,s*0.003,0.011,0.007,1.39,-s*0.006],
    [-0.276,0.139,0.143,0,0.013,0.004,0.74,s*0.009],
    [-0.25,0.155,0.161,-s*0.003,0.017,0.006,1.24,s*0.014],
    [-0.183,0.163,0.186,-s*0.004,0.021,0.005,1.12,-s*0.011],
    [-0.136,0.154,0.178,0,0.011,0.006,1.23,-s*0.012],
    [-0.109,0.143,0.164,0,0.004,0.003,0.72,-s*0.004,kit.panel],
    [-0.085,0.159,0.181,0,0.002,0,0.84,0,kit.webbing],
    [-0.064,0.161,0.185,0,0.001,0,1.08,0,kit.webbing],
    [-0.051,0.158,0.178,0,0,0,0.72,0,0x202933],
    [0.021,0.16,0.17,0,-0.002,0.002,1.12,0,0x202933],
    [0.065,0.129,0.126,0,-0.002,0,0.87,0,kit.panel],
  ], 10, 0.9, false, (v, side, front, row) => {
    if (row >= 3 && row <= 5) v.y += 0.012 * Math.max(0, front);
    if (row === 6 || row === 7) v.z += 0.008 * Math.max(0, -front) * (1 - side * s);
  });
  knee(shin, apparel);
}
