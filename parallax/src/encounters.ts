import * as THREE from 'three'
import { makePerson,makeCrystal,makeDrone,makeRelay } from './actors'
import { shadowMap } from './port'
import { Story, places, flights, echoes } from './story'
import type { Flight, Place, Conversation, Destination } from './story'
import type { Pos, World } from './world'
import type { Soundscape } from './audio'

const distance=(a:Pos,b:Pos)=>Math.hypot(a.x-b.x,a.z-b.z,a.y-b.y)
const cast=new THREE.Vector3()
const clamp=THREE.MathUtils.clamp
const colormint=0x87fff2
type Model={root:THREE.Object3D;update:(t:number,activity:number,text?:string,age?:number)=>void}
type Surveyor={model:Model;flight:Flight;id:number;anchor:Pos;next:number}
type Pulse={mesh:THREE.Mesh; velocity:THREE.Vector3; ttl:number}
const rumors:Record<Place,string>={
  pilot:'The quickest way to the market is to follow the sea. Its roof looks like the inside of a shell.',
  market:'The wheel has been turning without a motor for years. Try the walkway out past the market.',
  archive:'They built the upper garden over two hills. Take the east ramp behind the market or the one by the gate.',
  ferry:'Morrow navigation log. Passenger cabin unlocked. One unsent message remains.',
  garden:'Optical array tracking Eos. The lookout balcony to the west is open until the last bell.',
  gate:'The tide is holding. The ferry lights are visible from the other side.',
}

