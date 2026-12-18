import * as THREE from 'three'
import { Arms } from './arms'
import { applyDaylight, createAtmosphere } from './atmosphere'
import { Soundscape } from './audio'
import { LocalCamera } from './camera'
import { Chart } from './chart'
import { conversationView } from './conversation-view'
import { buildDistricts } from './districts'
import { Encounters } from './encounters'
import { Gestures } from './gestures'
import { TorsoControls } from './torso'
import { SaveSlot } from './save'
import type { SideQuest,QuestHost } from './quests'
import { buildRace } from './race'
import { buildVault } from './vault'
import { buildTideQuest } from './tidequest'
import { Journal } from './journal'
import type { Destination } from './story'
import { buildHarbor } from './harbor'
import { GameUI } from './interface'
import { Navigator } from './navigation'
import { buildPort } from './port'
import { addPaving } from './paving'
import { buildCityLife } from './citylife'
import { echoes } from './story'
import { buildUpper } from './upper'
import { Player,World } from './world'
import type { Pos } from './world'
import type { Graphics,Screen,UIState } from './ui-types'
import type { TrackingState } from './tracking'

const clamp=THREE.MathUtils.clamp
const canvas=document.querySelector<HTMLCanvasElement>('#view')!
const boot=document.getElementById('boot')!
const distance=(a:Pos,b:Pos)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
function district(p:Pos){
  if(p.x>=44&&p.z>8)return 'Midnight Atlas'
  if(p.x>43)return p.y>=11?'Eos Lookout':'Sky Garden'
  if(p.x<-44)return p.z<-63?'Morrow Landing':p.z<-23?'Octant Wheel':p.z<4?'Brine Pier':'Beacon Walk'
  if(p.z<-82)return 'North Gate'
  if(p.x<-28&&p.z<-60)return 'Ferry Terminal'
  if(p.x<-30)return 'Sound Promenade'
  if(p.x>8&&p.z<-31&&p.z>-59)return 'Tide Archive'
  if(p.x<-7&&p.z<0&&p.z>-29)return 'Meridian Market'
  return p.z>0?'Arrival Plaza':'Meridian Avenue'
}

