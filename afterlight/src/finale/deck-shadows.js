// The operator's deck is planar. Trace from it once toward the lamps, then
// shade the actual steel bars and plates, leaving the gaps open to the water.
import * as T from 'three'

const span = 7.5
const left = -3.75, rear = -1.5
const cache = new Map()

function emitter(light, count) {
  const parallel = light.isDirectionalLight
  const center = light.position.clone()
  if (parallel) center.sub(light.target.position)
  const radius = parallel ? center.y * .16 : light.isSpotLight ? .22 : .115
  const samples = []
  for (let i = 0; i < count; i++) {
    const a = i * 2.399963
    const r = radius * Math.sqrt((i + .5) / count)
    samples.push(new T.Vector3(center.x + r * Math.cos(a), center.y, center.z + r * Math.sin(a)))
  }
  return { center, samples, parallel, range2: (light.distance || Infinity) ** 2 - center.y ** 2 }
}

function traceDeck(fittings, castings, lights, high) {
  const size = high ? 256 : 160, scale = size / span
  const count = high ? 8 : 4, opaque = (1 << count) - 1
  const bits = new Uint8Array(size * size * 4)
  const emitters = lights.map(light => emitter(light, count))
  const ray = new T.Ray(), hit = new T.Vector3()
  const a = new T.Vector3(), b = a.clone(), c = a.clone()

  // Project only bounds to reject impossible hits. Each surviving texel
  // sends one ray per still-visible point on the lamp through real triangles.
  function triangle(lamp, channel) {
    const { center, samples, parallel, range2 } = lamp
    const { x: lx, y: ly, z: lz } = center
    const ta = a.y / (parallel ? ly : ly - a.y)
    const tb = b.y / (parallel ? ly : ly - b.y)
    const tc = c.y / (parallel ? ly : ly - c.y)
    for (let s = 0; s < count; s++) {
      const source = samples[s], flag = 1 << s
      const ax = a.x + ta * ((parallel ? 0 : a.x) - source.x)
      const bx = b.x + tb * ((parallel ? 0 : b.x) - source.x)
      const cx = c.x + tc * ((parallel ? 0 : c.x) - source.x)
      if (Math.max(ax, bx, cx) < left || Math.min(ax, bx, cx) > left + span) continue
      const az = a.z + ta * ((parallel ? 0 : a.z) - source.z)
      const bz = b.z + tb * ((parallel ? 0 : b.z) - source.z)
      const cz = c.z + tc * ((parallel ? 0 : c.z) - source.z)
      const v0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) - rear) * scale - .5))
      const v1 = Math.min(size - 1, Math.floor((Math.max(az, bz, cz) - rear) * scale - .5))
      for (let v = v0; v <= v1; v++) {
        const z = rear + (v + .5) / scale
        const reach = range2 - (z - lz) ** 2
        if (reach < 0) continue
        // Tall, slender supports span many more texels in a rectangular
        // bound than they can actually hide. Clip each row to its two edges.
        const ab = (az > z) !== (bz > z)
        const bc = (bz > z) !== (cz > z)
        if (!ab && !bc) continue
        const lo = ab ? ax + (bx - ax) * (z - az) / (bz - az) : ax + (cx - ax) * (z - az) / (cz - az)
        const hi = bc ? bx + (cx - bx) * (z - bz) / (cz - bz) : ax + (cx - ax) * (z - az) / (cz - az)
        const u0 = Math.max(0, Math.ceil((Math.min(lo, hi) - left) * scale - .5))
        const u1 = Math.min(size - 1, Math.floor((Math.max(lo, hi) - left) * scale - .5))
        for (let u = u0; u <= u1; u++) {
          const i = (v * size + u) * 4 + channel
          if (bits[i] & flag) continue
          const x = left + (u + .5) / scale
          if ((x - lx) ** 2 > reach) continue
          ray.origin.set(x, .001, z)
          ray.direction.copy(source)
          if (!parallel) ray.direction.sub(ray.origin)
          if (ray.intersectTriangle(a, b, c, false, hit) && hit.y < ly) bits[i] |= flag
        }
      }
    }
  }

  function visit(geometry, matrix) {
    const { index, attributes: { position } } = geometry
    const vertex = (p, i) => p.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(matrix)
    for (let i = 0; i < (index?.count ?? position.count); i += 3) {
      vertex(a, i)
      vertex(b, i + 1)
      vertex(c, i + 2)
      if (Math.max(a.y, b.y, c.y) < .015) continue
      for (let l = 0; l < emitters.length; l++) triangle(emitters[l], l)
    }
  }
  const matrix = new T.Matrix4()
  for (const { geometry, transforms } of fittings) {
    for (let i = 0; i < transforms.length; i += 16) visit(geometry, matrix.fromArray(transforms, i))
  }
  for (const group of castings) {
    group.updateWorldMatrix(true, true)
    group.traverseVisible(mesh => {
      if (mesh.isMesh && !mesh.material.transparent) visit(mesh.geometry, mesh.matrixWorld)
    })
  }
  const visibility = new Uint8Array(opaque + 1)
  for (let i = 1; i <= opaque; i++) visibility[i] = visibility[i & (i - 1)] + 1
  for (let i = 0; i <= opaque; i++) visibility[i] = Math.round(255 * (1 - visibility[i] / count))
  for (let i = 0; i < bits.length; i++) bits[i] = visibility[bits[i]]
  return { size, bits }
}

