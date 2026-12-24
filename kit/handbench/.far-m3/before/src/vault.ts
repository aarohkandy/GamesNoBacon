import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { QuestHost,SideQuest } from './quests'
import type { Pos } from './world'
import { vaultHouse } from './vaultHouse'

const origin={x:42,y:0,z:19.5}
const observatory={x:49,y:0,z:19.5}
const inside=(p:Pos)=>p.x>44.3&&p.x<59.8&&p.z>10.7&&p.z<28.3&&p.y<3
const entrance=(p:Pos)=>p.x<=44.3&&Math.hypot(p.x-43.5,p.z-19.5)<4.1
const directions='Tag the lenses from fewest rings to most. Count the gold circles.'

function projection(w:QuestHost['world']){
  // A whale, including its eye, dorsal fin, fluke and a second, foreshortened pectoral fin.
  const body=[
    [-3.7,.02,0],[-3.35,.6,.07],[-2.31,.93,.02],[-1.1,1.07,-.1],[.52,.78,-.13],
    [.91,1.13,-.12],[1.05,.64,-.1],[2.16,.32,-.03],[2.9,.67,0],[3.24,1.49,.36],
    [3.25,.7,.07],[3.95,.44,-.3],[3.22,.2,-.27],[2.76,.36,-.02],[2.2,-.13,-.02],
    [.84,-.63,0],[-.52,-.88,.11],[-1.68,-.84,.02],[-2.75,-.63,.03],[-3.52,-.22,0],
    [-2.67,.13,.25],[-1.46,-.14,.59],[-.07,-1.58,.88],[.77,-1.79,.74],[.32,-.74,.46],
    [-1.22,-.32,-.42],[.19,-1.25,-1.15],[.83,-1.42,-1.07],[-.18,-.51,-.59],
    [-2.24,-.23,.16],[-.9,.49,.36],[.32,.08,.24],[1.67,.05,.17],
  ]
  const segments:number[]=[]
  const line=(...ids:number[])=>ids.slice(1).forEach((id,i)=>segments.push(ids[i],id))
  line(...Array.from({length:20},(_,i)=>i),0)
  line(0,29,20,1);line(29,18);line(2,20,30,3);line(30,21,22,23,24,21,29)
  line(25,26,27,28);line(4,31,30);line(31,24,15);line(31,32,6);line(32,14)
  line(7,13);line(8,10,13);line(21,17)
  const coordinates=new T.Float32BufferAttribute(body.flat(),3)
  coordinates.setUsage(T.DynamicDrawUsage)
  const dots=new T.BufferGeometry(),links=new T.BufferGeometry()
  dots.setAttribute('position',coordinates)
  links.setAttribute('position',coordinates);links.setIndex(segments)
  const lattice=(size:number)=>{
    const whale=new T.Group()
    const stars=new T.Points(dots,new T.PointsMaterial({size,color:0xffedbd,transparent:true,depthWrite:false}))
    const lines=new T.LineSegments(links,new T.LineBasicMaterial({color:0x70efed,transparent:true,opacity:.85,depthWrite:false}))
    whale.add(lines,stars)
    w.scene.add(whale)
    return whale
  }
  const miniature=lattice(.078),celestial=lattice(.62)
  miniature.name='Atlas • Vale’s star whale'
  celestial.name='Atlas • the harbor constellation'
  celestial.scale.setScalar(6.3)
  celestial.rotation.y=-1.15
  // A static field is visible before solving. The moving stars only wake on completion.
  const dust:number[]=[]
  for(let i=0;i<360;i++){
    const angle=i*2.399963,up=(i+.5)/360,r=Math.sqrt(1-up*up)*7.39
    dust.push(52+r*Math.cos(angle),6.5+up*7.4,19.5+r*Math.sin(angle))
  }
  const field=new T.BufferGeometry()
  field.setAttribute('position',new T.Float32BufferAttribute(dust,3))
  const stars=new T.Points(field,new T.PointsMaterial({size:.061,color:0xb7d7ff}))
  w.scene.add(stars)
  return (t:number,solved:boolean)=>{
    miniature.visible=celestial.visible=solved
    if(!solved)return
    for(let i=0;i<body.length;i++){
      const [x,y,z]=body[i]
      const bend=Math.max(0,(x-.65)*.21)
      coordinates.setXYZ(i,x,y+Math.sin(t*2+x*.71)*bend,z+Math.sin(t*.9+x*.48)*.32)
    }
    coordinates.needsUpdate=true
    miniature.position.set(54,3.81+.38*Math.sin(t*.91),19.5+1.12*Math.sin(t*.43))
    miniature.rotation.set(.05,-Math.PI/2+.22*Math.sin(t*.5),.09*Math.sin(t*.8))
    celestial.position.set(-42+42*Math.sin(.042*t),36+4*Math.cos(.31*t),-19+25*Math.cos(.042*t))
    celestial.rotation.z=.13*Math.cos(.39*t)
  }
}

