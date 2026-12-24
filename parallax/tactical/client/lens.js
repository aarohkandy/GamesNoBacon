// lens.js: HDR (MSAA) -> half-res AO -> first-person overlay -> bloom -> ACES/AgX grade -> screen (three r187, WebGL2).
// const lens = createLens(renderer, {tonemap:'aces'|'agx'|'neutral', grade:{lift,gamma,gain,saturation}, ao:{intensity,radius},
//   bloom:{strength,threshold}, grain, vignette, dof:{focus,aperture}})   renderer.toneMappingExposure is the exposure.
// balance:[r,g,b] is the camera's white balance, before the tone curve (default suits warm lamps; [1,1,1] = off).
// lens.setQuality('low'|'medium'|'high')   low = grade only; medium/high add AO + bloom.
// lens.set(partialOptions)                 change any option at runtime; dof:null turns depth of field off (default).
// lens.imprint(0..1) before render()       burns what THIS frame's flash lit into the eye: a ~0.9 s afterimage.
// lens.render(scene, camera, overlay|null, overlayCamera, dt)   draws to the screen, sizes itself from the drawing buffer.
// lens.use(createFrame(renderer)|null)  temporal AA + upscaling + dynamic resolution from kit/frame.js.
// renderer.autoClear must be false. Use antialias:false on the renderer: MSAA happens in here. lens.dispose().
// Tone mapping happens once, here (render targets are linear; renderer.toneMapping is ignored by these passes).
import * as THREE from 'three'

const HEAD = 'varying vec2 vUv;\n'
const DEPTH = `uniform sampler2D tDepth; uniform vec2 lensProj; uniform vec2 clip; // lensProj = P00,P11; clip = near,far
float viewZ(vec2 uv){ float d=textureLod(tDepth,uv,0.).x; return clip.x*clip.y/(clip.y-d*(clip.y-clip.x)); }
// snap to the depth texel: half-res pixel centres fall between texels and band the floor
vec3 viewPos(vec2 uv){ vec2 s=vec2(textureSize(tDepth,0)); uv=(floor(uv*s+.25)+.5)/s; float z=viewZ(uv); return vec3((uv*2.-1.)/lensProj.xy*z,-z); }
`
const LUMA = 'float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}\n'

const AO = DEPTH + `uniform vec2 texel; uniform float radius, intensity;
void main(){
  vec3 p=viewPos(vUv); float z=-p.z;
  if(z>60.){gl_FragColor=vec4(1.,z,0.,1.);return;}
  vec2 e=texel; // full-res texel: take the nearer neighbour each way so normals do not bend over edges
  vec3 r=viewPos(vUv+vec2(e.x,0.))-p, l=p-viewPos(vUv-vec2(e.x,0.)), u=viewPos(vUv+vec2(0.,e.y))-p, d=p-viewPos(vUv-vec2(0.,e.y));
  vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l, abs(u.z)<abs(d.z)?u:d));
  vec2 reach=min(radius*lensProj.xy*.5/z, vec2(.12,.2));
  ivec2 q=ivec2(gl_FragCoord.xy)&3;
  float turn=float((q.x*4+q.y)*7%16)/16., sum=0.;
  for(int i=0;i<12;i++){
    float t=(float(i)+fract(turn*3.7))/12., a=(t*5.+turn)*6.2831853;
    vec3 v=viewPos(vUv+vec2(cos(a),sin(a))*reach*max(t,.06))-p;
    float vv=dot(v,v);
    sum+=max(dot(v,n)*inversesqrt(vv+1e-5)-.08-z*.002,0.)*max(1.-vv/(radius*radius),0.);
  }
  float ao=clamp(1.-sum*intensity*.32,0.,1.);
  gl_FragColor=vec4(mix(ao,1.,smoothstep(28.,55.,z)),z,0.,1.);
}`

const BLUR = `uniform sampler2D tMap; uniform vec2 dir;
void main(){
  vec2 c=texture(tMap,vUv).xy; float sum=c.x, w=1.;
  for(int i=-2;i<=2;i++){ if(i==0)continue;
    vec2 s=texture(tMap,vUv+dir*float(i)).xy;
    float k=max(0.,1.-abs(s.y-c.y)/(c.y*.04+.05)); sum+=s.x*k; w+=k; }
  gl_FragColor=vec4(sum/w,c.y,0.,1.);
}`

