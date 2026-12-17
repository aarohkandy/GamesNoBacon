import * as T from 'three'

// A single seamless tile. Oxide and rain channels modulate the paint while the
// two fine slopes catch the harbor sky independently of the sun direction.
let grain:T.DataTexture|undefined
export function coastGrain(){
  if(grain)return grain
  const n=256, data=new Uint8Array(n*n*4)
  let seed=747707
  const random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  const texel=(v:number)=>Math.min(255,Math.max(0,Math.round(v)))
  function noise(w:number,h:number){
    const knots=Float32Array.from({length:w*h},()=>random()-.5)
    return (x:number,y:number)=>{
      const u=x*w/n,v=y*h/n,a=Math.floor(u),b=Math.floor(v)
      const x1=(a+1)%w,y1=(b+1)%h
      const s=(u-a)**2*(3-2*(u-a)),t=(v-b)**2*(3-2*(v-b))
      return ((1-s)*knots[b*w+a]+s*knots[b*w+x1])*(1-t)+((1-s)*knots[y1*w+a]+s*knots[y1*w+x1])*t
    }
  }
  const cloud=noise(8,8),pits=noise(71,51),trails=noise(86,6),fade=noise(9,3)
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=(i+j*n)*4
    const patina=cloud(i,j)*.52+pits(i,j)*.46
    const wash=trails(i,j)*.72+fade(i,j)*.54
    data[k]=texel(128+173*patina+60*(random()-.5))
    data[k+1]=texel(122+194*wash)
    data[k+2]=texel(128+181*(random()-.5))
    data[k+3]=texel(128+181*(random()-.5))
  }
  grain=new T.DataTexture(data,n,n)
  grain.wrapS=grain.wrapT=T.RepeatWrapping
  grain.magFilter=T.LinearFilter
  grain.generateMipmaps=true
  grain.minFilter=T.LinearMipmapLinearFilter
  grain.needsUpdate=true
  return grain
}

// Keep a normalized three-byte finish on each vertex instead of separating the
// city's static geometry by material. Large wall faces get expansion joints.
export function facadeFinish(mesh:T.Mesh, material:T.MeshStandardMaterial) {
  const {r,g,b}=material.color
  const brass=r>.4 && g>.18 && g<r*.88 && b<g*.65
  const enamel=b>r*1.22 && b>g*1.03 && r<.25
  const middle=[Math.abs(mesh.scale.x),Math.abs(mesh.scale.y),Math.abs(mesh.scale.z)].sort((a,b)=>a-b)[1]
  const wall=mesh.geometry instanceof T.BoxGeometry && middle>1.44
  const roughness=brass?.32:enamel?.43:wall?.71:Math.max(.4,Math.min(.8,material.roughness))
  const metal=brass?.49:enamel?.26:Math.max(.025,material.metalness)
  return [Math.round(roughness*255),Math.round(metal*255),wall?255:0]
}

export function coastalMaterial(){
  const material=new T.MeshStandardMaterial({vertexColors:true})
  material.onBeforeCompile=shader=>{
    shader.uniforms.coastGrain={value:coastGrain()}
    shader.vertexShader='attribute vec3 finish; varying vec3 vFinish; varying vec2 vCoast;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vFinish = finish;
      vec3 face = abs(normal);
      vCoast = face.y > max(face.x,face.z) ? position.xz : vec2(face.x > face.z ? position.z : position.x,position.y);
    `)
    shader.fragmentShader='uniform sampler2D coastGrain; varying vec3 vFinish; varying vec2 vCoast;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec4 salt = texture2D(coastGrain, vCoast * .49) - .5;
        vec2 stain = texture2D(coastGrain, vCoast * .093 + .3).rg - .5;
        vec2 seam = abs(fract(vCoast / vec2(2.4,1.2) + .5)-.5) * vec2(2.4,1.2);
        float pixel = max(.002, max(fwidth(vCoast.x),fwidth(vCoast.y)));
        float joint = vFinish.z * (1.-smoothstep(.003,.003+pixel,min(seam.x,seam.y))) * min(1.,.012/pixel);
        float wash = salt.y * .28 + stain.y * .72;
        diffuseColor.rgb *= clamp(.976 + salt.x * .32 + wash * .24 + stain.x * .3 - joint * .39,.49,1.24);
      `)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor = clamp(vFinish.x + salt.x*.13 + wash*.27 + joint*.12,.22,.92);')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor = vFinish.y;')
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec3 grit = vec3(salt.zw,salt.z * .31);
        normal = normalize(normal + mat3(viewMatrix)*grit*(.049 + .044*vFinish.z));
      `)
  }
  return material
}
