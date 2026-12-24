// Where a night's small wreckage lies: along the foot of every wall that faces open ground, the rooms
// and the metro included, and scattered over the open street. Flat things only, nothing to hide behind.
// Owner: blackwater.
import { perches } from '../nights.js'

/** @returns {{x:number,y:number,z:number,nx:number,nz:number}[]} on the ground, n pointing off the wall */
export function litter(ctx, { every = 3, chance = .75, open = 90, seed = 5 } = {}) {
  let state = seed * 7919
  const rand = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296)
  const solid = (x, z) => ctx.boxes.some(b => b.y < .5 && Math.abs(x - b.x) < b.w / 2 + .2 && Math.abs(z - b.z) < b.d / 2 + .2)
  const points = perches(ctx.boxes, { height: [.02, .02], every, chance, seed }).map(p => {
    const off = .12 + rand() * rand() * .7
    return { x: p.x + p.nx * off, y: 0, z: p.z + p.nz * off, nx: p.nx, nz: p.nz }
  }).filter(p => !solid(p.x, p.z))
  for (let tries = 0, made = 0; made < open && tries < open * 20; tries++) {
    const x = (rand() - .5) * 62, z = (rand() - .5) * 62, a = rand() * 6.283
    if (solid(x, z)) continue
    points.push({ x, y: 0, z, nx: Math.sin(a), nz: Math.cos(a) })
    made++
  }
  for (const p of points) p.y = ctx.b.ground(p.x, p.z) + .012
  return points
}
