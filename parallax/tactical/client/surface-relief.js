// Reconstruct a surface gradient in view space. Screen derivatives include
// projection, skinning, mirrored hands and the changing scale of each fold.
// The height comes from the mip-filtered material texel already in the draw.
export function relief(shader, height) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `
    #include <normal_fragment_maps>
    float grainHeight = ${height};
    vec3 tx = -dFdx(vViewPosition), ty = -dFdy(vViewPosition);
    vec3 u = cross(ty, normal), v = cross(normal, tx);
    float det = dot(tx, u);
    vec3 slope = u * dFdx(grainHeight) + v * dFdy(grainHeight);
    normal = normalize(normal - sign(det) * slope / max(abs(det), 1.e-10));
  `)
}
