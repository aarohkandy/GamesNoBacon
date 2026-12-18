import { HeadPose, type HeadHint } from './head-pose'
import { Greeting } from './greeting'
import { Gestures } from '../../src/gestures'
import { TorsoControls } from '../../src/torso'
import type { StepCue, Stride } from '../../src/stride'
import { ShoulderAim } from './shoulder-aim'
import type { ProjectedHand, TrackingFrame, TrackingState } from '../../src/tracking'

type TacticalInput = {
  wave?:boolean; focus:boolean; forward:number; strafe:number; jump:boolean; walk:boolean; crouch:boolean
  interact:boolean; fire:boolean; aim:boolean; slot:number; reload:boolean
}
type Player = { gun?:string }
type Extra = { jump:boolean; reload:boolean; swap:boolean }
type Body = ReturnType<TorsoControls['update']>
export type MotionSample = TrackingState & Extra & {
  crouch:boolean; aim:boolean; stride:Stride; aimingHand:boolean; triggerReady:boolean
}
const inactive = {crouch:false,aim:false,stride:'hidden',aimingHand:false,triggerReady:false} as const
const empty = ():Extra=>({jump:false,reload:false,swap:false})
const zero = () => ({ yaw:0, pitch:0 })
const clamp = (x:number) => Math.max(-1,Math.min(1,x))
const atRest = () => ({ left:null, right:null, aimX:.5, aimY:.5, webcam:false, firing:false, sighting:false, triggerReady:false })
const disengage = (input:TacticalInput) => {
  input.forward = input.strafe = input.slot = 0
  input.crouch = input.walk = input.reload = input.jump = false
  input.fire = input.aim = input.interact = input.focus = false
}

/** Keep unmirrored landmarks in the tracking layer, never in a gameplay packet.
 * One-shot controls survive client prediction until one network tick consumes
 * them. Losing the lock revokes both held and queued commands immediately. */
export class MotionControl {
  readonly tracker = new Gestures({ recoverSolo: true })
  private readonly greeting = new Greeting()
  private readonly body = new TorsoControls()
  private readonly head = new HeadPose()
  private torsoCommand?:Body
  private pending = empty()
  private responding = false
  private needsNeutral = false
  private stroke:'reload'|'swap'|null = null
  private strokeAt = 0
  private shoulderArmed = false
  private supportRestAt?:number
  private gearArmed = false
  private gearPinch = false
  private pinchedAtRest = false
  private fireArmed = false
  private lowSince = -1
  private crouched = false
  private backArmed = false
  private focus = false
  private readonly sight = new ShoulderAim()
  private nextSlot = 2
  private lastPing = -Infinity
  private lastSeenCount = 0
  private hasTracked = false
  private torsoMode = false

  get torso(){ return this.torsoMode }
  get leftHanded(){ return this.tracker.leftHanded }
  get aimSide(){ return this.leftHanded ? 'left' : 'right' }
  get supportSide(){ return this.leftHanded ? 'right' : 'left' }
  get shoulderReady(){ return this.shoulderArmed }
  get lockedOnce(){ return this.hasTracked }
  get awaitingNeutral(){ return this.needsNeutral&&this.responding }

