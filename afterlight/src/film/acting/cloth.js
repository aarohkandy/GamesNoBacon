// Cloth that is not vinyl: creases and weave in the normal, patchy roughness, rubbed and damp areas.
// Everything is laid out in bind space, so it stays put on the body while she moves.
import * as T from 'three';

// rough, roughness swing, weave slope, crease slope, weave tiles per metre, colour mottle
/** @type {[RegExp, number[]][]} */
const KINDS = [
  [/^(oilskin|waxed)/, [.68, .24, .16, .42, 22, .3]],
  [/^(wool|knit)/, [.94, .06, .7, .3, 15, .34]],
  [/^(canvas|drill|jacket|trousers|collar|belt|trim)/, [.86, .12, .45, .34, 24, .3]],
  [/^boots/, [.56, .34, .2, .22, 16, .36]],
];

let noise;
function noiseTexture() {
  if (noise) return noise;
  const N = 256;
  let s = 9;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const octave = cells => {
    const g = Float32Array.from({length:cells * cells}, rand);
    const at = (a, b) => g[(b % cells) * cells + a % cells];
    return (x, y) => {
      const u = x / N * cells, v = y / N * cells, i = Math.floor(u), j = Math.floor(v);
      let a = u - i, b = v - j;
      a *= a * (3 - 2 * a); b *= b * (3 - 2 * b);
      return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
    };
  };
  const coarse = [octave(5), octave(11), octave(23)], fine = [octave(48), octave(96)];
  const height = (x, y) => {
    x = (x + N) % N; y = (y + N) % N;
    return .55 * coarse[0](x, y) + .3 * coarse[1](x, y) + .15 * coarse[2](x, y);
  };
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = (y * N + x) * 4;
    data[o] = T.MathUtils.clamp(128 + (height(x + 2, y) - height(x - 2, y)) * 900, 0, 255);
    data[o + 1] = T.MathUtils.clamp(128 + (height(x, y + 2) - height(x, y - 2)) * 900, 0, 255);
    data[o + 2] = 255 * (.6 * fine[0](x, y) + .4 * fine[1](x, y));
    data[o + 3] = 255 * height(x, y);
  }
  noise = new T.DataTexture(data, N, N);
  noise.wrapS = noise.wrapT = T.RepeatWrapping;
  noise.magFilter = T.LinearFilter;
  noise.minFilter = T.LinearMipmapLinearFilter;
  noise.generateMipmaps = true;
  noise.anisotropy = 4;
  noise.needsUpdate = true;
  return noise;
}

const PARS = `
uniform sampler2D uNoise; uniform vec4 uCloth; uniform vec2 uGrain;
varying vec3 vRest, vRestN;
#define TRI(sc) (texture2D(uNoise,vRest.zy*(sc))*bw.x + texture2D(uNoise,vRest.xz*(sc))*bw.y + texture2D(uNoise,vRest.xy*(sc))*bw.z)
`;
const COLOUR = `
#include <map_fragment>
vec3 bw = pow(abs(normalize(vRestN)), vec3(4.)); bw /= bw.x+bw.y+bw.z;
float broad = TRI(2.3).a, mid = TRI(9.).a, fleck = TRI(uGrain.x*.5).b;
diffuseColor.rgb *= 1. + uGrain.y*(broad-.5)*1.6 + uGrain.y*(mid-.5) + .28*(fleck-.5);
float rubbed = smoothstep(.56,.74,mid) * smoothstep(.45,.7,broad);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb,vec3(.33)))*1.5+.012, rubbed*.35);
diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb,vec3(.3,.59,.11))), diffuseColor.rgb, .82); // worn dye, not toy paint
float damp = smoothstep(1.05,.55,vRest.y + (broad-.5)*.5);
diffuseColor.rgb *= 1. - .32*damp;
`;
const ROUGH = `
float roughnessFactor = clamp(uCloth.x + uCloth.y*((mid-.5)*2.2 + (broad-.5)*1.4) + .22*rubbed - .14*damp + .12*(fleck-.5), .3, 1.);
`;
const BUMP = `
#include <normal_fragment_maps>
{
  vec3 grad = vec3(0.);
  #define SLOPE(su,sv,k) { vec2 ax=texture2D(uNoise,vRest.zy*vec2(su,sv)).rg*2.-1., ay=texture2D(uNoise,vRest.xz*vec2(su,sv)).rg*2.-1., az=texture2D(uNoise,vRest.xy*vec2(su,sv)).rg*2.-1.; \\
    grad += (k)*(bw.x*vec3(0.,ax.y,ax.x) + bw.y*vec3(ay.x,0.,ay.y) + bw.z*vec3(az.x,az.y,0.)); }
  SLOPE(2.2, 7.5, uCloth.w)  // creases run round the body
  SLOPE(5., 3., uCloth.w*.45)
  SLOPE(uGrain.x, uGrain.x, uCloth.z)
  vec3 dpx=dFdx(-vViewPosition), dpy=dFdy(-vViewPosition);
  float hx=dot(grad,dFdx(vRest)), hy=dot(grad,dFdy(vRest));
  vec3 r1=cross(dpy,normal), r2=cross(normal,dpx);
  float det=dot(dpx,r1);
  normal = normalize(abs(det)*normal - sign(det)*(hx*r1+hy*r2));
}
`;

/** Swap this mesh's material for a woven one if it is cloth or boot leather. Returns it, to dispose. */
export function dress(mesh) {
  const kind = KINDS.find(([name]) => name.test(mesh.material.name));
  if (!kind) return null;
  const [rough, swing, weave, crease, tiles, mottle] = kind[1];
  const material = mesh.material.clone();
  material.roughness = rough;
  material.envMapIntensity = .55;
  const uniforms = {uNoise:{value:noiseTexture()}, uCloth:{value:new T.Vector4(rough, swing, weave, crease)}, uGrain:{value:new T.Vector2(tiles, mottle)}};
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest, vRestN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; vRestN = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>' + PARS)
      .replace('#include <map_fragment>', COLOUR)
      .replace('#include <roughnessmap_fragment>', ROUGH)
      .replace('#include <normal_fragment_maps>', BUMP);
  };
  material.customProgramCacheKey = () => 'cloth-1';
  mesh.material = material;
  return material;
}
