import sys
p = sys.argv[1]
s = open(p).read()
def sub(old, new, count=1):
    global s
    assert s.count(old) == count, (old, s.count(old))
    s = s.replace(old, new)
sub("// lens.render(scene, camera, overlay|null, overlayCamera, dt)   draws to the screen, sizes itself from the drawing buffer.\n",
    "// lens.render(scene, camera, overlay|null, overlayCamera, dt)   draws to the screen, sizes itself from the drawing buffer.\n// lens.use(createFrame(renderer)|null)  temporal AA + upscaling + dynamic resolution from kit/frame.js.\n")
sub("  const size = new THREE.Vector2()\n", "  const size = new THREE.Vector2()\n  let frame = null\n")
sub("""  function build(w, h) {
    dispose()""", """  function build(w, h, rw, rh) {
    dispose()""")
sub("""    const hdr = target(1, { depthBuffer: true, samples, depthTexture: new THREE.DepthTexture(w, h) })
    targets = {
      w, h, all, hdr, ao: target(2), ao2: target(2), dof: target(2), burn: target(4), burn2: target(4),""", """    // the scene and its AO render at rw x rh (smaller with a frame), everything after at w x h
    const inner = (d, extra) => {
      const t = new THREE.WebGLRenderTarget(Math.max(1, Math.round(rw / d)), Math.max(1, Math.round(rh / d)),
        { type: THREE.HalfFloatType, depthBuffer: false, ...extra })
      all.push(t)
      return t
    }
    const hdr = inner(1, { depthBuffer: true, samples, depthTexture: new THREE.DepthTexture(rw, rh) })
    targets = {
      w, h, rw, rh, all, hdr, ao: inner(2), ao2: inner(2), dof: target(2), burn: target(4), burn2: target(4),""")
sub("""    if (!targets || targets.w !== size.x || targets.h !== size.y) build(size.x, size.y)
    const t = targets""", """    const inside = frame ? frame.begin(scene, camera, size.x, size.y) : { width: size.x, height: size.y }
    if (!targets || targets.w !== size.x || targets.h !== size.y || targets.rw !== inside.width || targets.rh !== inside.height)
      build(size.x, size.y, inside.width, inside.height)
    const t = targets""")
sub("      down.uniforms.texel.value.set(1 / t.w, 1 / t.h)\n      down.uniforms.threshold.value = 0\n      pass(down, t.burn2)",
    "      down.uniforms.texel.value.set(1 / t.rw, 1 / t.rh)\n      down.uniforms.threshold.value = 0\n      pass(down, t.burn2)")
sub("ao.uniforms.texel.value.set(1 / t.w, 1 / t.h)", "ao.uniforms.texel.value.set(1 / t.rw, 1 / t.rh)")
sub("    if (dof) { // blur", """    // with a frame: AO, the overlay and anti-aliasing happen in here; `color` is the full-size result
    const color = frame ? frame.resolve(t.hdr, { ao: effects ? t.ao.texture : null, overlay, overlayCamera }) : t.hdr
    if (dof) { // blur""")
sub("""      down.uniforms.tMap.value = t.hdr.texture
      down.uniforms.texel.value.set(1 / t.w, 1 / t.h)
      down.uniforms.threshold.value = 0
      pass(down, t.mips[0])""", """      down.uniforms.tMap.value = color.texture
      down.uniforms.texel.value.set(1 / t.w, 1 / t.h)
      down.uniforms.threshold.value = 0
      pass(down, t.mips[0])""")
sub("burnPass.uniforms.tMap.value = t.hdr.texture", "burnPass.uniforms.tMap.value = color.texture")
sub("""    if (overlay) {
      renderer.setRenderTarget(t.hdr)""", """    if (overlay && !frame) {
      renderer.setRenderTarget(t.hdr)""")
sub("      let source = t.hdr\n", "      let source = color\n")
sub("down.uniforms.threshold.value = source === t.hdr ? threshold.value : 0", "down.uniforms.threshold.value = source === color ? threshold.value : 0")
sub("    u.tMap.value = t.hdr.texture\n", "    u.tMap.value = color.texture\n")
sub("u.useAO.value = u.useBloom.value = effects ? 1 : 0", "u.useBloom.value = effects ? 1 : 0\n    u.useAO.value = effects && !frame ? 1 : 0")
sub("u.hasOverlay.value = overlay && (effects || dof) ? 1 : 0", "u.hasOverlay.value = overlay && !frame && (effects || dof) ? 1 : 0")
sub("""    set, render, dispose() { dispose(); geometry.dispose(); for (const m of materials) m.dispose() },""", """    set, render, dispose() { dispose(); frame?.dispose(); geometry.dispose(); for (const m of materials) m.dispose() },
    use(next) { frame?.dispose(); frame = next; dispose() },""")
open(p, 'w').write(s)
