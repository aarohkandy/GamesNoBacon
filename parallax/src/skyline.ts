import * as THREE from 'three'
import type { World } from './world'
import { skylineFragment, skylineVertex } from './skylineShaders'

type Point = [number, number, number]
type Profile = { cut?: number; sides?: number; taper?: number; lean?: number }
const metal = 0, glass = 1, strip = 2, beacon = 3, lift = 4
const shadow = 0x192c40, steel = 0x61768a, copper = 0xc38961, brass = 0xfbbf7d, silver = 0x92afc0
const glazing = [0x22425e,0x285468,0x2a3659,0x614652,0x255962,0x3c5676,0x303f59]

/** Each face has its own normal and whole number of window bays. Glass,
 * folded metal, roof lamps and moving observation lifts share one draw. */
class Shore {
  private vertices:number[]=[]
  private uv:number[]=[]
  private color:number[]=[]
  private style:number[]=[]
  private indices:number[]=[]
  private tint=new THREE.Color()
  private x=0
  private z=0
  private c=1
  private s=0
  private seed=0

  site(x:number,z:number,yaw:number,seed:number) {
    this.x=x
    this.z=z
    this.c=Math.cos(yaw)
    this.s=Math.sin(yaw)
    this.seed=seed
  }

  private point(x:number,y:number,z:number):Point {
    return [this.x+x*this.c+z*this.s,y,this.z+z*this.c-x*this.s]
  }

  private vertex(p:Point,u:number,v:number,mode:number) {
    this.vertices.push(...p)
    this.uv.push(u,v)
    this.color.push(this.tint.r,this.tint.g,this.tint.b)
    this.style.push(mode,this.seed)
  }

  block(x:number,y:number,z:number,w:number,h:number,d:number,tint:number,mode=metal,profile:Profile={}) {
    const {cut=0,sides=0,taper=1,lean=0}=profile
    const a=w/2,b=d/2
    const footprint:number[][] = sides ? Array.from({length:sides},(_,i)=>{
      const angle=i*Math.PI*2/sides
      return [a*Math.cos(angle),b*Math.sin(angle)]
    }) : cut ? [[-a+cut,-b],[a-cut,-b],[a,-b+cut],[a,b-cut],[a-cut,b],[-a+cut,b],[-a,b-cut],[-a,-b+cut]]
      : [[-a,-b],[a,-b],[a,b],[-a,b]]
    const base=footprint.map(([u,v])=>this.point(x+u,y,z+v))
    const top=footprint.map(([u,v])=>this.point(x+lean+u*taper,y+h,z+v*taper))
    this.tint.setHex(tint)
    const floors=mode===glass ? Math.max(1,Math.round(h/3.35)) : 1
    for(let i=0;i<base.length;i++){
      const j=(i+1)%base.length
      const length=Math.hypot(base[j][0]-base[i][0],base[j][2]-base[i][2])
      const bays=mode===glass ? Math.max(1,Math.round(length/2.25)) : 1
      const k=this.vertices.length/3
      this.vertex(base[i],0,0,mode)
      this.vertex(top[i],0,floors,mode)
      this.vertex(top[j],bays,floors,mode)
      this.vertex(base[j],bays,0,mode)
      this.indices.push(k,k+1,k+2,k,k+2,k+3)
    }
    // Keep caps separate from vertical facets so the eaves stay sharp.
    for(const ring of [top,base]){
      const k=this.vertices.length/3
      const face=mode===glass||mode===lift ? metal : mode
      for(const p of ring)this.vertex(p,0,0,face)
      for(let i=1;i<ring.length-1;i++){
        if(ring===top)this.indices.push(k,k+i+1,k+i)
        else this.indices.push(k,k+i,k+i+1)
      }
    }
  }

  finish(name:string,material:THREE.ShaderMaterial) {
    const geometry=new THREE.BufferGeometry()
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(this.vertices,3))
    geometry.setAttribute('tint',new THREE.Float32BufferAttribute(this.color,3))
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2))
    geometry.setAttribute('facing',new THREE.Float32BufferAttribute(this.style,2))
    geometry.setIndex(this.indices)
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
    const mesh=new THREE.Mesh(geometry,material)
    mesh.name=name
    mesh.matrixAutoUpdate=false
    mesh.renderOrder=2
    return mesh
  }
}

function mast(q:Shore,x:number,y:number,z:number,h:number) {
  q.block(x,y,z,1.72,h*.31,1.72,steel,metal,{taper:.52})
  q.block(x,y+h*.3,z,.54,h*.7,.54,silver,metal,{taper:.46})
  q.block(x,y+h-.18,z,.69,.67,.69,0xff5135,beacon)
}