class Parallax {
  readonly world=new World()
  readonly player=new Player()
  readonly renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
  readonly camera=new THREE.PerspectiveCamera(70,1,.065,850)
  readonly arms=new Arms()
  readonly audio=new Soundscape()
  readonly gestures=new Gestures()
  readonly sun=new THREE.DirectionalLight(0xffd09a,3.4)
  readonly atmosphere=createAtmosphere(this.world.scene)
  readonly cast:Encounters
  private navigator:Navigator
  readonly torsoInput=new TorsoControls()
  readonly slot=new SaveSlot()
  readonly quests:SideQuest[]=[]
  private hasSave=false
  private hasPlayed=false
  private saveAt=-10
  private savedProgress=''
  private customGoal:Destination|null=null
  private beforeMap:Screen='play'
  private torso=false
  private torsoCommand:ReturnType<TorsoControls['update']>|null=null
  private lastFrame=-Infinity
  private missedSince=0
  readonly ui:GameUI
  readonly map:Chart
  readonly journal:Journal
  readonly webcam:LocalCamera
  private screen:Screen='title'
  private mode:UIState['mode']='keyboard'
  private graphics:Graphics='medium'
  private mirror=true
  private muted=true
  private error=''
  private cameraStatus:'active'|'inactive'|'denied'|'error'='inactive'
  private subjects=0
  private sample:TrackingState|null=null
  private lockedBefore=false
  private session=0
  private pressed=new Set<string>()
  private mouseDown=false
  private click=false
  private drag=false
  private dragX=0
  private dragY=0
  private jump=false
  private interact=false
  private pinch=false
  private reach=false
  private t=0
  private time=0
  private now=0
  private toastText=''
  private toastTime=0
  private lastDraw=0
  private conserve=false
  private lastHud=0
  private routeAt=-10
  private path:Pos[]=[]
  private destination=''
  private destinationPos:Pos|null=null
  private tipTime=0
  private aimX=.5
  private aimY=.5
  private seenPointer=false
  private fps=0
  private renders=0
  private second=0
  private baseFov=70
  private portrait:ReturnType<typeof conversationView>|null=null
  private portraitAge=0
  private readonly stillPortrait=matchMedia('(prefers-reduced-motion: reduce)')
  constructor(){
    const {world:w,renderer:r,camera,sun}=this
    r.autoClear=false
    r.info.autoReset=false
    r.shadowMap.type=THREE.PCFShadowMap
    r.shadowMap.autoUpdate=false
    r.outputColorSpace=THREE.SRGBColorSpace
    w.scene.background=new THREE.Color(0xffc4a6)
    w.scene.fog=new THREE.FogExp2(0xffb998,.0058)
    const fill=new THREE.HemisphereLight(0xfff2ef,0xaeadd2,1.75)
    const rim=new THREE.DirectionalLight(0xa2d7ff,.86)
    rim.position.set(40,42,48)
    sun.position.set(-105,86,-146)
    sun.target.position.set(0,0,-26)
    sun.castShadow=true
    Object.assign(sun.shadow.camera,{near:.5,far:440,left:-122,right:122,top:99,bottom:-99})
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.mapSize.set(2048,2048)
    sun.shadow.normalBias=.09
    sun.shadow.bias=-.00015
    sun.shadow.radius=2
    w.scene.add(fill,rim,sun,sun.target)
    applyDaylight(w.scene,sun,fill,rim)
    camera.rotation.order='YXZ'
    buildPort(w)
    buildDistricts(w)
    buildUpper(w)
    buildHarbor(w)
    const host:QuestHost={world:w,toast:(text,duration)=>this.notify(text,duration),
      cue:name=>this.audio.play(name),note:pitch=>this.audio.note(pitch)}
    this.quests.push(buildRace(host),buildTideQuest(host),buildVault(host))
    buildCityLife(w)
    addPaving(w)
    w.bake()
    this.navigator=new Navigator(w)
    this.cast=new Encounters(w,this.audio,(text,duration)=>this.notify(text,duration))
    this.map=new Chart(()=>this.show(this.beforeMap),w)
    this.journal=new Journal(()=>this.show('play'))
    const prior=this.slot.read()
    if(prior){
      for(const quest of this.quests)quest.restore(prior.extras[quest.key]??0)
      this.slot.restore(prior,this.cast.story,this.player,w)
      this.hasSave=true
    }
    this.ui=new GameUI({
      start:mode=>void this.start(mode),
      resume:()=>this.resume(),
      pause:()=>this.pause(),
      title:()=>this.title(),
      retry:()=>void this.start('camera'),
      recalibrate:()=>this.calibrate(),
      toggleMirror:()=>this.toggleMirror(),
      toggleTorso:()=>this.toggleTorso(),
      setGraphics:level=>this.quality(level),
      toggleSound:()=>{
        this.muted=!this.muted;this.audio.setMuted(this.muted)
        if(!this.muted){this.audio.unlock();this.audio.play('ui')}
        this.hud()
      },
      choose:index=>this.choose(index),
      chart:()=>this.chart(),
      replay:()=>{if(this.restart()){this.resume();this.checkpoint(true)}},
    })
    this.webcam=new LocalCamera(this.ui.video,frame=>{
      this.lastFrame=frame.time
      this.subjects=frame.poses.length
      this.sample=this.gestures.update(frame)
      if(this.torso){
        this.torsoCommand=this.torsoInput.update(this.gestures.subject,frame.time)
        if(this.torsoCommand.jump&&this.screen==='play')this.jump=true
      }
    },message=>this.cameraError(message))
    this.bindControls()
    this.quality('medium')
    this.installQA()
    this.draw(performance.now())
    boot.remove()
  }