function applyShadow(shader, texture) {
  shader.uniforms.deckShadow = { value: texture }
  shader.vertexShader = 'varying vec2 vDeckUV;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    vDeckUV = ((instanceMatrix * vec4(position, 1.)).xz - vec2(${left}, ${rear})) / ${span};
  `)
  // One visibility channel per light. Preserve indirect light and specular
  // from every unblocked source, including the moving reflections on iron.
  const lights = T.ShaderChunk.lights_fragment_begin
    .replace(/getSpotLightInfo\(.*?;/, '$&\n directLight.color *= deckLight.r;')
    .replace(/getDirectionalLightInfo\(.*?;/, '$&\n directLight.color *= deckLight.g;')
    .replace(/getPointLightInfo\(.*?;/, `$&
      #if UNROLLED_LOOP_INDEX == 0
        directLight.color *= deckLight.b;
      #elif UNROLLED_LOOP_INDEX == 1
        directLight.color *= deckLight.a;
      #endif`)
  shader.fragmentShader = 'uniform sampler2D deckShadow;\nvarying vec2 vDeckUV;\n' +
    shader.fragmentShader.replace('#include <lights_fragment_begin>', `
      vec4 deckLight = mix(vec4(.12), vec4(1.), texture2D(deckShadow, vDeckUV));
      ${lights}
    `)
}

// The stage mounts the set first, then adds the assembled valve bank. Cache
// only the immutable CPU pixels per mesh detail level, never a WebGL resource.
export function attachDeckShadows(scene, fittings, deck, lights, high) {
  let texture
  function receive({ child }) {
    if (child.name !== 'South Sump manifold') return
    scene.removeEventListener('childadded', receive)
    if (!cache.has(high)) {
      const castings = child.getObjectsByProperty('name', 'Pressure chest')
      cache.set(high, traceDeck(fittings, castings, lights, high))
    }
    const { bits, size } = cache.get(high)
    texture = new T.DataTexture(bits, size, size)
    texture.name = 'South Sump deck visibility'
    texture.magFilter = texture.minFilter = T.LinearFilter
    texture.needsUpdate = true
    for (const material of Object.values(deck)) {
      material.onBeforeCompile = shader => applyShadow(shader, texture)
      material.needsUpdate = true
    }
  }
  scene.addEventListener('childadded', receive)
  return () => {
    scene.removeEventListener('childadded', receive)
    texture?.dispose()
  }
}
