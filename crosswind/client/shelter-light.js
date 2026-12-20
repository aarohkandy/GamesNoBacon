import * as THREE from 'three'
import { traceShelter } from './light-trace.js'

const {clamp,smoothstep,lerp} = THREE.MathUtils
const size = 320, scale = size/80
const stride = size * size * 4

// Floor, chest and upper wall samples occupy consecutive 80 m squares.
// A 2D texture also works on devices limited to 256 texels per 3D axis.
// Sample no further than the outer texel centre at a slice boundary.
export const readShelter = /* glsl */ `
  uniform sampler2D shelterMap;
  vec3 shelterUV(vec3 point) {
    vec2 uv = clamp(point.xz/80.+.5,vec2(.5/320.),vec2(1.-.5/320.));
    float slice = clamp((point.y-.12)/1.38,0.,1.) + clamp((point.y-1.5)/1.7,0.,1.);
    float layer = min(1.,floor(slice));
    uv.y = (uv.y+layer)/3.;
    return vec3(uv,slice-layer);
  }
  vec4 shelterAt(vec3 point) {
    vec3 uv = shelterUV(point);
    vec4 field = texture2D(shelterMap,uv.xy);
    if (field.a == 0.) return vec4(1.,0.,0.,0.);
    float ceiling = field.a*(255./32.);
    if (uv.z>0.) field = mix(field,texture2D(shelterMap,uv.xy+vec2(0.,1./3.)),uv.z);
    return mix(field,vec4(1.,0.,0.,0.),smoothstep(ceiling,ceiling+.35,point.y));
  }
`

export function shelterLight(boxes, lights = []) {
  const {data,directions,width,height} = traceShelter(boxes,lights,{size,extent:80})
  const map = new THREE.DataTexture(data,width,height)
  const direction = new THREE.DataTexture(directions,width,height,THREE.RGFormat)
  map.name = 'Traced daylight and fixtures'
  direction.name = 'Visible area light direction'
  for (const texture of [map,direction]) {
    texture.minFilter = texture.magFilter = THREE.LinearFilter
    texture.needsUpdate = true
  }

  // Same trilinear interpolation for the camera-local hands and gun as for
  // the rest of the world. These reads never need a scene intersection.
  function at(x,y,z,toward) {
    const u=clamp((x+40)*scale-.5,0,size-1), v=clamp((z+40)*scale-.5,0,size-1)
    const i=Math.min(size-2,Math.floor(u)), j=Math.min(size-2,Math.floor(v))
    const a=u-i, b=v-j
    const slice=clamp((y-.12)/1.38,0,1) + clamp((y-1.5)/1.7,0,1)
    const layer=Math.min(1,Math.floor(slice))
    const offset=layer*stride+(i+j*size)*4
    function plane(o,buffer=data,channels=4) {
      const p=o+size*channels
      return lerp(lerp(buffer[o],buffer[o+channels],a),lerp(buffer[p],buffer[p+channels],a),b)
    }
    toward?.set(0,1,0)
    const roof=plane(offset+3)/32
    const under=roof ? 1-smoothstep(y,roof,roof+.35) : 0
    if (!under) return {sky:1,lamp:0,warm:0,cool:0}
    function sample(c) {
      return lerp(plane(offset+c),plane(offset+c+stride),slice-layer)/255
    }
    const warm=sample(1)*under, cool=sample(2)*under
    if (toward && warm+cool>0) {
      const axis = c => {
        const o=offset/2+c
        return (lerp(plane(o,directions,2),plane(o+stride/2,directions,2),slice-layer)-128)/127
      }
      const dx=axis(0), dz=axis(1)
      toward.set(dx,Math.sqrt(Math.max(0,1-dx*dx-dz*dz)),dz)
    }
    return {sky:1-under*(1-sample(0)),lamp:warm+cool,warm,cool}
  }
  const patched = new WeakSet()
  function install(group) {
    group.traverse(mesh=>{
      const mat = mesh.material
      if (mat?.uniforms?.shelterMap) mat.uniforms.shelterMap.value = map
      if (!mat?.isMeshStandardMaterial || patched.has(mat)) return
      if (mesh.name.endsWith(' / glow') || mesh.name.endsWith(' / lightPool')) return
      patched.add(mat)
      const compile = mat.onBeforeCompile
      const key = mat.customProgramCacheKey()
      mat.customProgramCacheKey = () => key+'-covered'
      mat.onBeforeCompile = (shader, renderer) => {
        compile.call(mat,shader,renderer)
        shader.uniforms.shelterMap = {value:map}
        shader.uniforms.shelterDirection = {value:direction}
        shader.vertexShader = 'varying vec3 vShelterPoint;\n'+shader.vertexShader.replace(
          '#include <project_vertex>', `
            #include <project_vertex>
            vShelterPoint=(modelMatrix*vec4(transformed,1.)).xyz;
            // Sample on the exposed side of fixed cover, after skinning.
            vShelterPoint+=.12*transformNormalByInverseViewMatrix(transformedNormal,viewMatrix);`)
        shader.fragmentShader = 'varying vec3 vShelterPoint;\nuniform sampler2D shelterDirection;\n'+readShelter+
          shader.fragmentShader.replace('#include <lights_fragment_end>', indoorLight)
      }
      mat.needsUpdate=true
    })
  }
  return {map,at,install}
}

const indoorLight = /* glsl */ `
  #include <lights_fragment_end>
  vec4 coverage = shelterAt(vShelterPoint);
  float outdoor = coverage.r;
  float fixture = min(1.,coverage.g+coverage.b);
  float outsideFill = mix(.125,1.,pow(outdoor,.76));
  reflectedLight.indirectDiffuse *= outsideFill;
  reflectedLight.indirectSpecular *= mix(.056,1.,outdoor);
  // Preserve the dynamic contribution of a visible lamp, fire or flash.
  // Occluded surfaces receive only the weaker scattered light.
  reflectedLight.directDiffuse *= mix(.14+.21*fixture,1.,outdoor);
  reflectedLight.directSpecular *= mix(.19+.24*fixture,1.,outdoor);
  totalEmissiveRadiance *= mix(.31,1.,outdoor);
  if (fixture>0.) {
    vec3 pool = coverage.g * vec3(1.,.685,.435) + coverage.b * vec3(.51,.72,1.);
    vec3 uv = shelterUV(vShelterPoint);
    vec2 h = texture2D(shelterDirection,uv.xy).rg;
    if (uv.z>0.) h = mix(h,texture2D(shelterDirection,uv.xy+vec2(0.,1./3.)).rg,uv.z);
    h = (h*255.-128.)/127.;
    vec3 toward = mat3(viewMatrix)*vec3(h.x,sqrt(max(0.,1.-dot(h,h))),h.y);
    float facing = saturate(dot(normal,toward));
    reflectedLight.indirectDiffuse += material.diffuseColor * pool * (.32+.88*facing);
    // Broad ceiling reflections on wet or brushed metal follow the view.
    vec3 mirror = reflect(-normalize(vViewPosition),normal);
    float shine = saturate(dot(mirror,toward));
    reflectedLight.indirectSpecular += material.specularColor * pool *
      (.07+.72*shine*shine*(1.-material.roughness));
  }
`
