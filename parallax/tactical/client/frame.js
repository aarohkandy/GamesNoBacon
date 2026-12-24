// Copy of kit/frame.js.
// frame.js: temporal anti-aliasing + upscaling + sharpening + dynamic resolution (three r187, WebGL2).
// With kit/lens.js:  lens.use(createFrame(renderer))  and nothing else. Keep renderer.autoClear=false, antialias:false.
// createFrame(renderer, {scale:'auto'|0.5..1, target:12 (ms), sharpness:0..1, fx:true, bias:-.5 texture mip bias})
// Call it before materials compile: the bias (sharper textures under jitter) is written into three's shader chunks.
// Own post chain:  const {width,height} = frame.begin(scene, camera, outW, outH)  // jitters; hides additive fx
//   render scene into your width x height target (needs a depthTexture; MSAA samples are fine)
//   const out = frame.resolve(target, {ao, overlay, overlayCamera})  // out: outW x outH linear HDR render target
// Motion vectors: camera, every SkinnedMesh and every mesh whose matrix moved. Cuts and set changes reset history.
// Warm-up renders of another view: set camera.userData.still = true. Force an effect after the resolve with
// object.userData.frameFx = true (additive Sprite/Points/ShaderMaterial go there by themselves). frame.reset(), dispose().
import * as THREE from 'three'
import { midGamma } from './tones.js'

const FX_LAYER = 30
const LEVELS = [.6, .67, .75, .85, 1]
const VERT = 'varying vec2 vUv;\nvoid main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}'
const TOOLS = `varying vec2 vUv;
float max3(vec3 c){return max(c.r,max(c.g,c.b));}
vec3 squash(vec3 c){return c/(1.+max3(c));}
vec3 expand(vec3 c){return c/max(1.-max3(c),1e-3);}
`

