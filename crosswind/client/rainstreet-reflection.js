import * as THREE from 'three'

// Render the city from below the horizontal street plane. A vertical flip in
// camera space restores handedness so all the normal backface rules still work.
const sizes = { low: [320, 180, 12], medium: [640, 360, 30], high: [960, 540, 60] }
const groundFlip = new THREE.Matrix4().makeScale(1, -1, 1)
const clip = new THREE.Vector4()
const corner = new THREE.Vector4()
const transpose = new THREE.Matrix4()

export function mirrorCamera(source, mirror, projector) {
  mirror.near = source.near
  mirror.far = source.far
  mirror.aspect = source.aspect
  mirror.fov = source.fov
  mirror.matrixAutoUpdate = false
  mirror.matrix.multiplyMatrices(groundFlip, source.matrixWorld).multiply(groundFlip)
  mirror.matrix.decompose(mirror.position, mirror.quaternion, mirror.scale)
  mirror.updateMatrixWorld(true)
  mirror.projectionMatrix.copy(source.projectionMatrix)
  projector.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)

  // Replace the near plane with the road. Without this, cellar geometry
  // and the lower halves of the backdrop would float over their reflections.
  const m = mirror.projectionMatrix.elements
  clip.set(0, 1, 0, -.005).applyMatrix4(transpose.copy(mirror.matrixWorld).transpose())
  corner.set(clip.x < 0 ? -1 : 1, clip.y < 0 ? -1 : 1, 1, 1)
    .applyMatrix4(source.projectionMatrixInverse)
  const extent = clip.dot(corner)
  if (extent < .00001) return false
  clip.multiplyScalar(2 / extent)
  m[2] = clip.x - m[3]
  m[6] = clip.y - m[7]
  m[10] = clip.z - m[11]
  m[14] = clip.w - m[15]
  mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert()
  return true
}

export function streetMirror(group, quality) {
  const mirror = new THREE.PerspectiveCamera()
  mirror.name = 'Blackwater reflected view'
  mirror.layers.set(0)
  const projector = new THREE.Matrix4()
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: true,
    samples: 0
  })
  target.texture.name = 'Blackwater reflected radiance'
  const uniforms = {
    streetGlass: { value: target.texture },
    streetProjector: { value: projector },
    rainTime: { value: 0 },
    mirrorValid: { value: 0 }
  }
  let active = false, next = -1, before = -1, delay = 0
  function setQuality(q) {
    const [width, height, fps] = sizes[q]
    target.setSize(width, height)
    delay = 1 / fps
    uniforms.mirrorValid.value = 0
    next = -1
  }
  setQuality(quality)
  function render(renderer, scene, camera) {
    const t = uniforms.rainTime.value
    if (active || camera === mirror || !camera.isPerspectiveCamera || camera.userData.probe ||
        camera.parent?.isCubeCamera || camera.parent?.type === 'CubeCamera' || camera.position.y <= .08 ||
        t === before || t < next - .001) return
    before = t
    if (!mirrorCamera(camera, mirror, projector)) {
      uniforms.mirrorValid.value = 0
      return
    }
    active = true
    const saved = {
      target: renderer.getRenderTarget(), face: renderer.getActiveCubeFace(),
      level: renderer.getActiveMipmapLevel(), xr: renderer.xr.enabled,
      shadows: renderer.shadowMap.autoUpdate, update: renderer.shadowMap.needsUpdate,
      visible: group.visible
    }
    try {
      group.visible = false
      renderer.xr.enabled = false
      renderer.shadowMap.autoUpdate = false
      renderer.shadowMap.needsUpdate = false
      renderer.setRenderTarget(target)
      renderer.state.buffers.depth.setMask(true)
      if (!renderer.autoClear) renderer.clear()
      renderer.render(scene, mirror)
      uniforms.mirrorValid.value = 1
      next = t + delay
    } finally {
      renderer.setRenderTarget(saved.target, saved.face, saved.level)
      renderer.xr.enabled = saved.xr
      renderer.shadowMap.autoUpdate = saved.shadows
      renderer.shadowMap.needsUpdate = saved.update
      group.visible = saved.visible
      active = false
    }
  }
  return { uniforms, render, setQuality, dispose: () => target.dispose() }
}

// All reflected radiance is sampled before the renderer's filmic transform.
// Puddles reflect a sharper image than the surrounding porous wet surface.
const wetInputs = /* glsl */ `
  varying vec3 vStreetPosition;
  varying vec4 vStreetMirror;
  uniform sampler2D streetGlass;
  uniform sampler2D streetGrain;
  uniform sampler2D streetCavity;
  uniform sampler2D streetPaint;
  uniform float rainTime;
  uniform float mirrorValid;
  uniform float rainCoverage;
  uniform float roadPaint;
  uniform float stoneCourse;
  vec2 dropRing(vec2 p) {
    vec2 cell = floor(p);
    vec3 scatter = texture2D(streetGrain, (cell + .5) / 256.0).rgb;
    float life = fract(scatter.z + rainTime * (1.15 + scatter.x * .66));
    vec2 d = fract(p) - .5 - .33 * (scatter.xy - .5);
    float r = length(d);
    float ring = r - .24 * life;
    float crest = sin(ring * 140.) * (1. - smoothstep(.0, .054, abs(ring)));
    return d / max(r, .001) * crest * (1. - life) * smoothstep(.0, .08, life);
  }
`

