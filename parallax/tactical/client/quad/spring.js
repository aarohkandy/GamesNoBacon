import * as T from 'three'
import { seeded } from '../bay-surfaces.js'

// Curled, asymmetric petals. The vertex stage follows the same field of
// gusts across the lawn, then adds the flutter of each individual petal.
export function petals(group,low){
  const rand=seeded(72420)
  const count=low?310:1610
  const centers=[],uv=[],pos=[],indices=[]
  const points=[[-.19,-.98],[-.91,-.09],[-1,.61],[-.43,.97],
    [0,.79],[.52,.98],[.91,.48],[.73,-.29]]
  for(let i=0;i<count;i++){
    const x=rand()*38-19,y=rand()*7.1,z=rand()*43+2
    const size=.012+rand()*.014,first=pos.length/3
    for(const [a,b] of [[0,0],...points]){
      centers.push(x,y,z)
      uv.push(a,b)
      pos.push(a*size*.76,size*(.32*a*a+.14*b*b),size*b)
    }
    for(let j=0;j<points.length;j++)indices.push(first,first+j+1,first+1+(j+1)%points.length)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('source',new T.Float32BufferAttribute(centers,3))
  g.setIndex(indices)
  const t={value:0}
  const m=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{clock:t},
    vertexShader:`
      attribute vec3 source;
      uniform float clock;
      varying vec3 ink;
      mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
      void main(){
        float age=clock*(.43+.37*fract(source.y*4.7));
        float phase=mod(source.y+age,7.10);
        float spin=age*4.08+source.z;
        float sway=sin(.8*age+.34*source.x+.14*source.z);
        vec3 here=vec3(source.x+phase*.32+.87*sway,7.1-phase,
          source.z+cos(age*.67+source.x)*1.6+cos(spin)*.14);
        vec3 vertex=position;
        vertex.xy=rot(spin)*vertex.xy;
        vertex.xz=rot(source.z*.22+.2*spin)*vertex.xz;
        vertex.zy=rot(sway+sin(spin)*.81)*vertex.zy;
        float fade=smoothstep(0.,.49,phase)*(1.-smoothstep(6.61,7.1,phase));
        vec3 p=here+vertex*fade;
        ink=mix(vec3(.92,.194,.237),vec3(1.5,1.12,1.09),uv.y*.42+.58)*(.82+.39*abs(cos(spin)));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader:`
      varying vec3 ink;
      void main(){
        gl_FragColor=vec4(ink,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  })
  const mesh=new T.Mesh(g,m)
  mesh.frustumCulled=false
  mesh.userData.skipDeckReflection=true
  mesh.name='UW / spring wind'
  group.add(mesh)
  return (time,camera,reduced)=>{
    mesh.visible=camera.position.z> -62
    t.value=time
    g.setDrawRange(0,Math.floor(reduced?count/3:count)*points.length*3)
  }
}

export function mist(){
  const c=document.createElement('canvas')
  c.width=c.height=64
  const ctx=c.getContext('2d')
  const g=ctx.createRadialGradient(32,32,0,32,32,32)
  g.addColorStop(0,'#fff')
  g.addColorStop(.3,'#ffffffc5')
  g.addColorStop(.8,'#ffffff42')
  g.addColorStop(1,'#ffffff00')
  ctx.fillStyle=g
  ctx.fillRect(0,0,64,64)
  return new T.CanvasTexture(c)
}