const RESOLVE = TOOLS + `uniform sampler2D tColor, tDepth, tVel, tHist, tAO;
uniform vec2 inSize, outSize, jitter, clip;
uniform mat4 reproj;          // previous unjittered viewProj * inverse(current)
uniform float blend, useAO, show;
vec3 ycc(vec3 c){return vec3(dot(c,vec3(.25,.5,.25)),.5*(c.r-c.b),dot(c,vec3(-.25,.5,-.25)));}
vec3 rgb(vec3 y){return vec3(y.x+y.y-y.z,y.x+y.z,y.x-y.y-y.z);}
float linear(float d){return clip.x*clip.y/(clip.y-d*(clip.y-clip.x));}
vec3 history(vec2 uv){ // 5-tap Catmull-Rom: resampling without the blur of bilinear
  vec2 p=uv*outSize, c=floor(p-.5)+.5, f=p-c;
  vec2 w0=f*(-.5+f*(1.-.5*f)), w1=1.+f*f*(-2.5+1.5*f), w2=f*(.5+f*(2.-1.5*f)), w3=f*f*(-.5+.5*f);
  vec2 w12=w1+w2, a=(c-1.)/outSize, b=(c+2.)/outSize, m=(c+w2/w12)/outSize;
  float k0=w12.x*w0.y, k1=w0.x*w12.y, k2=w12.x*w12.y, k3=w3.x*w12.y, k4=w12.x*w3.y;
  vec3 s=textureLod(tHist,vec2(m.x,a.y),0.).rgb*k0+textureLod(tHist,vec2(a.x,m.y),0.).rgb*k1
    +textureLod(tHist,m,0.).rgb*k2+textureLod(tHist,vec2(b.x,m.y),0.).rgb*k3+textureLod(tHist,vec2(m.x,b.y),0.).rgb*k4;
  return max(s/(k0+k1+k2+k3+k4),0.);
}
void main(){
  vec2 pos=vUv*inSize+jitter;  // where this output pixel landed in the jittered render
  ivec2 centre=ivec2(floor(pos)), last=ivec2(inSize)-1, near=centre;
  vec2 grow=outSize/inSize;
  vec3 sum=vec3(0.), m1=vec3(0.), m2=vec3(0.), lo=vec3(1e3), hi=vec3(-1e3);
  float total=0., best=0., closest=1.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    ivec2 k=clamp(centre+ivec2(x,y),ivec2(0),last);
    vec3 c=texelFetch(tColor,k,0).rgb;
    if(any(isnan(c))||any(isinf(c))) c=vec3(0.);
    vec3 s=ycc(squash(max(c,0.)));
    vec2 d=vec2(k)+.5-pos;
    vec2 o=d*grow;
    float w=exp(-2.3*dot(o,o))+1e-5;            // reconstruction, in output pixels: a near sample wins outright
    best=max(best,exp(-1.6*dot(o,o)));          // how close a real sample came to this output pixel
    sum+=s*w; total+=w; m1+=s; m2+=s*s; lo=min(lo,s); hi=max(hi,s);
    float z=texelFetch(tDepth,k,0).x;
    if(z<closest){closest=z; near=k;}
  }
  vec3 now=sum/total;
  if(useAO>0.){
    vec3 lin=expand(rgb(now));
    float ao=mix(textureLod(tAO,pos/inSize,0.).x,1.,smoothstep(1.2,4.,dot(lin,vec3(.2126,.7152,.0722))));
    vec3 k=ycc(squash(lin*ao));
    float ratio=k.x/max(now.x,1e-4); now=k; m1*=ratio; m2*=ratio*ratio; lo*=ratio; hi*=ratio;
  }
  // motion: the closest surface in the 3x3 leads, so edges travel with the thing in front
  vec4 vel=texelFetch(tVel,near,0);
  float moving=step(.5,vel.a);
  vec2 ndc=vUv*2.-1.;
  vec4 was=reproj*vec4(ndc,closest*2.-1.,1.);
  vec2 prev=vUv-(moving>0.?vel.xy:(ndc-was.xy/was.w)*.5);
  float z=linear(closest), expected=moving>0.?vel.z:z*was.w;
  float speed=length((vUv-prev)*outSize);
  float a=blend*mix(.35,1.,best);
  a=max(a,blend<.11?0.:blend);
  vec3 out3=now;
  if(blend<1.&&all(greaterThan(prev,vec2(0.)))&&all(lessThan(prev,vec2(1.)))){
    vec3 old=ycc(squash(history(prev)));
    float mark=textureLod(tHist,prev,0.).a;       // view depth, negative on moving things
    vec3 mu=m1/9., sigma=sqrt(max(m2/9.-mu*mu,0.));
    float gamma=mix(1.3,.85,clamp(speed*.4+moving,0.,1.));
    vec3 bmin=max(lo,mu-gamma*sigma), bmax=min(hi,mu+gamma*sigma);
    bmin=min(bmin,now); bmax=max(bmax,now);
    vec3 mid=(bmax+bmin)*.5, half3=(bmax-bmin)*.5+1e-4, off=old-mid;
    vec3 unit=abs(off/half3); float over=max(unit.x,max(unit.y,unit.z));
    if(over>1.) old=mid+off/over;
    // something that was in front has moved away: drop what it left behind
    bool gone=(mark<0.&&moving<.5) || (speed>.6&&abs(mark)<expected*.9-.05);
    if(gone) a=max(a,.65);
    a=max(a,clamp(speed*.012,0.,.12));
    out3=mix(old,now,a);
  }
  gl_FragColor=vec4(expand(rgb(out3)),moving>0.?-z:z);
  if(show>0.) gl_FragColor.rgb=vec3(moving*.5, a, length((vUv-prev)*outSize)*.1);
}`

// contrast-adaptive sharpen (the RCAS filter of FSR1) in a squashed range, then depth and first-person layer
const OUTPUT = TOOLS + `uniform sampler2D tMap, tDepth, tOver;
uniform vec2 texel, jitter, inSize, mid; // mid: middle grey of the screen in this light, gamma below it
uniform float sharpness, useOver;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  vec3 e=squash(texelFetch(tMap,p,0).rgb);
  vec3 b=squash(textureLod(tMap,vUv+vec2(0.,-texel.y),0.).rgb), h=squash(textureLod(tMap,vUv+vec2(0.,texel.y),0.).rgb);
  vec3 d=squash(textureLod(tMap,vUv+vec2(-texel.x,0.),0.).rgb), f=squash(textureLod(tMap,vUv+vec2(texel.x,0.),0.).rgb);
  vec3 mn=min(min(b,d),min(f,h)), mx=max(max(b,d),max(f,h));
  vec3 low=min(mn,e)/(4.*mx+1e-4), high=(1.-max(mx,e))/(4.*mn-4.-1e-4);
  float lobe=max(-.1875,min(max3(max(-low,high)),0.))*sharpness;
  vec3 c=expand((lobe*(b+d+f+h)+e)/(4.*lobe+1.));
  if(mid.y>1.){ float l=dot(c,vec3(.2126,.7152,.0722)); if(l<mid.x) c*=pow(max(l,1e-5)/mid.x,1./mid.y-1.); } // black stays black
  if(useOver>0.){ vec4 o=texture(tOver,vUv); c=c*(1.-clamp(o.a,0.,1.))+o.rgb; }
  gl_FragColor=vec4(c,1.);
  gl_FragDepth=texelFetch(tDepth,clamp(ivec2(vUv*inSize+jitter),ivec2(0),ivec2(inSize)-1),0).x;
}`

