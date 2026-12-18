import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const vec = p => new T.Vector3(...p)
const up = vec([0,1,0])
const half = Math.PI / 2

// The deck, furniture and rigging share their finishes and are drawn in
// material batches. Local frames keep the working dimensions in metres.
export function outfit(root, high) {
  const materials = new Set(), textures = new Set(), bins = new Map()
  function keep(m) {
    materials.add(m)
    return m
  }
  function surface(name, color, map=null, roughness=.62, metalness=.05) {
    return keep(new T.MeshStandardMaterial({name,color,map,roughness,metalness,
      bumpMap:high?map:null,bumpScale:.007}))
  }
  function photo(name) {
    const map = new T.TextureLoader().load(new URL('../../assets/models/'+name+'.jpg',import.meta.url).href)
    map.colorSpace=T.SRGBColorSpace
    map.wrapS=map.wrapT=T.RepeatWrapping
    map.anisotropy=high?4:2
    textures.add(map)
    return map
  }
  function print(name,w,h,draw,emission=0) {
    const canvas=document.createElement('canvas')
    canvas.width=w
    canvas.height=h
    const c=canvas.getContext('2d')
    draw(c,w,h)
    const map=new T.CanvasTexture(canvas)
    map.anisotropy=4
    map.colorSpace=T.SRGBColorSpace
    textures.add(map)
    return keep(new T.MeshStandardMaterial({name,map,roughness:.76,emissiveMap:map,
      emissive:0xffffff,emissiveIntensity:emission}))
  }
  const oak=photo('cabin-oak'), metal=photo('boat-enamel'), leather=photo('boat-lacquer')
  const iron=photo('city-steel')
  const m={
    oak:surface('Salted oak',0xd2b297,oak,.46),
    wood:surface('Polished grab rails',0xe6ae86,leather,.28,.12),
    deck:surface('Wet deck',0xcfc6b9,photo('boat-deck'),.49,.1),
    ivory:surface('Hull enamel',0xe8ddc1,metal,.43,.18),
    oxide:surface('Signal red',0xb73921,metal,.41,.24),
    sea:surface('Wheelhouse',0xd7eeec,photo('boat-console'),.39,.19),
    black:surface('Painted steel',0x293139,iron,.46,.4),
    rubber:surface('Rubber',0x151712,metal),
    rope:surface('Hemp',0xb49b74,metal),
    brass:surface('Brass',0xffdc9e,photo('boat-brass'),.29,.67),
    paper:surface('Manila',0xe6ceb0,metal),
    ink:surface('Maroon',0x77251f,metal),
    leather:surface('Oiled hide',0xb66c41,leather,.63),
    canvas:surface('Canvas',0x84674a,metal,.87),
    bark:surface('Wind-swept bark',0x785a3d,metal,.79),
    leaf:keep(new T.MeshStandardMaterial({name:'Quince leaves',vertexColors:true,roughness:.46,side:T.DoubleSide})),
    pear:surface('Quince',0xf1ac39,metal,.47),
    glass:keep(new T.MeshPhysicalMaterial({name:'Rain glass',color:0x85b6bb,opacity:.12,
      metalness:.17,roughness:.17,transparent:true,depthWrite:false,side:T.DoubleSide})),
    hot:keep(new T.MeshBasicMaterial({name:'Hot filament',color:new T.Color(5.4,2.1,.49)})),
    shade:keep(new T.MeshBasicMaterial({name:'Cabin window',color:new T.Color(.65,.31,.102)})),
  }
  // Broad contact under furniture plus a narrow seam where the feet land.
  const size=48
  const pixels=new Uint8Array(size*size*4)
  for(let i=0;i<size*size;i++){
    const a=((i%size+.5)/size-.5)*2, b=((Math.floor(i/size)+.5)/size-.5)*2
    pixels[i*4+3]=Math.round(211*Math.max(0,1-a*a-b*b)**1.8)
  }
  const shadowMap=new T.DataTexture(pixels,size,size)
  shadowMap.magFilter=shadowMap.minFilter=T.LinearFilter
  shadowMap.needsUpdate=true
  textures.add(shadowMap)
  const shade=keep(new T.MeshBasicMaterial({name:'Contact',map:shadowMap,depthWrite:false,transparent:true}))
  function frame(matrix) {
    function transform(x,y,z,rx=0,ry=0,rz=0) {
      return new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz)).setPosition(x,y,z).premultiply(matrix)
    }
    function add(mat,g,x=0,y=0,z=0,rx=0,ry=0,rz=0) {
      if(g.index){
        const original=g
        g=g.toNonIndexed()
        original.dispose()
      }
      g.applyMatrix4(transform(x,y,z,rx,ry,rz))
      if(!bins.has(mat))bins.set(mat,[])
      bins.get(mat).push(g)
    }
    const box=(mat,x,y,z,w,h,d,r=0)=>add(mat,r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),x,y,z)
    const post=(mat,x,y,z,r,h,top=r,n=16)=>add(mat,new T.CylinderGeometry(top,r,h,n),x,y,z)
    const hoop=(mat,x,y,z,r,t,rx=0,ry=0)=>add(mat,new T.TorusGeometry(r,t,6,high?32:22),x,y,z,rx,ry)
    const oval=(mat,x,y,z,w,h,d)=>add(mat,new T.SphereGeometry(1,12,8).scale(w,h,d),x,y,z)
    function line(mat,p,q,r,end=r,segments=8) {
      const a=vec(p), b=vec(q), delta=b.clone().sub(a)
      const g=new T.CylinderGeometry(end,r,delta.length(),segments)
      g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,delta.normalize()))
      a.lerp(b,.5)
      add(mat,g,a.x,a.y,a.z)
    }
    function tube(mat,points,r,segments=points.length*3) {
      add(mat,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(vec)),segments,r,high?7:5))
    }
    function paper(mat,x,y,z,w,d,flat=true) {
      add(mat,new T.PlaneGeometry(w,d),x,y,z,flat?-half:0)
    }
    function pool(x,y,z,w,d){paper(shade,x,y+.002,z,w,d)}
    function light(x,y,z,power,range,color=0xffac5e){
      const bulb=new T.PointLight(color,power,range,2)
      bulb.position.set(x,y,z).applyMatrix4(matrix)
      root.add(bulb)
      return bulb
    }
    function local(x,y,z,yaw=0,pitch=0,roll=0){
      return frame(transform(x,y,z,pitch,yaw,roll))
    }
    return {add,box,line,tube,oval,post,hoop,paper,pool,light,local,print,m}
  }
  // The cargo, pier and mailbag are assembled last. Remember where each
  // starts, so a change of scene can remove them without splitting batches.
  const batches=new Map()
  function checkpoint(){
    const count=new Map()
    for(const [mat,parts] of bins){
      count.set(mat,parts.reduce((n,g)=>n+g.attributes.position.count,0))
    }
    return ()=>{
      for(const [mat,mesh] of batches){
        mesh.visible=count.has(mat)
        mesh.geometry.setDrawRange(0,count.get(mat) || 0)
      }
    }
  }
  function finish(parent=root){
    for(const [mat,parts] of bins){
      const geometry=mergeGeometries(parts)
      if(!geometry)throw new Error('Incompatible ferry geometry '+mat.name)
      const mesh=new T.Mesh(geometry,mat)
      mesh.name='The Quince / '+mat.name
      if(parent===root)batches.set(mat,mesh)
      parent.add(mesh)
      for(const part of parts)part.dispose()
    }
    bins.clear()
  }
  function dispose(){
    root.removeFromParent()
    root.traverse(part=>{
      if(part instanceof T.Mesh)part.geometry.dispose()
      if(part instanceof T.Light)part.dispose()
    })
    textures.forEach(t=>t.dispose())
    materials.forEach(m=>m.dispose())
    batches.clear()
    root.clear()
  }
  return {...frame(new T.Matrix4()),finish,dispose,checkpoint}
}