  reset(){
    this.tracker.reset()
    this.body.reset()
    this.torsoCommand = undefined
    this.hasTracked = false
    this.needsNeutral = false
    this.lastSeenCount = 0
    this.lastPing = -Infinity
    this.nextSlot = 2
    this.revoke()
  }
  setLeftHanded(enabled:boolean) {
    if(this.leftHanded===enabled)return
    this.tracker.setLeftHanded(enabled)
    if(this.hasTracked)this.needsNeutral = true
    this.revoke()
  }
  setTorso(enabled:boolean) {
    if(enabled===this.torsoMode)return
    this.torsoMode = enabled
    this.body.reset()
    this.torsoCommand = undefined
    this.revoke()
  }
  setPlaying(enabled:boolean) {
    if(enabled===this.responding)return
    this.responding = enabled
    // Calibration can finish while spectating, before the first active frame.
    if(this.hasTracked)this.needsNeutral = true
    this.revoke()
  }
  private revoke(){
    this.greeting.reset()
    this.head.reset()
    this.shoulderArmed = false
    this.supportRestAt = undefined
    this.pinchedAtRest = false
    this.gearPinch = this.gearArmed = this.fireArmed = this.focus = this.crouched = false
    this.sight.reset()
    this.backArmed = false
    this.lowSince = -1
    this.stroke = null
    this.pending = empty()
  }
  receive(frame:TrackingFrame) {
    const now = frame.time
    if(!Number.isFinite(now)||now<=this.lastPing)return
    this.lastPing = now
    this.lastSeenCount = frame.poses.length
    const state = this.tracker.update(frame)
    const subject = this.tracker.subject
    if (state.status==='lost' && state.framing==='hold') this.body.reset()
    this.torsoCommand = this.body.update(subject, now, frame.capturedAt)
    if(state.status!=='locked'||!subject){
      this.revoke()
      return
    }
    this.head.observe(subject,frame.sourceWidth,frame.sourceHeight)
    const y = (subject[11].y+subject[12].y)/2
    const height = y-subject[0].y
    this.hasTracked = true
    if(!this.responding)return
    // The focus band ends 1.32 nose-to-shoulder lengths below the shoulders.
    // Keep projecting a resting hand, but ignore it for commands and neutral checks.
    const support = state[this.supportSide], trigger = state[this.aimSide]
    const rise = support ? (y-support.y)/height : -Infinity
    const gear = rise > -1.32 ? support : null
    const observed = frame.capturedAt ?? now
    // A menu, focus loss or spectator interval may span many observations.
    // Never turn a held command from that interval into live match input.
    const { dip, neutral, retreat } = this.torsoCommand
    const resuming = this.needsNeutral
    if(resuming){
      const raised = [gear,trigger].some(hand=>hand&&(hand.pinch||hand.y<y+.62*height))
      const moving = this.torsoMode ? this.torsoCommand.forward||this.torsoCommand.turn||this.tracker.stride==='walk'||this.tracker.stride==='run' : state.forward||state.strafe||retreat
      if(raised||moving||state.interact||dip>.27)return
      this.needsNeutral = false
    }

    // The reach recognizer also reports false during its initial debounce.
    // Only a visible release can arm a link, kit purchase or practice exit.
    // Missing wrists never gate ordinary movement or torso controls.
    const center = 1-(subject[11].x+subject[12].x)/2
    this.greeting.observe(observed,support,center,Math.abs(subject[11].x-subject[12].x),subject[0].y,y+.14*height)
    if(!support){
      this.shoulderArmed = false
      this.supportRestAt = undefined
    }else if(!this.shoulderArmed){
      if((this.leftHanded ? support.x>=center : support.x<=center) && rise<=-.64){
        this.supportRestAt ??= observed
        this.shoulderArmed = observed-this.supportRestAt>=120
      }else this.supportRestAt = undefined
    }

    // Preserve the neutral reference even during a long hold. A quick dip
    // is a jump. A sustained lowered head becomes a crouch instead.
    if(dip>.27){
      if(this.lowSince<0)this.lowSince = observed
      if(observed-this.lowSince>340)this.crouched = true
    }else if(dip<.13){
      if(!resuming&&this.torsoCommand.jump&&!this.crouched&&!state.interact)this.pending.jump = true
      this.lowSince = -1
      this.crouched = false
    }

    this.actions(state,gear,center,rise,observed)
    const blocked = this.tracker.reaching || this.stroke || this.gearPinch && !this.focus
    if(blocked || state.forward || state.strafe || this.crouched)this.backArmed = false
    else if(neutral)this.backArmed = true
    this.sight.observe(blocked ? null : trigger,center,y,subject[11].x-subject[12].x,height,
      observed,this.fireArmed && state.fire,this.focus,this.leftHanded)
    // A closed hand entering through the bottom of the frame, or held while
    // exchanging gear, cannot fire until an open palm is seen while aiming.
    if(!this.sight.active || !this.tracker.triggerReady)this.fireArmed = false
    else if(trigger?.open)this.fireArmed = true
  }