function lenses(w:QuestHost['world']){
  const prism=new T.OctahedronGeometry(.36)
  return [3,1,2].map((count,i)=>{
    const pivot=new T.Group()
    const rings=Array.from({length:count},(_,j)=>new T.TorusGeometry(.54+j*.21,.04,6,48))
    const halo=new T.Mesh(mergeGeometries(rings),new T.MeshBasicMaterial({color:0xffc36a}))
    halo.rotation.y=-Math.PI/2
    const lens=new T.Mesh(prism,new T.MeshStandardMaterial({color:0x93f1ff,emissive:0x2197ba,roughness:.19,metalness:.37,flatShading:true}))
    lens.scale.y=1.28
    pivot.add(halo,lens)
    pivot.name='Atlas • optical lens '+count
    pivot.position.set(56.7,2.08,15.5+4*i)
    w.scene.add(pivot)
    return {pivot,halo,lens,count}
  })
}

export function buildVault(host:QuestHost):SideQuest{
  const {world:w,toast,cue,note}=host
  const openDoor=vaultHouse(w),illuminate=projection(w),optics=lenses(w)
  let stage=0,travel=0,notice=false
  const refresh=(t:number)=>{
    openDoor(travel)
    illuminate(t,stage===4)
    for(const {pivot,halo,lens,count} of optics){
      const active=stage>count
      pivot.visible=stage>0
      pivot.position.y=2.08+.13*Math.sin(t*1.51+count)
      halo.material.color.setHex(active?0x55f4d9:0xffc36a)
      lens.material.emissive.setHex(active?0x11c29c:0x31789a)
      lens.rotation.set(.23*Math.sin(t+count),t*1.23+count,t*.43)
    }
  }
  refresh(0)
  return {
    key:'vault',
    save:()=>stage,
    restore(n){
      stage=Number.isInteger(n)&&n>=0&&n<=4?n:0
      travel=stage?1:0
      notice=false
      refresh(0)
    },
    status(){
      return notice&&stage>0&&stage<4?'Midnight Atlas   /   '+(stage-1)+' of 3 lenses':''
    },
    target:()=>stage===4?null:stage===0?{...origin}:{...observatory},
    tick(t,dt,p){
      if(stage)travel=Math.min(1,travel+dt*1.7)
      refresh(t)
      if(!inside(p)){notice=false;return}
      if(!notice&&p.x>46&&stage>0&&stage<4){
        toast(directions,5)
        notice=true
      }
    },
    prompt(p){
      if(!stage&&entrance(p))return 'Open Vale’s chart room'
      if(stage&&inside(p))return stage===4?'Read Vale’s last chart':'Read the lens instructions'
      return ''
    },
    interact(p){
      if(!stage&&entrance(p)){
        stage=1
        travel=.001
        openDoor(travel)
        cue('advance')
        toast('Midnight Atlas   /   Follow the brass lines into Vale’s chart room.',4)
        return true
      }
      if(!stage||!inside(p))return false
      cue('ui')
      toast(stage===4?'“Iri, if the lamps go out, follow the whale west. It knows our way home.”':directions,6)
      return true
    },
    tag(ray,p){
      if(stage===0||stage===4||!inside(p))return false
      let best=.88,hit=0
      for(const {pivot,count} of optics){
        const center=pivot.position
        const distance=ray.origin.distanceTo(center)
        const miss=ray.distanceToPoint(center)
        if(miss>=best||distance>16)continue
        const direction=center.clone().sub(ray.origin).normalize()
        if(w.obstruction(ray.origin,direction,distance)<distance-.05)continue
        hit=count;best=miss
      }
      if(!hit)return false
      // Holding a pinch repeats pulses. Already lit lenses cannot erase progress.
      if(hit<stage)return true
      if(hit>stage){
        if(stage>1)stage=1
        cue('ui');toast('Out of sequence. Start with one ring, then two, then three.',3.3)
      }else{
        stage++
        note?.([0,55,62,67][hit])
        if(stage===4){
          cue('secret')
          toast('Midnight Atlas restored. The star whale is swimming over the harbor.',6)
        }else{
          cue('hit')
          toast(hit===1?'First lens tuned. Find two rings.':'Second lens tuned. Find three rings.',3)
        }
      }
      return true
    },
  }
}
