import * as T from 'three'
import { rainHeaders } from '../rain-surface.js'

// The pier and asphalt have a common waterline. Reuse the same mirror lens
// and frame, with anisotropic timber sheen broken up by the plank relief.
export function wetBoards(source) {
  const m=source.clone()
  m.metalness=.089
  m.roughness=.514
  const uniforms={
    deckMirror:{value:null},deckBlend:{value:0},deckTime:{value:0},
    deckProject:{value:new T.Matrix4()}
  }
  m.userData.pierUniforms=uniforms
  m.onBeforeCompile=p=>{
    Object.assign(p.uniforms,uniforms)
    const varying='varying vec3 timberPoint; varying vec4 timberClip;\n'
    p.vertexShader=varying+'uniform mat4 deckProject;\n'+p.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      timberPoint=position;
      timberClip=deckProject*vec4(position,1.);
    `)
    p.fragmentShader=varying+rainHeaders+'uniform sampler2D deckMirror;uniform float deckBlend,deckTime;\n'+p.fragmentShader
    p.fragmentShader=p.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      float stain=clamp((.45-roughnessFactor)*6.,0.,1.);
      float smoothWood=.63+.37*sin(timberPoint.z*283.+sin(timberPoint.x*5.+timberPoint.z*14.)*5.);
      float wetness=smoothstep(.14,.84,.68*stain+.32*smoothWood);
      roughnessFactor=mix(.432,.173,wetness);
      diffuseColor.rgb*=1.-.33*wetness;
    `).replace('#include <opaque_fragment>',`
      if(deckBlend>0. && timberClip.w>.05 && abs(timberPoint.y)<.003){
        vec2 u=.5+.5*timberClip.xy/timberClip.w;
        vec2 margin=min(u,1.-u);
        float border=smoothstep(.001,.036,min(margin.x,margin.y));
        float cosine=clamp(dot(normalize(vViewPosition),normal),.0,1.);
        float fresnel=.074+.69*pow(1.-cosine,2.56);
        vec2 ripple=dropSlope(timberPoint.xz*1.4,deckTime*1.42);
        vec3 n=normal*mat3(viewMatrix);
        vec2 split=ripple*.012+n.xz*vec2(.035,.11)+vec2(0.,.008*(smoothWood-.63));
        vec3 reflected=textureLod(deckMirror,clamp(u+split,vec2(.001),vec2(.999)),2.05-wetness*1.38).rgb;
        outgoingLight=mix(outgoingLight,reflected,fresnel*border*(.49+.49*wetness));
      }
      #include <opaque_fragment>
    `)
  }
  return m
}

export function pierThreshold(kit,spans,low){
  const f=kit.frame()
  for(const {z,d} of spans){
    f.box(-36.49,.005,z,1.196,.018,d,0x222722,'steel')
    const n=low?12:24
    for(let i=0;i<n;i++){
      const x=-37.038+1.096*i/(n-1)
      f.box(x,.022,z,.023,.013,d,0x757064,'trim')
    }
    for(const s of [-1,1]){
      const x=-36.49+s*.537
      f.box(x,.029,z,.127,.028,d,0xd29943,'trim')
      if(!low)for(let j=0;j<15;j++){
        const v=z+d*((j+.5)/15-.5)
        f.pipe(x,.046,v,.026,.01,0x514733,'trim',6)
      }
    }
    for(const s of [-1,1])f.box(-36.49,.034,z+s*(d*.5-.035),1.16,.03,.122,0x725438,'trim')
  }
}
