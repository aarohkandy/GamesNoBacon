import { describe, expect, it, vi } from 'vitest'
import { SaveSlot } from '../src/save'
import { Story, flights } from '../src/story'
import { Player, World } from '../src/world'

function session() {
  const table=new Map<string,string>()
  const storage:Storage={
    get length(){return table.size},
    key:i=>[...table.keys()][i]??null,
    getItem:k=>table.get(k)??null,
    setItem:vi.fn((k,value)=>{table.set(k,value)}),
    removeItem:k=>{table.delete(k)},
    clear:()=>table.clear(),
  }
  const world=new World()
  world.floor(0,0,100,100,0)
  function tab(){
    const slot=new SaveSlot(storage),story=new Story(),player=new Player()
    const save=slot.read()
    if(save)slot.restore(save,story,player,world)
    const extras=save?.extras??{}
    return {slot,story,player,extras,checkpoint:()=>slot.write(story,player,extras)}
  }
  return {storage,tab,raw:()=>storage.getItem(storage.key(0)!)}
}

describe('Port Meridian cross-tab checkpoints',()=>{
  it('keeps the later flight and echo when the earlier paused tab closes',()=>{
    const {tab,raw}=session()
    const paused=tab()
    expect(paused.checkpoint()).toBe(true)
    const active=tab()
    active.story.choose(0)
    flights.market.forEach((_,i)=>active.story.tag('market',i))
    active.story.found.add(0)
    expect(active.checkpoint()).toBe(true)
    const latest=raw()
    const closed=paused.checkpoint()
    expect(raw()).toBe(latest)
    expect(closed).toBe(false)
    expect(paused.slot.error).toMatch(/another tab/i)
    expect(paused.checkpoint()).toBe(false)
    expect(tab().story.stage).toBe(2)
    expect(tab().story.found.has(0)).toBe(true)
  })

  it('rejects stale first saves, position-only changes, and same-stage branch changes',()=>{
    const {tab,raw}=session()
    const empty=tab(),first=tab()
    expect(first.checkpoint()).toBe(true)
    empty.player.x=18
    expect(empty.checkpoint()).toBe(false)
    const second=tab()
    first.player.x=4
    expect(first.checkpoint()).toBe(true)
    expect(second.checkpoint()).toBe(false)
    const third=tab()
    first.story.choose(1)
    first.extras.vault=1
    expect(first.checkpoint()).toBe(true)
    const latest=raw()
    third.story.choose(0)
    expect(third.checkpoint()).toBe(false)
    expect(raw()).toBe(latest)
    expect(tab().extras.vault).toBe(1)
  })

  it('does not erase a newer game or resurrect an intentionally cleared one',()=>{
    const {tab,raw}=session()
    const active=tab()
    active.story.choose(0)
    expect(active.checkpoint()).toBe(true)
    const stale=tab()
    active.story.tag('market',0)
    expect(active.checkpoint()).toBe(true)
    const latest=raw()
    expect(stale.slot.erase()).toBe(false)
    expect(raw()).toBe(latest)
    const previous=tab()
    expect(active.slot.erase()).toBe(true)
    expect(previous.checkpoint()).toBe(false)
    expect(raw()).toBeNull()
    expect(active.slot.write(new Story(),new Player(),{})).toBe(true)
    expect(previous.checkpoint()).toBe(false)
    expect(tab().story.stage).toBe(0)
  })

  it('permits subsequent updates from the current writer and an explicitly reloaded tab',()=>{
    const {tab,storage}=session()
    const a=tab(), b=tab()
    expect(a.checkpoint()).toBe(true)
    expect(a.checkpoint()).toBe(true)
    expect(storage.setItem).toHaveBeenCalledTimes(1)
    expect(b.checkpoint()).toBe(false)
    const reloaded=tab()
    expect(reloaded.story.choose(0)).toBe(true)
    expect(reloaded.checkpoint()).toBe(true)
    reloaded.story.tag('market',1)
    expect(reloaded.checkpoint()).toBe(true)
    expect(tab().story.tags.has('market1')).toBe(true)
  })

  it('captures the revision when constructed even for a write-only session',()=>{
    const {storage,tab}=session()
    const initial=tab()
    expect(initial.checkpoint()).toBe(true)
    const oldWriter=new SaveSlot(storage)
    const fresh=new SaveSlot(storage)
    initial.story.choose(0)
    expect(fresh.write(initial.story,initial.player,{})).toBe(true)
    expect(oldWriter.write(new Story(),initial.player,{})).toBe(false)
    expect(tab().story.stage).toBe(1)
  })

  it('fails closed if storage can be written but no longer read',()=>{
    const {tab,storage}=session()
    const a=tab()
    expect(a.checkpoint()).toBe(true)
    storage.getItem=()=>{throw new DOMException('Blocked','SecurityError')}
    a.story.choose(0)
    expect(a.checkpoint()).toBe(false)
    expect(a.slot.error).toMatch(/save/i)
    expect(storage.setItem).toHaveBeenCalledTimes(1)
  })
})