/** The port's cast, optional finds, objective encounters and short-lived energy effects. */
export class Encounters {
  story=new Story()
  shield=1
  danger=0
  aiming=false
  lastHit=-10
  lastTag=-10
  fired=false
  private hurtAt=-10
  private crew:{model:Model;home:Destination;key:Place;shadow:THREE.Mesh}[]=[]
  private passers:{model:Model;a:Pos;b:Pos;shadow:THREE.Mesh;period:number}[]=[]
  private prisms:Model[]=[]
  private drones:Surveyor[]=[]
  private pulses:Pulse[]=[]
  private bursts:{mesh:THREE.Mesh;ttl:number}[]=[]
  private active:Surveyor|null=null
  private gaze=new THREE.Vector3()
  private portraitLine=new THREE.Line3()
  private ray=new THREE.Raycaster()
  private portal=new THREE.Group()
  private glow=new THREE.MeshBasicMaterial({color:colormint,transparent:true,opacity:.8,blending:THREE.AdditiveBlending,depthWrite:false})
  private ring=new THREE.TorusGeometry(1,.028,5,32)
  private orb=new THREE.IcosahedronGeometry(.19,1)
  private plasma=new THREE.MeshBasicMaterial({color:0xff733e})
  private beam=new THREE.Mesh(new THREE.CylinderGeometry(.019,.04,1,5),new THREE.MeshBasicMaterial({
    color:colormint,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,
  }))
  private staticLine:Conversation|null=null
  constructor(private w:World,private audio:Soundscape,private toast:(text:string,seconds?:number)=>void){
    const map=shadowMap()
    const material=new THREE.MeshBasicMaterial({color:0x071829,map,depthWrite:false,transparent:true})
    const patch=new THREE.PlaneGeometry(1.7,1.3)
    const install=(m:Model,p:Pos)=>{
      m.root.position.copy(p)
      const shadow=new THREE.Mesh(patch,material)
      shadow.rotation.x=-Math.PI/2
      shadow.position.set(p.x,p.y+.05,p.z)
      w.scene.add(m.root,shadow)
      return shadow
    }
    for(const key of Object.keys(places) as Place[]){
      const i=this.crew.length, home=places[key]
      const role=key==='pilot'?'pilot':key==='market'?'worker':key==='archive'?'archivist':null
      const model=role?makePerson(role,i):makeRelay(i)
      this.crew.push({model,home,key,shadow:install(model,home)})
    }
    for(const [x,z,x2,z2,y] of [
      [-2,36,-2,-2,0],[2,34,2,-21,0],[-34,33,-34,-35,0],[-36,-66,-36,-26,0],
      [-33,-37,-33,17,0],[-3,-30,-3,-72,0],[2,-78,2,-43,0],
      [-57,22,-69,22,0],[-59,-73,-48,-73,0],[70.35,-30,70.35,-61,8],
      [-15,-16,-26,-16,0],[20,-46,30,-46,0],
    ]){
      const i=this.passers.length
      const model=makePerson(i%4?'commuter':'worker',i+4)
      const a={x,y,z},b={x:x2,y,z:z2}
      this.passers.push({model,a,b,shadow:install(model,a),period:Math.max(6,distance(a,b)/1.3)})
    }
    for(const [p] of echoes){
      const m=makeCrystal(this.prisms.length)
      m.root.position.set(p.x,p.y+1,p.z)
      this.prisms.push(m)
      w.scene.add(m.root)
    }
    for(const k of Object.keys(flights) as Flight[]){
      flights[k].forEach(([x,y,z],id)=>{
        const model=makeDrone(this.drones.length)
        this.drones.push({model,anchor:{x,y,z},id,flight:k,next:0})
        model.root.visible=false
        model.root.scale.setScalar(1.45)
        w.scene.add(model.root)
      })
    }
    for(let i=0;i<3;i++){
      const loop=new THREE.Mesh(this.ring,this.glow)
      loop.position.z=-i*.8
      this.portal.add(loop)
    }
    this.portal.position.set(0,5.5,-99)
    this.beam.visible=false
    w.scene.add(this.beam,this.portal)
  }
  reset(){
    this.story=new Story()
    this.shield=1;this.danger=0;this.staticLine=null
    this.lastHit=this.lastTag=this.hurtAt=-10
    this.clearPulses()
    this.active=null
    this.crew[0].model.root.position.x=0
    this.crew[0].shadow.position.x=0
  }
  private clearPulses(){
    for(const p of this.pulses)this.w.scene.remove(p.mesh)
    this.pulses.length=0
  }
  get dialogue(){return this.staticLine??this.story.line??null}
  choose(i:number){
    if(this.staticLine){this.staticLine=null;return 'back'}
    if(!this.story.choose(i))return 'stay'
    if(this.story.extra)return 'stay'
    this.audio.play(this.story.complete?'finish':'advance')
    if(this.story.scene.destination==='garden')this.toast('Follow the chart to either east ramp.',4)
    return this.story.complete?'finish':'back'
  }
  get aimRay(){return this.ray.ray}
  get surveyors(){
    return this.drones.filter(d=>d.model.root.visible).map(d=>{
      const {x,y,z}=d.model.root.position
      return {x,y,z,id:d.flight+d.id}
    })
  }
  private nearby(p:Pos){
    if(this.story.scene.flight)return null
    let closest=null as typeof this.crew[number]|null
    let limit=3.1
    for(const member of this.crew){
      const d=distance(member.model.root.position,p)
      if(d<limit) {closest=member;limit=d}
    }
    return closest
  }
  conversationSubject(p:Pos){
    const member=this.nearby(p)
    return member&&(member.key==='pilot'||member.key==='market'||member.key==='archive')?member.model.root:null
  }
  prompt(p:Pos){
    const nearby=this.nearby(p)
    if(!nearby)return ''
    return (['market','archive','pilot'].includes(nearby.key)?'Speak to ':'Inspect ')+nearby.home.label
  }
  interact(p:Pos){
    const nearby=this.nearby(p)
    if(!nearby)return false
    this.staticLine=null
    if(!this.story.line||nearby.key!==this.story.scene.destination)
      this.staticLine={speaker:nearby.home.label,text:rumors[nearby.key],choices:['Return']}
    this.audio.play('talk')
    return true
  }
  destination(p:Pos):Destination|null{
    if(!this.story.scene.flight)return this.story.target
    let closest:Surveyor|undefined
    let limit=Infinity
    for(const d of this.drones){
      if(d.flight!==this.story.scene.flight||this.story.tags.has(d.flight+d.id))continue
      const r=distance(d.anchor,p)
      if(r<limit){closest=d;limit=r}
    }
    return closest?{...closest.anchor,label:'Surveyor'}:this.story.target
  }
  private burst(at:THREE.Vector3){
    const m=new THREE.Mesh(this.ring,this.glow)
    m.position.copy(at)
    m.lookAt(this.ray.ray.origin)
    this.w.scene.add(m)
    this.bursts.push({mesh:m,ttl:.46})
  }
  private sendPulse(start:THREE.Vector3,to:THREE.Vector3){
    const mesh=new THREE.Mesh(this.orb,this.plasma)
    mesh.position.copy(start)
    const halo=new THREE.Mesh(this.ring,this.plasma)
    halo.scale.setScalar(.37)
    mesh.add(halo)
    mesh.lookAt(to)
    this.w.scene.add(mesh)
    this.pulses.push({mesh,velocity:to.clone().sub(start).normalize().multiplyScalar(5.6),ttl:4.2})
  }
  private simulate(t:number,dt:number,p:Pos,camera:THREE.PerspectiveCamera){
    const eye=camera.position
    let threat=0
    for(const d of this.drones) {
      const {model,anchor,flight,id}=d,root=model.root
      const present=this.story.scene.flight===flight&&!this.story.tags.has(flight+id)
      if(!present) {root.visible=false;d.next=t+2.5+id*1.1;continue}
      const range=distance(anchor,p)
      root.visible=range<=75
      if(!root.visible)continue
      const a=t*(.85+id*.14)+id*2
      const approach=flight==='market', ferry=flight==='ferry'
      const altitude=approach?2.47:ferry?2.22:3.1
      const lateral=approach?.73:ferry?1.48:2
      const sway=ferry?2.4:approach?.47:1.6
      const arch=flight==='gate'?1.25:.4
      root.position.set(anchor.x+lateral*Math.sin(a),anchor.y+altitude+arch*Math.cos(a*1.2),anchor.z+sway*Math.cos(a))
      root.scale.setScalar((approach?1.7:1.62)+.085*Math.sin(4*t+id))
      root.rotation.y=Math.atan2(eye.x-root.position.x,eye.z-root.position.z)
      model.update(t,range<16?1:.3)
      if(range<19) {
        threat=Math.max(threat,clamp(1-range/25,0,1))
        const length=cast.copy(eye).sub(root.position).length()
        if(t>d.next&&this.w.obstruction(root.position,cast.normalize(),length)>=length){
          this.sendPulse(root.position,eye)
          d.next=t+4.4+id*.41
        }
      } else d.next=Math.max(d.next,t+1.8+id*.5)
    }
    this.danger=threat
    for(let i=this.pulses.length-1;i>=0;i--){
      const pulse=this.pulses[i]
      const step=dt*pulse.velocity.length()
      if(this.w.obstruction(pulse.mesh.position,cast.copy(pulse.velocity).normalize(),step)<step){
        this.w.scene.remove(pulse.mesh);this.pulses.splice(i,1)
        continue
      }
      pulse.mesh.position.addScaledVector(pulse.velocity,dt)
      pulse.mesh.rotateZ(dt*4)
      pulse.ttl-=dt
      if(pulse.mesh.position.distanceTo(eye)<.72 && t-this.hurtAt>.6){
        pulse.ttl=0;this.hurtAt=t;this.shield=Math.max(0,this.shield-.16)
        this.audio.play('hurt')
        if(!this.shield){
          this.toast('Shield recharging. Surveyors are briefly quiet.',3)
          this.shield=.5
          for(const d of this.drones)d.next=t+6
          this.clearPulses()
          break
        }
      }
      if(pulse.ttl<=0){
        this.w.scene.remove(pulse.mesh);this.pulses.splice(i,1)
      }
    }
    if(t-this.hurtAt>3.5)this.shield=Math.min(1,this.shield+.09*dt)
  }
  tick(t:number,dt:number,p:Pos,camera:THREE.PerspectiveCamera,play:boolean,subject?:THREE.Object3D,age=0) {
    this.fired=false
    this.beam.visible=t-this.lastTag<.105
    this.beam.material.opacity=Math.max(0,1-(t-this.lastTag)/.105)
    this.portal.visible=this.story.complete
    if(this.portal.visible)this.portal.children.forEach((m,i)=>m.scale.setScalar(4.25+.5*Math.sin(t*2+i*2)))
    for(let i=this.bursts.length-1;i>=0;i--){
      const item=this.bursts[i];item.ttl-=dt
      item.mesh.scale.setScalar((.47-item.ttl)*3)
      if(item.ttl<=0){this.w.scene.remove(item.mesh);this.bursts.splice(i,1)}
    }
    for(const {model,home,key,shadow} of this.crew){
      if(key==='pilot'){
        const side=this.story.stage===0?0:3.05
        model.root.position.x=THREE.MathUtils.damp(model.root.position.x,side,3.1,dt)
        shadow.position.x=model.root.position.x
      }
      const d=distance(home,camera.position)
      model.root.visible=shadow.visible=d<75
      if(d>75)continue
      const moving=key==='pilot'&&Math.abs(model.root.position.x-(this.story.stage?3.05:0))>.15
      const viewer=subject===model.root?camera.position:p
      model.root.rotation.y=moving?Math.PI/2:Math.atan2(viewer.x-model.root.position.x,viewer.z-home.z)
      const powered=this.story.complete||key==='ferry'&&this.story.stage>5||key==='garden'&&this.story.stage>6
      const line=subject===model.root?this.dialogue?.text:undefined
      model.update(t,moving||powered&&['ferry','garden','gate'].includes(key)?1:d<4?.4:0,line,age)
    }
    // The clock stops during dialogue. Keep a crossing pedestrian from
    // blocking the entire conversation, including the path through the archive.
    if(subject){
      this.portraitLine.set(camera.position,subject.position)
      this.portraitLine.start.y=subject.position.y
    }
    this.passers.forEach(({model,shadow,a,b,period},i)=>{
      const k=(t/period+i*.726)%2, f=k<1?k:2-k
      const point=model.root.position
      point.set(a.x+(b.x-a.x)*f,a.y,a.z+(b.z-a.z)*f)
      const clear=!subject||this.portraitLine.closestPointToPoint(point,true,cast).distanceToSquared(point)>.54**2
      model.root.visible=shadow.visible=clear&&distance(point,camera.position)<55
      if(!model.root.visible)return
      model.root.rotation.y=Math.atan2(b.x-a.x,b.z-a.z)+(k>1?Math.PI:0)
      model.update(t,1)
      shadow.position.set(point.x,point.y+.05,point.z)
    })
    this.prisms.forEach((model,i)=>{
      const [home,line]=echoes[i]
      const range=distance(home,p)
      model.root.visible=!this.story.found.has(i)&&range<48
      if(!model.root.visible)return
      model.root.position.y=home.y+.95+Math.sin(t*2+i)*.11
      model.update(t,0)
      if(play&&range<1.9){
        this.story.found.add(i)
        this.burst(model.root.position);this.audio.play('secret')
        this.toast(home.label+'   /   '+line,6)
      }
    })
    if(play)this.simulate(t,dt,p,camera)
    else if(!this.story.scene.flight) for(const d of this.drones)d.model.root.visible=false
  }
  aim(camera:THREE.PerspectiveCamera,x:number,y:number,webcam:boolean) {
    this.ray.setFromCamera(new THREE.Vector2(x*2-1,1-y*2),camera)
    const {origin,direction}=this.ray.ray
    this.active=null
    const reach=this.w.obstruction(origin,direction,64)
    this.gaze.copy(origin).addScaledVector(direction,reach)
    let best=Infinity
    for(const d of this.drones){
      if(!d.model.root.visible)continue
      const center=d.model.root.position
      const along=cast.copy(center).sub(origin).dot(direction)
      if(along<=0||along>37||along>reach+.6)continue
      const offset=this.ray.ray.distanceToPoint(center)
      const assist=.8+along*(webcam?.065:.021)
      if(offset<assist && offset/assist<best){
        best=offset/assist
        this.active=d
        this.gaze.copy(center)
      }
    }
    this.aiming=!!this.active
  }
  tag(t:number,camera:THREE.PerspectiveCamera,tip:{x:number;y:number}) {
    if(t-this.lastTag<.225)return
    this.lastTag=t
    this.fired=true
    this.audio.play('tag')
    const a=new THREE.Vector3(tip.x*2-1,1-tip.y*2,.88).unproject(camera)
    this.beam.visible=true;this.beam.material.opacity=1
    this.beam.position.copy(a).lerp(this.gaze,.5)
    const delta=cast.copy(this.gaze).sub(a)
    this.beam.scale.y=delta.length()
    this.beam.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize())
    const hit=this.active
    if(!hit || !this.story.tag(hit.flight,hit.id))return
    this.lastHit=t
    this.burst(hit.model.root.position)
    hit.model.root.visible=false
    this.active=null
    if(!this.story.scene.flight) {
      this.clearPulses()
      this.audio.play('clear')
      this.toast('Signal clear. '+this.story.scene.objective,3.5)
    }else this.audio.play('hit')
  }
}
