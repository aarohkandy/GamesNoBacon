import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createFilm } from '../client/film.js'

// Record real Three targets and material bindings without allocating a GPU context.
function recorder({ hdr = true, samples = [4, 2], depth = [4, 2] } = {}) {
  const gl = {
    RENDERBUFFER: 1, RGBA16F: 2, DEPTH_COMPONENT24: 3, SAMPLES: 4,
    getInternalformatParameter(_buffer, format) {
      return Int32Array.from(format === gl.RGBA16F ? samples : depth)
    }
  }
  return {
    target: null, draws: [], probes: 0, size: [1440, 810],
    xr: { isPresenting: false }, extensions: { has: () => hdr },
    toneMapping: T.ACESFilmicToneMapping, outputColorSpace: T.SRGBColorSpace,
    getContext() { this.probes++; return gl },
    getDrawingBufferSize(v) { return v.set(...this.size) },
    getRenderTarget() { return this.target },
    setRenderTarget(target) { this.target = target },
    render(mesh) {
      const { material } = mesh
      const { source, glow, axis } = material.uniforms
      assert.notEqual(source.value, this.target?.texture, 'never read and write the same texture')
      assert.equal(material.depthWrite, false)
      assert.equal(material.depthTest, false)
      this.draws.push({ target: this.target, material, source: source.value,
        glow: glow?.value, axis: axis?.value.toArray() })
    }
  }
}

test('light presets, XR, nested views and unsupported hardware leave the framebuffer untouched', () => {
  const r = recorder(), f = createFilm(r, true)
  for (const quality of ['low', 'medium']) { f.begin(quality); f.finish() }
  assert.equal(r.probes, 0)
  r.xr.isPresenting = true
  f.begin('high'); f.finish()
  assert.equal(r.target, null)
  r.xr.isPresenting = false
  const external = new T.WebGLRenderTarget()
  r.target = external
  f.begin('high'); f.finish(); f.dispose()
  assert.equal(r.target, external)
  assert.equal(r.draws.length, 0)
  for (const config of [{ hdr: false }, { samples: [2], depth: [4] }, { samples: [] }]) {
    const device = recorder(config), film = createFilm(device, false)
    film.begin('high'); film.finish()
    assert.equal(device.target, null)
    assert.equal(device.draws.length, 0)
  }
})

test('high captures linear HDR, blurs quarter-size, then tone maps and encodes once', () => {
  const r = recorder(), f = createFilm(r, true)
  f.begin('high')
  const frame = r.target
  assert.equal(frame.texture.type, T.HalfFloatType)
  assert.equal(frame.texture.colorSpace, T.LinearSRGBColorSpace)
  assert.equal(frame.samples, 2)
  assert.equal(frame.resolveDepthBuffer, false)
  assert.equal(frame.depthBuffer, true)
  f.finish()
  const [extract, across, down, out] = r.draws
  assert.equal(r.draws.length, 4)
  assert.equal(extract.source, frame.texture)
  assert.equal(across.source, extract.target.texture)
  assert.equal(down.source, across.target.texture)
  assert.equal(out.source, frame.texture)
  assert.equal(out.glow, down.target.texture)
  assert.equal(out.target, null)
  for (const { target, material } of [extract, across, down]) {
    assert.equal(target.width, 360)
    assert.equal(target.height, 203)
    assert.equal(target.depthBuffer, false)
    assert.equal(target.samples, 0)
    assert.equal(material.toneMapped, false)
  }
  assert.deepEqual(across.axis, [1 / 360, 0])
  assert.deepEqual(down.axis, [0, 1 / 203])
  assert.equal(out.material.toneMapped, true)
  assert.equal(out.material.fragmentShader.match(/<tonemapping_fragment>/g).length, 1)
  assert.match(out.material.fragmentShader, /<tonemapping_fragment>[\s\S]*<colorspace_fragment>/)
  assert.equal(r.toneMapping, T.ACESFilmicToneMapping)
  assert.equal(r.outputColorSpace, T.SRGBColorSpace)
  f.dispose()
})

