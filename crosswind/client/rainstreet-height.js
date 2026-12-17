import { rooms, streetWidth } from '../shared/storm.js'

export const blocks = [[-38, -29], [-25, -2.5], [3.5, 25], [30.5, 38]]
export const roadEdge = streetWidth / 2 - 2
export const pavement = .075
export const roomHeight = .082

// The simulation runs on one walkable floor. Shallow kerbs and interior
// thresholds lift only the visual outsole/contact mark, never the hit zone.
export function streetHeight(x, z) {
  for (const room of rooms) {
    if (Math.abs(x - room.x) <= room.w / 2 && Math.abs(z - room.z) <= room.d / 2) return roomHeight
  }
  if (Math.abs(x) < roadEdge) return 0
  for (const [start, end] of blocks) {
    if (z >= start && z <= end) return pavement
  }
  return 0
}
