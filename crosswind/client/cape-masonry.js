import { BufferAttribute } from 'three'
import { SCAN_METRES, scanMaps } from './materials.js'

// Adjacent faces share a world projection. Local distances give the cut
// pieces their own rolled arrises without cutting the courses at every UV seam.
function mapFaces(geometry, metres,wall) {
  const { position, uv } = geometry.attributes
  const edges = new Float32Array(position.count*4)
  const span = (a,b) => Math.hypot(position.getX(b)-position.getX(a),
    position.getY(b)-position.getY(a),position.getZ(b)-position.getZ(a))
  for (let i=0;i<position.count;i+=4) {
    const w=span(i,i+1), h=span(i,i+3)
    edges.set([0,0,w,h, w,0,w,h, w,h,w,h, 0,h,w,h],i*4)
    // Stagger the first course from one street wall to the next. Each
    // cut starts on a bed joint in the original fourteen-course scan.
    const offset=wall ? 0 : Math.floor(position.getX(i)*2.71+position.getZ(i)*1.66)%14/14
    for (let j=i;j<i+4;j++) uv.setXY(j,uv.getX(j)*4/metres,uv.getY(j)*4/metres+offset)
  }
  geometry.setAttribute('cutFace',new BufferAttribute(edges,4))
}

// The coloured limewash follows the existing town palette. Only patches
// just above the stone course have lost paint down to their brick backing.
const lime = /* glsl */ `
  #include <color_fragment>
  vec2 tile = vMapUv;
  vec3 worn = texture2D(map,tile).rgb;
  float flake = clamp(worn.g * 5.9,.16,1.67);
  vec2 patchUV = mat2(.29,.14,-.14,.29)*tile+vec2(.23,.79);
  float patchTone = clamp(texture2D(brickFace,patchUV).g*4.4,.04,1.6);
  float limeGrain = clamp(texture2D(limeFace,tile*.807+vec2(.13,.31)).g*10.6,.24,1.6);
  float renderDepth = smoothstep(.46,1.5,min(vCut.z,vCut.w));
  float damp = renderDepth*(1.-smoothstep(.65,1.22+.33*patchTone,vHeight));
  float dust = max(0., .95-patchTone);
  float scar = damp*smoothstep(.16,.72,dust+.25*(1.-flake)+.17*(1.-limeGrain));
  diffuseColor.rgb *= .86+(.047+.048*renderDepth)*(flake-.92)+.086*(patchTone-.79)+.18*(limeGrain-1.);
  diffuseColor.rgb *= vec3(1.) - vec3(.105,.14,.187)*damp*(.48+dust);
  vec3 oldBrick = texture2D(brickFace,tile*1.2).rgb;
  vec3 core = clamp(oldBrick*vec3(1.49,1.66,2.14),.056,.89);
  diffuseColor.rgb = mix(diffuseColor.rgb,core,scar*.9);
`

const dressedStone = /* glsl */ `
  #include <color_fragment>
  vec3 rock = texture2D(map,vMapUv).rgb;
  // Long blocks at ground level retain their mortar. The narrow frames
  // and lintels were cut from dressed stone and have smoother faces.
  float course = smoothstep(.19,.48,min(vCut.z,vCut.w));
  vec3 grain = clamp(rock*vec3(11.5,15.4,27.),.13,1.46);
  vec2 inset = min(vCut.xy,vCut.zw-vCut.xy);
  float edge = min(inset.x,inset.y);
  float soft = max(.001,fwidth(edge));
  float polish = 1.-smoothstep(.004,.014+soft,edge);
  float wet = (1.-smoothstep(.015,.21+grain.r*.16,vHeight));
  float patina = texture2D(map,vMapUv*.413+vec2(.071,.51)).g;
  diffuseColor.rgb *= mix(vec3(.87),grain,.24+.4*course);
  diffuseColor.rgb *= clamp(.87+patina*2.1,.77,1.13);
  diffuseColor.rgb *= (1.-wet*vec3(.29,.24,.18))*(1.+.125*polish);
`

export function finishMasonry(mesh,kind,low) {
  const wall=kind==='plaster'
  const material=mesh.material
  const brick=wall ? scanMaps('masonry') : null
  Object.assign(material,scanMaps(kind))
  mapFaces(mesh.geometry,SCAN_METRES[kind],wall)
  material.normalScale.setScalar(wall ? .28 : .69)
  material.aoMapIntensity=wall ? .68 : .56
  material.roughness=.99
  const limeFace=wall ? scanMaps('concrete').map : null
  material.customProgramCacheKey=()=> 'solis-'+kind+(low ? '-low':'')
  material.onBeforeCompile = shader => {
    const fields='varying vec4 vCut;\nvarying float vHeight;\n'
    shader.vertexShader=fields+'attribute vec4 cutFace;\n'+shader.vertexShader
      .replace('#include <project_vertex>', '#include <project_vertex>\nvCut=cutFace; vHeight=position.y;')
    if (wall) {
      shader.uniforms.brickFace={value:brick.map}
      shader.uniforms.brickNormal={value:brick.normalMap}
      shader.uniforms.limeFace={value:limeFace}
    }
    shader.fragmentShader=fields+(wall?'uniform sampler2D brickFace, brickNormal, limeFace;\n':'')+
      shader.fragmentShader.replace('#include <map_fragment>','')
        .replace('#include <color_fragment>',wall?lime:dressedStone)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n'+
          (wall ? 'roughnessFactor = mix(roughnessFactor,.97,scar);'
            : 'roughnessFactor = max(.43,roughnessFactor-.19*polish-.18*wet);'))
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n'+
          (wall ? `
            normal = normalize(mix(nonPerturbedNormal, normal, .23+.77*renderDepth));
            vec3 broken = texture2D(brickNormal,vMapUv*1.2).xyz*2.-1.;
            normal = normalize(mix(normal,tbn*broken,.73*scar));` : `
            normal = normalize(mix(nonPerturbedNormal, normal, .32+.68*course));`))
  }
}
