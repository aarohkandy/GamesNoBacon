import { framingCue } from './framing'
import { STALE_MS } from '../../src/gestures'
import { LocalCamera } from '../../src/camera'
import { MotionControl } from './motion-control'
import type { MotionSample } from './motion-control'
import { LocalEyes } from '../../src/local-eyes'
import { assistTurn } from '../../src/iris'
import { PoseMirror } from './pose-mirror'
import { instructions, readOptions, saveOptions } from './control-copy'
import './motion.css'

type Result = 'camera'|'keyboard'|'cancel'
type CameraStatus = 'inactive'|'active'|'denied'|'error'
type Phase = 'off'|'starting'|'calibrating'|'match'|'lost'|'error'
const button = (key:string,label:string,shortcut='') =>
  `<button type="button" data-motion="${key}" data-do="${key}">${shortcut?'<kbd>'+shortcut+'</kbd> ':''}${label}</button>`

const ui = `
  <div class="mx-content">
    <header><span class="mx-id"><i></i><span data-part="id">Camera control</span></span>
      <div class="mx-tools">${button('mirror','Mirror','V')}${button('help','Guide','H')}</div>
    </header>
    <div class="mx-body">
      <div class="mx-frame" id="px-lens">
        <video playsinline muted aria-label="Local mirrored camera preview"></video>
        <div class="mx-guide" aria-hidden="true"><svg viewBox="0 0 200 160" fill="none">
          <path d="M6 39V8h31m126 0h31v31M6 121v31h31m126 0h31v-31"/>
          <path stroke-dasharray="3 3" d="M34 147l3-24q2-11 20-18l22-9V82q-9-10-9-34C70 8 130 8 130 48q0 24-9 34v14l22 9q18 7 20 18l3 24"/>
        </svg></div>
        <span class="mx-frame-tag" data-part="mirror">Mirror</span>
        <div data-part="waiting" style="position:absolute;inset:0;display:grid;place-items:center;color:var(--mint)" aria-hidden="true">
          <svg class="icon" style="height:56px;width:56px"><use href="#i-camera"/></svg>
        </div>
        <div class="mx-meter"><div></div></div>
      </div>
      <div class="mx-copy">
        <div class="mx-setup">
          <small data-part="stage">Camera setup</small>
          <h2 data-part="heading"></h2>
        </div>
        <p data-part="hint" role="status"></p>
        <p data-part="error" role="alert"></p>
        <div class="mx-brief">
          <p class="mx-seated">Stay facing the screen. Sit upright or stand comfortably. Keep both shoulders in view.</p>
          <div class="mx-modes" style="flex-wrap:wrap;gap:5px">${button('side','Left hand','J')}${button('torso','Lean to walk','T')}${button('eyes','Eye assist','G')}${button('steady','Steady aim','P')}</div>
          <dl>
            <dt>Move</dt><dd data-part="walk"></dd>
            <dt>Aim</dt><dd data-part="aim"></dd>
            <dt>Fire</dt><dd data-part="fire"></dd>
            <dt>Link</dt><dd data-part="link"></dd>
          </dl>
        </div>
        <div class="mx-extra">
          <p data-part="prepare"></p>
          <dl>
            <dt>Reload</dt><dd data-part="reload"></dd>
            <dt>Swap</dt><dd data-part="swap"></dd>
            <dt>Focus</dt><dd data-part="focus"></dd>
            <dt>Jump</dt><dd>Dip and rise quickly</dd>
            <dt>Crouch</dt><dd>Stay low</dd>
            <dt>View</dt><dd>Wave your free hand high in Explore or live solo play.</dd>
            <dt>Steady</dt><dd>Slower on a bot in solo play. P to toggle.</dd>
          </dl>
        </div>
        <div class="mx-inround">
          <span data-part="trigger"></span><span data-part="body">Left hand to right shoulder · Link</span>
          <span data-part="eyes" style="color:var(--mint)"></span>
          <button type="button" class="mx-rest" data-motion="torso" aria-pressed="false"><kbd>T</kbd><span data-part="travel">Torso controls</span></button>
        </div>
        <div class="mx-actions">${button('recalibrate','Recalibrate','L')}${button('retry','Try again')}${button('keyboard','Use keyboard')}${button('cancel','Back')}${button('options','Match menu','Esc')}</div>
        <p class="mx-privacy">Video stays on this device. No recording or upload.</p>
      </div>
    </div>
  </div>`

