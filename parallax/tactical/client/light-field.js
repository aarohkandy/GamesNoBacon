import * as THREE from 'three'

const { clamp, lerp } = THREE.MathUtils

// Samples are centred in a voxel and stored in horizontal x,z slices. Keep
// the CPU path (wrist instruments, foot shadows) aligned to the texture
// sampler, including its half-texel offset and clamped boundary cells.
export function lightField({ data, size, layers, height, span, width=size, left=0 }) {
  const texture = new THREE.Data3DTexture(data, width, size, layers)
  texture.name = 'Sky and practical irradiance'
  texture.minFilter = texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  const scale = new THREE.Vector3(size / (width * span), 1 / span, 1 / height)
  const offset = (size * .5 + left) / width
  const step = width * size * 4

  function sample(point, channel = 0) {
    const u = clamp((point.x / span + .5) * size + left - .5, 0, width - 1)
    const v = clamp((point.z / span + .5) * size - .5, 0, size - 1)
    const w = clamp(point.y / height * layers - .5, 0, layers - 1)
    const i = Math.min(width - 2, Math.floor(u))
    const j = Math.min(size - 2, Math.floor(v))
    const k = Math.min(layers - 2, Math.floor(w))
    const at = (i + j * width) * 4 + k * step + channel
    const plane = a => lerp(
      lerp(data[a], data[a + 4], u - i),
      lerp(data[a + width * 4], data[a + width * 4 + 4], u - i), v - j)
    const value = lerp(plane(at), plane(at + step), w - k) / 255
    return lerp(value, channel === 0 ? 1 : 0, THREE.MathUtils.smoothstep(point.y / height, .94, 1.06))
  }
  return { texture, scale, offset, sample }
}

// World meshes and the separate hand lens are rendered in different spaces.
// For the hands, apply the live eye transform *after* skinning, so each
// knuckle can pass a lit doorway while the other arm is still in shadow.
const position = 'varying vec3 shelterPosition;\n'
const header = position + /* glsl */ `
  uniform highp sampler3D shelterMap;
  uniform vec3 shelterScale;
  uniform float shelterOffset;
  vec4 readLightField(vec3 p) {
    vec3 coord = p.xzy * shelterScale + vec3(shelterOffset, .5, 0.);
    vec4 value = texture(shelterMap, coord);
    return mix(value, vec4(1.,0.,0.,0.), smoothstep(.94,1.06,coord.z));
  }
`
const direct = THREE.ShaderChunk.lights_fragment_begin.replace(
  'getDirectionalLightInfo( directionalLight, directLight );',
  '$&\n directLight.color *= sky * sky;')
const indirect = /* glsl */ `
  #include <lights_fragment_end>
  float upLight = max(0., surface.y);
  float spill = max(max(localLight.r,localLight.g),localLight.b);
  reflectedLight.indirectDiffuse *= sky;
  reflectedLight.indirectSpecular *= sky * sky + (1. - sky) * (.022 + .064 * upLight + .65 * spill);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * localLight * (.53 + .96 * upLight);
  totalEmissiveRadiance *= .37 + .63 * sky;
`
const finish = /* glsl */ `
  // Keep traces of the actual environment in wet areas and on coated gear.
  // The pre-existing deck reflection and operator rim run after lighting.
  outgoingLight = mix(totalDiffuse + totalSpecular + totalEmissiveRadiance,
    outgoingLight, min(1., .145 + .855 * sky + .8 * spill));
  #include <opaque_fragment>
`

// All standard surfaces continue using the existing material and its maps.
// Only the static skylight and fixture contribution are baked. The point
// lights used for actual shots remain live under the roof.
export function lightMaterials(field) {
  const bound = new WeakSet()

  function bind(material, eye, actor) {
    if (!material || bound.has(material) || material.transparent) return
    const basic = material.isMeshBasicMaterial
    if (!material.isMeshStandardMaterial && !(basic && !eye)) return
    bound.add(material)
    const glass = material.userData.reflectFixtures
    const previous = material.onBeforeCompile
    const key = material.customProgramCacheKey() + (eye ? '/wrist' : actor ? '/actor' : '/world')
    material.customProgramCacheKey = () => key + (glass ? '/glazing' : '/volume')
    material.onBeforeCompile = (program, renderer) => {
      previous.call(material, program, renderer)
      program.uniforms.shelterMap = { value: field.texture }
      program.uniforms.shelterScale = { value: field.scale }
      program.uniforms.shelterOffset = { value: field.offset }
      if (eye) program.uniforms.eyeToWorld = { value: eye.matrixWorld }
      const eyeUniform = eye ? 'uniform mat4 eyeToWorld;\n' : ''
      const world = eye ? '(eyeToWorld * mvPosition).xyz' : 'cameraPosition + mvPosition.xyz * mat3(viewMatrix)'
      program.vertexShader = eyeUniform + position + program.vertexShader.replace(
        '#include <project_vertex>', '#include <project_vertex>\n shelterPosition = ' + world + ';')
      program.fragmentShader = eyeUniform + header + program.fragmentShader
      if (basic) {
        program.fragmentShader = program.fragmentShader.replace('#include <opaque_fragment>', `
          vec4 field = readLightField(shelterPosition);
          outgoingLight *= .23 + .77 * field.r;
          ${glass ? 'outgoingLight += field.gba * (.095 + .11 * (1. - angle));' : ''}
          #include <opaque_fragment>
        `)
      } else {
        const normal = eye ? 'mat3(eyeToWorld) * normal' : 'normal * mat3(viewMatrix)'
        const offset = actor || eye ? '0.04' : '(.2 + .14 * max(0., surface.y))'
        program.fragmentShader = program.fragmentShader
          .replace('#include <lights_fragment_begin>', `
            vec3 surface = ${normal};
            vec4 field = readLightField(shelterPosition + surface * ${offset});
            float sky = field.r;
            vec3 localLight = field.gba;
          ` + direct)
          .replace('#include <lights_fragment_end>', indirect)
          .replace('#include <opaque_fragment>', finish)
      }
    }
  }

  function shade(group, eye = null, actor = false) {
    group?.traverse(node => {
      if (Array.isArray(node.material)) {
        for (const m of node.material) bind(m, eye, actor)
      } else bind(node.material, eye, actor)
    })
  }
  return { shade, exposure: field.sample }
}
