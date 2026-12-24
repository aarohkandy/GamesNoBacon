// The beam of one of the night's spot lights (nights.js, userData.beam 0..1) seen in mist and rain.
// Twelve samples along the view ray inside the cone, each asking the lamp's own shadow map whether it
// is lit, so people and barricades cut dark shafts through it. No full-screen march: only the pixels
// of the cone. Both meshes are made while loading; a beam that is off has no size and costs nothing.
import * as THREE from 'three'

const vertexShader = `
  varying vec3 at;
  void main() {
    at = (modelMatrix * vec4(position, 1.)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
  }`

const fragmentShader = `
  varying vec3 at;
  uniform vec3 apex, axis, glow;
  uniform float reach, spread, seconds, rain, shadowed;
  uniform highp sampler2DShadow shadowMap;
  uniform mat4 shadowMatrix;
  float grain(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  float mist(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    float a = mix(mix(grain(i), grain(i + vec3(1, 0, 0)), f.x), mix(grain(i + vec3(0, 1, 0)), grain(i + vec3(1, 1, 0)), f.x), f.y);
    float b = mix(mix(grain(i + vec3(0, 0, 1)), grain(i + vec3(1, 0, 1)), f.x), mix(grain(i + vec3(0, 1, 1)), grain(i + 1.), f.x), f.y);
    return mix(a, b, f.z);
  }
  void main() {
    vec3 ray = normalize(at - cameraPosition), from = cameraPosition - apex;
    float k = 1. / (1. + spread * spread), along = dot(ray, axis), start = dot(from, axis);
    // The stretch of this view ray that lies inside the cone, between the lamp and its reach.
    float s0 = -start / along, s1 = (reach - start) / along;
    float lo = max(0., min(s0, s1)), hi = max(s0, s1);
    float a = along * along - k, b = 2. * (along * start - k * dot(ray, from)), c = start * start - k * dot(from, from);
    float disc = b * b - 4. * a * c;
    if (disc < 0.) {
      if (a < 0.) discard;
    } else {
      float q = sqrt(disc), r0 = (-b - q) / (2. * a), r1 = (-b + q) / (2. * a);
      float t0 = min(r0, r1), t1 = max(r0, r1);
      if (a < 0.) { lo = max(lo, t0); hi = min(hi, t1); }
      else if (start + along * t1 > 0.) lo = max(lo, t1);
      else hi = min(hi, t0);
    }
    hi = min(hi, lo + 36.);
    if (hi <= lo) discard;
    float step_ = (hi - lo) / 12., jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    float sum = 0.;
    for (int i = 0; i < 12; i++) {
      float t = lo + (float(i) + jitter) * step_;
      vec3 p = cameraPosition + ray * t, d = p - apex;
      float h = dot(d, axis);
      if (h <= 0.) continue;
      float off = length(d - axis * h) / (h * spread);
      float body = smoothstep(1., .35, off) * 7. / (h + 7.) * smoothstep(reach, reach * .55, h);
      if (body <= 0.) continue;
      body *= .45 + 1.1 * mist(p * .32 + vec3(.21, -.05, .13) * seconds);
      // Rain shows as short bright threads falling through the light.
      if (rain > 0.) {
        vec3 cell = vec3(floor(p.x * 9.), floor((p.y + seconds * 9.) * 1.6), floor(p.z * 9.));
        body += rain * step(.965, grain(cell)) * 3. * body;
      }
      if (shadowed > .5) {
        vec4 s = shadowMatrix * vec4(p, 1.);
        vec3 coord = s.xyz / s.w;
        if (all(greaterThan(coord.xy, vec2(0.))) && all(lessThan(coord.xy, vec2(1.)))) body *= texture(shadowMap, vec3(coord.xy, coord.z - .0003));
      }
      sum += body * step_;
    }
    // Looking up the beam toward the lamp is brighter, as haze scatters forward.
    float forward = 1. + 1.6 * pow(max(0., -along), 6.);
    gl_FragColor = vec4(glow * sum * forward, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

export function lightBeam(scene, name) {
  const geometry = new THREE.CylinderGeometry(1, .02, 1, 28, 1, true).translate(0, .5, 0).rotateX(Math.PI / 2)
  const uniforms = {
    apex: { value: new THREE.Vector3() }, axis: { value: new THREE.Vector3(0, 0, 1) }, glow: { value: new THREE.Color() },
    reach: { value: 50 }, spread: { value: .2 }, seconds: { value: 0 }, rain: { value: 0 }, shadowed: { value: 0 },
    shadowMap: { value: /** @type {any} */ (null) }, shadowMatrix: { value: new THREE.Matrix4() }
  }
  // Seen from outside, the near wall of the cone carries it and walls in front hide it. From inside
  // there is only the far wall, which must not be hidden by whatever stands before it.
  const meshes = [[THREE.FrontSide, true], [THREE.BackSide, false]].map(([side, depthTest], i) => {
    const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      uniforms, vertexShader, fragmentShader, side: /** @type {THREE.Side} */ (side), depthTest: /** @type {boolean} */ (depthTest),
      depthWrite: false, transparent: true, blending: THREE.AdditiveBlending
    }))
    mesh.name = name + (i ? ' inside' : '')
    mesh.frustumCulled = false
    mesh.renderOrder = 120
    mesh.scale.setScalar(0)
    scene.add(mesh)
    return mesh
  })
  const toward = new THREE.Vector3(), eyeFrom = new THREE.Vector3()

  return (spot, eye, seconds, rain) => {
    const on = spot && spot.intensity > 0 ? spot.userData.beam ?? 0 : 0
    if (!on) {
      for (const mesh of meshes) mesh.scale.setScalar(0)
      return
    }
    toward.copy(spot.target.position).sub(spot.position).normalize()
    const reach = Math.min(spot.distance || 55, 55), spread = Math.tan(spot.angle)
    uniforms.apex.value.copy(spot.position)
    uniforms.axis.value.copy(toward)
    uniforms.reach.value = reach
    uniforms.spread.value = spread
    uniforms.seconds.value = seconds
    uniforms.rain.value = Math.min(1, rain)
    uniforms.glow.value.copy(spot.color).multiplyScalar(.022 * on)
    const map = spot.castShadow ? spot.shadow.map?.depthTexture : null
    uniforms.shadowed.value = map ? 1 : 0
    uniforms.shadowMap.value = map ?? null
    if (map) uniforms.shadowMatrix.value.copy(spot.shadow.matrix)
    eyeFrom.copy(eye).sub(spot.position)
    const h = eyeFrom.dot(toward)
    const inside = h > -.5 && h < reach + .5 && Math.sqrt(Math.max(0, eyeFrom.lengthSq() - h * h)) < Math.max(h, 0) * spread + .6
    meshes.forEach((mesh, i) => {
      mesh.position.copy(spot.position)
      mesh.lookAt(spot.target.position)
      const size = (i === 1) === inside ? 1 : 0
      mesh.scale.set(reach * spread * size, reach * spread * size, reach * size)
    })
  }
}
