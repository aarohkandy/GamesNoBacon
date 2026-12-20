import { garden } from '../../shared/garden.js'
import * as T from 'three'
import { seeded } from '../bay-surfaces.js'
import { boxes } from '../../shared/quad.js'
import { lake } from '../../shared/quad-explore.js'

// Light lost to walls and tree cover persists between cast shadows. Generate
// a single static irradiance mask in world space, independent of the eye.
export function shadeSoil(group,low){
  const width=low?1000:2352,height=Math.round(width*138/194)
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  const ctx=canvas.getContext('2d')
  ctx.scale(width/194,height/138)
  ctx.translate(56,82)
  ctx.fillStyle='#000'
  ctx.fillRect(-56,-82,194,138)
  function shade(x,z,r,tone){
    const g=ctx.createRadialGradient(x,z,0,x,z,r)
    g.addColorStop(0,'rgba(255,255,255,'+tone+')')
    g.addColorStop(.45,'rgba(255,255,255,'+tone*.52+')')
    g.addColorStop(1,'transparent')
    ctx.fillStyle=g
    ctx.fillRect(x-r,z-r,r*2,r*2)
  }
  for(const b of [...boxes,...lake,...garden]){
    const {x,z,kind,w,d}=b
    if(z< -82 || b.y>0 || kind==='library'||kind==='rail'||kind==='fence')continue
    if(kind==='cherry'||kind==='pine'){
      shade(x,z,4.8,.41)
      shade(x,z,1.44,.62)
    }else if(kind==='lamp'||kind==='seat'||kind==='bench'){
      shade(x,z,kind==='lamp' ? .78 : 1.73,.61)
    }else{
      // The soft far penumbra and a narrow contact line are independent.
      const width=Math.min(3.1,.44+b.h*.21)
      for(let i=12;i>=1;i--){
        const margin=width*(i/12)**2
        ctx.fillStyle='rgba(255,255,255,.055)'
        ctx.fillRect(x-w/2-margin,z-d/2-margin,w+2*margin,d+2*margin)
      }
    }
  }
  const map=new T.CanvasTexture(canvas)
  const surface=new T.Mesh(new T.PlaneGeometry(194,138),new T.MeshBasicMaterial({
    alphaMap:map,color:0x160f17,transparent:true,opacity:.72,depthWrite:false
  }))
  surface.name='UW / canopy occlusion'
  surface.position.set(41,.039,-13)
  surface.rotation.x=-Math.PI/2
  surface.renderOrder=-3
  group.add(surface)
}

// A triangular fold catches the light on either face of each blade. Sparse
// seed heads and tall tufts grow near exposed roots, shorter grass elsewhere.
export function meadow(group,lawns){
  const rand=seeded(339651)
  const trees=boxes.filter(b=>b.kind==='cherry')
  const mix=new T.Color()
  const patches=[]
  for(const [x,z,w,h] of lawns){
    const cover=trees.filter(b=>b.x>=x-2&&b.x<=x+w+2&&b.z>=z-2&&b.z<=z+h+2)
    const pos=[],colors=[],normals=[]
    const count=Math.round(w*h*(cover.length?42:9))
    for(let i=0;i<count;i++){
      const a=x+rand()*w,b=z+rand()*h
      let distance=42
      for(const t of cover)distance=Math.min(distance,(a-t.x)**2+(b-t.z)**2)
      if(distance<.27)continue
      const grow=.64+.23*Math.cos(.88*a+2.4*b)+.19*Math.cos(5.9*a-1.65*b)
      const length=(.023+.041*rand())*(distance<1.9?2.07:1)*(.65+grow*.73)
      const tone=rand()*.45+.53
      mix.setHex(rand()>.914?0x9f9747:0x689235).multiplyScalar(tone)
      for(let k=0;k<(cover.length?3:2);k++){
        const theta=rand()*6.283,u=Math.cos(theta),v=Math.sin(theta)
        const p=a+rand()*.067,q=b+rand()*.067
        const size=length*(.7+.51*rand()),r=.004+rand()*.006
        const tilt=size*(rand()-.25)
        pos.push(p-r*u,.022,q-r*v,p+r*u,.022,q+r*v,p+v*tilt,.023+size,q-u*tilt)
        for(let l=0;l<3;l++){
          const slope=l===2?1.19:.16
          colors.push(slope*mix.r,slope*mix.g,slope*mix.b)
          normals.push(v*.32,.942,-u*.32)
        }
      }
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    const mesh=new T.Mesh(g,new T.MeshLambertMaterial({emissive:0x192708,vertexColors:true,side:T.DoubleSide}))
    mesh.name='UW / grass'
    mesh.receiveShadow=true
    mesh.userData.skipDeckReflection=true
    patches.push({mesh,x,z,w,h})
    group.add(mesh)
  }
  return ({position:p},quality)=>{
    const max=quality==='high'?19:quality==='medium'?10:0
    for(const {mesh,x,z,w,h} of patches){
      const dx=Math.max(x-p.x,p.x-x-w,0),dz=Math.max(z-p.z,p.z-z-h,0)
      mesh.visible=max>0&&dx*dx+dz*dz+p.y*p.y<max*max
    }
  }
}