// dual-filter bloom. first level: soft threshold + Karis weighting so rain glints do not sparkle
const DOWN = LUMA + `uniform sampler2D tMap; uniform vec2 texel; uniform float threshold;
void main(){
  vec2 o[5]=vec2[5](vec2(0.),vec2(-1.,-1.),vec2(1.,-1.),vec2(-1.,1.),vec2(1.,1.));
  vec3 sum=vec3(0.); float w=0.;
  for(int i=0;i<5;i++){
    vec3 c=textureLod(tMap,vUv+o[i]*texel,0.).rgb;
    if(any(isnan(c))) c=vec3(0.);
    c=min(c,vec3(60.));
    float k=(i==0?4.:1.)/(threshold>0.?1.+luma(c):1.); sum+=c*k; w+=k;
  }
  sum/=w;
  if(threshold>0.){
    float b=max(sum.r,max(sum.g,sum.b)), knee=threshold*.5, s=clamp(b-threshold+knee,0.,2.*knee);
    sum*=max(s*s/(4.*knee+1e-4), b-threshold)/max(b,1e-4);
  }
  gl_FragColor=vec4(sum,1.);
}`
const UP = `uniform sampler2D tMap; uniform vec2 texel;
void main(){
  vec3 s=vec3(0.);
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++) s+=texture(tMap,vUv+vec2(x,y)*texel).rgb*float((2-abs(x))*(2-abs(y)));
  gl_FragColor=vec4(s/16.*.82,1.); // .82: wider levels weigh less, keeps the halo tight
}`

const DOF = DEPTH + `uniform sampler2D tMap; uniform float focus, aperture, aspect;
float coc(float z){return clamp(abs(1.-focus/z)*aperture,0.,1.);}
void main(){
  float c=coc(viewZ(vUv)), w=1.; vec3 sum=texture(tMap,vUv).rgb;
  for(int i=1;i<25;i++){
    float r=sqrt(float(i)/24.), a=float(i)*2.39996;
    vec2 uv=vUv+vec2(cos(a)/aspect,sin(a))*r*.012*max(c,.25);
    float k=clamp(coc(viewZ(uv))*1.5-r+.6,0.,1.); sum+=texture(tMap,uv).rgb*k; w+=k;
  }
  gl_FragColor=vec4(sum/w,smoothstep(.02,.35,c));
}`

const TONE = `#include <tonemapping_pars_fragment>
uniform int curve;
uniform vec3 balance;
vec3 tone(vec3 c){ c*=balance; return sRGBTransferOETF(vec4(curve==1?AgXToneMapping(c):curve==2?NeutralToneMapping(c):ACESFilmicToneMapping(c),1.)).rgb; }
`
// retina burn: only what this frame ADDED to the last one (the flash, not lamps or sky), washed of colour
const BURN = TONE + LUMA + `uniform sampler2D tMap, tPrev;
void main(){
  vec3 c=tone(texture(tMap,vUv).rgb), was=tone(texture(tPrev,vUv).rgb);
  float l=luma(c);
  gl_FragColor=vec4(mix(c,vec3(l),.5)*smoothstep(.015,.22,l-luma(was)*1.05),1.);
}`

