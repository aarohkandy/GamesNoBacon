// Colour-coded landmarks for the two sites. All geometry is either mounted on
// the seawall or suspended above the playable space.
export function addLandmarks(frame, low) {
  const world = frame(0,0)
  const tau = Math.PI * 2
  function lifering(wall) {
    const n = low ? 12 : 24, m = low ? 4 : 6
    const p = (i,j) => {
      const a = tau * i / n, phi = tau * j / m
      const r = .253 + .063 * Math.cos(phi)
      return wall.p(Math.cos(a) * r,.62 + Math.sin(a) * r,.123 + .063 * Math.sin(phi))
    }
    wall.solid(0,.62,.061,.061,.83,.091,0x53605a,'metal')
    wall.solid(0,.621,.061,.694,.046,.071,0x53605a,'metal')
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const color = i % (n / 4) < n / 12 ? 0xf8e7ce : 0xed562f
      wall.quad('flat',color,p(i,j),p(i + 1,j),p(i + 1,j + 1),p(i,j + 1))
    }
  }
  for (const z of [-6.4, 9.6, 24.6]) lifering(frame(-36,z,1,0))
  for (const x of [-20,-5.7,5.7,25]) lifering(frame(x,36,0,-1))

  // Over B the sorting floor's tarpaulins were hauled back when the strike began: tarred ropes between the
  // walls, the canvas bunched along them in rolls, and two torn cloths left out with the sky either side.
  function rope(a, b, sag, radius, color) {
    const n = 14
    const p = i => {
      const t = i / n
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * sag * t * (1 - t), a[2] + (b[2] - a[2]) * t]
    }
    for (let i = 0; i < n; i++) {
      const from = p(i), to = p(i + 1)
      for (const [dx, dy] of [[0, 1], [1, 0]]) {
        const q = (v, s) => [v[0] + dx * radius * s, v[1] + dy * radius * s, v[2]]
        world.quad('timber', color, q(from, -1), q(to, -1), q(to, 1), q(from, 1))
        world.quad('timber', color, q(from, 1), q(to, 1), q(to, -1), q(from, -1))
      }
    }
    return p
  }
  function cloth(one, two, from, to, color) {
    const n = low ? 3 : 6, m = low ? 3 : 5
    const p = (i, j) => {
      const t = from + (to - from) * i / n, v = j / m
      // Its far edge hangs torn and uneven.
      const tear = j === m ? .06 * Math.sin(i * 2.7 + from * 40) : 0
      const a = one(Math.round((t + tear) * 14)), b = two(Math.round((t + tear) * 14))
      return [a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v - .42 * Math.sin(v * Math.PI) - (i % 2) * .05, a[2] + (b[2] - a[2]) * v]
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const shade = (i + j) % 5 === 0 ? 0x8a7a5c : color
      world.quad('plaster', shade, p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1))
      world.quad('plaster', shade, p(i, j + 1), p(i + 1, j + 1), p(i + 1, j), p(i, j))
    }
  }
  function roll(line, color) {
    for (let i = 0; i < 14; i++) {
      const a = line(i), b = line(i + 1), r = i % 3 ? .15 : .085
      for (const [x0, y0, x1, y1] of [[-r, 0, 0, r], [0, r, r, 0], [r, 0, 0, -r], [0, -r, -r, 0]]) {
        const q = (v, x, y) => [v[0] + x, v[1] - .12 + y, v[2]]
        world.quad('plaster', i % 3 ? color : 0x3a3428, q(a, x0, y0), q(b, x0, y0), q(b, x1, y1), q(a, x1, y1))
        world.quad('plaster', i % 3 ? color : 0x3a3428, q(a, x1, y1), q(b, x1, y1), q(b, x0, y0), q(a, x0, y0))
      }
    }
  }
  const north = rope([19.12, 4.6, -17.28], [31.02, 4.9, -15.2], .32, .02, 0x4a3e2e)
  const middle = rope([19.15, 4.55, -15.65], [31.02, 4.7, -11.64], .36, .02, 0x4a3e2e)
  const south = rope([20.27, 4.45, -6.45], [31.02, 4.6, -8.2], .3, .02, 0x4a3e2e)
  rope([22, 4.5, -17.1], [21.4, 4.4, -6.6], .25, .014, 0x4a3e2e)
  roll(north, 0x9a8a6a)
  roll(south, 0x86765a)
  cloth(north, middle, .14, .24, 0xc4b498)
  cloth(middle, south, .68, .76, 0xb0a080)
}
