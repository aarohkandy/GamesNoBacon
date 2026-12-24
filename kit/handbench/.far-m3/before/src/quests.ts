import type { Ray } from 'three'
import type { Pos,World } from './world'

export interface QuestHost {
  world:World
  toast:(text:string,seconds?:number)=>void
  cue:(name:'secret'|'advance'|'hit'|'clear'|'ui')=>void
  note?:(pitch:number)=>void
}
export interface SideQuest {
  key:'tide'|'vault'|'race'
  save():number
  restore(n:number):void
  tick(t:number,dt:number,p:Pos):void
  prompt(p:Pos):string
  interact(p:Pos):boolean
  tag?(ray:Ray,p:Pos):boolean
  status?():string
  target?():Pos|null
}
