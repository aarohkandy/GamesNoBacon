import { describe, expect, it } from 'vitest'
import { SaveSlot } from '../src/save'
import { Story, flights, places } from '../src/story'
import { Player, World } from '../src/world'

function scenario(stage:number) {
  const story=new Story(), player=new Player(), world=new World()
  const table=new Map<string,string>()
  const storage:Storage={
    get length(){return table.size},
    key:i=>[...table.keys()][i]??null,
    getItem:k=>table.get(k)??null,
    setItem:(k,value)=>{table.set(k,value)},
    removeItem:k=>{table.delete(k)},
    clear:()=>table.clear(),
  }
  while(story.stage<stage){
    const {flight}=story.scene
    if(flight)flights[flight].forEach((_,i)=>story.tag(flight,i))
    else expect(story.choose(0)).toBe(true)
  }
  const pos=places[story.scene.destination]
  player.reset(pos,0)
  world.floor(pos.x,pos.z,10,10,pos.y)
  function save(current:Story){
    expect(new SaveSlot(storage).write(current,player,{})).toBe(true)
  }
  function reload(){
    const reader=new SaveSlot(storage), next=new Story()
    const data=reader.read()
    expect(data).not.toBeNull()
    reader.restore(data!,next,player,world)
    return next
  }
  function corrupt(fields:Record<string,unknown>){
    const key=storage.key(0)!
    storage.setItem(key,JSON.stringify({...JSON.parse(storage.getItem(key)!),...fields}))
  }
  return {story,storage,save,reload,corrupt}
}

describe('pending Free roam conversations',()=>{
  it.each([
    [0,'What came back?','Track the signal'],
    [2,'Listen to the last words','Find the archivist'],
    [3,'Ask about the fold','Board the Morrow'],
  ] as const)('resumes the stage %i follow-up exactly once', (stage,question,answer)=>{
    const {story,storage,save,reload}=scenario(stage)
    expect(story.line?.choices[1]).toBe(question)
    expect(story.choose(1)).toBe(true)
    expect(story.extra).toBe(true)
    save(story)
    const next=reload()
    expect(next.line).toEqual(story.line)
    expect(next.line?.choices).toEqual([answer])
    expect(next.stage).toBe(stage)
    expect(storage.getItem(storage.key(0)!)).not.toContain(answer)
    expect(next.choose(1)).toBe(false)
    expect(next.choose(0)).toBe(true)
    save(next)
    const advanced=reload()
    expect(advanced.extra).toBe(false)
    expect(advanced.stage).toBe(stage+1)
    expect(advanced.line).toEqual(next.line)
  })

  it('treats an old save and malformed flags as an unopened conversation',()=>{
    const {story,save,reload,corrupt}=scenario(2)
    save(story)
    for(const extra of [undefined,'true',1,null,[],{}]){
      corrupt({extra})
      expect(reload().line).toEqual(story.line)
    }
  })

  it('does not transfer a pending answer across a recovered flight or a signal choice',()=>{
    const wave=scenario(1)
    wave.save(wave.story)
    wave.corrupt({extra:true,tags:['market0','market1','market2']})
    const recovered=wave.reload()
    expect(recovered.stage).toBe(2)
    expect(recovered.extra).toBe(false)
    const end=scenario(6)
    end.save(end.story)
    end.corrupt({extra:true})
    const restored=end.reload()
    expect(restored.extra).toBe(false)
    expect(restored.choose(1)).toBe(true)
    expect(restored.wideBeam).toBe(true)
  })
})
