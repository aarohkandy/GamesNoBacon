import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { World } from './world'

const ink=0x102139,sea=0x145866,black=0x0b1730,cream=0xe7d7b9,brass=0xc89552
const pale=0x8beaff,gold=0xffcf83,slate=0x2c4057,blue=0x548bc4
const tau=Math.PI*2

/** The three enamel signs share a single small atlas. All face the incoming visitor. */
function signs(w:World){
  const atlas=document.createElement('canvas')
  atlas.width=1024;atlas.height=512
  const c=atlas.getContext('2d')!
  c.fillStyle='#102439'
  c.fillRect(0,0,1024,512)
  const rows=[
    ['MIDNIGHT  ATLAS',43.48,5.17,19.5,8.1,1.15],
    ['VALE   /   CHART ROOM   07',43.48,4.32,19.5,4.2,.47],
    ['TAG THE LENSES',59.27,4.55,19.5,6.9,.88],
    ['FEWEST RINGS FIRST',59.27,3.82,19.5,6.1,.62],
  ] as const
  const points:number[]=[],uv:number[]=[],indices:number[]=[]
  rows.forEach(([label,x,y,z,width,height],i)=>{
    const size=i%2===0?91:65
    c.font='700 '+size+'px system-ui,sans-serif'
    c.textAlign='center';c.textBaseline='middle'
    c.fillStyle=i%2===0?'#f8e4bd':'#76f5eb'
    c.fillText(label,512,64+128*i,940)
    for(const [right,top] of [[0,0],[1,0],[1,1],[0,1]]){
      points.push(x,y+(top-.5)*height,z+(right-.5)*width)
      uv.push(right,1-(i+1-top)/4)
    }
    for(const j of [0,1,2,0,2,3])indices.push(j+i*4)
  })
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices)
  const map=new T.CanvasTexture(atlas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const mesh=new T.Mesh(g,new T.MeshBasicMaterial({map}))
  mesh.name='Atlas • engraved instructions'
  w.scene.add(mesh)
}

function shutter(side:number){
  const pieces:T.BufferGeometry[]=[]
  const panel=(x:number,y:number,z:number,width:number,height:number,depth:number,color:number)=>{
    const g=new T.BoxGeometry(width,height,depth).translate(x,y,z)
    const n=g.attributes.position.count
    const paint=new Float32Array(n*3),c=new T.Color(color)
    for(let j=0;j<n;j++)c.toArray(paint,j*3)
    g.setAttribute('color',new T.BufferAttribute(paint,3))
    pieces.push(g)
  }
  panel(0,1.99,0,.24,3.98,1.99,sea)
  panel(-.13,2,0,.06,3.62,1.71,ink)
  panel(-.16,2,0,.03,3.38,1.49,slate)
  for(let i=-3;i<=3;i++)panel(-.19,2+i*.4,0,.05,.043,1.5,brass)
  panel(-.215,2,-side*.93,.08,3.94,.085,gold)
  panel(-.23,1.72,-side*.49,.14,.64,.43,ink)
  panel(-.31,1.72,-side*.49,.02,.27,.21,pale)
  const mesh=new T.Mesh(mergeGeometries(pieces),new T.MeshStandardMaterial({vertexColors:true,roughness:.56}))
  mesh.name='Atlas • shutter'
  mesh.position.set(44.42,0,19.5+side)
  return mesh
}