  private actions(state:TrackingState,hand:ProjectedHand|null,center:number,rise:number,observed:number) {
    // A lift can pass through the chest reload band with fingers still
    // together. Distinguish a new step from holding a high gear gesture.
    if (!hand?.pinch || state.interact) this.pinchedAtRest = false
    else if (!this.gearPinch) this.pinchedAtRest = !state.forward && rise < -.14
    this.gearPinch = !!hand?.pinch
    const onSide = hand && (this.leftHanded ? hand.x > center : hand.x < center)
    this.focus = false
    if(state.interact){
      this.pending = empty()
      this.stroke = null
      this.fireArmed = this.gearArmed = false
      return
    }
    if(!hand || !onSide){
      this.gearArmed = false
      this.stroke = null
      return
    }
    if(!hand.pinch){
      // Use the same aspect-correct palm and wrist ownership as the pinch.
      this.gearArmed = !!hand.open
      this.stroke = null
      return
    }
    if(!this.gearArmed)return
    // Separate the deliberate gestures with an inactive band so hand jitter
    // cannot repeatedly equip different items at the forehead boundary.
    if(rise<-.66){
      this.focus = true
      this.stroke = null
      return
    }
    const stroke = rise>1 ? 'swap' : rise<.72 ? 'reload' : null
    if(stroke!==this.stroke){
      this.stroke = stroke
      this.strokeAt = observed
    }else if(stroke&&observed-this.strokeAt>=275){
      this.pending[stroke] = true
      this.gearArmed = false
      this.stroke = null
    }
  }

  sample(now:number):MotionSample {
    const state = this.tracker.sample(now)
    const command = this.torsoCommand
    if(state.status!=='locked'){
      this.revoke()
      return {...state,...this.pending,...inactive}
    }
    const blocked = state.interact && !this.shoulderArmed
    const releaseHint = 'Lower your '+this.supportSide+' hand in view, then touch your '+this.aimSide+' shoulder.'
    if(this.needsNeutral)return {...state,...empty(),forward:0,strafe:0,run:false,fire:false,
      interact:false,turn:0,look:0,...inactive,hint:blocked?releaseHint:'Relax your arms and center to resume.'}
    const fire = this.fireArmed && state.fire && !this.stroke
    const still = state.interact || !!this.stroke || this.gearPinch && !this.focus
    const freshLift = this.pinchedAtRest && !this.gearArmed && !this.stroke && !this.torsoMode &&
      !state.interact && state.forward > 0
    const stride = this.tracker.stride
    const waving = this.greeting.waving && !this.torsoMode
    const onFoot = stride==='walk'||stride==='run'
    const retreat = this.backArmed ? command?.retreat??0 : 0
    // A real footfall takes precedence over apparent leaning during a step.
    // An elevated support wrist alone never drives the hands-free mode.
    const travel = this.torsoMode ? (onFoot ? 1 : command?.forward??0) : state.forward||retreat
    const forward = (still && !freshLift || waving && !onFoot) ? 0 : travel
    const strafe = still || this.torsoMode ? 0 : state.strafe
    const {turn,look,active:aimingHand} = this.sight
    const triggerReady = this.responding && aimingHand && this.fireArmed && this.tracker.triggerReady
    const hint = blocked ? releaseHint : state.interact ? 'Holding objective' : this.crouched ? 'Crouched' :
      this.stroke==='swap' ? 'Hold pinch to swap' : this.stroke==='reload' ? 'Hold pinch to reload' :
      this.focus ? 'Focus' : fire ? 'Tagging' : forward<0 ? 'Backing up' : this.torsoMode && !aimingHand ? command?.hint || 'Rest your shoulders.' :
      !aimingHand ? 'Raise your '+this.aimSide+' hand to aim.' :
      triggerReady ? state.hint : 'Show an open '+this.aimSide+' hand.'
    return {...state,...this.pending,forward,strafe,fire,turn,look,hint,aimingHand,triggerReady,stride,
      interact:state.interact&&this.shoulderArmed,
      run:this.torsoMode?(onFoot?stride==='run':!!command?.run):waving?stride==='run':state.run,crouch:this.crouched,aim:this.focus}
  }

