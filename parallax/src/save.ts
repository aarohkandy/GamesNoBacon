import { Story, echoes, flights } from './story'
import type { Player, Pos, World } from './world'

type Location = Pos & {yaw:number;pitch:number}
export interface SaveData {
  version:1
  stage:number
  wideBeam:boolean
  extra?:true
  tags:string[]
  found:number[]
  player:Location
  extras:Record<string,number>
}

const key='parallax.port-meridian.save'
const spawn:Location={x:0,y:0,z:27,yaw:0,pitch:0}
const finite=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)
const progress=(n:unknown)=>finite(n)&&Number.isInteger(n)&&n>=0&&n<=1000000?n:0
const record=(raw:unknown):raw is Record<string,unknown>=>typeof raw==='object'&&raw!==null&&!Array.isArray(raw)

function position(raw:unknown):Location {
  if(!record(raw)||!finite(raw.x)||!finite(raw.y)||!finite(raw.z))return {...spawn}
  const yaw=finite(raw.yaw)?raw.yaw%(Math.PI*2):0
  const pitch=finite(raw.pitch)?Math.max(-1.34,Math.min(1.34,raw.pitch)):0
  return {x:raw.x,y:raw.y,z:raw.z,yaw,pitch}
}

/** Reconstruct completed flights from the story rules. Ignore future tags and
 * advance a fully tagged current wave so even an interrupted save can resume. */
function decode(raw:unknown):SaveData|null {
  if(!record(raw)||raw.version!==1||!finite(raw.stage)||!Number.isInteger(raw.stage)||raw.stage<0)return null
  const story=new Story()
  while(story.stage<raw.stage&&!story.complete){
    const {flight,destination}=story.scene
    if(flight)flights[flight].forEach((_,i)=>story.tag(flight,i))
    else if(!story.choose(destination==='garden'&&raw.wideBeam===true?1:0))return null
  }
  if(story.stage!==raw.stage)return null
  const flight=story.scene.flight
  if(flight&&Array.isArray(raw.tags)){
    const tags=new Set(raw.tags)
    flights[flight].forEach((_,i)=>{if(tags.has(flight+i))story.tag(flight,i)})
  }
  const found=Array.isArray(raw.found)?raw.found.filter((n):n is number=>
    finite(n)&&Number.isInteger(n)&&n>=0&&n<echoes.length):[]
  const extras=record(raw.extras)?raw.extras:{}
  return {
    version:1,stage:story.stage,wideBeam:story.wideBeam,tags:[...story.tags],found:[...new Set(found)],
    ...(raw.extra===true&&story.canFollowUp&&raw.stage===story.stage?{extra:true as const}:{}),
    player:position(raw.player),
    extras:{tide:progress(extras.tide),vault:progress(extras.vault),race:progress(extras.race)},
  }
}

/** Recover from a jump, a changed wall, or missing terrain on the saved layer. */
function landing(world:World,at:Location):Pos|undefined {
  for(let ring=0;ring<=8;ring++){
    const count=ring===0?1:16
    for(let i=0;i<count;i++){
      const angle=i*2*Math.PI/count
      const x=at.x+Math.cos(angle)*ring*.4,z=at.z+Math.sin(angle)*ring*.4
      const y=world.ground(x,z,at.y+.33)
      if(Number.isFinite(y)&&at.y-y<1.6&&!world.blocked(x,y,z))return {x,y,z}
    }
  }
}

export class SaveSlot {
  error=''
  private storage?:Storage
  private revision:string|null=null
  private conflict=false
  get conflicted(){return this.conflict}

  // Compare the actual bytes loaded or written by this tab. A stage number
  // cannot distinguish dialogue choices, side quests, player position or a
  // deliberate restart. A conflict remains latched until an explicit read.
  private current(storage:Storage){
    if(!this.conflict&&storage.getItem(key)===this.revision)return true
    this.conflict=true
    this.error='Another tab changed this save. Reload to continue from the latest checkpoint.'
    return false
  }

  constructor(storage?:Storage){
    // In a private or restricted context even reading window.localStorage can throw.
    try{
      const target=storage??globalThis.localStorage
      if(target)this.revision=target.getItem(key)
      this.storage=target
    }catch{this.error='Local saves are blocked by this browser.';return}
    if(!this.storage)this.error='Local saves are unavailable in this browser.'
  }

  read():SaveData|null {
    if(!this.storage)return null
    this.error=''
    try{
      const text=this.storage.getItem(key)
      if(text===null){
        this.revision=null
        this.conflict=false
        return null
      }
      const data=decode(JSON.parse(text))
      if(!data)this.error='The saved game is damaged or from another version.'
      else{
        this.revision=text
        this.conflict=false
      }
      return data
    }catch{
      this.error='The saved game could not be read.'
      return null
    }
  }

  write(story:Story,player:Player,extras:Record<string,number>):boolean {
    if(!this.storage)return false
    // Pass only explicit fields through the same validator as an untrusted save.
    // No frame, tracking, device, permission, or clothing information is stored.
    const data=decode({version:1,stage:story.stage,wideBeam:story.wideBeam,extra:story.extra,
      tags:[...story.tags],found:[...story.found],player,extras})
    if(!data){
      this.error='Invalid progress. The previous save was kept.'
      return false
    }
    try{
      const next=JSON.stringify(data)
      if(!this.current(this.storage))return false
      if(next!==this.revision)this.storage.setItem(key,next)
      this.revision=next
      this.error=''
      return true
    }catch{
      this.error='Could not save locally. Check browser storage permissions and space.'
      return false
    }
  }

  restore(data:SaveData,story:Story,player:Player,world:World):void {
    const saved=decode(data)
    if(!saved){this.error='The saved game is damaged or from another version.';return}
    story.stage=saved.stage
    story.wideBeam=saved.wideBeam
    story.extra=saved.extra===true
    story.tags.clear()
    story.found.clear()
    for(const id of saved.tags)story.tags.add(id)
    for(const id of saved.found)story.found.add(id)
    const feet=landing(world,saved.player)
    if(feet){
      player.reset(feet,saved.player.yaw)
      player.pitch=saved.player.pitch
    }else player.reset(landing(world,spawn)??spawn)
    this.error=''
  }

  erase():boolean {
    if(!this.storage)return false
    try{
      if(!this.current(this.storage))return false
      this.storage.removeItem(key)
      this.revision=null
      this.error=''
      return true
    }catch{
      this.error='The local save could not be removed.'
      return false
    }
  }
}
