import type { TrackingState } from './tracking'

export type Graphics = 'low' | 'medium' | 'high'
export type Screen = 'title' | 'starting' | 'calibration' | 'error' | 'play' | 'pause' | 'dialogue' | 'finish' | 'chart' | 'journal'
export interface UIActions {
  start(mode:'keyboard'|'camera'):void
  resume():void
  pause():void
  title():void
  retry():void
  recalibrate():void
  toggleMirror():void
  toggleTorso():void
  setGraphics(level:Graphics):void
  toggleSound():void
  choose(index:number):void
  chart():void
  replay():void
}
export interface UIState {
  screen:Screen
  mode:'keyboard'|'camera'
  error:string
  graphics:Graphics
  muted:boolean
  mirror:boolean
  torso:boolean
  hasSave:boolean
  saveError:string
  challenge:string
  tracking:TrackingState | null
  district:string
  chapter:string
  objective:string
  /** Screen-normalized top left, clamped to .06-.94. */
  marker: { x:number; y:number; distance:number; label:string; offscreen:boolean } | null
  aimX:number
  aimY:number
  hit:boolean
  target:boolean
  prompt:string
  toast:string
  dialogue:{ speaker:string; text:string; choices:string[] } | null
  /** 0..1 */
  shield:number
  secrets:number
  totalSecrets:number
  tagged:number
  ending:string
  /** Optional keyboard pointer lock guidance. */
  mouseHint:boolean
}