const MOTION_VERT = `#include <common>
#include <skinning_pars_vertex>
#include <morphtarget_pars_vertex>
uniform mat4 nowVP, wasVP, wasModel;
#ifdef USE_SKINNING
uniform highp sampler2D wasBones;
mat4 wasBone(const in float i){
  int w=textureSize(wasBones,0).x, j=int(i)*4, x=j%w, y=j/w;
  return mat4(texelFetch(wasBones,ivec2(x,y),0),texelFetch(wasBones,ivec2(x+1,y),0),
    texelFetch(wasBones,ivec2(x+2,y),0),texelFetch(wasBones,ivec2(x+3,y),0));
}
#endif
varying vec4 vNow, vWas; varying float vZ;
void main(){
  #include <skinbase_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  vec3 before=transformed;
  #ifdef USE_SKINNING
  vec4 rest=bindMatrix*vec4(before,1.);
  before=(bindMatrixInverse*(wasBone(skinIndex.x)*rest*skinWeight.x+wasBone(skinIndex.y)*rest*skinWeight.y
    +wasBone(skinIndex.z)*rest*skinWeight.z+wasBone(skinIndex.w)*rest*skinWeight.w)).xyz;
  #endif
  #include <skinning_vertex>
  vNow=nowVP*modelMatrix*vec4(transformed,1.);
  vWas=wasVP*wasModel*vec4(before,1.);
  vec4 mv=modelViewMatrix*vec4(transformed,1.);
  vZ=-mv.z;
  gl_Position=projectionMatrix*mv;
}`
// written only where this mesh is the surface the scene actually shows (handles alpha cut-outs and anything in front)
const MOTION_FRAG = `uniform sampler2D tDepth; uniform vec2 clip;
varying vec4 vNow, vWas; varying float vZ;
void main(){
  float d=texelFetch(tDepth,ivec2(gl_FragCoord.xy),0).x;
  float z=clip.x*clip.y/(clip.y-d*(clip.y-clip.x));
  if(abs(z-vZ)>.012+vZ*.006) discard;
  gl_FragColor=vec4((vNow.xy/vNow.w-vWas.xy/vWas.w)*.5,vWas.w,1.);
}`

const CHUNKS = ['map_fragment', 'normal_fragment_maps', 'roughnessmap_fragment']
const original = CHUNKS.map(n => THREE.ShaderChunk[n])
// lower render resolution picks blurrier mips; pull them back, the temporal filter removes the extra shimmer
function sharpTextures(bias) {
  CHUNKS.forEach((n, i) => {
    THREE.ShaderChunk[n] = !bias ? original[i]
      : original[i].replace(/texture2D\( (map|normalMap|roughnessMap), (\w+) \)/g, `texture2D( $1, $2, ${bias.toFixed(2)} )`)
  })
}
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b) } return r }
const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true }

