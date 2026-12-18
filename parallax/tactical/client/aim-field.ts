// All bounds share mirrored video coordinates with the tracked wrists.
// Close to the camera a shoulder can be near the edge of the sensor.
export const horizontalEdge = .56
export const verticalEdge = .70

export function aimField(x: number, y: number, width: number, height: number, leftHanded: boolean) {
  const cx = x + (leftHanded ? -.48 : .48) * width, cy = y - .23 * height
  const reach = (space: number) => Math.max(.18 * width, Math.min(.64 * width, space))
  const left = reach(cx - .05), right = reach(.95 - cx)
  const down = .8 * height, up = Math.max(.4 * height, Math.min(down, cy - .075))
  return { cx, cy, left, right, up, down }
}
