import { Group } from 'three'
import { buildOrbital } from './orbital.js'
import { buildBlackout } from './blackout.js'
import { buildCitySky } from './citysky.js'
import { buildExtensions } from './extensions.js'
import { buildSkyway } from './skyway.js'
import { blackoutShip } from './night.js'
import { createPlaceBake } from './baked.js'

function buildStructures(group, quality, mapId) {
  const city = mapId === 'ridge'
  const architecture = city ? buildBlackout(group, quality) : buildOrbital(group, quality)
  const traffic = city ? buildSkyway(group, quality) : null
  const routes = buildExtensions(group, quality, mapId)
  return (time, camera, reduced) => {
    architecture(time, camera)
    traffic?.(time, camera, reduced)
    routes(time)
  }
}

const builders = {
  // The ship is blacked out: no sky, stars or traffic.
  cape: { structures: buildStructures, sky: () => () => {} },
  ridge: { structures: buildStructures, sky: buildCitySky }
}

// Each layer owns the materials it generates. Many meshes reuse a single atlas
// or weather field. Dispose it once, including textures bound only as uniforms.
function release(group) {
  group.removeFromParent()
  const assets = new Set()
  function texture(value) {
    if (value?.isTexture && !value.isRenderTargetTexture) assets.add(value)
  }
  group.traverse(node => {
    node.dispose() // Also releases the instance buffers on InstancedMesh.
    if (node.geometry) assets.add(node.geometry)
    if (!node.material) return
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      if (assets.has(material)) continue
      assets.add(material)
      for (const value of Object.values(material)) texture(value)
      const uniforms = material.uniforms || {}
      for (const name of Object.keys(uniforms)) {
        const value = uniforms[name].value
        if (Array.isArray(value)) value.forEach(texture)
        else texture(value)
      }
    }
  })
  for (const asset of assets) asset.dispose()
  group.clear()
}

export function createScenery(scene, mapId, quality, build = builders[mapId]) {
  if (!build) throw new RangeError('Unknown arena: ' + mapId)
  const root = new Group()
  root.name = 'Arena scenery'
  const layers = new Map()
  let disposed = false, powered = mapId === 'cape'
  const baked = createPlaceBake(root, mapId)

  function setQuality(next) {
    if (disposed) throw new Error('Cannot change disposed scenery')
    if (!['low', 'medium', 'high'].includes(next)) throw new RangeError('Unknown quality: ' + next)
    // Only the city rain distinguishes Medium from High. Reusing everything
    // else avoids recooking the street atlas and large geometry batches.
    const common = next === 'low' ? 'low' : 'medium'
    const levels = { structures: common, sky: mapId === 'ridge' ? next : common }
    const changes = new Map()
    try {
      for (const [name, level] of Object.entries(levels)) {
        if (layers.get(name)?.level === level) continue
        const group = new Group()
        group.name = 'Arena ' + name
        const layer = { group, level, update: null }
        changes.set(name, layer)
        layer.update = build[name](group, level, mapId)
      }
    } catch (error) {
      // Keep the playable, previous scene intact if a new layer fails to build.
      for (const { group } of changes.values()) release(group)
      throw error
    }
    for (const [name, layer] of changes) {
      const previous = layers.get(name)
      if (previous) release(previous.group)
      root.add(layer.group)
      layers.set(name, layer)
    }
    if (changes.size) baked.reset()
    powered = mapId === 'cape'
  }

  function update(time, camera, reduced = false) {
    // First frame after a build: the renderer has added everything by now.
    if (powered) { blackoutShip(scene); powered = false }
    for (const layer of layers.values()) layer.update(time, camera, reduced)
    baked.frame()
  }
  function dispose() {
    if (disposed) return
    disposed = true
    baked.dispose()
    release(root)
    layers.clear()
  }
  setQuality(quality)
  scene.add(root)
  return { update, setQuality, dispose }
}