export function createFrame(renderer, options = {}) {
  const opt = /** @type {any} */ ({ scale: 'auto', target: 12, sharpness: .75, fx: true, bias: -.5, ...options })
  sharpTextures(opt.bias)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const quad = new THREE.Mesh(geometry)
  quad.frustumCulled = false
  const eye = new THREE.Camera()
  const clip = new THREE.Vector2(), inSize = new THREE.Vector2(), outSize = new THREE.Vector2(), jitter = new THREE.Vector2()
  const nowVP = new THREE.Matrix4(), wasVP = new THREE.Matrix4(), reproj = new THREE.Matrix4(), inverse = new THREE.Matrix4()
  const tDepth = { value: null }, shared = { tDepth, clip: { value: clip }, nowVP: { value: nowVP }, wasVP: { value: wasVP } }
  const shader = (fragmentShader, uniforms, extra) => new THREE.ShaderMaterial({
    uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false,
    blending: THREE.NoBlending, ...extra
  })
  const value = v => ({ value: v })
  const resolveMat = shader(RESOLVE, {
    tColor: value(null), tDepth, tVel: value(null), tHist: value(null), tAO: value(null),
    inSize: value(inSize), outSize: value(outSize), jitter: value(jitter), clip: value(clip),
    reproj: value(reproj), blend: value(1), useAO: value(0), show: value(0)
  })
  const outputMat = shader(OUTPUT, {
    tMap: value(null), tDepth, tOver: value(null), texel: value(new THREE.Vector2()), jitter: value(jitter),
    inSize: value(inSize), sharpness: value(opt.sharpness), useOver: value(0), mid: value(new THREE.Vector2(1, 1))
  }, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth })

  const half = { type: THREE.HalfFloatType, depthBuffer: false }
  let history = null, out = null, velocity = null, over = null
  let index = 0, age = 0, lastScene = null, hidden = [], begun = null, still = false
  const jitterSaved = new THREE.Vector2(), lastPos = new THREE.Vector3(), lastQuat = new THREE.Quaternion()
  let lastFov = 0
  const clearColor = new THREE.Color()

  // ---- moving things -----------------------------------------------------
  const motion = new THREE.Scene()
  motion.matrixWorldAutoUpdate = false
  const proxies = new Map(), bones = new Map(), lists = new WeakMap()
  let tick = 0

  function survey(scene) {
    let list = lists.get(scene)
    if (list && tick - list.at < 30) return list
    list = { at: tick, meshes: [], fx: [], was: list?.was ?? new WeakMap() }
    scene.traverse(o => {
      const m = o.material
      const effect = o.userData.frameFx || (opt.fx && m && !o.isSkinnedMesh && (o.isSprite || o.isPoints || m.isShaderMaterial) &&
        m.transparent && m.blending === THREE.AdditiveBlending)
      if (effect) { o.layers.enable(FX_LAYER); list.fx.push(o) }
      else if (o.isMesh && !o.isInstancedMesh && !o.isBatchedMesh && m && !Array.isArray(m) && !(m.transparent && !m.depthWrite))
        list.meshes.push(o)
    })
    lists.set(scene, list)
    return list
  }

  function boneHistory(skeleton) {
    let b = bones.get(skeleton)
    if (!b && skeleton.boneTexture) {
      const { width, height } = skeleton.boneTexture.image
      const texture = new THREE.DataTexture(new Float32Array(skeleton.boneMatrices), width, height, THREE.RGBAFormat, THREE.FloatType)
      texture.needsUpdate = true
      bones.set(skeleton, b = { texture, at: tick })
    }
    return b
  }

  function proxyFor(source) {
    let p = proxies.get(source)
    if (p) return p
    const material = new THREE.ShaderMaterial({
      uniforms: { ...shared, wasModel: value(source.matrixWorld.clone()), wasBones: value(null) },
      vertexShader: MOTION_VERT, fragmentShader: MOTION_FRAG, side: source.material.side,
      depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending
    })
    if (source.isSkinnedMesh) {
      p = new THREE.SkinnedMesh(source.geometry, material)
      p.bind(source.skeleton, source.bindMatrix)
    } else p = new THREE.Mesh(source.geometry, material)
    p.matrixAutoUpdate = p.matrixWorldAutoUpdate = false
    p.frustumCulled = false
    p.morphTargetInfluences = source.morphTargetInfluences
    p.morphTargetDictionary = source.morphTargetDictionary
    proxies.set(source, p)
    motion.add(p)
    return p
  }

  // A still thing's motion shader is built the first time one of its kind moves, which is in front of the player
  // when a ring starts to turn. Three throwaway meshes, one a side, have all of them built on the first frame.
  const nothing = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3))
  let early = [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide].map(side => new THREE.Mesh(nothing, new THREE.MeshBasicMaterial({ side })))

  function drawMotion(scene, camera) {
    const list = survey(scene), used = []
    for (const p of motion.children) p.visible = false
    for (const o of early) proxyFor(o).visible = true
    early = []
    for (const o of list.meshes) {
      const world = o.matrixWorld.elements
      let was = list.was.get(o), moved = false
      if (!was) list.was.set(o, was = new Float32Array(world))
      else for (let i = 0; i < 16; i++) if (Math.abs(was[i] - world[i]) > 1e-5) { moved = true; break }
      // A body marked still (a sleeper, its pose frozen) is drawn here once, then treated like any thing that does not move.
      if ((o.isSkinnedMesh && !(o.userData.still && proxies.has(o)) || moved) && shown(o)) {
        const fresh = !proxies.has(o), p = proxyFor(o)
        p.visible = true
        p.matrixWorld.copy(o.matrixWorld)
        const u = p.material.uniforms
        u.wasModel.value.fromArray(was)
        if (o.isSkinnedMesh) {
          p.bindMatrixInverse.copy(o.bindMatrixInverse)
          const b = boneHistory(o.skeleton)
          if (!b) p.visible = false
          else { u.wasBones.value = b.texture; used.push([o.skeleton, b]) }
        }
        // attached skins: bone matrices are already in world space and bindMatrixInverse undoes the model matrix,
        // so last frame's pose is rebuilt with THIS frame's model matrix
        if (fresh || (o.isSkinnedMesh && o.bindMode === 'attached')) u.wasModel.value.copy(o.matrixWorld)
      }
      if (moved) was.set(world)
    }
    renderer.getClearColor(clearColor)
    const alpha = renderer.getClearAlpha()
    renderer.setRenderTarget(velocity)
    renderer.setClearColor(0, 0)
    renderer.clear(true, false, false)
    renderer.setClearColor(clearColor, alpha)
    if (motion.children.some(p => p.visible)) renderer.render(motion, camera)
    for (const [skeleton, b] of used) {
      if (b.at === tick) continue
      b.at = tick
      b.texture.image.data.set(skeleton.boneMatrices)
      b.texture.needsUpdate = true
    }
  }

  // ---- dynamic resolution ------------------------------------------------
  let level = opt.scale === 'auto' ? 2 : -1, scale = opt.scale === 'auto' ? LEVELS[2] : opt.scale
  let lastAt = 0, intervals = [], calm = 0, patience = 4, rose = false
  function pace() {
    const t = performance.now(), gap = t - lastAt
    lastAt = t
    if (level < 0 || gap > 200) return // fixed scale, or a tab switch / load hitch
    intervals.push(gap)
    if (intervals.length < 45) return
    intervals.sort((a, b) => a - b)
    const mid = intervals[22]
    intervals = []
    // a capped game shows 16.7 ms while it keeps up, so only a miss says "too slow"
    const limit = Math.max(opt.target * 1.12, 18.2)
    if (mid > limit && level > 0) {
      level--
      if (rose) patience = Math.min(64, patience * 2)
      rose = false; calm = 0
    } else if (mid < limit && ++calm >= patience && level < LEVELS.length - 2) { level++; rose = true; calm = 0 }
    scale = LEVELS[level]
  }

  // ---- public ------------------------------------------------------------
  function sizeTargets(w, h) {
    const rw = Math.max(1, Math.round(w * scale)), rh = Math.max(1, Math.round(h * scale))
    if (!out || outSize.x !== w || outSize.y !== h) {
      for (const t of history ?? []) t.dispose()
      out?.dispose(); over?.dispose(); over = null
      history = [new THREE.WebGLRenderTarget(w, h, half), new THREE.WebGLRenderTarget(w, h, half)]
      out = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType })
      outSize.set(w, h)
      age = 0
    }
    if (!velocity) velocity = new THREE.WebGLRenderTarget(rw, rh, { ...half, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
    else if (velocity.width !== rw || velocity.height !== rh) velocity.setSize(rw, rh)
    inSize.set(rw, rh)
  }

  function begin(scene, camera, w, h) {
    pace()
    tick++
    sizeTargets(w, h)
    still = !!camera.userData.still
    // enough phases that every output pixel gets a sample of its own
    const phases = Math.round(8 / (scale * scale))
    index = (index + 1) % phases
    jitter.set(halton(index + 1, 2) - .5, halton(index + 1, 3) - .5)
    const e = camera.projectionMatrix.elements
    jitterSaved.set(e[8], e[9])
    e[8] -= 2 * jitter.x / inSize.x
    e[9] -= 2 * jitter.y / inSize.y
    hidden = []
    if (opt.fx) for (const o of survey(scene).fx) if (o.visible) { o.visible = false; hidden.push(o) }
    begun = { scene, camera }
    return { width: inSize.x, height: inSize.y }
  }

  function pass(material, to) {
    quad.material = material
    renderer.setRenderTarget(to)
    renderer.render(quad, eye)
  }

  // In the hands' own layer, light may add colour but no cover: three's additive blending also adds to the
  // layer's alpha, and every glow then stands on a black square.
  function glowOnly(node) {
    const m = node.material
    if (m?.blending !== THREE.AdditiveBlending) return
    Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor })
  }

  function resolve(input, { ao = null, overlay = null, overlayCamera = null } = {}) {
    const { scene, camera } = begun
    const e = camera.projectionMatrix.elements
    const jx = e[8], jy = e[9]
    e[8] = jitterSaved.x; e[9] = jitterSaved.y
    nowVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    e[8] = jx; e[9] = jy

    // cuts, set changes and lens changes start over
    const cut = !still && (scene !== lastScene || lastPos.distanceTo(camera.position) > .6 ||
      lastQuat.angleTo(camera.quaternion) > .3 || Math.abs(lastFov - camera.fov) > 4)
    if (cut) { age = 0; wasVP.copy(nowVP) }
    reproj.multiplyMatrices(wasVP, inverse.copy(nowVP).invert())
    clip.set(camera.near, camera.far)
    tDepth.value = input.depthTexture
    drawMotion(scene, camera)

    const u = resolveMat.uniforms
    u.tColor.value = input.texture
    u.tVel.value = velocity.texture
    u.tHist.value = history[0].texture
    u.tAO.value = ao
    u.useAO.value = ao ? 1 : 0
    // a plain average over the first frames after a cut, then a steady window
    u.blend.value = still ? 1 : Math.max(.1, 1 / (age + 1))
    pass(resolveMat, history[1])

    let useOver = 0
    if (overlay) { // the weapon: its own multisampled layer, never in the history, so it cannot ghost
      over ??= new THREE.WebGLRenderTarget(outSize.x, outSize.y, { type: THREE.HalfFloatType, samples: 2 })
      renderer.getClearColor(clearColor)
      const alpha = renderer.getClearAlpha()
      renderer.setRenderTarget(over)
      renderer.setClearColor(0, 0)
      renderer.clear()
      renderer.setClearColor(clearColor, alpha)
      overlay.traverse(glowOnly)
      renderer.render(overlay, overlayCamera)
      useOver = 1
    }
    const o = outputMat.uniforms
    o.tMap.value = history[1].texture
    o.tOver.value = over?.texture ?? null
    o.useOver.value = useOver
    o.mid.value.set(.181 / renderer.toneMappingExposure, midGamma.value) // ACES shows .181 / exposure as middle grey
    o.texel.value.set(1 / outSize.x, 1 / outSize.y)
    pass(outputMat, out)

    e[8] = jitterSaved.x; e[9] = jitterSaved.y
    if (hidden.length) drawFx(scene, camera)

    if (!still) {
      history.reverse()
      wasVP.copy(nowVP)
      lastScene = scene
      lastPos.copy(camera.position)
      lastQuat.copy(camera.quaternion)
      lastFov = camera.fov
      age++
    }
    return out
  }

  // rain, halos and light shafts have no depth or motion to follow: draw them sharp over the resolved frame
  function drawFx(scene, camera) {
    for (const o of hidden) o.visible = true
    const mask = camera.layers.mask, background = scene.background, shadows = renderer.shadowMap.autoUpdate
    camera.layers.set(FX_LAYER)
    scene.background = null
    renderer.shadowMap.autoUpdate = false
    renderer.setRenderTarget(out)
    renderer.render(scene, camera)
    camera.layers.mask = mask
    scene.background = background
    renderer.shadowMap.autoUpdate = shadows
  }

  return {
    begin, resolve,
    get scale() { return scale },
    set sharpness(v) { outputMat.uniforms.sharpness.value = v },
    set debug(v) { resolveMat.uniforms.show.value = v ? 1 : 0 }, // red = object motion, green = history rejected, blue = speed
    setScale(v) {
      level = v === 'auto' ? 2 : -1
      scale = v === 'auto' ? LEVELS[2] : v
    },
    reset() { age = 0; lastScene = null },
    dispose() {
      for (const t of history ?? []) t.dispose()
      out?.dispose(); velocity?.dispose(); over?.dispose()
      history = out = velocity = over = null
      sharpTextures(0)
      geometry.dispose(); resolveMat.dispose(); outputMat.dispose()
      for (const p of proxies.values()) { p.material.dispose(); motion.remove(p) }
      for (const b of bones.values()) b.texture.dispose()
      proxies.clear(); bones.clear()
    }
  }
}