  steer(dt:number, state:MotionSample) {
    if(!this.responding||this.needsNeutral||state.status!=='locked'||state.interact)return zero()
    if(this.tracker.reaching || this.stroke || this.gearPinch && !this.focus || !(dt>0))return zero()
    const hand = this.sight.step(Math.min(dt,.075))
    const bodyTurn = this.torsoMode ? this.torsoCommand?.turn??0 : 0
    if(!bodyTurn || state.fire)return hand
    hand.yaw = clamp((hand.yaw/dt - bodyTurn*1.85)/3.46) * 3.46 * dt
    return hand
  }

  apply(input:TacticalInput,send:boolean,now:number,player?:Player) {
    const state = this.sample(now)
    if(!this.responding||!input.focus||state.status!=='locked'){
      this.pending = empty()
      this.greeting.reset()
      if(state.status!=='locked')disengage(input)
      return input
    }
    input.forward = clamp(input.forward+state.forward)
    input.strafe = clamp(input.strafe+state.strafe)
    input.walk ||= state.forward!==0&&!state.run
    input.interact ||= state.interact
    input.crouch ||= state.crouch
    input.fire ||= state.fire
    input.aim ||= state.aim
    input.jump ||= state.jump
    input.reload ||= state.reload
    if(state.swap&&!input.slot){
      input.slot = player?.gun ? player.gun==='pulse'?1:2 : this.nextSlot
      if(send)this.nextSlot = input.slot===1?2:1
    }
    if(send&&this.greeting.consume(now))input.wave=true
    if(send)this.pending = empty()
    return input
  }

  hands(state:MotionSample):{
    head?:HeadHint; step?:StepCue; left:ProjectedHand|null; right:ProjectedHand|null; aimX:number; aimY:number; webcam:boolean; firing:boolean; leftHanded:boolean; sighting:boolean; triggerReady:boolean
  } {
    const leftHanded = this.leftHanded
    if(!this.responding||state.status!=='locked')return {...atRest(),leftHanded}
    const sighting = state.aimingHand && !state.interact && !this.tracker.reaching
    const step = state.stride==='hidden'||state.crouch||state.interact||this.tracker.reaching ? undefined : this.tracker.step
    const head = this.needsNeutral ? undefined : this.head.current
    return {head,step,left:state.left,right:state.right,aimX:state.aimX,aimY:state.aimY,webcam:true,firing:state.fire,leftHanded,sighting,triggerReady:state.triggerReady}
  }
  snapshot(now:number){
    const state = this.sample(now)
    const calibrated = state.status==='locked'
    const active = calibrated && this.responding && !this.needsNeutral
    return {
      calibrated,subjects:now-this.lastPing<285?this.lastSeenCount:0,
      primaryIsCenter:this.tracker.primaryIsCenter,
      tracking:calibrated?'tracking':this.hasTracked?'lost':'idle',
      cameraMotionActive:!!(active && (state.forward||state.strafe||state.turn||state.look||state.jump||
        state.crouch||this.torsoMode&&this.torsoCommand?.turn)),
      cameraActionActive:!!(active && (state.fire||state.interact||state.swap||state.reload||state.aim)),
    }
  }
}
