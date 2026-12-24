// The hill gates: one black iron grille across the foot of the stairs, or folded back to its posts.
import * as L from '../lib.js';

const { box, cyl, rod } = L;

/** Adds to `batch` a gate from x0 to x1 at depth z. folded: the bars stand stacked at both posts. */
export function grille(batch, { x0, x1, z, height = 2.6, folded = false }) {
  for (const x of [x0 - .05, x1 + .05]) {
    batch.add('iron', box(.11, height + .12, .11), { p: [x, (height + .12) / 2, z] });
    batch.add('iron', cyl(.0, .07, .11, 4), { p: [x, height + .17, z] });
  }
  const mid = (x0 + x1) / 2, rails = [.12, .98, 1.82, height - .1];
  const bars = (from, to, step, deep) => {
    const n = Math.max(1, Math.round((to - from) / step));
    for (let i = 0; i <= n; i++) {
      const x = from + (to - from) * i / n, off = deep ? (i % 2 ? .05 : -.05) : 0;
      rod(batch, 'iron', [x, .03, z + off], [x, height, z + off], .016);
      batch.add('iron', cyl(.0, .026, .1, 4), { p: [x, height + .05, z + off] });
    }
    for (const y of rails) batch.add('iron', box(to - from + .05, .05, .045), { p: [(from + to) / 2, y, z] });
  };
  if (folded) {
    bars(x0 + .04, x0 + .34, .045, true);
    bars(x1 - .34, x1 - .04, .045, true);
  } else {
    bars(x0 + .06, mid - .035, .128);
    bars(mid + .035, x1 - .06, .128);
    for (const x of [mid - .035, mid + .035]) batch.add('iron', box(.045, height, .06), { p: [x, height / 2, z] });
  }
}
