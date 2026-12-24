// Where rain cannot be. Boxes are [minx, miny, minz, maxx, maxy, maxz] in world metres.
// `room`: walls with people behind windows, so no drop may stand between the eye and the box either
// (through a pane it reads as rain indoors). Otherwise the box is a roof or a solid: nothing inside it.
// The rain and splash shaders are generated from the same boxes (dryGLSL); tests/rain.test.mjs checks dropShown.

// a market stall's awning
const stall = (x, z) => [x - .8, -.3, z - 1.2, x + .8, 2.25, z + 1.2];

export const DRY = {
  wheelhouse: { room: true, boxes: [[-1.7, -.6, -1.8, 1.7, 2.56, 1.8]] },
  tower: { room: true, boxes: [[-3.45, -8, -3.45, 3.45, 4, 3.45]] },
  // the sea-gate room: the street and its rain are beyond the window
  memory: { room: true, boxes: [[-5.2, -1, -4.6, 5.2, 8, 10]] },
  deck: { room: false, boxes: [[-1.9, -1, 2.55, 1.9, 2.4, 14.5]] },
  // the iron arcade over the hill stairs, and the four stall awnings
  market: { room: false, boxes: [[-2.3, 0, -10.6, 2.8, 4.7, -3.9], stall(-3.45, .45), stall(-3.6, -2.35), stall(3.45, -.55), stall(3.35, -3.55)] },
  // the lit hatch in the debt ship's plates
  debtship: { room: false, boxes: [[2.2, -.3, -9, 3.8, 2.6, -8]] },
};

// A streak reaches `len` above its foot and leans a little. Under a roof the box is grown that far downward.
// For a room the eye matters: a streak `d` from the lens covers `far / d` times its length at the room, so the
// box is grown by that much before the line of sight is tried against it.

/** May a drop whose foot is at `p`, `len` long, be drawn for an eye at `eye`? The GLSL below is the same rule. */
export function dropShown({ boxes = [], room = false } = {}, p, eye, len = 1) {
  return boxes.every(b => {
    const lo = [b[0] - .06, b[1], b[2] - .06], hi = [b[3] + .06, b[4] + .06, b[5] + .06];
    if (!room) return !p.every((v, i) => v > lo[i] - (i === 1 ? len : 0) && v < hi[i]);
    const far = Math.hypot(...eye.map((e, i) => Math.max(Math.abs(lo[i] - e), Math.abs(hi[i] - e))));
    const grow = len * Math.max(1, far / Math.max(.01, Math.hypot(...p.map((v, i) => v - eye[i]))));
    let enter = -1e9, leave = 1e9;
    for (let i = 0; i < 3; i++) {
      const low = lo[i] - (i === 1 ? grow : .22 * grow), high = hi[i] + (i === 1 ? 0 : .22 * grow);
      const d = p[i] - eye[i] || 1e-5, a = (low - eye[i]) / d, c = (high - eye[i]) / d;
      enter = Math.max(enter, Math.min(a, c));
      leave = Math.min(leave, Math.max(a, c));
    }
    // the box reaches past the drop on this line of sight: the drop is in the room or in front of it
    return !(enter <= leave && leave > 1);
  });
}

/** For a vertex shader's main(), with `p` (vec3, the drop's foot) and `len` (float) in scope: declares `hidden`. */
export function dryGLSL({ boxes = [], room = false } = {}) {
  const v = a => `vec3(${a.map(x => x.toFixed(3)).join(', ')})`;
  return 'bool hidden = false;\n' + boxes.map(b => {
    const low = v([b[0] - .06, b[1], b[2] - .06]), high = v([b[3] + .06, b[4] + .06, b[5] + .06]);
    if (!room) return `hidden = hidden || (all(greaterThan(p, ${low} - vec3(0., len, 0.))) && all(lessThan(p, ${high})));\n`;
    return `{ vec3 lo = ${low}, hi = ${high}, ray = p - cameraPosition;
      float grow = len * max(1., length(max(abs(lo - cameraPosition), abs(hi - cameraPosition))) / max(.01, length(ray)));
      lo -= vec3(.22, 1., .22) * grow; hi.xz += .22 * grow;
      ray += vec3(equal(ray, vec3(0.))) * 1e-5;
      vec3 a = (lo - cameraPosition) / ray, b = (hi - cameraPosition) / ray, n = min(a, b), f = max(a, b);
      float enter = max(n.x, max(n.y, n.z)), leave = min(f.x, min(f.y, f.z));
      hidden = hidden || (enter <= leave && leave > 1.); }\n`;
  }).join('');
}
