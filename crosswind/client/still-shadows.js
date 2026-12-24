// The city stands still and the moon does not move, so its shadow is drawn once and kept.
// A shadow update copies that picture back and draws only what has moved: people, the tram,
// whatever the match has broken. Movers are noticed by themselves; the kept picture is redrawn
// only when something in it first moves or leaves.
import * as THREE from 'three'

// `always` are groups whose contents move by nature, never worth keeping.
export function stillShadows(renderer, light, always = []) {
  const shadows = renderer.shadowMap, draw = shadows.render, clear = renderer.clear
  const still = new Map(), movers = new WeakSet()
  const standing = [], moving = []
  let kept = null, stale = true, scan = 0, found = 0, from = ''

  // Everything about a mesh that could change its shadow without it being skinned.
  function stamp(mesh) {
    const e = mesh.matrixWorld.elements, geo = mesh.geometry
    const range = geo.drawRange.count
    let sum = geo.id * 7 + (geo.attributes.position.version ?? 0) + (range === Infinity ? -1 : range)
    if (mesh.isInstancedMesh) sum += mesh.count * 13 + mesh.instanceMatrix.version * 17
    for (let i = 0; i < 16; i++) sum = sum * 1.0001 + e[i] * (i + 1)
    return sum
  }
  function visit(node, live) {
    if (!node.visible) return
    live ||= always.includes(node)
    if (node.castShadow && node.isMesh) {
      // Whatever first shows once the city has settled (boards going up, a night's piece) is a mover
      // at once: it costs its own draw, not a redraw of the whole city in the middle of a match.
      if (scan > 8 && !still.has(node)) movers.add(node)
      if (live || node.isSkinnedMesh || movers.has(node)) moving.push(node)
      else {
        const now = stamp(node)
        let entry = still.get(node)
        if (!entry) {
          still.set(node, entry = { stamp: now, scan })
          stale = true
        } else if (entry.stamp !== now) {
          movers.add(node)
          still.delete(node)
          stale = true
          moving.push(node)
          entry = null
        }
        if (entry) {
          entry.scan = scan
          standing.push(node)
          found++
        }
      }
    }
    const children = node.children
    for (let i = 0; i < children.length; i++) visit(children[i], live)
  }

  const casting = (list, on) => { for (let i = 0; i < list.length; i++) list[i].castShadow = on }

  shadows.render = function (lights, scene, camera) {
    if (!shadows.needsUpdate || !scene.isScene || !lights.includes(light)) return draw.call(this, lights, scene, camera)
    // Only the key's shadow is kept. Any other lamp that casts one (a night's spot) draws as usual.
    const others = lights.filter(other => other !== light)
    if (others.length) {
      draw.call(this, others, scene, camera)
      shadows.needsUpdate = true
    }
    lights = [light]
    // A night may stand its moon or low sun somewhere else.
    const at = light.position.x + ',' + light.position.y + ',' + light.position.z
    if (at !== from) {
      from = at
      stale = true
    }
    scan++
    found = standing.length = moving.length = 0
    visit(scene, false)
    // Something that stood here last time is gone or hidden.
    if (found !== still.size) {
      for (const [mesh, entry] of still) if (entry.scan !== scan) still.delete(mesh)
      stale = true
    }
    const map = light.shadow.map
    if (!map || !kept || kept.width !== map.width || kept.height !== map.height) stale = true
    if (stale) {
      shadows.redraws = (shadows.redraws ?? 0) + 1
      casting(moving, false)
      draw.call(this, lights, scene, camera)
      casting(moving, true)
      const drawn = light.shadow.map
      if (!kept || kept.width !== drawn.width || kept.height !== drawn.height) {
        kept?.depthTexture.dispose()
        kept?.dispose()
        kept = new THREE.WebGLRenderTarget(drawn.width, drawn.height)
        kept.depthTexture = new THREE.DepthTexture(drawn.width, drawn.height, THREE.UnsignedIntType)
        renderer.initRenderTarget(kept)
      }
      renderer.copyTextureToTexture(drawn.depthTexture, kept.depthTexture)
      stale = false
      shadows.needsUpdate = true
    }
    // In place of three's clear of the shadow map: lay the kept city back down.
    renderer.clear = () => {
      const target = renderer.getRenderTarget()
      renderer.copyTextureToTexture(kept.depthTexture, target.depthTexture)
      renderer.setRenderTarget(target)
    }
    casting(standing, false)
    try {
      draw.call(this, lights, scene, camera)
    } finally {
      casting(standing, true)
      renderer.clear = clear
    }
  }
}