/** Three brass optical benches in a dark hemisphere, behind a working split door. */
export function vaultHouse(w:World){
  const materials=new Map<number,T.Material>()
  const boxGeometry=new T.BoxGeometry(),drumGeometry=new T.CylinderGeometry(1,1,1,20)
  function place(g:T.BufferGeometry,x:number,y:number,z:number,color:number,lit=false){
    const id=lit?-color:color
    if(!materials.has(id)) materials.set(id,lit?new T.MeshBasicMaterial({color}):new T.MeshStandardMaterial({color}))
    const mesh=new T.Mesh(g,materials.get(id))
    mesh.position.set(x,y,z)
    w.static.add(mesh)
    return mesh
  }
  function box(x:number,y:number,z:number,width:number,height:number,depth:number,color:number,lit=false){
    const mesh=place(boxGeometry,x,y,z,color,lit)
    mesh.scale.set(width,height,depth)
    return mesh
  }
  function drum(x:number,y:number,z:number,r:number,h:number,color:number,lit=false){
    const mesh=place(drumGeometry,x,y,z,color,lit)
    mesh.scale.set(r,h,r)
    return mesh
  }
  function ring(x:number,y:number,z:number,r:number,t:number,color:number,flat=true,lit=false){
    const mesh=place(new T.TorusGeometry(r,t,5,36),x,y,z,color,lit)
    if(flat)mesh.rotation.x=Math.PI/2
    else mesh.rotation.y=-Math.PI/2
    return mesh
  }
  function wall(x:number,z:number,width:number,depth:number){
    box(x,3.3,z,width,6.6,depth,ink)
    w.solid(x,z,width,depth,0,6.6)
  }

  w.floor(52,19.5,16,18,0)
  box(52,-1.51,19.5,16,3,18,slate)
  wall(59.82,19.5,.36,18)
  box(44.42,5.3,19.5,.8,2.6,4,ink)
  for(const s of [-1,1]){
    wall(52,19.5+s*8.81,16,.38)
    wall(44.42,19.5+s*5.5,.8,7)
    for(const [y,h,c] of [[.47,.94,slate],[1.04,.16,brass],[5.9,.58,sea],[6.36,.36,cream]]){
      box(44, y,19.5+s*5.5,.47,h,7,c)
      box(52,y,19.5+s*8.99,16,h,.32,c)
    }
    for(let i=0;i<3;i++){
      const z=19.5+s*(3.25+i*2.16)
      // Recessed fluted bays and tiny light slits.
      box(43.93,3.25,z,.21,4.2,1.88,sea)
      box(43.78,3.25,z,.13,3.94,1.45,black)
      for(let j=-1;j<=1;j++){
        box(43.65,3.1,z+j*.38,.13,3.54,.13,brass)
        box(43.56,3.1,z+j*.38,.045,j===0?2.7:1.4,.075,j?gold:pale,true)
      }
      box(43.72,5.48,z,.52,.14,2.1,cream)
    }
    const edge=19.5+s*2.3
    box(43.7,2.01,edge,.71,4.02,.58,brass)
    box(43.3,2.01,edge,.12,3.85,.26,ink)
    box(43.22,2.01,edge,.07,3.67,.058,pale,true)
    w.solid(43.65,edge,.84,.58,0,4)
    // Lit floor conduits lead through the door to the projection circle.
    for(let j=0;j<12;j++){
      box(33+j*1.25,.025,19.5+s*1.5,1.18,.024,.13,ink)
      box(33+j*1.25,.041,19.5+s*1.5,.9,.014,.048,gold,true)
    }
    for(let i=0;i<6;i++){
      const x=46+i*2.46,z=19.5+s*8.3
      box(x,3.11,z,.33,6.2,.58,brass)
      box(x,3.11,z-s*.32,.16,5.78,.074,blue,true)
      box(x,.52,z,.79,1.04,.89,sea)
      box(x,5.97,z,.82,.47,.93,cream)
      if(i<5){
        // Faded electric chart cabinets line the walls.
        box(x+1.23,1.25,z,1.97,2.5,.94,slate)
        for(let j=0;j<6;j++){
          box(x+1.23,.23+j*.38,z-s*.49,1.84,.31,.07,ink)
          box(x+1.23,.23+j*.38,z-s*.57,.36,.046,.1,brass)
        }
        box(x+1.23,2.6,z,1.99,.06,.98,gold,true)
        ring(x+1.23,4.07,z-s*.21,.59,.028,brass,false).rotation.y=0
        box(x+1.23,4.07,z-s*.24,.04,1.53,.08,cream).rotation.z=i*.56+s
      }
    }
    w.solid(52,19.5+s*8.3,15,.98,0,6)
  }
  box(43.78,4.91,19.5,.55,1.93,8.4,ink)
  box(43.61,5.96,19.5,.68,.17,8.83,brass)
  box(43.61,4.01,19.5,.68,.09,8.83,gold,true)
  box(43.51,6.38,19.5,1.93,.39,18.65,sea)
  // Plane of the projection dome, with the hemisphere open to the room.
  const roof=new T.Shape()
  roof.moveTo(-8,-9);roof.lineTo(-8,9);roof.lineTo(8,9);roof.lineTo(8,-9);roof.closePath()
  const opening=new T.Path()
  opening.absarc(0,0,7.5,0,tau,false)
  roof.holes.push(opening)
  const top=place(new T.ShapeGeometry(roof,32),52,6.5,19.5,black)
  // Keep interior ceiling faces separate from the one-sided props sharing this color.
  top.material=new T.MeshStandardMaterial({color:black,side:T.DoubleSide})
  top.rotation.x=-Math.PI/2
  const dome=place(new T.SphereGeometry(7.53,48,22,0,tau,0,Math.PI/2),52,6.5,19.5,0x101932,true)
  dome.material.side=T.DoubleSide
  for(let i=0;i<8;i++){
    const arc=place(new T.TorusGeometry(7.61,.089,6,28,Math.PI),52,6.5,19.5,brass)
    arc.rotation.y=i*Math.PI/8
  }
  for(const h of [0,.65,1.04,4.2,6.98]){
    const r=Math.sqrt(7.54**2-h*h)
    ring(52,6.5+h,19.5,r,.105,brass)
  }
  drum(52,14.05,19.5,1.01,.42,sea)
  drum(52,14.39,19.5,.63,.26,gold,true)
  drum(52,15.24,19.5,.12,1.81,brass)
  ring(52,15.99,19.5,.68,.067,pale,false,true)
  for(const r of [2.95,3.14,3.3,4.9,5.04,6.58]){
    ring(52,.023,19.5,r,.026,r===3.14?pale:brass,true,r===3.14)
  }
  for(let i=0;i<48;i++){
    const a=i*tau/48
    box(52+Math.sin(a)*4.72,.025,19.5+Math.cos(a)*4.72,.048,.025,i%4?.19:.51,i%4?cream:blue).rotation.y=a
  }
  for(const z of [15.5,19.5,23.5]){
    w.solid(56.7,z,1.42,1.42,0,.99)
    for(const [r,h,y,c] of [[.93,.18,.09,black],[.87,.05,.2,brass],[.72,.48,.46,slate],[.76,.08,.72,gold],[.84,.17,.84,sea],[.64,.09,.95,black]]){
      drum(56.7,y,z,r,h,c,c===gold)
    }
    ring(56.7,1,z,.5,.021,pale,true,true)
  }
  box(59.4,4.19,19.5,.24,1.82,7.21,ink)
  for(const y of [3.26,5.12])box(59.28,y,19.5,.11,.08,7.31,brass)
  signs(w)

  const doors=[shutter(-1),shutter(1)]
  w.scene.add(...doors)
  w.solid(44.42,19.5,.54,4,0,4)
  const seal=w.solids[w.solids.length-1]
  return (open:number)=>{
    const gap=T.MathUtils.smoothstep(open,0,1)*2.08
    doors[0].position.z=18.5-gap
    doors[1].position.z=20.5+gap
    seal.bottom=open>0?4:0
    seal.top=open>0?6.6:4
  }
}
