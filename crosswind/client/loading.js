// What keeps the loading screen honest: shaders built side by side and counted as they finish,
// and a chance to repaint between the long steps.

// A frame to repaint in. The timer covers a tab nobody is looking at, where no frame comes.
export const breathe = () => new Promise(resolve => {
  const timer = setTimeout(resolve, 100)
  requestAnimationFrame(() => setTimeout(() => { clearTimeout(timer); resolve(undefined) }))
})

// Every shader is asked for at once, so the driver builds them in parallel instead of the first
// frame waiting on each in turn. A shader is made for one kind of target: `target` is any render
// target for what will be drawn into one, or null for what goes straight to the screen.
export async function compileAll(renderer, scene, camera, target = null, progress = undefined) {
  const before = renderer.getRenderTarget()
  renderer.setRenderTarget(target)
  renderer.compile(scene, camera)
  renderer.setRenderTarget(before)
  const programs = renderer.info.programs ?? []
  for (;;) {
    const ready = programs.filter(program => /** @type {any} */ (program).isReady()).length
    progress?.(programs.length ? ready / programs.length : 1)
    if (ready === programs.length) return
    await new Promise(resolve => setTimeout(resolve, 50))
  }
}

// Pictures go up one at a time, with the page free between them.
export async function uploadAll(renderer, roots, progress = undefined) {
  const textures = new Set()
  for (const root of roots) root.traverse(object => {
    for (const material of [object.material ?? []].flat()) {
      for (const value of Object.values(material)) {
        if (value?.isTexture && value.image && !value.isRenderTargetTexture) textures.add(value)
      }
    }
  })
  let done = 0, rested = performance.now()
  for (const texture of textures) {
    renderer.initTexture(texture)
    done++
    if (performance.now() - rested > 100) {
      progress?.(done / textures.size)
      await breathe()
      rested = performance.now()
    }
  }
}

// The first draw of a material is when the graphics card builds its pipeline for that kind of
// target, and that cannot be asked for early. So everything is drawn a few materials at a time,
// with a repaint between, not all in one frame. `draw` must draw `roots` into the target in question.
export async function drawInParts(roots, draw, progress = undefined) {
  const drawn = []
  for (const root of roots) root.traverse(o => {
    if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.visible) drawn.push([o, o.frustumCulled, [o.material].flat()[0]])
  })
  const materials = [...new Set(drawn.map(part => part[2]))]
  // Two dozen frames a pass: each repaint costs time, too few make each frame long. A frame that
  // came quickly had its pipelines already, so the next takes twice as much.
  const base = Math.max(4, Math.ceil(materials.length / 24))
  for (let i = 0, size = base; i < materials.length;) {
    const now = new Set(materials.slice(i, i += size))
    for (const [o, , material] of drawn) o.visible = now.has(material), o.frustumCulled = false
    const began = performance.now()
    draw()
    progress?.(Math.min(1, i / materials.length))
    await breathe()
    size = performance.now() - began < 100 ? Math.min(size * 2, base * 4) : base
  }
  for (const [o, culled] of drawn) o.visible = true, o.frustumCulled = culled
}
