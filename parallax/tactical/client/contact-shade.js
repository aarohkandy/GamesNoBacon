// A depth-only contact pass in the final linear radiance resolve. Pairs of
// opposing taps are about a palm, a foot and an arm's length apart in view
// space. The horizon term rejects ground on the same plane as the receiver.
export const contactShade = /* glsl */ `
  uniform highp sampler2D fieldDepth;
  uniform vec2 inverseFocal;
  uniform vec2 texel;
  uniform vec2 clipPlanes;

  vec3 screenPoint(vec2 uv) {
    float d = texture2D(fieldDepth, uv).r;
    float metres = clipPlanes.x * clipPlanes.y /
      (clipPlanes.y - d * (clipPlanes.y - clipPlanes.x));
    return vec3((uv * 2. - 1.) * inverseFocal * metres, -metres);
  }
  float contact(vec2 uv) {
    vec3 eye = screenPoint(uv);
    vec3 tangentX = dFdx(eye);
    vec3 tangentY = dFdy(eye);
    vec3 n = normalize(cross(tangentX,tangentY));
    float z = -eye.z;
    if (z>58. || z<.16) return 1.;
    // Avoid false dark outlines where the derivative spans a silhouette.
    float footprint = texel.y * z * inverseFocal.y * 2.;
    float edge = max(abs(tangentX.z),abs(tangentY.z))/max(.001,footprint);
    if (edge>14.) return 1.;
    vec2 slope = .5 / (inverseFocal * z);
    vec2 axis = vec2(.802,.597);
    mat2 rotate = mat2(-.73737,.67549,-.67549,-.73737);
    float ao = 0.;
    for(int i=0;i<6;i++) {
      float radius = float(i)*.093 + .039;
      vec2 offset = axis * max(texel * 1.62, min(radius*slope, texel*47.));
      for(int k=0;k<2;k++) {
        vec2 q = uv + (k==0?offset:-offset);
        vec3 delta = screenPoint(q)-eye;
        float mag = dot(delta,delta);
        float horizon = max(0.,dot(n,delta)-.003-footprint*.22) * inversesqrt(mag+.00001);
        ao += max(0.,horizon-.055)*max(0.,1.-mag*1.45);
      }
      axis = rotate*axis;
    }
    return 1. - min(.48, ao*.173) * (1.-smoothstep(26.,58.,z));
  }
`
