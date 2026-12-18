import * as T from 'three'

export const pianoNotes=[22,29,26,25]

// Four keys are separate from the merged keybed. Pivot them about the
// fallboard only when the player approaches the lower-deck piano.
function keyboard(scene) {
  const mesh=new T.InstancedMesh(new T.BoxGeometry(.274,.042,.045),
    new T.MeshStandardMaterial({color:0xfff4d6,roughness:.51}),pianoNotes.length)
  mesh.name='S.S. Luna / keys'
  const dummy=new T.Object3D()
  function position(i,depth){
    dummy.position.set(-13.597,.881-.019*depth,-110-(pianoNotes[i]-25.5)*.0464)
    dummy.rotation.z=-.14*depth
    dummy.updateMatrix()
    mesh.setMatrixAt(i,dummy.matrix)
  }
  for(let i=0;i<pianoNotes.length;i++)position(i,0)
  mesh.computeBoundingSphere()
  scene.add(mesh)
  let playing=false
  return (time,camera)=>{
    const p=camera.position
    const near=Math.hypot(p.x+13.8,p.z+110,p.y-1.3)<3.2 && p.y<2.61 && p.x>-14.1
    if(!near&&!playing)return
    playing=near
    for(let i=0;i<pianoNotes.length;i++){
      const t=(time+i*.579)%3.81
      const hit=near?T.MathUtils.smoothstep(t,0,.089)*(1-T.MathUtils.smoothstep(t,.31,.48)):0
      position(i,hit)
    }
    mesh.instanceMatrix.needsUpdate=true
  }
}

// The optical axis stays over open water. Fade the edges of the shaft by
// view angle rather than rendering a hard-sided cone against the hills.
function lightkeeper(scene,low){
  const shaft=new T.CylinderGeometry(5.34,.677,84,low?12:24,1,true)
  shaft.rotateX(-Math.PI/2)
  shaft.translate(0,0,-42)
  const mist=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      varying float distanceDown;
      varying float facing;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        facing=abs(dot(normalize(normalMatrix*normal),normalize(-p.xyz)));
        distanceDown=clamp(-position.z/84.,0.,1.);
        gl_Position=projectionMatrix*p;
      }
    `,
    fragmentShader:`
      varying float distanceDown;
      varying float facing;
      void main(){
        float near=1.-smoothstep(.0,.14,distanceDown);
        float dust=pow(facing,1.8)*(1.-smoothstep(.0,1.,distanceDown));
        gl_FragColor=vec4(1.,.83,.57,(.107+near*.12)*dust);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  })
  const beam=new T.Mesh(shaft,mist)
  beam.name='Fort Point / beam'
  beam.position.set(-43.3,9.74,-129.2)
  scene.add(beam)
  return time=>{
    beam.rotation.set(-.101,Math.sin(time*.272+.54)*1.26,0,'YXZ')
  }
}

export function ferryMotions(scene,low){
  const piano=keyboard(scene),light=lightkeeper(scene,low)
  return (time,camera)=>{
    light(time)
    piano(time,camera)
  }
}