  private installQA(){
    if(!['localhost','127.0.0.1'].includes(location.hostname)||new URLSearchParams(location.search).get('qa')!=='1')return
    Object.defineProperty(window,'__PARALLAX_TEST__',{value:Object.freeze({
      snapshot:()=>{
        const now=performance.now()
        const t=this.cameraStatus==='active'?this.motion(this.gestures.sample(now)):null
        const calibrated=t?.status==='locked',live=calibrated&&this.screen==='play'
        return {
          camera:this.cameraStatus,calibrated,subjects:now-this.lastFrame<285?this.subjects:0,primaryIsCenter:this.gestures.primaryIsCenter,
          tracking:calibrated?'tracking':this.lockedBefore&&t?'lost':'idle',
          cameraMotionActive:!!(live&&(t.forward||t.strafe||t.turn||t.look)),
          cameraActionActive:!!(live&&(t.fire||t.interact)),
          fallbackPlayable:['title','error','starting','calibration','pause'].includes(this.screen)||this.mode==='keyboard'||(this.screen==='play'&&!calibrated),
        }
      },
      game:()=>{
        const {x,y,z,yaw,pitch,speed}=this.player
        const {calls,triangles}=this.renderer.info.render
        return {x,y,z,yaw,pitch,speed,calls,triangles,fps:this.fps,screen:this.screen,mode:this.mode,
          stage:this.cast.story.stage,objective:this.cast.story.objective,goal:this.goal(),
          prompt:this.prompt(),target:this.cast.aiming,targets:this.cast.surveyors,found:this.cast.story.found.size,
          tags:this.cast.story.tags.size,extras:this.extras(),route:this.path.map(p=>({...p})),graphics:this.graphics}
      },
    })})
  }
  private quality(level:Graphics){
    this.graphics=level
    const r=this.renderer
    r.shadowMap.enabled=level!=='low'
    r.shadowMap.needsUpdate=true
    this.resize()
    this.hud()
  }
  private resize(){
    const w=innerWidth,h=Math.max(1,innerHeight)
    const pixels=this.conserve?650000:this.graphics==='low'?850000:this.graphics==='medium'?1700000:3400000
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,Math.sqrt(pixels/(w*h))))
    this.renderer.setSize(w,h,false)
    this.camera.aspect=w/h
    this.camera.updateProjectionMatrix()
    if(this.screen==='dialogue')this.frameConversation()
  }
  private frameConversation(){
    const subject=this.cast.conversationSubject(this.player)
    const panel=document.querySelector<HTMLElement>('.px-speech')
    this.portrait=subject&&panel?conversationView(this.world,this.player,subject,
      this.camera.aspect,panel.offsetTop/Math.max(1,innerHeight)):null
  }
  private notify(text:string,duration=3){this.toastText=text;this.toastTime=this.time+duration}
  private release(){
    this.pressed.clear()
    this.mouseDown=this.click=this.drag=this.jump=this.interact=false
    this.player.stop()
    if(document.pointerLockElement)document.exitPointerLock()
  }
  private show(next:Screen) {
    if(next!=='play')this.release()
    if(this.screen==='play'||next==='finish')this.checkpoint(true)
    if(next!=='chart')this.map.hide()
    if(next!=='journal')this.journal.hide()
    this.screen=next
    this.portrait=null
    this.portraitAge=0
    if(next==='play'){
      this.hasPlayed=true
      this.routeAt=-10
      canvas.focus({preventScroll:true})
    }
    this.hud()
    if(next==='dialogue')this.frameConversation()
  }
  private extras(){
    return Object.fromEntries(this.quests.map(q=>[q.key,q.save()]))
  }
  private checkpoint(force=false){
    if(!this.hasPlayed)return
    const s=this.cast.story
    const progress=[s.stage,s.extra,s.tags.size,s.found.size,...this.quests.map(q=>q.save())].join('/')
    if(!force&&progress===this.savedProgress&&this.time-this.saveAt<5)return
    this.saveAt=this.time
    this.savedProgress=progress
    const previousError=this.slot.error
    if(this.slot.write(s,this.player,this.extras()))this.hasSave=true
    else if(!previousError&&!this.slot.conflicted)this.notify(this.slot.error,6)
  }
  private restart(){
    if(!this.slot.erase()&&this.slot.conflicted){this.hud();return false}
    this.cast.reset();this.player.reset()
    this.customGoal=null
    for(const quest of this.quests)quest.restore(0)
    this.navigator=new Navigator(this.world)
    this.hasPlayed=true
    this.hasSave=false
    this.toastTime=0;this.path=[];this.routeAt=-10
    this.tipTime=this.time+12
    return true
  }
  private stopCamera(){
    this.session++
    this.webcam.stop();this.gestures.reset()
    this.torsoInput.reset();this.torsoCommand=null
    this.missedSince=0;this.lastFrame=-Infinity
    this.sample=null;this.cameraStatus='inactive';this.subjects=0
    this.lockedBefore=this.pinch=this.reach=false
  }
  private title(){
    this.checkpoint(true)
    this.stopCamera()
    this.mode='keyboard'
    this.show('title')
  }
  private cameraError(message:string){
    this.stopCamera()
    this.cameraStatus=/denied/i.test(message)?'denied':'error'
    this.error=message
    this.show('error')
  }
  private async start(mode:UIState['mode']){
    this.audio.play('ui')
    if(this.screen==='title'&&!this.hasSave)this.tipTime=this.time+12
    this.stopCamera()
    this.mode=mode
    if(mode==='keyboard'){
      this.tipTime=this.time+12
      this.show('play')
      return
    }
    this.error=''
    this.show('starting')
    const id=this.session
    try{
      await this.webcam.start()
      if(id!==this.session)return
      this.cameraStatus='active'
      this.calibrate()
    }catch(err){
      if(id===this.session)this.cameraError(err instanceof Error?err.message:'Camera could not start.')
    }
  }
  private calibrate(){
    if(this.mode!=='camera')return
    if(this.cameraStatus!=='active'){void this.start('camera');return}
    this.gestures.reset()
    this.torsoInput.reset();this.torsoCommand=null;this.missedSince=0
    this.lockedBefore=this.reach=this.pinch=false
    this.sample=this.gestures.sample(performance.now())
    this.show('calibration')
  }
  private motion(state:TrackingState):TrackingState{
    const command=this.torsoCommand
    if(!this.torso||state.status!=='locked')return state
    if(!command)return {...state,strafe:0,forward:0,turn:0,run:false,hint:'Torso · Relax your shoulders.'}
    return {...state,strafe:0,forward:command.forward,run:command.run,turn:command.turn,
      hint:'Torso · '+command.hint}
  }
  private toggleTorso(){
    this.torso=!this.torso
    this.torsoInput.reset();this.torsoCommand=null
    this.player.stop()
    this.jump=false
    if(this.screen==='play')this.notify(this.torso?'Torso steering on. Rest briefly, then lean forward.':'Hand steering on. Lift your left hand to walk.',4)
    this.hud()
  }
  private toggleMirror(){this.mirror=!this.mirror;this.hud()}
  private pause(){if(this.screen==='play')this.show('pause')}
  private resume(){this.show('play')}
  private chart(){
    if(this.screen==='chart'){this.show(this.beforeMap);return}
    if(this.screen!=='play'&&this.screen!=='pause')return
    this.beforeMap=this.screen
    this.show('chart')
    this.updatePath(true)
    const found=Array.from(this.cast.story.found,i=>echoes[i][0])
    this.map.show(this.player,this.goal(),found,this.path)
  }
  private openJournal(){
    if(this.screen==='journal'){this.show('play');return}
    if(this.screen!=='play')return
    this.show('journal')
    this.journal.show(this.cast.story,this.extras(),goal=>{
      this.customGoal=goal
      this.show('play')
      this.notify(goal?'Tracking '+goal.label+'  ·  J to change route':'Main route selected')
    })
  }
  private prompt(){
    const quest=this.quests.find(q=>q.prompt(this.player))
    return quest?.prompt(this.player)||this.cast.prompt(this.player)
  }
  private goal():Destination|null{
    const gate=this.quests.find(q=>q.key==='race')?.target?.()
    if(gate)return {...gate,label:'Lantern gate'}
    return this.customGoal??this.cast.destination(this.player)
  }
  private interactNearby(){
    const p=this.player
    for(const quest of this.quests){
      const previous=quest.save()
      if(!quest.interact(p))continue
      if(quest.key==='vault'&&!previous&&quest.save()){
        this.navigator=new Navigator(this.world)
        this.renderer.shadowMap.needsUpdate=true
      }
      if(quest.key==='race')this.customGoal=null
      else if(quest.save()!==previous) {
        const next=quest.target?.()
        const label=quest.key==='tide'?'Tide bell '+(quest.save()+1):'Atlas · Chart room'
        this.customGoal=next?{...next,label}:null
      }
      this.routeAt=-10
      return true
    }
    return false
  }
  private choose(index:number){
    if(this.screen!=='dialogue')return
    const result=this.cast.choose(index)
    if(result==='back'){
      this.checkpoint(true)
      if(this.cast.story.scene.flight==='market')this.notify(this.mode==='camera'
        ?'Aim your right hand at an orange surveyor. Open your hand, then pinch.'
        :'Aim at an orange surveyor, then click or press F to tag it.',7)
      this.show('play')
    }
    else if(result==='finish')this.show('finish')
    else{
      if(result==='stay'&&this.cast.story.extra)this.checkpoint(true)
      this.hud()
      this.portraitAge=0
      this.frameConversation()
    }
  }
  private bindControls(){
    addEventListener('resize',()=>this.resize())
    addEventListener('keydown',e=>{
      if(e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey)return
      const key=e.code
      if(key==='Escape'){
        if(e.repeat)return
        if(this.screen==='pause')this.resume()
        else if(this.screen==='chart')this.chart()
        else if(this.screen==='dialogue'||this.screen==='journal')this.show('play')
        else if(['starting','calibration','error'].includes(this.screen))this.title()
        else this.pause()
        return
      }
      if(this.screen==='dialogue'&&!e.repeat){
        if(key==='Digit1'||key==='KeyE'||key==='Enter')this.choose(0)
        if(key==='Digit2')this.choose(1)
        return
      }
      if(key==='KeyT'&&!e.repeat&&this.mode==='camera'&&['play','pause','calibration'].includes(this.screen)){this.toggleTorso();return}
      if(key==='KeyJ'&&!e.repeat){this.openJournal();return}
      if(key==='KeyM'&&!e.repeat){this.chart();return}
      if(key==='KeyC'&&!e.repeat&&['play','calibration','pause'].includes(this.screen)){this.calibrate();return}
      if(key==='KeyV'&&!e.repeat&&this.screen==='play'){this.toggleMirror();return}
      if(this.screen!=='play')return
      if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(key))e.preventDefault()
      this.pressed.add(key)
      if(!e.repeat){
        if(key==='Space')this.jump=true
        if(key==='KeyE')this.interact=true
        if(key==='KeyF')this.click=true
      }
    })
    addEventListener('keyup',e=>this.pressed.delete(e.code))
    canvas.addEventListener('mousedown',e=>{
      if(this.screen!=='play'||e.button!==0)return
      this.mouseDown=this.click=true
      if(this.mode==='keyboard'&&!document.pointerLockElement){
        this.drag=true
        this.dragX=e.clientX
        this.dragY=e.clientY
        if(canvas.requestPointerLock){
          const fallback=()=>this.notify('Drag to look or use the arrow keys.',4)
          try{ canvas.requestPointerLock()?.catch(fallback) }
          catch{ fallback() }
        }
      }
    })
    const releaseMouse=()=>{this.mouseDown=false;this.drag=false}
    addEventListener('mouseup',releaseMouse)
    document.addEventListener('mouseleave',()=>{if(!document.pointerLockElement)releaseMouse()})
    addEventListener('mousemove',e=>{
      if(this.screen!=='play'||this.mode!=='keyboard'||(!this.drag&&document.pointerLockElement!==canvas))return
      const captured=document.pointerLockElement===canvas
      const dx=captured?e.movementX:e.clientX-this.dragX
      const dy=captured?e.movementY:e.clientY-this.dragY
      this.dragX=e.clientX
      this.dragY=e.clientY
      this.player.yaw-=dx*.0024
      this.player.pitch=clamp(this.player.pitch-dy*.00215,-1.34,1.34)
    })
    document.addEventListener('pointerlockchange',()=>{
      if(document.pointerLockElement===canvas){
        this.seenPointer=true
        if(this.screen!=='play')document.exitPointerLock()
      }else if(this.screen==='play'&&this.seenPointer)this.pause()
    })
    addEventListener('blur',()=>this.pause())
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.pause()})
    addEventListener('pagehide',()=>{this.checkpoint(true);this.stopCamera();this.audio.dispose()})
  }

  private updatePath(force=false){
    if(this.customGoal){
      const selected=this.customGoal
      if(echoes.some(([pos],i)=>this.cast.story.found.has(i)&&distance(selected,pos)<.01)||
        (selected.label.startsWith('Atlas')&&this.quests.find(q=>q.key==='vault')?.save()===4))this.customGoal=null
    }
    const goal=this.goal()
    if(!goal){this.path=[];this.destinationPos=null;return}
    if(force||!this.destinationPos||distance(goal,this.destinationPos)>.5||this.time-this.routeAt>.7){
      this.destination=goal.label
      this.destinationPos=goal
      this.path=this.navigator.route(this.player,goal)
      this.routeAt=this.time
    }
  }
  private marker():UIState['marker']{
    const p=this.player,goal=this.destinationPos
    if(!goal)return null
    const range=distance(p,goal)
    const surveyor=goal===this.destinationPos&&this.destination==='Surveyor'
    if(surveyor&&this.cast.aiming)return null
    if(range<2.9&&!surveyor)return null
    const mid=this.path.find(pt=>distance(pt,p)>1.45)
    const via=mid&&distance(mid,goal)>2&&range>5
    const point=via?mid:goal
    const pos=new THREE.Vector3(point.x,point.y+(via?1.45:surveyor?4.6:2.48),point.z)
    pos.applyMatrix4(this.camera.matrixWorldInverse)
    const behind=pos.z>-.25
    const side=pos.x
    pos.z=Math.min(-.25,pos.z)
    pos.applyMatrix4(this.camera.projectionMatrix)
    const x=behind?(side>=0?1.4:-1.4):pos.x
    const y=behind?0:pos.y
    const k=Math.max(1,Math.abs(x)/.81,Math.abs(y)/.68)
    return {x:.5+x/(2*k),y:.5-y/(2*k),offscreen:k>1,
      label:via?'Route to '+this.destination:this.destination,distance:range}
  }
  private displayTracking():TrackingState|null {
    const state=this.sample
    if(!state||state.status!=='lost'||!this.missedSince||this.now-this.missedSince>=260)return state
    // The controls stop on the first miss. Only the full recovery panel is debounced.
    return {...state,status:'locked',hint:'Holding position…'}
  }
  private hud(){
    const {cast:c,player:p}=this
    const play=this.screen==='play'
    this.ui.render({
      screen:this.screen,mode:this.mode,error:this.error,graphics:this.graphics,mirror:this.mirror,muted:this.muted,
      hasSave:this.hasSave,saveError:this.slot.error,torso:this.torso,challenge:this.quests.map(q=>q.status?.()).find(Boolean)??'',
      tracking:this.displayTracking(),district:district(p),chapter:c.story.scene.chapter,objective:c.story.objective,
      marker:play?this.marker():null,aimX:this.aimX,aimY:this.aimY,hit:this.t-c.lastHit<.22,target:c.aiming,
      prompt:play?this.prompt():'',toast:this.toastTime>this.time?this.toastText:'',
      dialogue:this.screen==='dialogue'?c.dialogue:null,shield:c.shield,secrets:c.story.found.size,totalSecrets:echoes.length,
      tagged:c.story.tags.size,ending:c.story.ending,mouseHint:!document.pointerLockElement&&this.time<this.tipTime,
    })
  }

  private controls(dt:number,tracking:TrackingState|null) {
    const p=this.player
    const down=(key:string)=>Number(this.pressed.has(key))
    const press=tracking?.interact&&!this.reach
    const pinch=tracking?.fire&&!this.pinch
    this.reach=!!tracking?.interact
    this.pinch=!!tracking?.fire
    if(this.screen==='dialogue'){
      if(press)this.choose(0)
      else if(pinch)this.choose((this.cast.dialogue?.choices.length??1)>1?1:0)
      return false
    }
    if(this.screen!=='play')return false
    if(this.mode==='camera'&&tracking?.status!=='locked'){
      p.stop();this.click=this.interact=this.jump=false
      return false
    }
    this.aimX=tracking?.aimX??.5;this.aimY=tracking?.aimY??.5
    const turn=down('ArrowRight')-down('ArrowLeft')+(tracking?.turn??0)
    const look=down('ArrowDown')-down('ArrowUp')+(tracking?.look??0)
    p.yaw-=turn*dt*1.93
    p.pitch=clamp(p.pitch-look*dt*1.35,-1.34,1.34)
    if(tracking&&!tracking.right)p.pitch*=Math.exp(-dt*2.3)
    const grounded=p.grounded
    p.step(this.world,{
      forward:clamp(down('KeyW')-down('KeyS')+(tracking?.forward??0),-1,1),
      strafe:clamp(down('KeyD')-down('KeyA')+(tracking?.strafe??0),-1,1),
      run:this.pressed.has('ShiftLeft')||this.pressed.has('ShiftRight')||!!tracking?.run,
      jump:this.jump,
    },dt)
    if(grounded&&!p.grounded&&this.jump)this.audio.play('jump')
    if(!grounded&&p.grounded)this.audio.play('land')
    this.jump=false
    if((press||this.interact)&&!this.interactNearby()&&this.cast.interact(p)){
      this.show('dialogue')
      return false
    }
    this.interact=false
    return true
  }

  private draw=(stamp:number)=>{
    const elapsed=stamp-this.lastDraw
    if(this.conserve!==this.webcam.underLoad){
      this.conserve=this.webcam.underLoad
      this.resize()
    }
    const cap=this.conserve?(this.screen==='play'?30:15):this.screen==='play'?60:this.screen==='calibration'?30:24
    if(this.lastDraw&&elapsed<1000/cap-1.2){requestAnimationFrame(this.draw);return}
    const dt=Math.min(.08,Math.max(0,elapsed*.001))
    this.lastDraw=stamp
    this.now=stamp
    if(stamp-this.second>=1000){
      this.fps=Math.round(this.renders*1000/(stamp-this.second));this.second=stamp;this.renders=0
    }
    this.renders++
    const {camera,cast:c,player:p,renderer:r}=this
    this.sample=this.cameraStatus==='active'?this.motion(this.gestures.sample(performance.now())):null
    if(this.sample?.status==='lost')this.missedSince ||= stamp
    else this.missedSince=0
    if(this.sample?.status==='locked'){
      this.lockedBefore=true
      if(this.screen==='calibration'){this.show('play');this.notify(this.torso?'Locked on. Rest briefly, then lean closer to walk.':'Locked on. Raise your left hand to walk.',4)}
    }
    const play=this.controls(dt,this.sample)
    const title=['title','error','starting','calibration'].includes(this.screen)
    if(play||title)this.t+=dt
    if(play)this.time+=dt
    if(title){
      const a=this.t*.058
      camera.position.set(-17+Math.cos(a)*3,6.5+Math.sin(a)*.37,32+Math.sin(a)*1.6)
      camera.rotation.set(.11,.43+Math.sin(a)*.06,0,'YXZ')
    }else if(this.portrait){
      camera.position.copy(this.portrait.position)
      camera.rotation.set(this.portrait.pitch,this.portrait.yaw,0,'YXZ')
    }else{
      const weight=clamp(p.speed/5.2,0,1)
      camera.position.set(p.x,p.y+1.64+Math.sin(p.stride*2)*.03*weight,p.z)
      camera.rotation.set(p.pitch,p.yaw,Math.cos(p.stride)*weight*.006,'YXZ')
    }
    const fov=title?63:70+clamp((p.speed-5)*1.32,0,6)
    this.baseFov+=(fov-this.baseFov)*(1-Math.exp(-dt*9))
    camera.fov=this.portrait?.fov??this.baseFov
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
    this.atmosphere(this.t,camera)
    this.world.tick(this.t,play||title?dt:0)
    if(this.portrait&&!this.stillPortrait.matches)this.portraitAge+=dt
    c.tick(this.t,play||title?dt:0,p,camera,play,this.portrait?.subject,this.portraitAge)
    if(play){
      for(const quest of this.quests)quest.tick(this.t,dt,p)
      c.aim(camera,this.aimX,this.aimY,this.mode==='camera')
      if(this.mouseDown||this.click||this.pressed.has('KeyF')||this.sample?.fire)c.tag(this.t,camera,this.arms.tip)
      if(c.fired)for(const quest of this.quests)if(quest.tag?.(c.aimRay,p))break
      this.click=false
      this.updatePath()
      this.checkpoint()
    }
    this.audio.update(dt,p,p.speed,c.danger,!play,p.yaw,p.grounded)
    r.info.reset()
    r.clear(true,true,true)
    r.render(this.world.scene,camera)
    if(this.screen==='play')this.arms.render(r,{
      dt,time:this.t,speed:p.speed,aimX:this.aimX,aimY:this.aimY,left:this.sample?.left??null,
      right:this.sample?.right??null,webcam:this.mode==='camera',firing:c.fired,
    })
    if(this.now-this.lastHud>=30){this.hud();this.lastHud=this.now}
    requestAnimationFrame(this.draw)
  }
}

try{
  new Parallax()
}catch(error){
  console.error('Parallax could not start',error)
  boot.innerHTML='<strong>PARALLAX</strong><p>Unable to start 3D graphics. Use a browser with WebGL 2 enabled and reload.</p>'
}