export class Motion {
  private readonly root = document.createElement('section')
  private readonly tracker = new MotionControl()
  private readonly eyes = new LocalEyes()
  private readonly bones:PoseMirror
  private readonly camera:LocalCamera
  private readonly video:HTMLVideoElement
  private readonly overlay:HTMLElement
  private readonly meter:HTMLElement
  private status:CameraStatus = 'inactive'
  private phase:Phase = 'off'
  private pending?: (value:Result)=>void
  private token = 0
  private lostSince?:number
  private mirrored = true
  private guide = false
  steady = true
  private gameActive = false
  private lastPaint = -Infinity
  private lockedAt = -Infinity
  private lastHint = ''
  private lagSince?:number

  private expires = -Infinity
  private revoke(){
    const armed = this.expires !== -Infinity
    this.expires = -Infinity
    if(armed)this.onRelease()
  }
  get validForMs(){
    return this.gameActive && this.phase==='match'
      ? Math.max(0,Math.min(STALE_MS,this.expires-performance.now())) : 0
  }
  get recovering(){return this.enabled && !this.pending && this.phase!=='match'}
  constructor(private readonly onRelease:()=>void,private readonly onOptions:()=>void,private readonly onKeyboard:()=>void){
    const prefs=readOptions()
    this.tracker.setLeftHanded(prefs.left)
    this.tracker.setTorso(prefs.torso)
    this.steady=prefs.steady
    if(!prefs.eyes)this.eyes.toggle()
    this.root.id = 'px-motion'
    this.root.hidden = true
    this.root.setAttribute('aria-label','Camera controls')
    this.root.innerHTML = ui
    document.body.append(this.root)
    this.video = this.el('video')
    this.overlay = this.el('.mx-frame')
    this.bones = new PoseMirror(this.video)
    this.meter = this.el('.mx-meter > div')
    this.camera = new LocalCamera(this.video,frame=>{
      const now = performance.now()
      if(now-frame.capturedAt>STALE_MS)this.lagSince ??= now
      else this.lagSince = undefined
      this.tracker.sample(now)
      this.tracker.receive(frame)
      const sample=this.check(now)
      const one = frame.poses.length===1 && now-frame.capturedAt<=STALE_MS
      const pose = !one ? undefined : sample.status==='locked' ? this.tracker.tracker.subject :
        this.phase==='calibrating' && sample.status!=='ambiguous' ? frame.poses[0] : undefined
      this.eyes.frame(this.video,pose,this.underLoad)
      if (pose && document.hasFocus() && (this.mirrored || this.phase!=='match'))
        this.bones.paint(frame,pose,sample,this.tracker.leftHanded,this.eyes.cue.sample(now)?.eyes)
      else this.bones.clear()
      if(sample.status==='locked' && this.gameActive && Number.isFinite(frame.capturedAt))
        this.expires=frame.capturedAt+STALE_MS
      else this.revoke()
    },error=>this.fail(error))
    this.video.addEventListener('loadedmetadata',()=>{
      if(this.phase==='starting' && this.video.srcObject){
        this.el('[data-part="waiting"]').hidden=true
        this.label('id','Camera on')
        this.label('heading','Finding you')
        this.label('hint','Look straight ahead and let your hands rest. Tracking is loading on this device.')
        this.label('mirror','Mirror')
      }
      if(this.video.videoHeight)this.overlay.style.aspectRatio=this.video.videoWidth+'/'+this.video.videoHeight
    })
    this.root.addEventListener('click',event=>{
      const node = event.target instanceof Element?event.target.closest<HTMLElement>('[data-motion]'):null
      if(!node?.dataset.motion)return
      event.stopPropagation()
      node.blur()
      this.action(node.dataset.motion)
    })
    window.addEventListener('keydown',event=>{
      if(!this.enabled || event.ctrlKey || event.altKey || event.metaKey)return
      if(event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)return
      const command:Record<string,string> = {KeyJ:'side',KeyG:'eyes',KeyP:'steady',KeyL:'recalibrate',KeyT:'torso',KeyV:'mirror',KeyH:'help'}
      if(event.code==='Escape' && this.pending)command.Escape='cancel'
      if(!command[event.code])return
      event.preventDefault()
      event.stopImmediatePropagation()
      if(!event.repeat)this.action(command[event.code])
    },true)
    window.addEventListener('pagehide',()=>this.stop())
    window.addEventListener('blur',()=>this.suspend())
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden)this.suspend()
    })
    this.options()
  }
  private suspend(){
    this.eyes.reset()
    this.bones.clear()
    this.gameActive=false
    this.tracker.setPlaying(false)
    this.revoke()
  }
  private el<T extends HTMLElement>(selector:string):T {
    const el = this.root.querySelector<T>(selector)
    if(!el)throw Error('Missing motion control '+selector)
    return el
  }
  private label(key:string,value:string){
    const el = this.el('[data-part="'+key+'"]')
    if(el.textContent!==value)el.textContent = value
  }
  private options(){
    this.root.dataset.mirror = String(this.mirrored)
    this.root.dataset.guide = String(this.guide)
    this.el('.mx-brief').hidden=!this.guide
    this.root.dataset.torso = String(this.tracker.torso)
    this.root.querySelectorAll('[data-motion="torso"]').forEach(b=>b.setAttribute('aria-pressed',String(this.tracker.torso)))
    this.el('[data-motion="mirror"]').setAttribute('aria-pressed',String(this.mirrored))
    this.el('[data-motion="help"]').setAttribute('aria-pressed',String(this.guide))
    this.el('[data-motion="steady"]').setAttribute('aria-pressed',String(this.steady))
    this.el('[data-motion="eyes"]').setAttribute('aria-pressed',String(this.eyes.active))
    this.el('[data-motion="side"]').setAttribute('aria-pressed', String(this.tracker.leftHanded))
    const copy = instructions(this.tracker)
    if (this.tracker.torso) copy.walk='Lean forward or step in place. Lean farther to run. Return upright to stop.'
    for(const [part,text] of Object.entries(copy))this.label(part,text)
    const kit = document.querySelector('#kit-offer span')
    if(kit)kit.textContent=this.linkCommand+' to buy'
    document.querySelectorAll<HTMLElement>('#camera-guide [data-role]').forEach(node=>{
      node.textContent=node.dataset.role==='aim'?this.aimSide:this.supportSide
    })
    this.label('travel',this.tracker.torso?'Lean to walk':'Hand to walk')
  }
  private action(key:string){
    switch(key){
      case 'keyboard': return this.useKeyboard()
      case 'cancel': return this.stop()
      case 'options': return this.onOptions()
      case 'retry': return void this.launch()
      case 'recalibrate': return this.recalibrate()
      case 'mirror':
        if(this.phase==='match'){
          this.mirrored = this.mirrorHidden
          this.guide = false
        }
        break
      case 'torso': this.tracker.setTorso(!this.tracker.torso);this.revoke();break
      case 'side': this.tracker.setLeftHanded(!this.tracker.leftHanded);this.revoke();break
      case 'steady': this.steady = !this.steady;break
      case 'eyes': this.eyes.toggle();break
      case 'help': this.guide = !this.guide;break
    }
    if (['side','eyes','torso','steady'].includes(key)) saveOptions(this.tracker.leftHanded,this.eyes.active,this.tracker.torso,this.steady)
    this.options()
  }
  private change(phase:Phase){
    this.phase = phase
    this.root.dataset.phase = phase
    this.el('[data-part="hint"]').hidden=false
    this.root.dataset.initial = String(!!this.pending)
    this.root.hidden = phase==='off'
    this.lastPaint = -Infinity
    this.lastHint = ''
    if(phase==='off')return
    const playing = phase==='match'
    this.root.setAttribute('role',playing?'complementary':'dialog')
    if(!playing){
      this.root.setAttribute('aria-modal','true')
      this.el('[data-motion="options"]').textContent = document.getElementById('range')?.hidden ? 'Match menu (Esc)' : 'Back to lobby (Esc)'
      this.root.tabIndex=-1
      this.root.focus({preventScroll:true})
    }else{
      this.root.removeAttribute('aria-modal')
      if(this.root.contains(document.activeElement)) (document.activeElement as HTMLElement).blur()
    }
    this.el('[data-part="waiting"]').hidden=phase!=='starting'
    const keyboard=this.el('[data-motion="keyboard"]')
    const retry=this.el('[data-motion="retry"]')
    keyboard.style.cssText=playing?'':'background:transparent;color:var(--pale);border-color:var(--line)'
    retry.style.cssText='background:var(--mint);color:#071e27;border-color:var(--mint)'
    this.label('id',phase==='starting'?'Camera setup':phase==='calibrating'?'Camera on':phase==='lost'?'Tracking paused':
      phase==='error'?'Camera setup':'Tracking on')
    this.label('stage',phase==='starting'?'01  /  Camera access':phase==='calibrating'?'02  /  Find your position':
      phase==='lost'?'Resume tracking':phase==='error'?'Check camera access':'')
    this.label('mirror',phase==='starting'?'Waiting for camera':'Mirror')
    this.label('heading',phase==='starting'?'Allow camera access':phase==='calibrating'?'Center yourself':
      phase==='lost'?'Movement stopped':phase==='error'?'Camera unavailable':'')
    this.label('hint',phase==='starting'?'Choose Allow if prompted. Your microphone stays off.':
      phase==='calibrating'?'Face the screen with your hands relaxed.':'')
    if(phase!=='error')this.label('error','')
  }
  chooseAimSide(side:'left'|'right') {
    if(!this.enabled && this.aimSide!==side)this.action('side')
  }
  get aimSide() {return this.tracker.aimSide}
  get supportSide() {return this.tracker.supportSide}
  get mirrorHidden(){ return this.guide || !this.mirrored }
  showPracticeMirror(){
    this.mirrored = true
    this.guide = false
    this.options()
  }
  get shoulderReady(){ return this.tracker.shoulderReady }
  get linkCommand(){ return this.supportSide+' hand to '+this.aimSide+' shoulder' }
  get torso(){return this.tracker.torso}
  get enabled(){ return this.phase!=='off' }
  /** Call only on a user-initiated camera action. Resolves when calibration
   * succeeds or the player explicitly chooses another input method. */
  start():Promise<Result>{
    this.stop()
    this.guide = false
    this.options()
    return new Promise<Result>(resolve=>{
      this.pending = resolve
      void this.launch()
    })
  }
  private settle(result:Result){
    const resolve = this.pending
    this.pending = undefined
    resolve?.(result)
  }
  private async launch(){
    const token = ++this.token
    this.status = 'inactive'
    this.lagSince = undefined
    this.tracker.reset()
    this.lostSince = undefined
    this.change('starting')
    try{
      await this.camera.start()
      if(this.token!==token)return
      this.status = 'active'
      this.recalibrate()
    }catch(error){
      if(this.token===token)this.fail(error instanceof Error?error.message:'Could not access the camera.')
    }
  }
  private fail(message:string){
    this.suspend()
    this.eyes.stop()
    this.camera.stop()
    this.tracker.reset()
    this.status = /denied/i.test(message)?'denied':'error'
    this.change('error')
    this.label('error',message)
  }
  recalibrate(){
    if(this.status!=='active')return
    this.suspend()
    this.tracker.reset()
    this.lostSince = undefined
    this.meter.style.transform = 'scaleX(0)'
    this.change('calibrating')
  }
  private close(result:Result){
    ++this.token
    this.suspend()
    this.eyes.stop()
    this.camera.stop()
    this.tracker.reset()
    this.status = 'inactive'
    this.gameActive = false
    this.change('off')
    this.settle(result)
  }
  stop(){this.close('cancel')}
  useKeyboard(){
    const setup=!!this.pending
    this.close('keyboard')
    if(!setup)this.onKeyboard()
  }

  private paint(state:MotionSample,now:number){
    if(now-this.lastPaint<50)return
    this.lastPaint = now
    this.meter.style.transform = 'scaleX('+state.progress+')'
    const playing = this.phase==='match'
    const delayed = this.lagSince!==undefined && now-this.lagSince>650
    if(this.phase==='lost' && !delayed){
      const held=state.framing==='hold'
      const rest=state.framing==='rest'
      this.label('heading',held?'Hold still':rest?'Lower your hands':'Tracking paused')
      this.label('hint',held?'Stay upright. Play resumes automatically.':rest?'Rest your hands in your lap or at your sides to resume.':state.hint)
      this.label('mirror',held?'Resuming  '+Math.round(state.progress*100)+'%':'Mirror')
      this.lastHint=''
      return
    }
    if(this.phase==='calibrating' && !delayed){
      const [heading,hint]=framingCue(state)
      this.label('heading',heading)
      this.label('hint',hint)
      this.label('mirror',state.framing==='hold'?'Hold still  ·  '+Math.round(state.progress*100)+'%':
        state.framing==='rest'?'Shoulders centered':'Mirror')
      this.lastHint=hint
      return
    }
    const practicing=playing && !document.getElementById('range')?.hidden
    const holding = practicing ? 'Hold to start' :
      !document.getElementById('kit-offer')?.hidden ? 'Hold to equip your kit' : 'Holding link command'
    const hint = delayed && !playing ? 'Tracking is running slowly. Close other video apps or lower graphics in Settings.' :
      playing && state.status!=='locked' ? 'Holding position…' :
      playing && state.interact ? holding :
      playing && !this.tracker.awaitingNeutral && (this.tracker.shoulderReady || !state[this.supportSide]) && now-this.lockedAt<2200 ? (this.tracker.torso?'Lean forward to walk. Sit upright to stop.':'Step in place or lift your '+this.supportSide+' hand.') : state.hint
    // The range already gives a single instruction above the targets.
    // Keep just the live sensor feedback next to the mirror during practice.
    this.el('[data-part="hint"]').hidden=practicing
    this.el('[data-part="body"]').hidden=practicing
    if(hint!==this.lastHint){
      this.lastHint = hint
      this.label('hint',hint)
    }
    if (playing) {
      const cue=this.eyes.cue.sample(now)
      this.label('eyes',!this.eyes.active?'Eye assist off · G':this.eyes.unavailable?'Hand steering only':
        !cue?'Hand steering':!this.eyes.cue.calibrated?'Look at center briefly':
        cue.offset<-.4?'Eyes  ◀  Left':cue.offset>.4?'Eyes  ▶  Right':'Eyes  ·  Center')
      this.label('trigger',state.fire?'Open to stop':state.triggerReady?'Pinch to fire':state.aimingHand?'Open hand to arm':'Aim with '+this.aimSide+' hand')
      this.el('[data-part="trigger"]').hidden = practicing || !state.aimingHand || (state.triggerReady && !state.fire && hint.startsWith('Pinch')) || hint===this.el('[data-part="trigger"]').textContent
      this.label('body',state.interact?'Holding link':state.stride==='run'?'Running in place':state.stride==='walk'?'Walking in place':
        state.stride==='ready'?'Legs ready · Step to walk':this.tracker.torso?(state.forward<0?'Backing up':state.forward>0?(state.run?'Running':'Walking'):'Lean forward to walk'):'Lift '+this.supportSide+' hand to walk')
    }
  }
  private check(now:number){
    const state = this.tracker.sample(now)
    if(this.status!=='active')return state
    if(state.status==='locked'){
      this.lostSince = undefined
      if(this.phase!=='match'){
        this.lockedAt = now
        this.settle('camera')
        this.change('match')
      }
    }else if(this.phase==='match'){
      this.lostSince ??= now
      if(now-this.lostSince>=260||state.status==='ambiguous')this.change('lost')
    }
    this.paint(state,now)
    return state
  }
  step(dt:number,playing:boolean){
    if(!this.enabled)return {yaw:0,pitch:0}
    this.gameActive = playing&&!document.hidden&&document.hasFocus()
    const state = this.check(performance.now())
    this.tracker.setPlaying(this.gameActive&&this.phase==='match')
    if(!this.gameActive || state.status!=='locked')this.revoke()
    this.root.classList.toggle('mx-blocked',!this.gameActive&&!this.pending&&this.phase==='match')
    if(state.status!=='locked' && (this.phase!=='calibrating'||state.status==='ambiguous'))this.bones.clear()
    const steer = this.tracker.steer(dt,state)
    const cue = this.eyes.cue.sample(performance.now())
    if(cue && this.gameActive && !this.tracker.torso)steer.yaw = assistTurn(steer.yaw,cue.offset,state)
    return steer
  }
  apply(input:Parameters<MotionControl['apply']>[0],send:boolean,player?:{gun?:string}){
    if(!this.enabled)return input
    return this.tracker.apply(input,send,performance.now(),player)
  }
  get underLoad(){ return this.camera.underLoad }
  get limitRendering(){return this.camera.limitRendering}
  get controlsReady(){
    return this.gameActive && this.phase==='match' && !this.tracker.awaitingNeutral &&
      this.tracker.sample(performance.now()).status==='locked'
  }
  get hands(){ return this.tracker.hands(this.tracker.sample(performance.now())) }
  snapshot(){
    const fallback = this.el<HTMLButtonElement>('[data-motion="keyboard"]')
    const fallbackPlayable = this.enabled
      ? !fallback.disabled && fallback.isConnected && fallback.getClientRects().length>0
      : !document.querySelector<HTMLButtonElement>('#play:disabled') || !!document.querySelector('#hud:not([hidden])')
    const now=performance.now(), state=this.tracker.sample(now)
    return {camera:this.status,...this.tracker.snapshot(now),fallbackPlayable,
      steady:this.steady, eyesActive:this.eyes.active && !!this.eyes.cue.sample(now), eyesCalibrated:this.eyes.cue.calibrated,
      aimSide:this.aimSide, stride:state.stride,aimingHand:state.aimingHand,triggerReady:state.triggerReady}
  }
}
