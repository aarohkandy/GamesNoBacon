import { describe, expect, it } from 'vitest'
import { SaveSlot } from '../src/save'
import { Story, flights } from '../src/story'
import { Player, World } from '../src/world'

class Memory implements Storage {
  readonly items=new Map<string,string>()
  get length(){return this.items.size}
  getItem(key:string){return this.items.get(key)??null}
  key(i:number){return [...this.items.keys()][i]??null}
  setItem(key:string,value:string){this.items.set(key,value)}
  removeItem(key:string){this.items.delete(key)}
  clear(){this.items.clear()}
  get raw():Record<string,unknown>{return JSON.parse(this.getItem(this.key(0)!)!)}
  set raw(value:unknown){this.setItem(this.key(0)!,JSON.stringify(value))}
}

function setup(){
  const storage=new Memory(),slot=new SaveSlot(storage)
  const world=new World(),player=new Player(),story=new Story()
  world.floor(0,0,60,60,0)
  return {storage,slot,world,player,story}
}

describe('local save slot',()=>{
  it('persists only whitelisted game state and restores an interrupted encounter',()=>{
    const {storage,slot,world,player,story}=setup()
    expect(slot.read()).toBeNull()
    expect(slot.error).toBe('')
    story.choose(0)
    story.tag('market',2)
    story.found.add(8)
    player.reset({x:4,y:0,z:2},1.25)
    player.pitch=.13
    player.vx=3
    Object.assign(player,{face:'private',subject:[{x:.75,y:.2}]})
    Object.assign(story,{camera:'active',frame:'private'})
    expect(slot.write(story,player,{tide:1,race:998,vault:12,pose:17,video:1})).toBe(true)
    expect(storage.raw).toEqual({
      version:1,stage:1,tags:['market2'],wideBeam:false,found:[8],
      player:{x:4,y:0,z:2,yaw:1.25,pitch:.13},extras:{tide:1,race:998,vault:12},
    })
    const restored=new Story()
    restored.found.add(3)
    restored.tags.add('gate0')
    restored.extra=true
    const copy=new SaveSlot(storage)
    const data=copy.read()!
    copy.restore(data,restored,player,world)
    expect([...restored.tags]).toEqual(['market2'])
    expect([...restored.found]).toEqual([8])
    expect(restored.extra).toBe(false)
    expect(player).toMatchObject({x:4,y:0,z:2,yaw:1.25,pitch:.13,vx:0,speed:0,grounded:true})
    restored.tag('market',0)
    restored.tag('market',1)
    expect(restored.stage).toBe(2)
  })

  it.each([false,true])('retains the signal choice and free exploration after completing the story (%s)',wide=>{
    const {slot,world,player,story}=setup()
    for(let n=0;n<12&&!story.complete;n++){
      const scene=story.scene
      const f=scene.flight
      if(f)flights[f].forEach((_,i)=>story.tag(f,i))
      else story.choose(scene.destination==='garden'&&wide?1:0)
    }
    expect(slot.write(story,player,{})).toBe(true)
    const next=new Story()
    slot.restore(slot.read()!,next,player,world)
    expect(next.complete).toBe(true)
    expect(next.ending).toBe(story.ending)
    expect(next.tags.size).toBe(10)
    expect(next.wideBeam).toBe(wide)
  })

  it('normalizes partial corruption without creating unreachable progression states',()=>{
    const {slot,storage,player,story}=setup()
    slot.write(story,player,{})
    storage.raw={...storage.raw,stage:4,wideBeam:true,tags:['gate1','ferry2','ferry2',null,'ferry1','ferry0'],
      found:[2,2,'4',-1,0,77,1.5],extras:{vault:-1,race:1000001,tide:2.5,debug:3}}
    const data=slot.read()!
    expect(data.stage).toBe(5)
    expect(data.tags).toEqual(['market0','market1','market2','ferry0','ferry1','ferry2'])
    expect(data.wideBeam).toBe(false)
    expect(data.found).toEqual([2,0])
    expect(data.extras).toEqual({tide:0,vault:0,race:0})
  })

  it('rejects invalid JSON, unknown formats and impossible story indices without erasing them',()=>{
    const {slot,storage,player,story}=setup()
    slot.write(story,player,{})
    const previous=storage.raw
    for(const raw of ['{','null','[]',JSON.stringify({...previous,version:2}),JSON.stringify({...previous,stage:5000}),
      JSON.stringify({...previous,stage:-1}),JSON.stringify({...previous,stage:'1'})]){
      const key=storage.key(0)!
      storage.setItem(key,raw)
      expect(slot.read()).toBeNull()
      expect(slot.error).toMatch(/save/i)
      expect(storage.getItem(key)).toBe(raw)
    }
    storage.raw=previous
    story.stage=-1
    expect(slot.write(story,player,{})).toBe(false)
    expect(storage.raw).toEqual(previous)
    storage.setItem('different-app','untouched')
    expect(slot.erase()).toBe(true)
    expect(slot.read()).toBeNull()
    expect(storage.length).toBe(1)
    expect(storage.getItem('different-app')).toBe('untouched')
  })

  it('keeps the game usable when a browser blocks access to the storage object itself',()=>{
    const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
    try{
      Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw new DOMException('Blocked','SecurityError')}})
      const slot=new SaveSlot()
      expect(slot.error).toMatch(/blocked/i)
      expect(slot.read()).toBeNull()
      expect(slot.write(new Story(),new Player(),{})).toBe(false)
      expect(slot.erase()).toBe(false)
    }finally{
      if(original)Object.defineProperty(globalThis,'localStorage',original)
      else Reflect.deleteProperty(globalThis,'localStorage')
    }
  })

  it('reports storage restrictions and preserves an existing save on quota failure',()=>{
    const {slot,storage,player,story}=setup()
    slot.write(story,player,{})
    const last=storage.raw
    storage.setItem=()=>{throw new DOMException('Storage full','QuotaExceededError')}
    story.choose(0)
    expect(slot.write(story,player,{})).toBe(false)
    expect(slot.error).toMatch(/save/i)
    expect(storage.raw).toEqual(last)
    storage.getItem=storage.removeItem=()=>{throw new DOMException('Blocked','SecurityError')}
    expect(slot.read()).toBeNull()
    expect(slot.error).toMatch(/save/i)
    expect(slot.erase()).toBe(false)
    expect(slot.error).toMatch(/save/i)
  })

  it('preserves walk height under a bridge and grounds mid-jump saves on ramps',()=>{
    const {slot,world,player,story}=setup()
    world.floor(0,0,8,8,8)
    world.ramp(4,0,16,0,4,8,0)
    for(const [x,y,floor] of [[0,0,0],[0,8,8],[10,4.9,4]]){
      player.reset({x,y,z:0})
      slot.write(story,player,{})
      slot.restore(slot.read()!,story,player,world)
      expect(player.y).toBeCloseTo(floor)
      expect(player.x).toBe(x)
    }
  })

  it('recovers a nearby free spot for blocked positions and keeps progress at spawn for invalid coordinates',()=>{
    const {slot,world,storage,player,story}=setup()
    story.choose(0)
    player.reset({x:1,y:0,z:1})
    slot.write(story,player,{})
    world.solid(1,1,1,1)
    slot.restore(slot.read()!,story,player,world)
    expect(world.blocked(player.x,player.y,player.z)).toBe(false)
    expect(Math.hypot(player.x-1,player.z-1)).toBeLessThan(2)
    for(const bad of [null,{x:1,y:null,z:0},{x:202,y:0,z:0},{x:1,y:0,z:'bad'}]){
      storage.raw={...storage.raw,player:bad}
      slot.restore(slot.read()!,story,player,world)
      expect(player).toMatchObject({x:0,y:0,z:27})
      expect(story.stage).toBe(1)
    }
  })
})