const FINAL = TONE + LUMA + `uniform sampler2D tMap, tBloom, tAO, tDof, tBurn, tDepth;
uniform float hasOverlay, useAO, useBloom, useDof, strength, saturation, vignette, grain, seed, burn, age, sharpen;
uniform vec3 lift, invGamma, gain;
float hash(vec2 p){ vec3 q=fract(p.xyx*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){
  vec3 hdr=texture(tMap,vUv).rgb;
  float overlay=hasOverlay>0.?step(textureLod(tDepth,vUv,0.).x,.99999):0.; // after clearDepth only the overlay has depth
  if(useAO>0.) hdr*=mix(texture(tAO,vUv).x,1.,max(overlay,smoothstep(1.2,4.,luma(hdr))));
  if(useDof>0.){ vec4 d=texture(tDof,vUv); hdr=mix(hdr,d.rgb,d.a*(1.-overlay)); }
  if(useBloom>0.) hdr+=texture(tBloom,vUv).rgb*strength;
  vec3 c=tone(hdr);
  if(sharpen>0.&&useDof<.5){
    // For a picture drawn small and stretched: push the centre away from its four neighbours, never past
    // the darkest or brightest of the five, so lamps get no rings. Before the grain, which stays as soft.
    vec2 px=1./vec2(textureSize(tMap,0));
    vec3 o=tone(texture(tMap,vUv).rgb), n=tone(texture(tMap,vUv+vec2(px.x,0.)).rgb), s=tone(texture(tMap,vUv-vec2(px.x,0.)).rgb),
      e=tone(texture(tMap,vUv+vec2(0.,px.y)).rgb), w=tone(texture(tMap,vUv-vec2(0.,px.y)).rgb);
    vec3 lo=min(o,min(min(n,s),min(e,w))), hi=max(o,max(max(n,s),max(e,w)));
    c+=clamp(o+sharpen*(4.*o-n-s-e-w),lo,hi)-o;
  }
  c=pow(max(c*gain+lift*(1.-c),0.),invGamma);
  c=max(mix(vec3(luma(c)),c,saturation),0.);
  vec2 v=vUv-.5;
  c*=1.-vignette*smoothstep(.18,.75,dot(v,v)*1.6+abs(v.y)*.12);
  if(burn>0.){
    vec3 b=texture(tBurn,vUv).rgb; // fixed to the screen, like the retina
    vec3 tint=mix(vec3(1.,.95,.86),vec3(.5,.36,1.),smoothstep(.02,.45,age));
    vec3 add=mix(b,vec3(luma(b)),smoothstep(0.,.4,age))*tint*burn*(1.-.75*luma(c));
    add*=min(1.,.2*burn/max(luma(add),1e-4)); // safety: added luminance is capped, never a white wash
    c=c*(1.-.12*burn*smoothstep(.1,.5,age))+add;
  }
  float n=hash(gl_FragCoord.xy+seed), m=hash(gl_FragCoord.yx+seed+71.);
  c+=(n-.5)*grain*(1.-.7*luma(c))+(n+m-1.)/255.;
  gl_FragColor=vec4(c,1.);
}`

