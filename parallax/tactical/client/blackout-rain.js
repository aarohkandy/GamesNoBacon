// Rain you can only see where it falls through a lamp: one instanced draw that
// follows the four nearest lit lamps.
import * as T from 'three'

export function lampRain(perLamp) {
  const count = perLamp*4
  const quad = new T.PlaneGeometry(1, 1).translate(0, .5, 0)
  const geometry = new T.InstancedBufferGeometry()
  geometry.setIndex(quad.index)
  geometry.setAttribute('position', quad.getAttribute('position'))
  let seed = 4127
  const rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  const drop = new Float32Array(count*4)
  for (let i = 0; i < count; i++) drop.set([Math.sqrt(rand()), rand()*Math.PI*2, rand(), Math.floor(i/perLamp)], i*4)
  geometry.setAttribute('drop', new T.InstancedBufferAttribute(drop, 4))
  geometry.instanceCount = count
  const lampAt = Array.from({ length: 4 }, () => new T.Vector4())
  const clock = { value: 0 }
  const material = new T.ShaderMaterial({
    uniforms: { lampAt: { value: lampAt }, clock },
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec4 drop; uniform vec4 lampAt[4]; uniform float clock; varying float shine, tip;
      void main() {
        vec4 lamp = lampAt[int(drop.w)];
        float fall = fract(drop.z + clock*(2.6 + drop.z)), y = lamp.y*(1. - fall);
        // Wider the further it has fallen from the hood.
        float spread = drop.x*(.25 + 1.6*fall);
        vec3 foot = vec3(lamp.x + cos(drop.y)*spread + fall*.12, y, lamp.z + sin(drop.y)*spread);
        vec3 side = normalize(cross(vec3(0., 1., 0.), cameraPosition - foot));
        vec3 p = foot + side*position.x*.005 + vec3(-.014, position.y*.26, 0.);
        tip = position.y;
        float d = length(vec3(foot.x, y, foot.z) - lamp.xyz);
        float near = smoothstep(1.5, 5., distance(cameraPosition, foot));
        shine = lamp.w * near * (1. - drop.x*.7) / (1. + d*d*.6) * step(.02, y);
        gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */`
      varying float shine, tip;
      void main() { gl_FragColor = vec4(vec3(1., .78, .52)*max(shine, 0.)*.16*sin(3.14159*clamp(tip, 0., 1.)), 1.); }`
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.name = 'Rain District / lamp rain'
  mesh.frustumCulled = false
  mesh.userData.skipDeckReflection = true
  return {
    mesh,
    lamp(i, l) { if (l) lampAt[i].set(l.x, l.y - .1, l.z, l.power); else lampAt[i].w = 0 },
    time(t) { clock.value = t % 600 }
  }
}
