import * as THREE from 'three'

// Render the city from below the horizontal street plane. A vertical flip in
// camera space restores handedness so all the normal backface rules still work.
// Width, height, drawings a second, and how many mip levels sharper to read: the wet street only ever
// reads it blurred, so medium draws 480 wide and takes the same blur from less far down the chain.
const sizes = { low: [320, 180, 12, 0], medium: [480, 270, 20, .415], high: [960, 540, 60, 0] }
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
    mirrorValid: { value: 0 },
    mirrorSharper: { value: 0 }
  }
  let active = false, next = -1, before = -1, delay = 0
  function setQuality(q) {
    const [width, height, fps, sharper] = sizes[q]
    uniforms.mirrorSharper.value = sharper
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
    return true
  }
  return { uniforms, render, setQuality, again: () => { before = next = -1 }, dispose: () => target.dispose() }
}

// All reflected radiance is sampled before the renderer's filmic transform.
// Puddles reflect a sharper image than the surrounding porous wet surface.
const wetInputs = /* glsl */ `
  varying vec3 vStreetPosition;
  varying vec4 vStreetMirror;
  uniform sampler2D streetGlass;
  uniform sampler2D streetGrain;
  uniform sampler2D streetGround;
  uniform float rainTime;
  uniform float mirrorValid;
  uniform float mirrorSharper;
  uniform float rainCoverage;
  uniform float flagStones;
  uniform float stoneCourse;
  uniform float settHeight;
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
  vec4 ground = texture2D(streetGround, roadXZ / 80. + .5);
  vec3 rainA = texture2D(streetGrain, roadXZ * .051).rgb;
  vec3 rainB = texture2D(streetGrain, roadXZ * .43 + vec2(.17,.47)).rgb;
  // The scan's occlusion marks the joints, so water and silt creep round each stone.
  float joint = 0.;
  #ifdef USE_AOMAP
    joint = 1. - smoothstep(.6, .8, texture2D(aoMap, vAoMapUv).r);
  #endif
  float outside = step(.5, rainCoverage);
  float dry = outside * smoothstep(.25, .72, ground.g + (rainB.r - .5) * .5);
  // Water finds the joints first: at a pool's edge the crowns of the setts stand out of it.
  float crown = 1. - joint;
  float high = crown - .7;
  #ifdef USE_AOMAP
    if (settHeight > .5) high = texture2D(aoMap, vAoMapUv).b - .55;
  #endif
  float level = ground.r - high * .12 + (rainB.r - .5) * .045;
  // A pool's edge is soft, and broken at the scale of a few setts; the image in it thins out towards there.
  level += (texture2D(streetGrain, roadXZ * 1.37).r - .5) * .05;
  float puddle = outside * smoothstep(.484, .532, level) * (1. - dry);
  float depth = smoothstep(.495, .6, level);
  #ifdef WX_OWN
    depth = puddle;
  #endif
  float wet = rainCoverage * (1. - dry * .93);
  float damp = smoothstep(.4, .5, ground.r) * wet;
  vec3 stone = diffuseColor.rgb;
  stone = mix(stone, vec3(dot(stone, vec3(.3, .55, .15))), mix(.3, .66, flagStones));
  // No two setts or patches the same tone.
  float tone = dot(stone, vec3(.3, .55, .15)) * mix(9.5, 6.5, flagStones);
  stone *= clamp(pow(max(tone, .01), .75), .5, 1.7);
  stone *= mix(.6, 1.34, rainA.r) * mix(.76, 1.22, smoothstep(.2, .8, rainB.g * .3 + rainB.r * .7));
  stone *= mix(1.08, .6, wet) * mix(1., .72, damp);
  stone = mix(stone, vec3(.06, .044, .03), outside * ground.b * (.15 + .85 * joint) * .85);
  stone *= mix(1., .26, puddle);
  stone *= mix(.3, 1., ground.a);
  diffuseColor.rgb = mix(diffuseColor.rgb * mix(.95, .6, wet), max(stone, vec3(.012)), outside);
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
  vec2 ripple = (dropRing(roadXZ * 1.52) + dropRing(roadXZ * 2.41 + 17.3)) * (1. - smoothstep(6.,18.,eyeRange));
  vec2 micro = vec2(0.);
  #ifdef USE_NORMALMAP_TANGENTSPACE
    micro = mapN.xy;
  #endif
  float glancing = 1. - clamp((cameraPosition.y - vStreetPosition.y) / max(.12,eyeRange), 0., 1.);
  float fresnelWet = pow(glancing, 4.);
  float seen = mirrorValid * inBounds * mix(.4, 1., ground.a);
  // Only standing water holds an image. Wet stone throws each light back as a
  // broken streak: every sett tips it its own way and the tail runs toward the eye.
  float sheen = seen * puddle * mix(.16, 1., depth) * min(.8, .34 + .66 * fresnelWet);
  float gloss = seen * (1. - puddle) * wet * (1. - joint * .85) * (.015 + .09 * fresnelWet) * mix(.2, 1.8, rainB.g);
  if (sheen > .001) {
    // Rain rings and a slow chop break the image up.
    vec2 chop = vec2(
      texture2D(streetGrain, roadXZ * .09 + rainTime * vec2(.021, .013)).r - texture2D(streetGrain, roadXZ * .17 - rainTime * vec2(.017, .026)).r,
      texture2D(streetGrain, roadXZ.yx * .11 - rainTime * vec2(.019, .011)).r - texture2D(streetGrain, roadXZ.yx * .19 + rainTime * vec2(.013, .023)).r);
    // Drawn out in length, as moving water draws a lamp or a tram towards the eye.
    vec2 at = uvReflect + ripple * .034 + chop * vec2(.022, .03);
    vec3 mirrored = textureLod(streetGlass, clamp(at, .001, .999), .8 - mirrorSharper).rgb * .34
      + textureLod(streetGlass, clamp(at + vec2(chop.x * .02, -.028), .001, .999), 1.3 - mirrorSharper).rgb * .24
      + textureLod(streetGlass, clamp(at + vec2(-chop.y * .016, .028), .001, .999), 1.3 - mirrorSharper).rgb * .24
      + textureLod(streetGlass, clamp(at + vec2(chop.x * .03, -.064), .001, .999), 2. - mirrorSharper).rgb * .18;
    // Black water over dark stone gives back less than it gets, and less colour.
    mirrored = mix(vec3(dot(mirrored, vec3(.3, .55, .15))), mirrored, .78) * .82;
    outgoingLight = outgoingLight * (1. - sheen * .7) + mirrored * sheen;
  }
  if (gloss > .001) {
    vec2 st = uvReflect + micro * vec2(.05, .14);
    vec3 streak = textureLod(streetGlass, clamp(st - vec2(0., .035), .001, .999), 2.3 - mirrorSharper).rgb * .9
      + textureLod(streetGlass, clamp(st, .001, .999), 1.8 - mirrorSharper).rgb * 1.3
      + textureLod(streetGlass, clamp(st + vec2(0., .055), .001, .999), 2.8 - mirrorSharper).rgb * .8;
    outgoingLight += streak / 3. * gloss;
  }
  outgoingLight += vec3(.17,.22,.27) * dot(ripple, ripple) * puddle;
`

export function weatherSurface(material, inputs, coverage, flags = false, checker = false) {
  material.customProgramCacheKey = () => 'blackwater-street-r4'
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, inputs, {
      rainCoverage: { value: coverage }, flagStones: { value: Number(flags) },
      stoneCourse: { value: Number(checker) },
      settHeight: { value: material.aoMap?.userData.heightInBlue ? 1 : 0 }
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
        // Dry stone is chalky, wet sett crowns are smooth, the water itself is glass.
        float indoorRough = mix(clamp(roughnessFactor, .32, .83), .12, rainCoverage * .6);
        // Wet stone off the puddles: each sett its own small highlight, no mirror.
        float streetRough = mix(.9, mix(clamp(roughnessFactor * .78, .36, .62), .5, joint), wet);
        roughnessFactor = mix(mix(indoorRough, streetRough, outside), .1, puddle);
      `)
      .replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        normal = normalize(mix(normal, nonPerturbedNormal, puddle));
      `)
      .replace('#include <opaque_fragment>', wetReflection + '\n#include <opaque_fragment>')
  }
  return material
}
