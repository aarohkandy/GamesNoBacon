export const TRAM_DISTANCE = 12
export const TRAM_SECONDS = 5.2
export const TRAM_HOLD = 1.65
export const PANELS = [
  { x: -3.25, z: 8.12, side: 1 },
  { x: -4.65, z: -8.87, side: -1 }
]
export function tramControl(p) {
  return PANELS.find(panel => (p.z - panel.z) * panel.side >= -.15 &&
    Math.hypot(p.x - panel.x, p.z - panel.z) <= 1.8)
}
export function tramState() {
  return { shift: 0, moving: false, transition: 0, activatedBy: null }
}
