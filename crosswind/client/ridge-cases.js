import * as THREE from 'three'

// The pressed metal and the station steel share a mesh. Record distances
// in metres so a rubbed edge is the same width on every size of case.
export function caseFinish() {
  const faces = []
  function part(role) {
    return {batch:'metal',record:(start,w,h) => faces.push({start,w,h,role})}
  }
  const panel=part(1), rib=part(2), hardware=part(3)
  function install(mesh) {
    const {geometry,material}=mesh
    const count=geometry.getAttribute('position').count
    const edges=new Float32Array(count*4)
    const role=new Uint8Array(count)
    for (const f of faces) {
      const {start,w,h}=f
      edges.set([0,0,w,h, w,0,0,h, w,h,0,0, 0,h,w,0],start*4)
      role.fill(f.role,start,start+4)
    }
    geometry.setAttribute('caseEdges',new THREE.BufferAttribute(edges,4))
    geometry.setAttribute('casePart',new THREE.BufferAttribute(role,1))
    material.customProgramCacheKey=()=>'frostline-enamel'
    material.onBeforeCompile=shader=>{
      const varyings='varying vec4 vCaseEdges;\nvarying vec4 vCaseSurface;\n'
      shader.vertexShader=varyings+'attribute vec4 caseEdges;\nattribute float casePart;\n'+
        shader.vertexShader.replace('#include <project_vertex>', `
          #include <project_vertex>
          vCaseEdges = caseEdges;
          vec2 grainUV = abs(normal.y)>.5 ? position.xz : vec2(position.x+position.z,position.y);
          vCaseSurface = vec4(grainUV,casePart,position.y);`)
      shader.fragmentShader=varyings+shader.fragmentShader
        .replace('#include <color_fragment>', finish)
        .replace('#include <roughnessmap_fragment>', `
          #include <roughnessmap_fragment>
          if (vCaseSurface.z>.5) {
            roughnessFactor = clamp(roughnessFactor*.72+.065+soil*.32-.22*bare,.22,.91);
          }`)
        .replace('#include <metalnessmap_fragment>', `
          #include <metalnessmap_fragment>
          if (vCaseSurface.z>.5) metalnessFactor = mix(.095,.68,bare)*(1.-.52*soil);`)
        .replace('#include <normal_fragment_maps>', `
          #include <normal_fragment_maps>
          if (vCaseSurface.z>.5) {
            // Rolled enamel is smoother than the uncovered workshop steel.
            vec3 n = normalize(mix(nonPerturbedNormal,normal,.39+.54*bare+.21*soil));
            vec3 side = cross(viewMatrix[1].xyz,nonPerturbedNormal);
            normal = normalize(n + side * bend.x + cross(nonPerturbedNormal,side) * bend.y);
          }`)
    }
  }
  return {panel,rib,hardware,install}
}

const finish=/* glsl */ `
  #include <color_fragment>
  float bare=0., soil=0.;
  vec2 bend=vec2(0.);
  if (vCaseSurface.z>.5) {
    // Reuse the pitted steel scan at two scales. The vertical runoff uses
    // continuous world coordinates across all the folds in one sheet.
    vec2 panelUV = vCaseSurface.xy;
    vec3 grain = texture2D(roughnessMap,panelUV*vec2(.68,.57)).rgb;
    vec3 streak = texture2D(roughnessMap,panelUV*vec2(2.13,.163)+vec2(.31,.53)).rgb;
    float salt = smoothstep(.15,.66,streak.b*.79+grain.b*.58);
    float base = 1.-smoothstep(.065,.48+.32*salt,vCaseSurface.w);
    soil = base*(.18+.69*salt)+.11*salt;
    diffuseColor.rgb *= (.94+grain.b*.24)*(1.-soil*.65);
    diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.19,.143,.093),soil*.16);
    if (vCaseSurface.z>1.5) {
      bool latch=vCaseSurface.z>2.5;
      vec2 nearest=min(vCaseEdges.xy,vCaseEdges.zw);
      float abrasion=latch ? .004 : .006;
      vec2 span=max(fwidth(vCaseEdges.xy),vec2(.0008));
      vec2 width=vec2(abrasion*(.47+.82*grain.b+.51*salt));
      vec2 edge=1.-smoothstep(max(vec2(0.),width-span*.52),width+span*.52,nearest);
      edge*=min(vec2(1.),width*2./span);
      // Only patches of a pressed fold are abraded. Handles see more
      // frequent contact, which polishes the steel around the grip.
      float chipped=smoothstep(.26,.65,grain.b+.24*streak.b);
      float wear=latch ? .36+.42*chipped : .052+.69*chipped;
      bare = min(1.,max(edge.x,edge.y)*wear+(latch ? .18 : .0));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.56,.52,.435),bare*.88);
      vec2 roll=1.-smoothstep(vec2(0.),vec2(latch?.008:.012)+span*.5,nearest);
      bend = sign(vCaseEdges.xy-vCaseEdges.zw)*roll*.46*min(vec2(1.),.019/span);
    }
  }
`
