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
