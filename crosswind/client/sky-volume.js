// Sky light and bounced light, for walls, people and guns alike: a small grid of probes, each
// holding the irradiance arriving on its six faces, path traced once (scripts/bake-gi.js). The bake
// keeps every source apart (sky, moon, each group of lamps), so a night's colours, a blackout or a
// dawn are one cheap composing pass on the frame they change, with no upload and no new shader.
import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { layersFor, probeBoxes } from './light-table.js'

// The baker's files: a length, a JSON header, then 32-bit words, all gzipped.
async function unpack(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(response.status + '')
  let bytes = new Uint8Array(await response.arrayBuffer())
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
  }
  const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true)
  return { head: JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + length))), words: new Uint32Array(bytes.slice(4 + length).buffer) }
}

// A place as steel and glass see it, stored (scripts/bake-gi.js takes it): a match draws nothing and
// links nothing for its reflections. Null, and a message, if the file is not there.
export async function storedPicture(url) {
  try {
    const { head, words } = await unpack(url)
    const texture = new THREE.DataTexture(words, head.width, head.height, THREE.RGBFormat, THREE.UnsignedInt5999Type)
    Object.assign(texture, { internalFormat: 'RGB9_E5', mapping: THREE.EquirectangularReflectionMapping, colorSpace: THREE.LinearSRGBColorSpace })
    texture.magFilter = texture.minFilter = THREE.LinearFilter
    texture.needsUpdate = true
    return texture
  } catch (error) {
    console.error(`no reflections from ${url} (${error.message}): take them with scripts/bake-gi.js`)
    return null
  }
}

