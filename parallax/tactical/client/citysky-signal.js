import * as T from 'three'

// Broad halos use billboards in view space instead of a full-resolution bloom
// pass. The depth test allows steam flares to disappear behind the structures.
function bulbs(scene,flash) {
  const positions=[],corners=[],lamps=[],indices=[]
  const light=(x,y,z,size,tint,intensity=1)=>{
    const color=new T.Color(tint).multiplyScalar(intensity)
    const start=positions.length/3
    for(let i=0;i<4;i++){
      positions.push(x,y,z)
      corners.push(i===0||i===3?-1:1,i<2?-1:1)
      lamps.push(color.r,color.g,color.b,size)
    }
    indices.push(start,start+1,start+2,start,start+2,start+3)
  }
  // Read the warning caps of the physical roof masts, rather than duplicating
  // the district's random layout and allowing lamps to drift off their masts.
  for(const obj of scene.children) {
    if(!obj.name.startsWith('Rain District / skyline sector '))continue
    const {position,cladding,color}=obj.geometry.attributes
    // Rim light scattered by the rain. Sample the actual emitting ribbons so
    // their bloom follows even the tapered and inclined parts of a crown.
    const ray=new T.Color()
    for(let j=0;j<cladding.count;j++){
      if(cladding.getX(j)!==7||position.getY(j)<18)continue
      if((j+Math.floor(cladding.getY(j)))%17!==0)continue
      const x=position.getX(j),z=position.getZ(j)
      if(x*x+z*z>135*135)continue
      ray.fromBufferAttribute(color,j)
      light(x*.996,position.getY(j)+.08,z*.996,3.35,ray,.48)
    }
    let i=0
    while(i<cladding.count){
      if(cladding.getX(i)!==6){i++;continue}
      light(position.getX(i)+.14,position.getY(i)+.34,position.getZ(i),2.8,0xff3e28,.96)
      while(i<cladding.count&&cladding.getX(i)===6)i++
    }
  }
  for(let j=-4;j<=4;j++){
    const u=j*18
    light(u,8.86,-43.34,3.2,0xfd8d42,.59)
    light(u,11.16,44.94,3,0x6ee6ff,.44)
    light(-42,-3.3,u,2.9,0xf89b62,.54)
    light(45.72,11.22,u,2.8,0x59e6ff,.49)
  }
  for(let i=0;i<16;i++){
    const a=Math.PI*2*i/16
    light(39+6.24*Math.cos(a),38+6.24*Math.sin(a),78.77,2.15,0x8cf5ff,.65)
  }
  light(-132,180.5,-262,14,0xff3528,1.45)
  for(let j=0;j<25;j++){
    const a=j*Math.PI*2/25
    light(-132+24*Math.cos(a),145,-262+24*Math.sin(a),23,0xffc683,.67)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('corner',new T.Float32BufferAttribute(corners,2))
  geometry.setAttribute('lamp',new T.Float32BufferAttribute(lamps,4))
  geometry.setIndex(indices)
  const glow=new T.Mesh(geometry,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{flash},
    vertexShader:`
      attribute vec2 corner;
      attribute vec4 lamp;
      varying vec2 radial;
      varying vec3 tint;
      void main(){
        vec4 p=viewMatrix*vec4(position,1.);
        p.xy+=corner*lamp.w;
        radial=corner;
        tint=lamp.rgb*(1.-.71*smoothstep(48.,185.,-p.z));
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec2 radial;
      varying vec3 tint;
      uniform float flash;
      void main(){
        float d=length(radial);
        float glow=max(0.,1.-d);
        float rays=.11*pow(max(0.,1.-abs(radial.y)*9.),3.)*glow;
        float a=max(0.,glow*glow*(.28+.52*exp(-d*16.))+rays);
        gl_FragColor=vec4(tint,a*(1.-.25*flash));
      }`,
  }))
  glow.renderOrder=11
  glow.name='Rain District / coronas'
  scene.add(glow)
}

function turbine(scene) {
  // The canopy's interior is actually open. Light from the storm passes
  // between the rotating stator blades and the nearest lamp strip.
  const rotor=new T.Group()
  rotor.position.set(39,38,78.24)
  rotor.name='Rain District / crown turbine'
  const bronze=new T.MeshStandardMaterial({color:0xa78a68,roughness:.37,metalness:.79})
  const cool=new T.MeshBasicMaterial({color:new T.Color(0x6adff4).multiplyScalar(2.1)})
  const band=new T.Mesh(new T.TorusGeometry(6.3,.097,6,80),cool)
  rotor.add(band)
  const blades=new T.InstancedMesh(new T.BoxGeometry(.59,4.63,.105),bronze,29)
  const hub=new T.Mesh(new T.CylinderGeometry(1.03,1.34,1.62,36),bronze)
  hub.rotation.x=Math.PI/2
  const indicator=new T.Mesh(new T.TorusGeometry(.8,.092,6,36),cool)
  indicator.position.z=.82
  const tmp=new T.Object3D()
  for(let i=0;i<29;i++){
    const a=i*Math.PI*2/29
    tmp.position.set(-3.55*Math.sin(a),3.55*Math.cos(a),0)
    tmp.rotation.set(.02,.78,a-.23,'ZXY')
    tmp.updateMatrix()
    blades.setMatrixAt(i,tmp.matrix)
  }
  rotor.add(blades,hub,indicator)
  scene.add(rotor)
  return rotor
}

function fork(scene,random,flash) {
  const vertices=[]
  const branch=(x,y,z,size,spread,levels)=>{
    for(let i=0;i<size;i++) {
      const dx=(random()-.5)*spread
      const dy=-(.33+random())*spread*.67
      const dz=(random()-.5)*spread*.32
      vertices.push(x,y,z,x+dx,y+dy,z+dz)
      x+=dx;y+=dy;z+=dz
      if(levels>0&&random()<.10)branch(x,y,z,7+Math.floor(8*random()),spread*.61,levels-1)
    }
  }
  branch(24,92,-122,48,3.3,2)
  branch(-29,87,115,39,3.3,2)
  const geom=new T.BufferGeometry()
  geom.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  const bolt=new T.LineSegments(geom,new T.LineBasicMaterial({
    color:0xe4f1ff,depthWrite:false,transparent:true,blending:T.AdditiveBlending,fog:false,
  }))
  bolt.name='Rain District / sheet lightning'
  bolt.renderOrder=10
  scene.add(bolt)
  return ()=>{
    bolt.visible=flash.value>.47
    bolt.material.opacity=Math.max(0,flash.value-.47)
  }
}

export function buildSignals(scene,uniforms,random) {
  bulbs(scene,uniforms.flash)
  const rotor=turbine(scene)
  const strobe=fork(scene,random,uniforms.flash)
  return time=>{
    rotor.rotation.z=-time*.38
    strobe()
  }
}