// A suspended harbor lookout with two asymmetric bow-shaped supports and an
// offset, cantilevered glazed crown. Its negative space frames the evening sky.
function lookout(q:Shore){
  q.site(64,-219,-.21,53)
  q.block(0,-3,0,25,24,19,0x244455,glass,{cut:3})
  for(const side of [-1,1]){
    q.block(side*9,20,0,5.9,32,9,silver,metal,{lean:-side*5.8,taper:.67,cut:1.5})
    q.block(side*3.2,52,0,3.96,23,6,steel,metal,{lean:side*5.15,taper:.87,cut:1})
    q.block(side*3.2,52,3.08,.51,23,.45,brass,strip,{lean:side*5.15})
    q.block(side*9,20,4.54,.6,32,.45,brass,strip,{lean:-side*5.8})
  }
  q.block(0,20,0,2.6,56,4.6,shadow)
  q.block(0,20,2.4,1.34,55,.34,shadow,lift)
  q.block(0,44,0,13.5,3.2,10.4,0x38596b,glass,{sides:12})
  q.block(0,73,0,16.7,3.7,12.3,copper,metal,{sides:20,taper:1.62})
  q.block(0,76.7,0,27.7,.67,20.7,brass,strip,{sides:20})
  q.block(0,77.37,0,26.9,6.9,19.5,0x263548,glass,{sides:20,taper:1.09})
  q.block(0,84.27,0,31.6,1.05,23.8,silver,metal,{sides:20,taper:.97})
  q.block(0,85.32,0,29.4,.54,22.8,0xffd593,strip,{sides:20})
  q.block(0,85.86,0,28.4,4.1,21.4,steel,metal,{sides:20,taper:.61})
  q.block(-2,89.96,0,12.5,6.75,10.3,0x2c4d63,glass,{sides:12,taper:.84})
  q.block(-2,96.71,0,11,.77,9.3,0x92e9fd,strip,{sides:12})
  mast(q,-2,97.48,0,19.6)
  mast(q,5.2,89.96,1,8.9)
}