// For the baker: everything round a point as one wide picture, in linear light.
export function takePicture(renderer, scene, at, width = 512) {
  const height = width / 2, before = renderer.getRenderTarget(), intensity = scene.environmentIntensity
  const cube = new THREE.WebGLCubeRenderTarget(width / 4, { type: THREE.HalfFloatType })
  const eye = new THREE.CubeCamera(.12, 220, cube)
  eye.position.copy(at)
  scene.environmentIntensity = 0
  eye.update(renderer, scene)
  scene.environmentIntensity = intensity
  const flat = new THREE.WebGLRenderTarget(width, height, { type: THREE.FloatType, depthBuffer: false })
  const unfold = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { cube: { value: cube.texture } },
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform samplerCube cube; varying vec2 at;
      void main() {
        float a = (at.x - .5) * 6.2831853, e = (at.y - .5) * 3.14159265;
        gl_FragColor = vec4(textureCube(cube, vec3(cos(e) * cos(a), sin(e), cos(e) * sin(a))).rgb, 1.);
      }`
  }))
  renderer.setRenderTarget(flat)
  unfold.render(renderer)
  const pixels = new Float32Array(width * height * 4)
  renderer.readRenderTargetPixels(flat, 0, 0, width, height, pixels)
  renderer.setRenderTarget(before)
  cube.dispose()
  flat.dispose()
  unfold.dispose()
  return { width, height, pixels }
}

export function skyVolume(renderer, map, rooms = []) {
  const { boxes, face, width, height, depth } = probeBoxes(map, rooms)
  const names = layersFor(map)
  const data = new Uint32Array(width * height * depth * names.length)
  const layers = new THREE.Data3DTexture(data, width, height, depth * names.length)
  Object.assign(layers, { format: THREE.RGBFormat, type: THREE.UnsignedInt5999Type, internalFormat: 'RGB9_E5' })
  layers.unpackAlignment = 4
  layers.needsUpdate = true
  const target = new THREE.WebGL3DRenderTarget(width, height, depth, {
    type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter
  })
  const weights = names.map(() => new THREE.Vector3())
  const compose = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { layers: { value: layers }, weights: { value: weights }, slice: { value: 0 } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `
      uniform highp sampler3D layers; uniform vec3 weights[${names.length}]; uniform int slice;
      void main() {
        vec3 sum = vec3(0.);
        for (int i = 0; i < ${names.length}; i++)
          sum += weights[i] * texelFetch(layers, ivec3(gl_FragCoord.xy, i * ${depth} + slice), 0).rgb;
        gl_FragColor = vec4(sum, 1.);
      }`,
    depthTest: false, depthWrite: false, blending: THREE.NoBlending
  }))
  let stale = true

  // weights: { zenith: Color, avenue: Color, ... }; a name left out gives nothing.
  function set(next) {
    names.forEach((name, i) => {
      const { r = 0, g = 0, b = 0 } = next[name] ?? {}
      if (weights[i].x === r && weights[i].y === g && weights[i].z === b) return
      weights[i].set(r, g, b)
      stale = true
    })
    if (!stale) return
    stale = false
    const before = renderer.getRenderTarget()
    for (let z = 0; z < depth; z++) {
      /** @type {THREE.ShaderMaterial} */ (compose.material).uniforms.slice.value = z
      renderer.setRenderTarget(target, z)
      compose.render(renderer)
    }
    renderer.setRenderTarget(before)
  }

  async function load(url = '/light/' + map + '.bin') {
    try {
      const { head, words } = await unpack(url)
      if (head.width !== width || head.height !== height || head.depth !== depth || head.layers.join() !== names.join()) {
        throw new Error('baked for another layout')
      }
      data.set(words)
      layers.needsUpdate = true
      stale = true
    } catch (error) {
      console.error(`no sky light for ${map} (${error.message}): bake it with scripts/bake-gi.js`)
    }
  }

  const count = boxes.length
  const uniforms = {
    skyGrid: { value: target.texture },
    skyMin: { value: boxes.map(b => new THREE.Vector4(...b.min, b.row)) },
    skySize: { value: boxes.map(b => new THREE.Vector4(...b.max.map((v, k) => v - b.min[k]), b.curve)) },
    skyRes: { value: boxes.map(b => new THREE.Vector3(...b.res)) },
    // 0 for the world, 1 for people (lamp-grid.js says why).
    lampWrap: { value: 0 }
  }
  const rooms_ = rooms.map((r, i) => `if (abs(q.x - ${r.x.toFixed(3)}) < ${(r.w / 2 - .08).toFixed(3)} && abs(q.z - ${r.z.toFixed(3)}) < ${(r.d / 2 - .08).toFixed(3)} && q.y < ${r.h.toFixed(3)}) room = ${i + 1};`).join('\n')
  const header = `
    #ifndef LAMP_WRAP
      #define LAMP_WRAP
      uniform float lampWrap;
    #endif
    uniform highp sampler3D skyGrid;
    uniform vec4 skyMin[${count}], skySize[${count}];
    uniform vec3 skyRes[${count}];
    vec3 skyIrradiance(vec3 p, vec3 n) {
      // Read a little off the surface, on the side the light comes from.
      vec3 q = p + n * .5;
      int room = 0;
      ${rooms_}
      vec3 res = skyRes[room];
      vec3 t = clamp((q - skyMin[room].xyz) / skySize[room].xyz, 0., 1.);
      t.y = pow(t.y, skySize[room].w);
      vec3 g = clamp(t * res, vec3(.5), res - .5);
      vec3 uvw = vec3(g.x, skyMin[room].w + g.z, g.y) / vec3(${width}., ${height}., ${depth}.);
      vec3 side = step(n, vec3(0.)), nn = n * n;
      return nn.x * texture(skyGrid, uvw + vec3((side.x) * ${(face / width).toFixed(8)}, 0., 0.)).rgb
        + nn.y * texture(skyGrid, uvw + vec3((2. + side.y) * ${(face / width).toFixed(8)}, 0., 0.)).rgb
        + nn.z * texture(skyGrid, uvw + vec3((4. + side.z) * ${(face / width).toFixed(8)}, 0., 0.)).rgb;
    }
  `
  // Goes where `spot` (the pixel's world position) is already known, before <lights_fragment_maps>.
  const code = `
    #if defined( RE_IndirectDiffuse )
      // A person's sides take half of what the ground at his feet takes.
      irradiance += skyIrradiance(spot, normalize(mix(transformNormalByInverseViewMatrix(geometryNormal, viewMatrix), vec3(0., 1., 0.), .5 * lampWrap)));
    #endif
  `
  const done = new WeakSet()
  // For maps that do not patch their own materials (Cape): every lit material under root takes the
  // sky, and the lamp grid too if one is given.
  function light(root, grid = null, person = false) {
    root.traverse(node => {
      for (const material of [/** @type {any} */ (node).material].flat()) {
        // Lambert and Phong too: much of Cape's scenery is painted with them.
        if (!(material?.isMeshStandardMaterial || material?.isMeshLambertMaterial || material?.isMeshPhongMaterial) || done.has(material)) continue
        done.add(material)
        const before = material.onBeforeCompile, key = material.customProgramCacheKey()
        material.onBeforeCompile = (shader, gl) => {
          before.call(material, shader, gl)
          Object.assign(shader.uniforms, uniforms, grid?.uniforms, { lampWrap: { value: person ? 1 : 0 } })
          shader.fragmentShader = header + (grid?.header ?? '') + shader.fragmentShader.replace('#include <lights_fragment_maps>', `{
            vec3 spot = ((vec4(-vViewPosition, 1.) - viewMatrix[3]) * viewMatrix).xyz;
            ${code}
            ${grid?.code ?? ''}
          }
          #include <lights_fragment_maps>`)
        }
        material.customProgramCacheKey = () => 'sky|' + key
        material.needsUpdate = true
      }
    })
  }

  return { set, load, light, uniforms, header, code, names }
}
