// Shallow black flood water lying over a street: it mirrors the lamps as long broken columns,
// rain rings it, and its near edge is a ragged shoreline. rect = [x0, x1, z0, z1]; the water
// thins out along its z1 (near) edge.
import * as T from 'three';

export function createFlood(kit, { rect: [x0, x1, z0, z1], pierced = [], y = .04, time, lamps, mirror, fog }) {
  const material = kit.own(new T.ShaderMaterial({
    name: 'flood', transparent: true, depthWrite: false,
    uniforms: {
      ...lamps, ...mirror.uniforms, wetTime: time, shore: { value: z1 },
      legs: { value: Array.from({ length: 12 }, (_, i) => new T.Vector2(...(pierced[i] ?? [999, 999]))) },
      fogColor: { value: fog.color }, fogDensity: { value: fog.density },
    },
    vertexShader: `varying vec3 wPos; void main(){ wPos = (modelMatrix * vec4(position,1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(wPos,1.); }`,
    fragmentShader: `
      uniform float wetTime, shore, fogDensity; uniform vec2 legs[12]; uniform vec3 fogColor, lampPos[8], lampCol[8];
      uniform sampler2D mirrorMap; uniform mat4 mirrorVP;
      varying vec3 wPos;
      float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(h(i), h(i + vec2(1,0)), f.x), mix(h(i + vec2(0,1)), h(i + 1.), f.x), f.y); }
      float wave(vec2 p){ return n(p * 1.3 + wetTime * vec2(.16, .3)) * .65 + n(p * 3.7 - wetTime * vec2(.42, .1)) * .35; }
      // rings where drops strike, as a slope
      vec2 rings(vec2 p){
        vec2 sum = vec2(0.);
        for (int k = 0; k < 2; k++) {
          vec2 q = p * (2.2 + float(k) * 1.4) + float(k) * 7.3, c = floor(q);
          float t = fract(wetTime * (.9 + .4 * h(c)) + h(c + 3.1));
          vec2 d = fract(q) - .5 - (vec2(h(c + 1.7), h(c + 9.2)) - .5) * .4;
          float r = length(d);
          sum += d / max(r, .02) * cos((r - t * .46) * 40.) * (1. - t) * smoothstep(.08, 0., abs(r - t * .46));
        }
        return sum;
      }
      void main(){
        vec2 p = wPos.xz;
        float depth = smoothstep(.0, 1.6, shore - wPos.z + (n(p * .8) - .5) * 2.2 + (n(p * 3.1) - .5) * .5);
        if (depth < .004) discard;
        float e = .08, w = wave(p), range = distance(cameraPosition, wPos);
        vec2 slope = vec2(wave(p + vec2(e, 0.)) - w, wave(p + vec2(0., e)) - w) / e * .09;
        slope += rings(p) * .1 * smoothstep(24., 5., range);
        // rings walking out from everything that stands in it
        for (int i = 0; i < 12; i++) {
          vec2 d = p - legs[i]; float r = length(d);
          if (r < .9 && r > .001) slope += d / r * cos(r * 34. - wetTime * 4. + float(i)) * .085 * exp(-r * 4.);
        }
        vec3 N = normalize(vec3(-slope.x, 1., -slope.y));
        vec3 view = normalize(cameraPosition - wPos);
        float fres = .09 + .91 * pow(1. - clamp(dot(N, view), 0., 1.), 3.);
        vec4 m = mirrorVP * vec4(wPos, 1.);
        vec2 uv = m.xy / m.w + vec2(slope.x * .08, slope.y * .12);
        float pull = .012 + abs(slope.y) * .22;
        vec3 seen = textureLod(mirrorMap, uv, .3).rgb * .45
          + textureLod(mirrorMap, uv + vec2(0., pull), 1.).rgb * .2 + textureLod(mirrorMap, uv - vec2(0., pull), 1.).rgb * .2
          + textureLod(mirrorMap, uv - vec2(0., pull * 2.6), 2.).rgb * .15;
        vec3 color = vec3(.0016, .0038, .0052) * depth + seen * fres * 1.15;
        for (int i = 0; i < 8; i++) {
          vec3 L = lampPos[i] - wPos; float d2 = dot(L, L);
          float s = pow(max(dot(N, normalize(view + L * inversesqrt(d2))), 0.), 420.);
          color += lampCol[i] * s * 55. / (10. + d2);
        }
        // the thin pale wet line where the setts go under
        float line = smoothstep(.0, .035, depth) * smoothstep(.13, .05, depth);
        color += line * vec3(.05, .07, .08);
        float f = 1. - exp(-pow(range * fogDensity, 2.));
        gl_FragColor = vec4(mix(color, fogColor, f), max(mix(.0, .96, depth), line * .5));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const mesh = new T.Mesh(kit.own(new T.PlaneGeometry(x1 - x0, z1 - z0 + 1.6).rotateX(-Math.PI / 2)), material);
  mesh.position.set((x0 + x1) / 2, y, (z0 + z1 + 1.6) / 2);
  mesh.name = 'flood';
  mesh.renderOrder = 2;
  mesh.raycast = () => {};
  return mesh;
}
