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

// Soft billboards that rise, swell and fade, then start again: one instanced draw.
export function driftingSteam(sources, each) {
  const count = sources.length*each
  const quad = new T.PlaneGeometry(1, 1)
  const geometry = new T.InstancedBufferGeometry()
  geometry.setIndex(quad.index)
  geometry.setAttribute('position', quad.getAttribute('position'))
  const home = new Float32Array(count*4), shape = new Float32Array(count*4), phase = new Float32Array(count*2), when = new Float32Array(count)
  sources.forEach((source, s) => {
    for (let i = 0; i < each; i++) {
      const k = s*each + i, turn = (i*2.39996) % 6.283, out = Math.sqrt((i + .5)/each)
      home.set([...source.at, source.warm], k*4)
      shape.set([source.rise, source.spread, source.size, source.alpha], k*4)
      phase.set([i/each, turn + out*9], k*2)
      when[k] = source.only ?? -1
    }
  })
  geometry.setAttribute('home', new T.InstancedBufferAttribute(home, 4))
  geometry.setAttribute('shape', new T.InstancedBufferAttribute(shape, 4))
  geometry.setAttribute('phase', new T.InstancedBufferAttribute(phase, 2))
  geometry.setAttribute('only', new T.InstancedBufferAttribute(when, 1))
  geometry.instanceCount = count
  // Sources with `only` belong to one place and burn while show(place) names it.
  const clock = { value: 0 }, shown = { value: -2 }, soft = { value: 1 }
  const material = new T.ShaderMaterial({
    uniforms: { clock, shown, soft }, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
      attribute vec4 home, shape; attribute vec2 phase; attribute float only; uniform float clock, shown;
      varying vec2 puff; varying float fade, warm, seed, high, flat_;
      void main() {
        float age = fract(phase.x + clock*(shape.x > 1. ? .14 : .035));
        float a = phase.y;
        float reach = shape.y*(shape.x > 1. ? .25 + age : .3 + fract(a*3.7));
        vec3 p = home.xyz + vec3(cos(a)*reach + sin(clock*.21 + a)*.3*age, age*shape.x, sin(a)*reach + cos(clock*.17 + a)*.3*age);
        vec4 mv = viewMatrix*vec4(p, 1.);
        float size = shape.z*(.45 + .9*age);
        mv.xy += position.xy*vec2(size*(shape.x > 1. ? 1. : 1.6), size*(shape.x > 1. ? 1. : .45));
        puff = position.xy*2.; warm = home.w; seed = a;
        high = p.y + position.y*size*(shape.x > 1. ? 1. : .45); flat_ = step(shape.x, 1.);
        fade = shape.w*sin(3.14159*age)*smoothstep(.6, 2.5, -mv.z);
        gl_Position = only < 0. || only == shown ? projectionMatrix*mv : vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: /* glsl */`
      uniform float soft; varying vec2 puff; varying float fade, warm, seed, high, flat_;
      void main() {
        float curl = sin(puff.x*4.1 + seed) * sin(puff.y*5.3 - seed*2.) + sin((puff.x + puff.y)*7. + seed*3.)*.5;
        float body = max(0., 1. - dot(puff, puff)*(1. + .35*curl));
        // Fade out into the ground instead of being cut by it, and keep the creeping mist thin: no sheets with edges.
        float thin = mix(1., smoothstep(0., .8, high) * (1. - .5*flat_), soft);
        gl_FragColor = vec4(mix(vec3(.13, .17, .25), vec3(.62, .48, .34), warm), min(.5, 2.4*fade*body*body)*thin);
      }`
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.name = 'Rain District / steam'
  mesh.frustumCulled = false
  mesh.userData.skipDeckReflection = true
  return { mesh, time(t) { clock.value = t % 600 }, show(place, softer = true) { shown.value = place; soft.value = softer ? 1 : 0 } }
}
