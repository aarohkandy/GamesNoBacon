import * as T from 'three'

// The ship is five times longer than the playable deck. Bake orthographic
// depths of its static surfaces so even low graphics see the shadows of rigs,
// blocks and cranes. The second projection estimates open sky around each point.
function writeTriangle(depth, n, pa, pb, pc, v) {
  const x=v[pa],y=v[pa+1],z=v[pa+2]
  const a=v[pb]-x,b=v[pc]-x,c=v[pb+1]-y,d=v[pc+1]-y
  const df=a*d-b*c
  if(Math.abs(df)<.002)return
  const x1=Math.max(0,Math.ceil(Math.min(x,x+a,x+b)))
  const x2=Math.min(n-1,Math.floor(Math.max(x,x+a,x+b)))
  const y1=Math.max(0,Math.ceil(Math.min(y,y+c,y+d)))
  const y2=Math.min(n-1,Math.floor(Math.max(y,y+c,y+d)))
  if(x2<x1||y2<y1)return
  const dz1=v[pb+2]-z,dz2=v[pc+2]-z
  const du=d/df,dv=-c/df
  for(let j=y1;j<=y2;j++) {
    let u=((x1-x)*d-(j-y)*b)/df
    let w=((j-y)*a-(x1-x)*c)/df
    for(let i=x1+j*n,end=x2+j*n;i<=end;i++,u+=du,w+=dv) {
      if(u<-.0001||w<-.0001||u+w>1.0001)continue
      const h=z+u*dz1+w*dz2
      if(h>depth[i])depth[i]=h
    }
  }
}

function project(n,parts,matrix) {
  const depth=new Float32Array(n*n).fill(-300)
  const pt=new T.Vector3()
  for(const {geometry:g} of parts) {
    const p=g.attributes.position
    const vertices=new Float32Array(p.count*3)
    for(let i=0;i<p.count;i++) {
      pt.fromBufferAttribute(p,i).applyMatrix3(matrix)
      vertices[i*3]=(pt.x+.5)*n-.5
      vertices[i*3+1]=(pt.y+.5)*n-.5
      vertices[i*3+2]=pt.z
    }
    const indices=g.index.array
    for(let i=0;i<indices.length;i+=3) {
      writeTriangle(depth,n,indices[i]*3,indices[i+1]*3,indices[i+2]*3,vertices)
    }
  }
  return depth
}

export function bakeCarrier(parts,quality) {
  const n=quality==='low'?512:quality==='high'?1536:1024
  const sun=new T.Vector3(-64,45,-78).normalize()
  const u=new T.Vector3(-sun.z,0,sun.x).normalize()
  const v=u.clone().cross(sun)
  u.divideScalar(340)
  v.divideScalar(220)
  const lightSpace=new T.Matrix3().set(u.x,u.y,u.z,v.x,v.y,v.z,sun.x,sun.y,sun.z)
  const heightSpace=new T.Matrix3().set(1/178,0,0,0,0,1/270,0,1,0)
  const shade=project(n,parts,lightSpace)
  const roof=project(n,parts,heightSpace)
  // 1/128 metre and 1/256 metre steps stored in RG and BA respectively.
  const data=new Uint8Array(n*n*4)
  for(let i=0;i<n*n;i++) {
    const a=Math.max(0,32768+shade[i]*128),b=Math.max(0,32768+roof[i]*256)
    data[i*4]=a>>>8
    data[i*4+1]=a&255
    data[i*4+2]=b>>>8
    data[i*4+3]=b&255
  }
  const texture=new T.DataTexture(data,n,n)
  texture.name='Aphelion / static sunlight and sky openings'
  texture.needsUpdate=true
  return {uCarrierLight:{value:texture},uLightSpace:{value:lightSpace},uHeightSpace:{value:heightSpace}}
}

export const carrierLight = /* glsl */`
  uniform sampler2D uCarrierLight;
  uniform mat3 uLightSpace;
  uniform mat3 uHeightSpace;
  const vec2 unpackPair = vec2(256.,1.)*255.;
  float lightSample(vec2 uv, float depth) {
    float z=dot(texture2D(uCarrierLight,uv).rg,unpackPair)/128.-256.;
    return smoothstep(-.26,.08,depth-z);
  }
  float directShadow(vec3 pos,vec3 N) {
    vec2 pixel=1./vec2(textureSize(uCarrierLight,0));
    vec3 p=uLightSpace*(pos+N*max(.26,422.*pixel.x));
    vec2 uv=p.xy+.5;
    if(any(greaterThan(abs(p.xy),vec2(.49))))return 1.;
    #ifdef ECONOMY
      return lightSample(uv,p.z);
    #else
      vec2 origin=(floor(uv/pixel-.5)+.5)*pixel;
      vec2 f=clamp((uv-origin)/pixel,0.,1.);
      return mix(
        mix(lightSample(origin,p.z),lightSample(origin+vec2(pixel.x,0.),p.z),f.x),
        mix(lightSample(origin+vec2(0.,pixel.y),p.z),lightSample(origin+pixel,p.z),f.x),f.y);
    #endif
  }
  float skyExposure(vec3 p,vec3 N) {
    if(abs(p.x)>85.||abs(p.z)>130.)return 1.;
    vec3 s=uHeightSpace*(p+N*.67);
    vec2 st=s.xy+.5;
    float occlusion=0.;
    for(int i=0;i<4;i++) {
      vec2 delta=vec2((i&1)==0?1.:-1.,(i&2)==0?1.:-1.);
      float elevation=dot(texture2D(uCarrierLight,st+delta*vec2(.005,.003)).ba,unpackPair)/256.-128.;
      occlusion+=smoothstep(.02,2.2,elevation-s.z);
    }
    return 1.-.175*occlusion;
  }
`