test('targets resize in place, are released on preset change and are rebuilt on demand', () => {
  const r = recorder({ samples: [4] }), f = createFilm(r, false)
  f.begin('high')
  const frame = r.target
  assert.equal(frame.samples, 4)
  f.finish()
  r.size = [1901, 1001]
  f.begin('high')
  assert.equal(r.target, frame)
  assert.equal(frame.width, 1901)
  assert.equal(frame.height, 1001)
  f.finish()
  assert.equal(r.probes, 1)
  assert.equal(r.draws[0].target, r.draws[4].target)
  assert.equal(r.draws[4].target.width, 476)
  assert.equal(r.draws[4].target.height, 251)
  let disposed = 0
  for (const resource of new Set([frame, ...r.draws.flatMap(d => [d.target, d.material]).filter(Boolean)])) {
    resource.addEventListener('dispose', () => disposed++)
  }
  f.begin('low'); f.finish(); f.dispose()
  assert.equal(disposed, 6)
  f.begin('high')
  assert.notEqual(r.target, frame)
  f.dispose()
  assert.equal(r.target, null)
})

test('a failed blur returns control to the screen and does not hide the error', () => {
  const r = recorder(), f = createFilm(r, false)
  const draw = r.render
  r.render = function(mesh) {
    if (this.draws.length === 1) throw Error('shader failure')
    draw.call(this, mesh)
  }
  f.begin('high')
  assert.throws(() => f.finish(), /shader failure/)
  assert.equal(r.target, null)
  f.finish()
  f.dispose()
})

test('close contacts use the world depth, including when aim or aspect changes',()=>{
  const r=recorder()
  const camera=new T.PerspectiveCamera(72,16/9,.055,1100)
  const film=createFilm(r,true,camera)
  film.begin('high')
  const world=r.target
  film.finish()
  const uniforms=r.draws.at(-1).material.uniforms
  assert.equal(world.resolveDepthBuffer,true)
  assert.ok(world.depthTexture.isDepthTexture)
  assert.equal(uniforms.fieldDepth.value,world.depthTexture)
  assert.deepEqual(uniforms.clipPlanes.value.toArray(),[.055,1100])
  const wide=uniforms.inverseFocal.value.y
  camera.fov=42
  camera.aspect=1.2
  camera.updateProjectionMatrix()
  r.size=[1026,855]
  film.begin('high')
  film.finish()
  assert.ok(uniforms.inverseFocal.value.y<wide)
  assert.deepEqual(uniforms.texel.value.toArray(),[1/1026,1/855])
  film.dispose()
})

test('camera load keeps the scene in linear space and reuses the output shader across recovery',()=>{
  const r=recorder()
  const f=createFilm(r,true,new T.PerspectiveCamera())
  f.begin('high')
  const frame=r.target
  f.finish()
  const grade=r.draws.at(-1).material
  let disposed=0
  grade.addEventListener('dispose',()=>disposed++)
  for(const width of [940,990]){
    r.size=[width,570]
    const start=r.draws.length
    f.begin('high',true)
    assert.equal(r.target,frame)
    assert.equal(r.target.samples,0)
    assert.equal(r.target.width,width)
    f.finish()
    assert.equal(r.draws.length-start,1)
    assert.equal(r.target,null)
    const last=r.draws.at(-1)
    assert.equal(last.material,grade)
    assert.equal(last.material.uniforms.economy.value,true)
    assert.equal(last.source,frame.texture)
  }
  const before=r.draws.length
  // Restoring MSAA also handles displays smaller than the reduced budget.
  f.begin('high',false)
  assert.equal(r.target.samples,2)
  f.finish()
  assert.equal(r.draws.length-before,4)
  assert.equal(r.draws.at(-1).material,grade)
  assert.equal(grade.uniforms.economy.value,false)
  assert.equal(disposed,0)
  f.dispose()
  assert.equal(disposed,1)
})
