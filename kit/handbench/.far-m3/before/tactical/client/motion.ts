import { STALE_MS } from '../../src/gestures'
import { LocalCamera } from '../../src/camera'
import { MotionControl } from './motion-control'
import type { MotionSample } from './motion-control'
import './motion.css'

type Result = 'camera'|'keyboard'|'cancel'
type CameraStatus = 'inactive'|'active'|'denied'|'error'
type Phase = 'off'|'starting'|'calibrating'|'match'|'lost'|'error'
const band = (n:number) => Math.round(n*1000)/10+'%'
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
        <i class="mx-center"></i><i class="mx-wrist mx-left"></i><i class="mx-wrist mx-right"></i>
        <span class="mx-frame-tag">Mirror &nbsp; / &nbsp; local only</span>
        <div class="mx-meter"><div></div></div>
      </div>
      <div class="mx-copy">
        <div class="mx-setup">
          <small>Parallax &nbsp; / &nbsp; Motion control</small>
          <h2 data-part="heading"></h2>
        </div>
        <p data-part="hint" role="status"></p>
        <p data-part="error" role="alert"></p>
        <div class="mx-brief">
          <p class="mx-seated">Sit or stand with your head and shoulders in view. Your knees can stay out of frame.</p>
          <div class="mx-modes">${button('torso','Torso mode','T')}</div>
          <dl>
            <dt>Move</dt><dd data-part="walk"></dd>
            <dt>Aim</dt><dd>Lift your right hand by your shoulder. Move it to steer the reticle.</dd>
            <dt>Tag</dt><dd>Open your right hand, then pinch your thumb and index finger.</dd>
            <dt>Link</dt><dd>Lower your left hand in view, then rest it on your right shoulder.</dd>
          </dl>
        </div>
        <div class="mx-extra">
          <p>Open your left hand on your left side, then hold a pinch.</p>
          <dl>
            <dt>Reload</dt><dd>Left pinch at chest</dd>
            <dt>Swap</dt><dd>Left pinch above eyes</dd>
            <dt>Focus</dt><dd>Left pinch below chest</dd>
            <dt>Jump</dt><dd>Dip and rise quickly</dd>
            <dt>Crouch</dt><dd>Stay low</dd>
          </dl>
        </div>
        <div class="mx-inround">
          <span>Right pinch · Tag</span><span>Left hand low, then to right shoulder · Link</span>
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
  private readonly camera:LocalCamera
  private readonly video:HTMLVideoElement
  private readonly overlay:HTMLElement
  private readonly meter:HTMLElement
  private readonly left:HTMLElement
  private readonly right:HTMLElement
  private readonly target:HTMLElement
  private status:CameraStatus = 'inactive'
  private phase:Phase = 'off'
  private pending?: (value:Result)=>void
  private token = 0
  private lostSince?:number
  private mirrored = true
  private guide = false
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
    this.root.id = 'px-motion'
    this.root.hidden = true
    this.root.setAttribute('aria-label','Camera controls')
    this.root.innerHTML = ui
    document.body.append(this.root)
    this.video = this.el('video')
    this.overlay = this.el('.mx-frame')
    this.meter = this.el('.mx-meter > div')
    this.left = this.el('.mx-left')
    this.right = this.el('.mx-right')
    this.target = this.el('.mx-center')
    this.camera = new LocalCamera(this.video,frame=>{
      const now = performance.now()
      if(now-frame.capturedAt>STALE_MS)this.lagSince ??= now
      else this.lagSince = undefined
      this.tracker.sample(now)
      this.tracker.receive(frame)
      const sample=this.check(now)
      if(sample.status==='locked' && this.gameActive && Number.isFinite(frame.capturedAt))
        this.expires=frame.capturedAt+STALE_MS
      else this.revoke()
    },error=>this.fail(error))
    this.video.addEventListener('loadedmetadata',()=>{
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
      const command:Record<string,string> = {KeyL:'recalibrate',KeyT:'torso',KeyV:'mirror',KeyH:'help'}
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
    this.root.dataset.torso = String(this.tracker.torso)
    this.root.querySelectorAll('[data-motion="torso"]').forEach(b=>b.setAttribute('aria-pressed',String(this.tracker.torso)))
    this.el('[data-motion="mirror"]').setAttribute('aria-pressed',String(this.mirrored))
    this.el('[data-motion="help"]').setAttribute('aria-pressed',String(this.guide))
    this.label('walk',this.tracker.torso
      ? 'Lean in to advance, back to reverse. Shift sideways to turn.'
      : 'Raise your left hand to walk, higher to run. Lower to stop. Lean sideways to strafe.')
    this.label('travel',this.tracker.torso?'Torso mode on':'Rest arms · Torso mode')
  }
  private action(key:string){
    switch(key){
      case 'keyboard': return this.useKeyboard()
      case 'cancel': return this.stop()
      case 'options': return this.onOptions()
      case 'retry': return void this.launch()
      case 'recalibrate': return this.recalibrate()
      case 'mirror': if(this.phase==='match')this.mirrored = !this.mirrored;break
      case 'torso': this.tracker.setTorso(!this.tracker.torso);break
      case 'help': this.guide = !this.guide;break
    }
    this.options()
  }
  private change(phase:Phase){
    this.phase = phase
    this.root.dataset.phase = phase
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
      this.el('[data-motion="keyboard"]').focus({preventScroll:true})
    }else{
      this.root.removeAttribute('aria-modal')
      if(this.root.contains(document.activeElement)) (document.activeElement as HTMLElement).blur()
    }
    this.label('id',phase==='starting'?'Initializing':phase==='calibrating'?'Center lock':phase==='lost'?'Tracking paused':
      phase==='error'?'Camera unavailable':'Player locked')
    this.label('heading',phase==='starting'?'Starting the camera':phase==='calibrating'?'Center your shoulders':
      phase==='lost'?'Movement stopped':phase==='error'?'Camera unavailable':'')
    this.label('hint',phase==='starting'?'Allow camera access when prompted. Loading local tracking models.':
      phase==='calibrating'?'Relax your arms and hold still for one second.':'')
    if(phase!=='error')this.label('error','')
  }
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
    const holding = !document.getElementById('range')?.hidden ? 'Hold to start your match' :
      !document.getElementById('kit-offer')?.hidden ? 'Hold to equip your kit' : 'Holding link command'
    const hint = delayed && !playing ? 'Tracking is running slowly. Close other video apps or lower graphics in Settings.' :
      playing && state.status!=='locked' ? 'Holding position…' :
      playing && state.interact ? holding :
      playing && !this.tracker.awaitingNeutral && (this.tracker.shoulderReady || !state.left) && now-this.lockedAt<2200 ? (this.tracker.torso?'Rest briefly, then lean to move.':'Lift your left hand to walk.') : state.hint
    if(hint!==this.lastHint){
      this.lastHint = hint
      this.label('hint',hint)
    }
    if(!this.mirrored&&playing)return
    for(const [node,hand] of [[this.left,state.left],[this.right,state.right]] as const){
      node.hidden = !hand
      if(!hand)continue
      node.style.left = band(hand.x)
      node.style.top = band(hand.y)
      node.classList.toggle('mx-closed',hand.pinch)
    }
    const p = this.tracker.tracker.subject
    this.target.hidden = !p
    if(p){
      const cy = (p[11].y+p[12].y)*.5
      this.target.style.left = band(1-(p[11].x+p[12].x)*.5+(p[11].x-p[12].x)*.48)
      this.target.style.top = band(cy-(cy-p[0].y)*.23)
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
    return this.tracker.steer(dt,state)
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
    return {camera:this.status,...this.tracker.snapshot(performance.now()),fallbackPlayable}
  }
}
