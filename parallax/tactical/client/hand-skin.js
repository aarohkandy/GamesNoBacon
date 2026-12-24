// What the player's own hands are made of: skin that light passes through, a dock worker's coat down to the
// wrist, and the ember they hold. Used by the first-person rig in models.js.
import * as THREE from 'three'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)

/** Shared by both hands: the light inside each fist (glowAt/glowK) and the ember held between them. View space. */
export const createGlow = () => ({
  glowAt: { value: [V(), V()] }, glowK: { value: [0, 0] },
  // the hand that has just thrown: all of it lit from inside, not only what lies round the fist
  warmK: { value: [0, 0] },
  emberAt: { value: V(0, -.2, -.45) }, emberK: { value: 0 },
})

// The bake (scripts/hands-bake.py) gives, per texel, how thin the flesh is (r) and where bone and vein stand
// in the way (b). Light loses green and blue first: thin webs and fingertips come through orange, thick meat a
// deep red, bone nearly nothing.
export function skin(material, glow) {
  material.roughness *= 1.18 // damp, not glazed
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, glow)
    shader.fragmentShader = `uniform vec3 glowAt[2];
      uniform float glowK[2];
      uniform float warmK[2];
      uniform vec3 emberAt;
      uniform float emberK;
      float handHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float handNoise(vec3 p) {
        vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(mix(handHash(i), handHash(i + vec3(1, 0, 0)), f.x), mix(handHash(i + vec3(0, 1, 0)), handHash(i + vec3(1, 1, 0)), f.x), f.y),
          mix(mix(handHash(i + vec3(0, 0, 1)), handHash(i + vec3(1, 0, 1)), f.x), mix(handHash(i + vec3(0, 1, 1)), handHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
      }
    ` +
      shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      // A night's work: weathered, ruddy over the joints, never one even colour.
      diffuseColor.rgb *= vec3(.7, .66, .65);
      // the backs, turned away from what they hold, are nearly dark
      diffuseColor.rgb *= 1. - .38 * emberK * smoothstep(.1, -.6, dot(normalize(vNormal), normalize(emberAt + vViewPosition)));
      #ifdef USE_MAP
        float blotch = handNoise(vec3(vMapUv * 90., 1.)) * .65 + handNoise(vec3(vMapUv * 260., 2.)) * .35;
        diffuseColor.rgb *= mix(vec3(1.03, .9, .86), vec3(.95, 1., 1.01), smoothstep(.3, .7, blotch));
      #endif`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        float thin = .5, bone = 0.;
        #ifdef USE_ROUGHNESSMAP
          vec3 inner = texture2D(roughnessMap, vRoughnessMapUv).rgb;
          thin = inner.r; bone = inner.b;
        #endif
        vec3 toEye = normalize(vViewPosition), here = -vViewPosition;
        float edge = 1. - abs(dot(normal, toEye));
        // creases, veins and freckles stay printed on the glow
        vec3 print = clamp(diffuseColor.rgb / vec3(.27, .13, .09), 0., 1.5);
        float grain = mix(1., print.g * print.g, .75);
        float held = 0.;
        for (int i = 0; i < 2; i++) {
          float d = length(here - glowAt[i]);
          // how much flesh the light had to cross to reach this point, and leave toward the eye
          float depth = max(0., d - .016) * 74. + (1. - thin) * 2.2 + bone * 1.9 - edge * edge * 1.3;
          // blood is not spread evenly: cloudy patches in the thick of it
          depth += (.5 - sin(vRoughnessMapUv.x * 310. + sin(vRoughnessMapUv.y * 170.) * 2.) * sin(vRoughnessMapUv.y * 260. + sin(vRoughnessMapUv.x * 130.) * 2.) * .5) * .5 - .25;
          float through = exp(-max(depth, .28) * 1.9);
          vec3 hue = mix(vec3(1., .5, .16), vec3(1., .16, .04), smoothstep(.6, .92, thin));
          totalEmissiveRadiance += glowK[i] * grain * through * hue * .5;
          float core = smoothstep(.028, .006, d) * (1. - .8 * bone) * mix(.5, 1., thin);
          totalEmissiveRadiance += glowK[i] * grain * core * core * vec3(.62, .38, .14);
          held = max(held, glowK[i] * exp(-d * d / .007));
          // Just thrown from: the whole hand holds the light, deep red in the meat, brighter red where it is thin
          // (between the fingers, their edges and tips), a warm heart in the palm.
          float all = warmK[i] * grain * exp(-d * d * 90.);
          vec3 blood = mix(vec3(.5, .022, .004), vec3(1., .13, .015), smoothstep(.45, .9, thin));
          totalEmissiveRadiance += all * (1. - .6 * bone) * blood * (.15 + .38 * thin * thin * thin + .1 * edge * edge);
          totalEmissiveRadiance += warmK[i] * grain * exp(-d * d * 800.) * (1. - .6 * bone) * vec3(.36, .11, .02);
          held = max(held, warmK[i] * exp(-d * d * 60.) * 1.5);
        }
        // The ember in front of the palms: where its light falls behind a finger, the finger burns red from
        // inside; where it only grazes, the edge of the flesh catches it.
        {
          vec3 to = emberAt - here;
          float d = length(to);
          float ndl = dot(normal, to / max(d, .001));
          float near = emberK / (1. + d * d * 380.);
          float behind = smoothstep(.45, -.55, ndl);
          float flesh = thin * thin * (1. - .7 * bone);
          totalEmissiveRadiance += near * grain * behind * (flesh * flesh * .9 + edge * edge * edge * .3) * vec3(1.2, .2, .035);
          // the soft wrap of light round skin, which plain shading cuts off hard
          totalEmissiveRadiance += near * grain * smoothstep(-.85, .1, ndl) * smoothstep(.6, -.1, ndl) * diffuseColor.rgb * vec3(.85, .34, .2);
        }
        // What is lit from inside stops reading as lit from outside.
        diffuseColor.rgb *= 1. - .3 * min(1., held);
      }`)
  }
  material.customProgramCacheKey = () => 'bare-hand-3'
}

/** The baked sleeves stop half way down the forearm. A coat reaches the wrist: draw the cloth down to it, a
 *  loose turned cuff at the end. `joints` = {l: {elbow, wrist}, r: …} in the bind pose. */
export function coat(mesh, joints) {
  const arm = joints[/_R$/.test(mesh.name) ? 'r' : 'l']
  const axis = arm.wrist.clone().sub(arm.elbow), length = axis.length()
  axis.normalize()
  const position = mesh.geometry.attributes.position, p = V(), out = V()
  let far = 0
  for (let i = 0; i < position.count; i++) far = Math.max(far, p.fromBufferAttribute(position, i).sub(arm.elbow).dot(axis))
  const reach = (length - .022) / Math.max(.01, far)
  if (reach <= 1) return
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i).sub(arm.elbow)
    const t = p.dot(axis)
    if (t <= 0) continue
    out.copy(p).addScaledVector(axis, -t)
    const u = t / far
    // the cloth bunches in two folds and the cuff stands a little proud
    const swell = 1 + .07 * Math.exp(-(((u - .97) / .05) ** 2)) + .045 * Math.sin(u * 17 + Math.atan2(out.y, out.x) * 2) * u * (1 - u) * 4
    p.copy(arm.elbow).addScaledVector(axis, t * reach).addScaledVector(out, swell)
    position.setXYZ(i, p.x, p.y, p.z)
  }
  position.needsUpdate = true
  mesh.geometry.computeBoundingSphere()
}

/** Wet, dark, worn dock coat: oilskin over a wool cuff. */
export function cloth(material, maps) {
  if (maps) Object.assign(material, { map: maps.cloth, normalMap: maps.clothN })
  material.color.setRGB(.75, .7, .64)
  material.normalScale.set(1.2, -1.2)
  material.roughness = .8
  material.metalness = 0
}

const MOTE_VERTEX = `varying vec2 at;
void main() {
  at = position.xy * 2.;
  vec4 p = modelViewMatrix * vec4(0., 0., 0., 1.);
  p.xy += position.xy * length(modelMatrix[0].xyz);
  gl_Position = projectionMatrix * p;
}`
// A live coal the size of a thumbnail: a white heart broken by darker crust, orange air round it, a few
// sparks lifting off. All of it moves, none of it blinks.
const MOTE_FRAGMENT = `uniform float time, k;
varying vec2 at;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec2 q = at + (vec2(noise(at * 5. + time * 1.7), noise(at * 5. - time * 1.3 + 7.)) - .5) * .09;
  float r = length(q);
  float body = smoothstep(.2, .02, r * (1. + (noise(q * 14. + time * .6) - .5) * .9));
  float crust = noise(q * 24. - vec2(0., time * .9));
  vec3 colour = body * mix(vec3(1.5, .3, .03), vec3(5.5, 3.4, 1.5), smoothstep(.42, .8, crust) * smoothstep(.13, .01, r));
  // flame licking upward off it
  vec2 f = vec2(q.x * (1. + max(0., q.y) * 2.6), q.y - .09);
  float tongue = smoothstep(.2, .0, length(f * vec2(1.5, .72))) * smoothstep(.25, .75, noise(vec2(q.x * 11., q.y * 7. - time * 4.2)));
  colour += tongue * vec3(1.1, .36, .07);
  colour += vec3(1., .34, .07) * (exp(-r * r * 30.) * .55 + exp(-r * r * 6.) * .2 + exp(-r * 3.2) * .07);
  for (int i = 0; i < 5; i++) {
    float s = float(i), life = fract(time * (.27 + .05 * s) + hash(vec2(s, 3.)));
    vec2 p = vec2((hash(vec2(s, 1.)) - .5) * .3 + sin(life * 6. + s * 2.) * .07 * life, .05 + life * .8);
    colour += vec3(3., 1.1, .25) * smoothstep(.016, .0, length(q - p)) * (1. - life) * smoothstep(0., .1, life);
  }
  gl_FragColor = vec4(colour * k * smoothstep(1., .65, length(at)), 1.);
}`

/** The held ember: the key light on both palms, and the coal you see. One light, one draw, always there. */
export function createMote() {
  const light = new THREE.PointLight(0xffb062, 0, .6, 2)
  light.name = 'held ember'
  const material = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, k: { value: 0 } }, vertexShader: MOTE_VERTEX, fragmentShader: MOTE_FRAGMENT,
    // light added to what is behind, leaving the layer's coverage alone (frame.js lays the hands over by it)
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, transparent: true, depthWrite: false,
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material)
  mesh.scale.setScalar(.19)
  mesh.frustumCulled = false
  light.add(mesh)
  return {
    light,
    /** at: camera space. k: 0 gone, 1 held. */
    update(at, k, time) {
      const breath = .9 + .07 * Math.sin(time * 7.3) * Math.sin(time * 2.9) + .05 * Math.sin(time * 13.1)
      light.position.set(-at.x, at.y, -at.z) // the rig's group faces +Z
      light.intensity = .019 * k * breath
      material.uniforms.k.value = k * breath
      material.uniforms.time.value = time
      // never hidden: its shader is then built with everything else, not at the first rest
    },
    dispose() { mesh.geometry.dispose(); material.dispose() },
  }
}
