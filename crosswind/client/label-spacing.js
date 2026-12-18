import { Vector3 } from 'three'

// Compare the painted areas in camera space, scaled by their depth. The
// common projection factors cancel, including while zooming a sight.
export function separateLabels(labels, camera) {
  if (!camera) return
  for (let i = 0; i < labels.length; i++) {
    const label = labels[i]
    if (!label?.sprite.visible) continue
    const { sprite } = label
    const local = label.local ??= new Vector3()
    local.copy(sprite.position).applyMatrix4(camera.matrixWorldInverse)
    const depth = -local.z
    if (depth <= camera.near) continue
    label.x = local.x / depth
    label.y = local.y / depth
    label.width = sprite.scale.x * sprite.userData.ink / depth
    label.height = sprite.scale.y / depth
    let bottom = label.y
    for (let j = 0; j < i; j++) {
      const other = labels[j]
      if (!other?.sprite.visible || -other.local.z <= camera.near) continue
      if (2 * Math.abs(label.x - other.x) >= label.width + other.width) continue
      if (bottom >= other.y + other.height || bottom + label.height <= other.y) continue
      bottom = other.y + other.height
      j = -1
    }
    if (bottom !== label.y) {
      label.y = bottom
      local.y = bottom * depth
      sprite.position.copy(local).applyMatrix4(camera.matrixWorld)
    }
  }
}