const waterMask = /* glsl */ `
  vec2 roadXZ = vStreetPosition.xz;
  vec2 cityUV = vec2(roadXZ.x, -roadXZ.y) / 80. + .5;
  vec4 wearMap = texture2D(streetPaint, cityUV);
  float cavity = texture2D(streetCavity, cityUV).r;
  vec3 rainA = texture2D(streetGrain, roadXZ * .051).rgb;
  vec3 rainB = texture2D(streetGrain, roadXZ * .139 + vec2(.17,.47)).rgb;
  float roadDepth = rainA.r * .64 + rainB.r * .27 + rainB.g * .09;
  float tramWear = 1. - smoothstep(.08, .39, abs(abs(roadXZ.x) - .72));
  float wheelWear = 1. - smoothstep(.02, .26, abs(abs(roadXZ.x) - 3.38));
  float catchment = 1. - smoothstep(.15, .88, abs(abs(roadXZ.x) - 6.32));
  float pooling = smoothstep(.427, .583, roadDepth + roadPaint * (catchment * .12 - (tramWear + wheelWear) * .055));
  float slick = rainCoverage * (.24 + .76 * pooling);
  vec3 flatBase = diffuseColor.rgb;
  diffuseColor.rgb *= mix(.95,.53,slick) * mix(.77,1.12,rainA.r);
  float paintOpacity = wearMap.a * smoothstep(.08,.52,rainB.g * .42 + rainA.b * .4 + flatBase.r * 1.8);
  diffuseColor.rgb = mix(diffuseColor.rgb, wearMap.rgb, paintOpacity);
  diffuseColor.rgb *= mix(.28, 1., cavity);
  if (stoneCourse > .5) {
    vec2 tiles = roadXZ * vec2(1.19, 1.19);
    vec2 fee = abs(fract(tiles + .5) - .5);
    vec2 seam = smoothstep(vec2(.0), max(fwidth(tiles), vec2(.005)), fee);
    float edge = (1. - seam.x * seam.y) * (1. - smoothstep(.011,.065,max(fwidth(tiles).x, fwidth(tiles).y)));
    float check = mod(floor(tiles.x) + floor(tiles.y), 2.);
    diffuseColor.rgb *= mix(vec3(.325,.36,.4), vec3(1.), check) * (1. - edge * .72);
  }
`

const wetReflection = /* glsl */ `
  float eyeRange = distance(cameraPosition, vStreetPosition);
  vec2 uvReflect = vStreetMirror.xy / max(.001, vStreetMirror.w) * .5 + .5;
  float inBounds = smoothstep(0., .026, min(min(uvReflect.x, 1.-uvReflect.x), min(uvReflect.y, 1.-uvReflect.y)));
  vec2 ripple = dropRing(roadXZ * 1.52) * (1. - smoothstep(4.,13.,eyeRange));
  vec2 micro = vec2(rainA.g, rainB.g) - .5;
  #ifdef USE_NORMALMAP_TANGENTSPACE
    micro += mapN.xy * .77;
  #endif
  vec2 shift = (micro * mix(.046, .007, pooling) + ripple * .012) * vec2(.65, 1.);
  vec2 waterUV = clamp(uvReflect + shift, vec2(.001), vec2(.999));
  float lod = mix(2.6, .18, pooling) + (1. - rainCoverage) * 1.1;
  vec3 reflection = textureLod(streetGlass, waterUV, lod).rgb;
  float glancing = 1. - clamp((cameraPosition.y - vStreetPosition.y) / max(.12,eyeRange), 0., 1.);
  float fresnelWet = .072 + .71 * pow(glancing, 3.4);
  float visibilityWet = mirrorValid * inBounds * mix(.43, 1., cavity) * rainCoverage;
  float sheen = visibilityWet * mix(.11, .95, pooling) * fresnelWet;
  outgoingLight = outgoingLight * (1. - sheen * .6) + reflection * sheen;
  outgoingLight += vec3(.052,.070,.085) * dot(ripple, ripple) * slick;
`

export function weatherSurface(material, inputs, coverage, asphalt = false, checker = false) {
  material.customProgramCacheKey = () => 'blackwater-street-r3'
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, inputs, {
      rainCoverage: { value: coverage }, roadPaint: { value: Number(asphalt) },
      stoneCourse: { value: Number(checker) }
    })
    shader.vertexShader = `
      varying vec3 vStreetPosition;
      varying vec4 vStreetMirror;
      uniform mat4 streetProjector;
    ` + shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      vStreetPosition = (modelMatrix * vec4(transformed, 1.)).xyz;
      vStreetMirror = streetProjector * vec4(vStreetPosition.x, 0., vStreetPosition.z, 1.);
    `)
    shader.fragmentShader = wetInputs + shader.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + waterMask)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(clamp(roughnessFactor,.32,.83), .095 + rainB.g * .065, slick);
      `)
      .replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        normal = normalize(mix(normal, nonPerturbedNormal, slick * .83));
      `)
      .replace('#include <opaque_fragment>', wetReflection + '\n#include <opaque_fragment>')
  }
  return material
}
