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

  // B is the old greenhouse. Two differently pitched cloth sails curve toward
  // their centre under tension, leaving a narrow band of sunlight in between.
  function sail(a,b,c,col) {
    const n = low ? 5 : 9
    const p = (i,j) => {
      const u = i / n, v = j / n, w = 1 - u - v
      const sag = .9 * (u * v + v * w + w * u) + 6 * u * v * w
      return [
        a[0] * u + b[0] * v + c[0] * w,
        a[1] * u + b[1] * v + c[1] * w - sag,
        a[2] * u + b[2] * v + c[2] * w
      ]
    }
    for (const [x,y,z] of [a,b,c]) {
      world.solid(x,y,z,.18,.18,.18,0x455955,'metal')
    }
    for (let i = 0; i < n; i++) for (let j = 0; i + j < n; j++) {
      const a = p(i,j), b = p(i + 1,j), d = p(i,j + 1)
      const c = i + j === n - 1 ? b : p(i + 1,j + 1)
      const color = i === 0 || j === 0 || i + j === n - 1 ? 0x7a5c3e : col
      world.quad('plaster',color,a,b,c,d)
      world.quad('plaster',color,a,d,c,b)
    }
  }
  sail([19.12,4.39,-17.28],[25.86,6.4,-20.02],[31.02,4.68,-11.64],0xa89c80)
  sail([19.15,4.42,-15.65],[31.02,4.36,-10.58],[20.27,4.18,-6.45],0x86705a)
}