const CURVES = { aces: 0, agx: 1, neutral: 2 }
const LEVELS = 5
export function createLens(renderer, options = {}) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const quad = new THREE.Mesh(geometry)
  quad.frustumCulled = false
  const eye = new THREE.Camera()
  const materials = []
  const shared = { lensProj: { value: new THREE.Vector2() }, clip: { value: new THREE.Vector2() }, tDepth: { value: null }, curve: { value: 0 }, balance: { value: new THREE.Vector3(1, 1, 1) } }
  function shader(body, uniforms, extra) {
    const all = { ...shared }
    for (const [k, v] of Object.entries(uniforms)) all[k] = { value: v }
    const m = new THREE.ShaderMaterial({
      uniforms: all, vertexShader: HEAD + 'void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: HEAD + body, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, ...extra
    })
    materials.push(m)
    return m
  }
  const ao = shader(AO, { texel: new THREE.Vector2(), radius: .6, intensity: 1 })
  const blur = shader(BLUR, { tMap: null, dir: new THREE.Vector2() })
  const down = shader(DOWN, { tMap: null, texel: new THREE.Vector2(), threshold: 1 })
  const up = shader(UP, { tMap: null, texel: new THREE.Vector2() }, { blending: THREE.AdditiveBlending, transparent: true })
  const dofPass = shader(DOF, { tMap: null, focus: 3, aperture: 1, aspect: 1 })
  const burnPass = shader(BURN, { tMap: null, tPrev: null })
  const soften = shader(UP, { tMap: null, texel: new THREE.Vector2() })
  const final = shader(FINAL, {
    tMap: null, tBloom: null, tAO: null, tDof: null, tBurn: null, sharpen: 0, hasOverlay: 0, useAO: 0, useBloom: 0, useDof: 0, strength: .014,
    saturation: .94, vignette: .28, grain: .035, seed: 0, burn: 0, age: 0,
    lift: new THREE.Vector3(.004, .006, .012), invGamma: new THREE.Vector3(1, 1, 1), gain: new THREE.Vector3(1.01, 1, .985)
  })
  const u = final.uniforms, threshold = { value: 3 }
  let samples = 4, effects = true, dof = null, targets = null, pending = 0, burnStrength = 0, burnAge = 9, time = 0
  const size = new THREE.Vector2(), inners = new Map() // the street's buffers, kept for each size it is drawn at
  let frame = null

  function set(next = {}) {
    if (next.tonemap) shared.curve.value = CURVES[next.tonemap] ?? 0
    if (next.balance) { // scaled so a white balance never changes the exposure
      const [r, g, b] = next.balance, y = .2126 * r + .7152 * g + .0722 * b
      shared.balance.value.set(r / y, g / y, b / y)
    }
    const vec = (to, v) => { if (v !== undefined) Array.isArray(v) ? to.fromArray(v) : to.setScalar(v) }
    const num = (to, v) => { if (v !== undefined) to.value = v }
    const g = next.grade ?? {}
    vec(u.lift.value, g.lift)
    vec(u.gain.value, g.gain)
    if (g.gamma !== undefined) { vec(u.invGamma.value, g.gamma); const i = u.invGamma.value; i.set(1 / i.x, 1 / i.y, 1 / i.z) }
    num(u.saturation, g.saturation)
    num(u.grain, next.grain)
    num(u.vignette, next.vignette)
    num(ao.uniforms.intensity, next.ao?.intensity)
    num(ao.uniforms.radius, next.ao?.radius)
    num(u.strength, next.bloom?.strength)
    num(threshold, next.bloom?.threshold)
    if (next.dof !== undefined) dof = next.dof && { focus: 3, aperture: 1, ...dof, ...next.dof }
  }

  function dispose() {
    for (const t of targets?.outer ?? []) t.dispose()
    for (const set of inners.values()) for (const t of set.all) t.dispose()
    inners.clear()
    targets = null
  }
  function make(all, w, h, extra) {
    const t = new THREE.WebGLRenderTarget(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)),
      { type: THREE.HalfFloatType, depthBuffer: false, ...extra })
    all.push(t)
    return t
  }
  // The scene and its AO render at rw x rh (smaller with a frame), everything after at w x h. When the automatic
  // size steps, only the former change, and a size seen before is taken up again without a new buffer.
  function build(w, h, rw, rh) {
    const fresh = !targets || targets.w !== w || targets.h !== h
    if (fresh) {
      dispose()
      const outer = [], target = d => make(outer, w / d, h / d)
      targets = { w, h, outer, dof: target(2), burn: target(4), burn2: target(4), mips: Array.from({ length: LEVELS }, (_, i) => target(2 ** (i + 1))) }
      burnAge = 9
    }
    const key = rw + 'x' + rh
    let set = inners.get(key)
    if (!set) {
      if (inners.size >= 3) { // the oldest goes
        const [old, gone] = inners.entries().next().value
        for (const t of gone.all) t.dispose()
        inners.delete(old)
      }
      const all = [], inner = (d, extra) => make(all, rw / d, rh / d, extra)
      set = { all, hdr: inner(1, { depthBuffer: true, samples, depthTexture: new THREE.DepthTexture(rw, rh) }), ao: inner(2), ao2: inner(2) }
      inners.set(key, set)
    }
    Object.assign(targets, { rw, rh, hdr: set.hdr, ao: set.ao, ao2: set.ao2 })
    if (fresh) pass(burnPass, targets.burn) // compile now, so the first shot does not hitch
  }
  function pass(material, to) {
    quad.material = material
    renderer.setRenderTarget(to)
    renderer.render(quad, eye)
  }

  function render(scene, camera, overlay, overlayCamera, dt = 1 / 60) {
    renderer.getDrawingBufferSize(size)
    const inside = frame ? frame.begin(scene, camera, size.x, size.y) : { width: size.x, height: size.y }
    if (!targets || targets.w !== size.x || targets.h !== size.y || targets.rw !== inside.width || targets.rh !== inside.height)
      build(size.x, size.y, inside.width, inside.height)
    const t = targets
    // t.hdr still holds the last frame: keep a small copy so the burn can subtract it
    const fresh = pending > 0 && burnAge > .1
    if (fresh) {
      down.uniforms.tMap.value = t.hdr.texture
      down.uniforms.texel.value.set(1 / t.rw, 1 / t.rh)
      down.uniforms.threshold.value = 0
      pass(down, t.burn2)
    }
    renderer.setRenderTarget(t.hdr)
    renderer.clear()
    renderer.render(scene, camera)

    const p = camera.projectionMatrix.elements
    shared.lensProj.value.set(p[0], p[5])
    shared.clip.value.set(camera.near, camera.far)
    shared.tDepth.value = t.hdr.depthTexture
    if (effects) {
      ao.uniforms.texel.value.set(1 / t.rw, 1 / t.rh)
      pass(ao, t.ao)
      blur.uniforms.tMap.value = t.ao.texture
      blur.uniforms.dir.value.set(1 / t.ao.width, 0)
      pass(blur, t.ao2)
      blur.uniforms.tMap.value = t.ao2.texture
      blur.uniforms.dir.value.set(0, 1 / t.ao.height)
      pass(blur, t.ao)
    }
    // with a frame: AO, the overlay and anti-aliasing happen in here; `color` is the full-size result
    const color = frame ? frame.resolve(t.hdr, { ao: effects ? t.ao.texture : null, overlay, overlayCamera }) : t.hdr
    if (dof) { // blur a prefiltered half-size copy so small lamps make discs, not dots
      down.uniforms.tMap.value = color.texture
      down.uniforms.texel.value.set(1 / t.w, 1 / t.h)
      down.uniforms.threshold.value = 0
      pass(down, t.mips[0])
      dofPass.uniforms.tMap.value = t.mips[0].texture
      dofPass.uniforms.focus.value = dof.focus
      dofPass.uniforms.aperture.value = dof.aperture
      dofPass.uniforms.aspect.value = t.w / t.h
      pass(dofPass, t.dof)
    }
    if (fresh) { // world only: hands are not burned into the eye
      burnPass.uniforms.tMap.value = t.hdr.texture
      burnPass.uniforms.tPrev.value = t.burn2.texture
      pass(burnPass, t.burn)
      soften.uniforms.tMap.value = t.burn.texture
      soften.uniforms.texel.value.set(1.4 / t.burn.width, 1.4 / t.burn.height)
      pass(soften, t.burn2)
      burnStrength = pending
      burnAge = 0
    } else burnAge += Math.min(dt, .05)
    pending = 0

    if (overlay && !frame) {
      renderer.setRenderTarget(t.hdr)
      renderer.clearDepth()
      renderer.render(overlay, overlayCamera)
    }

    if (effects) {
      let source = color
      for (const mip of t.mips) {
        down.uniforms.tMap.value = source.texture
        down.uniforms.texel.value.set(1 / source.width, 1 / source.height)
        down.uniforms.threshold.value = source === color ? threshold.value : 0
        pass(down, mip)
        source = mip
      }
      for (let i = LEVELS - 1; i > 0; i--) {
        up.uniforms.tMap.value = t.mips[i].texture
        up.uniforms.texel.value.set(1 / t.mips[i].width, 1 / t.mips[i].height)
        pass(up, t.mips[i - 1])
      }
    }

    u.tMap.value = color.texture
    u.tBloom.value = t.mips[0].texture
    u.tAO.value = t.ao.texture
    u.tDof.value = t.dof.texture
    u.tBurn.value = t.burn2.texture
    u.useBloom.value = effects ? 1 : 0
    u.useAO.value = effects && !frame ? 1 : 0
    u.useDof.value = dof ? 1 : 0
    u.hasOverlay.value = overlay && !frame && (effects || dof) ? 1 : 0
    time = (time + 1) % 97
    u.seed.value = time * 1.618
    u.age.value = burnAge
    // ramps in just after the flash, so the flash frame itself is not doubled
    u.burn.value = burnAge < .95 ? burnStrength * THREE.MathUtils.smoothstep(burnAge, 0, .09) *
      Math.exp(-burnAge * 2.4) * (1 - THREE.MathUtils.smoothstep(burnAge, .65, .95)) : 0
    pass(final, null)
  }

  set({ balance: [.92, 1.2, 1.5], ...options })
  return {
    set, render, dispose() { dispose(); frame?.dispose(); geometry.dispose(); for (const m of materials) m.dispose() },
    use(next) { frame?.dispose(); frame = next; dispose() },
    // A tiny target the driver cannot tell from the one the scene is drawn into: what is built for one serves the
    // other. The number of samples and both formats count, or every material is built a second time in play.
    double: () => new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples, depthTexture: new THREE.DepthTexture(8, 8) }),
    sharpen(amount) { u.sharpen.value = amount },
    imprint(strength) { if (strength > 0) pending = Math.min(1, strength) },
    setQuality(quality) {
      effects = quality !== 'low'
      const next = quality === 'high' ? 4 : 2
      if (next !== samples) { samples = next; dispose() }
    }
  }
}
