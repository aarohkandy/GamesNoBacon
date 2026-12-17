// Length overall, with local +Z pointing to the stem. The water shader uses
// these very same centre lines for the hull shadows, ripples and reflections.
export const moorings = [
  { x: -68, z: -9, length: 6.5, yaw: -2.87, paint: 0x214759, trim: 0x28758c },
  { x: -98, z: 17, length: 8.6, yaw: -.37, paint: 0x9c372b, trim: 0xc35837 },
  { x: -132, z: -44, length: 10.5, yaw: 2.62, paint: 0x333e4b, trim: 0x458184 },
  { x: -61, z: 41, length: 7.2, yaw: .76, paint: 0x245d61, trim: 0xc69042 },
  { x: -38, z: -56, length: 9, yaw: -1.31, paint: 0x30546c, trim: 0x415c92 }
]

// Two broad, crossing trains drive both the sea vertices and the moored hulls.
export const waves = [
  { x: .51, z: .18, speed: 1.63, height: .105 },
  { x: -.32, z: .63, speed: 2.12, height: .064 }
]
export function swellAt(x, z, time) {
  let y = 0
  for (const wave of waves) {
    y += Math.sin(wave.x * x + wave.z * z - wave.speed * time) * wave.height
  }
  return y
}