export function buildSkyline(w:World){
  let seed=147
  const rand=()=>(seed=seed*16807%2147483647)/2147483647
  const material=new THREE.ShaderMaterial({
    uniforms:{clockTime:{value:0}}, vertexShader:skylineVertex, fragmentShader:skylineFragment,
  })
  const north=new Shore(),east=new Shore(),south=new Shore()
  function tower(q:Shore,x:number,z:number,h:number,width:number,yaw:number,style:number){
    q.site(x,z,yaw,rand()*201)
    const depth=width*(.68+rand()*.31),face=glazing[Math.floor(rand()*glazing.length)]
    const frame=rand()<.37 ? copper : steel
    const cap=rand()<.65 ? brass : 0x8fe2f4
    const cut=Math.min(depth,width)*.109
    // Three-storey retail plinth with a recessed ledge.
    const plinth=Math.min(9.5,h*.31)
    q.block(0,-3,0,width*1.05,plinth+3,depth*1.08,face,glass,{cut})
    q.block(0,plinth,0,width*1.09,.62,depth*1.12,frame)
    const base=plinth+.62
    if(style===0){
      // Offset stair-step terraces with a copper service spine.
      for(let i=0;i<3;i++){
        const bottom=[0,.52,.82][i],top=[.52,.82,1][i]
        const size=1-.16*i,y=base+bottom*(h-base)
        q.block(i*width*.041,y,0,width*size,(top-bottom)*(h-base),depth*size,face,glass,{cut})
        q.block(i*width*.041,base+top*(h-base)-.65,0,width*size+.65,.72,depth*size+.55,frame,metal,{cut})
      }
      q.block(width*.26,base,depth*.39,width*.135,h-base+2.6,depth*.29,frame,metal,{cut:.26})
      q.block(width*.26,base,depth*.536,.82,h-base+2.55,.22,shadow,lift)
    } else if(style===1){
      // Faceted reflective towers with a pair of flying buttresses.
      q.block(0,base,0,width,h-base,depth,face,glass,{cut:cut*1.9,taper:.78})
      for(const s of [-1,1]) {
        q.block(s*width*.42,base,0,width*.144,h-base+2.05,depth*.72,frame,metal,{taper:.36,lean:-s*width*.069})
        q.block(s*width*.42,base,depth*.362,.42,h-base,.41,cap,strip,{lean:-s*width*.069})
      }
      q.block(0,h-.38,0,width*.83,.54,depth*.83,cap,strip,{cut:cut*1.5})
    } else if(style===2){
      // A staggered pair of narrow glazed shafts around an exposed lift core.
      q.block(-width*.235,base,-depth*.08,width*.53,h-base,depth*.87,face,glass,{cut})
      q.block(width*.25,base,depth*.13,width*.51,h*.79-base,depth*.8,0x354a5a,glass,{cut})
      q.block(0,base,0,width*.148,h-base+1.1,depth*.93,frame)
      q.block(0,base,depth*.472,width*.073,h-base,.31,shadow,lift)
      q.block(width*.246,h*.79,depth*.13,width*.53,.56,depth*.83,cap,strip,{cut})
    } else if(style===3){
      const ring={sides:12}
      q.block(0,base,0,width,h-base,depth,face,glass,ring)
      for(const y of [h*.49,h*.72,h-.5]){
        q.block(0,y-.68,0,width+.88,.85,depth+.88,frame,metal,ring)
        q.block(0,y+.17,0,width+.51,.32,depth+.51,y===h-.5?cap:shadow,y===h-.5?strip:metal,ring)
      }
    } else {
      q.block(0,base,0,width,h-base,depth,face,glass)
      for(const side of [-1,1]){
        q.block(side*width*.41,base,0,width*.084,h-base+.8,depth+.66,frame)
      }
      q.block(0,h-.5,0,width+.63,.6,depth+.54,shadow)
    }
    // Recessed roof equipment and hazard lights give each roof an uneven edge.
    const plant=1.8+rand()*2.8
    q.block(-width*.1,h+.06,0,width*.37,plant,depth*.49,shadow)
    q.block(-width*.1,h+plant,0,width*.39,.3,depth*.53,frame)
    if(h>54 && (style===0||rand()<.41))mast(q,-width*.1,h+plant+.3,0,6+rand()*9)
    else if(rand()<.42) q.block(width*.046,h+plant+.3,0,.68,.62,.68,0xff6235,beacon)
  }

  // The center of the northern sightline is deliberately lower than the
  // wings, preserving the full disk of Eos from the pilot's rendezvous.
  for(const [x,z,h,b,yaw,kind] of [
    [-155,-199,64,21,.05,3],[-120,-202,97,24,-.24,0],[-93,-179,56,18,.23,2],
    [-65,-193,31,18,-.32,3],[-39,-177,24,21,.17,4],[-8,-191,21,23,-.15,0],
    [17,-183,37,18,.11,2],[37,-199,56,15,-.19,3],[92,-184,73,19,-.32,1],
    [119,-196,82,22,.31,2],[145,-183,50,19,.15,4],
  ])tower(north,x,z,h,b,yaw,kind)
  lookout(north)
  for(let i=0;i<13;i++){
    const x=-177+i*27
    const h=x>=-99&&x<=22 ? 18+rand()*11 : 29+rand()*48
    tower(north,x,-245-rand()*13,h,15+rand()*8,rand()*.7-.35,i%5)
  }
  for(let i=0;i<9;i++){
    const x=-36+i*19
    tower(north,x,-125-rand()*8,11+rand()*(x<25?7:22),12+rand()*4,.07-rand()*.14,4)
  }
  // Medium-distance rivals on the east hill and warehouses behind the train.
  // Reserve a lower foreground below the orbital taxi routes.
  for(let row=0;row<3;row++){
    for(let i=0;i<11;i++){
      const z=-143+i*26
      const underTaxi=Math.abs(z+85)<28 || Math.abs(z-41)<30
      const h=row===0?17+rand()*14:row===1?(underTaxi?16+rand()*10:22+rand()*16):32+rand()*61
      tower(east,[121,163,225][row]+rand()*7,z,h,15+rand()*6,-Math.PI/2+rand()*.53-.265,(i+2*row)%5)
    }
    for(let i=0;i<7;i++){
      const h=row===0?14+rand()*13:row===1?16+rand()*11:29+rand()*36
      tower(south,-37+i*23,78+row*39+rand()*6,h,14+rand()*5,Math.PI+rand()*.46-.23,(i+row)%5)
    }
  }
  w.scene.add(north.finish('Meridian • Crown Hill',material),east.finish('Meridian • East Bank',material),
    south.finish('Meridian • South Quay',material))
  w.animate(t=>{ material.uniforms.clockTime.value=t })
}
