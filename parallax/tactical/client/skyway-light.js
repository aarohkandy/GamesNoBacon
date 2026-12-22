import * as T from 'three'

// Prepaint four directional panels into a single atlas. The roadway has its
// own slate/green navigation system, distinct from the shopfront advertising.
function directionPanels(low){
  const atlas=document.createElement('canvas')
  const scale=low?.5:1
  atlas.width=atlas.height=1024*scale
  const c=atlas.getContext('2d')
  c.scale(scale,scale)
  c.textBaseline='middle'
  const panels=[['07','SKYPORT','EXIT  2  •  ARRIVALS'],['18','EAST QUAY','EXIT  8  •  DOCKS'],
    ['N4','OLD CITY','EXPRESS  •  NORTH'],['27','SKYWAY','R A I N    D I S T R I C T']]
  for(let i=0;i<4;i++){
    c.save()
    c.translate(0,i*256)
    const [route,name,sub]=panels[i]
    const base=c.createLinearGradient(0,0,0,256)
    base.addColorStop(0,i<2?'#157467':'#166593')
    base.addColorStop(1,i<2?'#023d40':'#052843')
    c.fillStyle=base
    c.fillRect(0,0,1024,256)
    c.strokeStyle='#c0e2d7'
    c.lineWidth=6
    c.strokeRect(12,12,1000,232)
    c.fillStyle='#ffbe50'
    c.fillRect(38,37,170,182)
    c.textAlign='center'
    c.fillStyle='#071c26'
    c.font='900 108px Arial,sans-serif'
    c.fillText(route,123,133,158)
    c.textAlign='left'
    c.fillStyle='#ecf7ef'
    c.font='bold 118px Arial,sans-serif'
    c.fillText(name,244,101,582)
    c.fillStyle='#abd6ce'
    c.font='bold 45px Arial,sans-serif'
    c.fillText(sub,248,193,564)
    c.translate(916,128)
    c.rotate(i===0||i===3?Math.PI/4:i===1?-Math.PI/4:0)
    c.fillStyle='#eefff0'
    c.beginPath()
    c.moveTo(0,-88)
    for(const [x,y] of [[71,-9],[43,8],[17,-25],[17,82],[-17,82],[-17,-25],[-43,8],[-71,-9]])c.lineTo(x,y)
    c.fill()
    c.restore()
  }
  const map=new T.CanvasTexture(atlas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

// A repeating brushed surface shared by the deck soffit and weathered
// piers. Use the same tarnish to break up specular reflections after rain.
function weatheredSteel(){
  const size=128,bytes=new Uint8Array(size*size*4)
  let state=4915
  const next=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
  for(let x=0;x<size;x++){
    const stain=next()**9,offset=next()*Math.PI*2
    for(let y=0;y<size;y++){
      const u=Math.PI*2*x/size,v=Math.PI*2*y/size
      const drip=stain*(.5+.5*Math.cos(v+offset))
      const weather=.895+.055*Math.sin(u*3+v)+.045*Math.sin(v*5+Math.sin(u*2))
      const value=Math.max(0,Math.min(255,255*(weather+.106*(next()-.5)-.29*drip)))
      bytes.set([value,value,value,255],(y*size+x)*4)
    }
  }
  const map=new T.DataTexture(bytes,size,size)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

export function skywayMaterials(low){
  const metal=(roughness,metalness)=>new T.MeshStandardMaterial({
    vertexColors:true,roughness,metalness,side:T.DoubleSide,
  })
  const steel=metal(.54,.43),trim=metal(.38,.60)
  if(!low){
    const wear=weatheredSteel()
    steel.map=steel.roughnessMap=trim.map=trim.roughnessMap=wear
  }
  return {
    steel,trim,paint:metal(.31,.28),glass:metal(.13,.76),
    signs:new T.MeshBasicMaterial({map:directionPanels(low),color:new T.Color().setScalar(.012)}),
    lights:new T.MeshBasicMaterial({vertexColors:true,color:new T.Color().setScalar(.07),toneMapped:false,side:T.DoubleSide}),
  }
}

// Short, depth-tested streaks suggest moisture in the air. Rendering the
// entire string as one mesh also keeps the low setting free of point lights.
export function lampHalos(){
  const centers=[],specs=[],indices=[],corners=[],cells=new Map()
  // Project onto the diagonal along the route to cull distant fixtures.
  const cell=(x,z)=>Math.floor((x+z)/6)
  function add(p,size,tint){
    const color=new T.Color(tint),start=centers.length/3
    const [x,y,z]=p,r=size*1.94
    const fixture={x,y,z,r2:r*r}
    for(let i=cell(x-r,z-r);i<=cell(x+r,z+r);i++){
      if(!cells.has(i))cells.set(i,[])
      cells.get(i).push(fixture)
    }
    for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      centers.push(...p)
      corners.push(x,y)
      specs.push(color.r,color.g,color.b,size)
    }
    indices.push(start,start+1,start+2,start,start+2,start+3)
  }
  // Bake sparse sodium pools into vertices once. The broad deck spans are
  // subdivided along fixture runs, eliminating dynamic lights in both passes.
  function bake(group){
    for(const mesh of group.children){
      if(!mesh.name.endsWith('/ steel')&&!mesh.name.endsWith('/ trim'))continue
      const {position:p,normal:n}=mesh.geometry.attributes
      const baked=new Float32Array(p.count)
      for(let i=0;i<p.count;i++){
        const px=p.getX(i),py=p.getY(i),pz=p.getZ(i)
        for(const {x,y,z,r2} of cells.get(cell(px,pz))??[]){
          const dx=x-px,dy=y-py,dz=z-pz,d=dx*dx+dy*dy+dz*dz
          if(d>=r2)continue
          const incidence=Math.abs(dx*n.getX(i)+dy*n.getY(i)+dz*n.getZ(i))/Math.sqrt(.01+d)
          baked[i]+=(1-d/r2)**3*(.4+.6*incidence)
        }
      }
      mesh.geometry.setAttribute('sodium',new T.BufferAttribute(baked,1))
      mesh.material.onBeforeCompile=shader=>{
        shader.vertexShader='attribute float sodium; varying float vSodium;\n'+shader.vertexShader
          .replace('#include <begin_vertex>','#include <begin_vertex>\n vSodium=sodium;')
        shader.fragmentShader='varying float vSodium;\n'+shader.fragmentShader
          .replace('#include <emissivemap_fragment>',`
            #include <emissivemap_fragment>
            totalEmissiveRadiance+=vec3(.001,.0016,.0026)+vec3(.006,.002,.0005)*vSodium;
          `)
      }
    }
  }
  function finish(){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(centers,3))
    geo.setAttribute('sizeTint',new T.Float32BufferAttribute(specs,4))
    geo.setAttribute('corner',new T.Float32BufferAttribute(corners,2))
    geo.setIndex(indices)
    geo.computeBoundingSphere()
    const mesh=new T.Mesh(geo,new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`
        attribute vec2 corner;
        attribute vec4 sizeTint;
        varying vec2 r;
        varying vec3 tint;
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          p.xy+=corner*sizeTint.w*vec2(1.48,1.);
          p.z+=.035;
          r=corner;
          tint=sizeTint.xyz*(1.-.45*smoothstep(35.,95.,-p.z));
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader:`
        varying vec2 r;
        varying vec3 tint;
        void main(){
          float lens=length(r*vec2(1.45,1.));
          float star=exp(-42.*abs(r.y))*max(0.,1.-abs(r.x));
          float a=.36*exp(-lens*4.)+.59*exp(-lens*13.)+.13*star;
          gl_FragColor=vec4(tint,a*.06);
        }`,
    }))
    mesh.name='Skyway / amber halos'
    mesh.userData.skipDeckReflection=true
    mesh.renderOrder=12
    return mesh
  }
  return {add,bake,finish}
}
